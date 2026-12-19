import { useEffect, useRef, useState } from 'react';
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

interface ResizeStart {
  pointerId: number;
  clientX: number;
  width: number;
}

const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
const MAX_IMAGE_PIXELS = 20_000_000;
const PREVIEW_WIDTH = 640;
const DEFAULT_PLACEMENT: Placement = { left: 36, top: 38, width: 28 };

async function detectImageFormat(file: File): Promise<'png' | 'jpg' | 'webp'> {
  const bytes = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isPng = bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a;
  const isJpeg = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  const isWebp = bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP';

  if (isPng) return 'png';
  if (isJpeg) return 'jpg';
  if (isWebp) return 'webp';
  throw new Error('Unsupported or invalid image. Please use a valid PNG, JPG or WebP file.');
}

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
  const format = await detectImageFormat(file);
  if (format === 'jpg') {
    return { bytes: new Uint8Array(await file.arrayBuffer()), type: 'jpg' };
  }
  if (format === 'png') {
    return { bytes: new Uint8Array(await file.arrayBuffer()), type: 'png' };
  }

  // WebP is converted locally to PNG before embedding in the PDF.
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
  const [placement, setPlacement] = useState<Placement>(DEFAULT_PLACEMENT);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const [pageGeometry, setPageGeometry] = useState<{ width: number; height: number } | null>(null);
  const [previewWidth, setPreviewWidth] = useState(
    typeof window === 'undefined' ? 520 : Math.max(260, Math.min(PREVIEW_WIDTH, window.innerWidth - 72)),
  );
  const pageContainerRef = useRef<HTMLDivElement>(null);
  const dragStartRef = useRef<DragStart | null>(null);
  const resizeStartRef = useRef<ResizeStart | null>(null);
  const resizeObserverRef = useRef<ResizeObserver | null>(null);

  const maxWidthPercent = pageGeometry
    ? clamp(100 * (pageGeometry.height / pageGeometry.width) * imageAspect, 1, 85)
    : 85;
  const overlayHeightPercent = pageGeometry
    ? (placement.width * pageGeometry.width / pageGeometry.height / imageAspect)
    : 0;

  const clampPlacement = (next: Placement): Placement => {
    const width = clamp(next.width, 1, maxWidthPercent);
    const heightPercent = pageGeometry
      ? width * pageGeometry.width / pageGeometry.height / imageAspect
      : 0;
    return {
      width,
      left: clamp(next.left, 0, Math.max(0, 100 - width)),
      top: clamp(next.top, 0, Math.max(0, 100 - heightPercent)),
    };
  };

  const handlePageRenderSuccess = () => {
    const node = pageContainerRef.current;
    if (!node) return;
    const measure = () => {
      const rect = node.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setPageGeometry({ width: rect.width, height: rect.height });
      }
    };
    measure();
    resizeObserverRef.current?.disconnect();
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(measure);
      observer.observe(node);
      resizeObserverRef.current = observer;
    }
  };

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
    return () => resizeObserverRef.current?.disconnect();
  }, []);

  useEffect(() => {
    if (!resultUrl) return;
    return () => URL.revokeObjectURL(resultUrl);
  }, [resultUrl]);

  // A new source PDF must never inherit the previous PDF's page or image state.
  useEffect(() => {
    setPageCount(0);
    setSelectedPage(1);
    setImageFile(null);
    setImageAspect(1);
    setPlacement(DEFAULT_PLACEMENT);
    setPageGeometry(null);
    setResultUrl(null);
    dragStartRef.current = null;
    resizeStartRef.current = null;
    setIsDragging(false);
    setIsResizing(false);
    resizeObserverRef.current?.disconnect();
  }, [pdfFile]);

  useEffect(() => {
    if (!imageFile) return;
    setPlacement((current) => clampPlacement(current));
  }, [imageFile, imageAspect, pageGeometry?.width, pageGeometry?.height, maxWidthPercent]);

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
      await detectImageFormat(selected);
      const dimensions = await loadImageDimensions(selected);
      if (!dimensions.width || !dimensions.height || dimensions.width * dimensions.height > MAX_IMAGE_PIXELS) {
        toast.error('This image is too large or has invalid dimensions. Please choose an image with fewer pixels.');
        return;
      }
      setImageAspect(dimensions.width / dimensions.height);
      setImageFile(selected);
      setPlacement(DEFAULT_PLACEMENT);
      setResultUrl(null);
      toast.success('Image added. Drag it on the page to position it.');
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Could not read the selected image.');
    }
  };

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
    setPlacement((current) => clampPlacement({
      ...current,
      left: start.left + deltaX,
      top: start.top + deltaY,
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

  const handleResizeStart = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (!imageFile || isProcessing) return;
    event.preventDefault();
    event.stopPropagation();
    event.currentTarget.setPointerCapture(event.pointerId);
    resizeStartRef.current = {
      pointerId: event.pointerId,
      clientX: event.clientX,
      width: placement.width,
    };
    setIsResizing(true);
    setResultUrl(null);
  };

  const handleResizeMove = (event: React.PointerEvent<HTMLButtonElement>) => {
    const start = resizeStartRef.current;
    const rect = pageContainerRef.current?.getBoundingClientRect();
    if (!start || !rect || start.pointerId !== event.pointerId) return;
    const deltaWidth = ((event.clientX - start.clientX) / rect.width) * 100;
    setPlacement((current) => clampPlacement({
      ...current,
      width: start.width + deltaWidth,
    }));
  };

  const handleResizeEnd = (event: React.PointerEvent<HTMLButtonElement>) => {
    if (resizeStartRef.current?.pointerId !== event.pointerId) return;
    resizeStartRef.current = null;
    setIsResizing(false);
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  };

  const handleOverlayKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    const step = event.shiftKey ? 5 : 1;
    let next: Placement | null = null;
    if (event.key === 'ArrowLeft') next = { ...placement, left: placement.left - step };
    if (event.key === 'ArrowRight') next = { ...placement, left: placement.left + step };
    if (event.key === 'ArrowUp') next = { ...placement, top: placement.top - step };
    if (event.key === 'ArrowDown') next = { ...placement, top: placement.top + step };
    if (!next) return;
    event.preventDefault();
    setPlacement(clampPlacement(next));
    setResultUrl(null);
  };



  const applyImage = async (applyToAllPages: boolean) => {
    if (!imageFile) {
      toast.error('Please choose an image first.');
      return;
    }
    if (!pageCount || !pageGeometry) {
      toast.error('The PDF page preview is still loading. Please try again in a moment.');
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

      const referencePage = pages[selectedPage - 1];
      if (!referencePage) throw new Error('The selected PDF page is unavailable. Please reload the PDF and try again.');
      const referenceRotation = ((referencePage.getRotation().angle % 360) + 360) % 360;
      const referenceMedia = referencePage.getMediaBox();
      const referenceCrop = referencePage.getCropBox();
      const isReferenceCustomBox =
        Math.abs(referenceMedia.x) > 0.01 || Math.abs(referenceMedia.y) > 0.01 ||
        Math.abs(referenceCrop.x - referenceMedia.x) > 0.01 ||
        Math.abs(referenceCrop.y - referenceMedia.y) > 0.01 ||
        Math.abs(referenceCrop.width - referenceMedia.width) > 0.01 ||
        Math.abs(referenceCrop.height - referenceMedia.height) > 0.01;
      if (referenceRotation !== 0 || isReferenceCustomBox) {
        throw new Error('unsupported-page-orientation-or-box');
      }
      const { width: referenceWidth, height: referenceHeight } = referencePage.getSize();
      const imageWidth = referenceWidth * (placement.width / 100);
      const imageHeight = imageWidth / imageAspect;
      const x = referenceWidth * (placement.left / 100);
      // Keep the same physical image size and the same offset from the top-left
      // corner on every page, instead of scaling it differently per page.
      const topOffset = referenceHeight * (placement.top / 100);
      const pagesToEdit = applyToAllPages
        ? pages.map((_, index) => index)
        : [selectedPage - 1];

      for (const pageIndex of pagesToEdit) {
        const targetPage = pages[pageIndex];
        const rotation = ((targetPage.getRotation().angle % 360) + 360) % 360;
        const mediaBox = targetPage.getMediaBox();
        const cropBox = targetPage.getCropBox();
        const hasCustomBox =
          Math.abs(mediaBox.x) > 0.01 || Math.abs(mediaBox.y) > 0.01 ||
          Math.abs(cropBox.x - mediaBox.x) > 0.01 ||
          Math.abs(cropBox.y - mediaBox.y) > 0.01 ||
          Math.abs(cropBox.width - mediaBox.width) > 0.01 ||
          Math.abs(cropBox.height - mediaBox.height) > 0.01;
        if (rotation !== 0 || hasCustomBox) {
          throw new Error('unsupported-page-orientation-or-box');
        }
        const pageSize = targetPage.getSize();
        if (x + imageWidth > pageSize.width + 0.01 || topOffset + imageHeight > pageSize.height + 0.01) {
          throw new Error('The selected image placement does not fit every selected page. Reduce the image size or move it closer to the top-left corner.');
        }
      }

      pagesToEdit.forEach((pageIndex) => {
        const page = pages[pageIndex];
        const { height } = page.getSize();
        page.drawImage(embeddedImage, {
          x,
          y: height - topOffset - imageHeight,
          width: imageWidth,
          height: imageHeight,
        });
      });

      const outputBytes = await pdfDoc.save();
      const blob = new Blob([outputBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      const baseName = pdfFile.name.replace(/\.pdf$/i, '') || 'document';
      const outputName = `image_added_${baseName}.pdf`;
      try {
        await saveToHistory(outputName, blob, 'edit');
      } catch (historyError) {
        console.warn('PDF was created, but local history could not be updated.', historyError);
      }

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

      toast.success(applyToAllPages
        ? `Image added to all ${pagesToEdit.length} pages.`
        : `Image added to page ${selectedPage}.`);
    } catch (error) {
      console.error(error);
      const message = error instanceof Error ? error.message : '';
      toast.error(message === 'unsupported-page-orientation-or-box'
        ? 'This PDF contains a rotated page or a custom crop/page box. This layout is not supported yet, so no changes were made.'
        : message.includes('encrypted')
          ? 'This PDF is password-protected. Please unlock it before editing.'
          : message.includes('selected image placement') || message.includes('selected PDF page')
            ? message
            : message.includes('Unsupported or invalid image')
              ? message
              : 'Could not add the image. Check that the PDF and image are valid and try again.');
    } finally {
      setIsProcessing(false);
    }
  };

  const resetPlacement = () => {
    setPlacement(clampPlacement(DEFAULT_PLACEMENT));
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
                onClick={() => { setSelectedPage((page) => Math.max(1, page - 1)); setPageGeometry(null); setResultUrl(null); }}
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
                onClick={() => { setSelectedPage((page) => Math.min(pageCount, page + 1)); setPageGeometry(null); setResultUrl(null); }}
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
                  onRenderSuccess={handlePageRenderSuccess}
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
                    onKeyDown={handleOverlayKeyDown}
                    role="group"
                    tabIndex={0}
                    aria-label="Selected image overlay. Drag to move, use arrow keys to nudge, or use the resize handle."
                    className={`absolute z-10 select-none touch-none ring-2 ring-dashed ring-indigo-500 bg-indigo-500/10 outline-none focus:ring-2 focus:ring-indigo-500 ${isDragging ? 'cursor-grabbing' : 'cursor-grab'}`}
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
                    <button
                      type="button"
                      tabIndex={-1}
                      aria-label="Resize image"
                      title="Drag to resize"
                      onPointerDown={handleResizeStart}
                      onPointerMove={handleResizeMove}
                      onPointerUp={handleResizeEnd}
                      onPointerCancel={handleResizeEnd}
                      onClick={(event) => event.stopPropagation()}
                      className="absolute -bottom-2 -right-2 w-5 h-5 rounded-full border-2 border-white bg-indigo-600 shadow-md cursor-nwse-resize touch-none"
                    />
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
              <div className="flex items-start justify-between gap-2">
                <p className="text-xs text-slate-500 dark:text-slate-400 break-all">
                  {imageFile.name} · {(imageFile.size / 1024).toFixed(0)} KB
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setImageFile(null);
                    setImageAspect(1);
                    setPlacement(DEFAULT_PLACEMENT);
                    setResultUrl(null);
                  }}
                  disabled={isProcessing}
                  className="shrink-0 text-xs font-semibold text-red-600 hover:text-red-700 dark:text-red-400 disabled:opacity-50"
                >
                  Remove image
                </button>
              </div>
            )}
            <p className="text-xs text-slate-500 dark:text-slate-400">PNG, JPG or WebP · up to 15 MB and 20 megapixels</p>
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
                  min="1"
                  max={Math.max(1, Math.floor(maxWidthPercent * 2) / 2)}
                  step="0.5"
                  value={Math.min(placement.width, maxWidthPercent)}
                  disabled={isProcessing}
                  aria-label="Image width relative to selected PDF page"
                  onChange={(event) => {
                    setPlacement((current) => clampPlacement({
                      ...current,
                      width: Number(event.target.value),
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

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="pdf-image-x" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Left position (%)</label>
                  <input
                    id="pdf-image-x"
                    type="number"
                    min="0"
                    max={Math.max(0, 100 - placement.width)}
                    step="0.5"
                    value={Number(placement.left.toFixed(1))}
                    disabled={isProcessing}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (!Number.isFinite(value)) return;
                      setPlacement((current) => clampPlacement({ ...current, left: value }));
                      setResultUrl(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="pdf-image-y" className="block text-xs font-semibold text-slate-600 dark:text-slate-300">Top position (%)</label>
                  <input
                    id="pdf-image-y"
                    type="number"
                    min="0"
                    max={Math.max(0, 100 - overlayHeightPercent)}
                    step="0.5"
                    value={Number(placement.top.toFixed(1))}
                    disabled={isProcessing}
                    onChange={(event) => {
                      const value = Number(event.target.value);
                      if (!Number.isFinite(value)) return;
                      setPlacement((current) => clampPlacement({ ...current, top: value }));
                      setResultUrl(null);
                    }}
                    className="w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-sm text-slate-700 dark:text-slate-200"
                  />
                </div>
              </div>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Tip: focus the image on the page and use arrow keys to move it; hold Shift for larger steps.
              </p>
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
                  disabled={isProcessing || !imageFile || !pageCount || !pageGeometry}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-3 px-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                  Apply to this page
                </button>
                <button
                  type="button"
                  onClick={() => applyImage(true)}
                  disabled={isProcessing || !imageFile || !pageCount || !pageGeometry}
                  className="w-full flex items-center justify-center gap-2 rounded-xl py-3 px-3 bg-slate-900 hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600 disabled:opacity-60 text-white text-sm font-bold"
                >
                  {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Layers className="w-4 h-4" />}
                  Apply to all pages
                </button>
                <p className="text-[11px] leading-relaxed text-slate-500 dark:text-slate-400">
                  Apply to all repeats the same image size and the same top-left offset on every page. Original PDF text and images are preserved.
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
