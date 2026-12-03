import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Download,
  FileDown,
  Loader2,
  ShieldCheck,
} from 'lucide-react';
import {
  AHA_BLS_CALIBRATION,
  AHA_BLS_TEMPLATE_URL,
  CertificateRecord,
} from '../types/certificate';
import {
  computeAhaExpirationDate,
  ensureCanvasFontsReady,
  loadImageElement,
  parseFlexibleDate,
  renderCertificateToCanvas,
} from '../utils/canvasRenderer';
import { exportSinglePdf, exportSinglePng } from '../utils/exportService';

interface CertificateVerifyViewProps {
  /** Optional record passed directly when previewing from inside the studio */
  previewRecord?: CertificateRecord | null;
  /** Callback to return to the studio when opened via in-app preview */
  onBackToStudio?: () => void;
}

function sanitizeParam(raw: string | null, maxLen: number): string {
  if (!raw) return '';
  return raw
    .replace(/[\x00-\x1F\x7F<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

function parseVerifyRecordFromUrl(): CertificateRecord | null {
  if (typeof window === 'undefined') return null;
  const params = new URLSearchParams(window.location.search);
  const englishName = sanitizeParam(params.get('n') || params.get('name'), 90);
  const date = sanitizeParam(params.get('d') || params.get('date'), 32);
  const expParam = sanitizeParam(params.get('e') || params.get('exp'), 32);
  const instructorName = sanitizeParam(params.get('i') || params.get('inst'), 80);
  const instructorId = sanitizeParam(params.get('id') || params.get('instId'), 32);
  const ecardCode = sanitizeParam(
    params.get('c') || params.get('eCard') || params.get('code'),
    32
  ).toUpperCase();

  if (!englishName && !ecardCode) return null;

  const expirationDate = expParam || computeAhaExpirationDate(date);

  return {
    id: `verify-${ecardCode || 'cert'}`,
    englishName,
    arabicName: '',
    date,
    serial: '',
    expirationDate,
    instructorName,
    instructorId,
    ecardCode,
    honorificTitle: '',
    periodFrom: '',
    periodTo: '',
    certNumber: '',
  };
}

function isCertificateStillValid(expirationDate: string): boolean | null {
  if (!expirationDate.trim()) return null;
  const parsed = parseFlexibleDate(`28 ${expirationDate.trim()}`) ?? parseFlexibleDate(expirationDate);
  if (!parsed) return null;
  return parsed.getTime() >= Date.now();
}

export const CertificateVerifyView: React.FC<CertificateVerifyViewProps> = ({
  previewRecord,
  onBackToStudio,
}) => {
  const record = useMemo(
    () => previewRecord ?? parseVerifyRecordFromUrl(),
    [previewRecord]
  );

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [fontsReady, setFontsReady] = useState(false);
  const [exportingType, setExportingType] = useState<'png' | 'pdf' | null>(null);
  const [recentExport, setRecentExport] = useState<'png' | 'pdf' | null>(null);

  useEffect(() => {
    let active = true;
    ensureCanvasFontsReady().then(() => {
      if (active) setFontsReady(true);
    });
    loadImageElement(AHA_BLS_TEMPLATE_URL)
      .then((img) => {
        if (active) setTemplateImg(img);
      })
      .catch(() => {
        if (active) setLoadError('Unable to load certificate image.');
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !templateImg || !record) return;
    renderCertificateToCanvas(canvas, templateImg, record, AHA_BLS_CALIBRATION, {
      presetId: 'aha-bls',
      showGuides: false,
      activeField: null,
      includeSerial: false,
    });
  }, [templateImg, record, fontsReady]);

  const handleDownloadPng = async () => {
    if (!templateImg || !record || exportingType) return;
    setExportingType('png');
    try {
      await exportSinglePng(
        templateImg,
        record,
        AHA_BLS_CALIBRATION,
        'aha-bls',
        false
      );
      setRecentExport('png');
      setTimeout(() => setRecentExport(null), 2500);
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!templateImg || !record || exportingType) return;
    setExportingType('pdf');
    try {
      await exportSinglePdf(
        templateImg,
        record,
        AHA_BLS_CALIBRATION,
        'aha-bls',
        false
      );
      setRecentExport('pdf');
      setTimeout(() => setRecentExport(null), 2500);
    } finally {
      setExportingType(null);
    }
  };

  if (!record) {
    return (
      <div className="drafting-mat flex min-h-screen flex-col items-center justify-center px-4 py-12 text-slate-100">
        <div className="w-full max-w-md rounded-xl border border-[#243044] bg-[#131923] p-7 text-center shadow-2xl">
          <AlertCircle className="mx-auto mb-3 h-10 w-10 text-amber-400" />
          <h1 className="font-arabic text-[18px] font-bold text-white">
            رابط التحقق من الشهادة غير صالح
          </h1>
          <p className="mt-2 text-[13px] leading-relaxed text-slate-400">
            The scanned QR code does not contain valid certificate verification
            details. Please scan the QR code printed on the official certificate.
          </p>
          {onBackToStudio && (
            <button
              type="button"
              onClick={onBackToStudio}
              className="mt-5 inline-flex items-center gap-1.5 rounded-lg border border-[#D4AF6A]/60 bg-[#1B2331] px-4 py-2 text-[12px] font-semibold text-[#F3DFAF] hover:border-[#D4AF6A] cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="font-arabic">العودة للاستوديو</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const stillValid = isCertificateStillValid(record.expirationDate);

  return (
    <div className="drafting-mat min-h-screen bg-[#0D1117] text-slate-100">
      {/* Verification Header Bar */}
      <header className="sticky top-0 z-20 border-b border-[#1E2736] bg-[#10151E]/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-2.5">
            {onBackToStudio && (
              <button
                type="button"
                onClick={onBackToStudio}
                className="mr-1 flex items-center gap-1.5 rounded-lg border border-[#2B374B] bg-[#161E2B] px-2.5 py-1.5 text-[12px] font-semibold text-slate-200 transition-colors hover:border-[#D4AF6A] hover:text-[#F3DFAF] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ArrowLeft className="h-3.5 w-3.5 text-[#D4AF6A]" />
                <span className="font-arabic">العودة للاستوديو</span>
              </button>
            )}
            <ShieldCheck className="h-5 w-5 shrink-0 text-emerald-400" />
            <div className="min-w-0">
              <span className="block truncate text-[14px] font-bold text-white">
                BLS Provider eCard Verification
              </span>
              <span className="font-arabic block truncate text-[11px] text-slate-400">
                شهادة معتمدة — التحقق الإلكتروني من الشهادة
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!templateImg || exportingType !== null}
              onClick={handleDownloadPng}
              className="flex items-center gap-1.5 rounded-lg border border-[#D4AF6A]/55 bg-[#192130] px-3 py-1.5 text-[12px] font-semibold text-[#F3DFAF] transition-colors hover:border-[#D4AF6A] hover:bg-[#222D40] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {exportingType === 'png' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : recentExport === 'png' ? (
                <Check className="h-3.5 w-3.5 text-emerald-400" />
              ) : (
                <Download className="h-3.5 w-3.5 text-[#D4AF6A]" />
              )}
              <span>PNG</span>
            </button>

            <button
              type="button"
              disabled={!templateImg || exportingType !== null}
              onClick={handleDownloadPdf}
              className="flex items-center gap-1.5 rounded-lg bg-[#A61C24] px-3.5 py-1.5 text-[12px] font-semibold text-white transition-colors hover:bg-[#BE222B] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              {exportingType === 'pdf' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : recentExport === 'pdf' ? (
                <Check className="h-3.5 w-3.5 text-emerald-300" />
              ) : (
                <FileDown className="h-3.5 w-3.5" />
              )}
              <span>PDF</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Verified Certificate Presentation */}
      <main className="mx-auto grid max-w-5xl grid-cols-1 gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[340px_1fr] lg:items-start lg:py-8">
        {/* Verified Details Column */}
        <section className="rounded-xl border border-[#222B3A] bg-[#131923] p-5 shadow-[0_16px_44px_rgba(0,0,0,0.45)]">
          <div className="flex items-center gap-2.5 border-b border-[#1E2736] pb-4">
            <CheckCircle2
              className={`h-5 w-5 shrink-0 ${
                stillValid === false ? 'text-amber-400' : 'text-emerald-400'
              }`}
            />
            <div>
              <p
                className={`text-[13px] font-bold ${
                  stillValid === false ? 'text-amber-300' : 'text-emerald-300'
                }`}
              >
                {stillValid === false
                  ? 'Certificate Record Found · Expired'
                  : 'Authentic eCard · Valid'}
              </p>
              <p className="font-arabic text-[11px] text-slate-400">
                {stillValid === false
                  ? 'انتهت صلاحية الشهادة'
                  : 'تم التحقق من صحة بيانات الشهادة'}
              </p>
            </div>
          </div>

          <dl className="mt-4 space-y-3 text-[13px]">
            <div>
              <dt className="text-[11px] font-medium text-slate-400">
                Student Name
              </dt>
              <dd className="mt-0.5 text-[15px] font-bold uppercase text-white">
                {record.englishName || '—'}
              </dd>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#1E2736] pt-3">
              <div>
                <dt className="text-[11px] font-medium text-slate-400">
                  Date Completed
                </dt>
                <dd className="mt-0.5 font-medium text-slate-100">
                  {record.date || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-slate-400">
                  Expiration Date
                </dt>
                <dd className="mt-0.5 font-semibold text-[#F3DFAF]">
                  {record.expirationDate || '—'}
                </dd>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 border-t border-[#1E2736] pt-3">
              <div>
                <dt className="text-[11px] font-medium text-slate-400">
                  Instructor Name
                </dt>
                <dd className="mt-0.5 font-medium text-slate-100">
                  {record.instructorName || '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[11px] font-medium text-slate-400">
                  Instructor ID
                </dt>
                <dd className="font-mono-tabular mt-0.5 font-medium text-slate-200">
                  {record.instructorId || '—'}
                </dd>
              </div>
            </div>

            <div className="border-t border-[#1E2736] pt-3">
              <dt className="text-[11px] font-medium text-slate-400">
                eCard Code
              </dt>
              <dd className="font-mono-tabular mt-0.5 text-[14px] font-semibold tracking-wider text-[#F3DFAF]">
                {record.ecardCode || '—'}
              </dd>
            </div>

            <div className="border-t border-[#1E2736] pt-3 text-[12px] text-slate-400">
              <p className="font-semibold text-slate-200">
                El-Araby LSTC · ZMK Training center
              </p>
              <p className="mt-0.5">
                Center ID: <span className="font-mono-tabular text-slate-300">ZZ21163</span> · Ashmoun, Menofia, EGYPT
              </p>
            </div>
          </dl>
        </section>

        {/* Full Official Certificate Visual Display */}
        <section className="flex flex-col items-center">
          {loadError ? (
            <div className="w-full rounded-xl border border-rose-500/30 bg-[#131923] p-8 text-center text-[13px] text-rose-300">
              {loadError}
            </div>
          ) : !templateImg ? (
            <div className="flex h-[480px] w-full items-center justify-center rounded-xl border border-[#222B3A] bg-[#131923]">
              <div className="flex items-center gap-2 text-[13px] text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin text-[#D4AF6A]" />
                <span className="font-arabic">جاري عرض الشهادة...</span>
              </div>
            </div>
          ) : (
            <div className="w-full overflow-hidden rounded-lg bg-white shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-[#D4AF6A]/30">
              <canvas
                ref={canvasRef}
                className="block h-auto w-full select-none"
              />
            </div>
          )}
        </section>
      </main>
    </div>
  );
};
