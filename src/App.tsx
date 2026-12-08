import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Download,
  FileDown,
  FilePlus2,
  Loader2,
  Lock,
} from 'lucide-react';
import { BatchModePanel } from './components/BatchModePanel';
import { CalibrationDrawer } from './components/CalibrationDrawer';
import { CertificateCanvas } from './components/CertificateCanvas';
import { CertificateVerifyView } from './components/CertificateVerifyView';
import { PasscodeGate } from './components/PasscodeGate';
import { SingleModePanel } from './components/SingleModePanel';
import { TemplateManager } from './components/TemplateManager';
import {
  BUILT_IN_PRESETS,
  CalibrationSettings,
  CertificateRecord,
  DEFAULT_ENHANCEMENT,
  FieldCalibration,
  FieldKey,
  ImageEnhancement,
  PRESET_DEFAULT_CALIBRATION,
  STANDARD_PRESET_CALIBRATION,
  STORAGE_KEYS,
  TemplateConfig,
  TemplatePresetId,
} from './types/certificate';
import {
  computeAhaExpirationDate,
  formatAhaDate,
  formatEgCprDate,
  formatSadatCertNumber,
  formatSadatDate,
  formatSerialNumber,
  generateEcardCode,
  generateInstructorId,
  loadImageElement,
  parseFlexibleDate,
} from './utils/canvasRenderer';
import {
  downloadSampleExcelTemplate,
  exportBatchPdf,
  exportBatchZip,
  exportSinglePdf,
  exportSinglePng,
  parseBatchSpreadsheet,
} from './utils/exportService';

type EntryMode = 'single' | 'batch';

function loadSavedPresetId(): TemplatePresetId {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_PRESET);
    if (raw === 'aha-bls' || raw === 'sadat' || raw === 'sadat-quality') return raw;
    return 'egcpr';
  } catch {
    return 'egcpr';
  }
}

function loadSavedCalibration(presetId: TemplatePresetId): CalibrationSettings {
  const defaults = PRESET_DEFAULT_CALIBRATION[presetId];
  const key =
    presetId === 'aha-bls'
      ? STORAGE_KEYS.CALIBRATION_AHA
      : presetId === 'sadat'
        ? STORAGE_KEYS.CALIBRATION_SADAT
        : presetId === 'sadat-quality'
          ? STORAGE_KEYS.CALIBRATION_SADAT_QUALITY
          : STORAGE_KEYS.CALIBRATION;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<CalibrationSettings>;
    return {
      englishName: { ...defaults.englishName, ...parsed.englishName },
      arabicName: { ...defaults.arabicName, ...parsed.arabicName },
      date: { ...defaults.date, ...parsed.date },
      serial: { ...defaults.serial, ...parsed.serial },
      expirationDate: { ...defaults.expirationDate, ...parsed.expirationDate },
      instructorName: { ...defaults.instructorName, ...parsed.instructorName },
      instructorId: { ...defaults.instructorId, ...parsed.instructorId },
      ecardCode: { ...defaults.ecardCode, ...parsed.ecardCode },
      qrCode: { ...defaults.qrCode, ...parsed.qrCode },
      periodFrom: { ...defaults.periodFrom, ...parsed.periodFrom },
      periodTo: { ...defaults.periodTo, ...parsed.periodTo },
      certNumber: { ...defaults.certNumber, ...parsed.certNumber },
    };
  } catch {
    return defaults;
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

function loadSavedSadatCertCounter(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SADAT_CERT_COUNTER);
    const n = raw ? parseInt(raw, 10) : 19844;
    return Number.isFinite(n) && n > 0 ? n : 19844;
  } catch {
    return 19844;
  }
}

