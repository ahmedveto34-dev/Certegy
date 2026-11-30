import JSZip from 'jszip';
import { jsPDF } from 'jspdf';
import * as XLSX from 'xlsx';
import {
  CalibrationSettings,
  CertificateRecord,
  ImageEnhancement,
} from '../types/certificate';
import {
  ensureCanvasFontsReady,
  formatSerialNumber,
  renderCertificateToCanvas,
  sanitizeFileName,
} from './canvasRenderer';

/** True 300 DPI A4 Landscape width in pixels (297mm @ 300 DPI = 3508px) */
export const PRINT_EXPORT_WIDTH_PX = 3508;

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

/**
 * Renders a clean (guide-free), ultra-crisp 300 DPI offscreen canvas for export.
 */
async function renderExportCanvas(
  templateImg: HTMLImageElement,
  record: CertificateRecord,
  calibration: CalibrationSettings,
  includeSerial: boolean,
  enhancement?: ImageEnhancement,
  targetWidth = PRINT_EXPORT_WIDTH_PX
): Promise<HTMLCanvasElement> {
  await ensureCanvasFontsReady();
  const offscreen = document.createElement('canvas');
  renderCertificateToCanvas(offscreen, templateImg, record, calibration, {
    showGuides: false,
    activeField: null,
    includeSerial,
    enhancement,
    targetWidth,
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
  includeSerial: boolean,
  enhancement?: ImageEnhancement
): Promise<{ width: number; height: number; fileName: string }> {
  const canvas = await renderExportCanvas(
    templateImg,
    record,
    calibration,
    includeSerial,
    enhancement,
    PRINT_EXPORT_WIDTH_PX
  );
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Could not encode PNG image.'))),
      'image/png'
    );
  });
  const fileName = `${sanitizeFileName(record.englishName, 'Certificate')}.png`;
  triggerBlobDownload(blob, fileName);
  return { width: canvas.width, height: canvas.height, fileName };
}

/**
 * Exports a print-ready A4 Landscape PDF (300 DPI lossless PNG embedded)
 * matching the exact canvas aspect ratio with zero margin loss.
 */
export async function exportSinglePdf(
  templateImg: HTMLImageElement,
  record: CertificateRecord,
  calibration: CalibrationSettings,
  includeSerial: boolean,
  enhancement?: ImageEnhancement
): Promise<{ width: number; height: number; fileName: string }> {
  const canvas = await renderExportCanvas(
    templateImg,
    record,
    calibration,
    includeSerial,
    enhancement,
    PRINT_EXPORT_WIDTH_PX
  );
  const imgData = canvas.toDataURL('image/png');

  const pageWidthMm = 297;
  const aspect = canvas.height / canvas.width;
  const pageHeightMm = Number((pageWidthMm * aspect).toFixed(2));

  const pdf = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: [pageWidthMm, pageHeightMm],
    compress: true,
  });

  pdf.addImage(imgData, 'PNG', 0, 0, pageWidthMm, pageHeightMm, undefined, 'FAST');
  const fileName = `${sanitizeFileName(record.englishName, 'Certificate')}.pdf`;
  const pdfBlob = pdf.output('blob');
  triggerBlobDownload(pdfBlob, fileName);
  return { width: canvas.width, height: canvas.height, fileName };
}

/**
 * Generates a downloadable sample Excel (.xlsx) workbook with the expected columns.
 */
export function downloadSampleExcelTemplate(): void {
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
 */
export async function parseBatchSpreadsheet(
  file: File,
  fallbackDate: string,
  startingSerialCounter: number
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

  const pickColumn = (row: Record<string, unknown>, candidates: string[]): string => {
    const entries = Object.entries(row);
    for (const candidate of candidates) {
      const target = candidate.toLowerCase().replace(/[^a-z0-9]/g, '');
      for (const [key, val] of entries) {
        const normalizedKey = key.toLowerCase().replace(/[^a-z0-9]/g, '');
        if (normalizedKey === target) {
          return String(val ?? '').trim();
        }
      }
    }
    return '';
  };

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
    ]);
    const date =
      pickColumn(row, ['Date', 'Issue_Date', 'Issue Date', 'Certificate_Date']) ||
      fallbackDate;
    const serial =
      pickColumn(row, ['Serial', 'Serial_Number', 'Serial Number', 'ID']) ||
      formatSerialNumber(startingSerialCounter + index);

    if (englishName || arabicName) {
      records.push({
        id: `row-${index + 1}-${Date.now()}`,
        englishName,
        arabicName,
        date,
        serial,
      });
    }
  });

  if (!records.length) {
    throw new Error(
      'Could not find valid rows. Ensure columns are named English_Name, Arabic_Name, and Date.'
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

    const baseName = sanitizeFileName(rec.englishName, `Certificate_${i + 1}`);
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
  triggerBlobDownload(zipBlob, `EgCPR_Certificates_${stamp}.zip`);
}
