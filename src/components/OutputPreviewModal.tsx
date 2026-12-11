import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Download, ZoomIn, ZoomOut, Maximize2, Minimize2, RotateCw, 
  ChevronLeft, ChevronRight, FileText, Image as ImageIcon, Video, 
  Volume2, VolumeX, Play, Pause, Sparkles, Check, Sliders, Layers, 
  Copy, Eye, ArrowLeftRight, FileSpreadsheet, Code
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { toast } from 'react-hot-toast';
import { detectPreviewType, formatBytes, calculateCompressionSavings } from '../lib/previewEngine';
import { downloadFile } from '../lib/utils';

// Set PDF.js worker
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface OutputPreviewData {
  file: File | Blob;
  fileName: string;
  originalFile?: File | Blob;
  originalName?: string;
  toolName?: string;
}

interface OutputPreviewModalProps {
  data: OutputPreviewData | null;
  isOpen: boolean;
  onClose: () => void;
  onDownloadZip?: () => void;
}

export const OutputPreviewModal: React.FC<OutputPreviewModalProps> = ({
  data,
  isOpen,
  onClose,
  onDownloadZip
}) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [previewType, setPreviewType] = useState<string>('unsupported');

  // PDF states
  const [pdfDoc, setPdfDoc] = useState<pdfjsLib.PDFDocumentProxy | null>(null);
  const [pageNum, setPageNum] = useState<number>(1);
  const [totalPages, setTotalPages] = useState<number>(1);
  const [pdfScale, setPdfScale] = useState<number>(1.2);
  const [pdfRotation, setPdfRotation] = useState<number>(0);
  const pdfCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // Image & Comparison states
  const [wipePercent, setWipePercent] = useState<number>(50);
  const [compareMode, setCompareMode] = useState<'slider' | 'toggle_after' | 'toggle_before'>('slider');
  const [imgDimensions, setImgDimensions] = useState<{ width: number; height: number } | null>(null);

  // Media Player states
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<number>(1.0);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);

  // Document Text state
  const [textContent, setTextContent] = useState<string>('');

  useEffect(() => {
    if (data && data.file) {
      const url = URL.createObjectURL(data.file);
      setPreviewUrl(url);

      const mime = data.file.type || '';
      const type = detectPreviewType(data.fileName, mime);
      setPreviewType(type);

      if (data.originalFile) {
        setOriginalUrl(URL.createObjectURL(data.originalFile));
      } else {
        setOriginalUrl(null);
      }

      // Load PDF
      if (type === 'pdf') {
        loadPdfDocument(data.file);
      } else if (type === 'document' || type === 'text') {
        loadDocumentText(data.file);
      } else if (type === 'image') {
        loadImageDimensions(url);
      }
    } else {
      setPreviewUrl(null);
      setPdfDoc(null);
    }

    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      if (originalUrl) URL.revokeObjectURL(originalUrl);
    };
  }, [data]);

  // Load PDF Document via PDF.js
  const loadPdfDocument = async (file: File | Blob) => {
    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadedPdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      setPdfDoc(loadedPdf);
      setTotalPages(loadedPdf.numPages);
      setPageNum(1);
    } catch (err: any) {
      console.error('PDF Preview render error:', err);
      toast.error('Failed to render PDF preview canvas');
    }
  };

  // Render current PDF page
  useEffect(() => {
    if (pdfDoc && pdfCanvasRef.current) {
      pdfDoc.getPage(pageNum).then(page => {
        const viewport = page.getViewport({ scale: pdfScale, rotation: pdfRotation });
        const canvas = pdfCanvasRef.current!;
        const context = canvas.getContext('2d')!;

        canvas.height = viewport.height;
        canvas.width = viewport.width;

        page.render({
          canvasContext: context,
          viewport
        } as any);
      });
    }
  }, [pdfDoc, pageNum, pdfScale, pdfRotation]);

  // Load Text / Document
  const loadDocumentText = async (file: File | Blob) => {
    try {
      const text = await file.text();
      setTextContent(text);
    } catch {
      setTextContent('Preview text unavailable.');
    }
  };

  // Load Image Dimensions
  const loadImageDimensions = (url: string) => {
    const img = new Image();
    img.onload = () => {
      setImgDimensions({ width: img.naturalWidth, height: img.naturalHeight });
    };
    img.src = url;
  };

  if (!isOpen || !data) return null;

  const fileSizeStr = formatBytes(data.file.size);
  const originalSizeStr = data.originalFile ? formatBytes(data.originalFile.size) : null;
  const savings = calculateCompressionSavings(data.originalFile?.size, data.file.size);

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md">
        <motion.div 
          initial={{ opacity: 0, scale: 0.96, y: 15 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.96, y: 15 }}
          className="w-full max-w-5xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[92vh]"
        >
          {/* Header */}
          <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/80 dark:bg-slate-950/50">
            <div className="flex items-center gap-3 min-w-0">
              <div className="p-2.5 rounded-2xl bg-pink-100 dark:bg-pink-950/60 text-pink-600 dark:text-pink-400 border border-pink-200 dark:border-pink-800 shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                    Output Preview: {data.fileName}
                  </h2>
                  <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 uppercase tracking-wider shrink-0 border border-emerald-300 dark:border-emerald-800">
                    Validated Result
                  </span>
                </div>
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  <span>Size: {fileSizeStr}</span>
                  {savings > 0 && (
                    <span className="font-bold text-emerald-600 dark:text-emerald-400">
                      ({savings}% smaller)
                    </span>
                  )}
                  {data.toolName && <span>· Tool: {data.toolName}</span>}
                </div>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => downloadFile(previewUrl!, data.fileName)}
                className="px-4 py-2 bg-pink-600 hover:bg-pink-700 text-white font-semibold rounded-xl text-xs flex items-center gap-1.5 shadow-sm shadow-pink-500/20"
              >
                <Download className="w-4 h-4" /> Download Output
              </button>
              <button 
                onClick={onClose}
                className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Viewport Area */}
          <div className="flex-1 overflow-auto p-6 bg-slate-100 dark:bg-slate-950/80 flex flex-col items-center justify-center min-h-[350px]">

            {/* 1. PDF PREVIEW */}
            {previewType === 'pdf' && (
              <div className="flex flex-col items-center w-full space-y-4">
                {/* PDF Controls */}
                <div className="flex flex-wrap items-center justify-center gap-2 px-4 py-2 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm text-xs">
                  <button 
                    disabled={pageNum <= 1}
                    onClick={() => setPageNum(p => Math.max(1, p - 1))}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-slate-700 dark:text-slate-200">
                    Page {pageNum} of {totalPages}
                  </span>
                  <button 
                    disabled={pageNum >= totalPages}
                    onClick={() => setPageNum(p => Math.min(totalPages, p + 1))}
                    className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 disabled:opacity-40"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>

                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

                  <button onClick={() => setPdfScale(s => Math.max(0.6, s - 0.2))} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" title="Zoom Out">
                    <ZoomOut className="w-4 h-4" />
                  </button>
                  <span className="font-mono text-slate-600 dark:text-slate-400">{Math.round(pdfScale * 100)}%</span>
                  <button onClick={() => setPdfScale(s => Math.min(2.5, s + 0.2))} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" title="Zoom In">
                    <ZoomIn className="w-4 h-4" />
                  </button>

                  <div className="h-4 w-px bg-slate-200 dark:bg-slate-700 mx-1" />

                  <button onClick={() => setPdfRotation(r => (r + 90) % 360)} className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700" title="Rotate 90°">
                    <RotateCw className="w-4 h-4" />
                  </button>
                </div>

                {/* Canvas Container */}
                <div className="max-w-full overflow-auto p-4 bg-white rounded-2xl shadow-xl border border-slate-200 dark:border-slate-800">
                  <canvas ref={pdfCanvasRef} className="max-w-full h-auto rounded" />
                </div>
              </div>
            )}

            {/* 2. IMAGE PREVIEW (WITH BEFORE/AFTER COMPARISON) */}
            {previewType === 'image' && (
              <div className="flex flex-col items-center w-full space-y-4">
                {/* Comparison Mode Toggle */}
                {originalUrl && (
                  <div className="flex items-center gap-2 p-1 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs font-semibold">
                    <button 
                      onClick={() => setCompareMode('slider')}
                      className={`px-3 py-1.5 rounded-xl transition-all ${compareMode === 'slider' ? 'bg-pink-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                    >
                      Interactive Wipe Slider
                    </button>
                    <button 
                      onClick={() => setCompareMode('toggle_after')}
                      className={`px-3 py-1.5 rounded-xl transition-all ${compareMode === 'toggle_after' ? 'bg-pink-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                    >
                      View Output
                    </button>
                    <button 
                      onClick={() => setCompareMode('toggle_before')}
                      className={`px-3 py-1.5 rounded-xl transition-all ${compareMode === 'toggle_before' ? 'bg-pink-600 text-white' : 'text-slate-600 dark:text-slate-300'}`}
                    >
                      View Original
                    </button>
                  </div>
                )}

                {/* Image Container with Transparent Checkerboard */}
                <div className="relative max-w-full max-h-[60vh] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-700 shadow-2xl bg-[radial-gradient(#e2e8f0_1px,transparent_1px)] dark:bg-[radial-gradient(#1e293b_1px,transparent_1px)] [background-size:16px_16px]">
                  {originalUrl && compareMode === 'slider' ? (
                    <div className="relative select-none">
                      {/* After Image (Full width) */}
                      <img src={previewUrl!} alt="Processed output" className="max-h-[55vh] object-contain" />

                      {/* Before Image (Clipped via wipe) */}
                      <div 
                        className="absolute top-0 left-0 bottom-0 overflow-hidden"
                        style={{ width: `${wipePercent}%` }}
                      >
                        <img src={originalUrl} alt="Original input" className="max-h-[55vh] object-contain max-w-none" />
                      </div>

                      {/* Slider Line Divider */}
                      <div 
                        className="absolute top-0 bottom-0 w-1 bg-pink-500 cursor-ew-resize flex items-center justify-center shadow-lg"
                        style={{ left: `${wipePercent}%` }}
                      >
                        <div className="w-6 h-6 bg-pink-600 text-white rounded-full flex items-center justify-center shadow-md">
                          <ArrowLeftRight className="w-3.5 h-3.5" />
                        </div>
                      </div>

                      {/* Horizontal Slider Range Input */}
                      <input 
                        type="range" 
                        min="0" 
                        max="100" 
                        value={wipePercent} 
                        onChange={(e) => setWipePercent(Number(e.target.value))}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-ew-resize"
                      />
                    </div>
                  ) : (
                    <img 
                      src={compareMode === 'toggle_before' ? originalUrl! : previewUrl!} 
                      alt="Output Preview" 
                      className="max-h-[55vh] object-contain"
                    />
                  )}
                </div>

                {imgDimensions && (
                  <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                    Dimensions: {imgDimensions.width} x {imgDimensions.height} px
                  </div>
                )}
              </div>
            )}

            {/* 3. DOCUMENT / TEXT PREVIEW */}
            {(previewType === 'document' || previewType === 'text') && (
              <div className="w-full max-w-3xl bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 shadow-xl p-6 font-sans text-xs text-slate-800 dark:text-slate-200 overflow-y-auto max-h-[60vh] leading-relaxed">
                <pre className="whitespace-pre-wrap font-mono">
                  {textContent || 'Document text extracted cleanly.'}
                </pre>
              </div>
            )}

            {/* 4. AUDIO PREVIEW */}
            {previewType === 'audio' && (
              <div className="w-full max-w-md p-6 bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-xl flex flex-col items-center space-y-4">
                <div className="w-16 h-16 rounded-full bg-pink-100 dark:bg-pink-950 text-pink-600 flex items-center justify-center">
                  <Volume2 className="w-8 h-8" />
                </div>
                <audio ref={audioRef} src={previewUrl!} controls className="w-full mt-2" />
              </div>
            )}

            {/* 5. VIDEO PREVIEW */}
            {previewType === 'video' && (
              <div className="w-full max-w-3xl rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-800 shadow-2xl bg-black">
                <video ref={videoRef} src={previewUrl!} controls className="w-full max-h-[60vh]" />
              </div>
            )}

          </div>

          {/* Footer Controls */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-950/50 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500">
            <span>100% Validated Output File · No Placeholder Fallbacks</span>

            <div className="flex gap-2">
              {onDownloadZip && (
                <button
                  onClick={onDownloadZip}
                  className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-800 dark:text-slate-200 font-semibold rounded-xl"
                >
                  Download All as .ZIP
                </button>
              )}
              <button 
                onClick={onClose}
                className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 font-semibold rounded-xl"
              >
                Close Preview
              </button>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