function loadSavedSadatQualityCertCounter(): number {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.SADAT_QUALITY_CERT_COUNTER);
    const n = raw ? parseInt(raw, 10) : 25523;
    return Number.isFinite(n) && n > 0 ? n : 25523;
  } catch {
    return 25523;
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
  // Public QR verification route (/verify?...) opens the verified certificate directly without passcode
  const isPublicVerifyRoute =
    typeof window !== 'undefined' &&
    window.location.pathname.replace(/\/+$/, '') === '/verify';

  // Server-verified in-memory passcode session (never persisted to localStorage)
  const [authChecking, setAuthChecking] = useState<boolean>(() => !isPublicVerifyRoute);
  const [passcodeConfigured, setPasscodeConfigured] = useState<boolean>(true);
  const [authToken, setAuthToken] = useState<string | null>(null);
  const [previewQrMode, setPreviewQrMode] = useState<boolean>(false);

  const [mode, setMode] = useState<EntryMode>('single');
  const [activePreset, setActivePreset] = useState<TemplatePresetId>(loadSavedPresetId);

  // Template state
  const [template, setTemplate] = useState<TemplateConfig>(() => {
    const preset = BUILT_IN_PRESETS[loadSavedPresetId()];
    return {
      presetId: preset.id,
      src: preset.src,
      name: preset.fullName,
      isDefault: true,
      width: preset.width,
      height: preset.height,
    };
  });
  const [templateImg, setTemplateImg] = useState<HTMLImageElement | null>(null);
  const [templateError, setTemplateError] = useState<string | null>(null);
  const [templateDrawerOpen, setTemplateDrawerOpen] = useState<boolean>(false);

  // Single certificate data (holds EgCPR, AHA BLS & Sadat Academy fields seamlessly)
  const [serialCounter, setSerialCounter] = useState<number>(loadSavedSerialCounter);
  const [sadatCertCounter, setSadatCertCounter] = useState<number>(
    loadSavedSadatCertCounter
  );
  const [sadatQualityCertCounter, setSadatQualityCertCounter] = useState<number>(
    loadSavedSadatQualityCertCounter
  );
  const [includeSerial, setIncludeSerial] = useState<boolean>(loadSavedSerialEnabled);
  const [singleRecord, setSingleRecord] = useState<CertificateRecord>(() => {
    const initialPreset = loadSavedPresetId();
    const today = new Date();
    const initialDate =
      initialPreset === 'aha-bls'
        ? formatAhaDate(today)
        : initialPreset === 'sadat' || initialPreset === 'sadat-quality'
          ? formatSadatDate(today)
          : '4 October 2026';
    return {
      id: 'single-active',
      englishName:
        initialPreset === 'aha-bls'
          ? 'AHMED WAHEED SHAABAN'
          : 'Mohamed Farghaly Amin',
      arabicName:
        initialPreset === 'sadat-quality'
          ? 'عبدالمحسن مصطفى عبدالمحسن محمد'
          : initialPreset === 'sadat'
            ? 'أحمد وحيد شعبان شريف'
            : 'محمد فرغلي أمين',
      date: initialDate,
      serial: formatSerialNumber(loadSavedSerialCounter()),
      expirationDate: computeAhaExpirationDate(initialDate),
      instructorName: 'Sally Saad Shaaban',
      instructorId: generateInstructorId(),
      ecardCode: generateEcardCode(),
      honorificTitle: 'الاستاذ',
      periodFrom: initialPreset === 'sadat-quality' ? '٢٠٢٥/١٠/٣٠' : '٢٠٢٥/٨/١٥',
      periodTo: initialPreset === 'sadat-quality' ? '٢٠٢٦/١٠/٢٩' : '٢٠٢٦/١/١٥',
      certNumber: formatSadatCertNumber(
        initialPreset === 'sadat-quality'
          ? loadSavedSadatQualityCertCounter()
          : loadSavedSadatCertCounter()
      ),
    };
  });

  // Batch certificate data
  const [batchRecords, setBatchRecords] = useState<CertificateRecord[]>([]);
  const [selectedBatchIdx, setSelectedBatchIdx] = useState<number>(0);
  const [batchError, setBatchError] = useState<string | null>(null);

  // Separate per-preset Calibration & Enhancement state
  const [calibrationsByPreset, setCalibrationsByPreset] = useState<
    Record<TemplatePresetId, CalibrationSettings>
  >(() => ({
    egcpr: loadSavedCalibration('egcpr'),
    'aha-bls': loadSavedCalibration('aha-bls'),
    sadat: loadSavedCalibration('sadat'),
    'sadat-quality': loadSavedCalibration('sadat-quality'),
  }));
  const calibration = calibrationsByPreset[activePreset];

  const [enhancement, setEnhancement] = useState<ImageEnhancement>(loadSavedEnhancement);
  const [calibrationOpen, setCalibrationOpen] = useState<boolean>(false);
  const [activeField, setActiveField] = useState<FieldKey>(() => {
    const p = loadSavedPresetId();
    return p === 'sadat' || p === 'sadat-quality' ? 'arabicName' : 'englishName';
  });
  const [showGuides, setShowGuides] = useState<boolean>(false);

  // Export & certificate creation states
  const [certificateGenerated, setCertificateGenerated] = useState<boolean>(false);
  const [highlightCanvas, setHighlightCanvas] = useState<boolean>(false);
  const [newCertFocusTick, setNewCertFocusTick] = useState<number>(0);
  const canvasStageRef = React.useRef<HTMLElement | null>(null);
  const [exportingType, setExportingType] = useState<
    'png' | 'pdf' | 'zip' | 'batch-pdf' | null
  >(null);
  const [recentExport, setRecentExport] = useState<'png' | 'pdf' | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [zipProgress, setZipProgress] = useState<{
    completed: number;
    total: number;
    label: string;
  } | null>(null);

  // Check server-side passcode configuration on mount (skip on public /verify route)
  useEffect(() => {
    if (isPublicVerifyRoute) return;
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
  }, [isPublicVerifyRoute]);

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

  // Hydrate initial template (saved custom upload for EgCPR, or active built-in preset)
  useEffect(() => {
    let cancelled = false;

    const initTemplate = async () => {
      const savedPreset = loadSavedPresetId();
      const savedData = localStorage.getItem(STORAGE_KEYS.TEMPLATE_DATA);
      const savedName = localStorage.getItem(STORAGE_KEYS.TEMPLATE_NAME);

      if (savedPreset === 'egcpr' && savedData) {
        try {
          const img = await loadImageElement(savedData);
          if (!cancelled) {
            setTemplateImg(img);
            setTemplate({
              presetId: 'egcpr',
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

      const preset = BUILT_IN_PRESETS[savedPreset];
      try {
        const defaultImg = await loadImageElement(preset.src);
        if (!cancelled) {
          setTemplateImg(defaultImg);
          setTemplate({
            presetId: preset.id,
            src: preset.src,
            name: preset.fullName,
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

  // Persist calibrations, preset choice & enhancement automatically
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.ACTIVE_PRESET, activePreset);
      localStorage.setItem(
        STORAGE_KEYS.CALIBRATION,
        JSON.stringify(calibrationsByPreset.egcpr)
      );
      localStorage.setItem(
        STORAGE_KEYS.CALIBRATION_AHA,
        JSON.stringify(calibrationsByPreset['aha-bls'])
      );
      localStorage.setItem(
        STORAGE_KEYS.CALIBRATION_SADAT,
        JSON.stringify(calibrationsByPreset.sadat)
      );
      localStorage.setItem(
        STORAGE_KEYS.CALIBRATION_SADAT_QUALITY,
        JSON.stringify(calibrationsByPreset['sadat-quality'])
      );
      localStorage.setItem(STORAGE_KEYS.ENHANCEMENT, JSON.stringify(enhancement));
    } catch {
      // Ignore quota errors
    }
  }, [activePreset, calibrationsByPreset, enhancement]);

  // Persist serial & Sadat certificate counter settings
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEYS.SERIAL_ENABLED, String(includeSerial));
      localStorage.setItem(STORAGE_KEYS.SERIAL_COUNTER, String(serialCounter));
      localStorage.setItem(
        STORAGE_KEYS.SADAT_CERT_COUNTER,
        String(sadatCertCounter)
      );
      localStorage.setItem(
        STORAGE_KEYS.SADAT_QUALITY_CERT_COUNTER,
        String(sadatQualityCertCounter)
      );
    } catch {
      // Ignore storage errors
    }
  }, [includeSerial, serialCounter, sadatCertCounter, sadatQualityCertCounter]);

  const activeRecord: CertificateRecord =
    mode === 'batch' && batchRecords.length > 0
      ? batchRecords[Math.min(selectedBatchIdx, batchRecords.length - 1)]
      : singleRecord;

  const handleSelectPreset = useCallback(
    async (presetId: TemplatePresetId) => {
      const preset = BUILT_IN_PRESETS[presetId];
      const isSadatTarget = presetId === 'sadat' || presetId === 'sadat-quality';
      setTemplateError(null);
      setCertificateGenerated(false);
      setActiveField(isSadatTarget ? 'arabicName' : 'englishName');
      setActivePreset(presetId);

      // Reformat active date smoothly to match the chosen template's native date style
      setSingleRecord((prev) => {
        const parsed = parseFlexibleDate(prev.date) ?? new Date();
        const nextDate =
          presetId === 'aha-bls'
            ? formatAhaDate(parsed)
            : isSadatTarget
              ? formatSadatDate(parsed)
              : formatEgCprDate(parsed);
        const nextCertNo =
          presetId === 'sadat-quality'
            ? formatSadatCertNumber(sadatQualityCertCounter)
            : presetId === 'sadat'
              ? formatSadatCertNumber(sadatCertCounter)
              : prev.certNumber;
        return {
          ...prev,
          date: nextDate,
          expirationDate: computeAhaExpirationDate(nextDate) || prev.expirationDate,
          instructorId: prev.instructorId.trim() || generateInstructorId(),
          ecardCode: prev.ecardCode.trim() || generateEcardCode(),
          honorificTitle: prev.honorificTitle.trim() || 'الاستاذ',
          certNumber: nextCertNo,
          periodFrom: prev.periodFrom.trim() || '٢٠٢٥/١٠/٣٠',
          periodTo: prev.periodTo.trim() || '٢٠٢٦/١٠/٢٩',
        };
      });

      try {
        const img = await loadImageElement(preset.src);
        setTemplateImg(img);
        setTemplate({
          presetId: preset.id,
          src: preset.src,
          name: preset.fullName,
          isDefault: true,
          width: img.naturalWidth,
          height: img.naturalHeight,
        });
      } catch {
        setTemplateError(`Could not load ${preset.shortName} template.`);
      }
    },
    [sadatCertCounter, sadatQualityCertCounter]
  );

  const handleUploadTemplate = useCallback(
    async (file: File) => {
      setTemplateError(null);
      try {
        const dataUrl = await fileToDataUrl(file);
        const img = await loadImageElement(dataUrl);
        const saved = persistTemplateSafely(dataUrl, file.name, img);
        setTemplateImg(img);
        setTemplate({
          presetId: activePreset,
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
    },
    [activePreset]
  );

  const handleResetTemplate = useCallback(async () => {
    setTemplateError(null);
    localStorage.removeItem(STORAGE_KEYS.TEMPLATE_DATA);
    localStorage.removeItem(STORAGE_KEYS.TEMPLATE_NAME);
    const preset = BUILT_IN_PRESETS[activePreset];
    try {
      const img = await loadImageElement(preset.src);
      setTemplateImg(img);
      setTemplate({
        presetId: preset.id,
        src: preset.src,
        name: preset.fullName,
        isDefault: true,
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    } catch {
      setTemplateError('Failed to restore built-in template.');
    }
  }, [activePreset]);

  const handleUpdateField = useCallback(
    (field: FieldKey, patch: Partial<FieldCalibration>) => {
      setCalibrationsByPreset((prev) => ({
        ...prev,
        [activePreset]: {
          ...prev[activePreset],
          [field]: { ...prev[activePreset][field], ...patch },
        },
      }));
    },
    [activePreset]
  );

  const handleResetCalibrationDefaults = useCallback(() => {
    setCalibrationsByPreset((prev) => ({
      ...prev,
      [activePreset]: PRESET_DEFAULT_CALIBRATION[activePreset],
    }));
  }, [activePreset]);

  const handleApplyStandardPreset = useCallback(() => {
    setCalibrationsByPreset((prev) => ({
      ...prev,
      egcpr: STANDARD_PRESET_CALIBRATION,
    }));
  }, []);

  const handleIncrementSerial = useCallback(() => {
    setSerialCounter((prev) => {
      const next = prev + 1;
      setSingleRecord((r) => ({ ...r, serial: formatSerialNumber(next) }));
      return next;
    });
  }, []);

  const handleIncrementSadatCertNumber = useCallback(() => {
    setCertificateGenerated(false);
    if (activePreset === 'sadat-quality') {
      setSadatQualityCertCounter((prev) => {
        const next = prev + 1;
        setSingleRecord((r) => ({ ...r, certNumber: formatSadatCertNumber(next) }));
        return next;
      });
      return;
    }
    setSadatCertCounter((prev) => {
      const next = prev + 1;
      setSingleRecord((r) => ({ ...r, certNumber: formatSadatCertNumber(next) }));
      return next;
    });
  }, [activePreset]);

  const handleRegenerateInstructorId = useCallback(() => {
    setCertificateGenerated(false);
    setSingleRecord((r) => ({ ...r, instructorId: generateInstructorId() }));
  }, []);

  const handleRegenerateEcardCode = useCallback(() => {
    setCertificateGenerated(false);
    setSingleRecord((r) => ({ ...r, ecardCode: generateEcardCode() }));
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

    if (activePreset === 'aha-bls') {
      // Fresh unique eCard Code (+ automatic QR Code) for every new AHA certificate,
      // while keeping Instructor Name & Date ready for fast sequential issuing
      setSingleRecord((r) => ({
        ...r,
        englishName: '',
        ecardCode: generateEcardCode(),
        instructorId: r.instructorId.trim() || generateInstructorId(),
      }));
    } else if (activePreset === 'sadat-quality') {
      setSadatQualityCertCounter((prev) => {
        const next = prev + 1;
        setSingleRecord((r) => ({
          ...r,
          arabicName: '',
          certNumber: formatSadatCertNumber(next),
        }));
        return next;
      });
    } else if (activePreset === 'sadat') {
      // Auto-increment the 6-digit top certificate number for every new Sadat certificate,
      // while preserving Period From/To and Issue Date for fast sequential issuing
      setSadatCertCounter((prev) => {
        const next = prev + 1;
        setSingleRecord((r) => ({
          ...r,
          arabicName: '',
          certNumber: formatSadatCertNumber(next),
        }));
        return next;
      });
    } else if (includeSerial) {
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
  }, [activePreset, includeSerial]);

  const handleUploadBatchFile = useCallback(
    async (file: File) => {
      setBatchError(null);
      try {
        const fallbackDate =
          singleRecord.date ||
          (activePreset === 'aha-bls'
            ? formatAhaDate(new Date())
            : activePreset === 'sadat' || activePreset === 'sadat-quality'
              ? formatSadatDate(new Date())
              : '4 October 2026');
        const activeSadatCounter =
          activePreset === 'sadat-quality'
            ? sadatQualityCertCounter
            : sadatCertCounter;
        const parsed = await parseBatchSpreadsheet(
          file,
          fallbackDate,
          serialCounter,
          singleRecord.instructorName || 'Sally Saad Shaaban',
          singleRecord.instructorId,
          activeSadatCounter,
          singleRecord.periodFrom || '٢٠٢٥/١٠/٣٠',
          singleRecord.periodTo || '٢٠٢٦/١٠/٢٩',
          singleRecord.honorificTitle || 'الاستاذ',
          activePreset
        );
        setBatchRecords(parsed);
        setSelectedBatchIdx(0);
        setExportNotice(`تم تحميل ${parsed.length} شهادة من ملف الإكسيل`);
        setTimeout(() => setExportNotice(null), 3200);
      } catch (err) {
        setBatchError(
          err instanceof Error ? err.message : 'Failed to parse uploaded spreadsheet.'
        );
      }
    },
    [
      activePreset,
      singleRecord.date,
      singleRecord.instructorName,
      singleRecord.instructorId,
      singleRecord.periodFrom,
      singleRecord.periodTo,
      singleRecord.honorificTitle,
      serialCounter,
      sadatCertCounter,
      sadatQualityCertCounter,
    ]
  );

  const handleDownloadPng = async () => {
    if (!templateImg || exportingType) return;
    setExportingType('png');
    try {
      const res = await exportSinglePng(
        templateImg,
        activeRecord,
        calibration,
        activePreset,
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
        activePreset,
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
        activePreset,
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

  const handleExportAllPdf = async () => {
    if (!templateImg || !batchRecords.length || exportingType) return;
    setExportingType('batch-pdf');
    setZipProgress({ completed: 0, total: batchRecords.length, label: 'جاري التجهيز...' });
    try {
      await exportBatchPdf(
        templateImg,
        batchRecords,
        calibration,
        activePreset,
        includeSerial,
        (completed, total, label) => {
          setZipProgress({ completed, total, label });
        },
        enhancement
      );
      setExportNotice(`تم حفظ ملف PDF (${batchRecords.length} شهادة)`);
      setTimeout(() => setExportNotice(null), 3500);
    } catch (err) {
      setBatchError(
        err instanceof Error ? err.message : 'Failed to generate combined PDF.'
      );
    } finally {
      setExportingType(null);
      setZipProgress(null);
    }
  };

  if (isPublicVerifyRoute) {
    return <CertificateVerifyView />;
  }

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

  if (previewQrMode) {
    return (
      <CertificateVerifyView
        previewRecord={activeRecord}
        onBackToStudio={() => setPreviewQrMode(false)}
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
            {BUILT_IN_PRESETS[activePreset].fullName}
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
        {/* Left Control Sidebar */}
        <aside className="flex w-full shrink-0 flex-col border-b border-[#1E2736] bg-[#131923] lg:w-[368px] lg:border-b-0 lg:border-r">
          <div className="flex-1 lg:overflow-y-auto">
            {/* 0. Ready-Made Certificate Template Switcher */}
            <div className="border-b border-[#1E2736] px-5 pb-3 pt-3.5">
              <div className="mb-1.5 flex items-baseline justify-between">
                <span className="text-[11px] font-semibold tracking-wide text-slate-400">
                  Certificate Template
                </span>
                <span className="font-arabic text-[11px] text-[#D4AF6A]">
                  اختر القالب الجاهز
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(
                  [
                    'egcpr',
                    'aha-bls',
                    'sadat',
                    'sadat-quality',
                  ] as TemplatePresetId[]
                ).map((presetKey) => {
                  const preset = BUILT_IN_PRESETS[presetKey];
                  const selected = activePreset === presetKey;
                  return (
                    <button
                      key={presetKey}
                      type="button"
                      onClick={() => handleSelectPreset(presetKey)}
                      className={`flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer ${
                        selected
                          ? 'border-[#D4AF6A] bg-[#1E2738] text-[#F3DFAF]'
                          : 'border-[#222B3A] bg-[#0E131B] text-slate-400 hover:border-[#34435C] hover:text-slate-200'
                      }`}
                    >
                      <span className="w-full truncate text-[11px] font-semibold">
                        {preset.shortName}
                      </span>
                      <span className="font-arabic w-full truncate text-[10.5px] opacity-85">
                        {preset.arabicName}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* 1. Data Entry Mode Switcher */}
            <div className="border-b border-[#1E2736] px-5 py-2.5">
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
                  <span className="font-arabic">شهادة واحدة</span>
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
                  <span className="font-arabic">رفع إكسيل (دفعة)</span>
                  {batchRecords.length > 0 ? ` (${batchRecords.length})` : ''}
                </button>
              </div>
            </div>

            {/* 2. Dynamic Data Entry Panel (adapts automatically to EgCPR, AHA BLS & Sadat Academy) */}
            {mode === 'single' ? (
              <SingleModePanel
                presetId={activePreset}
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
                onIncrementSadatCertNumber={handleIncrementSadatCertNumber}
                onRegenerateInstructorId={handleRegenerateInstructorId}
                onRegenerateEcardCode={handleRegenerateEcardCode}
                onPreviewQrPage={() => setPreviewQrMode(true)}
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
                presetId={activePreset}
                records={batchRecords}
                selectedIndex={selectedBatchIdx}
                includeSerial={includeSerial}
                isExportingZip={exportingType === 'zip'}
                isExportingPdf={exportingType === 'batch-pdf'}
                zipProgress={zipProgress}
                errorMessage={batchError}
                onUploadFile={handleUploadBatchFile}
                onDownloadSample={() => downloadSampleExcelTemplate(activePreset)}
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
                onExportAllPdf={handleExportAllPdf}
              />
            )}

            {/* 3. Collapsible Template Management */}
            <TemplateManager
              template={template}
              activePreset={activePreset}
              isOpen={templateDrawerOpen}
              onToggleOpen={() => setTemplateDrawerOpen((o) => !o)}
              onSelectPreset={handleSelectPreset}
              onUploadTemplate={handleUploadTemplate}
              onResetTemplate={handleResetTemplate}
              errorMessage={templateError}
            />

            {/* 4. Collapsible Fine-Tuning Calibration Panel */}
            <CalibrationDrawer
              presetId={activePreset}
              isOpen={calibrationOpen}
              onToggleOpen={() => setCalibrationOpen((o) => !o)}
              calibration={calibration}
              activeField={activeField}
              onSelectField={setActiveField}
              onUpdateField={handleUpdateField}
              onResetDefaults={handleResetCalibrationDefaults}
              onApplyStandardPreset={handleApplyStandardPreset}
            />
          </div>
        </aside>

        {/* Live Interactive Certificate Canvas */}
        <CertificateCanvas
          presetId={activePreset}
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
