import QRCode from 'qrcode';
import {
  CalibrationSettings,
  CertificateRecord,
  FieldKey,
  ImageEnhancement,
  TemplatePresetId,
} from '../types/certificate';

let fontsLoadedPromise: Promise<void> | null = null;

const SHORT_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

const FULL_MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/**
 * Ensures Google Fonts (Cairo 700/800 for Arabic, Inter 500/600/700 for English)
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
        document.fonts.load('400 64px "Noto Naskh Arabic"'),
        document.fonts.load('700 64px "Noto Naskh Arabic"'),
        document.fonts.load('400 64px "Amiri"'),
        document.fonts.load('700 64px "Amiri"'),
        document.fonts.load('700 64px "Inter"'),
        document.fonts.load('600 40px "Inter"'),
        document.fonts.load('500 64px "Inter"'),
        document.fonts.ready,
      ]);
    } catch {
      await document.fonts.ready;
    }
  })();

  return fontsLoadedPromise;
}

const ARABIC_INDIC_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];

/**
 * Converts Western digits (0-9) into Eastern Arabic-Indic numerals (٠-٩).
 */
export function toArabicIndicDigits(value: string): string {
  return value.replace(/\d/g, (d) => ARABIC_INDIC_DIGITS[Number(d)] ?? d);
}

/**
 * Converts Eastern Arabic-Indic numerals (٠-٩) into standard ASCII digits (0-9).
 */
export function toAsciiDigits(value: string): string {
  return value.replace(/[٠-٩]/g, (ch) => String(ch.charCodeAt(0) - 0x0660));
}

/**
 * Formats a Date in authentic AHA style (e.g. "7 Jan 2020").
 */
export function formatAhaDate(date: Date): string {
  return `${date.getDate()} ${SHORT_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Formats a Date in EgCPR style (e.g. "4 October 2026").
 */
export function formatEgCprDate(date: Date): string {
  return `${date.getDate()} ${FULL_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/**
 * Formats a Date in Sadat Academy Arabic-Indic YYYY/M/D style (e.g. "٢٠٢٦/٢/١٥").
 */
export function formatSadatDate(date: Date): string {
  return toArabicIndicDigits(
    `${date.getFullYear()}/${date.getMonth() + 1}/${date.getDate()}`
  );
}

/**
 * Formats an automatic 6-digit zero-padded Sadat Academy certificate number (e.g. "019844").
 */
export function formatSadatCertNumber(counter: number): string {
  return String(Math.max(1, Math.floor(counter))).padStart(6, '0');
}

/**
 * Parses common English & Arabic-Indic date strings
 * ("7 Jan 2020", "4 October 2026", "٢٠٢٦/٢/١٥", "2026/2/15", "2026-10-04", etc.)
 */
export function parseFlexibleDate(value: string): Date | null {
  const normalized = toAsciiDigits(value.trim());
  if (!normalized) return null;

  // Try YYYY/M/D or YYYY-M-D explicitly without timezone shifts
  const ymd = normalized.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})$/);
  if (ymd) {
    const year = parseInt(ymd[1], 10);
    const month = parseInt(ymd[2], 10) - 1;
    const day = parseInt(ymd[3], 10);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return new Date(year, month, day);
    }
  }

  // Try D/M/YYYY
  const dmySlash = normalized.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
  if (dmySlash) {
    const day = parseInt(dmySlash[1], 10);
    const month = parseInt(dmySlash[2], 10) - 1;
    const year = parseInt(dmySlash[3], 10);
    if (month >= 0 && month <= 11 && day >= 1 && day <= 31) {
      return new Date(year, month, day);
    }
  }

  // Try D Mon YYYY or D Month YYYY explicitly to avoid timezone shifts
  const dmy = normalized.match(/^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const monStr = dmy[2].toLowerCase();
    const year = parseInt(dmy[3], 10);
    const mIdx = SHORT_MONTHS.findIndex(
      (m, i) =>
        m.toLowerCase() === monStr || FULL_MONTHS[i].toLowerCase() === monStr
    );
    if (mIdx >= 0 && day >= 1 && day <= 31) {
      return new Date(year, mIdx, day);
    }
  }

  const parsed = new Date(normalized);
  if (!Number.isNaN(parsed.getTime())) {
    return parsed;
  }
  return null;
}

