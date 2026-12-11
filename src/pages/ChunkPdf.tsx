import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { PDFPreview } from '../components/PDFPreview';
import { PdfThumbnail } from '../components/PdfThumbnail';
import { PDFDocument } from 'pdf-lib';
import { Download, Loader2, Check, Share2, RefreshCw } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf, downloadFile } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import JSZip from 'jszip';

export default function ChunkPdf({ user }: { user: User | null }) {
  useEffect(() => {
    logToolAccess('chunk');
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [pagesPerChunk, setPagesPerChunk] = useState<number>(25);
  const [chunkMode, setChunkMode] = useState<'fixed' | 'custom'>('fixed');
  const [customBoundaries, setCustomBoundaries] = useState<number[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [resultUrls, setResultUrls] = useState<{url: string, name: string}[]>([]);
  
  type ChunkStatus = {
    id: number;
    name: string;
    bounds: { start: number, end: number };
    status: 'pending' | 'processing' | 'success' | 'error';
    url?: string;
    blob?: Blob;
    errorMessage?: string;
  };
  const [chunksState, setChunksState] = useState<ChunkStatus[]>([]);
  const [hasErrors, setHasErrors] = useState(false);
  const [zipUrl, setZipUrl] = useState<string | null>(null);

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
    setFile(selectedFile);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      setPageCount(pdfDoc.getPageCount());
    } catch (e) {
      console.error(e);
      toast.error("Invalid or password-protected PDF file");
      setFile(null);
    }
  };

  
  
  const processChunks = async (chunksToProcess: ChunkStatus[]) => {
    if (!file) return;
    setIsProcessing(true);
    setHasErrors(false);
    
    let currentChunks = [...chunksState];
    if (currentChunks.length === 0) {
      currentChunks = chunksToProcess;
    }
    
    let anyError = false;
    let arrayBuffer: ArrayBuffer | null = null;
    let pdfDoc: any = null;

    try {
      arrayBuffer = await file.arrayBuffer();
      pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
    } catch (e) {
      toast.error('Failed to load PDF file into memory. It might be password-protected.');
      setIsProcessing(false);
      return;
    }

    for (let i = 0; i < currentChunks.length; i++) {
      const chunk = currentChunks[i];
      if (chunk.status === 'success') continue; // Skip already successful

      currentChunks[i].status = 'processing';
      setChunksState([...currentChunks]);
      setProgress(((i + 1) / currentChunks.length) * 100);
      setProgressLabel(`Processing chunk ${chunk.id}...`);
      
      // Memory yield
      await new Promise(r => setTimeout(r, 100));

      try {
        const newPdf = await PDFDocument.create();
        const indices = Array.from(
          {length: chunk.bounds.end - chunk.bounds.start}, 
          (_, j) => chunk.bounds.start + j
        );
        
        const copiedPages = await newPdf.copyPages(pdfDoc, indices);
        copiedPages.forEach(page => newPdf.addPage(page));
        
        const pdfBytes = await newPdf.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        
        currentChunks[i].status = 'success';
        currentChunks[i].blob = blob;
        currentChunks[i].url = URL.createObjectURL(blob);
      } catch (err: any) {
        console.error('Chunk processing error:', err);
        currentChunks[i].status = 'error';
        currentChunks[i].errorMessage = err.message || 'Memory limit exceeded or processing error';
        anyError = true;
        toast.error(`Failed to process ${chunk.name}`);
      }
      setChunksState([...currentChunks]);
    }

    // After all processing
    setHasErrors(anyError);
    
    // Generate ZIP of successful chunks
    const successfulChunks = currentChunks.filter(c => c.status === 'success' && c.blob);
    if (successfulChunks.length > 0) {
      try {
        setProgressLabel('Generating ZIP archive...');
        const zip = new JSZip();
        const urls: {url: string, name: string}[] = [];
        for (const c of successfulChunks) {
          zip.file(c.name, c.blob!);
          urls.push({ url: c.url!, name: c.name });
        }
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        setZipUrl(URL.createObjectURL(zipBlob));
        setResultUrls(urls);
      } catch (e) {
        console.error('Zip generation failed', e);
        toast.error('Failed to generate ZIP (file might be too large)');
      }
    }

    setIsProcessing(false);
    setProgressLabel('');
    if (!anyError) {
      toast.success('All chunks processed successfully!');
      if (user) {
        logActivity(user.uid, 'chunk_pdf', { chunksGenerated: successfulChunks.length });
      }
    } else {
      toast.error('Some chunks failed. You can retry them.');
    }
  };

  const handleChunk = async () => {
    setChunksState([]);
    let chunkBounds = [];
    if (chunkMode === 'fixed') {
      for (let i = 0; i < pageCount; i += pagesPerChunk) {
        chunkBounds.push({ start: i, end: Math.min(i + pagesPerChunk, pageCount) });
      }
    } else {
      let lastSplit = 0;
      for (const splitPoint of customBoundaries) {
        chunkBounds.push({ start: lastSplit, end: splitPoint });
        lastSplit = splitPoint;
      }
      chunkBounds.push({ start: lastSplit, end: pageCount });
    }

    const initialChunks: ChunkStatus[] = chunkBounds.map((bounds, idx) => ({
      id: idx + 1,
      name: `${file?.name.replace('.pdf', '')}_part${idx + 1}.pdf`,
      bounds,
      status: 'pending'
    }));

    setChunksState(initialChunks);
    await processChunks(initialChunks);
  };

  const handleRetryFailed = async () => {
    await processChunks(chunksState);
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
            onChange={(e) => setPagesPerChunk(parseInt(e.target.value) || 1)}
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
          </div>
        </motion.div>
      
      ) : (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${hasErrors ? 'bg-amber-100 text-amber-600 dark:text-amber-400' : 'bg-emerald-100 text-emerald-600 dark:text-emerald-400'}`}>
              {hasErrors ? <Loader2 className="w-8 h-8" /> : <Check className="w-8 h-8" />}
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200 mb-2">
              {hasErrors ? 'Processing Completed with Errors' : 'Successfully Chunked!'}
            </h2>
            <p className="text-slate-500 dark:text-slate-400">
              {resultUrls.length} chunks succeeded out of {chunksState.length} total.
            </p>
            {hasErrors && (
              <button
                onClick={handleRetryFailed}
                disabled={isProcessing}
                className="mt-4 px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors flex items-center gap-2 mx-auto"
              >
                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Retry Failed Chunks
              </button>
            )}
          </div>

          <div className="space-y-3 mb-8 max-h-[40vh] overflow-y-auto">
            {chunksState.map((chunk, idx) => (
              <div key={idx} className={`flex justify-between items-center p-4 rounded-xl border ${chunk.status === 'error' ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-100 dark:border-slate-800'}`}>
                <div className="flex items-center gap-4 flex-1 min-w-0 pr-4">
                  {chunk.blob && chunk.status === 'success' && (
                    <div className="shrink-0 rounded border border-slate-200 dark:border-slate-700 overflow-hidden shadow-sm hidden sm:block">
                      <PdfThumbnail file={chunk.blob} width={40} />
                    </div>
                  )}
                  <div className="flex-1 min-w-0">
                    <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{chunk.name}</h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      Pages: {chunk.bounds.start + 1} to {chunk.bounds.end}
                    </p>
                    {chunk.errorMessage && (
                      <p className="text-xs text-red-600 dark:text-red-400 mt-1 truncate">{chunk.errorMessage}</p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {chunk.status === 'success' && chunk.url && (
                    <button 
                      onClick={() => downloadFile(chunk.url, chunk.name)} 
                      className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-200 dark:hover:bg-blue-900/50 rounded-lg transition-colors cursor-pointer"
                      title="Download chunk"
                    >
                      <Download className="w-4 h-4" />
                    </button>
                  )}
                  {chunk.status === 'error' && (
                    <span className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 px-2 py-1 rounded">Failed</span>
                  )}
                  {chunk.status === 'processing' && (
                    <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-4">
            <button onClick={() => { setFile(null); setChunksState([]); setHasErrors(false); }} className="flex-1 py-3 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors">
              Process Another
            </button>
            {zipUrl && (
              <button 
                onClick={() => downloadFile(zipUrl, `chunked_${file.name}.zip`)} 
                className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-sm"
              >
                <Download className="w-5 h-5" /> Download ZIP
              </button>
            )}
          </div>
        </motion.div>

      )}
    </div>
  );
}
