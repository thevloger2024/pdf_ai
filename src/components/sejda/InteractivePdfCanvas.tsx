import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { renderPdfPageToCanvas } from '../../lib/sejdaBrowserEngines';
import { CropMargins, FormFieldSpec, VisualOverlayItem } from '../../lib/sejdaPdfHelpers';

interface InteractivePdfCanvasProps {
  pdfBytes: Uint8Array | null;
  pageCount: number;
  currentPage: number;
  onPageChange: (page: number) => void;
  // Crop preview overlay
  cropMargins?: CropMargins;
  // Split-in-half guide overlay
  splitGuide?: { direction: 'vertical' | 'horizontal'; ratio: number };
  // Visual overlays (edit, annotate, redact)
  overlays?: VisualOverlayItem[];
  onRemoveOverlay?: (id: string) => void;
  // Form fields preview
  formFields?: FormFieldSpec[];
  onRemoveFormField?: (id: string) => void;
  // Signature preview
  signaturePreview?: {
    url: string;
    page: number;
    xRatio: number;
    yRatio: number;
    widthRatio: number;
    heightRatio: number;
  } | null;
  // Click-to-place callback (normalized 0..1 coordinates)
  onCanvasClick?: (xRatio: number, yRatio: number) => void;
  clickHint?: string;
}

