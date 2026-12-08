import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  CalibrationSettings,
  CertificateRecord,
  ImageEnhancement,
  TemplatePresetId,
} from '../types/certificate';
import {
  computeAhaExpirationDate,
  ensureCanvasFontsReady,
  formatAhaDate,
  formatEgCprDate,
  formatSadatCertNumber,
  formatSadatDate,
  formatSerialNumber,
  generateEcardCode,
  generateInstructorId,
  parseFlexibleDate,
  renderCertificateToCanvas,
  sanitizeFileName,
} from './canvasRenderer';

/** True 300 DPI A4 Landscape width in pixels (297mm @ 300 DPI = 3508px) */
export const PRINT_EXPORT_WIDTH_LANDSCAPE_PX = 3508;
/** True 300 DPI A4 Portrait width in pixels (210mm @ 300 DPI = 2480px) */
export const PRINT_EXPORT_WIDTH_PORTRAIT_PX = 2480;

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function getPrintTargetWidth(templateImg: HTMLImageElement): number {
  const natW = templateImg.naturalWidth || templateImg.width;
  const natH = templateImg.naturalHeight || templateImg.height;
  return natW >= natH
    ? PRINT_EXPORT_WIDTH_LANDSCAPE_PX
    : PRINT_EXPORT_WIDTH_PORTRAIT_PX;
}

/**
 * Renders a clean (guide-free), ultra-crisp 300 DPI offscreen canvas for export.
 */
async function renderExportCanvas(
  templateImg: HTMLImageElement,
  record: CertificateRecord,
  calibration: CalibrationSettings,
  presetId: TemplatePresetId,
  includeSerial: boolean,
  enhancement?: ImageEnhancement,
  targetWidth?: number
): Promise<HTMLCanvasElement> {
  await ensureCanvasFontsReady();
  const offscreen = document.createElement('canvas');
  renderCertificateToCanvas(offscreen, templateImg, record, calibration, {
    presetId,
    showGuides: false,
    activeField: null,
    includeSerial,
    enhancement,
    targetWidth: targetWidth ?? getPrintTargetWidth(templateImg),
  });
  return offscreen;
}

/**
 * Exports a lossless, 300 DPI print-grade PNG image.
 */
export async function exportSinglePng(
  templateImg: HTMLImageElement,
  record: CertificateRecord,
  calibration: CalibrationSettings,
  presetId: TemplatePresetId,
  includeSerial: boolean,
  enhancement?: ImageEnhancement
): Promise<{ width: number; height: number; fileName: string }> {
  const canvas = await renderExportCanvas(
    templateImg,
    record,
    calibration,
    presetId,
    includeSerial,
    enhancement
  );
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode PNG image.'))),
      'image/png'
    );
  });
  const preferredName =
    presetId === 'sadat' || presetId === 'sadat-quality'
      ? record.arabicName || record.certNumber
      : record.englishName || record.arabicName;
  const fileName = `${sanitizeFileName(preferredName, 'Certificate')}.png`;
  triggerBlobDownload(blob, fileName);
  return { width: canvas.width, height: canvas.height, fileName };
}

/**
 * Exports a print-ready A4 PDF (automatically Portrait or Landscape to match template)
 * with zero margin loss.
 */
export async function exportSinglePdf(
  templateImg: HTMLImageElement,
  record: CertificateRecord,
  calibration: CalibrationSettings,
  presetId: TemplatePresetId,
  includeSerial: boolean,
  enhancement?: ImageEnhancement
): Promise<{ width: number; height: number; fileName: string }> {
  const canvas = await renderExportCanvas(
    templateImg,
    record,
    calibration,
    presetId,
    includeSerial,
    enhancement
  );
  const imgData = canvas.toDataURL('image/png');

  const isLandscape = canvas.width >= canvas.height;
  const pageWidthMm = isLandscape ? 297 : 210;
  const aspect = canvas.height / canvas.width;
  const pageHeightMm = Number((pageWidthMm * aspect).toFixed(2));

  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [pageWidthMm, pageHeightMm],
    compress: true,
  });

  pdf.addImage(imgData, 'PNG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
  const preferredName =
    presetId === 'sadat' || presetId === 'sadat-quality'
      ? record.arabicName || record.certNumber
      : record.englishName || record.arabicName;
  const fileName = `${sanitizeFileName(preferredName, 'Certificate')}.pdf`;
  const pdfBlob = pdf.output('blob');
  triggerBlobDownload(pdfBlob, fileName);
  return { width: canvas.width, height: canvas.height, fileName };
}

