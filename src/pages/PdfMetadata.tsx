import { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { Download, FileCog, Loader2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import SEO from '../components/SEO';
import { saveToHistory } from '../lib/storage';

type MetadataFields = {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
};

const emptyMetadata: MetadataFields = { title: '', author: '', subject: '', keywords: '', creator: '', producer: '' };

export default function PdfMetadata() {
  const [file, setFile] = useState<File | null>(null);
  const [fields, setFields] = useState<MetadataFields>(emptyMetadata);
  const [creationDate, setCreationDate] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultName, setResultName] = useState('metadata-updated.pdf');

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
      const asText = (value: string | undefined | null) => value ?? '';
      const date = doc.getCreationDate();
      setFields({
        title: asText(doc.getTitle()),
        author: asText(doc.getAuthor()),
        subject: asText(doc.getSubject()),
        keywords: doc.getKeywords().join(', '),
        creator: asText(doc.getCreator()),
        producer: asText(doc.getProducer())
      });
      setCreationDate(date ? date.toISOString() : 'Not set');
      setPageCount(doc.getPageCount());
      setFile(selected);
      setResultUrl(null);
      toast.success('PDF metadata loaded.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not read this PDF metadata.');
    }
  };

  const updateField = (key: keyof MetadataFields, value: string) => {
    setFields(current => ({ ...current, [key]: value }));
    setResultUrl(null);
  };

  const handleSave = async () => {
    if (!file) return;
    if (Object.values(fields).some(value => value.length > 2000)) {
      toast.error('Keep each metadata field under 2,000 characters.');
      return;
    }
    setIsProcessing(true);
    setResultUrl(null);
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      doc.setTitle(fields.title.trim());
      doc.setAuthor(fields.author.trim());
      doc.setSubject(fields.subject.trim());
      doc.setKeywords(fields.keywords.split(',').map(value => value.trim()).filter(Boolean));
      doc.setCreator(fields.creator.trim());
      doc.setProducer(fields.producer.trim());
      doc.setModificationDate(new Date());
      const bytes = await doc.save({ useObjectStreams: true });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const base = file.name.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_') || 'document';
      const name = base + '_metadata.pdf';
      setResultName(name);
      setResultUrl(URL.createObjectURL(blob));
      try {
        await saveToHistory(name, blob, 'metadata');
      } catch (historyError) {
        console.warn('Metadata PDF created but local history could not be updated.', historyError);
        toast('PDF is ready, but local history could not be updated.');
      }
      toast.success('PDF metadata updated.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not save PDF metadata.');
    } finally {
      setIsProcessing(false);
    }
  };

  const field = (label: string, key: keyof MetadataFields, multiline = false) => (
    <label className="block text-sm font-medium text-slate-700 dark:text-slate-200">
      {label}
      {multiline ? (
        <textarea value={fields[key]} onChange={event => updateField(key, event.target.value)} rows={3} maxLength={2000} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500" />
      ) : (
        <input type="text" value={fields[key]} onChange={event => updateField(key, event.target.value)} maxLength={2000} className="mt-1 w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 outline-none focus:ring-2 focus:ring-blue-500" />
      )}
    </label>
  );

  return (
    <div className="max-w-3xl mx-auto px-4 py-10 md:py-16">
      <SEO title="Edit PDF Metadata" description="Edit PDF title, author, subject, keywords and metadata locally." />
      <div className="mb-8">
        <div className="mb-3 inline-flex rounded-xl bg-blue-50 dark:bg-blue-900/30 p-3 text-blue-600 dark:text-blue-300"><FileCog className="h-6 w-6" /></div>
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-100">Edit PDF metadata</h1>
        <p className="mt-3 text-slate-600 dark:text-slate-400">Update document properties such as title, author, subject and keywords without uploading the file.</p>
      </div>

      {!file ? (
        <label className="flex min-h-48 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 text-center hover:border-blue-400">
          <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={handleFileChange} />
          <span className="font-semibold text-slate-900 dark:text-slate-100">Choose a PDF file</span>
          <span className="mt-1 text-sm text-slate-500 dark:text-slate-400">PDF is read locally in your browser.</span>
        </label>
      ) : (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-5 md:p-7">
          <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{file.name}</p>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">{pageCount} pages · Creation date: {creationDate || 'Not set'}</p>
          <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
            {field('Title', 'title')}
            {field('Author', 'author')}
            {field('Subject', 'subject', true)}
            {field('Keywords (comma-separated)', 'keywords', true)}
            {field('Creator application', 'creator')}
            {field('Producer', 'producer')}
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" onClick={handleSave} disabled={isProcessing} className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:opacity-50">
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <FileCog className="h-5 w-5" />}
              {isProcessing ? 'Saving metadata...' : 'Save metadata and download'}
            </button>
            <button type="button" onClick={() => { setFile(null); setFields(emptyMetadata); setResultUrl(null); }} className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3 font-medium">Choose another PDF</button>
            {resultUrl && <a href={resultUrl} download={resultName} className="inline-flex items-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white"><Download className="h-5 w-5" /> Download updated PDF</a>}
          </div>
        </div>
      )}
      <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">Metadata is document information, not a security control. Removing metadata does not remove visible text or hidden document content.</p>
    </div>
  );
}
