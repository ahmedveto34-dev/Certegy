import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileDown,
  FilePlus2,
  Hash,
  Loader2,
  Plus,
  QrCode,
  RefreshCw,
} from 'lucide-react';
import {
  CertificateRecord,
  FieldKey,
  TemplatePresetId,
} from '../types/certificate';
import {
  computeAhaExpirationDate,
  formatAhaDate,
  formatEgCprDate,
  formatSadatDate,
  parseFlexibleDate,
} from '../utils/canvasRenderer';

interface SingleModePanelProps {
  presetId: TemplatePresetId;
  record: CertificateRecord;
  includeSerial: boolean;
  isGenerated: boolean;
  focusTrigger?: number;
  onChangeRecord: (patch: Partial<CertificateRecord>) => void;
  onToggleSerial: (enabled: boolean) => void;
  onIncrementSerial: () => void;
  onIncrementSadatCertNumber: () => void;
  onRegenerateInstructorId: () => void;
  onRegenerateEcardCode: () => void;
  onPreviewQrPage: () => void;
  onGenerateCertificate: () => void;
  onResetForNew: () => void;
  onFocusField?: (field: FieldKey) => void;
  onDownloadPng: () => void;
  onDownloadPdf: () => void;
  exportingType: 'png' | 'pdf' | 'zip' | 'batch-pdf' | null;
  recentExport: 'png' | 'pdf' | null;
  canExport: boolean;
}

type CalendarTarget = 'date' | 'periodFrom' | 'periodTo';