/**
 * Generates a downloadable sample Excel (.xlsx) workbook tailored to the active template preset.
 */
export function downloadSampleExcelTemplate(presetId: TemplatePresetId): void {
  if (presetId === 'aha-bls') {
    const sampleRows = [
      {
        English_Name: 'AHMED WAHEED SHAABAN',
        Date_Completed: '2 Dec 2026',
        Instructor_Name: 'Sally Saad Shaaban',
        Instructor_ID: '',
        eCard_Code: '',
      },
      {
        English_Name: 'SARA MAHMOUD HASSAN',
        Date_Completed: '2 Dec 2026',
        Instructor_Name: 'Sally Saad Shaaban',
        Instructor_ID: '',
        eCard_Code: '',
      },
      {
        English_Name: 'MOHAMED FARGHALY AMIN',
        Date_Completed: '2 Dec 2026',
        Instructor_Name: 'Sally Saad Shaaban',
        Instructor_ID: '',
        eCard_Code: '',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
      header: [
        'English_Name',
        'Date_Completed',
        'Instructor_Name',
        'Instructor_ID',
        'eCard_Code',
      ],
    });
    worksheet['!cols'] = [
      { wch: 28 },
      { wch: 16 },
      { wch: 24 },
      { wch: 16 },
      { wch: 16 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'AHA_BLS_Batch');
    XLSX.writeFile(workbook, 'AHA_BLS_Batch_Template.xlsx');
    return;
  }

  if (presetId === 'sadat') {
    const sampleRows = [
      {
        Arabic_Name: 'أحمد وحيد شعبان شريف',
        Period_From: '٢٠٢٥/٨/١٥',
        Period_To: '٢٠٢٦/١/١٥',
        Issue_Date: '٢٠٢٦/٢/١٥',
        Cert_Number: '',
      },
      {
        Arabic_Name: 'سارة محمود حسن علي',
        Period_From: '٢٠٢٥/٨/١٥',
        Period_To: '٢٠٢٦/١/١٥',
        Issue_Date: '٢٠٢٦/٢/١٥',
        Cert_Number: '',
      },
      {
        Arabic_Name: 'محمد فرغلي أمين',
        Period_From: '٢٠٢٥/٨/١٥',
        Period_To: '٢٠٢٦/١/١٥',
        Issue_Date: '٢٠٢٦/٢/١٥',
        Cert_Number: '',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
      header: ['Arabic_Name', 'Period_From', 'Period_To', 'Issue_Date', 'Cert_Number'],
    });
    worksheet['!cols'] = [
      { wch: 30 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Sadat_Batch');
    XLSX.writeFile(workbook, 'Sadat_Academy_Batch_Template.xlsx');
    return;
  }

  if (presetId === 'sadat-quality') {
    const sampleRows = [
      {
        Title: 'الاستاذ',
        Arabic_Name: 'عبدالمحسن مصطفى عبدالمحسن محمد',
        Period_From: '٢٠٢٥/١٠/٣٠',
        Period_To: '٢٠٢٦/١٠/٢٩',
        Issue_Date: '٢٠٢٦/١٠/٢٩',
        Cert_Number: '',
      },
      {
        Title: 'الدكتورة',
        Arabic_Name: 'سارة محمود حسن علي',
        Period_From: '٢٠٢٥/١٠/٣٠',
        Period_To: '٢٠٢٦/١٠/٢٩',
        Issue_Date: '٢٠٢٦/١٠/٢٩',
        Cert_Number: '',
      },
      {
        Title: 'الدكتور',
        Arabic_Name: 'محمد فرغلي أمين',
        Period_From: '٢٠٢٥/١٠/٣٠',
        Period_To: '٢٠٢٦/١٠/٢٩',
        Issue_Date: '٢٠٢٦/١٠/٢٩',
        Cert_Number: '',
      },
    ];

    const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
      header: [
        'Title',
        'Arabic_Name',
        'Period_From',
        'Period_To',
        'Issue_Date',
        'Cert_Number',
      ],
    });
    worksheet['!cols'] = [
      { wch: 14 },
      { wch: 32 },
      { wch: 16 },
      { wch: 16 },
      { wch: 16 },
      { wch: 14 },
    ];

    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Quality_Batch');
    XLSX.writeFile(workbook, 'Sadat_Quality_Batch_Template.xlsx');
    return;
  }

  const sampleRows = [
    {
      'الاسم بالعربي': 'محمد فرغلي أمين',
      'الاسم بالانجليزي': 'Mohamed Farghaly Amin',
      'تاريخ الحصول على الشهادة': '4 October 2026',
    },
    {
      'الاسم بالعربي': 'سارة محمود حسن',
      'الاسم بالانجليزي': 'Sara Mahmoud Hassan',
      'تاريخ الحصول على الشهادة': '4 October 2026',
    },
    {
      'الاسم بالعربي': 'أحمد طارق السيد',
      'الاسم بالانجليزي': 'Ahmed Tarek El-Sayed',
      'تاريخ الحصول على الشهادة': '4 October 2026',
    },
    {
      'الاسم بالعربي': 'نورهان عادل منصور',
      'الاسم بالانجليزي': 'Nourhan Adel Mansour',
      'تاريخ الحصول على الشهادة': '4 October 2026',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: [
      'الاسم بالعربي',
      'الاسم بالانجليزي',
      'تاريخ الحصول على الشهادة',
    ],
  });
  worksheet['!cols'] = [{ wch: 28 }, { wch: 30 }, { wch: 24 }];
  worksheet['!views'] = [{ RTL: true }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'EgCPR_BLS_Batch');
  XLSX.writeFile(workbook, 'EgCPR_BLS_Batch_Template.xlsx');
}

function normalizeHeaderKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670]/g, '') // Strip Arabic diacritics
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]/gu, '');
}

