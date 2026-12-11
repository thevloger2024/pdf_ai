import { useEffect, useState } from 'react';
import { PDFDocument, degrees } from 'pdf-lib';
import { DndContext, closestCenter, KeyboardSensor, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core';
import { arrayMove, SortableContext, sortableKeyboardCoordinates, rectSortingStrategy, useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Download, GripVertical, Loader2, RotateCcw, RotateCw, Trash2 } from 'lucide-react';
import { toast } from 'react-hot-toast';
import SEO from '../components/SEO';
import { saveToHistory } from '../lib/storage';

type PageItem = { id: string; sourceIndex: number; rotation: number };

function SortablePageCard({ item, position, onRotate, onDelete }: {
  item: PageItem;
  position: number;
  onRotate: (delta: number) => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: item.id });
  const style = { transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 10 : 1 };

  return (
    <div ref={setNodeRef} style={style} className="rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 shadow-sm">
      <div className="flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-50 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs font-bold">{position}</span>
          <div>
            <p className="text-sm font-semibold text-slate-900 dark:text-slate-100">Page {item.sourceIndex + 1}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{item.rotation ? 'Rotation ' + item.rotation + '°' : 'Original orientation'}</p>
          </div>
        </div>
        <button type="button" {...attributes} {...listeners} aria-label={'Drag page ' + (item.sourceIndex + 1)} className="touch-none rounded-lg p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-700 cursor-grab active:cursor-grabbing">
          <GripVertical className="h-5 w-5" />
        </button>
      </div>
      <div className="aspect-[3/4] rounded-xl border border-dashed border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center">
        <div style={{ transform: 'rotate(' + item.rotation + 'deg)' }} className="w-24 h-32 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 shadow-sm rounded-md flex flex-col items-center justify-center gap-2">
          <div className="h-1 w-12 rounded bg-slate-200 dark:bg-slate-500" />
          <div className="h-1 w-16 rounded bg-slate-100 dark:bg-slate-600" />
          <div className="h-1 w-14 rounded bg-slate-100 dark:bg-slate-600" />
          <div className="h-1 w-16 rounded bg-slate-100 dark:bg-slate-600" />
          <span className="text-xs text-slate-400 mt-2">{item.sourceIndex + 1}</span>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-1.5">
        <button type="button" onClick={() => onRotate(-90)} title="Rotate left" className="flex justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"><RotateCcw className="h-4 w-4" /></button>
        <button type="button" onClick={() => onRotate(90)} title="Rotate right" className="flex justify-center rounded-lg border border-slate-200 dark:border-slate-700 p-2 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-700"><RotateCw className="h-4 w-4" /></button>
        <button type="button" onClick={onDelete} title="Delete page" className="flex justify-center rounded-lg border border-red-200 dark:border-red-900/60 p-2 text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30"><Trash2 className="h-4 w-4" /></button>
      </div>
    </div>
  );
}