export const InteractivePdfCanvas: React.FC<InteractivePdfCanvasProps> = ({
  pdfBytes,
  pageCount,
  currentPage,
  onPageChange,
  cropMargins,
  splitGuide,
  overlays = [],
  onRemoveOverlay,
  formFields = [],
  onRemoveFormField,
  signaturePreview,
  onCanvasClick,
  clickHint,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [imgUrl, setImgUrl] = useState<string | null>(null);
  const [pageSizePt, setPageSizePt] = useState<{ w: number; h: number }>({ w: 595, h: 842 });
  const [rendering, setRendering] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!pdfBytes || pageCount <= 0) {
      setImgUrl(null);
      return;
    }
    setRendering(true);
    renderPdfPageToCanvas(pdfBytes, currentPage, 1.35)
      .then(({ canvas, width, height }) => {
        if (cancelled) return;
        setPageSizePt({ w: width / 1.35, h: height / 1.35 });
        setImgUrl(canvas.toDataURL('image/png'));
      })
      .catch(() => {
        if (!cancelled) setImgUrl(null);
      })
      .finally(() => {
        if (!cancelled) setRendering(false);
      });
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, currentPage, pageCount]);

  const handleStageClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onCanvasClick || !containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const xRatio = Math.max(0, Math.min(0.95, (e.clientX - rect.left) / rect.width));
    const yRatio = Math.max(0, Math.min(0.95, (e.clientY - rect.top) / rect.height));
    onCanvasClick(xRatio, yRatio);
  };

  if (!pdfBytes) return null;

  const pageOverlays = overlays.filter(o => o.page === currentPage);
  const pageForms = formFields.filter(f => f.page === currentPage);

  return (
    <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-hidden">
      <div className="px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-3 bg-slate-50 dark:bg-slate-950/40">
        <div className="text-xs font-medium text-slate-600 dark:text-slate-300 truncate">
          {clickHint || `Live Page Preview`}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={currentPage <= 1}
            onClick={() => onPageChange(Math.max(1, currentPage - 1))}
            aria-label="Previous page"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200 min-w-[68px] text-center">
            {currentPage} / {pageCount}
          </span>
          <button
            type="button"
            disabled={currentPage >= pageCount}
            onClick={() => onPageChange(Math.min(pageCount, currentPage + 1))}
            aria-label="Next page"
            className="p-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="p-4 bg-slate-100 dark:bg-slate-950 flex justify-center overflow-auto max-h-[540px]">
        <div
          ref={containerRef}
          onClick={handleStageClick}
          className={`relative inline-block shadow-md bg-white select-none ${
            onCanvasClick ? 'cursor-crosshair' : ''
          }`}
        >
          {imgUrl ? (
            <img
              src={imgUrl}
              alt={`PDF page ${currentPage} preview`}
              className="max-w-full max-h-[480px] w-auto h-auto block"
              draggable={false}
            />
          ) : (
            <div className="w-[340px] h-[460px] flex items-center justify-center text-xs text-slate-500">
              {rendering ? 'Rendering PDF page...' : 'Preview unavailable'}
            </div>
          )}

          {/* Crop Box Guide */}
          {cropMargins && imgUrl && (
            <>
              <div
                className="absolute inset-x-0 top-0 bg-slate-950/45 pointer-events-none"
                style={{ height: `${Math.min(45, (cropMargins.top / pageSizePt.h) * 100)}%` }}
              />
              <div
                className="absolute inset-x-0 bottom-0 bg-slate-950/45 pointer-events-none"
                style={{ height: `${Math.min(45, (cropMargins.bottom / pageSizePt.h) * 100)}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-slate-950/45 pointer-events-none"
                style={{ width: `${Math.min(45, (cropMargins.left / pageSizePt.w) * 100)}%` }}
              />
              <div
                className="absolute inset-y-0 right-0 bg-slate-950/45 pointer-events-none"
                style={{ width: `${Math.min(45, (cropMargins.right / pageSizePt.w) * 100)}%` }}
              />
              <div
                className="absolute border-2 border-dashed border-blue-500 pointer-events-none"
                style={{
                  top: `${Math.min(45, (cropMargins.top / pageSizePt.h) * 100)}%`,
                  bottom: `${Math.min(45, (cropMargins.bottom / pageSizePt.h) * 100)}%`,
                  left: `${Math.min(45, (cropMargins.left / pageSizePt.w) * 100)}%`,
                  right: `${Math.min(45, (cropMargins.right / pageSizePt.w) * 100)}%`,
                }}
              />
            </>
          )}

          {/* Split-in-Half Guide */}
          {splitGuide && imgUrl && (
            splitGuide.direction === 'vertical' ? (
              <div
                className="absolute inset-y-0 border-l-2 border-dashed border-orange-500 pointer-events-none"
                style={{ left: `${splitGuide.ratio * 100}%` }}
              />
            ) : (
              <div
                className="absolute inset-x-0 border-t-2 border-dashed border-orange-500 pointer-events-none"
                style={{ top: `${splitGuide.ratio * 100}%` }}
              />
            )
          )}

          {/* Visual Overlays (Edit / Annotate / Redact) */}
          {pageOverlays.map(ov => (
            <div
              key={ov.id}
              onClick={e => e.stopPropagation()}
              className="absolute group"
              style={{
                left: `${ov.xRatio * 100}%`,
                top: `${ov.yRatio * 100}%`,
                width: `${ov.widthRatio * 100}%`,
                height: `${ov.heightRatio * 100}%`,
                backgroundColor:
                  ov.type === 'whiteout'
                    ? '#ffffff'
                    : ov.type === 'redact'
                    ? '#000000'
                    : ov.type === 'highlight'
                    ? 'rgba(250, 204, 21, 0.42)'
                    : 'transparent',
                border:
                  ov.type === 'rect'
                    ? `2px solid ${ov.colorHex || '#2563eb'}`
                    : ov.type === 'whiteout'
                    ? '1px dashed #94a3b8'
                    : ov.type === 'text'
                    ? '1px dashed rgba(37,99,235,0.55)'
                    : 'none',
              }}
            >
              {ov.type === 'text' && (
                <span
                  className="text-xs font-medium leading-tight block px-0.5 truncate"
                  style={{ color: ov.colorHex || '#0f172a' }}
                >
                  {ov.text}
                </span>
              )}
              {onRemoveOverlay && (
                <button
                  type="button"
                  onClick={() => onRemoveOverlay(ov.id)}
                  aria-label="Remove overlay"
                  className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity shadow-xs"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}

          {/* Placed Form Fields Preview */}
          {pageForms.map(ff => (
            <div
              key={ff.id}
              onClick={e => e.stopPropagation()}
              className="absolute group bg-blue-500/15 border border-blue-600 rounded-xs flex items-center px-1 text-[10px] font-mono text-blue-900"
              style={{
                left: `${ff.xRatio * 100}%`,
                top: `${ff.yRatio * 100}%`,
                width: `${ff.widthRatio * 100}%`,
                height: `${ff.heightRatio * 100}%`,
              }}
            >
              <span className="truncate">{ff.type === 'checkbox' ? '[x]' : ff.name}</span>
              {onRemoveFormField && (
                <button
                  type="button"
                  onClick={() => onRemoveFormField(ff.id)}
                  aria-label={`Remove field ${ff.name}`}
                  className="absolute -top-2.5 -right-2.5 w-5 h-5 rounded-full bg-red-600 text-white flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}

          {/* Signature Placement Preview */}
          {signaturePreview && signaturePreview.page === currentPage && (
            <img
              src={signaturePreview.url}
              alt="Signature placement"
              className="absolute border border-dashed border-emerald-600 bg-emerald-50/20 object-contain pointer-events-none"
              style={{
                left: `${signaturePreview.xRatio * 100}%`,
                top: `${signaturePreview.yRatio * 100}%`,
                width: `${signaturePreview.widthRatio * 100}%`,
                height: `${signaturePreview.heightRatio * 100}%`,
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
