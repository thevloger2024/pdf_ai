import React, { useState, useRef } from 'react';
import SEO from '../components/SEO';
import { 
  Image as ImageIcon, Upload, X, RotateCw, ArrowUp, ArrowDown, 
  Loader2, Download, Share2, RefreshCw, FileText, CheckCircle2, 
  SlidersHorizontal, Plus, MoveUp, MoveDown, Layers, Sparkles
} from 'lucide-react';
import { PDFDocument } from 'pdf-lib';
import { toast } from 'react-hot-toast';
import { motion, AnimatePresence } from 'motion/react';
import { saveToHistory } from '../lib/storage';
import { logActivity, logToolAccess } from '../lib/firebase';
import { downloadFile, sharePdf } from '../lib/utils';
import { User } from '../types';
import { ProgressBar } from '../components/ProgressBar';
import { PDFPreview } from '../components/PDFPreview';
import { useProcessing } from '../contexts/ProcessingContext';

interface ImageItem {
  id: string;
  file: File;
  previewUrl: string;
  rotation: number; // 0, 90, 180, 270
}

interface ImageToPdfProps {
  user: User | null;
  defaultTitle?: string;
  allowedTypes?: string;
}

export default function ImageToPdf({ 
  user, 
  defaultTitle = "Image to PDF Converter & Merger",
  allowedTypes = "image/jpeg,image/png,image/webp,image/bmp,image/gif"
}: ImageToPdfProps) {
  const [images, setImages] = useState<ImageItem[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  
  // Conversion Settings
  const [pageSize, setPageSize] = useState<'fit' | 'a4' | 'letter'>('fit');
  const [orientation, setOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [margin, setMargin] = useState<'none' | 'small' | 'big'>('none');
  const [quality, setQuality] = useState<'high' | 'medium'>('high');

  // Result state
  const [result, setResult] = useState<{ url: string; blob: Blob; name: string; pageCount: number } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const addMoreInputRef = useRef<HTMLInputElement>(null);
  const { startProcessing, updateProgress, finishProcessing, resetProcessing } = useProcessing();

  React.useEffect(() => {
    logToolAccess('image_to_pdf');
  }, []);

  const handleFiles = (incomingFiles: FileList | File[]) => {
    const validImages = Array.from(incomingFiles).filter(f => 
      f.type.startsWith('image/') || /\.(jpg|jpeg|png|webp|bmp|gif)$/i.test(f.name)
    );

    if (validImages.length === 0) {
      toast.error('Please select valid image files (JPG, PNG, WebP, etc.).');
      return;
    }

    const newItems: ImageItem[] = validImages.map(file => ({
      id: Math.random().toString(36).substring(7) + Date.now().toString(36),
      file,
      previewUrl: URL.createObjectURL(file),
      rotation: 0,
    }));

    setImages(prev => [...prev, ...newItems]);
    toast.success(`Added ${newItems.length} image${newItems.length > 1 ? 's' : ''}`);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files);
      e.target.value = '';
    }
  };

  const removeImage = (id: string) => {
    setImages(prev => {
      const item = prev.find(img => img.id === id);
      if (item) URL.revokeObjectURL(item.previewUrl);
      return prev.filter(img => img.id !== id);
    });
  };

  const rotateImage = (id: string) => {
    setImages(prev => prev.map(img => {
      if (img.id === id) {
        return { ...img, rotation: (img.rotation + 90) % 360 };
      }
      return img;
    }));
  };

  const moveImage = (index: number, direction: 'up' | 'down') => {
    setImages(prev => {
      const newItems = [...prev];
      const targetIndex = direction === 'up' ? index - 1 : index + 1;
      if (targetIndex < 0 || targetIndex >= newItems.length) return prev;
      const [moved] = newItems.splice(index, 1);
      newItems.splice(targetIndex, 0, moved);
      return newItems;
    });
  };

  const clearAll = () => {
    images.forEach(img => URL.revokeObjectURL(img.previewUrl));
    setImages([]);
    setResult(null);
  };

  /**
   * Helper: Takes an ImageItem, applies rotation, and returns JPEG or PNG bytes.
   */
  const processImageToBytes = async (item: ImageItem): Promise<{ bytes: Uint8Array; width: number; height: number; isJpg: boolean }> => {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        try {
          const rotationRad = (item.rotation * Math.PI) / 180;
          const isRotated90or270 = item.rotation === 90 || item.rotation === 270;

          const canvas = document.createElement('canvas');
          canvas.width = isRotated90or270 ? img.naturalHeight : img.naturalWidth;
          canvas.height = isRotated90or270 ? img.naturalWidth : img.naturalHeight;

          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas context unavailable');

          // Fill white background for transparent images if converting to JPG
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);

          ctx.save();
          ctx.translate(canvas.width / 2, canvas.height / 2);
          ctx.rotate(rotationRad);
          ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
          ctx.restore();

          const mimeType = quality === 'high' ? 'image/jpeg' : 'image/jpeg';
          const encoderQuality = quality === 'high' ? 0.95 : 0.75;

          canvas.toBlob(async (blob) => {
            if (!blob) {
              reject(new Error('Failed to encode image canvas'));
              return;
            }
            const arrayBuffer = await blob.arrayBuffer();
            resolve({
              bytes: new Uint8Array(arrayBuffer),
              width: canvas.width,
              height: canvas.height,
              isJpg: true
            });
          }, mimeType, encoderQuality);
        } catch (err) {
          reject(err);
        }
      };
      img.onerror = () => reject(new Error(`Failed to load image: ${item.file.name}`));
      img.src = item.previewUrl;
    });
  };

  const handleGeneratePdf = async () => {
    if (images.length === 0) {
      toast.error('Please upload at least one image.');
      return;
    }

    setIsProcessing(true);
    setProgress(0);
    setProgressLabel('Initializing PDF document...');
    startProcessing({
      tool: 'merge',
      title: `Converting ${images.length} Image(s) to PDF`,
      fileName: images[0]?.file.name,
      status: 'Encoding image buffers...',
      progress: 5,
    });

    try {
      const pdfDoc = await PDFDocument.create();

      // Page size presets in points (1 pt = 1/72 inch)
      const A4_PORTRAIT: [number, number] = [595.28, 841.89];
      const A4_LANDSCAPE: [number, number] = [841.89, 595.28];
      const LETTER_PORTRAIT: [number, number] = [612, 792];
      const LETTER_LANDSCAPE: [number, number] = [792, 612];

      const marginPoints = margin === 'none' ? 0 : margin === 'small' ? 20 : 40;

      for (let i = 0; i < images.length; i++) {
        const item = images[i];
        const pct = Math.round(((i + 1) / images.length) * 90);
        const statusMsg = `Processing image ${i + 1} of ${images.length} (${item.file.name})...`;
        setProgress(pct);
        setProgressLabel(statusMsg);
        updateProgress(pct, statusMsg);

        // Process image and apply rotation / compression
        const processed = await processImageToBytes(item);
        const embeddedImage = await pdfDoc.embedJpg(processed.bytes);

        let pageWidth = processed.width;
        let pageHeight = processed.height;

        if (pageSize === 'a4') {
          const isLandscape = orientation === 'landscape' || (orientation === 'auto' && processed.width > processed.height);
          [pageWidth, pageHeight] = isLandscape ? A4_LANDSCAPE : A4_PORTRAIT;
        } else if (pageSize === 'letter') {
          const isLandscape = orientation === 'landscape' || (orientation === 'auto' && processed.width > processed.height);
          [pageWidth, pageHeight] = isLandscape ? LETTER_LANDSCAPE : LETTER_PORTRAIT;
        } else {
          // 'fit': page size equals image dimensions + margins
          pageWidth = processed.width + marginPoints * 2;
          pageHeight = processed.height + marginPoints * 2;
        }

        const page = pdfDoc.addPage([pageWidth, pageHeight]);

        // Calculate available space inside margins
        const availableWidth = Math.max(10, pageWidth - marginPoints * 2);
        const availableHeight = Math.max(10, pageHeight - marginPoints * 2);

        // Compute aspect ratio scaling
        const imgRatio = processed.width / processed.height;
        const pageRatio = availableWidth / availableHeight;

        let drawWidth = availableWidth;
        let drawHeight = availableHeight;

        if (imgRatio > pageRatio) {
          // Image is wider than container
          drawWidth = availableWidth;
          drawHeight = availableWidth / imgRatio;
        } else {
          // Image is taller than container
          drawHeight = availableHeight;
          drawWidth = availableHeight * imgRatio;
        }

        // Center on page
        const drawX = marginPoints + (availableWidth - drawWidth) / 2;
        const drawY = marginPoints + (availableHeight - drawHeight) / 2;

        page.drawImage(embeddedImage, {
          x: drawX,
          y: drawY,
          width: drawWidth,
          height: drawHeight,
        });
      }

      setProgress(95);
      setProgressLabel('Generating final PDF bytes...');
      updateProgress(95, 'Generating final PDF bytes...');
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);

      const baseName = images.length === 1 
        ? images[0].file.name.replace(/\.[^/.]+$/, '') 
        : `images_merged_${images.length}`;
      const finalFileName = `${baseName}.pdf`;

      setResult({
        url,
        blob,
        name: finalFileName,
        pageCount: images.length,
      });

      await saveToHistory(finalFileName, blob, 'image_to_pdf');
      if (user) {
        logActivity(user.uid, 'image_to_pdf', { imageCount: images.length });
      }

      setProgress(100);
      setProgressLabel('Done!');
      finishProcessing('Images compiled into PDF!');
      toast.success('Images converted to PDF successfully!');
    } catch (err: any) {
      console.error('Error creating PDF from images:', err);
      toast.error('Failed to convert images to PDF. Please try again.');
      resetProcessing();
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!result) return;
    downloadFile(result.blob, result.name);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 md:py-20">
      <SEO 
        title={defaultTitle} 
        description="Convert JPG, PNG, and WebP images to a unified PDF document. Reorder, rotate, set margins, and download instantly." 
      />

      {/* Header */}
      <div className="text-center max-w-3xl mx-auto mb-10">
        <motion.div 
          initial={{ opacity: 0, scale: 0.8 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className="w-20 h-20 bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner"
        >
          <ImageIcon className="w-10 h-10" />
        </motion.div>
        <motion.h1 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          className="text-3xl md:text-5xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight mb-4"
        >
          {defaultTitle}
        </motion.h1>
        <motion.p 
          initial={{ opacity: 0, y: 20 }} 
          animate={{ opacity: 1, y: 0 }} 
          transition={{ delay: 0.1 }}
          className="text-slate-600 dark:text-slate-400 text-base md:text-lg"
        >
          Combine multiple JPG, PNG, or WebP images into a single high-quality PDF. Rearrange pages, rotate orientations, customize page sizes, and download seamlessly.
        </motion.p>
      </div>

      {!result ? (
        <div className="space-y-8">
          {/* Upload Zone */}
          {images.length === 0 ? (
            <div 
              onClick={() => fileInputRef.current?.click()}
              className="w-full max-w-2xl mx-auto border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/60 hover:bg-slate-50 dark:hover:bg-slate-800 hover:border-amber-500 dark:hover:border-amber-500 rounded-3xl p-10 md:p-16 flex flex-col items-center justify-center text-center cursor-pointer transition-all duration-300 group shadow-sm hover:shadow-md"
            >
              <input 
                type="file" 
                multiple 
                accept={allowedTypes} 
                className="hidden" 
                ref={fileInputRef} 
                onChange={handleFileChange}
              />
              <div className="w-20 h-20 bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-400 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
                <Upload className="w-10 h-10" />
              </div>
              <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">
                Select Images
              </h3>
              <p className="text-slate-500 dark:text-slate-400 text-sm md:text-base max-w-sm mb-4">
                Click to browse or drop JPG, PNG, WebP images here. You can select multiple images at once!
              </p>
              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
                <Sparkles className="w-3.5 h-3.5" /> High-speed client-side processing
              </span>
            </div>
          ) : (
            <div className="bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-8 border border-slate-200 dark:border-slate-700 shadow-sm space-y-8">
              
              {/* Top Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-700">
                <div>
                  <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                    <Layers className="w-5 h-5 text-amber-500" />
                    Selected Images ({images.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Use arrows to reorder or rotate button to adjust orientation.
                  </p>
                </div>

                <div className="flex items-center gap-3">
                  <input 
                    type="file" 
                    multiple 
                    accept={allowedTypes} 
                    className="hidden" 
                    ref={addMoreInputRef} 
                    onChange={handleFileChange}
                  />
                  <button 
                    onClick={() => addMoreInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-900/50 rounded-xl font-semibold text-sm transition-colors border border-amber-200 dark:border-amber-800"
                  >
                    <Plus className="w-4 h-4" /> Add More Images
                  </button>
                  <button 
                    onClick={clearAll}
                    className="px-4 py-2 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-xl transition-colors"
                  >
                    Clear All
                  </button>
                </div>
              </div>

              {/* Conversion Settings Panel */}
              <div className="bg-slate-50 dark:bg-slate-900/50 rounded-2xl p-5 border border-slate-200/80 dark:border-slate-700/60">
                <div className="flex items-center gap-2 mb-4 text-slate-800 dark:text-slate-200 font-bold text-sm">
                  <SlidersHorizontal className="w-4 h-4 text-amber-600" /> Page & PDF Settings
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                  {/* Page Size */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      Page Size
                    </label>
                    <select 
                      value={pageSize} 
                      onChange={(e) => setPageSize(e.target.value as any)}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    >
                      <option value="fit">Fit to Image Size</option>
                      <option value="a4">A4 (Standard)</option>
                      <option value="letter">US Letter</option>
                    </select>
                  </div>

                  {/* Orientation */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      Orientation
                    </label>
                    <select 
                      value={orientation} 
                      onChange={(e) => setOrientation(e.target.value as any)}
                      disabled={pageSize === 'fit'}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500 focus:outline-none disabled:opacity-50"
                    >
                      <option value="auto">Auto (Match Image)</option>
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </div>

                  {/* Margins */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      Margins
                    </label>
                    <select 
                      value={margin} 
                      onChange={(e) => setMargin(e.target.value as any)}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    >
                      <option value="none">No Margin (Border to Border)</option>
                      <option value="small">Small Margin</option>
                      <option value="big">Big Margin</option>
                    </select>
                  </div>

                  {/* Quality */}
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                      Quality
                    </label>
                    <select 
                      value={quality} 
                      onChange={(e) => setQuality(e.target.value as any)}
                      className="w-full bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-600 rounded-xl px-3 py-2 text-sm text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-amber-500 focus:outline-none"
                    >
                      <option value="high">High Quality (Original)</option>
                      <option value="medium">Optimized (Smaller Size)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Images Grid */}
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {images.map((item, index) => (
                  <motion.div 
                    key={item.id}
                    layout
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9 }}
                    className="group relative bg-slate-50 dark:bg-slate-900/60 rounded-2xl border border-slate-200 dark:border-slate-700/60 overflow-hidden flex flex-col p-2.5 shadow-sm hover:shadow-md transition-shadow"
                  >
                    {/* Badge */}
                    <div className="absolute top-3 left-3 z-10 bg-slate-900/70 backdrop-blur-md text-white font-bold text-xs px-2 py-0.5 rounded-md shadow">
                      #{index + 1}
                    </div>

                    {/* Image Preview */}
                    <div className="w-full h-36 bg-slate-200 dark:bg-slate-800 rounded-xl overflow-hidden flex items-center justify-center relative mb-2">
                      <img 
                        src={item.previewUrl} 
                        alt={item.file.name} 
                        style={{ transform: `rotate(${item.rotation}deg)` }}
                        className="w-full h-full object-contain transition-transform duration-200"
                      />
                    </div>

                    {/* Name and Info */}
                    <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate mb-1 title={item.file.name}">
                      {item.file.name}
                    </p>
                    <p className="text-[10px] text-slate-400 mb-2">
                      {(item.file.size / 1024).toFixed(1)} KB {item.rotation > 0 ? `• ${item.rotation}°` : ''}
                    </p>

                    {/* Actions */}
                    <div className="flex items-center justify-between gap-1 pt-2 border-t border-slate-200 dark:border-slate-700/60 mt-auto">
                      <div className="flex items-center gap-1">
                        <button 
                          onClick={() => moveImage(index, 'up')}
                          disabled={index === 0}
                          title="Move Left / Up"
                          className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 transition-colors"
                        >
                          <MoveUp className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={() => moveImage(index, 'down')}
                          disabled={index === images.length - 1}
                          title="Move Right / Down"
                          className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 transition-colors"
                        >
                          <MoveDown className="w-3.5 h-3.5" />
                        </button>
                        <button 
                          onClick={() => rotateImage(item.id)}
                          title="Rotate 90° Clockwise"
                          className="p-1 rounded-md text-amber-600 dark:text-amber-400 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors"
                        >
                          <RotateCw className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <button 
                        onClick={() => removeImage(item.id)}
                        title="Remove Image"
                        className="p-1 rounded-md text-red-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/40 transition-colors"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </motion.div>
                ))}
              </div>

              {/* Progress */}
              {isProcessing && (
                <div className="pt-4">
                  <ProgressBar progress={progress} label={progressLabel} />
                </div>
              )}

              {/* Convert Button */}
              <div className="pt-4">
                <button
                  onClick={handleGeneratePdf}
                  disabled={isProcessing || images.length === 0}
                  className="w-full flex items-center justify-center gap-2 py-4 bg-amber-600 hover:bg-amber-700 text-white rounded-2xl font-bold text-lg shadow-lg shadow-amber-600/20 transition-all disabled:opacity-70 cursor-pointer disabled:cursor-not-allowed"
                >
                  {isProcessing ? (
                    <><Loader2 className="w-6 h-6 animate-spin" /> Converting to PDF...</>
                  ) : (
                    <><FileText className="w-6 h-6" /> Convert {images.length} Image{images.length > 1 ? 's' : ''} to PDF</>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        /* Result Screen */
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }} 
          animate={{ opacity: 1, scale: 1 }} 
          className="bg-white dark:bg-slate-800 rounded-3xl p-8 border border-slate-200 dark:border-slate-700 shadow-sm max-w-xl mx-auto text-center"
        >
          <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6 shadow-inner">
            <CheckCircle2 className="w-10 h-10" />
          </div>

          <h2 className="text-2xl md:text-3xl font-bold text-slate-900 dark:text-slate-100 mb-2">
            PDF Created Successfully!
          </h2>
          <p className="text-slate-500 dark:text-slate-400 mb-6 text-sm md:text-base">
            Combined {result.pageCount} image{result.pageCount > 1 ? 's' : ''} into a high-quality PDF ({ (result.blob.size / 1024).toFixed(1) } KB).
          </p>

          {/* PDF Preview */}
          <div className="mb-6 flex justify-center border border-slate-200 dark:border-slate-700 rounded-2xl p-4 bg-slate-50 dark:bg-slate-900/50">
            <PDFPreview file={result.url} />
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-3 mb-4">
            <button
              onClick={handleDownload}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-6 bg-amber-600 hover:bg-amber-700 text-white rounded-xl font-bold shadow-md shadow-amber-600/20 transition-all cursor-pointer"
            >
              <Download className="w-5 h-5" /> Download PDF
            </button>
            <button
              onClick={() => sharePdf(result.url, result.name)}
              className="flex-1 flex items-center justify-center gap-2 py-3.5 px-6 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 rounded-xl font-bold transition-all cursor-pointer"
            >
              <Share2 className="w-5 h-5" /> Share PDF
            </button>
          </div>

          <button
            onClick={() => {
              clearAll();
            }}
            className="w-full py-3 text-sm font-semibold text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 transition-colors"
          >
            ← Convert More Images
          </button>
        </motion.div>
      )}
    </div>
  );
}