/**
 * Calculates the AHA Expiration Date automatically as +2 years from Date Completed
 * in authentic AHA format ("Jan 2022").
 */
export function computeAhaExpirationDate(dateCompleted: string): string {
  const parsed = parseFlexibleDate(dateCompleted);
  if (!parsed) return '';
  const expYear = parsed.getFullYear() + 2;
  return `${SHORT_MONTHS[parsed.getMonth()]} ${expYear}`;
}

function secureRandomBytes(length: number): Uint8Array {
  const arr = new Uint8Array(length);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(arr);
  } else {
    for (let i = 0; i < length; i++) {
      arr[i] = Math.floor(Math.random() * 256);
    }
  }
  return arr;
}

/**
 * Generates an automatic 10-digit AHA-style Instructor ID (e.g. "1907482915").
 */
export function generateInstructorId(): string {
  const bytes = secureRandomBytes(6);
  let suffix = '';
  for (let i = 0; i < 6; i++) {
    suffix += String(bytes[i] % 10);
  }
  return `1907${suffix}`;
}

/**
 * Generates an automatic unique 12-character uppercase hex AHA eCard Code (e.g. "07A4D74F7665").
 */
export function generateEcardCode(): string {
  const bytes = secureRandomBytes(6);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase();
}

/**
 * Builds a real, scannable verification URL pointing to this app's public /verify page
 * with compact certificate parameters so scanning the QR code opens and displays the exact certificate.
 */
export function buildAhaQrPayload(
  record: CertificateRecord,
  originOverride?: string
): string {
  const origin =
    originOverride ||
    (typeof window !== 'undefined' && window.location?.origin
      ? window.location.origin
      : 'https://www.cprverify.org');

  const params = new URLSearchParams();
  const name = record.englishName.trim().toUpperCase();
  const date = record.date.trim();
  const exp = record.expirationDate.trim();
  const inst = record.instructorName.trim();
  const instId = record.instructorId.trim();
  const code = record.ecardCode.trim().toUpperCase();

  if (name) params.set('n', name);
  if (date) params.set('d', date);
  if (exp) params.set('e', exp);
  if (inst) params.set('i', inst);
  if (instId) params.set('id', instId);
  if (code) params.set('c', code);

  return `${origin}/verify?${params.toString()}`;
}

export interface RenderOptions {
  presetId: TemplatePresetId;
  showGuides?: boolean;
  activeField?: FieldKey | null;
  includeSerial: boolean;
  enhancement?: ImageEnhancement;
  /** Optional minimum output width in pixels for print sharpness */
  targetWidth?: number;
}

