import React, { useEffect, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Contrast,
  Crosshair,
  Maximize2,
  Minimize2,
} from 'lucide-react';
import {
  CalibrationSettings,
  CertificateRecord,
  FieldCalibration,
  FieldKey,
  ImageEnhancement,
  PRESET_FIELDS,
  TemplatePresetId,
} from '../types/certificate';
import {
  ensureCanvasFontsReady,
  renderCertificateToCanvas,
} from '../utils/canvasRenderer';

interface CertificateCanvasProps {
  presetId: TemplatePresetId;
  templateImg: HTMLImageElement | null;
  record: CertificateRecord;
  calibration: CalibrationSettings;
  enhancement: ImageEnhancement;
  includeSerial: boolean;
  showGuides: boolean;
  activeField: FieldKey;
  onToggleEnhancement: () => void;
  onToggleGuides: () => void;
  onSelectField: (field: FieldKey) => void;
  onUpdateFieldPosition: (field: FieldKey, patch: Partial<FieldCalibration>) => void;
  exportNotice?: string | null;
  highlightReady?: boolean;
  stageRef?: React.RefObject<HTMLElement | null>;
  batchContext?: {
    total: number;
    currentIndex: number;
    onPrev: () => void;
    onNext: () => void;
  } | null;
}

export const CertificateCanvas: React.FC<CertificateCanvasProps> = ({
  presetId,
  templateImg,
  record,
  calibration,
  enhancement,
  includeSerial,
  showGuides,
  activeField,
  onToggleEnhancement,
  onToggleGuides,
  onSelectField,
  onUpdateFieldPosition,
  exportNotice,
  highlightReady,
  stageRef,
  batchContext,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [zoomFull, setZoomFull] = useState(false);
  const [draggingField, setDraggingField] = useState<FieldKey | null>(null);
  const [fontsReady, setFontsReady] = useState(false);

  // Ensure Cairo & Inter fonts are fully ready before initial render
  useEffect(() => {
    let active = true;
    ensureCanvasFontsReady().then(() => {
      if (active) setFontsReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  // Redraw canvas whenever template, text, calibration, enhancement, guides, or fonts change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !templateImg) return;

    renderCertificateToCanvas(canvas, templateImg, record, calibration, {
      presetId,
      showGuides,
      activeField,
      includeSerial,
      enhancement,
    });
  }, [
    presetId,
    templateImg,
    record,
    calibration,
    enhancement,
    showGuides,
    activeField,
    includeSerial,
    fontsReady,
  ]);

  const getPointerPercent = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const x = Math.min(100, Math.max(0, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.min(100, Math.max(0, ((e.clientY - rect.top) / rect.height) * 100));
    return {
      x: Math.round(x * 10) / 10,
      y: Math.round(y * 10) / 10,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!showGuides) return;
    const pos = getPointerPercent(e);
    if (!pos) return;

    const candidates: FieldKey[] =
      presetId === 'egcpr'
        ? includeSerial
          ? ['englishName', 'arabicName', 'date', 'serial']
          : ['englishName', 'arabicName', 'date']
        : PRESET_FIELDS[presetId];

    let closest: FieldKey | null = null;
    let bestDist = Infinity;

    for (const key of candidates) {
      const cfg = calibration[key];
      const dx = (pos.x - cfg.x) * 0.55;
      const dy = pos.y - cfg.y;
      const dist = Math.hypot(dx, dy);
      if (dist < bestDist) {
        bestDist = dist;
        closest = key;
      }
    }

    if (closest && bestDist < 12) {
      e.currentTarget.setPointerCapture(e.pointerId);
      onSelectField(closest);
      setDraggingField(closest);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draggingField) return;
    const pos = getPointerPercent(e);
    if (!pos) return;
    onUpdateFieldPosition(draggingField, { x: pos.x, y: pos.y });
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (draggingField) {
      e.currentTarget.releasePointerCapture(e.pointerId);
      setDraggingField(null);
    }
  };

  const width = templateImg?.naturalWidth ?? 1200;
  const height = templateImg?.naturalHeight ?? 896;

  return (
    <main
      ref={stageRef}
      className="drafting-mat relative flex min-h-[420px] flex-1 flex-col overflow-hidden lg:min-h-0"
    >
      {/* Slim Obsidian Studio Canvas Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1E2736] bg-[#10151E]/90 px-5 py-2.5 backdrop-blur-xs">
        <div className="flex items-center gap-3 text-[12px] text-slate-400">
          <span className="font-mono-tabular font-medium text-slate-200">
            {width} × {height} px
          </span>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-[#D4AF6A]">300 DPI Print Ready</span>
          {exportNotice && (
            <>
              <span aria-hidden="true" className="text-slate-600">
                ·
              </span>
              <span className="font-medium text-emerald-400">{exportNotice}</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {batchContext && batchContext.total > 0 && (
            <div className="mr-1 flex items-center gap-1 rounded-md border border-[#283346] bg-[#161E2B] px-1.5 py-0.5">
              <button
                type="button"
                onClick={batchContext.onPrev}
                disabled={batchContext.currentIndex <= 0}
                aria-label="Previous trainee"
                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-[#232E40] disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="font-mono-tabular px-1.5 text-[11px] font-semibold text-[#F3DFAF]">
                {batchContext.currentIndex + 1} / {batchContext.total}
              </span>
              <button
                type="button"
                onClick={batchContext.onNext}
                disabled={batchContext.currentIndex >= batchContext.total - 1}
                aria-label="Next trainee"
                className="flex h-6 w-6 items-center justify-center rounded text-slate-300 hover:bg-[#232E40] disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleEnhancement}
            title="Boost template contrast and color vibrancy"
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              enhancement.enabled
                ? 'border-[#D4AF6A] bg-[#D4AF6A] text-[#0D1117]'
                : 'border-[#283346] bg-[#161E2B] text-slate-300 hover:border-[#3A4861] hover:text-white'
            }`}
          >
            <Contrast className="h-3.5 w-3.5" />
            <span>{enhancement.enabled ? 'Extra Vivid On' : 'Boost Colors'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleGuides}
            className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[12px] font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              showGuides
                ? 'border-[#A61C24] bg-[#A61C24] text-white'
                : 'border-[#283346] bg-[#161E2B] text-slate-300 hover:border-[#3A4861] hover:text-white'
            }`}
          >
            <Crosshair className="h-3.5 w-3.5" />
            <span>{showGuides ? 'Guides On' : 'Guides'}</span>
          </button>

          <button
            type="button"
            onClick={() => setZoomFull((z) => !z)}
            title={zoomFull ? 'Fit certificate to viewport' : 'Inspect at 100% scale'}
            className="flex items-center gap-1.5 rounded-md border border-[#283346] bg-[#161E2B] px-2.5 py-1.5 text-[12px] font-medium text-slate-300 transition-colors hover:border-[#3A4861] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
          >
            {zoomFull ? (
              <>
                <Minimize2 className="h-3.5 w-3.5" />
                <span>Fit View</span>
              </>
            ) : (
              <>
                <Maximize2 className="h-3.5 w-3.5" />
                <span>100%</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Live Framed Certificate Gallery Stage */}
      <div
        className={`flex flex-1 items-center justify-center p-4 sm:p-7 ${
          zoomFull ? 'items-start justify-start overflow-auto' : 'overflow-hidden'
        }`}
      >
        {templateImg ? (
          <div
            className={`relative bg-white transition-all duration-300 ${
              highlightReady
                ? 'shadow-[0_0_0_3px_#D4AF6A,0_24px_64px_rgba(212,175,106,0.3)] ring-2 ring-[#D4AF6A]'
                : 'shadow-[0_24px_64px_rgba(0,0,0,0.65)] ring-1 ring-[#D4AF6A]/25'
            } ${
              zoomFull
                ? 'shrink-0'
                : 'flex max-h-full max-w-full items-center justify-center'
            }`}
          >
            <canvas
              ref={canvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              style={
                zoomFull
                  ? { width: `${width}px`, height: `${height}px` }
                  : {
                      maxWidth: '100%',
                      maxHeight: 'calc(100vh - 140px)',
                      width: 'auto',
                      height: 'auto',
                    }
              }
              className={`block select-none ${
                showGuides
                  ? draggingField
                    ? 'cursor-grabbing'
                    : 'cursor-crosshair'
                  : 'cursor-default'
              }`}
            />
          </div>
        ) : (
          <div className="rounded-lg border border-[#253042] bg-[#131923] px-8 py-10 text-center">
            <p className="text-[14px] font-semibold text-slate-100">
              Loading certificate template...
            </p>
            <p className="mt-1 text-[12px] text-slate-400">
              Preparing high-resolution 300 DPI landscape canvas
            </p>
          </div>
        )}
      </div>
    </main>
  );
};
