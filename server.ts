import 'dotenv/config';
import express from 'express';
import type { Request, Response } from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

const ALLOWED_FONTS = new Set([
  'Inter',
  'Plus Jakarta Sans',
  'Playfair Display',
  'Cinzel',
  'Lora',
  'Cairo',
  'Amiri',
  'Tajawal',
  'JetBrains Mono',
]);

function clamp(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return min;
  return Math.round(Math.min(max, Math.max(min, val)) * 10) / 10;
}

function sanitizeHexColor(input: unknown, fallback = '#0A0A0A'): string {
  if (typeof input !== 'string') return fallback;
  const trimmed = input.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(trimmed)) return trimmed.toUpperCase();
  if (/^#[0-9a-fA-F]{3}$/.test(trimmed)) {
    const [, r, g, b] = trimmed;
    return `#${r}${r}${g}${g}${b}${b}`.toUpperCase();
  }
  return fallback;
}

function sanitizeFont(input: unknown, fallback: string): string {
  if (typeof input === 'string' && ALLOWED_FONTS.has(input)) {
    return input;
  }
  return fallback;
}

function sanitizeAlign(input: unknown, fallback: 'left' | 'center' | 'right'): 'left' | 'center' | 'right' {
  if (input === 'left' || input === 'center' || input === 'right') return input;
  return fallback;
}

function sanitizeWeight(input: unknown, fallback: number): number {
  const n = Number(input);
  const valid = [400, 500, 600, 700, 800];
  if (valid.includes(n)) return n;
  return fallback;
}

