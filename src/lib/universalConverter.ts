import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import * as XLSX from 'xlsx';
import { marked } from 'marked';
import mammoth from 'mammoth';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import PptxGenJS from 'pptxgenjs';
import Papa from 'papaparse';
import { convertWordToPdf } from './wordConverter';
import { convertWordToVideo } from './wordToVideo';
import { convertPdfToMarkdown } from './pdfToMarkdown';
import {
  FORMAT_BY_EXT,
  ServerCapabilities,
  SignatureDetectionResult,
  fetchServerCapabilities,
  getConversionCompatibility,
} from './formatDirectory';

// Configure PDF.js worker
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface TargetFormat {
  id: string;
  ext: string;
  label: string;
  mime: string;
  category: 'document' | 'image' | 'data' | 'code';
}

export interface ConversionOptions {
  quality?: number; // 0.1 to 1.0
  maxWidth?: number;
  rotation?: number; // 0, 90, 180, 270
  grayscale?: boolean;
}

export interface DetectedFile {
  id: string;
  file: File;
  name: string;
  baseName: string;
  ext: string;
  declaredExt?: string;
  size: number;
  category: string;
  targetFormat: string;
  status: 'idle' | 'converting' | 'success' | 'error';
  progress: number;
  progressStep: string;
  previewUrl?: string;
  resultBlob?: Blob;
  resultUrl?: string;
  resultName?: string;
  errorMessage?: string;
  detection?: SignatureDetectionResult;
  engineUsed?: string;
}

