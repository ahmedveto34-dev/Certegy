import {
  CalibrationSettings,
  CertificateRecord,
  FieldKey,
  ImageEnhancement,
} from '../types/certificate';

let fontsLoadedPromise: Promise<void> | null = null;

/**
 * Ensures Google Fonts (Cairo 700/800 for Arabic, Inter 600/700 for English)
 * are completely downloaded and ready before any Canvas draw call.
 */
export function ensureCanvasFontsReady(): Promise<void> {
  if (fontsLoadedPromise) return fontsLoadedPromise;

  fontsLoadedPromise = (async () => {
    if (typeof document === 'undefined' || !('fonts' in document)) return;
    try {
      await Promise.all([
        document.fonts.load('800 64px "Cairo"'),
        document.fonts.load('700 64px "Cairo"'),
        document.fonts.load('600 40px "Cairo"'),
        document.fonts.load('700 64px "Inter"'),
        document.fonts.load('600 40px "Inter"'),
        document.fonts.ready,
      ]);
    } catch {
      await document.fonts.ready;
    }
  })();

  return fontsLoadedPromise;
}

export interface RenderOptions {
  showGuides?: boolean;
  activeField?: FieldKey | null;
  includeSerial: boolean;
  enhancement?: ImageEnhancement;
  /** Optional minimum output width in pixels (e.g. 3508 for 300 DPI A4 print sharpness) */
  targetWidth?: number;
}

/**
 * Draws the full-resolution certificate template and all enabled text fields
 * onto the provided HTML5 Canvas using percentage-based calibration coordinates.
 */
export function renderCertificateToCanvas(
  canvas: HTMLCanvasElement,
  templateImg: HTMLImageElement,
  record: CertificateRecord,
  calibration: CalibrationSettings,
  options: RenderOptions
): void {
  const natW = templateImg.naturalWidth || templateImg.width;
  const natH = templateImg.naturalHeight || templateImg.height;
  if (!natW || !natH) return;

  const width =
    options.targetWidth && options.targetWidth > natW
      ? Math.round(options.targetWidth)
      : natW;
  const height = Math.round((width / natW) * natH);

  if (canvas.width !== width || canvas.height !== height) {
    canvas.width = width;
    canvas.height = height;
  }

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  ctx.clearRect(0, 0, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  // Draw base template (with optional live color/contrast boost applied ONLY to template layer)
  ctx.save();
  if (options.enhancement?.enabled) {
    const { contrast, saturate, brightness } = options.enhancement;
    ctx.filter = `contrast(${contrast}%) saturate(${saturate}%) brightness(${brightness}%)`;
  }
  ctx.drawImage(templateImg, 0, 0, width, height);
  ctx.restore();

  // Render fields in deterministic order
  const drawField = (
    key: FieldKey,
    text: string,
    fontFamily: string,
    isRtl: boolean
  ) => {
    const trimmed = text.trim();
    if (!trimmed) return;

    const cfg = calibration[key];
    const xPx = (cfg.x / 100) * width;
    const yPx = (cfg.y / 100) * height;
    const fontSizePx = Math.max(10, (cfg.fontSize / 100) * width);

    ctx.save();
    ctx.font = `${cfg.fontWeight} ${fontSizePx}px ${fontFamily}`;
    ctx.fillStyle = cfg.color;
    ctx.textAlign = cfg.align;
    ctx.textBaseline = 'middle';

    if ('direction' in ctx) {
      ctx.direction = isRtl ? 'rtl' : 'ltr';
    }

    ctx.fillText(trimmed, xPx, yPx);

    // Optional visual calibration guides (never rendered during export)
    if (options.showGuides) {
      const metrics = ctx.measureText(trimmed);
      const textWidth = metrics.width;
      const textHeight = fontSizePx * 1.15;

      let boxX = xPx;
      if (cfg.align === 'center') boxX = xPx - textWidth / 2;
      else if (cfg.align === 'right') boxX = xPx - textWidth;

      const isActive = options.activeField === key;
      const padX = Math.max(8, width * 0.006);
      const padY = Math.max(4, height * 0.004);

      ctx.strokeStyle = isActive ? '#9E1B24' : 'rgba(17, 24, 39, 0.35)';
      ctx.lineWidth = Math.max(1.5, width * 0.0012);
      ctx.setLineDash(isActive ? [] : [6, 4]);
      ctx.strokeRect(
        boxX - padX,
        yPx - textHeight / 2 - padY,
        textWidth + padX * 2,
        textHeight + padY * 2
      );

      // Anchor crosshair dot
      ctx.setLineDash([]);
      ctx.fillStyle = isActive ? '#9E1B24' : '#374151';
      ctx.beginPath();
      ctx.arc(xPx, yPx, Math.max(4, width * 0.003), 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  };

  drawField('englishName', record.englishName, '"Inter", Arial, sans-serif', false);
  drawField('arabicName', record.arabicName, '"Cairo", sans-serif', true);
  drawField('date', record.date, '"Inter", Arial, sans-serif', false);

  if (options.includeSerial && record.serial.trim()) {
    drawField('serial', record.serial, '"JetBrains Mono", "Inter", monospace', false);
  }
}

/**
 * Generates a clean, filesystem-safe filename from a trainee's English name.
 */
export function sanitizeFileName(name: string, fallback = 'Certificate'): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, '')
    .replace(/\s+/g, '_');
  return cleaned || fallback;
}

/**
 * Formats an auto-incrementing serial string (e.g., CERT-2026-001).
 */
export function formatSerialNumber(counter: number, year = 2026): string {
  return `CERT-${year}-${String(Math.max(1, counter)).padStart(3, '0')}`;
}

/**
 * Loads an image URL or data URL into an HTMLImageElement.
 */
export function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to load template image.'));
    img.src = src;
  });
}
