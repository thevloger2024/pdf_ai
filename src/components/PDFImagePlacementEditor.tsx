import { useEffect, useMemo, useRef, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { PDFDocument } from 'pdf-lib';
import { toast } from 'react-hot-toast';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Download,
  ImagePlus,
  Layers,
  Loader2,
  Move,
  Share2,
  Upload,
} from 'lucide-react';
import { User } from '../types';
import { downloadFile, sharePdf } from '../lib/utils';
import { saveToHistory } from '../lib/storage';
import { logActivity } from '../lib/firebase';

import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface PDFImagePlacementEditorProps {
  pdfFile: File;
  user: User | null;
}

interface Placement {
  left: number;
  top: number;
  width: number;
}

interface DragStart {
  pointerId: number;
  clientX: number;
  clientY: number;
  left: number;
  top: number;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 30_000_000;
const PREVIEW_WIDTH = 640;

function loadImageDimensions(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onload = () => {
      const dimensions = { width: image.naturalWidth, height: image.naturalHeight };
      URL.revokeObjectURL(url);
      resolve(dimensions);
    };
    image.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('This image could not be decoded. Please choose a PNG, JPG or WebP image.'));
    };
    image.src = url;
  });
}

async function prepareImage(file: File): Promise<{ bytes: Uint8Array; type: 'png' | 'jpg' }> {
  const lowerName = file.name.toLowerCase();
  const isJpeg = file.type === 'image/jpeg' || /\.(jpe?g)$/.test(lowerName);
  const isPng = file.type === 'image/png' || lowerName.endsWith('.png');

  if (isJpeg) {
    return { bytes: new Uint8Array(await file.arrayBuffer()), type: 'jpg' };
  }
  if (isPng) {
    return { bytes: new Uint8Array(await file.arrayBuffer()), type: 'png' };
  }

  // WebP and other browser-decodable image formats are converted locally to PNG.
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not prepare the selected image.');
    context.drawImage(bitmap, 0, 0);
    const pngBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Could not convert this image to PNG.'));
      }, 'image/png');
    });
    return { bytes: new Uint8Array(await pngBlob.arrayBuffer()), type: 'png' };
  } finally {
    bitmap.close();
  }
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function PDFImagePlacementEditor({ pdfFile, user }: PDFImagePlacementEditorProps) {
  const [pageCount, setPageCount] = useState(0);
  const [selectedPage, setSelectedPage] = useState(1);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageAspect, setImageAspect] = useState(1);
  const [placement, setPlacement] = useState<Placement>({ left: 36, top: 38, width: 28 });
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [previewWidth, setPreviewWidth] = useState(
    typeof window === 'undefined' ? 520 : Math.max(260, Math.min(PREVIEW_WIDTH, window.innerWidth - 72)),
  );
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<DragStart | null>(null);

  useEffect(() => {
    const onResize = () => setPreviewWidth(Math.max(260, Math.min(PREVIEW_WIDTH, window.innerWidth - 72)));
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (!imageFile) {
      setImageUrl(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImageUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  useEffect(() => {
    return () => {
      if (resultUrl) URL.revokeObjectURL(resultUrl);
    };
  }, [resultUrl]);

  const handleDocumentLoad = ({ numPages }: { numPages: number }) => {
    setPageCount(numPages);
    setSelectedPage((current) => clamp(current, 1, numPages));
  };

  const handleImageSelect = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const selected = event.target.files?.[0];
    event.target.value = '';
    if (!selected) return;

    if (selected.size > MAX_IMAGE_BYTES) {
      toast.error('Please choose an image smaller than 15 MB.');
      return;
    }

    try {
      const dimensions = await loadImageDimensions(selected);
      if (dimensions.width * dimensions.height > MAX_IMAGE_PIXELS) {
        toast.error('This image is too large to process safely. Please choose an image with fewer pixels.');
        return;
      }
      setImageAspect(dimensions.width / dimensions.height);
      setImageFile(selected);
      setPlacement({ left: 36, top: 38, width: 28 });
      setResultUrl(null);
      toast.success('Image added. Drag it on the page to position it.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read the selected image.');
    }
  };

  const overlayHeightPercent = useMemo(() => {
    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!rect || !imageAspect) return placement.width;
    return (placement.width / 100) * (rect.width / rect.height) * (1 / imageAspect) * 100;
  }, [placement.width, imageAspect, previewWidth, selectedPage]);

  const handleDragStart = (event: React.PointerEvent<HTMLDivElement>) => {
    if (!imageFile || isProcessing) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    dragStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      clientY: event.clientY,
      left: placement.left,
      top: placement.top,
    };
    setIsDragging(true);
    setResultUrl(null);
  };

  const handleDragMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = dragStartRef.current;
    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!start || !rect || start.pointerId !== event.pointerId) return;

    const deltaX = ((event.clientX - start.clientX) / rect.width) * 100;
    const deltaY = ((event.clientY - start.clientY) / rect.height) * 100;
    setPlacement((current) => ({
      ...current,
      left: clamp(start.left + deltaX, 0, Math.max(0, 100 - current.width)),
      top: clamp(start.top + deltaY, 0, Math.max(0, 100 - overlayHeightPercent)),
    }));
  };

  const handleDragEnd = (event: React.PointerEvent<HTMLDivElement>) => {
    if (dragStartRef.current?.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    setIsDragging(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const applyImage = async (applyToAllPages: boolean) => {
    if (!imageFile) {
      toast.error('Please choose an image first.');
      return;
    }
    if (!pageCount) {
      toast.error('The PDF is still loading. Please try again.');
      return;
    }

    setIsProcessing(true);
    setResultUrl(null);
    try {
      const pdfBytes = new Uint8Array(await pdfFile.arrayBuffer());
      const pdfDoc = await PDFDocument.load(pdfBytes);
      const pages = pdfDoc.getPages();
      const imageData = await prepareImage(imageFile);
      const embeddedImage = imageData.type === 'jpg'
        ? await pdfDoc.embedJpg(imageData.bytes)
        : await pdfDoc.embedPng(imageData.bytes);

      const selectedIndex = selectedPage - 1;
      const pagesToEdit = applyToAllPages
        ? pages.map((_, index) => index)
        : [selectedIndex];

      let safeWidthPercent = placement.width;
      // Keep one identical page-relative size/position and ensure the image fits on every
      // selected page, including PDFs whose pages have different dimensions.
      for (const pageIndex of pagesToEdit) {
        const page = pages[pageIndex];
        const { width, height } = page.getSize();
        const maxWidthForHeight = (height * imageAspect / width) * 95;
        safeWidthPercent = Math.min(safeWidthPercent, maxWidthForHeight, 95);
      }
      safeWidthPercent = Math.max(1, safeWidthPercent);

      let safeLeftPercent = clamp(placement.left, 0, 100 - safeWidthPercent);
      let safeTopPercent = placement.top;
      for (const pageIndex of pagesToEdit) {
        const page = pages[pageIndex];
        const { width, height } = page.getSize();
        const targetWidth = width * (safeWidthPercent / 100);
        const targetHeight = targetWidth / imageAspect;
        const maxTopForPage = 100 - (targetHeight / height) * 100;
        safeTopPercent = Math.min(safeTopPercent, maxTopForPage);
      }
      safeLeftPercent = Math.max(0, safeLeftPercent);
      safeTopPercent = clamp(safeTopPercent, 0, 100);

      pagesToEdit.forEach((pageIndex) => {
        const page = pages[pageIndex];
        const { width, height } = page.getSize();
        const imageWidth = width * (safeWidthPercent / 100);
        const imageHeight = imageWidth / imageAspect;
        const x = width * (safeLeftPercent / 100);
        const y = height - (height * safeTopPercent / 100) - imageHeight;

        page.drawImage(embeddedImage, {
          x,
          y,
          width: imageWidth,
          height: imageHeight,
        });
      });

      const outputBytes = await pdfDoc.save();
      const blob = new Blob([outputBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      const outputName = `image_added_${pdfFile.name.replace(/\.pdf$/i, '')}.pdf`;
      await saveToHistory(outputName, blob, 'edit');

      if (user) {
        try {
          await logActivity(user.uid, 'edit_pdf_add_image', {
            pagesEdited: pagesToEdit.length,
            applyToAllPages,
          });
        } catch (loggingError) {
          console.warn('PDF image placement completed, but activity logging failed.', loggingError);
        }
      }

      if (safeWidthPercent !== placement.width || safeTopPercent !== placement.top || safeLeftPercent !== placement.left) {
        setPlacement({ left: safeLeftPercent, top: safeTopPercent, width: safeWidthPercent });
      }
      toast.success(applyToAllPages
        ? `Image added to all ${pagesToEdit.length} pages.`
        : `Image added to page ${selectedPage}.`);
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : '';
      toast.error(message.includes('encrypted')
        ? 'This PDF is password-protected. Please unlock it before editing.'
        : 'Could not add the image. Check that the PDF and image are valid and try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const resetPlacement = () => {
    setPlacement({ left: 36, top: 38, width: 28 });
    setResultUrl(null);
  };

  return (
    <section className="w-full bg-white dark:bg-slate-800/90 rounded-3xl p-5 md:p-8 border border-slate-200 dark:border-slate-700/60 shadow-sm space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2 text-indigo-600 dark:text-indigo-400 mb-2">
            <ImagePlus className="w-6 h-6" />
            <span className="text-sm font-bold uppercase tracking-wide">Image on PDF</span>
          </div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-white">Add an image to a PDF page</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
            Choose an image, drag it to the exact place on the page, and resize it. Your original PDF content stays in place.
          </p>
        </div>
        <span className="shrink-0 text-xs font-semibold px-3 py-1.5 rounded-full bg-indigo-50 dark:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300">
          Local processing
        </span>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6 items-start">
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between gap-3">
            <p className="text-sm font-semibold text-slate-700 dark:text-slate-200">PDF page preview</p>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => { setSelectedPage((page) => Math.max(1, page - 1)); setResultUrl(null); }}
                disabled={selectedPage <= 1 || isProcessing}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-slate-600 dark:text-slate-300"
                aria-label="Previous PDF page"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="text-xs font-medium tabular-nums text-slate-600 dark:text-slate-300 min-w-16 text-center">
                Page {selectedPage} / {pageCount || '…'}
              </span>
              <button
                type="button"
                onClick={() => { setSelectedPage((page) => Math.min(pageCount, page + 1)); setResultUrl(null); }}
                disabled={selectedPage >= pageCount || isProcessing}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 text-slate-600 dark:text-slate-300"
                aria-label="Next PDF page"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="w-full min-h-64 bg-slate-100 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700 p-3 flex justify-center overflow-auto">
            <Document
              file={pdfFile}
              onLoadSuccess={handleDocumentLoad}
              loading={<div className="py-12 text-sm text-slate-500">Loading PDF preview…</div>}
              error={<div className="py-12 text-sm text-red-500">Could not preview this PDF.</div>}
              className="flex justify-center"
            >
              <div ref={pageContainerRef} className="relative inline-block max-w-full h-fit shadow-lg bg-white">
                <Page
                  pageNumber={selectedPage}
                  width={previewWidth}
                  renderTextLayer={false}
                  renderAnnotationLayer={false}
                  className="block"
                />
                {imageUrl && (
                  <div
                    role="img"
                    aria-label="Selected image overlay. Drag to position it on the PDF page."
                    onPointerDown={handleDragStart}
                    onPointerMove={handleDragMove}
                    onPointerUp={handleDragEnd}
                    onPointerCancel={handleDragEnd}
                    className={`absolute z-10 select-none touch-none border-2 border-dashed border-indigo-500 bg-indigo-500/10 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
                    style={{
                      left: `${placement.left}%`,
                      top: `${placement.top}%`,
                      width: `${placement.width}%`,
                      lineHeight: 0,
                    }}
                  >
                    <img src={imageUrl} alt="Image to add to PDF" draggable={false} className="block w-full h-auto pointer-events-none" />
                    <span className="absolute -top-6 left-0 whitespace-nowrap rounded bg-indigo-600 px-2 py-1 text-[10px] font-bold text-white shadow">
                      DRAG TO MOVE
                    </span>
                  </div>
                )}
              </div>
            </Document>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
            <Move className="w-3.5 h-3.5" />
            {imageFile ? 'Drag the image on the page to position it.' : 'Upload an image to start positioning it on the page.'}
          </p>
        </div>

        <div className="space-y-5">
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-slate-700 dark:text-slate-200">Choose image</label>
            <label className="flex items-center justify-center gap-2 w-full py-3 px-4 border border-dashed border-indigo-300 dark:border-indigo-700 rounded-xl bg-indigo-50/60 dark:bg-indigo-500/5 hover:bg-indigo-50 dark:hover:bg-indigo-500/10 text-indigo-700 dark:text-indigo-300 font-semibold text-sm cursor-pointer">
              <Upload className="w-4 h-4" />
              {imageFile ? 'Change image' : 'Upload image'}
              <input type="file" accept="image/png,image/jpeg,image/webp" onChange={handleImageSelect} className="sr-only" />
            </label>
            {imageFile && (
              <p className="text-xs text-slate-500 dark:text-slate-400 break-all">
                {imageFile.name} · {(imageFile.size / 1024).toFixed(0)} KB
              </p>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">PNG, JPG or WebP · up to 15 MB</p>
          </div>

          {imageUrl && (
            <>
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <label htmlFor="pdf-image-size" className="text-sm font-semibold text-slate-700 dark:text-slate-200">Image size</label>
                  <span className="text-xs font-semibold tabular-nums text-indigo-600 dark:text-indigo-400">{Math.round(placement.width)}% page width</span>
                </div>
                <input
                  id="pdf-image-size"
                  type="range"
                  min="5"
                  max="85"
                  step="1"
                  value={placement.width}
                  disabled={isProcessing}
                  onChange={(event) => {
                    const width = Number(event.target.value);
                    setPlacement((current) => ({
                      ...current,
                      width,
                      left: Math.min(current.left, 100 - width),
                    }));
                    setResultUrl(null);
                  }}
                  className="w-full accent-indigo-600"
                />
                <button
                  type="button"
                  onClick={resetPlacement}
                  disabled={isProcessing}
                  className="text-xs font-semibold text-slate-500 hover:text-indigo-600 dark:text-slate-400 dark:hover:text-indigo-300"
                >
                  Reset image position and size
                </button>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/40 p-3 space-y-2">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                  <Layers className="w-4 h-4 text-indigo-500" />
                  Where to add the image
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-400">
                  Use the page buttons above to choose where to position it.
                </p>
                <button
                  type="button"
                  onClick={() => applyImage(false)}
                  disabled={isProcessing || !imageFile || !pageCount}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-3 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                  Apply to this page
                </button>
                <button
                  type="button"
                  onClick={() => applyImage(true)}
                  disabled={isProcessing || !imageFile || !pageCount}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-3 px-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                  Apply to all pages
                </button>
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Apply to all repeats the same relative position and size on every page. Original PDF text and images are preserved.
                </p>
              </div>
            </>
          )}
        </div>
      </div>

      {resultUrl && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-900/10 p-4">
          <div className="flex items-center gap-2 text-emerald-800 dark:text-emerald-300">
            <Check className="w-5 h-5 shrink-0" />
            <div>
              <p className="font-semibold text-sm">Image added successfully</p>
              <p className="text-xs opacity-80">Your edited PDF is ready.</p>
            </div>
          </div>
          <div className="flex flex-col sm:flex-row gap-2">
            <button
              type="button"
              onClick={() => downloadFile(resultUrl, `image_added_${pdfFile.name.replace(/\.pdf$/i, '')}.pdf`)}
              className="flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-semibold"
            >
              <Download className="w-4 h-4" /> Download PDF
            </button>
            <button
              type="button"
              onClick={() => sharePdf(resultUrl, `image_added_${pdfFile.name.replace(/\.pdf$/i, '')}.pdf`)}
              className="flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-semibold"
            >
              <Share2 className="w-4 h-4" /> Share PDF
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
