import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { PDFPreview } from '../components/PDFPreview';
import { PDFDocument } from 'pdf-lib';
import { Download, Loader2, Check, Share2 } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import JSZip from 'jszip';

export default function Chunk({ user }: { user: User | null }) {
  useEffect(() => {
    logToolAccess('chunk');
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [pagesPerChunk, setPagesPerChunk] = useState<number>(25);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [resultUrls, setResultUrls] = useState<{url: string, name: string}[]>([]);
  const [zipUrl, setZipUrl] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      resultUrls.forEach(result => URL.revokeObjectURL(result.url));
      if (zipUrl) URL.revokeObjectURL(zipUrl);
    };
  }, [resultUrls, zipUrl]);

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setResultUrls([]);
      setZipUrl(null);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (zipUrl && file) {
        const a = document.createElement('a');
        a.href = zipUrl;
        a.download = `chunked_${file.name}.zip`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success('Downloaded archive successfully!');
      } else if (file && !isProcessing && pagesPerChunk >= 1) {
        handleChunk();
      }
    }
  });

  const loadPdf = async (selectedFile: File) => {
    try {
      const pdfDoc = await PDFDocument.load(await selectedFile.arrayBuffer());
      const count = pdfDoc.getPageCount();
      if (count < 1) throw new Error('The PDF contains no pages.');
      setFile(selectedFile);
      setPageCount(count);
      setResultUrls([]);
      setZipUrl(null);
    } catch (error) {
      console.error(error);
      setFile(null);
      setPageCount(0);
      toast.error('Could not open this PDF. It may be encrypted, damaged, or unsupported.');
    }
  };

  const handleChunk = async () => {
    const chunkSize = Math.floor(Number(pagesPerChunk));
    if (!file || !Number.isFinite(chunkSize) || chunkSize < 1) {
      toast.error('Enter a valid number of pages per PDF block.');
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setProgressLabel('Loading PDF...');
    setResultUrls([]);
    setZipUrl(null);

    const createdUrls: string[] = [];
    try {
      const pdfDoc = await PDFDocument.load(await file.arrayBuffer());
      const totalPages = pdfDoc.getPageCount();
      if (totalPages < 1) throw new Error('The PDF contains no pages.');

      const safeChunkSize = Math.min(chunkSize, totalPages);
      const zip = new JSZip();
      const generatedBlobs: { name: string; blob: Blob }[] = [];
      const baseName = file.name.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_') || 'document';
      const totalChunks = Math.ceil(totalPages / safeChunkSize);

      for (let chunkIndex = 0; chunkIndex < totalChunks; chunkIndex++) {
        const startIndex = chunkIndex * safeChunkSize;
        const endIndex = Math.min(startIndex + safeChunkSize, totalPages);
        setProgress((startIndex / totalPages) * 85);
        setProgressLabel('Creating PDF block ' + (chunkIndex + 1) + ' of ' + totalChunks + '...');

        const outputPdf = await PDFDocument.create();
        const pageIndices = Array.from({ length: endIndex - startIndex }, (_, index) => startIndex + index);
        const copiedPages = await outputPdf.copyPages(pdfDoc, pageIndices);
        copiedPages.forEach(page => outputPdf.addPage(page));

        const bytes = await outputPdf.save({ useObjectStreams: true });
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const name = baseName + '_part' + (chunkIndex + 1) + '.pdf';
        generatedBlobs.push({ name, blob });
        zip.file(name, blob);
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      setProgress(90);
      setProgressLabel('Building download archive...');
      const zipBlob = await zip.generateAsync(
        { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
        metadata => {
          setProgress(90 + metadata.percent * 0.1);
        }
      );

      // Only publish the results after every PDF and the ZIP archive have been created.
      const nextResults = generatedBlobs.map(item => {
        const url = URL.createObjectURL(item.blob);
        createdUrls.push(url);
        return { url, name: item.name };
      });
      const nextZipUrl = URL.createObjectURL(zipBlob);
      setResultUrls(nextResults);
      setZipUrl(nextZipUrl);
      setProgress(100);

      try {
        await saveToHistory('chunked_' + file.name + '.zip', zipBlob, 'chunk');
      } catch (historyError) {
        console.warn('Chunked files created, but local history could not be updated.', historyError);
        toast('Files created; local history could not be saved.');
      }

      if (user) {
        logActivity(user.uid, 'chunk_pdf', { chunks: nextResults.length, pagesPerChunk: safeChunkSize, totalPages });
      }
      toast.success('Created ' + totalChunks + ' PDF blocks and a ZIP archive.');
    } catch (error) {
      createdUrls.forEach(url => URL.revokeObjectURL(url));
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to chunk PDF.');
    } finally {
      setIsProcessing(false);
      setProgressLabel('');
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 md:py-20">
      <SEO title="Chunk PDF" description="Split a large PDF into multiple smaller files of a specific number of pages each." />
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-200 mb-4">Chunk PDF</h1>
        <p className="text-slate-600 dark:text-slate-400">Automatically split a large PDF into multiple smaller files of a specific page length.</p>
      </div>

      {!file ? (
        <FileUploader onFileSelect={loadPdf} title="Select PDF file" />
      ) : resultUrls.length === 0 ? (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-md mx-auto">
          <div className="mb-6 w-full flex justify-center">
            <PDFPreview file={file} />
          </div>
          <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 mb-8">
            <span className="font-medium text-slate-700 dark:text-slate-300 truncate mr-4">{file.name}</span>
            <span className="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">{pageCount} pages</span>
          </div>

          <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">Pages per PDF block</label>
          <input 
            type="number" 
            value={pagesPerChunk} 
            onChange={(e) => setPagesPerChunk(Math.max(1, Math.min(pageCount || 1, Math.floor(Number(e.target.value) || 1))))}
            className="w-full px-4 py-3 bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/50 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none transition-all mb-4"
            min="1"
            max={pageCount}
          />
          <p className="text-sm text-slate-500 dark:text-slate-400 mb-8">This will create <strong>{Math.ceil(pageCount / Math.max(1, pagesPerChunk))}</strong> separate PDF files.</p>

          <div className="flex gap-4">
            <button onClick={() => setFile(null)} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
              Cancel
            </button>
            <button 
              onClick={handleChunk} 
              disabled={isProcessing || pagesPerChunk < 1}
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Start Chunking'}
            </button>
          {isProcessing && (
            <div className="mt-6">
              <ProgressBar progress={progress} label={progressLabel || 'Creating PDF blocks...'} />
            </div>
          )}
          </div>
        </motion.div>
      ) : (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <div className="w-16 h-16 bg-emerald-100 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
              <Check className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200 mb-2">Successfully Chunked!</h2>
            <p className="text-slate-500 dark:text-slate-400">Your PDF was split into {resultUrls.length} files.</p>
          </div>

          <div className="space-y-3 mb-8 max-h-[40vh] overflow-y-auto">
            {resultUrls.map((res, idx) => (
              <div key={idx} className="flex justify-between items-center p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-800">
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate mr-4">{res.name}</span>
                <div className="flex gap-2">
                  <button onClick={() => sharePdf(res.url, res.name)} className="flex items-center gap-2 text-purple-600 dark:text-purple-400 hover:text-purple-700 bg-purple-50 dark:bg-purple-500/10 hover:bg-purple-100 px-3 py-2 rounded-lg font-medium transition-colors">
                    <Share2 className="w-4 h-4" /> Share
                  </button>
                  <a href={res.url} onClick={() => toast.success('Download started successfully!')} download={res.name} className="flex items-center gap-2 text-blue-600 dark:text-blue-400 hover:text-blue-700 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 px-4 py-2 rounded-lg font-medium transition-colors">
                    <Download className="w-4 h-4" /> Save
                  </a>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-col sm:flex-row justify-center gap-4">
            {zipUrl && (
              <a href={zipUrl} onClick={() => toast.success('Downloaded archive successfully!')} download={`chunked_${file?.name.replace(/\.pdf$/i, '')}.zip`} className="flex-1 max-w-[250px] px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2">
                <Download className="w-5 h-5" /> Download All (.zip)
              </a>
            )}
            <button onClick={() => { setFile(null); setResultUrls([]); setZipUrl(null); }} className="flex-1 max-w-[250px] px-8 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
              Process Another File
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
