import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, Eraser, Loader2, PenLine } from 'lucide-react';
import { toast } from 'react-hot-toast';
import SEO from '../components/SEO';
import { saveToHistory } from '../lib/storage';

type SignaturePosition = 'left' | 'center' | 'right';
type SignaturePages = 'last' | 'all';

export default function SignPdf() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const isDrawingRef = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [hasSignature, setHasSignature] = useState(false);
  const [position, setPosition] = useState<SignaturePosition>('right');
  const [pagesMode, setPagesMode] = useState<SignaturePages>('last');
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultName, setResultName] = useState('signed.pdf');

  useEffect(() => () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  const getPoint = (event: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = event.currentTarget;
    const rect = canvas.getBoundingClientRect();
    return {
      x: (event.clientX - rect.left) * (canvas.width / rect.width),
      y: (event.clientY - rect.top) * (canvas.height / rect.height)
    };
  };

  const startDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    event.preventDefault();
    const canvas = event.currentTarget;
    const context = canvas.getContext('2d');
    if (!context) return;
    canvas.setPointerCapture(event.pointerId);
    const point = getPoint(event);
    context.beginPath();
    context.moveTo(point.x, point.y);
    context.lineTo(point.x + 0.1, point.y + 0.1);
    context.strokeStyle = '#172554';
    context.lineWidth = 5;
    context.lineCap = 'round';
    context.lineJoin = 'round';
    context.stroke();
    isDrawingRef.current = true;
    setHasSignature(true);
  };

  const continueDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    event.preventDefault();
    const context = event.currentTarget.getContext('2d');
    if (!context) return;
    const point = getPoint(event);
    context.lineTo(point.x, point.y);
    context.stroke();
  };

  const stopDrawing = (event: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawingRef.current) return;
    isDrawingRef.current = false;
    if (event.currentTarget.hasPointerCapture(event.pointerId)) event.currentTarget.releasePointerCapture(event.pointerId);
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (canvas && context) context.clearRect(0, 0, canvas.width, canvas.height);
    setHasSignature(false);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const input = event.currentTarget;
    const selected = input.files?.[0] ?? null;
    input.value = '';
    if (!selected) return;
    if (selected.type !== 'application/pdf' && !selected.name.toLowerCase().endsWith('.pdf')) {
      toast.error('Please choose a PDF file.');
      return;
    }
    try {
      const doc = await PDFDocument.load(await selected.arrayBuffer());
      if (doc.getPageCount() < 1) throw new Error('This PDF has no pages.');
      setFile(selected);
      setPageCount(doc.getPageCount());
      setResultUrl(null);
      toast.success('PDF loaded. Draw your signature below.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not open this PDF. It may be encrypted or damaged.');
    }
  };

  const handleSign = async () => {
    if (!file || !hasSignature || !canvasRef.current) {
      toast.error('Choose a PDF and draw your signature first.');
      return;
    }
    setIsProcessing(true);
    setResultUrl(null);
    try {
      const dataUrl = canvasRef.current.toDataURL('image/png');
      const base64 = dataUrl.split(',')[1] || '';
      const binary = window.atob(base64);
      const signatureBytes = new Uint8Array(binary.length);
      for (let index = 0; index < binary.length; index++) signatureBytes[index] = binary.charCodeAt(index);

      const doc = await PDFDocument.load(await file.arrayBuffer());
      const signatureImage = await doc.embedPng(signatureBytes);
      const pages = doc.getPages();
      const targetPages = pagesMode === 'all' ? pages : [pages[pages.length - 1]];
      for (const page of targetPages) {
        const size = page.getSize();
        const maxWidth = Math.max(40, Math.min(190, size.width * 0.32, size.width - 72));
        const scale = Math.min(maxWidth / signatureImage.width, 65 / signatureImage.height);
        const width = signatureImage.width * scale;
        const height = signatureImage.height * scale;
        const margin = Math.min(36, Math.max(12, size.width * 0.05));
        const x = position === 'left' ? margin : position === 'center' ? (size.width - width) / 2 : size.width - width - margin;
        const y = margin; // PDF coordinates start at the bottom-left, so this places the signature near the bottom edge.
        page.drawImage(signatureImage, { x, y, width, height });
      }
      doc.setModificationDate(new Date());
      const bytes = await doc.save({ useObjectStreams: true });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const base = file.name.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_') || 'document';
      const name = base + '_signed.pdf';
      setResultName(name);
      setResultUrl(URL.createObjectURL(blob));
      try {
        await saveToHistory(name, blob, 'sign');
      } catch (historyError) {
        console.warn('Signed PDF created but local history could not be updated.', historyError);
        toast('PDF is ready, but local history could not be updated.');
      }
      toast.success('Signature added to ' + targetPages.length + ' page(s).');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not apply the signature.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-16">
      <SEO title="Sign PDF" description="Draw a signature and place it on PDF pages locally in your browser." />
      <div className="mb-8">
        <div className="mb-3 inline-flex rounded-xl bg-blue-50 dark:bg-blue-900/30 p-3 text-blue-600 dark:text-blue-300"><PenLine className="h-6 w-6" /></div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-100">Sign PDF</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">Draw a signature with your mouse, stylus or finger, then place it on the last page or every page.</p>
      </div>

      {!file ? (
        <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 text-center hover:border-blue-400">
          <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={handleFileChange} />
          <span className="font-semibold text-slate-900 dark:text-slate-100">Choose a PDF file</span>
          <span className="mt-1 text-sm text-slate-500 dark:text-slate-400">Your PDF stays in this browser.</span>
        </label>
      ) : (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 md:p-7">
          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{file.name}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{pageCount} pages</p>
          <div className="mt-6">
            <div className="mb-2 flex items-center justify-between gap-3">
              <label className="text-sm font-semibold text-slate-800 dark:text-slate-100">Draw your signature</label>
              <button type="button" onClick={clearSignature} className="inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-red-600"><Eraser className="h-4 w-4" /> Clear</button>
            </div>
            <canvas ref={canvasRef} width={760} height={220} onPointerDown={startDrawing} onPointerMove={continueDrawing} onPointerUp={stopDrawing} onPointerCancel={stopDrawing} className="h-48 w-full cursor-crosshair touch-none rounded-xl border border-slate-300 bg-white" aria-label="Draw signature here" />
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">Use your mouse or finger. Draw inside the white box.</p>
          </div>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Add signature to
              <select value={pagesMode} onChange={event => setPagesMode(event.target.value as SignaturePages)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5">
                <option value="last">Last page only</option>
                <option value="all">Every page</option>
              </select>
            </label>
            <label className="text-sm font-medium text-slate-700 dark:text-slate-200">Horizontal position
              <select value={position} onChange={event => setPosition(event.target.value as SignaturePosition)} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5">
                <option value="left">Bottom left</option>
                <option value="center">Bottom center</option>
                <option value="right">Bottom right</option>
              </select>
            </label>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={handleSign} disabled={isProcessing || !hasSignature} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <PenLine className="h-5 w-5" />}
              {isProcessing ? 'Signing PDF...' : 'Apply signature and download'}
            </button>
            <button type="button" onClick={() => { setFile(null); setPageCount(0); setResultUrl(null); clearSignature(); }} className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3 font-medium">Choose another PDF</button>
            {resultUrl && <a href={resultUrl} download={resultName} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white"><Download className="h-5 w-5" /> Download signed PDF</a>}
          </div>
        </div>
      )}
      <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">This adds a visible signature image. It is not a certificate-based cryptographic digital signature, identity verification, or a guarantee of legal validity.</p>
    </div>
  );
}
