import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { PDFPreview } from '../components/PDFPreview';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
// Setup PDF.js worker
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;
import { Download, Loader2, ArrowRight, Check, Share2 } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf, downloadFile } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import { useProcessing } from '../contexts/ProcessingContext';
import { OutputPreviewModal, OutputPreviewData } from '../components/OutputPreviewModal';
import { Eye } from 'lucide-react';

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
  const [activePreview, setActivePreview] = useState<OutputPreviewData | null>(null);

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setResult(null);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (result) {
        downloadFile(result.url, result.name);
      } else if (file && !isCompressing) {
        handleCompress();
      }
    }
  });

    const [progressLabel, setProgressLabel] = useState<string>('');
  const { startProcessing, updateProgress, finishProcessing, resetProcessing } = useProcessing();

  const handleCompress = async () => {
    if (!file) return;
    setIsCompressing(true);
    setProgress(0);
    setProgressLabel('Analyzing PDF structure...');
    startProcessing({
      tool: 'compress',
      title: 'Compressing PDF Document',
      fileName: file.name,
      status: 'Analyzing PDF structure and stream objects...',
      progress: 5,
    });
    
    try {
      const arrayBuffer = await file.arrayBuffer();
      const targetBytes = unit === 'MB' ? targetSize * 1024 * 1024 : targetSize * 1024;
      
      // ENGINE 1: Native Stream Object & Metadata Optimization
      setProgressLabel('Optimizing PDF stream objects and dictionary trees...');
      updateProgress(15, 'Optimizing PDF stream objects and dictionary trees...');
      const nativePdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      
      // Clean unnecessary metadata & optimize object streams
      nativePdfDoc.setTitle(nativePdfDoc.getTitle() || '');
      nativePdfDoc.setProducer('PDF AI Compression Engine');
      
      const streamOptimizedBytes = await nativePdfDoc.save({
        useObjectStreams: true,
        addDefaultPage: false,
      });
      const streamBlob = new Blob([streamOptimizedBytes], { type: 'application/pdf' });
      
      let bestBlob = streamBlob.size < file.size ? streamBlob : new Blob([arrayBuffer], { type: 'application/pdf' });

      // ENGINE 2: Adaptive Rasterization (Runs if target size is aggressive or stream savings < 20%)
      const needsDeeperCompression = targetBytes < file.size * 0.85 || streamBlob.size > targetBytes;
      
      if (needsDeeperCompression) {
        setProgressLabel('Starting visual stream downsampling...');
        updateProgress(30, 'Starting visual stream downsampling...');
        
        try {
          const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
          const numPages = pdf.numPages;
          
          // Determine scale and quality based on ratio
          const ratio = Math.max(0.05, Math.min(1.0, targetBytes / file.size));
          let scale = 1.0;
          let quality = 0.75;
          
          if (ratio < 0.2) {
            scale = 0.75;
            quality = 0.45;
          } else if (ratio < 0.5) {
            scale = 0.9;
            quality = 0.65;
          } else {
            scale = 1.1;
            quality = 0.75;
          }
          
          const rasterPdfDoc = await PDFDocument.create();
          let rasterSuccess = true;
          
          for (let i = 1; i <= numPages; i++) {
            const pagePct = Math.round(30 + (i / numPages) * 60);
            const statusText = `Downsampling page ${i} of ${numPages}...`;
            setProgress(pagePct);
            setProgressLabel(statusText);
            updateProgress(pagePct, statusText);
            
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale });
            
            const canvas = document.createElement('canvas');
            canvas.height = viewport.height;
            canvas.width = viewport.width;
            const context = canvas.getContext('2d');
            
            if (context) {
              context.fillStyle = '#FFFFFF';
              context.fillRect(0, 0, canvas.width, canvas.height);
              await page.render({ canvasContext: context, viewport } as any).promise;
              
              const imgBlob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', quality));
              if (imgBlob) {
                const imgBytes = await imgBlob.arrayBuffer();
                const jpgImage = await rasterPdfDoc.embedJpg(imgBytes);
                const pdfPage = rasterPdfDoc.addPage([jpgImage.width, jpgImage.height]);
                pdfPage.drawImage(jpgImage, {
                  x: 0,
                  y: 0,
                  width: jpgImage.width,
                  height: jpgImage.height,
                });
              }
            }
            
            await new Promise(r => setTimeout(r, 8)); // UI breather
          }
          
          if (rasterSuccess) {
            const rasterBytes = await rasterPdfDoc.save({ useObjectStreams: true });
            const rasterBlob = new Blob([rasterBytes], { type: 'application/pdf' });
            
            // GUARDRAIL: Only use rasterized result if it's strictly smaller than the best stream version!
            if (rasterBlob.size < bestBlob.size) {
              bestBlob = rasterBlob;
            }
          }
        } catch (rasterErr) {
          console.warn("Rasterization engine fallback to stream compression:", rasterErr);
        }
      }
      
      updateProgress(98, 'Finalizing package...');
      setProgress(100);
      
      const url = URL.createObjectURL(bestBlob);
      setResult({
        url,
        name: `compressed_${file.name}`,
        originalSize: file.size,
        newSize: bestBlob.size
      });
      
      await saveToHistory(`compressed_${file.name}`, bestBlob, 'compress');
      finishProcessing(`PDF compressed: ${(file.size / 1024 / 1024).toFixed(2)} MB -> ${(bestBlob.size / 1024 / 1024).toFixed(2)} MB`);

      if (user) {
        logActivity(user.uid, 'compress_pdf', { originalSize: file.size, finalSize: bestBlob.size });
      }
    } catch (error) {
      console.error("Compression failed", error);
      toast.error("Failed to compress PDF. Please ensure file is a readable PDF.");
      resetProcessing();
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
        <p className="text-slate-600 dark:text-slate-400">Reduce your PDF file size while maintaining maximum quality.</p>
      </div>

      {!file ? (
        <FileUploader onFileSelect={setFile} title="Select PDF file" />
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
              <p className="text-xs text-center text-slate-400 mt-6">Note: To achieve significant file size reduction, the PDF pages are rasterized into optimized images. This removes text selectability but drastically reduces size.</p>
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
                    Note: The file size didn't reduce much. This usually means your PDF contains mostly flattened images (like scans) which cannot be further compressed inside a web browser without heavy server-side processing.
                  </p>
                </div>
              )}
              
              <div className="mb-8" />

              <div className="flex flex-col sm:flex-row gap-3">
                <button 
                  onClick={async () => {
                    if (result && file) {
                      const res = await fetch(result.url);
                      const blob = await res.blob();
                      setActivePreview({
                        file: blob,
                        fileName: result.name,
                        originalFile: file,
                        originalName: file.name,
                        toolName: 'Compress PDF Engine'
                      });
                    }
                  }} 
                  className="flex-1 px-5 py-3 bg-pink-600 hover:bg-pink-700 text-white rounded-xl font-semibold transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-sm shadow-pink-500/20"
                >
                  <Eye className="w-5 h-5" /> Output Preview
                </button>
                <button onClick={() => sharePdf(result.url, result.name)} className="flex-1 px-5 py-3 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-700 dark:text-blue-400 rounded-xl font-medium transition-colors flex justify-center items-center gap-2">
                  <Share2 className="w-5 h-5" /> Share
                </button>
                <button 
                  onClick={() => downloadFile(result.url, result.name)}
                  className="flex-1 px-5 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Download className="w-5 h-5" /> Download
                </button>
              </div>
            </div>
          )}
        </motion.div>
      )}

      {/* Universal Output Preview Modal */}
      <OutputPreviewModal
        data={activePreview}
        isOpen={!!activePreview}
        onClose={() => setActivePreview(null)}
      />
    </div>
  );
}
