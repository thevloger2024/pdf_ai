import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { PDFPreview } from '../components/PDFPreview';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import { Download, Loader2, Save, FileText, Share2 } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf, downloadFile, wrapPdfText, sanitizeWinAnsiText } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import { useProcessing } from '../contexts/ProcessingContext';
import { PDFImagePlacementEditor } from '../components/PDFImagePlacementEditor';

// Setup PDF.js worker
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export default function Edit({ user }: { user: User | null }) {
  useEffect(() => {
    logToolAccess('edit');
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [extractedText, setExtractedText] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [fontSize, setFontSize] = useState<number>(11);
  const [lineSpacing, setLineSpacing] = useState<number>(1.4);
  const { startProcessing, updateProgress, finishProcessing, resetProcessing } = useProcessing();

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setExtractedText('');
      setResultUrl(null);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (resultUrl && file) {
        downloadFile(resultUrl, `edited_${file.name}`);
      } else if ((file || extractedText.trim()) && !isSaving && !isExtracting) {
        generateNewPdf();
      }
    }
  });

  const loadPdfAndExtractText = async (selectedFile: File) => {
    setFile(selectedFile);
    setIsExtracting(true);
    setResultUrl(null);
    startProcessing({
      tool: 'edit',
      title: 'Extracting PDF Text',
      fileName: selectedFile.name,
      status: 'Analyzing PDF pages and extracting content...',
      progress: 20,
    });
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      
      let fullText = '';
      for (let i = 1; i <= pdf.numPages; i++) {
        updateProgress(Math.round((i / pdf.numPages) * 85), `Extracting text from page ${i} of ${pdf.numPages}...`);
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        
        const rowGroups: { [y: number]: any[] } = {};
        textContent.items.forEach((item: any) => {
          const y = Math.round(item.transform[5] / 4) * 4;
          if (!rowGroups[y]) rowGroups[y] = [];
          rowGroups[y].push(item);
        });

        const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);
        sortedY.forEach(y => {
          const rowItems = rowGroups[y].sort((a, b) => a.transform[4] - b.transform[4]);
          const lineStr = rowItems.map((item: any) => item.str).join(' ');
          if (lineStr.trim()) {
            fullText += lineStr + '\n';
          }
        });
        fullText += '\n';
      }
      
      const cleaned = fullText.trim();
      setExtractedText(cleaned || 'No machine-readable text was detected in this document. It might be a scanned image or photo. You can type or paste new text here freely to generate a fresh PDF.');
      finishProcessing('Text extracted successfully!');
    } catch (e) {
      console.error(e);
      toast.error("Failed to read PDF text. Make sure it's a valid text-based PDF.");
      resetProcessing();
      setFile(null);
    } finally {
      setIsExtracting(false);
    }
  };

  const generateNewPdf = async () => {
    if (!extractedText.trim()) {
      toast.error('Please enter or extract some text first.');
      return;
    }
    setIsSaving(true);
    startProcessing({
      tool: 'edit',
      title: 'Generating PDF Document',
      fileName: file ? file.name : 'document.pdf',
      status: 'Rendering formatted pages with typographic wrapping...',
      progress: 25,
    });

    try {
      const pdfDoc = await PDFDocument.create();
      const font = await pdfDoc.embedFont(StandardFonts.Helvetica);
      const boldFont = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
      
      const pageWidth = 595.28;
      const pageHeight = 841.89;
      const margin = 48;
      const maxWidth = pageWidth - (margin * 2);
      const lineHeight = fontSize * lineSpacing;
      
      let page = pdfDoc.addPage([pageWidth, pageHeight]);
      let y = pageHeight - margin;

      const rawParagraphs = extractedText.split('\n');
      
      for (let pIdx = 0; pIdx < rawParagraphs.length; pIdx++) {
        const rawLine = rawParagraphs[pIdx];
        const progressPct = Math.min(90, 25 + Math.round((pIdx / rawParagraphs.length) * 65));
        updateProgress(progressPct, `Rendering paragraph ${pIdx + 1} of ${rawParagraphs.length}...`);
        
        if (!rawLine.trim()) {
          y -= lineHeight * 0.8;
          if (y < margin + lineHeight) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);
            y = pageHeight - margin;
          }
          continue;
        }

        const isHeader = rawLine.startsWith('# ') || rawLine.startsWith('## ');
        const cleanLine = rawLine.replace(/^#{1,3}\s+/, '');
        const currentFont = isHeader ? boldFont : font;
        const currentSize = isHeader ? fontSize + 4 : fontSize;
        const currentLineHeight = currentSize * lineSpacing;

        const wrappedLines = wrapPdfText(cleanLine, currentFont, currentSize, maxWidth);

        for (const line of wrappedLines) {
          if (y < margin + currentLineHeight) {
            page = pdfDoc.addPage([pageWidth, pageHeight]);
            y = pageHeight - margin;
          }

          const safeLine = sanitizeWinAnsiText(line);
          page.drawText(safeLine, {
            x: margin,
            y,
            size: currentSize,
            font: currentFont,
            color: rgb(0.1, 0.12, 0.15),
          });

          y -= currentLineHeight;
        }
      }

      updateProgress(95, 'Finalizing output PDF...');
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      
      const outputName = file ? `edited_${file.name}` : 'edited_document.pdf';
      await saveToHistory(outputName, blob, 'edit');
      finishProcessing('New PDF generated successfully!');

      if (user) {
        logActivity(user.uid, 'edit_pdf_text', { lines: rawParagraphs.length });
      }
      toast.success('New PDF generated successfully!');
    } catch (error) {
      console.error(error);
      toast.error("Failed to generate new PDF. Ensure text contains standard characters.");
      resetProcessing();
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-12 md:py-20 flex flex-col gap-8">
      <SEO title="Edit PDF Text and Add Images - PDF AI" description="Edit PDF text or add, position and resize images on selected pages or every page." />
      <div className="w-full flex flex-col md:flex-row gap-8">
      <div className="w-full md:w-1/3">
        <div className="mb-8">
          <h1 className="text-3xl font-extrabold text-slate-900 dark:text-slate-200 mb-2 flex items-center gap-3">
            <FileText className="w-8 h-8 text-indigo-600 dark:text-indigo-400" /> Text Editor
          </h1>
          <p className="text-slate-600 dark:text-slate-400">Extracts text from your PDF so you can edit it freely, then export it as a new PDF document.</p>
        </div>

        {!file ? (
          <FileUploader onFileSelect={loadPdfAndExtractText} title="Select PDF" />
        ) : (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-6 border border-slate-200 dark:border-slate-700/50 shadow-sm space-y-4">
            <div className="mb-2 w-full flex justify-center">
              <PDFPreview file={file} />
            </div>
            <div className="flex justify-between items-center bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800">
              <span className="font-medium text-slate-700 dark:text-slate-300 truncate mr-2">{file.name}</span>
              <button onClick={() => { setFile(null); setExtractedText(''); setResultUrl(null); }} className="text-xs text-red-600 dark:text-red-400 hover:text-red-700 font-semibold uppercase tracking-wider cursor-pointer">Clear</button>
            </div>

            {/* Typography Controls */}
            <div className="p-4 bg-slate-50 dark:bg-slate-900/40 rounded-xl border border-slate-100 dark:border-slate-800 space-y-3">
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Font Size ({fontSize}pt)</span>
                <div className="flex gap-1">
                  {[10, 11, 12, 14].map((size) => (
                    <button
                      key={size}
                      onClick={() => setFontSize(size)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${fontSize === size ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}`}
                    >
                      {size}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300">Line Spacing</span>
                <div className="flex gap-1">
                  {[1.2, 1.4, 1.6].map((spacing) => (
                    <button
                      key={spacing}
                      onClick={() => setLineSpacing(spacing)}
                      className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${lineSpacing === spacing ? 'bg-indigo-600 text-white shadow-xs' : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'}`}
                    >
                      {spacing}x
                    </button>
                  ))}
                </div>
              </div>
            </div>
            
            {resultUrl ? (
              <div className="text-center pt-2">
                <div className="flex flex-col gap-3 mb-4">
                  <button 
                    onClick={() => downloadFile(resultUrl, `edited_${file.name}`)} 
                    className="w-full py-3 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-sm"
                  >
                    <Download className="w-5 h-5" /> Download PDF
                  </button>
                  <button onClick={() => sharePdf(resultUrl, `edited_${file.name}`)} className="w-full py-3 bg-indigo-50 dark:bg-indigo-500/10 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-xl font-medium transition-colors flex justify-center items-center gap-2 cursor-pointer">
                    <Share2 className="w-5 h-5" /> Share PDF
                  </button>
                </div>
                <button onClick={() => setResultUrl(null)} className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-700 underline cursor-pointer">Continue Editing</button>
              </div>
            ) : (
              <button 
                onClick={generateNewPdf} 
                disabled={isSaving || isExtracting || !extractedText.trim()}
                className="w-full py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed cursor-pointer shadow-sm"
              >
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                {isSaving ? 'Generating...' : 'Save as PDF'}
              </button>
            )}
          </motion.div>
        )}
      </div>

      <div className="w-full md:w-2/3 flex flex-col h-[640px]">
        {file && (
          <div className="flex items-center justify-between px-4 py-2 bg-slate-100 dark:bg-slate-900/60 rounded-t-2xl border border-b-0 border-slate-200 dark:border-slate-700/50 text-xs text-slate-500 dark:text-slate-400">
            <div className="flex items-center gap-3">
              <span>{extractedText.trim().split(/\s+/).filter(Boolean).length} words</span>
              <span>·</span>
              <span>{extractedText.length} characters</span>
            </div>
            <span className="italic hidden sm:inline">Auto text wrapping and pagination enabled</span>
          </div>
        )}
        <div className="flex-1">
          {isExtracting ? (
            <div className="w-full h-full bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-200 dark:border-slate-700/50 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400">
              <Loader2 className="w-10 h-10 animate-spin mb-4 text-indigo-600 dark:text-indigo-400" />
              <p className="font-medium text-lg">Extracting Text from PDF...</p>
            </div>
          ) : file ? (
            <textarea
              value={extractedText}
              onChange={(e) => setExtractedText(e.target.value)}
              className={`w-full h-full p-6 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-700/50 ${file ? 'rounded-b-2xl' : 'rounded-2xl'} shadow-sm focus:ring-2 focus:ring-indigo-500 outline-none resize-none text-slate-700 dark:text-slate-300 leading-relaxed font-mono text-sm`}
              placeholder="Edit your text here..."
            />
          ) : (
            <div className="w-full h-full bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-700/50 border-dashed rounded-3xl flex items-center justify-center text-slate-400">
              <p>Your editable text will appear here.</p>
            </div>
          )}
        </div>
      </div>
      </div>
      {file && <PDFImagePlacementEditor pdfFile={file} user={user} />}
    </div>
  );
}
