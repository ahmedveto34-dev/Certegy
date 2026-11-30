import React from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ChevronDown,
  ChevronUp,
  Minus,
  Plus,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CalibrationSettings,
  FIELD_LABELS,
  FieldCalibration,
  FieldKey,
  TextAlignOption,
} from '../types/certificate';

interface CalibrationDrawerProps {
  isOpen: boolean;
  onToggleOpen: () => void;
  calibration: CalibrationSettings;
  activeField: FieldKey;
  onSelectField: (field: FieldKey) => void;
  onUpdateField: (field: FieldKey, patch: Partial<FieldCalibration>) => void;
  onResetDefaults: () => void;
  onApplyStandardPreset: () => void;
}

const FIELD_ORDER: FieldKey[] = ['englishName', 'arabicName', 'date', 'serial'];

const SHORT_TABS: Record<FieldKey, string> = {
  englishName: 'English',
  arabicName: 'Arabic',
  date: 'Date',
  serial: 'Serial',
};

function clampAndRound(val: number, min: number, max: number): number {
  const clamped = Math.min(max, Math.max(min, val));
  return Math.round(clamped * 10) / 10;
}

export const CalibrationDrawer: React.FC<CalibrationDrawerProps> = ({
  isOpen,
  onToggleOpen,
  calibration,
  activeField,
  onSelectField,
  onUpdateField,
  onResetDefaults,
  onApplyStandardPreset,
}) => {
  const current = calibration[activeField];

  const nudge = (
    prop: 'x' | 'y' | 'fontSize',
    delta: number,
    min: number,
    max: number
  ) => {
    onUpdateField(activeField, {
      [prop]: clampAndRound(current[prop] + delta, min, max),
    });
  };

  return (
    <section className="border-t border-[#222B3A]">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-[#192130] cursor-pointer"
      >
        <div className="flex items-center gap-2.5">
          <SlidersHorizontal className="h-4 w-4 text-[#D4AF6A]" />
          <div>
            <span className="block text-[13px] font-semibold tracking-wide text-slate-100">
              Fine-Tuning Calibration
            </span>
            <span className="block text-[11px] text-slate-400">
              Adjust X, Y, size & color by 0.1%
            </span>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-4 border-t border-[#1D2533] px-5 pb-5 pt-3.5">
          {/* Field Selector Segmented Control */}
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0E131B] p-1 border border-[#1E2736]">
            {FIELD_ORDER.map((field) => {
              const selected = activeField === field;
              return (
                <button
                  key={field}
                  type="button"
                  onClick={() => onSelectField(field)}
                  className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-[#222C3D] text-[#F3DFAF]'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {SHORT_TABS[field]}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between">
            <span className="text-[12px] font-medium text-slate-200">
              {FIELD_LABELS[activeField].label}
            </span>
            <span className="font-arabic text-[12px] text-[#D4AF6A]">
              {FIELD_LABELS[activeField].arabicLabel}
            </span>
          </div>

          {/* X Position (%) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-400">
                Horizontal X (%)
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => nudge('x', -0.1, 0, 100)}
                  aria-label="Nudge X left 0.1%"
                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2A3548] bg-[#1A2230] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={100}
                  value={current.x}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      onUpdateField(activeField, {
                        x: clampAndRound(parsed, 0, 100),
                      });
                    }
                  }}
                  className="font-mono-tabular w-14 rounded border border-[#2A3548] bg-[#1A2230] px-1.5 py-0.5 text-center text-[11px] font-semibold text-white focus:border-[#D4AF6A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => nudge('x', 0.1, 0, 100)}
                  aria-label="Nudge X right 0.1%"
                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2A3548] bg-[#1A2230] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.1}
              value={current.x}
              onChange={(e) =>
                onUpdateField(activeField, {
                  x: clampAndRound(parseFloat(e.target.value), 0, 100),
                })
              }
              className="precision-slider w-full"
            />
          </div>

          {/* Y Position (%) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-400">
                Vertical Y (%)
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => nudge('y', -0.1, 0, 100)}
                  aria-label="Nudge Y up 0.1%"
                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2A3548] bg-[#1A2230] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  type="number"
                  step={0.1}
                  min={0}
                  max={100}
                  value={current.y}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      onUpdateField(activeField, {
                        y: clampAndRound(parsed, 0, 100),
                      });
                    }
                  }}
                  className="font-mono-tabular w-14 rounded border border-[#2A3548] bg-[#1A2230] px-1.5 py-0.5 text-center text-[11px] font-semibold text-white focus:border-[#D4AF6A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => nudge('y', 0.1, 0, 100)}
                  aria-label="Nudge Y down 0.1%"
                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2A3548] bg-[#1A2230] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={0.1}
              value={current.y}
              onChange={(e) =>
                onUpdateField(activeField, {
                  y: clampAndRound(parseFloat(e.target.value), 0, 100),
                })
              }
              className="precision-slider w-full"
            />
          </div>

          {/* Font Size (% of canvas width) */}
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-semibold text-slate-400">
                Font Size (% Width)
              </label>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => nudge('fontSize', -0.1, 0.5, 8)}
                  aria-label="Decrease font size 0.1%"
                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2A3548] bg-[#1A2230] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <input
                  type="number"
                  step={0.1}
                  min={0.5}
                  max={8}
                  value={current.fontSize}
                  onChange={(e) => {
                    const parsed = parseFloat(e.target.value);
                    if (!Number.isNaN(parsed)) {
                      onUpdateField(activeField, {
                        fontSize: clampAndRound(parsed, 0.5, 8),
                      });
                    }
                  }}
                  className="font-mono-tabular w-14 rounded border border-[#2A3548] bg-[#1A2230] px-1.5 py-0.5 text-center text-[11px] font-semibold text-white focus:border-[#D4AF6A] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => nudge('fontSize', 0.1, 0.5, 8)}
                  aria-label="Increase font size 0.1%"
                  className="flex h-6 w-6 items-center justify-center rounded border border-[#2A3548] bg-[#1A2230] text-slate-200 hover:border-[#D4AF6A]/60 cursor-pointer"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
            <input
              type="range"
              min={0.8}
              max={6.5}
              step={0.1}
              value={current.fontSize}
              onChange={(e) =>
                onUpdateField(activeField, {
                  fontSize: clampAndRound(parseFloat(e.target.value), 0.5, 8),
                })
              }
              className="precision-slider w-full"
            />
          </div>

          {/* Color & Alignment Row */}
          <div className="grid grid-cols-2 gap-3 pt-1">
            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-400">
                Ink Color
              </label>
              <div className="flex items-center gap-2 rounded-md border border-[#2A3548] bg-[#1A2230] px-2 py-1">
                <input
                  type="color"
                  value={current.color}
                  onChange={(e) =>
                    onUpdateField(activeField, { color: e.target.value })
                  }
                  className="h-5 w-6 cursor-pointer border-0 bg-transparent p-0"
                />
                <span className="font-mono-tabular text-[11px] font-medium uppercase text-slate-200">
                  {current.color}
                </span>
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-[11px] font-semibold text-slate-400">
                Alignment
              </label>
              <div className="grid grid-cols-3 gap-1 rounded-md border border-[#2A3548] bg-[#0E131B] p-0.5">
                {(
                  [
                    { value: 'left', icon: AlignLeft, label: 'Align left' },
                    { value: 'center', icon: AlignCenter, label: 'Align center' },
                    { value: 'right', icon: AlignRight, label: 'Align right' },
                  ] as {
                    value: TextAlignOption;
                    icon: React.FC<{ className?: string }>;
                    label: string;
                  }[]
                ).map(({ value, icon: Icon, label }) => (
                  <button
                    key={value}
                    type="button"
                    aria-label={label}
                    onClick={() => onUpdateField(activeField, { align: value })}
                    className={`flex h-6 items-center justify-center rounded transition-colors cursor-pointer ${
                      current.align === value
                        ? 'bg-[#222C3D] text-[#F3DFAF]'
                        : 'text-slate-500 hover:text-slate-200'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Reset & Preset Controls */}
          <div className="flex items-center justify-between gap-2 border-t border-[#1E2736] pt-3">
            <button
              type="button"
              onClick={onResetDefaults}
              className="flex items-center gap-1.5 rounded-md border border-[#2A3548] bg-[#1A2230] px-2.5 py-1.5 text-[11px] font-semibold text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:text-white whitespace-nowrap cursor-pointer"
            >
              <RotateCcw className="h-3 w-3 text-[#D4AF6A]" />
              <span>Reset Default Positions</span>
            </button>

            <button
              type="button"
              onClick={onApplyStandardPreset}
              title="Apply generic template preset (Date X=39.5%, Y=69.0%)"
              className="text-[11px] font-medium text-slate-400 transition-colors hover:text-[#D4AF6A] hover:underline whitespace-nowrap cursor-pointer"
            >
              Generic preset
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
