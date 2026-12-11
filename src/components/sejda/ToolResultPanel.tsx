import React from 'react';
import {
  CheckCircle2,
  Download,
  Copy,
  FileText,
  FolderArchive,
  RotateCcw,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { PdfComparisonResult } from '../../lib/sejdaBrowserEngines';

export interface ProcessedOutput {
  downloadUrl?: string;
  downloadName?: string;
  mime?: string;
  sizeBytes?: number;
  summary: string;
  details?: string[];
  extractedText?: string;
  galleryImages?: { name: string; dataUrl: string; width?: number; height?: number }[];
  comparison?: PdfComparisonResult;
  pageCountOut?: number;
}

interface ToolResultPanelProps {
  output: ProcessedOutput;
  originalSize?: number;
  onReset: () => void;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const ToolResultPanel: React.FC<ToolResultPanelProps> = ({
  output,
  originalSize,
  onReset,
}) => {
  const handleCopyText = () => {
    if (!output.extractedText) return;
    navigator.clipboard.writeText(output.extractedText);
    toast.success('Copied text to clipboard');
  };

  return (
    <div
      data-testid="sejda-tool-result"
      className="bg-white dark:bg-slate-900 border border-emerald-200 dark:border-emerald-800/70 rounded-xl p-6 space-y-5"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
              {output.summary}
            </h3>
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
              {output.downloadName && <span>{output.downloadName}</span>}
              {output.sizeBytes !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{formatBytes(output.sizeBytes)}</span>
                </>
              )}
              {originalSize && output.sizeBytes !== undefined && originalSize > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Original {formatBytes(originalSize)}</span>
                </>
              )}
              {output.pageCountOut !== undefined && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{output.pageCountOut} {output.pageCountOut === 1 ? 'page' : 'pages'}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {output.downloadUrl && output.downloadName && (
            <a
              href={output.downloadUrl}
              download={output.downloadName}
              className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-lg flex items-center gap-2 transition-colors whitespace-nowrap"
            >
              {output.downloadName.endsWith('.zip') ? (
                <FolderArchive className="w-4 h-4" />
              ) : (
                <Download className="w-4 h-4" />
              )}
              Download {output.downloadName.endsWith('.zip') ? 'ZIP' : 'File'}
            </a>
          )}
          <button
            type="button"
            onClick={onReset}
            className="px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium rounded-lg flex items-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-4 h-4" /> Process Another
          </button>
        </div>
      </div>

      {output.details && output.details.length > 0 && (
        <ul className="space-y-1 text-xs text-slate-600 dark:text-slate-300 font-mono">
          {output.details.map((d, i) => (
            <li key={i} className="flex items-center gap-2">
              <FileText className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span>{d}</span>
            </li>
          ))}
        </ul>
      )}

      {/* Extracted Text / OCR Output */}
      {output.extractedText !== undefined && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              Extracted Text ({output.extractedText.length.toLocaleString()} characters)
            </span>
            <button
              type="button"
              onClick={handleCopyText}
              className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copy Text
            </button>
          </div>
          <textarea
            readOnly
            rows={10}
            value={output.extractedText}
            className="w-full p-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
          />
        </div>
      )}

      {/* Image Gallery (PDF to JPG / Extract Images) */}
      {output.galleryImages && output.galleryImages.length > 0 && (
        <div className="space-y-3">
          <p className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Generated Images ({output.galleryImages.length})
          </p>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3 max-h-[420px] overflow-y-auto pr-1">
            {output.galleryImages.map((img, idx) => (
              <div
                key={idx}
                className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-slate-50 dark:bg-slate-950 flex flex-col"
              >
                <img
                  src={img.dataUrl}
                  alt={img.name}
                  className="w-full h-36 object-contain bg-white p-1"
                />
                <div className="px-2.5 py-2 flex items-center justify-between gap-2 border-t border-slate-200 dark:border-slate-800">
                  <span className="text-[11px] font-mono text-slate-600 dark:text-slate-300 truncate">
                    {img.name}
                  </span>
                  <a
                    href={img.dataUrl}
                    download={img.name}
                    aria-label={`Download ${img.name}`}
                    className="text-blue-600 dark:text-blue-400 hover:text-blue-700 shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* PDF Visual & Text Comparison Output */}
      {output.comparison && (
        <div className="space-y-5">
          <div className="text-xs text-slate-600 dark:text-slate-300 flex flex-wrap gap-4 font-mono tabular-nums">
            <span>Document A: {output.comparison.pageCountA} pages</span>
            <span>·</span>
            <span>Document B: {output.comparison.pageCountB} pages</span>
            <span>·</span>
            <span className="text-red-600 dark:text-red-400">Red = Removed (A only)</span>
            <span className="text-blue-600 dark:text-blue-400">Blue = Added (B only)</span>
          </div>

          <div className="space-y-4">
            {output.comparison.pageDiffs.map(pd => (
              <div
                key={pd.page}
                className="border border-slate-200 dark:border-slate-800 rounded-lg p-4 space-y-3"
              >
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-slate-900 dark:text-slate-100">Page {pd.page}</span>
                  <span className="font-mono tabular-nums text-slate-600 dark:text-slate-400">
                    Visual change: {pd.diffPercent}%
                  </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                  <div className="border border-slate-200 dark:border-slate-800 rounded-lg overflow-hidden bg-white">
                    <img
                      src={pd.diffDataUrl}
                      alt={`Page ${pd.page} visual diff`}
                      className="w-full max-h-[340px] object-contain"
                    />
                  </div>
                  <div className="space-y-2 text-xs font-mono max-h-[340px] overflow-y-auto">
                    {pd.removedLines.length === 0 && pd.addedLines.length === 0 ? (
                      <p className="text-emerald-600 dark:text-emerald-400">
                        No text line differences detected on this page.
                      </p>
                    ) : (
                      <>
                        {pd.removedLines.map((line, i) => (
                          <div
                            key={`r-${i}`}
                            className="px-2 py-1 rounded bg-red-50 dark:bg-red-950/50 text-red-700 dark:text-red-300"
                          >
                            - {line}
                          </div>
                        ))}
                        {pd.addedLines.map((line, i) => (
                          <div
                            key={`a-${i}`}
                            className="px-2 py-1 rounded bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-300"
                          >
                            + {line}
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