function formatCellAsDateString(
  rawVal: unknown,
  presetId: TemplatePresetId
): string {
  if (rawVal === null || rawVal === undefined || rawVal === '') return '';

  const formatForPreset = (d: Date): string => {
    if (presetId === 'aha-bls') return formatAhaDate(d);
    if (presetId === 'sadat' || presetId === 'sadat-quality') {
      return formatSadatDate(d);
    }
    return formatEgCprDate(d);
  };

  if (rawVal instanceof Date && !Number.isNaN(rawVal.getTime())) {
    // Compensate for Excel UTC midnight rounding quirks (add 12h safe local noon if near midnight)
    const localDate = new Date(
      rawVal.getFullYear(),
      rawVal.getMonth(),
      rawVal.getDate()
    );
    return formatForPreset(localDate);
  }

  if (typeof rawVal === 'number' && rawVal > 20000 && rawVal < 80000) {
    const parsedSerial = XLSX.SSF.parse_date_code(rawVal);
    if (parsedSerial && parsedSerial.y && parsedSerial.m && parsedSerial.d) {
      return formatForPreset(
        new Date(parsedSerial.y, parsedSerial.m - 1, parsedSerial.d)
      );
    }
  }

  const text = String(rawVal).trim();
  if (!text) return '';

  // For Sadat presets, preserve user-entered Arabic/numeric YYYY/M/D directly
  if (presetId === 'sadat' || presetId === 'sadat-quality') {
    return text;
  }

  // For EgCPR / AHA, normalize numeric/ISO/slash/dot dates into clean English display format
  const dotNormalized = text.replace(/\./g, '/');
  const parsed = parseFlexibleDate(dotNormalized);
  if (parsed) {
    return formatForPreset(parsed);
  }

  return text;
}

/**
 * Parses an uploaded .xlsx, .xls, or .csv file into normalized CertificateRecord rows.
 * Supports both Arabic and English headers (e.g. الاسم بالعربي، الاسم بالانجليزي، تاريخ الحصول على الشهادة),
 * real Excel Date cells, and smart content-based auto-detection for custom column names.
 */
