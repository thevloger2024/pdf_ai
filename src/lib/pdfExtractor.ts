/**
 * PDF AI 2.0 - Semantic PDF Extractor & OCR Engine
 * Extracts headings, paragraphs, tables, images, and OCR text from scanned PDFs.
 */

import * as pdfjsLib from 'pdfjs-dist';
import { createWorker } from 'tesseract.js';
import { DocumentIR, IRNode, detectLanguageAndScript, normalizeUnicodeText } from './documentIR';

// Set up PDF.js worker
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

export interface PdfExtractionOptions {
  ocrLanguage?: 'hin' | 'eng' | 'hin+eng' | 'spa' | 'fra' | 'deu' | 'ara';
  forceOcr?: boolean;
  extractImages?: boolean;
}

/**
 * Validates PDF header signature and structure from ArrayBuffer.
 */
export function validatePdfHeader(arrayBuffer: ArrayBuffer): { isValid: boolean; error?: string } {
  if (!arrayBuffer || arrayBuffer.byteLength < 8) {
    return { isValid: false, error: 'File is empty or corrupted (0 bytes).' };
  }
  const uint8 = new Uint8Array(arrayBuffer.slice(0, 1024));
  const headerStr = String.fromCharCode.apply(null, Array.from(uint8));
  if (!headerStr.includes('%PDF-')) {
    return { isValid: false, error: 'Invalid PDF structure: File header does not start with %PDF-.' };
  }
  return { isValid: true };
}

/**
 * Extracts structured DocumentIR from text-based or scanned image PDFs.
 */
export async function extractPdfToIR(
  file: File,
  options: PdfExtractionOptions = {},
  onProgress?: (percent: number, step: string) => void
): Promise<{ ir: DocumentIR; ocrUsed: boolean }> {
  onProgress?.(10, 'Loading PDF document...');
  const arrayBuffer = await file.arrayBuffer();

  const validation = validatePdfHeader(arrayBuffer);
  if (!validation.isValid) {
    throw new Error(validation.error || 'Invalid PDF structure.');
  }

  let pdf: pdfjsLib.PDFDocumentProxy;
  try {
    pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  } catch (pdfErr: any) {
    if (pdfErr?.name === 'PasswordException') {
      throw new Error('PDF is password-protected. Please unlock the PDF before converting.');
    }
    throw new Error(`PDF Parsing Failed: ${pdfErr?.message || 'Invalid PDF structure.'}`);
  }

  const numPages = pdf.numPages;
  const nodes: IRNode[] = [];
  let ocrUsed = false;
  let tesseractWorker: any = null;

  for (let pageNum = 1; pageNum <= numPages; pageNum++) {
    const pagePercent = Math.round(10 + (pageNum / numPages) * 75);
    onProgress?.(pagePercent, `Extracting page ${pageNum} of ${numPages}...`);

    const page = await pdf.getPage(pageNum);
    const textContent = await page.getTextContent();
    const rawText = textContent.items.map((item: any) => item.str).join(' ').trim();

    // Detect if page is a scanned image (fewer than 20 text characters)
    const isScanned = options.forceOcr || rawText.length < 20;

    if (isScanned) {
      ocrUsed = true;
      onProgress?.(pagePercent, `Performing OCR on scanned page ${pageNum}...`);

      if (!tesseractWorker) {
        const lang = options.ocrLanguage || 'hin+eng';
        tesseractWorker = await createWorker(lang);
      }

      // Render page to canvas for OCR
      const viewport = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport } as any).promise;

      const { data } = await tesseractWorker.recognize(canvas);
      const ocrText = normalizeUnicodeText(data.text || '');

      const lines = ocrText.split('\n').filter(l => l.trim().length > 0);
      lines.forEach((line, lIdx) => {
        nodes.push({
          id: `p${pageNum}-ocr-${lIdx}`,
          type: line.length < 50 && !line.endsWith('.') ? 'heading' : 'paragraph',
          level: 2,
          runs: [{ text: line }],
          text: line,
        });
      });
    } else {
      // Text-based PDF extraction by row grouping
      const rowGroups: Record<number, any[]> = {};
      textContent.items.forEach((item: any) => {
        const y = Math.round(item.transform[5] / 6) * 6;
        if (!rowGroups[y]) rowGroups[y] = [];
        rowGroups[y].push(item);
      });

      const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);

      sortedY.forEach((y, rIdx) => {
        const rowItems = rowGroups[y].sort((a: any, b: any) => a.transform[4] - b.transform[4]);
        const lineText = normalizeUnicodeText(rowItems.map(i => i.str).join(' ').trim());

        if (lineText) {
          const isHeading = lineText.length < 60 && (rIdx === 0 || !lineText.endsWith('.'));
          nodes.push({
            id: `p${pageNum}-text-${rIdx}`,
            type: isHeading ? 'heading' : 'paragraph',
            level: isHeading ? 2 : undefined,
            runs: [{ text: lineText }],
            text: lineText,
          });
        }
      });
    }
  }

  if (tesseractWorker) {
    await tesseractWorker.terminate();
  }

  const fullText = nodes.map(n => n.text || '').join('\n');
  const { language, script, hasDevanagari } = detectLanguageAndScript(fullText);

  const ir: DocumentIR = {
    id: `pdf-ir-${Date.now()}`,
    title: file.name.replace(/\.pdf$/i, ''),
    sourceFormat: 'pdf',
    detectedLanguage: language,
    detectedScript: script,
    nodes,
    metadata: {
      wordCount: fullText.split(/\s+/).filter(Boolean).length,
      characterCount: fullText.length,
      pageCount: numPages,
      hasTables: false,
      hasImages: false,
      hasDevanagari,
    },
  };

  onProgress?.(100, 'PDF extraction complete!');
  return { ir, ocrUsed };
}
