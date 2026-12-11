import mammoth from 'mammoth';
import { PDFDocument, rgb, StandardFonts, degrees } from 'pdf-lib';
import { sanitizeWinAnsiText } from './utils';

export interface WordConversionOptions {
  margin?: 'tight' | 'normal' | 'wide';
  pageSize?: 'A4' | 'Letter';
  orientation?: 'portrait' | 'landscape';
  fontSize?: number; // base font size in pt (default 12)
  watermarkText?: string;
  watermarkOpacity?: number;
  password?: string;
  addPageNumbers?: boolean;
}

export interface WordConversionResult {
  pdfBlob: Blob;
  pdfUrl: string;
  htmlPreview: string;
  pageCount: number;
  title: string;
}

/**
 * High-performance client-side Word (.docx/.doc) to PDF conversion engine.
 * Renders document HTML with full Unicode support (Devanagari/Hindi, Cyrillic, CJK, Emojis)
 * and overlays page numbers, watermarks, and encryption.
 */
export async function convertWordToPdf(
  file: File,
  options: WordConversionOptions = {},
  onProgress?: (progress: number, step: string) => void
): Promise<WordConversionResult> {
  onProgress?.(10, 'Reading Word file...');
  const arrayBuffer = await file.arrayBuffer();

  onProgress?.(30, 'Extracting document text & styles...');
  let htmlContent = '';
  let rawText = '';

  try {
    const mammothResult = await mammoth.convertToHtml({ arrayBuffer });
    htmlContent = mammothResult.value || '';
  } catch (e) {
    console.warn('Mammoth HTML extraction warning:', e);
  }

  try {
    const rawRes = await mammoth.extractRawText({ arrayBuffer });
    rawText = rawRes.value || '';
  } catch (e) {
    console.warn('Mammoth text extraction warning:', e);
  }

  // If HTML is empty, convert raw text lines into HTML paragraphs
  if (!htmlContent.trim() && rawText.trim()) {
    htmlContent = rawText
      .split(/\n\s*\n/)
      .map(p => `<p>${escapeHtml(p.trim())}</p>`)
      .join('');
  }

  if (!htmlContent.trim()) {
    htmlContent = '<p>(Document contains no extractable text)</p>';
  }

  onProgress?.(50, 'Configuring PDF layout & typography...');

  let finalPdfBlob: Blob | null = null;
  let pageCount = 1;

  // Attempt 0: High-Fidelity Server-side LibreOffice Conversion Bridge
  try {
    onProgress?.(20, 'Connecting to LibreOffice server conversion bridge...');
    const base64Data = arrayBufferToBase64(arrayBuffer);
    const serverRes = await fetch('/api/convert/word-to-pdf', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileData: base64Data, filename: file.name }),
    });

    if (serverRes.ok) {
      const json = await serverRes.json();
      if (json.success && json.pdfBase64) {
        onProgress?.(80, 'LibreOffice server conversion completed successfully!');
        const binaryStr = atob(json.pdfBase64);
        const len = binaryStr.length;
        const bytes = new Uint8Array(len);
        for (let i = 0; i < len; i++) {
          bytes[i] = binaryStr.charCodeAt(i);
        }
        finalPdfBlob = new Blob([bytes.buffer], { type: 'application/pdf' });
      }
    }
  } catch (serverErr) {
    console.warn('Server LibreOffice bridge notice, switching to client rendering engine:', serverErr);
  }

  // Attempt 1: High-Fidelity DOM -> html2pdf (Canvas screenshot rendering)
  try {
    onProgress?.(65, 'Rendering high-fidelity document pages...');
    
    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '0px';
    container.style.top = '0px';
    container.style.width = options.orientation === 'landscape' ? '1056px' : '816px';
    container.style.padding = options.margin === 'tight' ? '32px' : options.margin === 'wide' ? '72px' : '48px';
    container.style.boxSizing = 'border-box';
    container.style.fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif';
    container.style.fontSize = `${options.fontSize || 12}pt`;
    container.style.lineHeight = '1.6';
    container.style.color = '#0f172a';
    container.style.backgroundColor = '#ffffff';
    container.style.zIndex = '-99999';
    container.style.opacity = '1';
    container.style.visibility = 'visible';
    container.style.pointerEvents = 'none';
    container.innerHTML = htmlContent;

    // Styling for elements inside mammoth output
    const styleEl = document.createElement('style');
    styleEl.textContent = `
      table { border-collapse: collapse; width: 100%; margin: 16px 0; font-size: 0.95em; }
      td, th { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
      th { background-color: #f1f5f9; font-weight: 600; color: #1e293b; }
      h1, h2, h3, h4, h5, h6 { color: #0f172a; margin-top: 20px; margin-bottom: 10px; font-weight: 700; line-height: 1.3; }
      h1 { font-size: 1.8em; } h2 { font-size: 1.5em; } h3 { font-size: 1.25em; }
      p { margin-bottom: 12px; word-break: break-word; color: #1e293b; }
      img { max-width: 100%; height: auto; display: block; margin: 12px 0; }
      ul, ol { padding-left: 24px; margin-bottom: 12px; }
      li { margin-bottom: 4px; }
      blockquote { border-left: 4px solid #3b82f6; padding-left: 16px; color: #475569; margin: 16px 0; }
    `;
    container.appendChild(styleEl);
    document.body.appendChild(container);

    // Wait 100ms for browser DOM rendering
    await new Promise(r => setTimeout(r, 100));

    const pdfFormat = options.pageSize === 'Letter' ? 'letter' : 'a4';
    const pdfOrientation: 'portrait' | 'landscape' = options.orientation === 'landscape' ? 'landscape' : 'portrait';
    const marginMm = options.margin === 'tight' ? 8 : options.margin === 'wide' ? 22 : 14;

    const opt = {
      margin: marginMm,
      filename: file.name.replace(/\.(docx|doc)$/i, '.pdf'),
      image: { type: 'jpeg' as const, quality: 0.98 },
      html2canvas: {
        scale: 2,
        useCORS: true,
        allowTaint: true,
        logging: false,
        scrollX: 0,
        scrollY: 0,
        windowWidth: options.orientation === 'landscape' ? 1056 : 816,
      },
      jsPDF: { unit: 'mm', format: pdfFormat, orientation: pdfOrientation, compress: true }
    };

    const html2pdfModule = await import('html2pdf.js');
    const html2pdfFn = (html2pdfModule as any).default || html2pdfModule;

    finalPdfBlob = await html2pdfFn().set(opt).from(container).output('blob');
    if (document.body.contains(container)) {
      document.body.removeChild(container);
    }

  } catch (renderErr) {
    console.warn('HTML2PDF DOM render notice, switching to Canvas engine:', renderErr);
  }

  // Attempt 2: High-Resolution Canvas Fallback (Guarantees Devanagari/Hindi rendering)
  if (!finalPdfBlob || finalPdfBlob.size < 100) {
    onProgress?.(75, 'Rendering Canvas PDF fallback (Unicode support)...');
    finalPdfBlob = await renderCanvasPdfFallback(rawText || htmlContent.replace(/<[^>]+>/g, ' '), options);
  }

  // Post-processing: Page numbers, Watermarks, Password
  onProgress?.(85, 'Applying page overlays & metadata...');
  try {
    const pdfDoc = await PDFDocument.load(await finalPdfBlob.arrayBuffer());
    pageCount = pdfDoc.getPageCount();

    const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
    const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

    const pages = pdfDoc.getPages();
    pages.forEach((page, index) => {
      const { width, height } = page.getSize();
      const marginPt = options.margin === 'tight' ? 20 : options.margin === 'wide' ? 50 : 36;

      // Page numbers
      if (options.addPageNumbers !== false) {
        const pageStr = sanitizeWinAnsiText(`Page ${index + 1} of ${pages.length}`);
        const textWidth = fontRegular.widthOfTextAtSize(pageStr, 9);
        page.drawText(pageStr, {
          x: width - marginPt - textWidth,
          y: marginPt / 2,
          size: 9,
          font: fontRegular,
          color: rgb(0.4, 0.4, 0.4),
        });
      }

      // Watermark
      if (options.watermarkText && options.watermarkText.trim().length > 0) {
        const wmText = sanitizeWinAnsiText(options.watermarkText.trim());
        const wmSize = Math.min(width, height) / 10;
        const opacity = options.watermarkOpacity ?? 0.15;
        page.drawText(wmText, {
          x: width / 4,
          y: height / 2,
          size: wmSize,
          font: fontBold,
          color: rgb(0.5, 0.5, 0.5),
          opacity: opacity,
          rotate: degrees(45),
        });
      }
    });

    if (options.password && options.password.trim().length > 0) {
      if (typeof (pdfDoc as any).encrypt === 'function') {
        (pdfDoc as any).encrypt({
          userPassword: options.password,
          ownerPassword: options.password,
        });
      }
    }

    const modifiedBytes = await pdfDoc.save();
    finalPdfBlob = new Blob([modifiedBytes], { type: 'application/pdf' });
  } catch (postErr) {
    console.warn('PDF post-processing notice:', postErr);
  }

  const pdfUrl = URL.createObjectURL(finalPdfBlob);
  onProgress?.(100, 'Conversion Complete!');

  return {
    pdfBlob: finalPdfBlob,
    pdfUrl,
    htmlPreview: htmlContent,
    pageCount,
    title: file.name.replace(/\.(docx|doc)$/i, '.pdf'),
  };
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Universal Canvas 2D fallback renderer for full Unicode & Devanagari/Hindi support.
 */