function drawAhaQrCode(
  ctx: CanvasRenderingContext2D,
  payload: string,
  xPx: number,
  yPx: number,
  sizePx: number,
  darkColor: string,
  showGuides: boolean,
  isActive: boolean,
  canvasWidth: number
): void {
  // Use EC level L for longer verification URLs so modules remain large and effortlessly scannable on print
  const ecLevel = payload.length > 90 ? 'L' : 'M';
  const qr = QRCode.create(payload, { errorCorrectionLevel: ecLevel });
  const modules = qr.modules;
  const count = modules.size;
  if (!count) return;

  const quietPad = Math.max(4, Math.round(sizePx * 0.055));
  const totalBox = sizePx + quietPad * 2;
  const boxLeft = xPx - totalBox / 2;
  const boxTop = yPx - totalBox / 2;

  ctx.save();
  // Clean white quiet-zone square behind QR code matching authentic AHA eCard scan
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(boxLeft, boxTop, totalBox, totalBox);

  const cellSize = sizePx / count;
  const qrLeft = xPx - sizePx / 2;
  const qrTop = yPx - sizePx / 2;

  ctx.fillStyle = darkColor || '#1A1D24';
  for (let row = 0; row < count; row++) {
    for (let col = 0; col < count; col++) {
      if (modules.get(row, col)) {
        // Overlap by 0.4px to eliminate hairline anti-aliasing seams at any canvas scale
        ctx.fillRect(
          qrLeft + col * cellSize,
          qrTop + row * cellSize,
          cellSize + 0.4,
          cellSize + 0.4
        );
      }
    }
  }

  if (showGuides) {
    const pad = Math.max(6, canvasWidth * 0.004);
    ctx.strokeStyle = isActive ? '#9E1B24' : 'rgba(17, 24, 39, 0.45)';
    ctx.lineWidth = Math.max(1.5, canvasWidth * 0.0012);
    ctx.setLineDash(isActive ? [] : [6, 4]);
    ctx.strokeRect(
      boxLeft - pad,
      boxTop - pad,
      totalBox + pad * 2,
      totalBox + pad * 2
    );
    ctx.setLineDash([]);
    ctx.fillStyle = isActive ? '#9E1B24' : '#374151';
    ctx.beginPath();
    ctx.arc(xPx, yPx, Math.max(4, canvasWidth * 0.003), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

/**
 * Draws the full-resolution certificate template and all enabled text/QR fields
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

  // Render text fields in deterministic order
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

  if (options.presetId === 'aha-bls') {
    const ahaFont = '"Inter", Arial, Helvetica, sans-serif';
    drawField('englishName', record.englishName.toUpperCase(), ahaFont, false);
    drawField('date', record.date, ahaFont, false);
    drawField('expirationDate', record.expirationDate, ahaFont, false);
    drawField('instructorName', record.instructorName, ahaFont, false);
    drawField('instructorId', record.instructorId, ahaFont, false);
    drawField('ecardCode', record.ecardCode.toUpperCase(), ahaFont, false);

    // Automatic QR Code per certificate
    const qrCfg = calibration.qrCode;
    const qrX = (qrCfg.x / 100) * width;
    const qrY = (qrCfg.y / 100) * height;
    const qrSize = Math.max(40, (qrCfg.fontSize / 100) * width);
    const qrPayload = buildAhaQrPayload(record);

    drawAhaQrCode(
      ctx,
      qrPayload,
      qrX,
      qrY,
      qrSize,
      qrCfg.color,
      Boolean(options.showGuides),
      options.activeField === 'qrCode',
      width
    );
  } else if (options.presetId === 'sadat') {
    const sadatArabicFont = '"Cairo", sans-serif';
    const sadatDateFont =
      '"Noto Naskh Arabic", "Amiri", "Simplified Arabic", "Traditional Arabic", serif';
    const sadatNumberFont = '"Inter", Arial, Helvetica, sans-serif';
    drawField('arabicName', record.arabicName, sadatArabicFont, true);
    // Keep LTR direction on YYYY/M/D Arabic-Indic dates so year stays left and day stays right
    drawField(
      'periodFrom',
      toArabicIndicDigits(record.periodFrom),
      sadatDateFont,
      false
    );
    drawField(
      'periodTo',
      toArabicIndicDigits(record.periodTo),
      sadatDateFont,
      false
    );
    drawField('date', toArabicIndicDigits(record.date), sadatDateFont, false);
    drawField(
      'certNumber',
      toAsciiDigits(record.certNumber),
      sadatNumberFont,
      false
    );
  } else if (options.presetId === 'sadat-quality') {
    const qualityFont =
      '"Noto Naskh Arabic", Arial, "Simplified Arabic", "Amiri", serif';
    const qualityNumberFont = '"Inter", Arial, Helvetica, sans-serif';
    const title = record.honorificTitle.trim();
    const name = record.arabicName.trim();
    const fullLine = title && name ? `${title} / ${name}` : name || title;
    drawField('arabicName', fullLine, qualityFont, true);
    drawField(
      'periodFrom',
      toArabicIndicDigits(record.periodFrom),
      qualityFont,
      false
    );
    drawField(
      'periodTo',
      toArabicIndicDigits(record.periodTo),
      qualityFont,
      false
    );
    drawField('date', toArabicIndicDigits(record.date), qualityFont, false);
    drawField(
      'certNumber',
      toAsciiDigits(record.certNumber),
      qualityNumberFont,
      false
    );
  } else {
    drawField('englishName', record.englishName, '"Inter", Arial, sans-serif', false);
    drawField('arabicName', record.arabicName, '"Cairo", sans-serif', true);
    drawField('date', record.date, '"Inter", Arial, sans-serif', false);

    if (options.includeSerial && record.serial.trim()) {
      drawField('serial', record.serial, '"JetBrains Mono", "Inter", monospace', false);
    }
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
