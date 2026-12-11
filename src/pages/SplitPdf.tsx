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
import { Download, Loader2, Check, Share2, FileArchive } from 'lucide-react';
import JSZip from 'jszip';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';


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
  const [resultName, setResultName] = useState<string>('split.pdf');
  const [resultIsZip, setResultIsZip] = useState(false);
  const [outputMode, setOutputMode] = useState<'single' | 'individual'>('single');

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setResultUrl(null);
      setSelectedPages([]);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (resultUrl && file) {
        const a = document.createElement('a');
        a.href = resultUrl;
        a.download = resultName;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        toast.success('Download started successfully!');
      } else if (file && !isProcessing && selectedPages.length > 0) {
        handleExtract();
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
      setPagesOrder(Array.from({ length: count }, (_, index) => String(index + 1)));
      setSelectedPages([]);
      setPreviewPage(1);
      setResultUrl(null);
      setResultIsZip(false);
    } catch (error) {
      console.error(error);
      setFile(null);
      setPageCount(0);
      toast.error('Could not open this PDF. It may be encrypted, damaged, or unsupported.');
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
    if (!file || selectedPages.length === 0) {
      toast.error('Select at least one page to extract.');
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setProgressLabel('Reading source PDF...');
    setResultUrl(null);

    try {
      const pdfDoc = await PDFDocument.load(await file.arrayBuffer());
      const totalPages = pdfDoc.getPageCount();
      const selectedInRequestedOrder = pagesOrder
        .map(Number)
        .filter(pageNumber => selectedPages.includes(pageNumber));

      if (!selectedInRequestedOrder.length) {
        throw new Error('No valid pages are selected.');
      }
      if (selectedInRequestedOrder.some(pageNumber => pageNumber < 1 || pageNumber > totalPages)) {
        throw new Error('The selection includes a page outside the PDF.');
      }

      const baseName = file.name.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_') || 'document';
      let outputBlob: Blob;
      let outputFileName: string;

      if (outputMode === 'single') {
        const newPdf = await PDFDocument.create();
        const copiedPages = await newPdf.copyPages(
          pdfDoc,
          selectedInRequestedOrder.map(pageNumber => pageNumber - 1)
        );
        copiedPages.forEach(page => newPdf.addPage(page));
        setProgress(80);
        setProgressLabel('Saving selected pages...');
        outputBlob = new Blob([await newPdf.save({ useObjectStreams: true })], { type: 'application/pdf' });
        outputFileName = 'split_' + baseName + '.pdf';
      } else {
        const zip = new JSZip();
        for (let index = 0; index < selectedInRequestedOrder.length; index++) {
          const pageNumber = selectedInRequestedOrder[index];
          setProgress((index / selectedInRequestedOrder.length) * 75);
          setProgressLabel('Creating separate PDF ' + (index + 1) + ' of ' + selectedInRequestedOrder.length + '...');

          const onePagePdf = await PDFDocument.create();
          const copiedPages = await onePagePdf.copyPages(pdfDoc, [pageNumber - 1]);
          copiedPages.forEach(page => onePagePdf.addPage(page));
          const onePageBytes = await onePagePdf.save({ useObjectStreams: true });
          zip.file(baseName + '_page_' + pageNumber + '.pdf', new Blob([onePageBytes], { type: 'application/pdf' }));
          await new Promise(resolve => setTimeout(resolve, 0));
        }

        setProgress(85);
        setProgressLabel('Building ZIP archive...');
        const zipBlob = await zip.generateAsync(
          { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
          metadata => setProgress(85 + metadata.percent * 0.15)
        );
        outputBlob = zipBlob;
        outputFileName = 'split_' + baseName + '_pages.zip';
      }

      const nextUrl = URL.createObjectURL(outputBlob);
      setResultName(outputFileName);
      setResultIsZip(outputMode === 'individual');
      setResultUrl(nextUrl);
      setProgress(100);

      try {
        await saveToHistory(outputFileName, outputBlob, outputMode === 'individual' ? 'split_zip' : 'split');
      } catch (historyError) {
        console.warn('Split output created, but local history could not be updated.', historyError);
        toast('Output is ready; local history could not be saved.');
      }

      if (user) {
        logActivity(user.uid, 'split_pdf', {
          pages: selectedInRequestedOrder.length,
          outputMode,
          totalPages
        });
      }
      toast.success(
        outputMode === 'individual'
          ? 'Created ' + selectedInRequestedOrder.length + ' separate PDFs in a ZIP archive.'
          : 'Created a PDF with ' + selectedInRequestedOrder.length + ' selected pages.'
      );
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to extract the selected pages.');
    } finally {
      setIsProcessing(false);
      setProgressLabel('');
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 md:py-20">
      <SEO title="Split PDF" description="Extract pages from your PDF or save each page as a separate PDF document." />
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-200 mb-4">Split PDF</h1>
        <p className="text-slate-600 dark:text-slate-400">Select the pages you want to extract into a new PDF.</p>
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
              <button onClick={() => setSelectedPages(pagesOrder.map(Number))} className="px-4 py-2 text-sm font-medium text-blue-600 dark:text-blue-400 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 rounded-lg transition-colors">Select All</button>
              <button onClick={() => setSelectedPages([])} className="px-4 py-2 text-sm font-medium text-slate-600 dark:text-slate-400 bg-slate-50 dark:bg-slate-900/50 hover:bg-slate-100 rounded-lg transition-colors">Clear</button>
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
          <div className="mb-8 rounded-2xl border border-slate-200 dark:border-slate-700 p-5">
            <h3 className="font-semibold text-slate-800 dark:text-slate-200 mb-3">Output format</h3>
            <div className="grid sm:grid-cols-2 gap-3">
              <label className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${outputMode === 'single' ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="split-output-mode" checked={outputMode === 'single'} onChange={() => setOutputMode('single')} className="mt-1" />
                <span>
                  <strong className="block text-slate-800 dark:text-slate-200">One combined PDF</strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Keep selected pages in the chosen order.</span>
                </span>
              </label>
              <label className={`flex items-start gap-3 p-4 rounded-xl border cursor-pointer ${outputMode === 'individual' ? 'border-blue-500 bg-blue-50 dark:bg-blue-500/10' : 'border-slate-200 dark:border-slate-700'}`}>
                <input type="radio" name="split-output-mode" checked={outputMode === 'individual'} onChange={() => setOutputMode('individual')} className="mt-1" />
                <span>
                  <strong className="block text-slate-800 dark:text-slate-200">Separate PDF per page</strong>
                  <span className="text-xs text-slate-500 dark:text-slate-400">Download each selected page inside one ZIP file.</span>
                </span>
              </label>
            </div>
          </div>
          <div className="flex justify-between items-center pt-6 border-t border-slate-100 dark:border-slate-800">
            <button onClick={() => setFile(null)} className="px-6 py-3 text-slate-600 dark:text-slate-400 hover:bg-slate-50 rounded-xl font-medium transition-colors">
              Cancel
            </button>
            <button 
              onClick={handleExtract}
              disabled={selectedPages.length === 0 || isProcessing}
              className="px-8 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
            >
              {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : 'Extract Pages'}
            </button>
          {isProcessing && (
            <div className="mt-6">
              <ProgressBar progress={progress} label={progressLabel || 'Extracting pages...'} />
            </div>
          )}
          </div>
        </div>
      ) : (
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm text-center max-w-md mx-auto">
          {!resultIsZip ? (
            <div className="mb-6 w-full max-w-sm mx-auto flex justify-center">
              <PDFPreview file={resultUrl} />
            </div>
          ) : (
            <div className="mb-6 w-full max-w-sm mx-auto p-8 bg-blue-50 dark:bg-blue-500/10 rounded-2xl text-center">
              <FileArchive className="w-12 h-12 text-blue-600 dark:text-blue-400 mx-auto mb-3" />
              <p className="font-semibold text-slate-800 dark:text-slate-200">ZIP archive ready</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{selectedPages.length} individual PDF files</p>
            </div>
          )}
          <div className="w-16 h-16 bg-emerald-100 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-4">
            <Check className="w-8 h-8" />
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200 mb-2">Extraction Complete!</h2>
          <p className="text-slate-500 dark:text-slate-400 mb-8">{resultIsZip ? 'Created ' + selectedPages.length + ' separate PDF files.' : 'Created a new PDF with ' + selectedPages.length + ' pages.'}</p>

          <div className="flex flex-col sm:flex-row gap-4">
            <button onClick={() => { setFile(null); setResultUrl(null); setSelectedPages([]); setPagesOrder([]); setPageCount(0); setResultIsZip(false); }} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
              Split Another
            </button>
            {!resultIsZip && (
              <button onClick={() => sharePdf(resultUrl, resultName)} className="flex-1 px-6 py-3 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-700 dark:text-blue-400 rounded-xl font-medium transition-colors flex justify-center items-center gap-2">
                <Share2 className="w-5 h-5" /> Share
              </button>
            )}
            <a
              href={resultUrl}
              onClick={() => toast.success('Download started successfully!')}
              download={resultName}
              className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2"
            >
              <Download className="w-5 h-5" /> Download {resultIsZip ? 'ZIP' : 'PDF'}
            </a>
          </div>
        </motion.div>
      )}
    </div>
  );
}
