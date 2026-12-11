import { useState, useEffect } from 'react';
import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { PDFPreview } from '../components/PDFPreview';
import { PDFDocument, StandardFonts, rgb, degrees } from 'pdf-lib';
import { Download, Loader2, Check, Share2, Droplets } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf, downloadFile, sanitizeWinAnsiText } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import { useProcessing } from '../contexts/ProcessingContext';
import { Image as ImageIcon, Type as TypeIcon } from 'lucide-react';

function parsePageRange(rangeStr: string, totalPages: number): number[] {
  if (!rangeStr || rangeStr.toLowerCase() === 'all') {
    return Array.from({ length: totalPages }, (_, i) => i);
  }
  const pages = new Set<number>();
  const parts = rangeStr.split(',');
  for (const part of parts) {
    if (part.includes('-')) {
      const [start, end] = part.split('-').map(Number);
      if (!isNaN(start) && !isNaN(end)) {
        for (let i = start; i <= end; i++) {
          if (i > 0 && i <= totalPages) pages.add(i - 1);
        }
      }
    } else {
      const num = Number(part);
      if (!isNaN(num) && num > 0 && num <= totalPages) {
        pages.add(num - 1);
      }
    }
  }
  return Array.from(pages);
}

export default function Watermark({ user }: { user: User | null }) {
  useEffect(() => {
    logToolAccess('watermark');
  }, []);

  const [file, setFile] = useState<File | null>(null);
  const [pageCount, setPageCount] = useState<number>(0);
  const [isProcessing, setIsProcessing] = useState(false);
  const [resultUrl, setResultUrl] = useState<string | null>(null);

  // Watermark Options
  const [watermarkType, setWatermarkType] = useState<'text' | 'image'>('text');
  const [text, setText] = useState('CONFIDENTIAL');
  const [logoFile, setLogoFile] = useState<File | null>(null);
  const [pagesInput, setPagesInput] = useState('all');
  const [position, setPosition] = useState<'center' | 'diagonal' | 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right'>('diagonal');
  const [opacity, setOpacity] = useState<number>(0.3);
  const [colorHex, setColorHex] = useState<string>('#000000');
  const [fontSize, setFontSize] = useState<number>(64);
  const [logoScale, setLogoScale] = useState<number>(0.35); // relative to page width
  const { startProcessing, updateProgress, finishProcessing, resetProcessing } = useProcessing();

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setResultUrl(null);
    },
    onSave: () => {
      if (resultUrl && file) {
        downloadFile(resultUrl, `watermarked_${file.name}`);
      } else if (file && !isProcessing && (watermarkType === 'text' ? text : logoFile)) {
        handleWatermark();
      }
    }
  });

  const handleFileSelect = async (selectedFile: File) => {
    setFile(selectedFile);
    setResultUrl(null);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      setPageCount(pdfDoc.getPageCount());
    } catch (err) {
      console.error(err);
      toast.error('Could not read PDF. Make sure it is not corrupted or password-encrypted.');
      setFile(null);
    }
  };

  const hexToRgbArray = (hex: string) => {
    const result = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
    return result ? {
      r: parseInt(result[1], 16) / 255,
      g: parseInt(result[2], 16) / 255,
      b: parseInt(result[3], 16) / 255
    } : { r: 0, g: 0, b: 0 };
  };

  const handleWatermark = async () => {
    if (!file) {
      toast.error("Please upload a PDF file first");
      return;
    }
    if (watermarkType === 'text' && !text.trim()) {
      toast.error("Please provide watermark text");
      return;
    }
    if (watermarkType === 'image' && !logoFile) {
      toast.error("Please select a watermark image or logo");
      return;
    }
    
    setIsProcessing(true);
    startProcessing({
      tool: 'watermark',
      title: watermarkType === 'image' ? 'Stamping Image Logo' : 'Applying Text Watermark',
      fileName: file.name,
      status: 'Loading PDF document...',
      progress: 10,
    });
    
    try {
      const arrayBuffer = await file.arrayBuffer();
      const pdfDoc = await PDFDocument.load(arrayBuffer, { ignoreEncryption: true });
      const pagesToWatermark = parsePageRange(pagesInput, pageCount);
      const pages = pdfDoc.getPages();

      // Handle Text Watermark Setup
      let font: any = null;
      let safeText = '';
      if (watermarkType === 'text') {
        font = await pdfDoc.embedFont(StandardFonts.HelveticaBold);
        safeText = sanitizeWinAnsiText(text.trim());
      }

      // Handle Image Watermark Setup
      let embeddedImage: any = null;
      if (watermarkType === 'image' && logoFile) {
        updateProgress(20, 'Embedding watermark image...');
        const imgBuffer = await logoFile.arrayBuffer();
        try {
          if (logoFile.type === 'image/jpeg' || /\.(jpg|jpeg)$/i.test(logoFile.name)) {
            embeddedImage = await pdfDoc.embedJpg(imgBuffer);
          } else if (logoFile.type === 'image/png' || /\.png$/i.test(logoFile.name)) {
            embeddedImage = await pdfDoc.embedPng(imgBuffer);
          }
        } catch {
          // Canvas conversion fallback for WebP, SVG, or CMYK images
          const objectUrl = URL.createObjectURL(logoFile);
          const img = new Image();
          await new Promise((res, rej) => {
            img.onload = res;
            img.onerror = rej;
            img.src = objectUrl;
          });
          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth || 400;
          canvas.height = img.naturalHeight || 400;
          const ctx = canvas.getContext('2d');
          if (ctx) {
            ctx.drawImage(img, 0, 0);
            const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/png'));
            if (blob) {
              const buf = await blob.arrayBuffer();
              embeddedImage = await pdfDoc.embedPng(buf);
            }
          }
          URL.revokeObjectURL(objectUrl);
        }
      }

      const { r, g, b } = hexToRgbArray(colorHex);
      const color = rgb(r, g, b);

      for (let i = 0; i < pagesToWatermark.length; i++) {
        const pageIndex = pagesToWatermark[i];
        const pct = Math.round(25 + (i / pagesToWatermark.length) * 65);
        updateProgress(pct, `Applying watermark to page ${pageIndex + 1} of ${pages.length}...`);
        
        if (pageIndex >= pages.length) continue;
        const page = pages[pageIndex];
        const { width, height } = page.getSize();
        const padding = 36;

        if (watermarkType === 'text') {
          let textWidth = 0;
          try {
            textWidth = font.widthOfTextAtSize(safeText, fontSize);
          } catch {
            textWidth = safeText.length * (fontSize * 0.6);
          }
          const textHeight = font.heightAtSize(fontSize);
          
          let x = 0;
          let y = 0;
          let rotateAngle = 0;

          switch (position) {
            case 'top-left':
              x = padding; y = height - textHeight - padding; break;
            case 'top-right':
              x = width - textWidth - padding; y = height - textHeight - padding; break;
            case 'bottom-left':
              x = padding; y = padding; break;
            case 'bottom-right':
              x = width - textWidth - padding; y = padding; break;
            case 'center':
              x = (width - textWidth) / 2; y = (height - textHeight) / 2; break;
            case 'diagonal':
              const angleRadians = Math.atan2(height, width);
              rotateAngle = angleRadians * (180 / Math.PI);
              x = width / 2 - (Math.cos(angleRadians) * textWidth) / 2 + (Math.sin(angleRadians) * textHeight) / 2;
              y = height / 2 - (Math.sin(angleRadians) * textWidth) / 2 - (Math.cos(angleRadians) * textHeight) / 2;
              break;
          }

          page.drawText(safeText, {
            x,
            y,
            size: fontSize,
            font,
            color,
            opacity,
            rotate: degrees(rotateAngle),
          });
        } else if (embeddedImage) {
          const targetWidth = width * logoScale;
          const imgAspect = embeddedImage.height / embeddedImage.width;
          const targetHeight = targetWidth * imgAspect;

          let x = (width - targetWidth) / 2;
          let y = (height - targetHeight) / 2;
          let rotateAngle = 0;

          switch (position) {
            case 'top-left':
              x = padding; y = height - targetHeight - padding; break;
            case 'top-right':
              x = width - targetWidth - padding; y = height - targetHeight - padding; break;
            case 'bottom-left':
              x = padding; y = padding; break;
            case 'bottom-right':
              x = width - targetWidth - padding; y = padding; break;
            case 'center':
              x = (width - targetWidth) / 2; y = (height - targetHeight) / 2; break;
            case 'diagonal':
              const angleRadians = Math.atan2(height, width);
              rotateAngle = angleRadians * (180 / Math.PI);
              break;
          }

          page.drawImage(embeddedImage, {
            x,
            y,
            width: targetWidth,
            height: targetHeight,
            opacity,
            rotate: degrees(rotateAngle),
          });
        }
      }

      updateProgress(95, 'Writing watermarked PDF...');
      const pdfBytes = await pdfDoc.save();
      const blob = new Blob([pdfBytes], { type: 'application/pdf' });
      const url = URL.createObjectURL(blob);
      setResultUrl(url);
      
      await saveToHistory(`watermarked_${file.name}`, blob, "Watermark PDF");
      finishProcessing('Watermark applied successfully!');

      if (user) {
        await logActivity(user.uid, 'watermark_pdf', {
          originalName: file.name,
          pagesWatermarked: pagesToWatermark.length,
          position,
          type: watermarkType
        });
      }
      
      toast.success("Watermark added successfully!");
    } catch (error) {
      console.error(error);
      toast.error("Failed to add watermark. Make sure the PDF is not password-protected.");
      resetProcessing();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-8">
      <SEO 
        title="Add Watermark to PDF - PDF AI"
        description="Add custom text watermarks to your PDF. Choose position, opacity, and specific pages."
      />

      <div className="text-center space-y-4">
        <div className="inline-flex items-center justify-center p-3 bg-blue-50 dark:bg-blue-900/30 rounded-2xl mb-2">
          <Droplets className="w-8 h-8 text-blue-600 dark:text-blue-400" />
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white">
          Add Watermark to PDF
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto">
          Stamp a custom text watermark onto your PDF. Perfect for marking documents as confidential or adding your brand.
        </p>
      </div>

      {!file ? (
        <FileUploader 
          onFileSelect={handleFileSelect}
          accept=".pdf"
          title="Upload PDF"
          subtitle="to add a watermark"
        />
      ) : !resultUrl ? (
        <motion.div 
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-slate-800 rounded-3xl p-6 md:p-10 shadow-sm border border-slate-200 dark:border-slate-700"
        >
          <div className="mb-6 w-full max-w-md mx-auto flex justify-center">
            <PDFPreview file={file} />
          </div>
          <div className="mb-8 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-100 dark:border-slate-700/50 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-lg">
                <Droplets className="w-5 h-5" />
              </div>
              <div>
                <p className="font-medium text-slate-900 dark:text-slate-100">{file.name}</p>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  {pageCount} page{pageCount !== 1 ? 's' : ''} • {(file.size / 1024 / 1024).toFixed(2)} MB
                </p>
              </div>
            </div>
            <button
              onClick={() => setFile(null)}
              className="text-sm font-medium text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200"
            >
              Change file
            </button>
          </div>

          {/* Watermark Type Selector */}
          <div className="flex items-center gap-2 p-1.5 bg-slate-100 dark:bg-slate-900 rounded-xl mb-6 max-w-sm">
            <button
              onClick={() => setWatermarkType('text')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                watermarkType === 'text'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <TypeIcon className="w-4 h-4" /> Text Watermark
            </button>
            <button
              onClick={() => setWatermarkType('image')}
              className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 text-sm font-semibold rounded-lg transition-all cursor-pointer ${
                watermarkType === 'image'
                  ? 'bg-white dark:bg-slate-800 text-blue-600 dark:text-blue-400 shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-200'
              }`}
            >
              <ImageIcon className="w-4 h-4" /> Logo / Image Stamp
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-8 mb-8">
            <div className="space-y-6">
              {watermarkType === 'text' ? (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Watermark Text
                  </label>
                  <textarea
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    rows={3}
                    placeholder="E.g. CONFIDENTIAL or OFFICIAL COPY"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Stamp Logo or Image (PNG, JPG, SVG)
                  </label>
                  <input
                    type="file"
                    accept="image/*"
                    onChange={(e) => {
                      if (e.target.files && e.target.files[0]) {
                        setLogoFile(e.target.files[0]);
                      }
                    }}
                    className="w-full p-2.5 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 text-sm file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 cursor-pointer"
                  />
                  {logoFile && (
                    <p className="text-xs text-blue-600 dark:text-blue-400 mt-2 font-medium">
                      Selected: {logoFile.name} ({(logoFile.size / 1024).toFixed(1)} KB)
                    </p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Pages to Watermark
                </label>
                <input
                  type="text"
                  value={pagesInput}
                  onChange={(e) => setPagesInput(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                  placeholder="e.g., all, 1, 3-5"
                />
                <p className="text-xs text-slate-500 mt-1">Type 'all' or specific pages like '1, 3-5, 10'</p>
              </div>
            </div>

            <div className="space-y-6">
              <div>
                <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                  Position
                </label>
                <select
                  value={position}
                  onChange={(e) => setPosition(e.target.value as any)}
                  className="w-full p-3 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                >
                  <option value="diagonal">Diagonal (Center Angle)</option>
                  <option value="center">Center</option>
                  <option value="top-left">Top Left</option>
                  <option value="top-right">Top Right</option>
                  <option value="bottom-left">Bottom Left</option>
                  <option value="bottom-right">Bottom Right</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Opacity ({Math.round(opacity * 100)}%)
                  </label>
                  <input
                    type="range"
                    min="0.05"
                    max="1"
                    step="0.05"
                    value={opacity}
                    onChange={(e) => setOpacity(parseFloat(e.target.value))}
                    className="w-full accent-blue-600 cursor-pointer"
                  />
                </div>
                {watermarkType === 'text' ? (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                      Font Size ({fontSize}pt)
                    </label>
                    <input
                      type="number"
                      min="10"
                      max="200"
                      value={fontSize}
                      onChange={(e) => setFontSize(parseInt(e.target.value) || 64)}
                      className="w-full p-2 rounded-xl border border-slate-200 dark:border-slate-700 dark:bg-slate-900 focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500"
                    />
                  </div>
                ) : (
                  <div>
                    <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                      Logo Scale ({Math.round(logoScale * 100)}%)
                    </label>
                    <input
                      type="range"
                      min="0.1"
                      max="0.8"
                      step="0.05"
                      value={logoScale}
                      onChange={(e) => setLogoScale(parseFloat(e.target.value))}
                      className="w-full accent-blue-600 cursor-pointer"
                    />
                  </div>
                )}
              </div>

              {watermarkType === 'text' && (
                <div>
                  <label className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Color
                  </label>
                  <div className="flex items-center gap-3">
                    <input
                      type="color"
                      value={colorHex}
                      onChange={(e) => setColorHex(e.target.value)}
                      className="h-10 w-20 rounded cursor-pointer border border-slate-200 dark:border-slate-700"
                    />
                    <span className="text-sm text-slate-600 dark:text-slate-400 font-mono uppercase">
                      {colorHex}
                    </span>
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            onClick={handleWatermark}
            disabled={isProcessing || (watermarkType === 'text' ? !text.trim() : !logoFile)}
            className="w-full flex justify-center items-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold text-lg transition-all disabled:opacity-70 cursor-pointer shadow-sm"
          >
            {isProcessing ? (
              <><Loader2 className="w-5 h-5 animate-spin" /> Applying Watermark...</>
            ) : (
              <><Droplets className="w-5 h-5" /> {watermarkType === 'image' ? 'Apply Logo Watermark' : 'Apply Text Watermark'}</>
            )}
          </button>
        </motion.div>
      ) : (
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="bg-white dark:bg-slate-800 rounded-3xl p-8 md:p-12 shadow-sm border border-slate-200 dark:border-slate-700 text-center"
        >
          <div className="w-20 h-20 bg-green-100 dark:bg-green-900/30 rounded-full flex items-center justify-center mx-auto mb-6">
            <Check className="w-10 h-10 text-green-600 dark:text-green-400" />
          </div>
          <h2 className="text-3xl font-bold text-slate-900 dark:text-white mb-4">Watermark Added Successfully!</h2>
          <p className="text-slate-600 dark:text-slate-400 mb-8 max-w-md mx-auto">
            Your file is ready to download.
          </p>
          
          <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
            <button
              onClick={() => downloadFile(resultUrl, `watermarked_${file.name}`)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-bold transition-all shadow-lg shadow-blue-500/25 cursor-pointer"
            >
              <Download className="w-5 h-5" />
              Download PDF
            </button>
            <button
              onClick={() => sharePdf(resultUrl, `watermarked_${file.name}`)}
              className="w-full sm:w-auto flex items-center justify-center gap-2 px-8 py-4 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-bold transition-all border border-slate-200 dark:border-slate-700"
            >
              <Share2 className="w-5 h-5" />
              Share Link
            </button>
          </div>

          <button
            onClick={() => {
              setFile(null);
              setResultUrl(null);
            }}
            className="mt-8 text-slate-500 hover:text-slate-700 dark:text-slate-400 dark:hover:text-slate-200 font-medium transition-colors"
          >
            Process another file
          </button>
        </motion.div>
      )}
    </div>
  );
}