async function startServer() {
  const app = express();

  // Accept up to 15MB base64 certificate image payloads for template analysis
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ ok: true });
  });

  /**
   * POST /api/analyze-template
   * Analyzes any uploaded certificate template image (blank or sample-filled,
   * portrait or landscape, upright or rotated) using Gemini Vision and returns
   * exact percentage coordinates, typography specs, ink colors, orientation,
   * and optional mask boxes for any pre-existing sample text.
   */
  app.post('/api/analyze-template', async (req: Request, res: Response) => {
    try {
      const apiKey = process.env.GEMINI_API_KEY;
      if (!apiKey) {
        res.status(500).json({
          error: 'GEMINI_API_KEY is not configured. Please check Settings > Secrets.',
        });
        return;
      }

      const { imageDataUrl } = req.body as { imageDataUrl?: unknown };
      if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) {
        res.status(400).json({ error: 'Please provide a valid base64 image data URL.' });
        return;
      }

      const match = imageDataUrl.match(/^data:(image\/(?:png|jpeg|jpg|webp));base64,([A-Za-z0-9+/=]+)$/);
      if (!match) {
        res.status(400).json({ error: 'Unsupported image format. Please upload PNG, JPG, or WebP.' });
        return;
      }

      const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
      const base64Data = match[2];

      if (base64Data.length > 14 * 1024 * 1024) {
        res.status(413).json({ error: 'Uploaded image is too large for analysis.' });
        return;
      }

      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: {
          headers: {
            'User-Agent': 'aistudio-build',
          },
        },
      });

      const fieldSchema = {
        type: Type.OBJECT,
        properties: {
          enabled: {
            type: Type.BOOLEAN,
            description: 'Whether this field belongs on this certificate template.',
          },
          x: {
            type: Type.NUMBER,
            description: 'Horizontal anchor position as percentage (0 to 100) of the UPRIGHT image width.',
          },
          y: {
            type: Type.NUMBER,
            description: 'Vertical center position as percentage (0 to 100) of the UPRIGHT image height.',
          },
          fontSize: {
            type: Type.NUMBER,
            description: 'Font size as percentage (0.8 to 7.0) of the UPRIGHT image width.',
          },
          color: {
            type: Type.STRING,
            description: 'Hex color (#RRGGBB) matching the certificate ink style for this field.',
          },
          align: {
            type: Type.STRING,
            description: 'Text alignment: left, center, or right.',
          },
          fontWeight: {
            type: Type.INTEGER,
            description: 'Numeric font weight: 400, 500, 600, 700, or 800.',
          },
          fontFamily: {
            type: Type.STRING,
            description:
              'Best matching font from: Inter, Plus Jakarta Sans, Playfair Display, Cinzel, Lora, Cairo, Amiri, Tajawal, JetBrains Mono.',
          },
          sampleText: {
            type: Type.STRING,
            description: 'If the template already has a filled-in sample value for this field, transcribe it; otherwise empty string.',
          },
          maskBox: {
            type: Type.OBJECT,
            description: 'Only when pre-filled sample text exists on the image and must be erased/covered before printing a new trainee.',
            properties: {
              needed: { type: Type.BOOLEAN },
              x: { type: Type.NUMBER, description: 'Left edge % (0-100) in UPRIGHT image coordinates.' },
              y: { type: Type.NUMBER, description: 'Top edge % (0-100) in UPRIGHT image coordinates.' },
              width: { type: Type.NUMBER, description: 'Box width % (0-100) in UPRIGHT image coordinates.' },
              height: { type: Type.NUMBER, description: 'Box height % (0-100) in UPRIGHT image coordinates.' },
            },
            required: ['needed', 'x', 'y', 'width', 'height'],
          },
        },
        required: [
          'enabled',
          'x',
          'y',
          'fontSize',
          'color',
          'align',
          'fontWeight',
          'fontFamily',
          'sampleText',
          'maskBox',
        ],
      };

      const prompt = [
        'You are a precision certificate layout & typography inspector.',
        'Inspect this uploaded certificate template image carefully.',
        '',
        'STEP 1 — ORIENTATION CHECK:',
        'Determine if the certificate is rotated sideways or upside-down.',
        'Return `suggestedRotation` as the CLOCKWISE degrees (0, 90, 180, or 270) needed to make the certificate upright and readable.',
        'Example: if text is rotated 90 degrees clockwise (top of certificate is on the right edge), it needs 270 degrees clockwise (= 90 degrees counter-clockwise) to become upright.',
        'ALL coordinates (`x`, `y`, `fontSize`, `maskBox`) MUST be measured in the UPRIGHT coordinate system AFTER applying `suggestedRotation`!',
        '',
        'STEP 2 — DETECT FIELDS & EXACT SPECS:',
        'Identify where the variable trainee fields belong (either blank spaces/lines OR existing filled-in sample text):',
        '- `englishName`: Recipient English full name. Use `Playfair Display`, `Cinzel`, `Lora`, `Inter`, or `Plus Jakarta Sans` matching the template style.',
        '- `arabicName`: Recipient Arabic full name. Use `Cairo`, `Amiri`, or `Tajawal` matching the template style. Set `enabled: false` if the certificate is strictly English-only with no Arabic name slot.',
        '- `date`: Issue/completion date slot. Note: if there is text like "(Valid for two years)" next to the date, align the date RIGHT just to the left of "(Valid for two years)" or center it in its dedicated blank area, and DO NOT cover "(Valid for two years)" in `maskBox`!',
        '- `serial`: Certificate serial/ID number slot if present (set `enabled: false` if not typically printed on this template).',
        '- `extraFields`: Optional array (0 to 2 items) ONLY if the template clearly has another variable field (like Course Title, Grade/Score, or Training Hours) that has a blank line or filled sample value.',
        '',
        'STEP 3 — SAMPLE TEXT DETECTION (CRITICAL FOR FILLED CERTIFICATES):',
        'If the uploaded image is an already-filled sample certificate (has a real person\'s name or date printed on it), set `hasSampleText: true`, and for each filled field set `maskBox.needed = true` with a TIGHT bounding box (`x`, `y`, `width`, `height` in % of upright image) that covers ONLY the variable sample text with ~0.6% padding, WITHOUT overlapping static labels, borders, logos, stamps, or "(Valid for two years)".',
        'If the template is already blank, set `hasSampleText: false` and `maskBox.needed = false` on all fields.',
        '',
        'Measure `x`, `y`, and `fontSize` with high precision (0.1% accuracy) so newly rendered text matches the exact position, size, weight, font style, alignment, and ink color of this template.',
      ].join('\n');

      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: {
          parts: [
            {
              inlineData: {
                mimeType,
                data: base64Data,
              },
            },
            { text: prompt },
          ],
        },
        config: {
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              templateTitle: {
                type: Type.STRING,
                description: 'Concise descriptive title of the certificate template.',
              },
              suggestedRotation: {
                type: Type.INTEGER,
                description: 'Clockwise rotation degrees needed to make upright: 0, 90, 180, or 270.',
              },
              hasSampleText: {
                type: Type.BOOLEAN,
                description: 'True if the uploaded image contains pre-filled sample trainee name/date.',
              },
              summary: {
                type: Type.STRING,
                description: 'Short 1-sentence summary of detected layout specs.',
              },
              englishName: fieldSchema,
              arabicName: fieldSchema,
              date: fieldSchema,
              serial: fieldSchema,
              extraFields: {
                type: Type.ARRAY,
                items: {
                  type: Type.OBJECT,
                  properties: {
                    label: { type: Type.STRING },
                    arabicLabel: { type: Type.STRING },
                    isRtl: { type: Type.BOOLEAN },
                    sampleText: { type: Type.STRING },
                    x: { type: Type.NUMBER },
                    y: { type: Type.NUMBER },
                    fontSize: { type: Type.NUMBER },
                    color: { type: Type.STRING },
                    align: { type: Type.STRING },
                    fontWeight: { type: Type.INTEGER },
                    fontFamily: { type: Type.STRING },
                    maskBox: {
                      type: Type.OBJECT,
                      properties: {
                        needed: { type: Type.BOOLEAN },
                        x: { type: Type.NUMBER },
                        y: { type: Type.NUMBER },
                        width: { type: Type.NUMBER },
                        height: { type: Type.NUMBER },
                      },
                      required: ['needed', 'x', 'y', 'width', 'height'],
                    },
                  },
                  required: [
                    'label',
                    'arabicLabel',
                    'isRtl',
                    'sampleText',
                    'x',
                    'y',
                    'fontSize',
                    'color',
                    'align',
                    'fontWeight',
                    'fontFamily',
                    'maskBox',
                  ],
                },
              },
            },
            required: [
              'templateTitle',
              'suggestedRotation',
              'hasSampleText',
              'summary',
              'englishName',
              'arabicName',
              'date',
              'serial',
              'extraFields',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        res.status(502).json({ error: 'Template analysis returned an empty response.' });
        return;
      }

      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      const rotRaw = Number(parsed.suggestedRotation);
      const suggestedRotation = [0, 90, 180, 270].includes(rotRaw) ? rotRaw : 0;

      const normalizeField = (
        raw: unknown,
        defaults: {
          x: number;
          y: number;
          fontSize: number;
          color: string;
          align: 'left' | 'center' | 'right';
          fontWeight: number;
          fontFamily: string;
          enabled: boolean;
        }
      ) => {
        const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
        const rawMask = (obj.maskBox && typeof obj.maskBox === 'object'
          ? obj.maskBox
          : {}) as Record<string, unknown>;
        const maskNeeded = Boolean(rawMask.needed);
        return {
          enabled: typeof obj.enabled === 'boolean' ? obj.enabled : defaults.enabled,
          x: clamp(Number(obj.x ?? defaults.x), 2, 98),
          y: clamp(Number(obj.y ?? defaults.y), 2, 98),
          fontSize: clamp(Number(obj.fontSize ?? defaults.fontSize), 0.8, 7.5),
          color: sanitizeHexColor(obj.color, defaults.color),
          align: sanitizeAlign(obj.align, defaults.align),
          fontWeight: sanitizeWeight(obj.fontWeight, defaults.fontWeight),
          fontFamily: sanitizeFont(obj.fontFamily, defaults.fontFamily),
          sampleText: typeof obj.sampleText === 'string' ? obj.sampleText.trim() : '',
          maskBox: maskNeeded
            ? {
                x: clamp(Number(rawMask.x ?? 0), 0, 96),
                y: clamp(Number(rawMask.y ?? 0), 0, 96),
                width: clamp(Number(rawMask.width ?? 10), 2, 95),
                height: clamp(Number(rawMask.height ?? 4), 1.5, 40),
              }
            : null,
        };
      };

      const rawExtras = Array.isArray(parsed.extraFields) ? parsed.extraFields.slice(0, 2) : [];
      const extraFields = rawExtras.map((item, idx) => {
        const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        const isRtl = Boolean(obj.isRtl);
        const rawMask = (obj.maskBox && typeof obj.maskBox === 'object'
          ? obj.maskBox
          : {}) as Record<string, unknown>;
        return {
          id: `custom-${idx + 1}`,
          label: typeof obj.label === 'string' && obj.label.trim() ? obj.label.trim() : `Field ${idx + 1}`,
          arabicLabel:
            typeof obj.arabicLabel === 'string' && obj.arabicLabel.trim()
              ? obj.arabicLabel.trim()
              : `حقل ${idx + 1}`,
          isRtl,
          sampleText: typeof obj.sampleText === 'string' ? obj.sampleText.trim() : '',
          calibration: {
            enabled: true,
            x: clamp(Number(obj.x ?? 50), 2, 98),
            y: clamp(Number(obj.y ?? 62), 2, 98),
            fontSize: clamp(Number(obj.fontSize ?? 2.2), 0.8, 7.5),
            color: sanitizeHexColor(obj.color, '#0A0A0A'),
            align: sanitizeAlign(obj.align, 'center'),
            fontWeight: sanitizeWeight(obj.fontWeight, 600),
            fontFamily: sanitizeFont(obj.fontFamily, isRtl ? 'Cairo' : 'Inter'),
            letterSpacing: 0,
            uppercase: false,
          },
          maskBox: rawMask.needed
            ? {
                x: clamp(Number(rawMask.x ?? 0), 0, 96),
                y: clamp(Number(rawMask.y ?? 0), 0, 96),
                width: clamp(Number(rawMask.width ?? 10), 2, 95),
                height: clamp(Number(rawMask.height ?? 4), 1.5, 40),
              }
            : null,
        };
      });

      res.json({
        templateTitle:
          typeof parsed.templateTitle === 'string' && parsed.templateTitle.trim()
            ? parsed.templateTitle.trim()
            : 'Custom Certificate Template',
        suggestedRotation,
        hasSampleText: Boolean(parsed.hasSampleText),
        summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
        englishName: normalizeField(parsed.englishName, {
          x: 50,
          y: 45,
          fontSize: 3.1,
          color: '#0A0A0A',
          align: 'center',
          fontWeight: 700,
          fontFamily: 'Inter',
          enabled: true,
        }),
        arabicName: normalizeField(parsed.arabicName, {
          x: 50,
          y: 50,
          fontSize: 3.0,
          color: '#0A0A0A',
          align: 'center',
          fontWeight: 800,
          fontFamily: 'Cairo',
          enabled: true,
        }),
        date: normalizeField(parsed.date, {
          x: 50,
          y: 72,
          fontSize: 2.0,
          color: '#0A0A0A',
          align: 'center',
          fontWeight: 600,
          fontFamily: 'Inter',
          enabled: true,
        }),
        serial: normalizeField(parsed.serial, {
          x: 88,
          y: 92,
          fontSize: 1.3,
          color: '#444444',
          align: 'right',
          fontWeight: 600,
          fontFamily: 'JetBrains Mono',
          enabled: false,
        }),
        extraFields,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to analyze template.';
      console.error('Template analysis error:', err);
      const status =
        message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')
          ? 403
          : message.includes('RESOURCE_EXHAUSTED')
            ? 429
            : 500;
      res.status(status).json({ error: message });
    }
  });

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`CertCraft server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