export default function OrganizePdf() {
  const [file, setFile] = useState<File | null>(null);
  const [pages, setPages] = useState<PageItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [resultName, setResultName] = useState('organized.pdf');

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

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
      const source = await PDFDocument.load(await selected.arrayBuffer());
      const count = source.getPageCount();
      if (count < 1) throw new Error('This PDF has no pages.');
      setFile(selected);
      setPages(Array.from({ length: count }, (_, index) => ({ id: 'page-' + Date.now() + '-' + index, sourceIndex: index, rotation: 0 })));
      setResultUrl(null);
      toast.success('Loaded ' + count + ' pages.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not open this PDF. It may be password-protected or damaged.');
    }
  };

  const handleDragEnd = (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setPages(current => {
      const oldIndex = current.findIndex(page => page.id === String(active.id));
      const newIndex = current.findIndex(page => page.id === String(over.id));
      return oldIndex < 0 || newIndex < 0 ? current : arrayMove(current, oldIndex, newIndex);
    });
  };

  const rotatePage = (id: string, delta: number) => {
    setPages(current => current.map(page => page.id === id
      ? { ...page, rotation: ((page.rotation + delta) % 360 + 360) % 360 }
      : page));
  };

  const handleExport = async () => {
    if (!file || pages.length === 0) {
      toast.error('Keep at least one page in the document before exporting.');
      return;
    }
    setIsProcessing(true);
    setResultUrl(null);
    try {
      const source = await PDFDocument.load(await file.arrayBuffer());
      const output = await PDFDocument.create();
      for (const item of pages) {
        const copied = await output.copyPages(source, [item.sourceIndex]);
        const page = copied[0];
        const originalAngle = page.getRotation().angle;
        page.setRotation(degrees(((originalAngle + item.rotation) % 360 + 360) % 360));
        output.addPage(page);
      }
      if (source.getTitle()) output.setTitle(source.getTitle() as string);
      if (source.getAuthor()) output.setAuthor(source.getAuthor() as string);
      if (source.getSubject()) output.setSubject(source.getSubject() as string);
      if (source.getKeywords().length) output.setKeywords(source.getKeywords());
      output.setModificationDate(new Date());
      const bytes = await output.save({ useObjectStreams: true });
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const safeBase = file.name.replace(/\.pdf$/i, '').replace(/[<>:"/\\|?*]/g, '_') || 'document';
      const name = safeBase + '_organized.pdf';
      const url = URL.createObjectURL(blob);
      setResultName(name);
      setResultUrl(url);
      try {
        await saveToHistory(name, blob, 'organize');
      } catch (historyError) {
        console.warn('PDF created but local history could not be updated.', historyError);
        toast('PDF is ready, but local history could not be updated.');
      }
      toast.success('PDF pages organized successfully.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Could not organize this PDF.');
    } finally {
      setIsProcessing(false);
    }
  };

  const resetPages = () => {
    if (!file) return;
    setPages(current => {
      const originalCount = current.reduce((highest, page) => Math.max(highest, page.sourceIndex + 1), 0);
      const count = Math.max(originalCount, current.length);
      return Array.from({ length: count }, (_, index) => ({ id: 'reset-' + Date.now() + '-' + index, sourceIndex: index, rotation: 0 }));
    });
    setResultUrl(null);
    toast('Page changes reset.');
  };

  return (
    <div className="max-w-6xl mx-auto px-4 py-10 md:py-16">
      <SEO title="Organize PDF" description="Reorder, rotate and delete PDF pages locally in your browser." />
      <div className="mb-8">
        <p className="text-sm font-semibold uppercase tracking-wider text-blue-600 dark:text-blue-400">Page management</p>
        <h1 className="mt-2 text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-100">Organize PDF pages</h1>
        <p className="mt-3 max-w-2xl text-slate-600 dark:text-slate-400">Drag pages to change their order, rotate individual pages, or remove pages you do not need. Processing stays in this browser.</p>
      </div>

      {!file ? (
        <label className="flex min-h-52 cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 p-8 text-center hover:border-blue-400">
          <input type="file" accept=".pdf,application/pdf" className="sr-only" onChange={handleFileChange} />
          <span className="mb-3 rounded-2xl bg-blue-50 dark:bg-blue-900/30 p-4 text-blue-600 dark:text-blue-300"><Download className="h-7 w-7 rotate-180" /></span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">Choose a PDF file</span>
          <span className="mt-1 text-sm text-slate-500 dark:text-slate-400">The file is opened locally on your device.</span>
        </label>
      ) : (
        <div className="rounded-3xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-4 md:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between mb-5">
            <div className="min-w-0">
              <p className="font-semibold text-slate-900 dark:text-slate-100 truncate">{file.name}</p>
              <p className="text-sm text-slate-500 dark:text-slate-400">{pages.length} pages in output order</p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setPages(current => current.map(page => ({ ...page, rotation: (page.rotation + 90) % 360 })))} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700">Rotate all 90°</button>
              <button type="button" onClick={resetPages} className="rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-2 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-700">Reset</button>
            </div>
          </div>
          {pages.length === 0 ? (
            <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 p-4 text-sm text-amber-800 dark:text-amber-200">All pages have been removed. Reset the page list or choose another file.</div>
          ) : (
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
              <SortableContext items={pages.map(page => page.id)} strategy={rectSortingStrategy}>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
                  {pages.map((page, index) => (
                    <SortablePageCard key={page.id} item={page} position={index + 1} onRotate={delta => rotatePage(page.id, delta)} onDelete={() => setPages(current => current.filter(item => item.id !== page.id))} />
                  ))}
                </div>
              </SortableContext>
            </DndContext>
          )}
          <div className="mt-6 flex flex-col gap-3 sm:flex-row">
            <button type="button" onClick={handleExport} disabled={isProcessing || pages.length === 0} className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50">
              {isProcessing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
              {isProcessing ? 'Creating PDF...' : 'Apply changes and download'}
            </button>
            <button type="button" onClick={() => { setFile(null); setPages([]); setResultUrl(null); }} className="rounded-xl border border-slate-200 dark:border-slate-700 px-5 py-3 font-medium text-slate-700 dark:text-slate-200">Choose another file</button>
            {resultUrl && <a href={resultUrl} download={resultName} className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 font-semibold text-white hover:bg-emerald-700"><Download className="h-5 w-5" /> Download organized PDF</a>}
          </div>
        </div>
      )}
      <p className="mt-5 text-xs text-slate-500 dark:text-slate-400">Page copies are rebuilt into a new PDF. Interactive form fields, document-level bookmarks, or unusual embedded features may not all survive page reordering. Password-protected and damaged PDFs may not open.</p>
    </div>
  );
}