export async function parseBatchSpreadsheet(
  file: File,
  fallbackDate: string,
  startingSerialCounter: number,
  fallbackInstructorName = 'Sally Saad Shaaban',
  fallbackInstructorId = '',
  startingSadatCertCounter = 19844,
  fallbackPeriodFrom = '٢٠٢٥/٨/١٥',
  fallbackPeriodTo = '٢٠٢٦/١/١٥',
  fallbackHonorificTitle = 'الاستاذ',
  presetId: TemplatePresetId = 'egcpr'
): Promise<CertificateRecord[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, {
    type: 'array',
    codepage: 65001,
    cellDates: true,
  });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('الملف المرفوع لا يحتوي على أي ورقة عمل.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: true,
  });

  if (!rawRows.length) {
    throw new Error('لم يتم العثور على بيانات متدربين داخل ملف الإكسيل.');
  }

  const pickRawColumn = (
    row: Record<string, unknown>,
    exactCandidates: string[],
    fuzzyTokens: string[] = [],
    excludeTokens: string[] = []
  ): unknown => {
    const entries = Object.entries(row);

    // 1. Exact normalized header match
    for (const candidate of exactCandidates) {
      const target = normalizeHeaderKey(candidate);
      for (const [key, val] of entries) {
        if (normalizeHeaderKey(key) === target) {
          return val;
        }
      }
    }

    // 2. Fuzzy substring match on normalized header
    if (fuzzyTokens.length > 0) {
      for (const token of fuzzyTokens) {
        const normToken = normalizeHeaderKey(token);
        for (const [key, val] of entries) {
          const normKey = normalizeHeaderKey(key);
          if (!normKey.includes(normToken)) continue;
          const excluded = excludeTokens.some((ex) =>
            normKey.includes(normalizeHeaderKey(ex))
          );
          if (!excluded) {
            return val;
          }
        }
      }
    }

    return '';
  };

  const pickString = (
    row: Record<string, unknown>,
    exactCandidates: string[],
    fuzzyTokens: string[] = [],
    excludeTokens: string[] = []
  ): string => {
    const val = pickRawColumn(row, exactCandidates, fuzzyTokens, excludeTokens);
    if (val instanceof Date) return formatCellAsDateString(val, presetId);
    return String(val ?? '').trim();
  };

  const sharedFallbackInstId =
    fallbackInstructorId.trim() || generateInstructorId();
  const records: CertificateRecord[] = [];

  rawRows.forEach((row, index) => {
    let englishName = pickString(
      row,
      [
        'English_Name',
        'English Name',
        'EnglishName',
        'English',
        'Name_EN',
        'Name EN',
        'الاسم بالانجليزي',
        'الاسم بالإنجليزي',
        'الاسم بالانجليزية',
        'الاسم بالإنجليزية',
        'الاسم انجليزي',
        'الاسم إنجليزي',
        'الاسم باللغة الانجليزية',
        'الاسم باللغة الإنجليزية',
        'الاسم بالانجلش',
        'اسم المتدرب بالانجليزي',
        'اسم المتدرب بالإنجليزي',
        'اسم المتدرب بالانجليزية',
        'انجليزي',
        'إنجليزي',
        'Full Name',
        'Name',
      ],
      ['انجليز', 'انجلش', 'english'],
      ['مدرب', 'instructor', 'تاريخ', 'date', 'عربي', 'arabic']
    );

    let arabicName = pickString(
      row,
      [
        'Arabic_Name',
        'Arabic Name',
        'ArabicName',
        'Arabic',
        'Name_AR',
        'Name AR',
        'الاسم بالعربي',
        'الاسم بالعربية',
        'الاسم عربي',
        'الاسم باللغة العربية',
        'اسم المتدرب بالعربي',
        'اسم المتدرب بالعربية',
        'الاسم الثلاثي',
        'الاسم الرباعي',
        'اسم المتدرب',
        'الاسم',
        'عربي',
      ],
      ['عربي', 'arabic'],
      ['انجليز', 'انجلش', 'english', 'مدرب', 'instructor', 'تاريخ', 'date']
    );

    let rawDateVal = pickRawColumn(
      row,
      [
        'تاريخ الحصول على الشهادة',
        'تاريخ الحصول علي الشهادة',
        'تاريخ الحصول على الشهاده',
        'تاريخ الحصول علي الشهاده',
        'تاريخ الشهادة',
        'تاريخ الشهاده',
        'تاريخ الحصول',
        'تاريخ الإصدار',
        'تاريخ الاصدار',
        'تاريخ الصدور',
        'تاريخ الدورة',
        'تاريخ التدريب',
        'التاريخ',
        'تاريخ',
        'Date_Completed',
        'Date Completed',
        'Certificate_Date',
        'Certificate Date',
        'Issue_Date',
        'Issue Date',
        'Date',
      ],
      ['تاريخ', 'date'],
      ['انتهاء', 'expir', 'بداية', 'نهاية', 'فترة', 'from', 'to']
    );

    // 3. Smart content-based fallback for custom/headerless sheets (e.g., 3 unnamed columns)
    if (!englishName && !arabicName) {
      const vals = Object.values(row);
      for (const v of vals) {
        if (v instanceof Date && !rawDateVal) {
          rawDateVal = v;
          continue;
        }
        const s = String(v ?? '').trim();
        if (!s) continue;
        if (!rawDateVal && parseFlexibleDate(s.replace(/\./g, '/'))) {
          rawDateVal = v;
          continue;
        }
        if (!arabicName && /[\u0600-\u06FF]/.test(s)) {
          arabicName = s;
        } else if (!englishName && /[A-Za-z]{2,}/.test(s)) {
          englishName = s;
        }
      }
    }

    const formattedDate =
      formatCellAsDateString(rawDateVal, presetId) || fallbackDate;

    const serial =
      pickString(row, [
        'Serial',
        'Serial_Number',
        'Serial Number',
        'الرقم المسلسل',
        'مسلسل',
        'ID',
      ]) || formatSerialNumber(startingSerialCounter + index);

    const rawExpVal = pickRawColumn(row, [
      'Expiration_Date',
      'Expiration Date',
      'Expires',
      'تاريخ الانتهاء',
    ]);
    const expirationDate =
      formatCellAsDateString(rawExpVal, 'aha-bls') ||
      computeAhaExpirationDate(formattedDate);

    const instructorName =
      pickString(row, [
        'Instructor_Name',
        'Instructor Name',
        'Instructor',
        'اسم المدرب',
        'المدرب',
      ]) || fallbackInstructorName;
    const instructorId =
      pickString(row, ['Instructor_ID', 'Instructor ID', 'InstructorId']) ||
      sharedFallbackInstId;
    const ecardCode =
      pickString(row, ['eCard_Code', 'eCard Code', 'eCardCode', 'eCard']) ||
      generateEcardCode();

    const honorificTitle =
      pickString(row, [
        'Title',
        'Honorific_Title',
        'Honorific Title',
        'Prefix',
        'اللقب',
      ]) || fallbackHonorificTitle;

    const rawPeriodFrom = pickRawColumn(row, [
      'Period_From',
      'Period From',
      'From',
      'الفترة من',
      'من',
    ]);
    const periodFrom =
      formatCellAsDateString(rawPeriodFrom, 'sadat') || fallbackPeriodFrom;

    const rawPeriodTo = pickRawColumn(row, [
      'Period_To',
      'Period To',
      'To',
      'الفترة إلى',
      'الفترة الى',
      'إلى',
      'الى',
    ]);
    const periodTo =
      formatCellAsDateString(rawPeriodTo, 'sadat') || fallbackPeriodTo;

    const certNumber =
      pickString(row, [
        'Cert_Number',
        'Cert Number',
        'Certificate_Number',
        'Certificate Number',
        'رقم الشهادة',
      ]) || formatSadatCertNumber(startingSadatCertCounter + index);

    if (englishName || arabicName) {
      records.push({
        id: `row-${index + 1}-${Date.now()}`,
        englishName,
        arabicName,
        date: formattedDate,
        serial,
        expirationDate,
        instructorName,
        instructorId,
        ecardCode,
        honorificTitle,
        periodFrom,
        periodTo,
        certNumber,
      });
    }
  });

  if (!records.length) {
    throw new Error(
      'لم يتم العثور على صفوف صالحة. تأكد من وجود عمود «الاسم بالعربي» أو «الاسم بالانجليزي» (أو Arabic_Name / English_Name).'
    );
  }

  return records;
}

