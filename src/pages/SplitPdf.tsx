import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripHorizontal } from 'lucide-react';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { PDFPreview } from '../components/PDFPreview';
import { PDFDocument } from 'pdf-lib';
import { Download, Loader2, Check, Share2 } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf, downloadFile } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import { useProcessing } from '../contexts/ProcessingContext';
import JSZip from 'jszip';
import { Archive, SplitSquareHorizontal } from 'lucide-react';


function SortableGridItem({ id, page, isSelected, onClick, onMouseEnter }: { id: string, page: number, isSelected: boolean, onClick: () => void, onMouseEnter: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="relative group touch-none">
      <button
        onClick={onClick}
        onMouseEnter={onMouseEnter}
        className={`w-full relative aspect-[1/1.4] rounded-lg border-2 flex items-center justify-center transition-all overflow-hidden ${
          isSelected ? 'border-blue-600 bg-blue-50' : 'border-slate-200 hover:border-slate-300'
        } ${isDragging ? 'shadow-xl scale-105 border-blue-400' : ''}`}
      >
        <span className={`font-bold ${isSelected ? 'text-blue-600' : 'text-slate-400'}`}>{page}</span>
        {isSelected && (
          <div className="absolute -top-2 -right-2 w-6 h-6 bg-blue-600 text-white rounded-full flex items-center justify-center border-2 border-white z-10">
            <Check className="w-3 h-3" />
          </div>
        )}
      </button>
      <div 
        {...attributes} 
        {...listeners} 
        className="absolute bottom-2 left-1/2 -translate-x-1/2 p-1.5 bg-white/80 dark:bg-slate-800/80 backdrop-blur text-slate-400 hover:text-slate-700 dark:hover:text-slate-300 rounded-md opacity-0 group-hover:opacity-100 transition-opacity cursor-grab active:cursor-grabbing shadow-sm border border-slate-200 dark:border-slate-700"
      >
        <GripHorizontal className="w-4 h-4" />
      </div>
    </div>
  );
}

