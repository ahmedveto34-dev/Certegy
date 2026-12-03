import React, { useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  RotateCcw,
  Upload,
} from 'lucide-react';
import {
  BUILT_IN_PRESETS,
  TemplateConfig,
  TemplatePresetId,
} from '../types/certificate';

interface TemplateManagerProps {
  template: TemplateConfig;
  activePreset: TemplatePresetId;
  isOpen: boolean;
  onToggleOpen: () => void;
  onSelectPreset: (presetId: TemplatePresetId) => void;
  onUploadTemplate: (file: File) => Promise<void>;
  onResetTemplate: () => void;
  errorMessage?: string | null;
}

const PRESET_LIST: TemplatePresetId[] = [
  'egcpr',
  'aha-bls',
  'sadat',
  'sadat-quality',
];

export const TemplateManager: React.FC<TemplateManagerProps> = ({
  template,
  activePreset,
  isOpen,
  onToggleOpen,
  onSelectPreset,
  onUploadTemplate,
  onResetTemplate,
  errorMessage,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) return;
    await onUploadTemplate(file);
  };

  const ratio =
    template.width && template.height
      ? (template.width / template.height).toFixed(2)
      : '1.34';

  return (
    <section className="border-t border-[#222B3A]">
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="flex w-full items-center justify-between px-5 py-3 text-left transition-colors hover:bg-[#192130] cursor-pointer"
      >
        <div className="flex min-w-0 items-center gap-2.5">
          <ImageIcon className="h-4 w-4 shrink-0 text-[#D4AF6A]" />
          <div className="min-w-0">
            <span className="block text-[13px] font-semibold tracking-wide text-slate-100">
              Certificate Template
            </span>
            <span className="block truncate text-[11px] text-slate-400">
              {template.name}
            </span>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
        )}
      </button>

      {isOpen && (
        <div className="space-y-3 border-t border-[#1D2533] px-5 pb-4 pt-3">
          {/* Ready-Made Built-In Templates */}
          <div className="grid grid-cols-2 gap-2">
            {PRESET_LIST.map((presetKey) => {
              const preset = BUILT_IN_PRESETS[presetKey];
              const isSelected = activePreset === presetKey && template.isDefault;
              return (
                <button
                  key={presetKey}
                  type="button"
                  onClick={() => onSelectPreset(presetKey)}
                  className={`group flex flex-col overflow-hidden rounded-lg border text-left transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-[#D4AF6A] bg-[#1D2638]'
                      : 'border-[#273244] bg-[#161E2B] hover:border-[#3D4E69]'
                  }`}
                >
                  <div className="relative h-16 w-full overflow-hidden bg-[#0D1117]">
                    <img
                      src={preset.src}
                      alt={preset.fullName}
                      referrerPolicy="no-referrer"
                      className="h-full w-full object-cover object-top opacity-90 transition-opacity group-hover:opacity-100"
                    />
                    {isSelected && (
                      <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#D4AF6A] text-[#0D1117]">
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>
                  <div className="px-2 py-1.5">
                    <span className="block truncate text-[11px] font-semibold text-slate-100">
                      {preset.shortName}
                    </span>
                    <span className="font-arabic block truncate text-[10px] text-slate-400">
                      {preset.arabicName}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Active Template Info / Dropzone */}
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={async (e) => {
              e.preventDefault();
              setIsDragging(false);
              const dropped = e.dataTransfer.files?.[0];
              await handleFile(dropped);
            }}
            className={`relative overflow-hidden rounded-lg border transition-colors ${
              isDragging
                ? 'border-[#D4AF6A] bg-[#D4AF6A]/10'
                : 'border-[#273244] bg-[#18202E]'
            }`}
          >
            <div className="flex items-center gap-3 p-2.5">
              <div className="relative h-12 w-[66px] shrink-0 overflow-hidden rounded border border-[#2E3B50] bg-[#0D1117]">
                {template.src ? (
                  <img
                    src={template.src}
                    alt="Active certificate template thumbnail"
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-slate-500">
                    <ImageIcon className="h-4 w-4" />
                  </div>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <p className="truncate text-[12px] font-semibold text-slate-100">
                  {template.name}
                </p>
                <p className="font-mono-tabular mt-0.5 text-[11px] text-slate-400">
                  {template.width} × {template.height} · {ratio}:1
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={async (e) => {
                await handleFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex flex-1 items-center justify-center gap-1.5 rounded-md border border-[#2D394E] bg-[#1A2230] px-3 py-2 text-[12px] font-medium text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:bg-[#202A3B] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Upload className="h-3.5 w-3.5 text-[#D4AF6A]" />
              <span>Upload Custom</span>
            </button>

            {!template.isDefault && (
              <button
                type="button"
                onClick={onResetTemplate}
                title="Restore Built-In Template"
                className="flex items-center justify-center gap-1.5 rounded-md border border-[#2D394E] bg-[#1A2230] px-3 py-2 text-[12px] font-medium text-slate-300 transition-colors hover:border-[#A61C24] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>

          {errorMessage && (
            <p className="text-[12px] text-rose-400">{errorMessage}</p>
          )}
        </div>
      )}
    </section>
  );
};
