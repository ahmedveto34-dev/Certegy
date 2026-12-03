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
  formatSadatCertNumber,
  formatSerialNumber,
  generateEcardCode,
  generateInstructorId,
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
      English_Name: 'Mohamed Farghaly Amin',
      Arabic_Name: 'محمد فرغلي أمين',
      Date: '4 October 2026',
      Serial: 'CERT-2026-001',
    },
    {
      English_Name: 'Sara Mahmoud Hassan',
      Arabic_Name: 'سارة محمود حسن',
      Date: '4 October 2026',
      Serial: 'CERT-2026-002',
    },
    {
      English_Name: 'Ahmed Tarek El-Sayed',
      Arabic_Name: 'أحمد طارق السيد',
      Date: '4 October 2026',
      Serial: 'CERT-2026-003',
    },
    {
      English_Name: 'Nourhan Adel Mansour',
      Arabic_Name: 'نورهان عادل منصور',
      Date: '4 October 2026',
      Serial: 'CERT-2026-004',
    },
  ];

  const worksheet = XLSX.utils.json_to_sheet(sampleRows, {
    header: ['English_Name', 'Arabic_Name', 'Date', 'Serial'],
  });
  worksheet['!cols'] = [{ wch: 28 }, { wch: 24 }, { wch: 18 }, { wch: 16 }];

  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Certificates');
  XLSX.writeFile(workbook, 'Certificate_Batch_Template.xlsx');
}

/**
 * Parses an uploaded .xlsx or .csv file into normalized CertificateRecord rows.
 * For AHA BLS rows, auto-computes +2yr Expiration Date and auto-generates unique eCard Code / Instructor ID if blank.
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
  fallbackHonorificTitle = 'الاستاذ'
): Promise<CertificateRecord[]> {
  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', codepage: 65001 });
  const firstSheetName = workbook.SheetNames[0];
  if (!firstSheetName) {
    throw new Error('The uploaded file contains no worksheets.');
  }

  const sheet = workbook.Sheets[firstSheetName];
  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
    defval: '',
    raw: false,
  });

  if (!rawRows.length) {
    throw new Error('No trainee records were found in the uploaded file.');
  }

  const normalizeKey = (s: string) =>
    s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

  const pickColumn = (row: Record<string, unknown>, candidates: string[]): string => {
    const entries = Object.entries(row);
    for (const candidate of candidates) {
      const target = normalizeKey(candidate);
      for (const [key, val] of entries) {
        if (normalizeKey(key) === target) {
          return String(val ?? '').trim();
        }
      }
    }
    return '';
  };

  const sharedFallbackInstId = fallbackInstructorId.trim() || generateInstructorId();
  const records: CertificateRecord[] = [];
  rawRows.forEach((row, index) => {
    const englishName = pickColumn(row, [
      'English_Name',
      'English Name',
      'EnglishName',
      'Name',
      'Full Name',
    ]);
    const arabicName = pickColumn(row, [
      'Arabic_Name',
      'Arabic Name',
      'ArabicName',
      'الاسم',
      'اسم المتدرب',
    ]);
    const date =
      pickColumn(row, [
        'Date_Completed',
        'Date Completed',
        'Issue_Date',
        'Issue Date',
        'Date',
        'Certificate_Date',
        'تاريخ الصدور',
        'التاريخ',
      ]) || fallbackDate;
    const serial =
      pickColumn(row, ['Serial', 'Serial_Number', 'Serial Number', 'ID']) ||
      formatSerialNumber(startingSerialCounter + index);

    const expirationDate =
      pickColumn(row, ['Expiration_Date', 'Expiration Date', 'Expires']) ||
      computeAhaExpirationDate(date);
    const instructorName =
      pickColumn(row, ['Instructor_Name', 'Instructor Name', 'Instructor']) ||
      fallbackInstructorName;
    const instructorId =
      pickColumn(row, ['Instructor_ID', 'Instructor ID', 'InstructorId']) ||
      sharedFallbackInstId;
    const ecardCode =
      pickColumn(row, ['eCard_Code', 'eCard Code', 'eCardCode', 'eCard']) ||
      generateEcardCode();

    const honorificTitle =
      pickColumn(row, [
        'Title',
        'Honorific_Title',
        'Honorific Title',
        'Prefix',
        'اللقب',
      ]) || fallbackHonorificTitle;
    const periodFrom =
      pickColumn(row, ['Period_From', 'Period From', 'From', 'الفترة من', 'من']) ||
      fallbackPeriodFrom;
    const periodTo =
      pickColumn(row, ['Period_To', 'Period To', 'To', 'الفترة إلى', 'الفترة الى', 'إلى', 'الى']) ||
      fallbackPeriodTo;
    const certNumber =
      pickColumn(row, [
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
        date,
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
      'Could not find valid rows. Ensure columns include English_Name or Arabic_Name.'
    );
  }

  return records;
}

/**
 * Renders every certificate in the batch at full native resolution
 * and packages them into a single ZIP file named by each trainee's English Name.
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
    if (i % 3 === 2) {
      await new Promise((r) => setTimeout(r, 0));
    }
  }

  onProgress?.(records.length, records.length, 'Compressing ZIP archive...');
  const zipBlob = await zip.generateAsync({ type: 'blob' });
  const stamp = new Date().toISOString().slice(0, 10);
  const prefix =
    presetId === 'aha-bls'
      ? 'AHA_BLS_Certificates'
      : presetId === 'sadat-quality'
        ? 'Sadat_Quality_Certificates'
        : presetId === 'sadat'
          ? 'Sadat_Academy_Certificates'
          : 'EgCPR_Certificates';
  triggerBlobDownload(zipBlob, `${prefix}_${stamp}.zip`);
}
