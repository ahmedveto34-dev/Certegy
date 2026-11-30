import React, { useCallback, useEffect, useState } from 'react';
import { Check, Download, FileDown, FilePlus2, Loader2, Lock } from 'lucide-react';
import { BatchModePanel } from './components/BatchModePanel';
import { CalibrationDrawer } from './components/CalibrationDrawer';
import { CertificateCanvas } from './components/CertificateCanvas';
import { PasscodeGate } from './components/PasscodeGate';
import { SingleModePanel } from './components/SingleModePanel';
import { TemplateManager } from './components/TemplateManager';
import {
  CalibrationSettings,
  CertificateRecord,
  DEFAULT_CALIBRATION,
  DEFAULT_ENHANCEMENT,
  DEFAULT_TEMPLATE_URL,
  FieldCalibration,
  FieldKey,
  ImageEnhancement,
  STANDARD_PRESET_CALIBRATION,
  STORAGE_KEYS,
  TemplateConfig,
} from './types/certificate';
import { formatSerialNumber, loadImageElement } from './utils/canvasRenderer';
import {
  downloadSampleExcelTemplate,
  exportBatchZip,
  exportSinglePdf,
  exportSinglePng,
  parseBatchSpreadsheet,
} from './utils/exportService';

type EntryMode = 'single' | 'batch';

function loadSavedCalibration(): CalibrationSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.CALIBRATION);
    if (!raw) return DEFAULT_CALIBRATION;
    const parsed = JSON.parse(raw) as Partial<CalibrationSettings>;
    return {
      englishName: { ...DEFAULT_CALIBRATION.englishName, ...parsed.englishName },
      arabicName: { ...DEFAULT_CALIBRATION.arabicName, ...parsed.arabicName },
      date: { ...DEFAULT_CALIBRATION.date, ...parsed.date },
      serial: { ...DEFAULT_CALIBRATION.serial, ...parsed.serial },
    };
  } catch {
    return DEFAULT_CALIBRATION;
  }
}

function loadSavedSerialCounter(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SERIAL_COUNTER);
    const n = raw ? parseInt(raw, 10) : 1;
    return Number.isFinite(n) && n > 0 ? n : 1;
  } catch {
    return 1;
  }
}

function loadSavedSerialEnabled(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEYS.SERIAL_ENABLED) === 'true';
  } catch {
    return false;
  }
}

function loadSavedEnhancement(): ImageEnhancement {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ENHANCEMENT);
    if (!raw) return DEFAULT_ENHANCEMENT;
    return { ...DEFAULT_ENHANCEMENT, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_ENHANCEMENT;
  }
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function persistTemplateSafely(
  dataUrl: string,
  fileName: string,
  img: HTMLImageElement
): boolean {
  try {
    localStorage.setItem(STORAGE_KEYS.TEMPLATE_DATA, dataUrl);
    localStorage.setItem(STORAGE_KEYS.TEMPLATE_NAME, fileName);
    return true;
  } catch {
    try {
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      const ctx = c.getContext('2d');
      if (!ctx) return false;
      ctx.drawImage(img, 0, 0);
      const compact = c.toDataURL('image/jpeg', 0.9);
      localStorage.setItem(STORAGE_KEYS.TEMPLATE_DATA, compact);
      localStorage.setItem(STORAGE_KEYS.TEMPLATE_NAME, fileName);
      return true;
    } catch {
      return false;
    }
  }
}

