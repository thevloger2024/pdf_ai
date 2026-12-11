import { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Crop, Download, Loader2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import SEO from '../components/SEO';
import { saveToHistory } from '../lib/storage';

export default function CropPdf() {
  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [left, setLeft] = useState('10');
  const [right, setRight] = useState('10');
  const [top, setTop] = useState('10');
  const [bottom, setBottom] = useState('10');
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultName, setResultName] = useState('cropped.pdf');

  useEffect(() => () => {
    if (resultUrl) URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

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
      toast.success('PDF loaded successfully.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not open this PDF. It may be encrypted or damaged.');
    }
  };

  const handleCrop = async () => {
    if (!file) return;
    const margins = [left, right, top, bottom].map(Number);
    if (margins.some(value => !Number.isFinite(value) || value < 0)) {
      toast.error('Enter valid non-negative margins in millimetres.');
      return;
    }
    setIsProcessing(true);
    setResultUrl(null);
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      const points = margins.map(value => value * 72 / 25.4);
      const leftPt = points[0];
      const rightPt = points[1];
      const topPt = points[2];
      const bottomPt = points[3];
      for (const [index, page] of doc.getPages().entries()) {
        const box = page.getMediaBox();
        if (leftPt + rightPt >= box.width || topPt + bottomPt >= box.height) {
          throw new Error('The selected margins are too large for page ' + (index + 1) + '. Reduce the margins.');
        }
        page.setCropBox(box.x + leftPt, box.y + bottomPt, box.width - leftPt - rightPt, box.height - topPt - bottomPt);
      }
      doc.setModificationDate(new Date());
      const bytes = await doc.save({ useObjectStreams: true });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const base = file.name.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_') || 'document';
      const name = base + '_cropped.pdf';
      setResultName(name);
      setResultUrl(URL.createObjectURL(blob));
      try {
        await saveToHistory(name, blob, 'crop');
      } catch (historyError) {
        console.warn('Cropped PDF created but local history could not be updated.', historyError);
        toast('PDF is ready, but local history could not be updated.');
      }
      toast.success('Crop area applied to all ' + pageCount + ' pages.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not crop this PDF.');
    } finally {
      setIsProcessing(false);
    }
  };

  const numberField = (label: string, value: string, onChange: (value: string) => void) => (
    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
      {label} (mm)
      <input type="number" min="0" step="1" value={value} onChange={event => { setResultUrl(null); onChange(event.target.value); }} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500" />
    </label>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-16">
      <SEO title="Crop PDF" description="Crop visible PDF page margins locally in your browser." />
      <div className="mb-8">
        <div className="mb-3 inline-flex rounded-xl bg-blue-50 dark:bg-blue-900/30 p-3 text-blue-600 dark:text-blue-300"><Crop className="h-6 w-6" /></div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-100">Crop PDF pages</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">Set the visible crop margins in millimetres. The same margins are applied to every page.</p>
      </div>

      {!file ? (
        <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 text-center hover:border-blue-400">
          <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={handleFileChange} />
          <span className="font-semibold text-slate-900 dark:text-slate-100">Choose a PDF file</span>
          <span className="mt-1 text-sm text-slate-500 dark:text-slate-400">PDF is processed on your device.</span>
        </label>
      ) : (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 md:p-7">
          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{file.name}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{pageCount} pages</p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {numberField('Left', left, setLeft)}
            {numberField('Right', right, setRight)}
            {numberField('Top', top, setTop)}
            {numberField('Bottom', bottom, setBottom)}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={handleCrop} disabled={isProcessing} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Crop className="h-5 w-5" />}
              {isProcessing ? 'Cropping...' : 'Apply crop and download'}
            </button>
            <button type="button" onClick={() => { setFile(null); setPageCount(0); setResultUrl(null); }} className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3 font-medium">Choose another PDF</button>
            {resultUrl && <a href={resultUrl} download={resultName} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white"><Download className="h-5 w-5" /> Download cropped PDF</a>}
          </div>
        </div>
      )}
      <p className="mt-5 rounded-2xl bg-amber-50 dark:bg-amber-950/30 p-4 text-xs text-amber-800 dark:text-amber-200">Important: PDF cropping changes the visible page box. It does not securely erase hidden content outside the crop area and must not be used as a redaction or privacy tool.</p>
    </div>
  );
}