async function renderCanvasPdfFallback(
  text: string,
  options: WordConversionOptions
): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  
  const isLandscape = options.orientation === 'landscape';
  const canvasWidth = isLandscape ? 1754 : 1240;
  const canvasHeight = isLandscape ? 1240 : 1754;
  const margin = 80;
  const printableWidth = canvasWidth - margin * 2;
  const fontSize = Math.round((options.fontSize || 12) * 1.8);
  const lineHeight = Math.round(fontSize * 1.5);

  const paragraphs = text.split(/\n+/).filter(p => p.trim().length > 0);
  const formattedLines: string[] = [];

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  const fontStyle = `${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif`;
  mCtx.font = fontStyle;

  for (const p of paragraphs) {
    const words = p.split(' ');
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      const metrics = mCtx.measureText(testLine);
      if (metrics.width <= printableWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) formattedLines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) formattedLines.push(currentLine);
    formattedLines.push(''); // Gap between paragraphs
  }

  if (formattedLines.length === 0) {
    formattedLines.push('(Empty Document)');
  }

  const linesPerPage = Math.max(1, Math.floor((canvasHeight - margin * 2) / lineHeight));
  const totalPages = Math.ceil(formattedLines.length / linesPerPage);

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvasWidth;
    pageCanvas.height = canvasHeight;
    const ctx = pageCanvas.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    ctx.fillStyle = '#0f172a';
    ctx.font = fontStyle;
    ctx.textBaseline = 'top';

    const pageLines = formattedLines.slice(pageIdx * linesPerPage, (pageIdx + 1) * linesPerPage);
    let y = margin;

    for (const line of pageLines) {
      if (line) {
        ctx.fillText(line, margin, y);
      }
      y += lineHeight;
    }

    const imgBlob = await new Promise<Blob>(resolve => pageCanvas.toBlob(b => resolve(b!), 'image/jpeg', 0.95));
    const imgBuffer = await imgBlob.arrayBuffer();
    const embeddedImg = await pdfDoc.embedJpg(imgBuffer);

    const pdfWidth = isLandscape ? 841.89 : 595.28;
    const pdfHeight = isLandscape ? 595.28 : 841.89;
    const page = pdfDoc.addPage([pdfWidth, pdfHeight]);
    page.drawImage(embeddedImg, { x: 0, y: 0, width: pdfWidth, height: pdfHeight });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}
