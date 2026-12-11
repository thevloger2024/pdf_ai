import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { PDFPreview } from '../components/PDFPreview';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
// Setup PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = `//cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;
import { Download, Loader2, ArrowRight, Check, Share2 } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';

export default function Compress({ user }: { user: User | null }) {
  useEffect(() => {
    logToolAccess('compress');
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [targetSize, setTargetSize] = useState<number>(1);
  const [unit, setUnit] = useState<'MB' | 'KB'>('MB');
  const [isCompressing, setIsCompressing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string, name: string, originalSize: number, newSize: number } | null>(null);

  useEffect(() => {
    return () => {
      if (result?.url) URL.revokeObjectURL(result.url);
    };
  }, [result?.url]);

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setResult(null);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (result) {
        const a = document.createElement('a');
        a.href = result.url;
        a.download = result.name;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success('Download started successfully!');
      } else if (file && !isCompressing) {
        handleCompress();
      }
    }
  });

    const [progressLabel, setProgressLabel] = useState<string>('');

  const handleCompress = async () => {
    if (!file) return;
    if (!Number.isFinite(targetSize) || targetSize <= 0) {
      toast.error('Enter a valid target size greater than zero.');
      return;
    }

    setIsCompressing(true);
    setProgress(0);
    setProgressLabel('Initializing...');
    setResult(null);

    try {
      const arrayBuffer = await file.arrayBuffer();
      const targetBytes = unit === 'MB' ? targetSize * 1024 * 1024 : targetSize * 1024;
      if (!Number.isFinite(targetBytes) || targetBytes <= 0) {
        throw new Error('The target file size is invalid.');
      }

      setProgressLabel('Reading PDF structure...');
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      const numPages = pdf.numPages;
      if (!numPages) throw new Error('This PDF does not contain any pages.');

      // The requested size is a goal, not a guarantee: rasterization is inherently lossy.
      const ratio = targetBytes / Math.max(1, file.size);
      let requestedScale = 1.5;
      let quality = 0.82;
      if (ratio < 0.1) {
        requestedScale = 0.8;
        quality = 0.42;
      } else if (ratio < 0.3) {
        requestedScale = 1.0;
        quality = 0.58;
      } else if (ratio < 0.6) {
        requestedScale = 1.2;
        quality = 0.7;
      }

      const newPdfDoc = await PDFDocument.create();
      const maxCanvasDimension = 4096;
      const maxCanvasPixels = 12_000_000;

      for (let i = 1; i <= numPages; i++) {
        setProgress((i / numPages) * 90);
        setProgressLabel('Compressing page ' + i + ' of ' + numPages + '...');

        const page = await pdf.getPage(i);
        const originalViewport = page.getViewport({ scale: 1 });
        const maxSafeScale = Math.min(
          maxCanvasDimension / Math.max(1, originalViewport.width),
          maxCanvasDimension / Math.max(1, originalViewport.height),
          Math.sqrt(maxCanvasPixels / Math.max(1, originalViewport.width * originalViewport.height))
        );
        if (!Number.isFinite(maxSafeScale) || maxSafeScale < 0.1) {
          throw new Error('Page ' + i + ' is too large to process safely in this browser.');
        }

        const scale = Math.min(requestedScale, maxSafeScale);
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d', { alpha: false });
        if (!context) throw new Error('Your browser could not allocate a canvas for page ' + i + '.');

        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        context.fillStyle = '#FFFFFF';
        context.fillRect(0, 0, canvas.width, canvas.height);

        try {
          await page.render({ canvasContext: context, viewport } as any).promise;
          const imageBlob = await new Promise<Blob | null>(resolve =>
            canvas.toBlob(resolve, 'image/jpeg', quality)
          );
          if (!imageBlob || imageBlob.size === 0) {
            throw new Error('The browser could not encode page ' + i + ' as a JPEG image.');
          }

          const imageBytes = await imageBlob.arrayBuffer();
          const jpgImage = await newPdfDoc.embedJpg(imageBytes);

          // Keep each PDF page's original point dimensions; only the embedded image is downsampled.
          const outputPage = newPdfDoc.addPage([originalViewport.width, originalViewport.height]);
          outputPage.drawImage(jpgImage, {
            x: 0,
            y: 0,
            width: originalViewport.width,
            height: originalViewport.height,
          });
        } finally {
          // Release large canvas backing stores between pages to reduce peak memory usage.
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
        }

        await new Promise(resolve => setTimeout(resolve, 0));
      }

      setProgressLabel('Finalizing compressed PDF...');
      const pdfBytes = await newPdfDoc.save({ useObjectStreams: true });
      const compressedBlob = new Blob([pdfBytes], { type: 'application/pdf' });
      const resultUrl = URL.createObjectURL(compressedBlob);
      const resultName = 'compressed_' + file.name.replace(/\.pdf$/i, '') + '.pdf';

      setResult({
        url: resultUrl,
        name: resultName,
        originalSize: file.size,
        newSize: compressedBlob.size
      });
      setProgress(100);

      try {
        await saveToHistory(resultName, compressedBlob, 'compress');
      } catch (historyError) {
        console.warn('Compressed PDF created, but local history could not be updated.', historyError);
        toast('Compressed file is ready; local history could not be saved.');
      }

      if (user) {
        logActivity(user.uid, 'compress_pdf', {
          originalSize: file.size,
          outputSize: compressedBlob.size,
          target: targetSize + unit,
          pageCount: numPages
        });
      }

      if (compressedBlob.size >= file.size) {
        toast('The generated PDF is not smaller than the original. Keep the original if file size is your priority.');
      } else {
        toast.success('PDF compression complete.');
      }
    } catch (error) {
      console.error('Compression failed', error);
      toast.error(error instanceof Error ? error.message : 'Failed to compress PDF. Please try again.');
    } finally {
      setIsCompressing(false);
      setProgressLabel('');
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(2) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 md:py-20">
      <SEO title="Compress PDF" description="Reduce PDF file size while optimizing for maximal quality." />
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-200 mb-4">Compress PDF</h1>
        <p className="text-slate-600 dark:text-slate-400">Reduce PDF file size in your browser. This mode rebuilds pages as images, so the output is lossy.</p>
      </div>

      {!file ? (
        <FileUploader onFileSelect={(selectedFile) => { setFile(selectedFile); setResult(null); }} title="Select PDF file" />
      ) : (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm">
          {!result ? (
            <div className="max-w-md mx-auto">
              <div className="mb-6 w-full flex justify-center">
                <PDFPreview file={file} />
              </div>
              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 mb-8">
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate mr-4">{file.name}</span>
                <span className="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{formatSize(file.size)}</span>
              </div>

              <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Target Size</label>
              <div className="flex gap-4 mb-8">
                <input 
                  type="number" 
                  value={targetSize} 
                  onChange={(e) => setTargetSize(Number(e.target.value))}
                  className="flex-1 px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/50 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                  min="0.1"
                  step="0.1"
                />
                <select 
                  value={unit} 
                  onChange={(e) => setUnit(e.target.value as 'MB' | 'KB')}
                  className="w-24 px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/50 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all"
                >
                  <option value="MB">MB</option>
                  <option value="KB">KB</option>
                </select>
              </div>

              <div className="flex gap-4">
                <button onClick={() => setFile(null)} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                  Cancel
                </button>
                <button 
                  onClick={handleCompress} 
                  disabled={isCompressing}
                  className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isCompressing ? <><Loader2 className="w-5 h-5 animate-spin" /> {progressLabel || 'Compressing...'}</> : 'Compress PDF'}
                </button>
              </div>
              {isCompressing && (
                <div className="mt-6">
                  <ProgressBar progress={progress} label={progressLabel || 'Compressing PDF...'} />
                </div>
              )}
              <p className="text-xs text-center text-slate-400 mt-6">Important: This is lossy, image-based compression. It may remove selectable/searchable text, links, forms and vector content. The target size is an estimate, not a guarantee. Keep your original PDF.</p>
            </div>
          ) : (
            <div className="text-center max-w-md mx-auto">
              <div className="mb-6 w-full flex justify-center">
              <PDFPreview file={result.url} />
            </div>
            <div className="w-20 h-20 bg-emerald-100 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6">
                <Check className="w-10 h-10" />
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200 mb-2">Compression Complete!</h2>
              <div className="flex items-center justify-center gap-4 text-sm font-medium mb-4">
                <span className="text-slate-500 dark:text-slate-400 line-through">{formatSize(result.originalSize)}</span>
                <ArrowRight className="w-4 h-4 text-slate-400" />
                <span className="text-emerald-600 dark:text-emerald-400">{formatSize(result.newSize)}</span>
              </div>
              
              {result.newSize > result.originalSize * 0.9 && (
                <div className="mb-8 p-4 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
                  <p className="text-sm text-amber-800 dark:text-amber-300 font-medium text-left">
                    The output did not become smaller. Do not replace your original with this file when reducing file size is your priority. Try a different target size or keep the original.
                  </p>
                </div>
              )}
              
              <div className="mb-8" />

              <div className="flex flex-col sm:flex-row gap-4">
                <button onClick={() => { setFile(null); setResult(null); }} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                  Compress Another File
                </button>
                <button onClick={() => sharePdf(result.url, result.name)} className="flex-1 px-6 py-3 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-700 dark:text-blue-400 rounded-xl font-medium transition-colors flex justify-center items-center gap-2">
                  <Share2 className="w-5 h-5" /> Share
                </button>
                <a 
                  href={result.url} 
                  onClick={() => toast.success('Download started successfully!')} download={result.name}
                  className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2"
                >
                  <Download className="w-5 h-5" /> Download
                </a>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