export default function App() {
  // Server-verified in-memory passcode session (never persisted to localStorage)
  const [authChecking, setAuthChecking] = useState<boolean>(true);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean>(true);
  const [authToken, setAuthToken] = useState<string | null>(null);

  const [mode, setMode] = useState<EntryMode>('single');

  // Template state
  const [template, setTemplate] = useState<TemplateConfig>({
    src: DEFAULT_TEMPLATE_URL,
    name: 'EgCPR Official BLS Certificate',
    isDefault: true,
    width: 1200,
    height: 896,
  });
  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [templateDrawerOpen, setTemplateDrawerOpen] = useState<boolean>(false);

  // Single certificate data
  const [serialCounter, setSerialCounter] = useState<number>(loadSavedSerialCounter);
  const [includeSerial, setIncludeSerial] = useState<boolean>(loadSavedSerialEnabled);
  const [singleRecord, setSingleRecord] = useState<CertificateRecord>(() => ({
    id: 'single-active',
    englishName: 'Mohamed Farghaly Amin',
    arabicName: 'محمد فرغلي أمين',
    date: '4 October 2026',
    serial: formatSerialNumber(loadSavedSerialCounter()),
  }));

  // Batch certificate data
  const [batchRecords, setBatchRecords] = useState<CertificateRecord[]>([]);
  const [selectedBatchIdx, setSelectedBatchIdx] = useState<number>(0);
  const [batchError, setBatchError] = useState<string | null>(null);

  // Calibration & Enhancement state
  const [calibration, setCalibration] = useState<CalibrationSettings>(loadSavedCalibration);
  const [enhancement, setEnhancement] = useState<ImageEnhancement>(loadSavedEnhancement);
  const [calibrationOpen, setCalibrationOpen] = useState<boolean>(false);
  const [activeField, setActiveField] = useState<FieldKey>('englishName');
  const [showGuides, setShowGuides] = useState<boolean>(false);

  // Export & certificate creation states
  const [certificateGenerated, setCertificateGenerated] = useState<boolean>(false);
  const [highlightCanvas, setHighlightCanvas] = useState<boolean>(false);
  const [newCertFocusTick, setNewCertFocusTick] = useState<number>(0);
  const canvasStageRef = React.useRef<HTMLElement | null>(null);
  const [exportingType, setExportingType] = useState<'png' | 'pdf' | 'zip' | null>(null);
  const [recentExport, setRecentExport] = useState<'png' | 'pdf' | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{
    completed: number;
    total: number;
    label: string;
  } | null>(null);

  // Check server-side passcode configuration on mount
  useEffect(() => {
    let cancelled = false;
    const checkAuthStatus = async () => {
      try {
        const res = await fetch('/api/auth/status', { cache: 'no-store' });
        if (res.ok) {
          const data = (await res.json()) as {
            configured?: boolean;
            authenticated?: boolean;
          };
          if (!cancelled) {
            setPasscodeConfigured(Boolean(data.configured));
          }
        }
      } catch {
        // Keep gate locked if server status cannot be reached
      } finally {
        if (!cancelled) setAuthChecking(false);
      }
    };
    checkAuthStatus();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleAuthenticated = useCallback((token: string) => {
    setPasscodeConfigured(true);
    setAuthToken(token);
  }, []);

  const handleLockStudio = useCallback(async () => {
    const tokenToRevoke = authToken;
    setAuthToken(null);
    setCertificateGenerated(false);
    setShowGuides(false);
    if (tokenToRevoke) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tokenToRevoke}` },
        });
      } catch {
        // Ignore network errors on logout; token is already cleared from memory
      }
    }
  }, [authToken]);

  // Hydrate persisted template from localStorage (or fall back to built-in EgCPR HD template)
  useEffect(() => {
    let cancelled = false;

    const initTemplate = async () => {
      const savedData = localStorage.getItem(STORAGE_KEYS.TEMPLATE_DATA);
      const savedName = localStorage.getItem(STORAGE_KEYS.TEMPLATE_NAME);

      if (savedData) {
        try {
          const img = await loadImageElement(savedData);
          if (!cancelled) {
            setTemplateImg(img);
            setTemplate({
              src: savedData,
              name: savedName || 'Custom Template',
              isDefault: false,
              width: img.naturalWidth,
              height: img.naturalHeight,
            });
            return;
          }
        } catch {
          localStorage.removeItem(STORAGE_KEYS.TEMPLATE_DATA);
          localStorage.removeItem(STORAGE_KEYS.TEMPLATE_NAME);
        }
      }

      try {
        const defaultImg = await loadImageElement(DEFAULT_TEMPLATE_URL);
        if (!cancelled) {
          setTemplateImg(defaultImg);
          setTemplate({
            src: DEFAULT_TEMPLATE_URL,
            name: 'EgCPR Official BLS Certificate',
            isDefault: true,
            width: defaultImg.naturalWidth,
            height: defaultImg.naturalHeight,
          });
        }
      } catch {
        if (!cancelled) {
          setTemplateError('Could not load default certificate template.');
        }
      }
    };

    initTemplate();
    return () => {
      cancelled = true;
    };
  }, []);

  // Persist calibration & enhancement automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.CALIBRATION, JSON.stringify(calibration));
      localStorage.setItem(STORAGE_KEYS.ENHANCEMENT, JSON.stringify(enhancement));
    } catch {
      // Ignore quota errors
    }
  }, [calibration, enhancement]);

  // Persist serial settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SERIAL_ENABLED, String(includeSerial));
      localStorage.setItem(STORAGE_KEYS.SERIAL_COUNTER, String(serialCounter));
    } catch {
      // Ignore storage errors
    }
  }, [includeSerial, serialCounter]);

  const activeRecord: CertificateRecord =
    mode === 'batch' && batchRecords.length > 0
      ? batchRecords[Math.min(selectedBatchIdx, batchRecords.length - 1)]
      : singleRecord;

  const handleUploadTemplate = useCallback(async (file: File) => {
    setTemplateError(null);
    try {
      const dataUrl = await fileToDataUrl(file);
      const img = await loadImageElement(dataUrl);
      const saved = persistTemplateSafely(dataUrl, file.name, img);
      setTemplateImg(img);
      setTemplate({
        src: dataUrl,
        name: file.name,
        isDefault: false,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
      if (!saved) {
        setTemplateError(
          'Loaded for this session, but the file is too large to persist in localStorage.'
        );
      }
    } catch {
      setTemplateError('Unable to read the selected image file. Please try PNG or JPG.');
    }
  }, []);

  const handleResetTemplate = useCallback(async () => {
    setTemplateError(null);
    localStorage.removeItem(STORAGE_KEYS.TEMPLATE_DATA);
    localStorage.removeItem(STORAGE_KEYS.TEMPLATE_NAME);
    try {
      const img = await loadImageElement(DEFAULT_TEMPLATE_URL);
      setTemplateImg(img);
      setTemplate({
        src: DEFAULT_TEMPLATE_URL,
        name: 'EgCPR Official BLS Certificate',
        isDefault: true,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    } catch {
      setTemplateError('Failed to restore built-in EgCPR template.');
    }
  }, []);

  const handleUpdateField = useCallback(
    (field: FieldKey, patch: Partial<FieldCalibration>) => {
      setCalibration((prev) => ({
        ...prev,
        [field]: { ...prev[field], ...patch },
      }));
    },
    []
  );

  const handleIncrementSerial = useCallback(() => {
    setSerialCounter((prev) => {
      const next = prev + 1;
      setSingleRecord((r) => ({ ...r, serial: formatSerialNumber(next) }));
      return next;
    });
  }, []);

  const handleGenerateCertificate = useCallback(() => {
    setShowGuides(false);
    setCertificateGenerated(true);
    setHighlightCanvas(true);
    setExportNotice('تم إعداد الشهادة بنجاح — Ready to export');
    if (window.innerWidth < 1024) {
      canvasStageRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
    setTimeout(() => {
      setHighlightCanvas(false);
    }, 1600);
    setTimeout(() => {
      setExportNotice((prev) =>
        prev === 'تم إعداد الشهادة بنجاح — Ready to export' ? null : prev
      );
    }, 3500);
  }, []);

  const handleResetForNew = useCallback(() => {
    setMode('single');
    setCertificateGenerated(false);
    setHighlightCanvas(false);
    setShowGuides(false);
    setRecentExport(null);
    if (includeSerial) {
      setSerialCounter((prev) => {
        const next = prev + 1;
        setSingleRecord((r) => ({
          ...r,
          englishName: '',
          arabicName: '',
          serial: formatSerialNumber(next),
        }));
        return next;
      });
    } else {
      setSingleRecord((r) => ({
        ...r,
        englishName: '',
        arabicName: '',
      }));
    }
    setNewCertFocusTick((t) => t + 1);
    setExportNotice('جاهز لإدخال شهادة جديدة');
    setTimeout(() => {
      setExportNotice((prev) =>
        prev === 'جاهز لإدخال شهادة جديدة' ? null : prev
      );
    }, 2800);
  }, [includeSerial]);

  const handleUploadBatchFile = useCallback(
    async (file: File) => {
      setBatchError(null);
      try {
        const parsed = await parseBatchSpreadsheet(
          file,
          singleRecord.date || '4 October 2026',
          serialCounter
        );
        setBatchRecords(parsed);
        setSelectedBatchIdx(0);
      } catch (err) {
        setBatchError(
          err instanceof Error ? err.message : 'Failed to parse uploaded spreadsheet.'
        );
      }
    },
    [singleRecord.date, serialCounter]
  );

  const handleDownloadPng = async () => {
    if (!templateImg || exportingType) return;
    setExportingType('png');
    try {
      const res = await exportSinglePng(
        templateImg,
        activeRecord,
        calibration,
        includeSerial,
        enhancement
      );
      setRecentExport('png');
      setExportNotice(`Saved ${res.fileName} (${res.width}×${res.height})`);
      setTimeout(() => {
        setRecentExport(null);
        setExportNotice(null);
      }, 3200);
    } finally {
      setExportingType(null);
    }
  };

  const handleDownloadPdf = async () => {
    if (!templateImg || exportingType) return;
    setExportingType('pdf');
    try {
      const res = await exportSinglePdf(
        templateImg,
        activeRecord,
        calibration,
        includeSerial,
        enhancement
      );
      setRecentExport('pdf');
      setExportNotice(`Saved ${res.fileName} (A4 300 DPI)`);
      setTimeout(() => {
        setRecentExport(null);
        setExportNotice(null);
      }, 3200);
    } finally {
      setExportingType(null);
    }
  };

  const handleExportAllZip = async () => {
    if (!templateImg || !batchRecords.length || exportingType) return;
    setExportingType('zip');
    setZipProgress({ completed: 0, total: batchRecords.length, label: 'Starting...' });
    try {
      await exportBatchZip(
        templateImg,
        batchRecords,
        calibration,
        includeSerial,
        (completed, total, label) => {
          setZipProgress({ completed, total, label });
        },
        enhancement
      );
      setExportNotice(`Saved ZIP (${batchRecords.length} certificates)`);
      setTimeout(() => setExportNotice(null), 3500);
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Failed to generate ZIP archive.'
      );
    } finally {
      setExportingType(null);
      setZipProgress(null);
    }
  };

  if (authChecking) {
    return (
      <div className="drafting-mat flex min-h-screen items-center justify-center bg-[#0D1117] text-slate-300">
        <div className="flex items-center gap-2.5 text-[13px] font-medium">
          <Loader2 className="h-4 w-4 animate-spin text-[#D4AF6A]" />
          <span className="font-arabic">جاري التحميل...</span>
        </div>
      </div>
    );
  }

  if (!authToken) {
    return (
      <PasscodeGate
        configured={passcodeConfigured}
        onAuthenticated={handleAuthenticated}
      />
    );
  }

  return (
    <div className="flex min-h-screen flex-col bg-[#0D1117] text-slate-100 lg:h-screen lg:overflow-hidden">
      {/* Top Header: Luxury Obsidian Atelier Bar */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-6 border-b border-[#1E2736] bg-[#10151E] px-5">
        <div className="flex min-w-0 items-center gap-3">
          <span className="text-[16px] font-bold tracking-tight text-white whitespace-nowrap shrink-0">
            Cert<span className="text-[#D4AF6A]">Craft</span>
          </span>
          <span aria-hidden="true" className="text-slate-600">
            /
          </span>
          <span className="truncate text-[13px] font-medium text-slate-400">
            EgCPR Certificate Studio
          </span>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={handleResetForNew}
            title="الخروج من الشهادة السابقة وبدء شهادة جديدة"
            className="flex items-center gap-1.5 rounded-lg border border-[#2D394E] bg-[#161E2B] px-3 py-2 text-[12px] font-semibold text-slate-100 transition-colors hover:border-[#D4AF6A] hover:bg-[#1F2A3C] hover:text-[#F3DFAF] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FilePlus2 className="h-3.5 w-3.5 text-[#D4AF6A]" />
            <span className="font-arabic">عمل شهادة جديدة</span>
          </button>

          <button
            type="button"
            disabled={!templateImg || exportingType !== null}
            onClick={handleDownloadPng}
            className="flex items-center gap-1.5 rounded-lg border border-[#D4AF6A]/55 bg-[#192130] px-3.5 py-2 text-[12px] font-semibold text-[#F3DFAF] transition-colors hover:border-[#D4AF6A] hover:bg-[#222D40] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {exportingType === 'png' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : recentExport === 'png' ? (
              <Check className="h-3.5 w-3.5 text-emerald-400" />
            ) : (
              <Download className="h-3.5 w-3.5 text-[#D4AF6A]" />
            )}
            <span>Download PNG</span>
          </button>

          <button
            type="button"
            disabled={!templateImg || exportingType !== null}
            onClick={handleDownloadPdf}
            className="flex items-center gap-1.5 rounded-lg bg-[#A61C24] px-4 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#BE222B] disabled:opacity-50 whitespace-nowrap shrink-0 cursor-pointer"
          >
            {exportingType === 'pdf' ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : recentExport === 'pdf' ? (
              <Check className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <FileDown className="h-3.5 w-3.5" />
            )}
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={handleLockStudio}
            title="قفل الاستوديو والعودة لصفحة الرقم السري"
            aria-label="قفل الاستوديو"
            className="flex items-center gap-1.5 rounded-lg border border-[#2A3548] bg-[#161E2B] px-3 py-2 text-[12px] font-semibold text-slate-300 transition-colors hover:border-rose-500/60 hover:bg-[#221A22] hover:text-rose-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Lock className="h-3.5 w-3.5" />
            <span className="font-arabic">قفل</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace: Left Obsidian Inspector + Center Framed Gallery Canvas */}
      <div className="flex min-h-0 flex-1 flex-col lg:flex-row">
        {/* Left Control Sidebar — Primary Name & Date inputs placed FIRST above the fold */}
        <aside className="flex w-full shrink-0 flex-col border-b border-[#1E2736] bg-[#131923] lg:w-[368px] lg:border-b-0 lg:border-r">
          <div className="flex-1 lg:overflow-y-auto">
            {/* 1. Data Entry Mode Switcher (Top of Sidebar) */}
            <div className="border-b border-[#1E2736] px-5 py-3">
              <div className="grid grid-cols-2 gap-1 rounded-lg border border-[#222B3A] bg-[#0D1117] p-1">
                <button
                  type="button"
                  onClick={() => setMode('single')}
                  className={`rounded-md py-1.5 text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'single'
                      ? 'bg-[#1F293A] text-[#F3DFAF]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Single Certificate
                </button>
                <button
                  type="button"
                  onClick={() => setMode('batch')}
                  className={`rounded-md py-1.5 text-[12px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    mode === 'batch'
                      ? 'bg-[#1F293A] text-[#F3DFAF]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Batch Excel / CSV
                  {batchRecords.length > 0 ? ` (${batchRecords.length})` : ''}
                </button>
              </div>
            </div>

            {/* 2. Primary Data Entry Panel (English Name, Arabic Name, Issue Date, Quick Export) */}
            {mode === 'single' ? (
              <SingleModePanel
                record={singleRecord}
                includeSerial={includeSerial}
                isGenerated={certificateGenerated}
                onChangeRecord={(patch) => {
                  setCertificateGenerated(false);
                  setSingleRecord((prev) => ({ ...prev, ...patch }));
                }}
                onToggleSerial={(enabled) => {
                  setCertificateGenerated(false);
                  setIncludeSerial(enabled);
                }}
                onIncrementSerial={() => {
                  setCertificateGenerated(false);
                  handleIncrementSerial();
                }}
                onGenerateCertificate={handleGenerateCertificate}
                onResetForNew={handleResetForNew}
                focusTrigger={newCertFocusTick}
                onFocusField={(field) => setActiveField(field)}
                onDownloadPng={handleDownloadPng}
                onDownloadPdf={handleDownloadPdf}
                exportingType={exportingType}
                recentExport={recentExport}
                canExport={Boolean(templateImg)}
              />
            ) : (
              <BatchModePanel
                records={batchRecords}
                selectedIndex={selectedBatchIdx}
                includeSerial={includeSerial}
                isExportingZip={exportingType === 'zip'}
                zipProgress={zipProgress}
                errorMessage={batchError}
                onUploadFile={handleUploadBatchFile}
                onDownloadSample={downloadSampleExcelTemplate}
                onSelectIndex={setSelectedBatchIdx}
                onRemoveRecord={(idx) => {
                  setBatchRecords((prev) => {
                    const next = prev.filter((_, i) => i !== idx);
                    setSelectedBatchIdx((curr) =>
                      Math.min(curr, Math.max(0, next.length - 1))
                    );
                    return next;
                  });
                }}
                onClearRecords={() => {
                  setBatchRecords([]);
                  setSelectedBatchIdx(0);
                  setBatchError(null);
                }}
                onToggleSerial={setIncludeSerial}
                onExportAllZip={handleExportAllZip}
              />
            )}

            {/* 3. Collapsible Template Management (1-click accessible, never pushes Date below fold) */}
            <TemplateManager
              template={template}
              isOpen={templateDrawerOpen}
              onToggleOpen={() => setTemplateDrawerOpen((o) => !o)}
              onUploadTemplate={handleUploadTemplate}
              onResetTemplate={handleResetTemplate}
              errorMessage={templateError}
            />

            {/* 4. Collapsible Fine-Tuning Calibration Panel */}
            <CalibrationDrawer
              isOpen={calibrationOpen}
              onToggleOpen={() => setCalibrationOpen((o) => !o)}
              calibration={calibration}
              activeField={activeField}
              onSelectField={setActiveField}
              onUpdateField={handleUpdateField}
              onResetDefaults={() => setCalibration(DEFAULT_CALIBRATION)}
              onApplyStandardPreset={() =>
                setCalibration(STANDARD_PRESET_CALIBRATION)
              }
            />
          </div>
        </aside>

        {/* Live Interactive Certificate Canvas */}
        <CertificateCanvas
          templateImg={templateImg}
          record={activeRecord}
          calibration={calibration}
          enhancement={enhancement}
          includeSerial={includeSerial}
          showGuides={showGuides}
          activeField={activeField}
          onToggleEnhancement={() =>
            setEnhancement((prev) => ({ ...prev, enabled: !prev.enabled }))
          }
          onToggleGuides={() => setShowGuides((g) => !g)}
          onSelectField={setActiveField}
          onUpdateFieldPosition={handleUpdateField}
          exportNotice={exportNotice}
          highlightReady={highlightCanvas}
          stageRef={canvasStageRef}
          batchContext={
            mode === 'batch' && batchRecords.length > 0
              ? {
                  total: batchRecords.length,
                  currentIndex: selectedBatchIdx,
                  onPrev: () =>
                    setSelectedBatchIdx((i) => Math.max(0, i - 1)),
                  onNext: () =>
                    setSelectedBatchIdx((i) =>
                      Math.min(batchRecords.length - 1, i + 1)
                    ),
                }
              : null
          }
        />
      </div>
    </div>
  );
}
