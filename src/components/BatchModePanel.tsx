import React, { useMemo, useRef, useState } from 'react';
import {
  Archive,
  FileSpreadsheet,
  Loader2,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { CertificateRecord, TemplatePresetId } from '../types/certificate';

interface BatchModePanelProps {
  presetId: TemplatePresetId;
  records: CertificateRecord[];
  selectedIndex: number;
  includeSerial: boolean;
  isExportingZip: boolean;
  zipProgress: { completed: number; total: number; label: string } | null;
  errorMessage: string | null;
  onUploadFile: (file: File) => Promise<void>;
  onDownloadSample: () => void;
  onSelectIndex: (index: number) => void;
  onRemoveRecord: (index: number) => void;
  onClearRecords: () => void;
  onToggleSerial: (enabled: boolean) => void;
  onExportAllZip: () => Promise<void>;
}

export const BatchModePanel: React.FC<BatchModePanelProps> = ({
  presetId,
  records,
  selectedIndex,
  includeSerial,
  isExportingZip,
  zipProgress,
  errorMessage,
  onUploadFile,
  onDownloadSample,
  onSelectIndex,
  onRemoveRecord,
  onClearRecords,
  onToggleSerial,
  onExportAllZip,
}) => {
  const isAha = presetId === 'aha-bls';
  const isSadatQuality = presetId === 'sadat-quality';
  const isSadat = presetId === 'sadat' || isSadatQuality;
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return records
      .map((rec, originalIndex) => ({ rec, originalIndex }))
      .filter(({ rec }) => {
        if (!q) return true;
        return (
          rec.englishName.toLowerCase().includes(q) ||
          rec.arabicName.toLowerCase().includes(q) ||
          rec.honorificTitle.toLowerCase().includes(q) ||
          rec.date.toLowerCase().includes(q) ||
          rec.serial.toLowerCase().includes(q) ||
          rec.instructorName.toLowerCase().includes(q) ||
          rec.ecardCode.toLowerCase().includes(q) ||
          rec.certNumber.toLowerCase().includes(q) ||
          rec.periodFrom.toLowerCase().includes(q) ||
          rec.periodTo.toLowerCase().includes(q)
        );
      });
  }, [records, query]);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    await onUploadFile(file);
  };

  return (
    <div className="space-y-3.5 px-5 py-4">
      {/* Upload Dropzone */}
      <div>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx,.xls,.csv"
          className="hidden"
          onChange={async (e) => {
            await handleFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <div
          onClick={() => fileInputRef.current?.click()}
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={async (e) => {
            e.preventDefault();
            setIsDragging(false);
            await handleFile(e.dataTransfer.files?.[0]);
          }}
          className={`flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed px-4 py-5 text-center transition-colors ${
            isDragging
              ? 'border-[#D4AF6A] bg-[#D4AF6A]/10'
              : 'border-[#2E3A4E] bg-[#18202E] hover:border-[#D4AF6A]/60 hover:bg-[#1E2738]'
          }`}
        >
          <Upload className="mb-2 h-5 w-5 text-[#D4AF6A]" />
          <p className="text-[13px] font-semibold text-slate-100">
            Upload Excel or CSV
          </p>
          <p className="mt-1 text-[11px] text-slate-400">
            {isAha
              ? 'Columns: English_Name, Date_Completed, Instructor_Name (eCard & QR auto)'
              : isSadatQuality
                ? 'Columns: Title, Arabic_Name, Period_From, Period_To, Issue_Date (Cert # auto)'
                : isSadat
                  ? 'Columns: Arabic_Name, Period_From, Period_To, Issue_Date (Cert # auto)'
                  : 'Columns: English_Name, Arabic_Name, Date, Serial'}
          </p>
        </div>

        <button
          type="button"
          onClick={onDownloadSample}
          className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-lg border border-[#2B374B] bg-[#1A2230] px-3 py-2 text-[12px] font-medium text-slate-200 transition-colors hover:border-[#D4AF6A]/60 hover:bg-[#222C3E] whitespace-nowrap cursor-pointer"
        >
          <FileSpreadsheet className="h-3.5 w-3.5 text-[#D4AF6A]" />
          <span>
            {isAha
              ? 'Download AHA Sample Excel'
              : isSadatQuality
                ? 'Download Quality Sample Excel'
                : isSadat
                  ? 'Download Sadat Sample Excel'
                  : 'Download Sample Excel Template'}
          </span>
        </button>

        {errorMessage && (
          <p className="mt-2 text-[12px] font-medium text-rose-400">
            {errorMessage}
          </p>
        )}
      </div>

      {/* Serial Toggle for Batch (EgCPR only) */}
      {!isAha && !isSadat && (
        <div className="flex items-center justify-between border-y border-[#1E2736] py-2.5">
          <span className="text-[12px] font-medium text-slate-300">
            Print Serial Number column
          </span>
          <button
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
      )}

      {/* Loaded Records Preview Table */}
      {records.length > 0 ? (
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="font-mono-tabular text-[12px] font-semibold text-slate-200">
              {records.length} {records.length === 1 ? 'record' : 'records'} loaded
            </span>
            <button
              type="button"
              onClick={onClearRecords}
              className="text-[11px] font-medium text-slate-400 transition-colors hover:text-rose-400 cursor-pointer"
            >
              Clear list
            </button>
          </div>

          {records.length > 5 && (
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter trainees..."
                className="w-full rounded-lg border border-[#2A3548] bg-[#1A2230] py-1.5 pl-8 pr-3 text-[12px] text-white placeholder:text-slate-500 focus:border-[#D4AF6A] focus:outline-none"
              />
            </div>
          )}

          <div className="max-h-[220px] overflow-y-auto rounded-lg border border-[#253042] bg-[#161D29]">
            <table className="w-full border-collapse text-left">
              <thead className="sticky top-0 z-10 border-b border-[#253042] bg-[#1A2230] text-[11px] font-semibold text-slate-400">
                <tr>
                  <th className="w-8 px-2.5 py-2 font-mono-tabular">#</th>
                  <th className="px-2 py-2">Trainee</th>
                  <th className="w-8 px-1.5 py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#1F2838] text-[12px]">
                {filtered.map(({ rec, originalIndex }) => {
                  const active = originalIndex === selectedIndex;
                  return (
                    <tr
                      key={rec.id}
                      onClick={() => onSelectIndex(originalIndex)}
                      className={`cursor-pointer transition-colors ${
                        active
                          ? 'bg-[#D4AF6A]/15 text-white'
                          : 'text-slate-300 hover:bg-[#1D2636]'
                      }`}
                    >
                      <td className="px-2.5 py-2 align-top font-mono-tabular text-[11px] text-slate-500">
                        {originalIndex + 1}
                      </td>
                      <td className="max-w-[200px] px-2 py-2">
                        {isSadat ? (
                          <>
                            <p
                              dir="rtl"
                              className="font-arabic truncate text-[12.5px] font-bold text-slate-100"
                            >
                              {isSadatQuality && rec.honorificTitle
                                ? `${rec.honorificTitle} / ${rec.arabicName || '—'}`
                                : rec.arabicName || '—'}
                            </p>
                            <p className="mt-0.5 truncate font-mono-tabular text-[10.5px] text-[#E6CFA0]">
                              #{rec.certNumber} · {rec.date}
                            </p>
                            <p className="mt-0.5 truncate text-[10px] text-slate-400">
                              {rec.periodFrom} → {rec.periodTo}
                            </p>
                          </>
                        ) : (
                          <>
                            <p className="truncate font-semibold text-slate-100">
                              {rec.englishName || '—'}
                            </p>
                            {isAha ? (
                              <>
                                <p className="truncate text-[11px] text-[#E6CFA0]">
                                  {rec.instructorName || '—'}
                                </p>
                                <p className="mt-0.5 truncate font-mono-tabular text-[10px] text-slate-400">
                                  {rec.date} → {rec.expirationDate} · {rec.ecardCode}
                                </p>
                              </>
                            ) : (
                              <>
                                <p
                                  dir="rtl"
                                  className="font-arabic truncate text-[12px] text-[#E6CFA0]"
                                >
                                  {rec.arabicName || '—'}
                                </p>
                                <p className="mt-0.5 truncate font-mono-tabular text-[10px] text-slate-400">
                                  {rec.date}
                                  {includeSerial && rec.serial ? ` · ${rec.serial}` : ''}
                                </p>
                              </>
                            )}
                          </>
                        )}
                      </td>
                      <td className="px-1.5 py-2 align-top">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveRecord(originalIndex);
                          }}
                          aria-label={`Remove ${rec.englishName || rec.arabicName}`}
                          className="rounded p-1 text-slate-500 hover:bg-[#253042] hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Export Progress */}
          {isExportingZip && zipProgress && (
            <div className="space-y-1.5 pt-1">
              <div className="flex items-center justify-between text-[11px]">
                <span className="truncate text-slate-300">
                  {zipProgress.label}
                </span>
                <span className="font-mono-tabular font-semibold text-[#D4AF6A]">
                  {zipProgress.completed}/{zipProgress.total}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#242F42]">
                <div
                  className="h-full bg-[#D4AF6A] transition-all duration-150"
                  style={{
                    width: `${Math.round(
                      (zipProgress.completed / Math.max(1, zipProgress.total)) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Generate All ZIP CTA */}
          <button
            type="button"
            disabled={isExportingZip}
            onClick={onExportAllZip}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#A61C24] px-4 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[#BE222B] disabled:opacity-60 whitespace-nowrap cursor-pointer"
          >
            {isExportingZip ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Generating ZIP...</span>
              </>
            ) : (
              <>
                <Archive className="h-4 w-4" />
                <span>Generate All ({records.length} PNGs in ZIP)</span>
              </>
            )}
          </button>
        </div>
      ) : (
        <div className="rounded-lg border border-[#222B3A] bg-[#161D29] px-3.5 py-3.5 text-center">
          <p className="text-[12px] font-medium text-slate-300">
            No batch spreadsheet loaded yet
          </p>
          <p className="mt-1 text-[11px] leading-relaxed text-slate-500">
            Download the sample Excel template, fill trainee names and dates, then
            drop it above to export all certificates in one ZIP archive.
          </p>
        </div>
      )}
    </div>
  );
};