export default function SplitPdf({ user }: { user: User | null }) {
  useEffect(() => {
    logToolAccess('split');
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [pagesOrder, setPagesOrder] = useState<string[]>([]);
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [previewPage, setPreviewPage] = useState<number>(1);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const { startProcessing, updateProgress, finishProcessing, resetProcessing } = useProcessing();

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setResultUrl(null);
      setSelectedPages([]);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (resultUrl && file) {
        downloadFile(resultUrl, `split_${file.name}`);
      } else if (file && !isProcessing && selectedPages.length > 0) {
        handleExtract();
      }
    }
  });

  const loadPdf = async (selectedFile: File) => {
    setFile(selectedFile);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      const count = pdfDoc.getPageCount();
      setPageCount(count);
      setPagesOrder(Array.from({length: count}, (_, i) => String(i + 1)));
    } catch (e) {
      console.error(e);
      toast.error("Invalid or password-protected PDF file");
      setFile(null);
    }
  };

  const togglePage = (page: number) => {
    setSelectedPages(prev => 
      prev.includes(page) ? prev.filter(p => p !== page) : [...prev, page]
    );
  };

  
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (over && active.id !== over.id) {
      setPagesOrder((items) => {
        const oldIndex = items.indexOf(String(active.id));
        const newIndex = items.indexOf(String(over.id));
        return arrayMove(items, oldIndex, newIndex);
      });
    }
  };

  const handleExtract = async () => {
    if (!file || selectedPages.length === 0) return;
    setIsProcessing(true);
    setProgress(0);
    setProgressLabel('Extracting pages...');
    startProcessing({
      tool: 'split',
      title: `Extracting ${selectedPages.length} Page(s)`,
      fileName: file.name,
      status: 'Extracting pages...',
      progress: 10,
    });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer);
      setProgress(30);
      updateProgress(30, 'Reading PDF structure...');
      const newPdf = await PDFDocument.create();
      
      const orderedSelectedPages = pagesOrder.map(Number).filter(p => selectedPages.includes(p));
      setProgress(60);
      updateProgress(60, `Extracting ${orderedSelectedPages.length} selected pages...`);
      const copiedPages = await newPdf.copyPages(pdfDoc, orderedSelectedPages.map(p => p - 1));
      copiedPages.forEach(page => newPdf.addPage(page));
      
      setProgress(90);
      setProgressLabel('Saving PDF...');
      updateProgress(90, 'Writing output PDF document...');
      const pdfBytes = await newPdf.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      setResultUrl(URL.createObjectURL(blob));
      
      await saveToHistory(`split_${file.name}`, blob, 'split');
      finishProcessing('Pages extracted successfully!');

      if (user) {
        logActivity(user.uid, 'split_pdf', { pages: selectedPages.length });
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to split PDF");
      resetProcessing();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSplitAll = async () => {
    if (!file || pageCount === 0) return;
    setIsProcessing(true);
    setProgress(0);
    startProcessing({
      tool: 'split',
      title: `Splitting all ${pageCount} pages into ZIP`,
      fileName: file.name,
      status: 'Extracting individual pages...',
      progress: 5,
    });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      const zip = new JSZip();
      const baseName = file.name.replace(/\.pdf$/i, '');

      for (let i = 0; i < pageCount; i++) {
        const pct = Math.round(((i + 1) / pageCount) * 85);
        updateProgress(pct, `Splitting page ${i + 1} of ${pageCount}...`);

        const singleDoc = await PDFDocument.create();
        const [copiedPage] = await singleDoc.copyPages(pdfDoc, [i]);
        singleDoc.addPage(copiedPage);

        const pageBytes = await singleDoc.save();
        zip.file(`${baseName}_page_${i + 1}.pdf`, pageBytes);
        await new Promise(r => setTimeout(r, 6)); // UI tick
      }

      updateProgress(92, 'Generating ZIP archive...');
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      const url = URL.createObjectURL(zipBlob);
      setResultUrl(url);

      await saveToHistory(`${baseName}_all_pages.zip`, zipBlob, 'split');
      finishProcessing('All pages successfully split and zipped!');

      if (user) {
        logActivity(user.uid, 'split_all_pages', { pages: pageCount });
      }
      toast.success('All pages extracted into ZIP successfully!');
    } catch (err) {
      console.error(err);
      toast.error('Failed to split all pages. Ensure PDF is not password-protected.');
      resetProcessing();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 md:py-20">
      <SEO title="Split PDF" description="Extract pages from your PDF or save each page as a separate PDF document." />
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-200 mb-4">Split PDF</h1>
        <p className="text-slate-600 dark:text-slate-400">Select specific pages to extract, or split all pages into individual PDFs.</p>
      </div>

      {!file ? (
        <FileUploader onFileSelect={loadPdf} title="Select PDF file" />
      ) : !resultUrl ? (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm">
          <div className="mb-8 w-full max-w-sm mx-auto flex justify-center">
            <PDFPreview file={file} pageNumber={previewPage} />
          </div>
          <div className="flex flex-col md:flex-row justify-between items-center mb-8 gap-4">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-200">{file.name}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{pageCount} pages total</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => setSelectedPages(pagesOrder.map(Number))} className="px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 rounded-lg transition-colors cursor-pointer">Select All</button>
              <button onClick={() => setSelectedPages([])} className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer">Clear</button>
            </div>
          </div>

          <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
            <SortableContext items={pagesOrder} strategy={rectSortingStrategy}>
              <div className="grid grid-cols-4 sm:grid-cols-6 md:grid-cols-8 gap-4 mb-8 max-h-[50vh] overflow-y-auto p-2">
                {pagesOrder.map(id => {
                  const page = Number(id);
                  const isSelected = selectedPages.includes(page);
                  return (
                    <SortableGridItem 
                      key={id} 
                      id={id} 
                      page={page} 
                      isSelected={isSelected} 
                      onClick={() => togglePage(page)} 
                      onMouseEnter={() => setPreviewPage(page)} 
                    />
                  );
                })}
              </div>
            </SortableContext>
          </DndContext>
          <div className="flex flex-col sm:flex-row justify-between items-center pt-6 border-t border-slate-100 dark:border-slate-800 gap-4">
            <button onClick={() => setFile(null)} className="px-6 py-3 text-slate-600 dark:text-slate-400 hover:bg-slate-50 rounded-xl font-medium transition-colors cursor-pointer w-full sm:w-auto">
              Cancel
            </button>
            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto">
              <button
                onClick={handleSplitAll}
                disabled={isProcessing}
                className="px-6 py-3 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 bg-blue-50/50 dark:bg-blue-950/30 hover:bg-blue-100 rounded-xl font-medium transition-colors flex items-center justify-center gap-2 cursor-pointer shadow-xs"
              >
                <Archive className="w-4 h-4" />
                Split All to ZIP
              </button>
              <button 
                onClick={handleExtract}
                disabled={selectedPages.length === 0 || isProcessing}
                className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex items-center justify-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer shadow-sm"
              >
                {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : `Extract ${selectedPages.length > 0 ? `(${selectedPages.length})` : ''} Pages`}
              </button>
            </div>
          </div>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm text-center max-w-md mx-auto">
          <div className="mb-6 w-full max-w-sm mx-auto flex justify-center">
            <PDFPreview file={resultUrl} />
          </div>
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200 mb-2">Extraction Complete!</h2>
          <p className="text-slate-500 dark:text-slate-400 mb-8">Created a new PDF with {selectedPages.length} pages.</p>

          <div className="flex flex-col sm:flex-row gap-4">
            <button onClick={() => { setFile(null); setResultUrl(null); setSelectedPages([]); }} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
              Split Another
            </button>
            <button onClick={() => sharePdf(resultUrl, `split_${file.name}`)} className="flex-1 px-6 py-3 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-700 dark:text-blue-400 rounded-xl font-medium transition-colors flex justify-center items-center gap-2">
              <Share2 className="w-5 h-5" /> Share
            </button>
            <button 
              onClick={() => downloadFile(resultUrl, `split_${file.name}`)}
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-sm"
            >
              <Download className="w-5 h-5" /> Download
            </button>
          </div>
        </motion.div>
      )}
    </div>
  );
}