export const ALL_TARGET_FORMATS: Record<string, TargetFormat> = {
  pdf: { id: 'pdf', ext: 'pdf', label: 'PDF Document (.pdf)', mime: 'application/pdf', category: 'document' },
  docx: { id: 'docx', ext: 'docx', label: 'Word Document (.docx)', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', category: 'document' },
  xlsx: { id: 'xlsx', ext: 'xlsx', label: 'Excel Spreadsheet (.xlsx)', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', category: 'data' },
  csv: { id: 'csv', ext: 'csv', label: 'Comma-Separated Values (.csv)', mime: 'text/csv', category: 'data' },
  tsv: { id: 'tsv', ext: 'tsv', label: 'Tab-Separated Values (.tsv)', mime: 'text/tab-separated-values', category: 'data' },
  json: { id: 'json', ext: 'json', label: 'Structured JSON (.json)', mime: 'application/json', category: 'data' },
  yaml: { id: 'yaml', ext: 'yaml', label: 'YAML Data (.yaml)', mime: 'application/x-yaml', category: 'data' },
  yml: { id: 'yml', ext: 'yml', label: 'YML Data (.yml)', mime: 'application/x-yaml', category: 'data' },
  xml: { id: 'xml', ext: 'xml', label: 'XML Document (.xml)', mime: 'application/xml', category: 'data' },
  toml: { id: 'toml', ext: 'toml', label: 'TOML Config (.toml)', mime: 'application/toml', category: 'data' },
  ini: { id: 'ini', ext: 'ini', label: 'INI Config (.ini)', mime: 'text/plain', category: 'data' },
  sql: { id: 'sql', ext: 'sql', label: 'SQL Script (.sql)', mime: 'application/sql', category: 'code' },
  txt: { id: 'txt', ext: 'txt', label: 'Plain Text (.txt)', mime: 'text/plain', category: 'document' },
  md: { id: 'md', ext: 'md', label: 'Markdown Document (.md)', mime: 'text/markdown', category: 'document' },
  html: { id: 'html', ext: 'html', label: 'HTML Web Page (.html)', mime: 'text/html', category: 'code' },
  htm: { id: 'htm', ext: 'htm', label: 'HTM Web Page (.htm)', mime: 'text/html', category: 'code' },
  png: { id: 'png', ext: 'png', label: 'PNG Image (.png)', mime: 'image/png', category: 'image' },
  jpg: { id: 'jpg', ext: 'jpg', label: 'JPG Image (.jpg)', mime: 'image/jpeg', category: 'image' },
  jpeg: { id: 'jpeg', ext: 'jpeg', label: 'JPEG Image (.jpeg)', mime: 'image/jpeg', category: 'image' },
  webp: { id: 'webp', ext: 'webp', label: 'WebP Image (.webp)', mime: 'image/webp', category: 'image' },
  bmp: { id: 'bmp', ext: 'bmp', label: 'BMP Image (.bmp)', mime: 'image/bmp', category: 'image' },
  ico: { id: 'ico', ext: 'ico', label: 'Windows Icon (.ico)', mime: 'image/x-icon', category: 'image' },
  svg: { id: 'svg', ext: 'svg', label: 'SVG Vector (.svg)', mime: 'image/svg+xml', category: 'image' },
  pptx: { id: 'pptx', ext: 'pptx', label: 'PowerPoint (.pptx)', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', category: 'document' },
  webm: { id: 'webm', ext: 'webm', label: 'Video Scene Presentation (.webm)', mime: 'video/webm', category: 'document' },
  zip: { id: 'zip', ext: 'zip', label: 'ZIP Archive (.zip)', mime: 'application/zip', category: 'data' },
  js: { id: 'js', ext: 'js', label: 'JavaScript Module (.js)', mime: 'text/javascript', category: 'code' },
  py: { id: 'py', ext: 'py', label: 'Python Script (.py)', mime: 'text/x-python', category: 'code' },
};

/**
 * Detects file category and clean extension (synchronous legacy helper preserved for backwards compatibility)
 */
export function detectFileInfo(file: File): { ext: string; baseName: string; category: string } {
  const parts = file.name.split('.');
  const ext = (parts.length > 1 ? parts.pop() || '' : '').toLowerCase();
  const baseName = parts.join('.') || 'document';

  let category = 'other';
  if (ext === 'pdf') category = 'pdf';
  else if (['docx', 'doc'].includes(ext)) category = 'word';
  else if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv'].includes(ext)) category = 'excel';
  else if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg', 'tiff', 'tif', 'ico', 'avif', 'heic', 'heif', 'psd', 'tga', 'jp2', 'dds'].includes(ext)) category = 'image';
  else if (['md', 'markdown'].includes(ext)) category = 'markdown';
  else if (['txt', 'log', 'rtf'].includes(ext)) category = 'text';
  else if (['json', 'yaml', 'yml', 'xml', 'toml', 'ini'].includes(ext)) category = 'json';
  else if (['html', 'htm'].includes(ext)) category = 'html';
  else if (['pptx', 'ppt', 'ppsx'].includes(ext)) category = 'ppt';
  else if (['mp3', 'wav', 'aac', 'flac', 'ogg', 'opus', 'm4a', 'wma', 'aiff', 'ac3'].includes(ext)) category = 'audio';
  else if (['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'mpeg', 'mpg', '3gp', 'm4v', 'ts', 'mts', 'vob'].includes(ext)) category = 'video';
  else if (['zip'].includes(ext)) category = 'archive';

  return { ext, baseName, category };
}

/**
 * Returns compatible target conversion options for a given input file extension (preserved export)
 */
export function getCompatibleTargets(inputExt: string): TargetFormat[] {
  const ext = inputExt.toLowerCase();

  if (ext === 'pdf') {
    return [
      ALL_TARGET_FORMATS.docx,
      ALL_TARGET_FORMATS.png,
      ALL_TARGET_FORMATS.jpg,
      ALL_TARGET_FORMATS.webp,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.xlsx,
      ALL_TARGET_FORMATS.csv,
      ALL_TARGET_FORMATS.md,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.pptx,
      ALL_TARGET_FORMATS.svg,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['docx', 'doc'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.webm,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.md,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.png,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.xlsx,
      ALL_TARGET_FORMATS.csv,
      ALL_TARGET_FORMATS.tsv,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.yaml,
      ALL_TARGET_FORMATS.xml,
      ALL_TARGET_FORMATS.sql,
      ALL_TARGET_FORMATS.md,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'gif'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.png,
      ALL_TARGET_FORMATS.jpg,
      ALL_TARGET_FORMATS.webp,
      ALL_TARGET_FORMATS.bmp,
      ALL_TARGET_FORMATS.ico,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['md', 'markdown'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.docx,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.js,
      ALL_TARGET_FORMATS.py,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['txt', 'log', 'rtf'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.docx,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.md,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['json', 'yaml', 'yml', 'xml', 'toml', 'ini'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.yaml,
      ALL_TARGET_FORMATS.xml,
      ALL_TARGET_FORMATS.toml,
      ALL_TARGET_FORMATS.ini,
      ALL_TARGET_FORMATS.csv,
      ALL_TARGET_FORMATS.tsv,
      ALL_TARGET_FORMATS.xlsx,
      ALL_TARGET_FORMATS.sql,
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['html', 'htm'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.docx,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.md,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  if (['pptx', 'ppt', 'ppsx'].includes(ext)) {
    return [
      ALL_TARGET_FORMATS.pdf,
      ALL_TARGET_FORMATS.txt,
      ALL_TARGET_FORMATS.md,
      ALL_TARGET_FORMATS.html,
      ALL_TARGET_FORMATS.json,
      ALL_TARGET_FORMATS.zip,
    ];
  }

  return [
    ALL_TARGET_FORMATS.pdf,
    ALL_TARGET_FORMATS.txt,
    ALL_TARGET_FORMATS.html,
    ALL_TARGET_FORMATS.json,
    ALL_TARGET_FORMATS.zip,
  ];
}

/**
 * Returns default target format for a given input file
 */
export function getDefaultTarget(inputExt: string): string {
  const ext = inputExt.toLowerCase();
  if (ext === 'pdf') return 'docx';
  if (['docx', 'doc'].includes(ext)) return 'pdf';
  if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv'].includes(ext)) return 'pdf';
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'gif'].includes(ext)) return 'pdf';
  if (['md', 'markdown'].includes(ext)) return 'pdf';
  if (['txt', 'log', 'rtf'].includes(ext)) return 'pdf';
  if (ext === 'json') return 'yaml';
  if (['yaml', 'yml', 'toml', 'ini', 'xml'].includes(ext)) return 'json';
  if (['html', 'htm'].includes(ext)) return 'pdf';
  if (['pptx', 'ppt', 'ppsx'].includes(ext)) return 'pdf';
  if (['mp3', 'flac', 'ogg', 'opus', 'aac', 'm4a', 'wma', 'aiff', 'ac3'].includes(ext)) return 'wav';
  if (ext === 'wav') return 'mp3';
  if (['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'mpeg', 'mpg', '3gp', 'm4v', 'ts', 'mts', 'vob'].includes(ext)) return 'webm';
  if (ext === 'webm') return 'mp4';
  if (ext === 'zip') return 'json';
  return 'pdf';
}

/**
 * Converts a single file into the requested target format using modular client or server engines.
 */
export async function convertUniversalFile(
  file: File,
  targetExtRaw: string,
  onProgress?: (percent: number, step: string) => void,
  options?: ConversionOptions,
  detectedSourceExt?: string,
  capabilitiesOverride?: ServerCapabilities
): Promise<{ blob: Blob; fileName: string; mime: string; engine?: string }> {
  if (!file || file.size === 0) {
    throw new Error('File is empty (0 bytes) and cannot be converted.');
  }

  const fallbackInfo = detectFileInfo(file);
  const sourceExt = (detectedSourceExt || fallbackInfo.ext).toLowerCase() === 'markdown'
    ? 'md'
    : (detectedSourceExt || fallbackInfo.ext).toLowerCase();
  const baseName = fallbackInfo.baseName;
  const targetExt = targetExtRaw.toLowerCase().trim();
  const targetEntry = FORMAT_BY_EXT[targetExt] || ALL_TARGET_FORMATS[targetExt];
  const targetMime = targetEntry?.mime || 'application/octet-stream';

  const capabilities = capabilitiesOverride || await fetchServerCapabilities();
  const compatibility = getConversionCompatibility(sourceExt, targetExt, capabilities);
  if (!compatibility.supported) {
    throw new Error(compatibility.reason || `Conversion from .${sourceExt.toUpperCase()} to .${targetExt.toUpperCase()} is not supported.`);
  }

  onProgress?.(10, `Inspecting ${file.name}...`);

  // MODULAR ENGINE 0: Package any single file into a ZIP archive
  if (targetExt === 'zip' && sourceExt !== 'zip') {
    onProgress?.(45, 'Compressing file into ZIP archive...');
    const zip = new JSZip();
    zip.file(file.name, file);
    const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
    onProgress?.(100, 'ZIP archive ready');
    return { blob: zipBlob, fileName: `${baseName}.zip`, mime: 'application/zip', engine: 'client' };
  }

  // MODULAR ENGINE 1: Server-side FFmpeg or ImageMagick
  if (compatibility.engine === 'server-ffmpeg' || compatibility.engine === 'server-imagemagick') {
    return await convertViaUniversalServer(file, sourceExt, targetExt, options, onProgress);
  }

  const arrayBuffer = await file.arrayBuffer();

  // MODULAR ENGINE 2: Word (.docx, .doc)
  if (sourceExt === 'docx' || sourceExt === 'doc') {
    if (targetExt === 'pdf') {
      onProgress?.(25, 'Transforming Word document to PDF...');
      const wordRes = await convertWordToPdf(file, { margin: 'normal', addPageNumbers: true }, (p, s) => {
        onProgress?.(20 + p * 0.75, s);
      });
      return assertValidOutput({ blob: wordRes.pdfBlob, fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
    }

    if (targetExt === 'webm') {
      onProgress?.(25, 'Rendering Word scenes into WebM video...');
      const videoRes = await convertWordToVideo(file, { aspectRatio: '16:9', theme: 'modern_dark' }, (p, s) => {
        onProgress?.(20 + p * 0.75, s);
      });
      return assertValidOutput({ blob: videoRes.videoBlob, fileName: `${baseName}.webm`, mime: 'video/webm', engine: 'client' });
    }

    onProgress?.(35, 'Extracting Word document content...');
    let rawText = '';
    let rawHtml = '';
    if (sourceExt === 'docx') {
      try {
        const htmlResult = await mammoth.convertToHtml({ arrayBuffer });
        rawHtml = htmlResult.value || '';
        const textResult = await mammoth.extractRawText({ arrayBuffer });
        rawText = textResult.value || '';
      } catch {
        rawText = new TextDecoder('utf-8', { fatal: false }).decode(arrayBuffer);
      }
    } else {
      rawText = extractReadableStringsFromBinary(new Uint8Array(arrayBuffer));
    }

    if (targetExt === 'html' || targetExt === 'htm') {
      const body = rawHtml || `<pre>${escapeHtml(rawText)}</pre>`;
      const docHtml = buildStyledHtmlDocument(baseName, body);
      return assertValidOutput({ blob: new Blob([docHtml], { type: 'text/html' }), fileName: `${baseName}.${targetExt}`, mime: 'text/html', engine: 'client' });
    }
    if (targetExt === 'md') {
      const md = rawHtml ? htmlToSimpleMarkdown(rawHtml) : rawText;
      return assertValidOutput({ blob: new Blob([md], { type: 'text/markdown' }), fileName: `${baseName}.md`, mime: 'text/markdown', engine: 'client' });
    }
    if (targetExt === 'json') {
      const payload = JSON.stringify({ fileName: file.name, format: sourceExt, paragraphs: rawText.split(/\r?\n/).filter(Boolean) }, null, 2);
      return assertValidOutput({ blob: new Blob([payload], { type: 'application/json' }), fileName: `${baseName}.json`, mime: 'application/json', engine: 'client' });
    }
    if (targetExt === 'png') {
      const pngBlob = await renderTextToImage(rawText || '(Empty document)', baseName);
      return assertValidOutput({ blob: pngBlob, fileName: `${baseName}.png`, mime: 'image/png', engine: 'client' });
    }
    return assertValidOutput({ blob: new Blob([rawText], { type: 'text/plain' }), fileName: `${baseName}.txt`, mime: 'text/plain', engine: 'client' });
  }

  // MODULAR ENGINE 3: Images (Browser Canvas + PDF embed + ICO binary writer)
  if (['png', 'jpg', 'jpeg', 'webp', 'bmp', 'svg', 'gif'].includes(sourceExt)) {
    onProgress?.(30, 'Processing image...');
    if (targetExt === 'pdf') {
      onProgress?.(60, 'Embedding image into PDF...');
      const pdfDoc = await PDFDocument.create();
      let embeddedImage: any = null;
      const hasCustomAdjustments = !!(options && (options.rotation || options.grayscale || options.maxWidth || options.quality !== undefined));

      if (!hasCustomAdjustments) {
        try {
          if (sourceExt === 'jpg' || sourceExt === 'jpeg') {
            embeddedImage = await pdfDoc.embedJpg(arrayBuffer);
          } else if (sourceExt === 'png') {
            embeddedImage = await pdfDoc.embedPng(arrayBuffer);
          }
        } catch {
          // Fallback to canvas
        }
      }

      if (!embeddedImage) {
        const canvasBlob = await convertImageViaCanvas(file, 'image/jpeg', options?.quality ?? 0.95, options);
        const canvasBuffer = await canvasBlob.arrayBuffer();
        embeddedImage = await pdfDoc.embedJpg(canvasBuffer);
      }

      const page = pdfDoc.addPage([embeddedImage.width, embeddedImage.height]);
      page.drawImage(embeddedImage, { x: 0, y: 0, width: embeddedImage.width, height: embeddedImage.height });
      const pdfBytes = await pdfDoc.save();
      return assertValidOutput({ blob: new Blob([pdfBytes], { type: 'application/pdf' }), fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
    }

    if (targetExt === 'bmp') {
      onProgress?.(55, 'Encoding Bitmap (.bmp)...');
      const bmpBlob = await convertImageToBmpBlob(file, options);
      return assertValidOutput({ blob: bmpBlob, fileName: `${baseName}.bmp`, mime: 'image/bmp', engine: 'client' });
    }

    if (targetExt === 'ico') {
      onProgress?.(55, 'Encoding Windows Icon (.ico)...');
      const icoBlob = await convertImageToIcoBlob(file, options);
      return assertValidOutput({ blob: icoBlob, fileName: `${baseName}.ico`, mime: 'image/x-icon', engine: 'client' });
    }

    if (['png', 'jpg', 'jpeg', 'webp'].includes(targetExt)) {
      onProgress?.(55, `Encoding image to ${targetExt.toUpperCase()}...`);
      const outMime = targetExt === 'png' ? 'image/png' : targetExt === 'webp' ? 'image/webp' : 'image/jpeg';
      const convertedBlob = await convertImageViaCanvas(file, outMime, options?.quality ?? 0.92, options);
      return assertValidOutput({ blob: convertedBlob, fileName: `${baseName}.${targetExt}`, mime: outMime, engine: 'client' });
    }
  }

  // MODULAR ENGINE 4: PDF Source
  if (sourceExt === 'pdf') {
    if (targetExt === 'md') {
      const mdRes = await convertPdfToMarkdown(file, { ocrLanguage: 'hin+eng' }, (p, s) => onProgress?.(p, s));
      return assertValidOutput({ blob: mdRes.markdownBlob, fileName: mdRes.fileName, mime: 'text/markdown', engine: 'client' });
    }

    onProgress?.(20, 'Loading PDF document...');
    let pdf: any;
    try {
      pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    } catch (pdfErr: any) {
      if (pdfErr?.name === 'PasswordException' || String(pdfErr?.message || '').toLowerCase().includes('password')) {
        throw new Error('This PDF is password-protected. Please unlock it before converting.');
      }
      throw new Error('Unable to parse PDF. The file may be corrupted or incomplete.');
    }

    const numPages = pdf.numPages;

    if (targetExt === 'docx') {
      onProgress?.(35, 'Extracting document text & paragraphs...');
      const docxParagraphs: Paragraph[] = [];
      for (let i = 1; i <= numPages; i++) {
        onProgress?.(30 + (i / numPages) * 50, `Extracting page ${i} of ${numPages}...`);
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        docxParagraphs.push(
          new Paragraph({
            children: [new TextRun({ text: `Page ${i}`, bold: true, size: 24, color: '2563EB' })],
            spacing: { before: 200, after: 100 },
          })
        );
        const pageLines = extractLinesFromPdfTextContent(textContent);
        pageLines.forEach(lineText => {
          docxParagraphs.push(new Paragraph({ children: [new TextRun({ text: lineText, size: 22 })], spacing: { after: 80 } }));
        });
      }
      const doc = new Document({ sections: [{ children: docxParagraphs }] });
      onProgress?.(90, 'Packing DOCX file...');
      const docxBlob = await Packer.toBlob(doc);
      return assertValidOutput({ blob: docxBlob, fileName: `${baseName}.docx`, mime: targetMime, engine: 'client' });
    }

    if (['png', 'jpg', 'jpeg', 'webp'].includes(targetExt)) {
      onProgress?.(40, `Rendering PDF page(s) to ${targetExt.toUpperCase()}...`);
      const outMime = targetExt === 'png' ? 'image/png' : targetExt === 'webp' ? 'image/webp' : 'image/jpeg';
      const fillWhite = targetExt === 'jpg' || targetExt === 'jpeg';

      if (numPages === 1) {
        const blob = await renderPdfPageToImageBlob(pdf, 1, outMime, fillWhite, options?.quality ?? 0.94);
        return assertValidOutput({ blob, fileName: `${baseName}.${targetExt}`, mime: outMime, engine: 'client' });
      }
      const zip = new JSZip();
      for (let i = 1; i <= numPages; i++) {
        onProgress?.(30 + (i / numPages) * 60, `Rendering page ${i} of ${numPages}...`);
        const pageBlob = await renderPdfPageToImageBlob(pdf, i, outMime, fillWhite, options?.quality ?? 0.92);
        zip.file(`${baseName}_page_${i}.${targetExt}`, pageBlob);
      }
      const zipBlob = await zip.generateAsync({ type: 'blob' });
      return assertValidOutput({ blob: zipBlob, fileName: `${baseName}_${targetExt}_pages.zip`, mime: 'application/zip', engine: 'client' });
    }

    if (targetExt === 'svg') {
      onProgress?.(45, 'Rendering PDF page(s) into SVG...');
      const page = await pdf.getPage(1);
      const viewport = page.getViewport({ scale: 1.5 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport } as any).promise;
      const pngDataUrl = canvas.toDataURL('image/png');
      const svgContent = `<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="${Math.round(viewport.width)}" height="${Math.round(viewport.height)}" viewBox="0 0 ${Math.round(viewport.width)} ${Math.round(viewport.height)}">\n  <image href="${pngDataUrl}" width="100%" height="100%" />\n</svg>`;
      return assertValidOutput({ blob: new Blob([svgContent], { type: 'image/svg+xml' }), fileName: `${baseName}.svg`, mime: 'image/svg+xml', engine: 'client' });
    }

    if (targetExt === 'xlsx' || targetExt === 'csv') {
      onProgress?.(40, 'Extracting PDF tables...');
      const wb = XLSX.utils.book_new();
      const allRows: string[][] = [];
      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const sheetData = extractTableRowsFromPdfTextContent(textContent);
        allRows.push(...sheetData);
        const ws = XLSX.utils.aoa_to_sheet(sheetData.length > 0 ? sheetData : [['(No extractable tabular data)']]);
        XLSX.utils.book_append_sheet(wb, ws, `Page ${i}`);
      }
      if (targetExt === 'csv') {
        const csvStr = Papa.unparse(allRows);
        return assertValidOutput({ blob: new Blob([csvStr], { type: 'text/csv' }), fileName: `${baseName}.csv`, mime: 'text/csv', engine: 'client' });
      }
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      return assertValidOutput({ blob: new Blob([wbout], { type: targetMime }), fileName: `${baseName}.xlsx`, mime: targetMime, engine: 'client' });
    }

    if (['txt', 'html', 'htm', 'json'].includes(targetExt)) {
      onProgress?.(45, `Extracting PDF text as ${targetExt.toUpperCase()}...`);
      let extractedText = '';
      const pagesData: { page: number; text: string; lines: string[] }[] = [];

      for (let i = 1; i <= numPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageLines = extractLinesFromPdfTextContent(textContent);
        const pageStr = pageLines.join('\n');
        pagesData.push({ page: i, text: pageStr, lines: pageLines });

        if (targetExt === 'html' || targetExt === 'htm') {
          extractedText += `<section class="page"><h3>Page ${i}</h3>${pageLines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}</section>`;
        } else {
          extractedText += `--- Page ${i} ---\n${pageStr}\n\n`;
        }
      }

      if (targetExt === 'json') {
        const jsonContent = JSON.stringify({ fileName: file.name, pageCount: numPages, pages: pagesData }, null, 2);
        return assertValidOutput({ blob: new Blob([jsonContent], { type: 'application/json' }), fileName: `${baseName}.json`, mime: 'application/json', engine: 'client' });
      }
      if (targetExt === 'html' || targetExt === 'htm') {
        const htmlDoc = buildStyledHtmlDocument(baseName, extractedText);
        return assertValidOutput({ blob: new Blob([htmlDoc], { type: 'text/html' }), fileName: `${baseName}.${targetExt}`, mime: 'text/html', engine: 'client' });
      }
      return assertValidOutput({ blob: new Blob([extractedText.trim()], { type: 'text/plain' }), fileName: `${baseName}.txt`, mime: 'text/plain', engine: 'client' });
    }

    if (targetExt === 'pptx') {
      onProgress?.(40, 'Generating presentation slides from PDF pages...');
      const pptx = new PptxGenJS();
      for (let i = 1; i <= numPages; i++) {
        onProgress?.(30 + (i / numPages) * 60, `Building slide ${i} of ${numPages}...`);
        const page = await pdf.getPage(i);
        const viewport = page.getViewport({ scale: 1.8 });
        const canvas = document.createElement('canvas');
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        const ctx = canvas.getContext('2d')!;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport } as any).promise;
        const imgData = canvas.toDataURL('image/jpeg', 0.9);
        const slide = pptx.addSlide();
        slide.addImage({ data: imgData, x: 0, y: 0, w: '100%', h: '100%' });
      }
      const pptBlob = (await pptx.write({ outputType: 'blob' })) as Blob;
      return assertValidOutput({ blob: pptBlob, fileName: `${baseName}.pptx`, mime: targetMime, engine: 'client' });
    }
  }

  // MODULAR ENGINE 5: Presentations (PPTX/PPSX)
  if (sourceExt === 'pptx' || sourceExt === 'ppsx') {
    onProgress?.(35, 'Extracting presentation slide text...');
    const slides = await extractTextFromPptx(arrayBuffer);
    const fullText = slides.map(s => `Slide ${s.index}\n${s.lines.join('\n')}`).join('\n\n');

    if (targetExt === 'json') {
      return assertValidOutput({
        blob: new Blob([JSON.stringify({ fileName: file.name, slideCount: slides.length, slides }, null, 2)], { type: 'application/json' }),
        fileName: `${baseName}.json`,
        mime: 'application/json',
        engine: 'client',
      });
    }
    if (targetExt === 'md') {
      const md = slides.map(s => `## Slide ${s.index}\n\n${s.lines.map(l => `- ${l}`).join('\n')}`).join('\n\n');
      return assertValidOutput({ blob: new Blob([md], { type: 'text/markdown' }), fileName: `${baseName}.md`, mime: 'text/markdown', engine: 'client' });
    }
    if (targetExt === 'html') {
      const html = buildStyledHtmlDocument(
        baseName,
        slides.map(s => `<section><h3>Slide ${s.index}</h3>${s.lines.map(l => `<p>${escapeHtml(l)}</p>`).join('')}</section>`).join('')
      );
      return assertValidOutput({ blob: new Blob([html], { type: 'text/html' }), fileName: `${baseName}.html`, mime: 'text/html', engine: 'client' });
    }
    if (targetExt === 'pdf') {
      const pdfBlob = await renderTextToPdf(fullText || '(No text extracted from slides)', baseName);
      return assertValidOutput({ blob: pdfBlob, fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
    }
    return assertValidOutput({ blob: new Blob([fullText], { type: 'text/plain' }), fileName: `${baseName}.txt`, mime: 'text/plain', engine: 'client' });
  }

  // MODULAR ENGINE 6: Spreadsheets (XLSX, XLS, XLSM, XLSB, ODS, CSV, TSV)
  if (['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv'].includes(sourceExt)) {
    onProgress?.(30, 'Parsing spreadsheet data...');
    let wb: XLSX.WorkBook;
    if (sourceExt === 'tsv') {
      const rawTsv = new TextDecoder('utf-8').decode(arrayBuffer);
      const parsed = Papa.parse<string[]>(rawTsv, { delimiter: '\t' });
      wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(parsed.data), 'Sheet1');
    } else {
      wb = XLSX.read(arrayBuffer, { type: 'array' });
    }
    const firstSheetName = wb.SheetNames[0];
    const ws = wb.Sheets[firstSheetName];
    const rowsAoa: any[][] = XLSX.utils.sheet_to_json(ws, { header: 1 });
    const rowsObj: Record<string, any>[] = XLSX.utils.sheet_to_json(ws);

    if (targetExt === 'xlsx') {
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      return assertValidOutput({ blob: new Blob([wbout], { type: targetMime }), fileName: `${baseName}.xlsx`, mime: targetMime, engine: 'client' });
    }
    if (targetExt === 'csv') {
      return assertValidOutput({ blob: new Blob([XLSX.utils.sheet_to_csv(ws)], { type: 'text/csv' }), fileName: `${baseName}.csv`, mime: 'text/csv', engine: 'client' });
    }
    if (targetExt === 'tsv') {
      const tsvStr = Papa.unparse(rowsAoa, { delimiter: '\t' });
      return assertValidOutput({ blob: new Blob([tsvStr], { type: 'text/tab-separated-values' }), fileName: `${baseName}.tsv`, mime: 'text/tab-separated-values', engine: 'client' });
    }
    if (targetExt === 'json') {
      const jsonData: Record<string, any> = {};
      wb.SheetNames.forEach(sheet => {
        jsonData[sheet] = XLSX.utils.sheet_to_json(wb.Sheets[sheet]);
      });
      const finalJson = wb.SheetNames.length === 1 ? jsonData[firstSheetName] : jsonData;
      return assertValidOutput({ blob: new Blob([JSON.stringify(finalJson, null, 2)], { type: 'application/json' }), fileName: `${baseName}.json`, mime: 'application/json', engine: 'client' });
    }
    if (targetExt === 'yaml' || targetExt === 'yml') {
      const yamlStr = toSimpleYaml(rowsObj);
      return assertValidOutput({ blob: new Blob([yamlStr], { type: 'application/x-yaml' }), fileName: `${baseName}.${targetExt}`, mime: 'application/x-yaml', engine: 'client' });
    }
    if (targetExt === 'xml') {
      const xmlStr = toSimpleXml({ rows: { row: rowsObj } });
      return assertValidOutput({ blob: new Blob([xmlStr], { type: 'application/xml' }), fileName: `${baseName}.xml`, mime: 'application/xml', engine: 'client' });
    }
    if (targetExt === 'sql') {
      const sqlStr = rowsToSqlInserts(baseName, rowsObj);
      return assertValidOutput({ blob: new Blob([sqlStr], { type: 'application/sql' }), fileName: `${baseName}.sql`, mime: 'application/sql', engine: 'client' });
    }
    if (targetExt === 'html') {
      const tableHtml = XLSX.utils.sheet_to_html(ws);
      return assertValidOutput({ blob: new Blob([buildStyledHtmlDocument(baseName, tableHtml)], { type: 'text/html' }), fileName: `${baseName}.html`, mime: 'text/html', engine: 'client' });
    }
    if (targetExt === 'md' || targetExt === 'txt') {
      let mdText = '';
      if (rowsAoa.length > 0) {
        const header = rowsAoa[0].map(c => String(c ?? ''));
        mdText += `| ${header.join(' | ')} |\n| ${header.map(() => '---').join(' | ')} |\n`;
        for (let r = 1; r < rowsAoa.length; r++) {
          mdText += `| ${(rowsAoa[r] || []).map(c => String(c ?? '')).join(' | ')} |\n`;
        }
      }
      return assertValidOutput({ blob: new Blob([mdText], { type: 'text/plain' }), fileName: `${baseName}.${targetExt}`, mime: 'text/plain', engine: 'client' });
    }
    if (targetExt === 'pdf') {
      onProgress?.(55, 'Rendering spreadsheet table to PDF...');
      const pdfBlob = await renderTableToPdf(rowsAoa, baseName);
      return assertValidOutput({ blob: pdfBlob, fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
    }
  }

  // MODULAR ENGINE 7: Structured Data (JSON, YAML, YML, XML, TOML, INI)
  if (['json', 'yaml', 'yml', 'xml', 'toml', 'ini'].includes(sourceExt)) {
    onProgress?.(35, `Parsing ${sourceExt.toUpperCase()} structure...`);
    const rawStr = new TextDecoder('utf-8').decode(arrayBuffer);
    let parsed: any;
    try {
      if (sourceExt === 'json') parsed = JSON.parse(rawStr);
      else if (sourceExt === 'yaml' || sourceExt === 'yml') parsed = parseSimpleYaml(rawStr);
      else if (sourceExt === 'toml') parsed = parseSimpleToml(rawStr);
      else if (sourceExt === 'ini') parsed = parseSimpleIni(rawStr);
      else if (sourceExt === 'xml') parsed = parseSimpleXml(rawStr);
    } catch (parseErr: any) {
      throw new Error(`Invalid ${sourceExt.toUpperCase()} syntax: ${parseErr.message || 'Could not parse file'}`);
    }

    const flatArray = Array.isArray(parsed)
      ? parsed.map(item => (typeof item === 'object' && item !== null ? flattenObject(item) : { value: item }))
      : [typeof parsed === 'object' && parsed !== null ? flattenObject(parsed) : { value: parsed }];

    if (targetExt === 'json') {
      return assertValidOutput({ blob: new Blob([JSON.stringify(parsed, null, 2)], { type: 'application/json' }), fileName: `${baseName}.json`, mime: 'application/json', engine: 'client' });
    }
    if (targetExt === 'yaml' || targetExt === 'yml') {
      return assertValidOutput({ blob: new Blob([toSimpleYaml(parsed)], { type: 'application/x-yaml' }), fileName: `${baseName}.${targetExt}`, mime: 'application/x-yaml', engine: 'client' });
    }
    if (targetExt === 'toml') {
      return assertValidOutput({ blob: new Blob([toSimpleToml(parsed)], { type: 'application/toml' }), fileName: `${baseName}.toml`, mime: 'application/toml', engine: 'client' });
    }
    if (targetExt === 'ini') {
      return assertValidOutput({ blob: new Blob([toSimpleIni(parsed)], { type: 'text/plain' }), fileName: `${baseName}.ini`, mime: 'text/plain', engine: 'client' });
    }
    if (targetExt === 'xml') {
      return assertValidOutput({ blob: new Blob([toSimpleXml(parsed)], { type: 'application/xml' }), fileName: `${baseName}.xml`, mime: 'application/xml', engine: 'client' });
    }
    if (targetExt === 'csv') {
      return assertValidOutput({ blob: new Blob([Papa.unparse(flatArray)], { type: 'text/csv' }), fileName: `${baseName}.csv`, mime: 'text/csv', engine: 'client' });
    }
    if (targetExt === 'tsv') {
      return assertValidOutput({ blob: new Blob([Papa.unparse(flatArray, { delimiter: '\t' })], { type: 'text/tab-separated-values' }), fileName: `${baseName}.tsv`, mime: 'text/tab-separated-values', engine: 'client' });
    }
    if (targetExt === 'xlsx') {
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(flatArray), 'Data');
      const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
      return assertValidOutput({ blob: new Blob([wbout], { type: targetMime }), fileName: `${baseName}.xlsx`, mime: targetMime, engine: 'client' });
    }
    if (targetExt === 'sql') {
      return assertValidOutput({ blob: new Blob([rowsToSqlInserts(baseName, flatArray)], { type: 'application/sql' }), fileName: `${baseName}.sql`, mime: 'application/sql', engine: 'client' });
    }
    if (targetExt === 'js') {
      const jsOut = `export const data = ${JSON.stringify(parsed, null, 2)};\nexport default data;\n`;
      return assertValidOutput({ blob: new Blob([jsOut], { type: 'text/javascript' }), fileName: `${baseName}.js`, mime: 'text/javascript', engine: 'client' });
    }
    if (targetExt === 'py') {
      const pyOut = `import json\n\ndata = json.loads(r'''${JSON.stringify(parsed, null, 2).replace(/'''/g, "\\'\\'\\'")}''')\n`;
      return assertValidOutput({ blob: new Blob([pyOut], { type: 'text/x-python' }), fileName: `${baseName}.py`, mime: 'text/x-python', engine: 'client' });
    }
    if (targetExt === 'html') {
      const htmlOut = buildStyledHtmlDocument(baseName, `<pre>${escapeHtml(JSON.stringify(parsed, null, 2))}</pre>`);
      return assertValidOutput({ blob: new Blob([htmlOut], { type: 'text/html' }), fileName: `${baseName}.html`, mime: 'text/html', engine: 'client' });
    }
    if (targetExt === 'md') {
      const mdOut = `# ${baseName}\n\n\`\`\`json\n${JSON.stringify(parsed, null, 2)}\n\`\`\`\n`;
      return assertValidOutput({ blob: new Blob([mdOut], { type: 'text/markdown' }), fileName: `${baseName}.md`, mime: 'text/markdown', engine: 'client' });
    }
    if (targetExt === 'pdf') {
      const pdfBlob = await renderTextToPdf(JSON.stringify(parsed, null, 2), baseName);
      return assertValidOutput({ blob: pdfBlob, fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
    }
    return assertValidOutput({ blob: new Blob([JSON.stringify(parsed, null, 2)], { type: 'text/plain' }), fileName: `${baseName}.txt`, mime: 'text/plain', engine: 'client' });
  }

  // MODULAR ENGINE 8: ZIP Archive Safe Inspector (Zip-Slip & Zip-Bomb protected)
  if (sourceExt === 'zip') {
    onProgress?.(35, 'Inspecting ZIP archive safely...');
    const MAX_ENTRIES = 200;
    const MAX_TOTAL_UNCOMPRESSED = 100 * 1024 * 1024;
    const zip = await JSZip.loadAsync(arrayBuffer);
    const entries: Array<{ path: string; isDir: boolean; size: number }> = [];
    let totalBytes = 0;

    for (const [entryPath, zipObj] of Object.entries(zip.files)) {
      if (entries.length >= MAX_ENTRIES) {
        throw new Error(`Archive exceeds maximum safety limit of ${MAX_ENTRIES} entries.`);
      }
      if (entryPath.includes('..') || entryPath.startsWith('/') || entryPath.startsWith('\\')) {
        throw new Error(`Unsafe archive path detected (${entryPath}). Blocked for Zip-Slip security.`);
      }
      const uncompressedSize = (zipObj as any)._data?.uncompressedSize || 0;
      totalBytes += uncompressedSize;
      if (totalBytes > MAX_TOTAL_UNCOMPRESSED) {
        throw new Error('Archive exceeds maximum 100MB uncompressed safety threshold (Zip-Bomb guard).');
      }
      entries.push({ path: entryPath, isDir: zipObj.dir, size: uncompressedSize });
    }

    if (targetExt === 'json') {
      const out = JSON.stringify({ archive: file.name, entryCount: entries.length, totalUncompressedBytes: totalBytes, entries }, null, 2);
      return assertValidOutput({ blob: new Blob([out], { type: 'application/json' }), fileName: `${baseName}_manifest.json`, mime: 'application/json', engine: 'client' });
    }
    if (targetExt === 'html') {
      const rows = entries.map(e => `<tr><td>${escapeHtml(e.path)}</td><td>${e.isDir ? 'Folder' : 'File'}</td><td>${e.size} B</td></tr>`).join('');
      const html = buildStyledHtmlDocument(baseName, `<table><thead><tr><th>Path</th><th>Type</th><th>Size</th></tr></thead><tbody>${rows}</tbody></table>`);
      return assertValidOutput({ blob: new Blob([html], { type: 'text/html' }), fileName: `${baseName}_manifest.html`, mime: 'text/html', engine: 'client' });
    }
    const txt = entries.map(e => `${e.isDir ? '[DIR] ' : '[FILE]'} ${e.path} (${e.size} bytes)`).join('\n');
    return assertValidOutput({ blob: new Blob([txt], { type: 'text/plain' }), fileName: `${baseName}_manifest.txt`, mime: 'text/plain', engine: 'client' });
  }

  // MODULAR ENGINE 9: Markdown, HTML, RTF, Plain Text, and Source Code (never executed)
  const rawTextOriginal = new TextDecoder('utf-8').decode(arrayBuffer);
  const rawText = sourceExt === 'rtf' ? stripRtfToPlainText(rawTextOriginal) : rawTextOriginal;

  if (sourceExt === 'md') {
    if (targetExt === 'html' || targetExt === 'htm') {
      const htmlBody = await marked(rawText);
      return assertValidOutput({ blob: new Blob([buildStyledHtmlDocument(baseName, htmlBody)], { type: 'text/html' }), fileName: `${baseName}.${targetExt}`, mime: 'text/html', engine: 'client' });
    }
    if (targetExt === 'json') {
      const tokens = marked.lexer(rawText);
      return assertValidOutput({ blob: new Blob([JSON.stringify(tokens, null, 2)], { type: 'application/json' }), fileName: `${baseName}.json`, mime: 'application/json', engine: 'client' });
    }
    if (targetExt === 'js') {
      return assertValidOutput({ blob: new Blob([`export const markdown = ${JSON.stringify(rawText)};\n`], { type: 'text/javascript' }), fileName: `${baseName}.js`, mime: 'text/javascript', engine: 'client' });
    }
    if (targetExt === 'py') {
      return assertValidOutput({ blob: new Blob([`markdown_content = ${JSON.stringify(rawText)}\n`], { type: 'text/x-python' }), fileName: `${baseName}.py`, mime: 'text/x-python', engine: 'client' });
    }
  }

  if (sourceExt === 'html' || sourceExt === 'htm') {
    const plain = stripHtmlToText(rawText);
    if (targetExt === 'txt') {
      return assertValidOutput({ blob: new Blob([plain], { type: 'text/plain' }), fileName: `${baseName}.txt`, mime: 'text/plain', engine: 'client' });
    }
    if (targetExt === 'md') {
      return assertValidOutput({ blob: new Blob([htmlToSimpleMarkdown(rawText)], { type: 'text/markdown' }), fileName: `${baseName}.md`, mime: 'text/markdown', engine: 'client' });
    }
    if (targetExt === 'docx') {
      return assertValidOutput({ blob: await createDocxFromText(plain), fileName: `${baseName}.docx`, mime: targetMime, engine: 'client' });
    }
    if (targetExt === 'pdf') {
      return assertValidOutput({ blob: await renderTextToPdf(plain, baseName), fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
    }
  }

  // Generic Text / RTF / Source Code exports
  if (targetExt === 'pdf') {
    onProgress?.(65, 'Rendering text to PDF...');
    return assertValidOutput({ blob: await renderTextToPdf(rawText, baseName), fileName: `${baseName}.pdf`, mime: 'application/pdf', engine: 'client' });
  }
  if (targetExt === 'docx') {
    onProgress?.(65, 'Building Word (.docx)...');
    return assertValidOutput({ blob: await createDocxFromText(rawText), fileName: `${baseName}.docx`, mime: targetMime, engine: 'client' });
  }
  if (targetExt === 'html' || targetExt === 'htm') {
    const isCode = ['sql', 'js', 'ts', 'css', 'scss', 'less', 'py', 'java', 'c', 'cpp', 'php', 'sh', 'bat', 'tex'].includes(sourceExt);
    const body = isCode
      ? `<pre class="code-block"><code>${escapeHtml(rawText)}</code></pre>`
      : `<pre style="white-space:pre-wrap;font-family:inherit;">${escapeHtml(rawText)}</pre>`;
    return assertValidOutput({ blob: new Blob([buildStyledHtmlDocument(baseName, body)], { type: 'text/html' }), fileName: `${baseName}.${targetExt}`, mime: 'text/html', engine: 'client' });
  }
  if (targetExt === 'md') {
    const isCode = ['sql', 'js', 'ts', 'css', 'scss', 'less', 'py', 'java', 'c', 'cpp', 'php', 'sh', 'bat', 'tex'].includes(sourceExt);
    const content = isCode ? `# ${baseName}\n\n\`\`\`${sourceExt}\n${rawText}\n\`\`\`\n` : rawText;
    return assertValidOutput({ blob: new Blob([content], { type: 'text/markdown' }), fileName: `${baseName}.md`, mime: 'text/markdown', engine: 'client' });
  }
  if (targetExt === 'json') {
    const payload = JSON.stringify({ fileName: file.name, format: sourceExt, lineCount: rawText.split('\n').length, lines: rawText.split('\n') }, null, 2);
    return assertValidOutput({ blob: new Blob([payload], { type: 'application/json' }), fileName: `${baseName}.json`, mime: 'application/json', engine: 'client' });
  }
  if (targetExt === 'txt') {
    return assertValidOutput({ blob: new Blob([rawText], { type: 'text/plain' }), fileName: `${baseName}.txt`, mime: 'text/plain', engine: 'client' });
  }

  throw new Error(`No conversion handler available for .${sourceExt.toUpperCase()} to .${targetExt.toUpperCase()}.`);
}

/**
 * Calls the Express /api/universal-convert endpoint for FFmpeg (Audio/Video) and ImageMagick (extended Images)
 */
async function convertViaUniversalServer(
  file: File,
  sourceExt: string,
  targetExt: string,
  options?: ConversionOptions,
  onProgress?: (percent: number, step: string) => void
): Promise<{ blob: Blob; fileName: string; mime: string; engine: string }> {
  const MAX_CLIENT_SERVER_BYTES = 35 * 1024 * 1024;
  if (file.size > MAX_CLIENT_SERVER_BYTES) {
    throw new Error('File exceeds the 35MB maximum limit for server media/image transcoding.');
  }

  onProgress?.(20, 'Encoding upload for server engine...');
  const base64 = await fileToBase64(file);

  onProgress?.(45, `Transcoding .${sourceExt.toUpperCase()} → .${targetExt.toUpperCase()} on server...`);
  const response = await fetch('/api/universal-convert', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      fileData: base64,
      filename: file.name,
      sourceExt,
      targetFormat: targetExt,
      options: options || {},
    }),
  });

  if (!response.ok) {
    let errText = `Server conversion failed (${response.status})`;
    try {
      const errJson = await response.json();
      errText = errJson.details || errJson.error || errText;
    } catch {}
    throw new Error(errText);
  }

  onProgress?.(85, 'Validating converted output...');
  const payload = await response.json();
  if (!payload.success || !payload.fileBase64) {
    throw new Error(payload.error || 'Server returned invalid conversion output.');
  }

  const blob = base64ToBlob(payload.fileBase64, payload.mime || 'application/octet-stream');
  onProgress?.(100, 'Done!');
  return assertValidOutput({
    blob,
    fileName: payload.filename || `${file.name.replace(/\.[^.]+$/i, '')}.${targetExt}`,
    mime: payload.mime || 'application/octet-stream',
    engine: payload.engine || 'server',
  });
}

/**
 * Creates a combined ZIP archive from an array of converted items
 */
export async function createZipArchive(
  items: { name: string; blob: Blob }[],
  onProgress?: (percent: number) => void
): Promise<Blob> {
  const zip = new JSZip();
  const seenNames = new Map<string, number>();

  items.forEach(item => {
    let finalName = item.name.replace(/[\\/:*?"<>|]/g, '_');
    if (seenNames.has(finalName)) {
      const count = seenNames.get(finalName)! + 1;
      seenNames.set(finalName, count);
      const parts = finalName.split('.');
      const ext = parts.length > 1 ? `.${parts.pop()}` : '';
      finalName = `${parts.join('.')}_${count}${ext}`;
    } else {
      seenNames.set(finalName, 1);
    }
    zip.file(finalName, item.blob);
  });

  return await zip.generateAsync(
    { type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } },
    metadata => onProgress?.(metadata.percent)
  );
}

// ----------------- Helpers -----------------

function assertValidOutput<T extends { blob: Blob }>(res: T): T {
  if (!res.blob || res.blob.size === 0) {
    throw new Error('Conversion produced an empty file (0 bytes).');
  }
  return res;
}

function escapeHtml(str: string): string {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function buildStyledHtmlDocument(title: string, bodyHtml: string): string {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>body{font-family:system-ui,-apple-system,sans-serif;max-width:880px;margin:2rem auto;padding:1.5rem;line-height:1.6;color:#0f172a;background:#fff;}table{border-collapse:collapse;width:100%;margin-top:1rem;}th,td{border:1px solid #cbd5e1;padding:8px 12px;text-align:left;}th{background:#f8fafc;font-weight:600;}pre,code{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;}pre{background:#f8fafc;border:1px solid #e2e8f0;padding:1rem;border-radius:8px;overflow-x:auto;}section.page{border-bottom:1px solid #e2e8f0;padding-bottom:1.5rem;margin-bottom:1.5rem;}</style></head><body><h1>${escapeHtml(title)}</h1>${bodyHtml}</body></html>`;
}

async function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result || '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Failed to read file into memory.'));
    reader.readAsDataURL(file);
  });
}

function base64ToBlob(base64: string, mime: string): Blob {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

function stripRtfToPlainText(rtf: string): string {
  return rtf
    .replace(/\\par[d]?/g, '\n')
    .replace(/\\tab/g, '\t')
    .replace(/\\'([0-9a-fA-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16)))
    .replace(/\{\\\*[^{}]*\}/g, '')
    .replace(/\\[a-zA-Z]+-?\d* ?/g, '')
    .replace(/[{}]/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function stripHtmlToText(html: string): string {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style,noscript').forEach(el => el.remove());
    return (doc.body?.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
  }
}

function htmlToSimpleMarkdown(html: string): string {
  try {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll('script,style').forEach(el => el.remove());
    const walk = (node: Node): string => {
      if (node.nodeType === Node.TEXT_NODE) return node.textContent || '';
      if (node.nodeType !== Node.ELEMENT_NODE) return '';
      const el = node as HTMLElement;
      const tag = el.tagName.toLowerCase();
      const inner = Array.from(el.childNodes).map(walk).join('');
      if (tag === 'h1') return `# ${inner.trim()}\n\n`;
      if (tag === 'h2') return `## ${inner.trim()}\n\n`;
      if (tag === 'h3') return `### ${inner.trim()}\n\n`;
      if (tag === 'p' || tag === 'div') return `${inner.trim()}\n\n`;
      if (tag === 'li') return `- ${inner.trim()}\n`;
      if (tag === 'strong' || tag === 'b') return `**${inner}**`;
      if (tag === 'em' || tag === 'i') return `*${inner}*`;
      if (tag === 'br') return '\n';
      return inner;
    };
    return walk(doc.body).replace(/\n{3,}/g, '\n\n').trim();
  } catch {
    return stripHtmlToText(html);
  }
}

function extractReadableStringsFromBinary(bytes: Uint8Array): string {
  const chunks: string[] = [];
  let current = '';
  for (let i = 0; i < bytes.length; i++) {
    const b = bytes[i];
    if ((b >= 32 && b <= 126) || b === 10 || b === 13 || b === 9) {
      current += String.fromCharCode(b);
    } else {
      if (current.trim().length >= 4) chunks.push(current.trim());
      current = '';
    }
  }
  if (current.trim().length >= 4) chunks.push(current.trim());
  return chunks.join('\n').slice(0, 200000);
}

async function createDocxFromText(text: string): Promise<Blob> {
  const lines = text.split(/\r?\n/);
  const paragraphs = lines.map(line => new Paragraph({ children: [new TextRun(line)] }));
  const doc = new Document({ sections: [{ children: paragraphs }] });
  return await Packer.toBlob(doc);
}

async function extractTextFromPptx(buffer: ArrayBuffer): Promise<Array<{ index: number; lines: string[] }>> {
  const zip = await JSZip.loadAsync(buffer);
  const slideKeys = Object.keys(zip.files)
    .filter(name => /^ppt\/slides\/slide\d+\.xml$/i.test(name))
    .sort((a, b) => {
      const na = parseInt(a.match(/slide(\d+)/i)?.[1] || '0', 10);
      const nb = parseInt(b.match(/slide(\d+)/i)?.[1] || '0', 10);
      return na - nb;
    });

  const slides: Array<{ index: number; lines: string[] }> = [];
  for (let idx = 0; idx < slideKeys.length; idx++) {
    const xmlStr = await zip.files[slideKeys[idx]].async('string');
    const matches = Array.from(xmlStr.matchAll(/<a:t[^>]*>([\s\S]*?)<\/a:t>/g))
      .map(m => m[1].replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim())
      .filter(Boolean);
    slides.push({ index: idx + 1, lines: matches });
  }
  return slides;
}

function extractLinesFromPdfTextContent(textContent: any): string[] {
  const rowGroups: Record<number, any[]> = {};
  textContent.items.forEach((item: any) => {
    const y = Math.round(item.transform[5] / 5) * 5;
    if (!rowGroups[y]) rowGroups[y] = [];
    rowGroups[y].push(item);
  });
  const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);
  const lines: string[] = [];
  sortedY.forEach(y => {
    const rowItems = rowGroups[y].sort((a, b) => a.transform[4] - b.transform[4]);
    const line = rowItems.map(item => item.str).join(' ').trim();
    if (line) lines.push(line);
  });
  return lines;
}

function extractTableRowsFromPdfTextContent(textContent: any): string[][] {
  const rowGroups: Record<number, any[]> = {};
  textContent.items.forEach((item: any) => {
    const y = Math.round(item.transform[5] / 4.5) * 4.5;
    if (!rowGroups[y]) rowGroups[y] = [];
    rowGroups[y].push(item);
  });
  const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);
  const sheetData: string[][] = [];
  sortedY.forEach(y => {
    const rowItems = rowGroups[y].sort((a: any, b: any) => a.transform[4] - b.transform[4]);
    const cells: string[] = [];
    let currentCell = '';
    let lastX = -999;
    let lastWidth = 0;
    for (const item of rowItems) {
      const itemX = item.transform[4];
      const str = (item.str || '').trim();
      if (!str) continue;
      if (lastX >= 0 && itemX - (lastX + lastWidth) > 16) {
        if (currentCell) cells.push(currentCell.trim());
        currentCell = str;
      } else {
        currentCell = currentCell ? `${currentCell} ${str}` : str;
      }
      lastX = itemX;
      lastWidth = item.width || str.length * 5.5;
    }
    if (currentCell) cells.push(currentCell.trim());
    if (cells.length > 0) sheetData.push(cells);
  });
  return sheetData;
}

async function renderPdfPageToImageBlob(
  pdf: any,
  pageNumber: number,
  mimeType: string,
  fillWhite: boolean,
  quality: number
): Promise<Blob> {
  const page = await pdf.getPage(pageNumber);
  const viewport = page.getViewport({ scale: 2.0 });
  const canvas = document.createElement('canvas');
  canvas.width = viewport.width;
  canvas.height = viewport.height;
  const ctx = canvas.getContext('2d')!;
  if (fillWhite) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  await page.render({ canvasContext: ctx, viewport } as any).promise;
  return await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Failed to encode rendered PDF page'))), mimeType, quality);
  });
}

// ---------- Structured Data Parsers & Serializers ----------

function flattenObject(obj: Record<string, any>, prefix = ''): Record<string, any> {
  const out: Record<string, any> = {};
  for (const [key, val] of Object.entries(obj)) {
    const k = prefix ? `${prefix}.${key}` : key;
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      Object.assign(out, flattenObject(val, k));
    } else if (Array.isArray(val)) {
      out[k] = JSON.stringify(val);
    } else {
      out[k] = val;
    }
  }
  return out;
}

function toSimpleYaml(value: any, indent = 0): string {
  const pad = '  '.repeat(indent);
  if (value === null || value === undefined) return 'null';
  if (typeof value === 'boolean' || typeof value === 'number') return String(value);
  if (typeof value === 'string') {
    if (value === '' || /[:#\n\r"'{}\[\],]|^\s|\s$/.test(value)) return JSON.stringify(value);
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return '[]';
    return value
      .map(item => {
        if (item !== null && typeof item === 'object') {
          const nested = toSimpleYaml(item, indent + 1);
          return `${pad}-\n${nested}`;
        }
        return `${pad}- ${toSimpleYaml(item, indent + 1)}`;
      })
      .join('\n');
  }
  const entries = Object.entries(value);
  if (entries.length === 0) return '{}';
  return entries
    .map(([k, v]) => {
      if (v !== null && typeof v === 'object') {
        if ((Array.isArray(v) && v.length === 0) || (!Array.isArray(v) && Object.keys(v).length === 0)) {
          return `${pad}${k}: ${Array.isArray(v) ? '[]' : '{}'}`;
        }
        return `${pad}${k}:\n${toSimpleYaml(v, indent + 1)}`;
      }
      return `${pad}${k}: ${toSimpleYaml(v, indent + 1)}`;
    })
    .join('\n');
}

function parseScalar(raw: string): any {
  const trimmed = raw.trim();
  if (trimmed === 'true') return true;
  if (trimmed === 'false') return false;
  if (trimmed === 'null' || trimmed === '~') return null;
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return Number(trimmed);
  if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function parseSimpleYaml(yamlStr: string): any {
  const lines = yamlStr
    .split(/\r?\n/)
    .map(l => l.replace(/\t/g, '  '))
    .filter(l => l.trim() && !l.trim().startsWith('#'));

  if (lines.length === 0) return {};
  const isRootArray = lines[0].trimStart().startsWith('- ');
  if (isRootArray) {
    return lines.map(l => parseScalar(l.trimStart().replace(/^-\s*/, '')));
  }

  const root: Record<string, any> = {};
  const stack: Array<{ indent: number; obj: Record<string, any> }> = [{ indent: -1, obj: root }];

  for (const line of lines) {
    const indent = line.search(/\S/);
    const trimmed = line.trim();
    while (stack.length > 1 && indent <= stack[stack.length - 1].indent) {
      stack.pop();
    }
    const current = stack[stack.length - 1].obj;

    if (trimmed.startsWith('- ')) {
      const lastKey = Object.keys(current).pop();
      if (lastKey) {
        if (!Array.isArray(current[lastKey])) current[lastKey] = [];
        current[lastKey].push(parseScalar(trimmed.slice(2)));
      }
      continue;
    }

    const colonIdx = trimmed.indexOf(':');
    if (colonIdx === -1) continue;
    const key = trimmed.slice(0, colonIdx).trim().replace(/^["']|["']$/g, '');
    const rest = trimmed.slice(colonIdx + 1).trim();
    if (rest === '') {
      const child: Record<string, any> = {};
      current[key] = child;
      stack.push({ indent, obj: child });
    } else {
      current[key] = parseScalar(rest);
    }
  }
  return root;
}

function parseSimpleIni(iniStr: string): Record<string, any> {
  const result: Record<string, any> = {};
  let section: Record<string, any> = result;
  for (const rawLine of iniStr.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith(';') || line.startsWith('#')) continue;
    const secMatch = line.match(/^\[([^\]]+)\]$/);
    if (secMatch) {
      const name = secMatch[1].trim();
      result[name] = result[name] || {};
      section = result[name];
      continue;
    }
    const eqIdx = line.indexOf('=');
    if (eqIdx > 0) {
      const key = line.slice(0, eqIdx).trim();
      const val = line.slice(eqIdx + 1).trim();
      section[key] = parseScalar(val);
    }
  }
  return result;
}

function toSimpleIni(obj: any): string {
  const data = typeof obj === 'object' && obj !== null && !Array.isArray(obj) ? obj : { data: obj };
  const topLines: string[] = [];
  const sectionLines: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      sectionLines.push(`\n[${k}]`);
      for (const [sk, sv] of Object.entries(v as Record<string, any>)) {
        sectionLines.push(`${sk} = ${typeof sv === 'object' ? JSON.stringify(sv) : String(sv ?? '')}`);
      }
    } else {
      topLines.push(`${k} = ${typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')}`);
    }
  }
  return [...topLines, ...sectionLines].join('\n').trim() + '\n';
}

function parseSimpleToml(tomlStr: string): Record<string, any> {
  return parseSimpleIni(tomlStr);
}

function toSimpleToml(obj: any): string {
  const data = typeof obj === 'object' && obj !== null && !Array.isArray(obj) ? obj : { items: obj };
  const formatVal = (v: any): string => {
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    if (Array.isArray(v)) return `[${v.map(formatVal).join(', ')}]`;
    return JSON.stringify(v);
  };
  const top: string[] = [];
  const sections: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (v !== null && typeof v === 'object' && !Array.isArray(v)) {
      sections.push(`\n[${k}]`);
      for (const [sk, sv] of Object.entries(v as Record<string, any>)) {
        sections.push(`${sk} = ${formatVal(sv)}`);
      }
    } else {
      top.push(`${k} = ${formatVal(v)}`);
    }
  }
  return [...top, ...sections].join('\n').trim() + '\n';
}

function toSimpleXml(value: any, rootName = 'root'): string {
  const buildNode = (tag: string, val: any, depth: number): string => {
    const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, '_') || 'item';
    const pad = '  '.repeat(depth);
    if (val === null || val === undefined) return `${pad}<${safeTag} />`;
    if (Array.isArray(val)) {
      return val.map(item => buildNode(safeTag, item, depth)).join('\n');
    }
    if (typeof val === 'object') {
      const inner = Object.entries(val)
        .map(([k, v]) => buildNode(k, v, depth + 1))
        .join('\n');
      return `${pad}<${safeTag}>\n${inner}\n${pad}</${safeTag}>`;
    }
    return `${pad}<${safeTag}>${escapeHtml(String(val))}</${safeTag}>`;
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n${buildNode(rootName, value, 0)}\n`;
}

function parseSimpleXml(xmlStr: string): any {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlStr, 'application/xml');
  const errNode = doc.querySelector('parsererror');
  if (errNode) {
    throw new Error('Malformed XML document.');
  }
  const nodeToJson = (el: Element): any => {
    const children = Array.from(el.children);
    if (children.length === 0) return el.textContent?.trim() ?? '';
    const obj: Record<string, any> = {};
    for (const child of children) {
      const val = nodeToJson(child);
      if (obj[child.tagName] !== undefined) {
        if (!Array.isArray(obj[child.tagName])) obj[child.tagName] = [obj[child.tagName]];
        obj[child.tagName].push(val);
      } else {
        obj[child.tagName] = val;
      }
    }
    return obj;
  };
  return { [doc.documentElement.tagName]: nodeToJson(doc.documentElement) };
}

function rowsToSqlInserts(tableNameRaw: string, rows: Record<string, any>[]): string {
  const tableName = tableNameRaw.replace(/[^a-zA-Z0-9_]/g, '_').toLowerCase() || 'imported_data';
  if (!rows || rows.length === 0) {
    return `-- No rows to export for ${tableName}\n`;
  }
  const columns = Array.from(new Set(rows.flatMap(r => Object.keys(r))));
  const safeCols = columns.map(c => `"${c.replace(/"/g, '""')}"`);
  const createStmt = `CREATE TABLE IF NOT EXISTS "${tableName}" (\n  ${safeCols.map(c => `${c} TEXT`).join(',\n  ')}\n);\n\n`;
  const inserts = rows.map(row => {
    const vals = columns.map(col => {
      const v = row[col];
      if (v === null || v === undefined) return 'NULL';
      if (typeof v === 'number' && Number.isFinite(v)) return String(v);
      return `'${String(v).replace(/'/g, "''")}'`;
    });
    return `INSERT INTO "${tableName}" (${safeCols.join(', ')}) VALUES (${vals.join(', ')});`;
  });
  return createStmt + inserts.join('\n') + '\n';
}

// ---------- Canvas & Binary Image Encoders ----------

async function renderFileToCanvas(file: File, options?: ConversionOptions, fillWhite = false): Promise<HTMLCanvasElement> {
  const url = URL.createObjectURL(file);
  const img = new Image();
  try {
    await new Promise((resolve, reject) => {
      img.onload = resolve;
      img.onerror = () => reject(new Error('Failed to load image into canvas'));
      img.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }

  let targetWidth = img.naturalWidth || 800;
  let targetHeight = img.naturalHeight || 600;

  if (options?.maxWidth && targetWidth > options.maxWidth) {
    const scale = options.maxWidth / targetWidth;
    targetWidth = options.maxWidth;
    targetHeight = Math.round(targetHeight * scale);
  }

  const rotation = options?.rotation || 0;
  const isRotated90or270 = rotation === 90 || rotation === 270;

  const canvas = document.createElement('canvas');
  canvas.width = isRotated90or270 ? targetHeight : targetWidth;
  canvas.height = isRotated90or270 ? targetWidth : targetHeight;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context not available');

  if (fillWhite) {
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.save();
  if (rotation !== 0) {
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate((rotation * Math.PI) / 180);
    ctx.drawImage(img, -targetWidth / 2, -targetHeight / 2, targetWidth, targetHeight);
  } else {
    ctx.drawImage(img, 0, 0, targetWidth, targetHeight);
  }
  ctx.restore();

  if (options?.grayscale) {
    const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const v = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
      d[i] = v;
      d[i + 1] = v;
      d[i + 2] = v;
    }
    ctx.putImageData(imgData, 0, 0);
  }

  return canvas;
}

async function convertImageViaCanvas(
  file: File,
  mimeType: string,
  quality: number = 0.92,
  options?: ConversionOptions
): Promise<Blob> {
  const canvas = await renderFileToCanvas(file, options, mimeType === 'image/jpeg');
  const effectiveQuality = options?.quality !== undefined ? options.quality : quality;
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(blob => {
      if (blob) resolve(blob);
      else reject(new Error('Failed to encode image canvas to blob'));
    }, mimeType, effectiveQuality);
  });
}

async function convertImageToBmpBlob(file: File, options?: ConversionOptions): Promise<Blob> {
  const canvas = await renderFileToCanvas(file, options, true);
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const imgData = ctx.getImageData(0, 0, width, height).data;

  const rowStride = (width * 3 + 3) & ~3;
  const pixelArraySize = rowStride * height;
  const fileSize = 54 + pixelArraySize;
  const buffer = new ArrayBuffer(fileSize);
  const view = new DataView(buffer);

  // BITMAPFILEHEADER
  view.setUint8(0, 0x42); // B
  view.setUint8(1, 0x4d); // M
  view.setUint32(2, fileSize, true);
  view.setUint32(10, 54, true);

  // BITMAPINFOHEADER
  view.setUint32(14, 40, true);
  view.setInt32(18, width, true);
  view.setInt32(22, height, true);
  view.setUint16(26, 1, true);
  view.setUint16(28, 24, true);
  view.setUint32(34, pixelArraySize, true);

  const outBytes = new Uint8Array(buffer);
  for (let y = 0; y < height; y++) {
    const srcY = height - 1 - y;
    let dstOffset = 54 + y * rowStride;
    for (let x = 0; x < width; x++) {
      const srcOffset = (srcY * width + x) * 4;
      outBytes[dstOffset++] = imgData[srcOffset + 2]; // B
      outBytes[dstOffset++] = imgData[srcOffset + 1]; // G
      outBytes[dstOffset++] = imgData[srcOffset];     // R
    }
  }
  return new Blob([buffer], { type: 'image/bmp' });
}

async function convertImageToIcoBlob(file: File, options?: ConversionOptions): Promise<Blob> {
  const icoOptions: ConversionOptions = { ...options, maxWidth: Math.min(options?.maxWidth || 256, 256) };
  const canvas = await renderFileToCanvas(file, icoOptions, false);
  // Fit into max 256x256
  let finalCanvas = canvas;
  if (canvas.width > 256 || canvas.height > 256) {
    const scale = Math.min(256 / canvas.width, 256 / canvas.height);
    const resized = document.createElement('canvas');
    resized.width = Math.max(1, Math.round(canvas.width * scale));
    resized.height = Math.max(1, Math.round(canvas.height * scale));
    resized.getContext('2d')!.drawImage(canvas, 0, 0, resized.width, resized.height);
    finalCanvas = resized;
  }

  const pngBlob = await new Promise<Blob>((resolve, reject) => {
    finalCanvas.toBlob(b => (b ? resolve(b) : reject(new Error('Failed to encode ICO frame'))), 'image/png');
  });
  const pngBytes = new Uint8Array(await pngBlob.arrayBuffer());

  // ICO header (6 bytes) + 1 ICONDIRENTRY (16 bytes) + PNG payload
  const totalSize = 22 + pngBytes.length;
  const icoBuf = new ArrayBuffer(totalSize);
  const view = new DataView(icoBuf);
  view.setUint16(0, 0, true); // reserved
  view.setUint16(2, 1, true); // type 1 = ICO
  view.setUint16(4, 1, true); // image count = 1
  view.setUint8(6, finalCanvas.width >= 256 ? 0 : finalCanvas.width);
  view.setUint8(7, finalCanvas.height >= 256 ? 0 : finalCanvas.height);
  view.setUint8(8, 0);
  view.setUint8(9, 0);
  view.setUint16(10, 1, true);
  view.setUint16(12, 32, true);
  view.setUint32(14, pngBytes.length, true);
  view.setUint32(18, 22, true);

  new Uint8Array(icoBuf, 22).set(pngBytes);
  return new Blob([icoBuf], { type: 'image/x-icon' });
}

// ---------- PDF Text & Table Canvas Renderers ----------

async function renderTextToPdf(text: string, title: string): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const canvasWidth = 1240;
  const canvasHeight = 1754;
  const margin = 80;
  const printableWidth = canvasWidth - margin * 2;
  const lineHeight = 34;

  const fontStyle = '22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif';
  const titleStyle = 'bold 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif';

  const measureCanvas = document.createElement('canvas');
  const mCtx = measureCanvas.getContext('2d')!;
  mCtx.font = fontStyle;

  const lines = text.split('\n');
  const wrappedLines: string[] = [];

  for (const rawLine of lines) {
    if (!rawLine.trim()) {
      wrappedLines.push('');
      continue;
    }
    const words = rawLine.split(' ');
    let currentLine = '';
    for (const word of words) {
      const testLine = currentLine ? `${currentLine} ${word}` : word;
      if (mCtx.measureText(testLine).width <= printableWidth) {
        currentLine = testLine;
      } else {
        if (currentLine) wrappedLines.push(currentLine);
        currentLine = word;
      }
    }
    if (currentLine) wrappedLines.push(currentLine);
  }

  const linesPerPage = Math.max(1, Math.floor((canvasHeight - margin * 2 - 60) / lineHeight));
  const totalPages = Math.min(40, Math.max(1, Math.ceil(wrappedLines.length / linesPerPage)));

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvasWidth;
    pageCanvas.height = canvasHeight;
    const ctx = pageCanvas.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    let y = margin;
    if (pageIdx === 0 && title) {
      ctx.fillStyle = '#1e293b';
      ctx.font = titleStyle;
      ctx.textBaseline = 'top';
      ctx.fillText(title, margin, y);
      y += 50;
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(margin, y);
      ctx.lineTo(canvasWidth - margin, y);
      ctx.stroke();
      y += 20;
    }

    ctx.fillStyle = '#0f172a';
    ctx.font = fontStyle;
    ctx.textBaseline = 'top';

    const pageLines = wrappedLines.slice(pageIdx * linesPerPage, (pageIdx + 1) * linesPerPage);
    for (const line of pageLines) {
      if (line) ctx.fillText(line, margin, y);
      y += lineHeight;
    }

    const imgBlob = await new Promise<Blob>(resolve => pageCanvas.toBlob(b => resolve(b!), 'image/jpeg', 0.94));
    const embeddedImg = await pdfDoc.embedJpg(await imgBlob.arrayBuffer());
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawImage(embeddedImg, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

async function renderTableToPdf(rows: any[][], title: string): Promise<Blob> {
  const pdfDoc = await PDFDocument.create();
  const canvasWidth = 1754;
  const canvasHeight = 1240;
  const margin = 60;
  const rowHeight = 40;

  const fontStyle = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif';
  const headerStyle = 'bold 18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif';

  const colCount = Math.min(rows[0]?.length || 1, 8);
  const colWidth = (canvasWidth - margin * 2) / colCount;
  const rowsPerPage = Math.max(1, Math.floor((canvasHeight - margin * 2 - 60) / rowHeight));
  const totalPages = Math.min(30, Math.max(1, Math.ceil(rows.length / rowsPerPage)));

  for (let pageIdx = 0; pageIdx < totalPages; pageIdx++) {
    const pageCanvas = document.createElement('canvas');
    pageCanvas.width = canvasWidth;
    pageCanvas.height = canvasHeight;
    const ctx = pageCanvas.getContext('2d')!;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvasWidth, canvasHeight);

    let y = margin;
    if (pageIdx === 0 && title) {
      ctx.fillStyle = '#1e293b';
      ctx.font = 'bold 28px sans-serif';
      ctx.textBaseline = 'top';
      ctx.fillText(title, margin, y);
      y += 45;
    }

    const pageRows = rows.slice(pageIdx * rowsPerPage, (pageIdx + 1) * rowsPerPage);
    for (let r = 0; r < pageRows.length; r++) {
      const row = pageRows[r] || [];
      const isHeader = pageIdx === 0 && r === 0;
      if (isHeader) {
        ctx.fillStyle = '#f1f5f9';
        ctx.fillRect(margin, y, canvasWidth - margin * 2, rowHeight);
      } else if (r % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(margin, y, canvasWidth - margin * 2, rowHeight);
      }
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1;
      ctx.strokeRect(margin, y, canvasWidth - margin * 2, rowHeight);

      ctx.textBaseline = 'middle';
      for (let c = 0; c < colCount; c++) {
        const cellText = String(row[c] ?? '').trim().substring(0, 40);
        ctx.fillStyle = isHeader ? '#0f172a' : '#334155';
        ctx.font = isHeader ? headerStyle : fontStyle;
        ctx.fillText(cellText, margin + c * colWidth + 10, y + rowHeight / 2);
      }
      y += rowHeight;
    }

    const imgBlob = await new Promise<Blob>(resolve => pageCanvas.toBlob(b => resolve(b!), 'image/jpeg', 0.94));
    const embeddedImg = await pdfDoc.embedJpg(await imgBlob.arrayBuffer());
    const page = pdfDoc.addPage([841.89, 595.28]);
    page.drawImage(embeddedImg, { x: 0, y: 0, width: 841.89, height: 595.28 });
  }

  const pdfBytes = await pdfDoc.save();
  return new Blob([pdfBytes], { type: 'application/pdf' });
}

async function renderTextToImage(text: string, title: string): Promise<Blob> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 1600;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = '#1e293b';
  ctx.font = 'bold 36px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", "Mangal", sans-serif';
  ctx.fillText(title, 80, 100);

  ctx.font = '22px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", "Mangal", sans-serif';
  ctx.fillStyle = '#334155';

  const lines = text.split('\n').slice(0, 45);
  let y = 170;
  for (const line of lines) {
    ctx.fillText(line.substring(0, 90), 80, y);
    y += 32;
  }

  return new Promise<Blob>(resolve => canvas.toBlob(blob => resolve(blob!), 'image/png'));
}
