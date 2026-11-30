import React, { useEffect, useRef, useState } from 'react';
import {
  Award,
  Calendar,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  FilePlus2,
  Loader2,
  Plus,
} from 'lucide-react';
import { CertificateRecord, FieldKey } from '../types/certificate';

interface SingleModePanelProps {
  record: CertificateRecord;
  includeSerial: boolean;
  isGenerated: boolean;
  focusTrigger?: number;
  onChangeRecord: (patch: Partial<CertificateRecord>) => void;
  onToggleSerial: (enabled: boolean) => void;
  onIncrementSerial: () => void;
  onGenerateCertificate: () => void;
  onResetForNew: () => void;
  onFocusField?: (field: FieldKey) => void;
  onDownloadPng: () => void;
  onDownloadPdf: () => void;
  exportingType: 'png' | 'pdf' | 'zip' | null;
  recentExport: 'png' | 'pdf' | null;
  canExport: boolean;
}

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

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

function formatReadableDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

function parseReadableDate(value: string): Date {
  const parsed = new Date(value);
  if (!Number.isNaN(parsed.getTime())) return parsed;
  return new Date();
}

export const SingleModePanel: React.FC<SingleModePanelProps> = ({
  record,
  includeSerial,
  isGenerated,
  focusTrigger = 0,
  onChangeRecord,
  onToggleSerial,
  onIncrementSerial,
  onGenerateCertificate,
  onResetForNew,
  onFocusField,
  onDownloadPng,
  onDownloadPdf,
  exportingType,
  recentExport,
  canExport,
}) => {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [viewDate, setViewDate] = useState<Date>(() => parseReadableDate(record.date));
  const calendarWrapperRef = useRef<HTMLDivElement>(null);
  const englishInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (focusTrigger > 0) {
      setValidationError(null);
      setCalendarOpen(false);
      englishInputRef.current?.focus();
    }
  }, [focusTrigger]);

  useEffect(() => {
    if (!calendarOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (
        calendarWrapperRef.current &&
        !calendarWrapperRef.current.contains(e.target as Node)
      ) {
        setCalendarOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [calendarOpen]);

  const toggleCalendar = () => {
    if (!calendarOpen) {
      setViewDate(parseReadableDate(record.date));
    }
    setCalendarOpen((prev) => !prev);
  };

  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();
  const firstDayOffset = new Date(viewYear, viewMonth, 1).getDay();
  const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
  const selectedParsed = parseReadableDate(record.date);

  const handleSelectDay = (day: number) => {
    onChangeRecord({ date: `${day} ${MONTHS[viewMonth]} ${viewYear}` });
    setCalendarOpen(false);
  };

  const handleFinishSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!record.englishName.trim() && !record.arabicName.trim()) {
      setValidationError('يرجى إدخال اسم المتدرب (بالإنجليزي أو بالعربي) أولاً');
      englishInputRef.current?.focus();
      return;
    }
    setValidationError(null);
    setCalendarOpen(false);
    onGenerateCertificate();
  };

  return (
    <form onSubmit={handleFinishSubmit} className="space-y-3.5 px-5 py-4">
      {/* English Name */}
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
          placeholder="e.g. Mohamed Farghaly Amin"
          className="w-full rounded-lg border border-[#2A3548] bg-[#1A2230] px-3 py-2 text-[14px] font-medium text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
        />
      </div>

      {/* Arabic Name */}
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

      {/* Issue Date — Always immediately visible above the fold */}
      <div ref={calendarWrapperRef} className="relative">
        <div className="mb-1 flex items-baseline justify-between">
          <label
            htmlFor="field-issue-date"
            className="text-[12px] font-semibold tracking-wide text-slate-200"
          >
            Issue Date
          </label>
          <div className="flex items-center gap-2.5">
            <span className="font-arabic text-[11px] text-slate-400">
              التاريخ
            </span>
            <button
              type="button"
              onClick={() => {
                onChangeRecord({ date: formatReadableDate(new Date()) });
                setCalendarOpen(false);
              }}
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
            onClick={() => {
              if (!calendarOpen) {
                setViewDate(parseReadableDate(record.date));
                setCalendarOpen(true);
              }
            }}
            onFocus={() => {
              onFocusField?.('date');
              if (!calendarOpen) {
                setViewDate(parseReadableDate(record.date));
                setCalendarOpen(true);
              }
            }}
            onChange={(e) => onChangeRecord({ date: e.target.value })}
            placeholder="e.g. 4 October 2026"
            className="w-full cursor-pointer rounded-lg border border-[#2A3548] bg-[#1A2230] py-2 pl-3 pr-10 text-[14px] font-medium text-white placeholder:text-slate-500 transition-colors focus:border-[#D4AF6A] focus:outline-none focus:ring-2 focus:ring-[#D4AF6A]/20"
          />
          <button
            type="button"
            onClick={toggleCalendar}
            aria-label="Pick date from calendar"
            aria-expanded={calendarOpen}
            className={`absolute right-1.5 flex h-7 w-7 items-center justify-center rounded-md transition-colors cursor-pointer ${
              calendarOpen
                ? 'bg-[#D4AF6A] text-[#0D1117]'
                : 'text-[#D4AF6A] hover:bg-[#253042]'
            }`}
          >
            <Calendar className="h-4 w-4" />
          </button>
        </div>

        {/* Custom iframe-safe Calendar Popover */}
        {calendarOpen && (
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
                  {Array.from({ length: 11 }, (_, idx) => 2022 + idx).map((yr) => (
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
                onClick={() => {
                  const now = new Date();
                  onChangeRecord({ date: formatReadableDate(now) });
                  setViewDate(now);
                  setCalendarOpen(false);
                }}
                className="font-arabic text-[11px] font-semibold text-[#D4AF6A] hover:underline cursor-pointer"
              >
                تاريخ اليوم (Today)
              </button>
              <button
                type="button"
                onClick={() => setCalendarOpen(false)}
                className="text-[11px] font-medium text-slate-400 hover:text-slate-200 cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Optional Serial Number Row */}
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
          disabled={!isGenerated && !record.englishName.trim() && !record.arabicName.trim()}
          onClick={() => {
            setValidationError(null);
            setCalendarOpen(false);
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