/**
 * Renders every certificate in the batch at full 300 DPI print resolution
 * and packages them into a single ZIP archive of PNG images.
 */
export async function exportBatchZip(
  templateImg: HTMLImageElement,
  records: CertificateRecord[],
  calibration: CalibrationSettings,
  presetId: TemplatePresetId,
  includeSerial: boolean,
  onProgress?: (completed: number, total: number, currentName: string) => void,
  enhancement?: ImageEnhancement
): Promise<void> {
  await ensureCanvasFontsReady();

  const zip = new JSZip();
  const offscreen = document.createElement('canvas');
  const usedNames = new Map<string, number>();
  const targetWidth = getPrintTargetWidth(templateImg);

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const displayName = rec.englishName || rec.arabicName || `Certificate_${i + 1}`;
    onProgress?.(i, records.length, displayName);

    renderCertificateToCanvas(offscreen, templateImg, rec, calibration, {
      presetId,
      showGuides: false,
      activeField: null,
      includeSerial,
      enhancement,
      targetWidth,
    });

    const blob = await new Promise<Blob>((resolve, reject) => {
      offscreen.toBlob(
        (b) => (b ? resolve(b) : reject(new Error(`Failed to render ${displayName}`))),
        'image/png'
      );
    });

    const preferredName =
      presetId === 'sadat' || presetId === 'sadat-quality'
        ? rec.arabicName || rec.certNumber
        : rec.englishName || rec.arabicName;
    const baseName = sanitizeFileName(preferredName, `Certificate_${i + 1}`);
    const seen = usedNames.get(baseName.toLowerCase()) ?? 0;
    usedNames.set(baseName.toLowerCase(), seen + 1);
    const uniqueFileName = seen === 0 ? `${baseName}.png` : `${baseName}_${seen + 1}.png`;

    zip.file(uniqueFileName, blob);

    // Yield briefly to keep progress UI responsive on large batches
    if (i % 2 === 1) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress?.(records.length, records.length, 'جاري ضغط ملف ZIP...');
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix =
    presetId === 'aha-bls'
      ? 'AHA_BLS_Certificates'
      : presetId === 'sadat-quality'
        ? 'Sadat_Quality_Certificates'
        : presetId === 'sadat'
          ? 'Sadat_Academy_Certificates'
          : 'EgCPR_BLS_Certificates';
  triggerBlobDownload(zipBlob, `${prefix}_${stamp}.zip`);
}