const MONTHS = [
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

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

const QUALITY_TITLES = [
  'الاستاذ',
  'الاستاذة',
  'الدكتور',
  'الدكتورة',
  'السيد',
  'السيدة',
  'المهندس',
];

function parseDateOrNow(value: string): Date {
  return parseFlexibleDate(value) ?? new Date();
}

export const SingleModePanel: React.FC<SingleModePanelProps> = ({
  presetId,
  record,
  includeSerial,
  isGenerated,
  focusTrigger = 0,
  onChangeRecord,
  onToggleSerial,
  onIncrementSerial,
  onIncrementSadatCertNumber,
  onRegenerateInstructorId,
  onRegenerateEcardCode,
  onPreviewQrPage,
  onGenerateCertificate,
  onResetForNew,
  onFocusField,
  onDownloadPng,
  onDownloadPdf,
  exportingType,
  recentExport,
  canExport,
}) => {
  const isAha = presetId === 'aha-bls';
  const isSadatQuality = presetId === 'sadat-quality';
  const isSadat = presetId === 'sadat' || isSadatQuality;
  const [calendarTarget, setCalendarTarget] = useState<CalendarTarget | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [viewDate, setViewDate] = useState<Date>(() => parseDateOrNow(record.date));
  const periodCalendarRef = useRef<HTMLDivElement>(null);
  const issueCalendarRef = useRef<HTMLDivElement>(null);
  const englishInputRef = useRef<HTMLInputElement>(null);
  const arabicInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setCalendarTarget(null);
    setValidationError(null);
  }, [presetId]);

  useEffect(() => {
    if (focusTrigger > 0) {
      setValidationError(null);
      setCalendarTarget(null);
      if (isSadat) {
        arabicInputRef.current?.focus();
      } else {
        englishInputRef.current?.focus();
      }
    }
  }, [focusTrigger, isSadat]);

  useEffect(() => {
    if (!calendarTarget) return;
    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      const inIssue = issueCalendarRef.current?.contains(target);
      const inPeriod = periodCalendarRef.current?.contains(target);
      if (!inIssue && !inPeriod) {
        setCalendarTarget(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [calendarTarget]);

  const getFieldDateValue = (target: CalendarTarget): string => {
    if (target === 'periodFrom') return record.periodFrom;
    if (target === 'periodTo') return record.periodTo;
    return record.date;
  };

  const openCalendarFor = (target: CalendarTarget, toggle = false) => {
    if (toggle && calendarTarget === target) {
      setCalendarTarget(null);
      return;
    }
    setViewDate(parseDateOrNow(getFieldDateValue(target)));
    setCalendarTarget(target);
  };

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();
  const firstDayOffset = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const activeDateStr = calendarTarget ? getFieldDateValue(calendarTarget) : record.date;
  const selectedParsed = parseDateOrNow(activeDateStr);

  const applyDateString = (nextDateStr: string) => {
    if (isAha) {
      const autoExp = computeAhaExpirationDate(nextDateStr);
      onChangeRecord({
        date: nextDateStr,
        ...(autoExp ? { expirationDate: autoExp } : {}),
      });
    } else {
      onChangeRecord({ date: nextDateStr });
    }
  };

  const formatForTarget = (d: Date, target: CalendarTarget): string => {
    if (isSadat || target === 'periodFrom' || target === 'periodTo') {
      return formatSadatDate(d);
    }
    if (isAha) {
      return formatAhaDate(d);
    }
    return formatEgCprDate(d);
  };

  const handleSelectDay = (day: number) => {
    if (!calendarTarget) return;
    const picked = new Date(viewYear, viewMonth, day);
    if (calendarTarget === 'periodFrom') {
      onChangeRecord({ periodFrom: formatForTarget(picked, 'periodFrom') });
    } else if (calendarTarget === 'periodTo') {
      onChangeRecord({ periodTo: formatForTarget(picked, 'periodTo') });
    } else {
      const formatted = isSadat
        ? formatSadatDate(picked)
        : isAha
          ? `${day} ${SHORT_MONTHS[viewMonth]} ${viewYear}`
          : `${day} ${MONTHS[viewMonth]} ${viewYear}`;
      applyDateString(formatted);
    }
    setCalendarTarget(null);
  };

  const handleSetTodayForTarget = (target: CalendarTarget) => {
    const now = new Date();
    const formatted = formatForTarget(now, target);
    if (target === 'periodFrom') {
      onChangeRecord({ periodFrom: formatted });
    } else if (target === 'periodTo') {
      onChangeRecord({ periodTo: formatted });
    } else {
      applyDateString(formatted);
    }
    setViewDate(now);
    setCalendarTarget(null);
  };

  const renderCalendarPopover = (target: CalendarTarget) => (
    <div className="absolute left-0 right-0 z-30 mt-2 rounded-lg border border-[#2D394E] bg-[#161E2B] p-3 shadow-[0_16px_40px_rgba(0,0,0,0.65)]">
      <div className="mb-2.5 flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => setViewDate(new Date(viewYear, viewMonth - 1, 1))}
          aria-label="Previous month"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#273244] bg-[#1D2636] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>

        <div className="flex flex-1 items-center justify-center gap-1.5">
          <select
            aria-label="Select month"
            value={viewMonth}
            onChange={(e) =>
              setViewDate(new Date(viewYear, Number(e.target.value), 1))
            }
            className="rounded-md border border-[#273244] bg-[#1D2636] px-2 py-1 text-[12px] font-semibold text-[#F3DFAF] focus:border-[#D4AF6A] focus:outline-none cursor-pointer"
          >
            {MONTHS.map((m, idx) => (
              <option key={m} value={idx}>
                {m}
              </option>
            ))}
          </select>
          <select
            aria-label="Select year"
            value={viewYear}
            onChange={(e) =>
              setViewDate(new Date(Number(e.target.value), viewMonth, 1))
            }
            className="font-mono-tabular rounded-md border border-[#273244] bg-[#1D2636] px-2 py-1 text-[12px] font-semibold text-[#F3DFAF] focus:border-[#D4AF6A] focus:outline-none cursor-pointer"
          >
            {Array.from({ length: 15 }, (_, idx) => 2019 + idx).map((yr) => (
              <option key={yr} value={yr}>
                {yr}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setViewDate(new Date(viewYear, viewMonth + 1, 1))}
          aria-label="Next month"
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#273244] bg-[#1D2636] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
      </div>

      <div className="mb-1 grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-slate-500">
        {WEEKDAYS.map((wd) => (
          <span key={wd} className="py-1">
            {wd}
          </span>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1 text-center">
        {Array.from({ length: firstDayOffset }).map((_, i) => (
          <span key={`empty-${i}`} />
        ))}
        {Array.from({ length: daysInMonth }).map((_, i) => {
          const day = i + 1;
          const isSelected =
            selectedParsed.getFullYear() === viewYear &&
            selectedParsed.getMonth() === viewMonth &&
            selectedParsed.getDate() === day;
          return (
            <button
              key={day}
              type="button"
              onClick={() => handleSelectDay(day)}
              className={`font-mono-tabular flex h-7 w-full items-center justify-center rounded-md text-[11px] font-medium transition-colors cursor-pointer ${
                isSelected
                  ? 'bg-[#A61C24] font-semibold text-white'
                  : 'text-slate-200 hover:bg-[#253044] hover:text-[#F3DFAF]'
              }`}
            >
              {day}
            </button>
          );
        })}
      </div>

      <div className="mt-2.5 flex items-center justify-between border-t border-[#222C3D] pt-2">
        <button
          type="button"
          onClick={() => handleSetTodayForTarget(target)}
          className="font-arabic text-[11px] font-semibold text-[#D4AF6A] hover:underline cursor-pointer"
        >
          تاريخ اليوم (Today)
        </button>
        <button
          type="button"
          onClick={() => setCalendarTarget(null)}
          className="text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
        >
          Close
        </button>
      </div>
    </div>
  );

  const handleFinishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isSadat) {
      if (!record.arabicName.trim()) {
        setValidationError('يرجى إدخال اسم المتدرب أولاً');
        arabicInputRef.current?.focus();
        return;
      }
    } else if (isAha) {
      if (!record.englishName.trim()) {
        setValidationError('يرجى إدخال الاسم بالإنجليزية أولاً');
        englishInputRef.current?.focus();
        return;
      }
    } else if (!record.englishName.trim() && !record.arabicName.trim()) {
      setValidationError('يرجى إدخال اسم المتدرب (بالإنجليزي أو بالعربي) أولاً');
      englishInputRef.current?.focus();
      return;
    }
    setValidationError(null);
    setCalendarTarget(null);
    onGenerateCertificate();
  };

  const isResetDisabled = isSadat
    ? !isGenerated && !record.arabicName.trim()
    : !isGenerated && !record.englishName.trim() && !record.arabicName.trim();

  return (
    <form onSubmit={handleFinishSubmit} className="space-y-3.5 px-5 py-4">
      {isSadat ? (
        <>
          {/* Sadat Quality: Editable Honorific Title (اللقب) */}
          {isSadatQuality && (
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <label
                  htmlFor="field-sadat-title"
                  className="text-[12px] font-semibold tracking-wide text-slate-200"
                >
                  Title
                </label>
                <span className="font-arabic text-[11px] text-[#D4AF6A]">
                  اللقب (قبل الاسم /)
                </span>
              </div>
              <input
                id="field-sadat-title"
                type="text"
                dir="rtl"
                value={record.honorificTitle}
                onFocus={() => onFocusField?.('arabicName')}
                onChange={(e) => {
                  setValidationError(null);
                  onChangeRecord({ honorificTitle: e.target.value });
                }}
                placeholder="مثال: الاستاذ / الدكتور / السيدة"
                className="font-arabic w-full rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-1.5 text-[14px] font-bold text-[#F3DFAF] placeholder:font-normal placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
              />
              <div dir="rtl" className="mt-1.5 flex flex-wrap gap-1">
                {QUALITY_TITLES.map((t) => {
                  const active = record.honorificTitle.trim() === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        setValidationError(null);
                        onChangeRecord({ honorificTitle: t });
                        onFocusField?.('arabicName');
                      }}
                      className={`font-arabic rounded-md border px-2 py-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D4AF6A] bg-[#243045] text-[#F3DFAF]'
                          : 'border-[#253042] bg-[#141B26] text-slate-400 hover:border-[#3A4A63] hover:text-slate-200'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Sadat Academy: Arabic Trainee Name */}
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <label
                htmlFor="field-sadat-name"
                className="text-[12px] font-semibold tracking-wide text-slate-200"
              >
                Trainee Name
              </label>
              <span className="font-arabic text-[11px] text-slate-400">
                {isSadatQuality ? 'اسم المتدرب' : 'الاسم (بعد السيد /)'}
              </span>
            </div>
            <input
              ref={arabicInputRef}
              id="field-sadat-name"
              type="text"
              dir="rtl"
              value={record.arabicName}
              onFocus={() => onFocusField?.('arabicName')}
              onChange={(e) => {
                setValidationError(null);
                onChangeRecord({ arabicName: e.target.value });
              }}
              placeholder={
                isSadatQuality
                  ? 'مثال: عبدالمحسن مصطفى عبدالمحسن محمد'
                  : 'مثال: أحمد وحيد شعبان شريف'
              }
              className="font-arabic w-full rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-2 text-[15px] font-bold text-white placeholder:font-normal placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
            />
          </div>

          {/* Sadat Academy: Training Period From -> To */}
          <div ref={periodCalendarRef} className="relative">
            <div className="mb-1 flex items-baseline justify-between">
              <span className="text-[12px] font-semibold tracking-wide text-slate-200">
                Training Period
              </span>
              <span className="font-arabic text-[11px] text-slate-400">
                الفترة من — إلى
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {/* Period From */}
              <div>
                <label
                  htmlFor="field-period-from"
                  className="font-arabic mb-1 block text-right text-[10.5px] font-medium text-slate-400"
                >
                  الفترة من
                </label>
                <div className="relative flex items-center">
                  <input
                    id="field-period-from"
                    type="text"
                    value={record.periodFrom}
                    onClick={() => openCalendarFor('periodFrom')}
                    onFocus={() => {
                      onFocusField?.('periodFrom');
                      openCalendarFor('periodFrom');
                    }}
                    onChange={(e) =>
                      onChangeRecord({ periodFrom: e.target.value })
                    }
                    placeholder="٢٠٢٥/٨/١٥"
                    className="font-arabic w-full cursor-pointer rounded-lg border border-[#2A3548] bg-[#1A2230] py-2 pl-2.5 pr-8 text-[13.5px] font-semibold text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                  />
                  <button
                    type="button"
                    onClick={() => openCalendarFor('periodFrom', true)}
                    aria-label="Pick period start date"
                    className={`absolute right-1 flex h-6 w-6 items-center justify-center rounded transition-colors cursor-pointer ${
                      calendarTarget === 'periodFrom'
                        ? 'bg-[#D4AF6A] text-[#0D1117]'
                        : 'text-[#D4AF6A] hover:bg-[#253042]'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {/* Period To */}
              <div>
                <label
                  htmlFor="field-period-to"
                  className="font-arabic mb-1 block text-right text-[10.5px] font-medium text-slate-400"
                >
                  إلى
                </label>
                <div className="relative flex items-center">
                  <input
                    id="field-period-to"
                    type="text"
                    value={record.periodTo}
                    onClick={() => openCalendarFor('periodTo')}
                    onFocus={() => {
                      onFocusField?.('periodTo');
                      openCalendarFor('periodTo');
                    }}
                    onChange={(e) =>
                      onChangeRecord({ periodTo: e.target.value })
                    }
                    placeholder="٢٠٢٦/١/١٥"
                    className="font-arabic w-full cursor-pointer rounded-lg border border-[#2A3548] bg-[#1A2230] py-2 pl-2.5 pr-8 text-[13.5px] font-semibold text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                  />
                  <button
                    type="button"
                    onClick={() => openCalendarFor('periodTo', true)}
                    aria-label="Pick period end date"
                    className={`absolute right-1 flex h-6 w-6 items-center justify-center rounded transition-colors cursor-pointer ${
                      calendarTarget === 'periodTo'
                        ? 'bg-[#D4AF6A] text-[#0D1117]'
                        : 'text-[#D4AF6A] hover:bg-[#253042]'
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>

            {(calendarTarget === 'periodFrom' || calendarTarget === 'periodTo') &&
              renderCalendarPopover(calendarTarget)}
          </div>

          {/* Sadat Academy: Issue Date */}
          <div ref={issueCalendarRef} className="relative">
            <div className="mb-1 flex items-baseline justify-between">
              <label
                htmlFor="field-sadat-issue-date"
                className="text-[12px] font-semibold tracking-wide text-slate-200"
              >
                Issue Date
              </label>
              <div className="flex items-center gap-2.5">
                <span className="font-arabic text-[11px] text-slate-400">
                  تاريخ الصدور
                </span>
                <button
                  type="button"
                  onClick={() => handleSetTodayForTarget('date')}
                  className="text-[11px] font-semibold text-[#D4AF6A] transition-colors hover:text-[#E7C98A] hover:underline cursor-pointer"
                >
                  Today
                </button>
              </div>
            </div>
            <div className="relative flex items-center">
              <input
                id="field-sadat-issue-date"
                type="text"
                value={record.date}
                onClick={() => openCalendarFor('date')}
                onFocus={() => {
                  onFocusField?.('date');
                  openCalendarFor('date');
                }}
                onChange={(e) => onChangeRecord({ date: e.target.value })}
                placeholder="٢٠٢٦/٢/١٥"
                className="font-arabic w-full cursor-pointer rounded-lg border border-[#2A3548] bg-[#1A2230] py-2 pl-3 pr-10 text-[14px] font-semibold text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
              />
              <button
                type="button"
                onClick={() => openCalendarFor('date', true)}
                aria-label="Pick issue date from calendar"
                aria-expanded={calendarTarget === 'date'}
                className={`absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                  calendarTarget === 'date'
                    ? 'bg-[#D4AF6A] text-[#0D1117]'
                    : 'text-[#D4AF6A] hover:bg-[#253042]'
                }`}
              >
                <Calendar className="h-4 w-4" />
              </button>
            </div>

            {calendarTarget === 'date' && renderCalendarPopover('date')}
          </div>

          {/* Sadat Academy: Automatic Certificate Number at Top */}
          <div className="border-t border-[#1E2736] pt-3">
            <div className="mb-1 flex items-baseline justify-between">
              <label
                htmlFor="field-sadat-cert-number"
                className="flex items-center gap-1.5 text-[12px] font-semibold tracking-wide text-slate-200"
              >
                <Hash className="h-3.5 w-3.5 text-[#D4AF6A]" />
                <span>Certificate No.</span>
              </label>
              <span className="font-arabic text-[11px] text-[#D4AF6A]">
                رقم الشهادة تلقائي بأعلى الشهادة
              </span>
            </div>
            <div className="flex items-center gap-2">
              <input
                id="field-sadat-cert-number"
                type="text"
                value={record.certNumber}
                onFocus={() => onFocusField?.('certNumber')}
                onChange={(e) => onChangeRecord({ certNumber: e.target.value })}
                placeholder="019844"
                className="font-mono-tabular flex-1 rounded-lg border border-[#2A3548] bg-[#161D29] px-3 py-1.5 text-[13.5px] font-semibold tracking-wider text-[#F3DFAF] focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
              />
              <button
                type="button"
                onClick={onIncrementSadatCertNumber}
                title="توليد رقم الشهادة التالي تلقائياً"
                className="flex items-center gap-1 rounded-lg border border-[#2D394E] bg-[#1A2230] px-2.5 py-1.5 text-[11.5px] font-medium text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:bg-[#232D3F] whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5 text-[#D4AF6A]" />
                <span className="font-arabic">التالي</span>
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          {/* English Name (Shown for both EgCPR & AHA BLS) */}
          <div>
            <div className="mb-1 flex items-baseline justify-between">
              <label
                htmlFor="field-english-name"
                className="text-[12px] font-semibold tracking-wide text-slate-200"
              >
                English Name
              </label>
              <span className="font-arabic text-[11px] text-slate-400">
                الاسم بالإنجليزية
              </span>
            </div>
            <input
              ref={englishInputRef}
              id="field-english-name"
              type="text"
              value={record.englishName}
              onFocus={() => onFocusField?.('englishName')}
              onChange={(e) => {
                setValidationError(null);
                onChangeRecord({ englishName: e.target.value });
              }}
              placeholder={
                isAha ? 'e.g. AHMED WAHEED SHAABAN' : 'e.g. Mohamed Farghaly Amin'
              }
              className={`w-full rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-2 text-[14px] font-medium text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20 ${
                isAha ? 'uppercase' : ''
              }`}
            />
          </div>

          {/* Arabic Name (Only for EgCPR template) */}
          {!isAha && (
            <div>
              <div className="mb-1 flex items-baseline justify-between">
                <label
                  htmlFor="field-arabic-name"
                  className="text-[12px] font-semibold tracking-wide text-slate-200"
                >
                  Arabic Name
                </label>
                <span className="font-arabic text-[11px] text-slate-400">
                  الاسم بالعربية
                </span>
              </div>
              <input
                id="field-arabic-name"
                type="text"
                dir="rtl"
                value={record.arabicName}
                onFocus={() => onFocusField?.('arabicName')}
                onChange={(e) => {
                  setValidationError(null);
                  onChangeRecord({ arabicName: e.target.value });
                }}
                placeholder="مثال: محمد فرغلي أمين"
                className="font-arabic w-full rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-2 text-[15px] font-bold text-white placeholder:font-normal placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
              />
            </div>
          )}

          {/* Date Completed / Issue Date */}
          <div ref={issueCalendarRef} className="relative">
            <div className="mb-1 flex items-baseline justify-between">
              <label
                htmlFor="field-issue-date"
                className="text-[12px] font-semibold tracking-wide text-slate-200"
              >
                {isAha ? 'Date Completed' : 'Issue Date'}
              </label>
              <div className="flex items-center gap-2.5">
                <span className="font-arabic text-[11px] text-slate-400">
                  {isAha ? 'تاريخ الإتمام' : 'التاريخ'}
                </span>
                <button
                  type="button"
                  onClick={() => handleSetTodayForTarget('date')}
                  className="text-[11px] font-semibold text-[#D4AF6A] transition-colors hover:text-[#E7C98A] hover:underline cursor-pointer"
                >
                  Today
                </button>
              </div>
            </div>
            <div className="relative flex items-center">
              <input
                id="field-issue-date"
                type="text"
                value={record.date}
                onClick={() => openCalendarFor('date')}
                onFocus={() => {
                  onFocusField?.('date');
                  openCalendarFor('date');
                }}
                onChange={(e) => applyDateString(e.target.value)}
                placeholder={isAha ? 'e.g. 7 Jan 2020' : 'e.g. 4 October 2026'}
                className="w-full cursor-pointer rounded-lg border border-[#2A3548] bg-[#1A2230] py-2 pl-3 pr-10 text-[14px] font-medium text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
              />
              <button
                type="button"
                onClick={() => openCalendarFor('date', true)}
                aria-label="Pick date from calendar"
                aria-expanded={calendarTarget === 'date'}
                className={`absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
                  calendarTarget === 'date'
                    ? 'bg-[#D4AF6A] text-[#0D1117]'
                    : 'text-[#D4AF6A] hover:bg-[#253042]'
                }`}
              >
                <Calendar className="h-4 w-4" />
              </button>
            </div>

            {calendarTarget === 'date' && renderCalendarPopover('date')}
          </div>

          {/* AHA BLS Specific Fields vs EgCPR Serial */}
          {isAha ? (
            <>
              {/* Expiration Date — Auto +2 Years */}
              <div>
                <div className="mb-1 flex items-baseline justify-between">
                  <label
                    htmlFor="field-expiration-date"
                    className="text-[12px] font-semibold tracking-wide text-slate-200"
                  >
                    Expiration Date
                  </label>
                  <span className="font-arabic text-[11px] text-[#D4AF6A]">
                    تلقائي بعد عامين (+2 yrs)
                  </span>
                </div>
                <input
                  id="field-expiration-date"
                  type="text"
                  value={record.expirationDate}
                  onFocus={() => onFocusField?.('expirationDate')}
                  onChange={(e) =>
                    onChangeRecord({ expirationDate: e.target.value })
                  }
                  placeholder="e.g. Dec 2028"
                  className="w-full rounded-lg border border-[#2A3548] bg-[#161D29] px-3 py-2 text-[13.5px] font-medium text-[#F3DFAF] placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                />
              </div>

              {/* Instructor Name */}
              <div>
                <div className="mb-1 flex items-baseline justify-between">
                  <label
                    htmlFor="field-instructor-name"
                    className="text-[12px] font-semibold tracking-wide text-slate-200"
                  >
                    Instructor Name
                  </label>
                  <span className="font-arabic text-[11px] text-slate-400">
                    اسم المدرب
                  </span>
                </div>
                <input
                  id="field-instructor-name"
                  type="text"
                  value={record.instructorName}
                  onFocus={() => onFocusField?.('instructorName')}
                  onChange={(e) =>
                    onChangeRecord({ instructorName: e.target.value })
                  }
                  placeholder="e.g. Sally Saad Shaaban"
                  className="w-full rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-2 text-[14px] font-medium text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                />
              </div>

              {/* Auto-Generated Instructor ID & eCard Code */}
              <div className="space-y-3 border-t border-[#1E2736] pt-3">
                {/* Instructor ID */}
                <div>
                  <div className="mb-1 flex items-baseline justify-between">
                    <label
                      htmlFor="field-instructor-id"
                      className="text-[12px] font-semibold tracking-wide text-slate-200"
                    >
                      Instructor ID
                    </label>
                    <span className="font-arabic text-[11px] text-[#D4AF6A]">
                      تلقائي من التطبيق
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="field-instructor-id"
                      type="text"
                      value={record.instructorId}
                      onFocus={() => onFocusField?.('instructorId')}
                      onChange={(e) =>
                        onChangeRecord({ instructorId: e.target.value })
                      }
                      placeholder="1907000219"
                      className="font-mono-tabular flex-1 rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-1.5 text-[13px] font-medium text-white focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                    />
                    <button
                      type="button"
                      onClick={onRegenerateInstructorId}
                      title="توليد رقم مدرب جديد تلقائياً"
                      className="flex items-center gap-1 rounded-lg border border-[#2D394E] bg-[#1A2230] px-2.5 py-1.5 text-[11.5px] font-medium text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:bg-[#232D3F] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#D4AF6A]" />
                      <span className="font-arabic">توليد</span>
                    </button>
                  </div>
                </div>

                {/* eCard Code */}
                <div>
                  <div className="mb-1 flex items-baseline justify-between">
                    <label
                      htmlFor="field-ecard-code"
                      className="text-[12px] font-semibold tracking-wide text-slate-200"
                    >
                      eCard Code
                    </label>
                    <span className="font-arabic text-[11px] text-[#D4AF6A]">
                      تلقائي لكل شهادة
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      id="field-ecard-code"
                      type="text"
                      value={record.ecardCode}
                      onFocus={() => onFocusField?.('ecardCode')}
                      onChange={(e) =>
                        onChangeRecord({
                          ecardCode: e.target.value.toUpperCase(),
                        })
                      }
                      placeholder="07A4D74F7665"
                      className="font-mono-tabular flex-1 rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-1.5 text-[13px] font-medium uppercase text-white focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                    />
                    <button
                      type="button"
                      onClick={onRegenerateEcardCode}
                      title="توليد كود بطاقة ورمز QR جديد تلقائياً"
                      className="flex items-center gap-1 rounded-lg border border-[#2D394E] bg-[#1A2230] px-2.5 py-1.5 text-[11.5px] font-medium text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:bg-[#232D3F] whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-[#D4AF6A]" />
                      <span className="font-arabic">توليد</span>
                    </button>
                  </div>
                </div>

                {/* Automatic QR Code Info & Live Preview Row */}
                <div className="flex items-center justify-between gap-2 pt-0.5 text-[11.5px] text-slate-400">
                  <span className="flex items-center gap-1.5 text-slate-300">
                    <QrCode className="h-3.5 w-3.5 text-[#D4AF6A]" />
                    <span className="font-arabic">QR حقيقي يعرض الشهادة</span>
                  </span>
                  <button
                    type="button"
                    onClick={onPreviewQrPage}
                    className="flex items-center gap-1 text-[11px] font-semibold text-[#D4AF6A] transition-colors hover:text-[#F3DFAF] hover:underline whitespace-nowrap cursor-pointer"
                  >
                    <Eye className="h-3 w-3" />
                    <span className="font-arabic">معاينة صفحة الـ QR</span>
                  </button>
                </div>
              </div>
            </>
          ) : (
            /* Optional Serial Number Row (EgCPR only) */
            <div className="border-t border-[#1E2736] pt-3">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="toggle-serial"
                  className="text-[12px] font-medium text-slate-300"
                >
                  Serial Number <span className="text-slate-500">(Optional)</span>
                </label>
                <button
                  id="toggle-serial"
                  type="button"
                  role="switch"
                  aria-checked={includeSerial}
                  onClick={() => onToggleSerial(!includeSerial)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    includeSerial ? 'bg-[#A61C24]' : 'bg-[#2A3548]'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white shadow transition-transform ${
                      includeSerial ? 'translate-x-[18px]' : 'translate-x-[3px]'
                    }`}
                  />
                </button>
              </div>

              {includeSerial && (
                <div className="mt-2.5 flex items-center gap-2">
                  <input
                    type="text"
                    value={record.serial}
                    onFocus={() => onFocusField?.('serial')}
                    onChange={(e) => onChangeRecord({ serial: e.target.value })}
                    placeholder="CERT-2026-001"
                    className="font-mono-tabular flex-1 rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-1.5 text-[13px] font-medium text-white focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
                  />
                  <button
                    type="button"
                    onClick={onIncrementSerial}
                    title="Auto-increment serial number"
                    className="flex items-center gap-1 rounded-lg border border-[#2D394E] bg-[#1A2230] px-2.5 py-1.5 text-[12px] font-medium text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:bg-[#232D3F] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Plus className="h-3.5 w-3.5 text-[#D4AF6A]" />
                    <span>Next</span>
                  </button>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* Bottom Primary Action: Finish Entering Data & Create Certificate */}
      <div className="space-y-2.5 border-t border-[#1E2736] pt-3.5">
        {validationError && (
          <p dir="rtl" className="font-arabic text-[12px] font-medium text-rose-400">
            {validationError}
          </p>
        )}

        <button
          type="submit"
          disabled={!canExport}
          className={`flex w-full items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-[13px] font-bold transition-all disabled:opacity-50 cursor-pointer ${
            isGenerated
              ? 'border border-emerald-500/60 bg-emerald-600/20 text-emerald-300 hover:bg-emerald-600/30'
              : 'bg-[#A61C24] text-white shadow-[0_6px_18px_rgba(166,28,36,0.35)] hover:bg-[#BE222B]'
          }`}
        >
          {isGenerated ? (
            <>
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="font-arabic">تم إعداد الشهادة بنجاح</span>
            </>
          ) : (
            <>
              <Award className="h-4 w-4 shrink-0 text-[#F3DFAF]" />
              <span className="font-arabic">إنهاء البيانات وعمل الشهادة</span>
            </>
          )}
        </button>

        {/* Ready-to-Export Actions */}
        {isGenerated && (
          <div className="space-y-2.5 rounded-lg border border-[#D4AF6A]/35 bg-[#17202E] p-3">
            <span className="font-arabic block text-center text-[12px] font-semibold text-[#F3DFAF]">
              الشهادة جاهزة للتحميل والطباعة
            </span>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={!canExport || exportingType !== null}
                onClick={onDownloadPng}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-[#D4AF6A]/60 bg-[#1B2331] px-3 py-2 text-[12px] font-semibold text-[#F3DFAF] transition-colors hover:border-[#D4AF6A] hover:bg-[#232D3F] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {exportingType === 'png' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : recentExport === 'png' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <Download className="h-3.5 w-3.5 text-[#D4AF6A]" />
                )}
                <span className="font-arabic">تحميل PNG</span>
              </button>

              <button
                type="button"
                disabled={!canExport || exportingType !== null}
                onClick={onDownloadPdf}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-[#A61C24] px-3 py-2 text-[12px] font-semibold text-white transition-colors hover:bg-[#BE222B] disabled:opacity-50 whitespace-nowrap cursor-pointer"
              >
                {exportingType === 'pdf' ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : recentExport === 'pdf' ? (
                  <Check className="h-3.5 w-3.5 text-emerald-300" />
                ) : (
                  <FileDown className="h-3.5 w-3.5" />
                )}
                <span className="font-arabic">تحميل PDF</span>
              </button>
            </div>
          </div>
        )}

        {/* Always-accessible button to exit previous certificate mode and start a new one */}
        <button
          type="button"
          disabled={isResetDisabled}
          onClick={() => {
            setValidationError(null);
            setCalendarTarget(null);
            onResetForNew();
          }}
          className={`flex w-full items-center justify-center gap-2 rounded-lg border px-4 py-2 text-[12px] font-semibold transition-colors disabled:opacity-40 cursor-pointer ${
            isGenerated
              ? 'border-[#D4AF6A] bg-[#1E2738] text-[#F3DFAF] hover:bg-[#263248]'
              : 'border-[#2D394E] bg-[#18202E] text-slate-200 hover:border-[#D4AF6A]/70 hover:bg-[#202B3D] hover:text-[#F3DFAF]'
          }`}
        >
          <FilePlus2 className="h-3.5 w-3.5 shrink-0 text-[#D4AF6A]" />
          <span className="font-arabic">عمل شهادة جديدة</span>
        </button>
      </div>
    </form>
  );
};