/**
 * Renders every certificate in the batch into a single multi-page print-ready A4 PDF
 * so the user can print the entire group of certificates in one click.
 */
export async function exportBatchPdf(
  templateImg: HTMLImageElement,
  records: CertificateRecord[],
  calibration: CalibrationSettings,
  presetId: TemplatePresetId,
  includeSerial: boolean,
  onProgress?: (completed: number, total: number, currentName: string) => void,
  enhancement?: ImageEnhancement
): Promise<void> {
  await ensureCanvasFontsReady();

  const offscreen = document.createElement('canvas');
  const natW = templateImg.naturalWidth || templateImg.width;
  const natH = templateImg.naturalHeight || templateImg.height;
  const isLandscape = natW >= natH;
  const pageWidthMm = isLandscape ? 297 : 210;
  const pageHeightMm = Number((pageWidthMm * (natH / natW)).toFixed(2));
  // Crisp high-res width balanced for multi-page PDF file size
  const targetWidth = isLandscape ? 2480 : 1800;

  const pdf = new jsPDF({
    orientation: isLandscape ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [pageWidthMm, pageHeightMm],
    compress: true,
  });

  for (let i = 0; i < records.length; i++) {
    const rec = records[i];
    const displayName = rec.englishName || rec.arabicName || `Certificate_${i + 1}`;
    onProgress?.(i, records.length, displayName);

    renderCertificateToCanvas(offscreen, templateImg, rec, calibration, {
      presetId,
      showGuides: false,
      activeField: null,
      includeSerial,
      enhancement,
      targetWidth,
    });

    const imgData = offscreen.toDataURL('image/jpeg', 0.94);
    if (i > 0) {
      pdf.addPage([pageWidthMm, pageHeightMm], isLandscape ? 'landscape' : 'portrait');
    }
    pdf.addImage(imgData, 'JPEG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');

    if (i % 2 === 1) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress?.(records.length, records.length, 'جاري تجهيز ملف PDF...');
  const pdfBlob = pdf.output('blob');
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix =
    presetId === 'aha-bls'
      ? 'AHA_BLS_Certificates'
      : presetId === 'sadat-quality'
        ? 'Sadat_Quality_Certificates'
        : presetId === 'sadat'
          ? 'Sadat_Academy_Certificates'
          : 'EgCPR_BLS_Certificates';
  triggerBlobDownload(pdfBlob, `${prefix}_${stamp}.pdf`);
}
