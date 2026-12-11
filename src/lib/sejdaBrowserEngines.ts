import * as pdfjsLib from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import JSZip from 'jszip';
import { createWorker } from 'tesseract.js';
import {
  VisualOverlayItem,
  safeWinAnsi,
  STANDARD_PAGE_SIZES,
} from './sejdaPdfHelpers';

pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

// ============================================================================
// BASE64 & ZIP UTILITIES
// ============================================================================

export function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

export function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export async function bundleFilesToZip(files: { name: string; bytes: Uint8Array }[]): Promise<Uint8Array> {
  const zip = new JSZip();
  const used = new Set<string>();
  for (const f of files) {
    let name = f.name;
    let counter = 1;
    while (used.has(name)) {
      const dot = f.name.lastIndexOf('.');
      name = dot > 0 ? `${f.name.slice(0, dot)}_${counter}${f.name.slice(dot)}` : `${f.name}_${counter}`;
      counter++;
    }
    used.add(name);
    zip.file(name, f.bytes);
  }
  return zip.generateAsync({ type: 'uint8array' });
}

// ============================================================================
// PDF.JS RENDERING HELPERS
// ============================================================================

export async function getPdfPageCount(bytes: Uint8Array): Promise<number> {
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const count = pdf.numPages;
  await pdf.destroy();
  return count;
}

export async function renderPdfPageToCanvas(
  bytes: Uint8Array,
  pageNumber: number,
  scale = 1.5
): Promise<{ canvas: HTMLCanvasElement; width: number; height: number }> {
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  try {
    const page = await pdf.getPage(Math.max(1, Math.min(pdf.numPages, pageNumber)));
    const viewport = page.getViewport({ scale });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    await page.render({ canvasContext: ctx, viewport, canvas }).promise;
    return { canvas, width: canvas.width, height: canvas.height };
  } finally {
    await pdf.destroy();
  }
}

export async function renderPdfThumbnails(
  bytes: Uint8Array,
  maxPages = 40,
  scale = 0.35
): Promise<{ page: number; dataUrl: string }[]> {
  const pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
  const out: { page: number; dataUrl: string }[] = [];
  const limit = Math.min(pdf.numPages, maxPages);
  try {
    for (let i = 1; i <= limit; i++) {
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      out.push({ page: i, dataUrl: canvas.toDataURL('image/jpeg', 0.72) });
    }
  } finally {
    await pdf.destroy();
  }
  return out;
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement, quality = 0.88): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Failed to encode canvas'))), 'image/jpeg', quality);
  });
  return new Uint8Array(await blob.arrayBuffer());
}

async function canvasToPngBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(b => (b ? resolve(b) : reject(new Error('Failed to encode PNG'))), 'image/png');
  });
  return new Uint8Array(await blob.arrayBuffer());
}

// ============================================================================
// SERVER GHOSTSCRIPT BRIDGES (PROTECT, UNLOCK, REPAIR, VECTOR GRAYSCALE)
// ============================================================================

async function callServerPdfEndpoint(endpoint: string, payload: Record<string, any>): Promise<Uint8Array> {
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.pdfBase64) {
    throw new Error(data.error || data.details || `Server PDF operation failed (${res.status})`);
  }
  return base64ToUint8(data.pdfBase64);
}

export async function protectPdfEngine(
  inputBytes: Uint8Array,
  options: {
    userPassword: string;
    ownerPassword?: string;
    allowPrint: boolean;
    allowCopy: boolean;
    allowModify: boolean;
  }
): Promise<Uint8Array> {
  if (!options.userPassword.trim() && !options.ownerPassword?.trim()) {
    throw new Error('Please enter at least a User open password or an Owner permissions password.');
  }
  try {
    return await callServerPdfEndpoint('/api/pdf/protect', {
      fileData: uint8ToBase64(inputBytes),
      userPassword: options.userPassword,
      ownerPassword: options.ownerPassword || options.userPassword,
      allowPrint: options.allowPrint,
      allowCopy: options.allowCopy,
      allowModify: options.allowModify,
    });
  } catch (err: any) {
    const msg = String(err?.message || '');
    if (/ghostscript|enoent|not installed|unexpected token|<!doctype|failed to fetch|networkerror|\b(404|502|503|504)\b/i.test(msg)) {
      throw new Error(
        'PDF password protection requires the Node backend with Ghostscript installed (gswin64c on Windows or gs on Linux/macOS).'
      );
    }
    throw err;
  }
}

export async function unlockPdfEngine(
  inputBytes: Uint8Array,
  password: string
): Promise<Uint8Array> {
  try {
    return await callServerPdfEndpoint('/api/pdf/unlock', {
      fileData: uint8ToBase64(inputBytes),
      password,
    });
  } catch (serverErr: any) {
    const serverMsg = String(serverErr?.message || '');
    if (/incorrect pdf password|invalid password|invalidaccess/i.test(serverMsg) || typeof document === 'undefined') {
      throw serverErr;
    }
    // Client-side decryption fallback via pdf.js (renders decrypted pages into an unlocked PDF)
    let pdf: any;
    try {
      pdf = await pdfjsLib.getDocument({
        data: inputBytes.slice(),
        password: password || undefined,
      } as any).promise;
    } catch (pdfErr: any) {
      if (pdfErr?.name === 'PasswordException') {
        throw new Error(
          pdfErr?.code === 1
            ? 'This PDF is password-protected. Please enter the password to unlock it.'
            : 'Incorrect PDF password. Please verify the password and try again.'
        );
      }
      throw serverErr;
    }

    const out = await PDFDocument.create();
    try {
      for (let i = 1; i <= pdf.numPages; i++) {
        const page = await pdf.getPage(i);
        const origVp = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale: 2 });
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.floor(vp.width));
        canvas.height = Math.max(1, Math.floor(vp.height));
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas 2D context is unavailable in this browser.');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvas, canvasContext: ctx, viewport: vp } as any).promise;
        const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
        const jpgBytes = base64ToUint8(dataUrl.split(',')[1]);
        const embedded = await out.embedJpg(jpgBytes);
        const outPage = out.addPage([origVp.width, origVp.height]);
        outPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: origVp.width,
          height: origVp.height,
        });
        canvas.width = 0;
        canvas.height = 0;
      }
      return await out.save();
    } finally {
      if (typeof pdf?.destroy === 'function') {
        await pdf.destroy();
      }
    }
  }
}

export async function repairPdfEngine(
  inputBytes: Uint8Array
): Promise<{ bytes: Uint8Array; engine: string }> {
  try {
    const bytes = await callServerPdfEndpoint('/api/pdf/repair', {
      fileData: uint8ToBase64(inputBytes),
    });
    return { bytes, engine: 'Ghostscript XRef & Stream Reconstructor' };
  } catch {
    // Pure client-side lenient re-serialization fallback
    const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true, throwOnInvalidObject: false });
    const out = await PDFDocument.create();
    const copied = await out.copyPages(doc, doc.getPageIndices());
    copied.forEach(p => out.addPage(p));
    return { bytes: await out.save({ useObjectStreams: true }), engine: 'Client PDF Structure Rebuilder' };
  }
}

export async function grayscalePdfEngine(
  inputBytes: Uint8Array,
  mode: 'vector-gs' | 'raster-canvas' = 'vector-gs',
  onProgress?: (pct: number, msg: string) => void
): Promise<{ bytes: Uint8Array; engine: string }> {
  if (mode === 'vector-gs') {
    try {
      onProgress?.(35, 'Converting color spaces to DeviceGray...');
      const bytes = await callServerPdfEndpoint('/api/pdf/grayscale', {
        fileData: uint8ToBase64(inputBytes),
      });
      onProgress?.(100, 'Grayscale PDF ready');
      return { bytes, engine: 'Vector DeviceGray Engine' };
    } catch {
      // Fall through to client-side raster grayscale
    }
  }

  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const out = await PDFDocument.create();
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(Math.round((i / pdf.numPages) * 90), `Converting page ${i} of ${pdf.numPages} to grayscale...`);
      const page = await pdf.getPage(i);
      const origVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 1.8 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = imgData.data;
      for (let p = 0; p < d.length; p += 4) {
        const lum = Math.round(0.299 * d[p] + 0.587 * d[p + 1] + 0.114 * d[p + 2]);
        d[p] = lum;
        d[p + 1] = lum;
        d[p + 2] = lum;
      }
      ctx.putImageData(imgData, 0, 0);

      const jpgBytes = await canvasToJpegBytes(canvas, 0.88);
      const embedded = await out.embedJpg(jpgBytes);
      const newPage = out.addPage([origVp.width, origVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
    return { bytes: await out.save(), engine: 'Client Luminance Grayscale Engine' };
  } finally {
    await pdf.destroy();
  }
}

// ============================================================================
// FULL RASTER FLATTEN & PERMANENT PIXEL-BURN REDACTION
// ============================================================================

export async function rasterFlattenPdfEngine(
  inputBytes: Uint8Array,
  dpiScale = 1.8,
  onProgress?: (pct: number, msg: string) => void
): Promise<Uint8Array> {
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const out = await PDFDocument.create();
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(Math.round((i / pdf.numPages) * 90), `Flattening page ${i} of ${pdf.numPages}...`);
      const page = await pdf.getPage(i);
      const origVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: dpiScale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const jpgBytes = await canvasToJpegBytes(canvas, 0.9);
      const embedded = await out.embedJpg(jpgBytes);
      const newPage = out.addPage([origVp.width, origVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
    return out.save();
  } finally {
    await pdf.destroy();
  }
}

/**
 * Permanently redacts visual boxes AND optional search keywords by burning black boxes
 * into rasterized page bitmaps so underlying text streams cannot be copied or recovered.
 */
export async function permanentRedactPdfEngine(
  inputBytes: Uint8Array,
  manualBoxes: VisualOverlayItem[],
  keywords: string[],
  onProgress?: (pct: number, msg: string) => void
): Promise<{ bytes: Uint8Array; redactedCount: number }> {
  const cleanKeywords = keywords.map(k => k.trim().toLowerCase()).filter(Boolean);
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const out = await PDFDocument.create();
  let redactedCount = 0;

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(Math.round((i / pdf.numPages) * 90), `Redacting page ${i} of ${pdf.numPages}...`);
      const page = await pdf.getPage(i);
      const origVp = page.getViewport({ scale: 1 });
      const scale = 2.0;
      const vp = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      // 1. Keyword auto-redaction boxes
      if (cleanKeywords.length > 0) {
        const textContent = await page.getTextContent();
        for (const item of textContent.items as any[]) {
          if (!item.str) continue;
          const lower = String(item.str).toLowerCase();
          if (cleanKeywords.some(kw => lower.includes(kw))) {
            const tx = pdfjsLib.Util.transform(vp.transform, item.transform);
            const fontHeight = Math.hypot(tx[2], tx[3]) || 14 * scale;
            const x = tx[4];
            const y = tx[5] - fontHeight;
            const w = Math.max(24, (item.width || item.str.length * 6) * scale);
            ctx.fillStyle = '#000000';
            ctx.fillRect(x - 3, y - 3, w + 6, fontHeight + 8);
            redactedCount++;
          }
        }
      }

      // 2. Manual blackout rectangles for this page
      const pageBoxes = manualBoxes.filter(b => b.page === i);
      for (const box of pageBoxes) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(
          box.xRatio * canvas.width,
          box.yRatio * canvas.height,
          box.widthRatio * canvas.width,
          box.heightRatio * canvas.height
        );
        redactedCount++;
      }

      const jpgBytes = await canvasToJpegBytes(canvas, 0.9);
      const embedded = await out.embedJpg(jpgBytes);
      const newPage = out.addPage([origVp.width, origVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
    return { bytes: await out.save(), redactedCount };
  } finally {
    await pdf.destroy();
  }
}

// ============================================================================
// DESKEW PDF (PROJECTION PROFILE VARIANCE SKEW ESTIMATION + ROTATION)
// ============================================================================

function estimateSkewAngle(canvas: HTMLCanvasElement): number {
  const sampleW = 320;
  const ratio = sampleW / canvas.width;
  const sampleH = Math.max(80, Math.round(canvas.height * ratio));
  const small = document.createElement('canvas');
  small.width = sampleW;
  small.height = sampleH;
  const sCtx = small.getContext('2d')!;
  sCtx.fillStyle = '#ffffff';
  sCtx.fillRect(0, 0, sampleW, sampleH);
  sCtx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const { data } = sCtx.getImageData(0, 0, sampleW, sampleH);

  // Collect dark pixel coordinates
  const darkPixels: [number, number][] = [];
  for (let y = 0; y < sampleH; y += 2) {
    for (let x = 0; x < sampleW; x += 2) {
      const idx = (y * sampleW + x) * 4;
      const lum = 0.299 * data[idx] + 0.587 * data[idx + 1] + 0.114 * data[idx + 2];
      if (lum < 165) darkPixels.push([x - sampleW / 2, y - sampleH / 2]);
    }
  }
  if (darkPixels.length < 30) return 0;

  let bestAngle = 0;
  let bestScore = -1;
  // Sweep -6° to +6° in 0.5° steps; straight text lines maximize horizontal projection variance
  for (let deg = -6; deg <= 6; deg += 0.5) {
    const rad = (deg * Math.PI) / 180;
    const sin = Math.sin(rad);
    const cos = Math.cos(rad);
    const bins = new Int32Array(sampleH);
    for (let k = 0; k < darkPixels.length; k++) {
      const [px, py] = darkPixels[k];
      const ry = Math.round(px * sin + py * cos + sampleH / 2);
      if (ry >= 0 && ry < sampleH) bins[ry]++;
    }
    let score = 0;
    for (let b = 0; b < sampleH; b++) score += bins[b] * bins[b];
    if (score > bestScore) {
      bestScore = score;
      bestAngle = deg;
    }
  }
  return bestAngle;
}

export async function deskewPdfEngine(
  inputBytes: Uint8Array,
  mode: 'auto' | 'manual',
  manualDegrees = 0,
  onProgress?: (pct: number, msg: string) => void
): Promise<{ bytes: Uint8Array; detectedAngles: number[] }> {
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const out = await PDFDocument.create();
  const detectedAngles: number[] = [];

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(Math.round((i / pdf.numPages) * 90), `Straightening page ${i} of ${pdf.numPages}...`);
      const page = await pdf.getPage(i);
      const origVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 1.8 });

      const srcCanvas = document.createElement('canvas');
      srcCanvas.width = Math.round(vp.width);
      srcCanvas.height = Math.round(vp.height);
      const srcCtx = srcCanvas.getContext('2d')!;
      srcCtx.fillStyle = '#ffffff';
      srcCtx.fillRect(0, 0, srcCanvas.width, srcCanvas.height);
      await page.render({ canvasContext: srcCtx, viewport: vp, canvas: srcCanvas }).promise;

      const angle = mode === 'auto' ? estimateSkewAngle(srcCanvas) : manualDegrees;
      detectedAngles.push(angle);

      const dstCanvas = document.createElement('canvas');
      dstCanvas.width = srcCanvas.width;
      dstCanvas.height = srcCanvas.height;
      const dstCtx = dstCanvas.getContext('2d')!;
      dstCtx.fillStyle = '#ffffff';
      dstCtx.fillRect(0, 0, dstCanvas.width, dstCanvas.height);
      dstCtx.translate(dstCanvas.width / 2, dstCanvas.height / 2);
      dstCtx.rotate((angle * Math.PI) / 180);
      dstCtx.drawImage(srcCanvas, -srcCanvas.width / 2, -srcCanvas.height / 2);

      const jpgBytes = await canvasToJpegBytes(dstCanvas, 0.9);
      const embedded = await out.embedJpg(jpgBytes);
      const newPage = out.addPage([origVp.width, origVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });
    }
    return { bytes: await out.save(), detectedAngles };
  } finally {
    await pdf.destroy();
  }
}

// ============================================================================
// SPLIT BY BOOKMARKS & SPLIT BY TEXT (PDF.JS OUTLINE + TEXT CONTENT)
// ============================================================================

export async function splitByBookmarksEngine(
  inputBytes: Uint8Array,
  fallbackSplitEvery = 2
): Promise<{ files: { name: string; bytes: Uint8Array }[]; foundBookmarks: number }> {
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const splitPoints: { pageIndex: number; title: string }[] = [];

  try {
    const outline = await pdf.getOutline();
    if (outline && outline.length > 0) {
      for (const item of outline) {
        let dest: any = item.dest;
        if (typeof dest === 'string') {
          dest = await pdf.getDestination(dest);
        }
        if (Array.isArray(dest) && dest[0]) {
          try {
            const pageIndex = await pdf.getPageIndex(dest[0]);
            if (pageIndex >= 0 && pageIndex < total) {
              splitPoints.push({
                pageIndex,
                title: (item.title || `bookmark_${pageIndex + 1}`).replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 48),
              });
            }
          } catch {
            // Skip invalid destination ref
          }
        }
      }
    }
  } finally {
    await pdf.destroy();
  }

  // Deduplicate and sort split points
  const seen = new Set<number>();
  const uniquePoints = splitPoints
    .sort((a, b) => a.pageIndex - b.pageIndex)
    .filter(p => {
      if (seen.has(p.pageIndex)) return false;
      seen.add(p.pageIndex);
      return true;
    });

  if (uniquePoints.length === 0) {
    // No embedded PDF outline found; split cleanly by fallback page grouping and notify user
    const results: { name: string; bytes: Uint8Array }[] = [];
    const step = Math.max(1, fallbackSplitEvery);
    for (let s = 0; s < total; s += step) {
      const end = Math.min(total - 1, s + step - 1);
      const out = await PDFDocument.create();
      const indices = Array.from({ length: end - s + 1 }, (_, k) => s + k);
      const copied = await out.copyPages(src, indices);
      copied.forEach(p => out.addPage(p));
      results.push({ name: `section_p${s + 1}-${end + 1}.pdf`, bytes: await out.save() });
    }
    return { files: results, foundBookmarks: 0 };
  }

  if (uniquePoints[0].pageIndex > 0) {
    uniquePoints.unshift({ pageIndex: 0, title: 'cover_frontmatter' });
  }

  const files: { name: string; bytes: Uint8Array }[] = [];
  for (let i = 0; i < uniquePoints.length; i++) {
    const start = uniquePoints[i].pageIndex;
    const end = i + 1 < uniquePoints.length ? uniquePoints[i + 1].pageIndex - 1 : total - 1;
    if (end < start) continue;
    const out = await PDFDocument.create();
    const indices = Array.from({ length: end - start + 1 }, (_, k) => start + k);
    const copied = await out.copyPages(src, indices);
    copied.forEach(p => out.addPage(p));
    files.push({
      name: `${String(i + 1).padStart(2, '0')}_${uniquePoints[i].title}.pdf`,
      bytes: await out.save(),
    });
  }

  return { files, foundBookmarks: splitPoints.length };
}

export async function splitByTextEngine(
  inputBytes: Uint8Array,
  matchQuery: string,
  caseSensitive = false
): Promise<{ files: { name: string; bytes: Uint8Array }[]; matchesFound: number }> {
  const query = matchQuery.trim();
  if (!query) {
    throw new Error('Please enter text or a keyword (e.g. "Invoice #" or "Chapter") to split on.');
  }

  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const total = pdf.numPages;
  const splitStarts: number[] = [];

  try {
    const needle = caseSensitive ? query : query.toLowerCase();
    for (let i = 1; i <= total; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      const full = (tc.items as any[]).map(it => it.str || '').join(' ');
      const haystack = caseSensitive ? full : full.toLowerCase();
      if (haystack.includes(needle)) {
        splitStarts.push(i - 1);
      }
    }
  } finally {
    await pdf.destroy();
  }

  if (splitStarts.length === 0) {
    throw new Error(`No pages matched "${query}". Try a different keyword from the document.`);
  }

  const starts = splitStarts[0] === 0 ? splitStarts : [0, ...splitStarts];
  const files: { name: string; bytes: Uint8Array }[] = [];

  for (let i = 0; i < starts.length; i++) {
    const s = starts[i];
    const e = i + 1 < starts.length ? starts[i + 1] - 1 : total - 1;
    if (e < s) continue;
    const out = await PDFDocument.create();
    const indices = Array.from({ length: e - s + 1 }, (_, k) => s + k);
    const copied = await out.copyPages(src, indices);
    copied.forEach(p => out.addPage(p));
    files.push({
      name: `split_match_${i + 1}_p${s + 1}-${e + 1}.pdf`,
      bytes: await out.save(),
    });
  }

  return { files, matchesFound: splitStarts.length };
}

// ============================================================================
// PDF TO JPG / PNG, EXTRACT IMAGES & EXTRACT TEXT
// ============================================================================

export async function pdfToImagesEngine(
  inputBytes: Uint8Array,
  format: 'jpg' | 'png' = 'jpg',
  dpi: 72 | 150 | 300 = 150,
  onProgress?: (pct: number, msg: string) => void
): Promise<{ name: string; bytes: Uint8Array; dataUrl: string }[]> {
  const scale = dpi / 72;
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const results: { name: string; bytes: Uint8Array; dataUrl: string }[] = [];

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(Math.round((i / pdf.numPages) * 95), `Rendering page ${i} of ${pdf.numPages} at ${dpi} DPI...`);
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const bytes = format === 'png' ? await canvasToPngBytes(canvas) : await canvasToJpegBytes(canvas, 0.92);
      const dataUrl = canvas.toDataURL(format === 'png' ? 'image/png' : 'image/jpeg', 0.85);
      results.push({
        name: `page_${String(i).padStart(3, '0')}.${format}`,
        bytes,
        dataUrl,
      });
    }
    return results;
  } finally {
    await pdf.destroy();
  }
}

export async function extractImagesFromPdfEngine(
  inputBytes: Uint8Array,
  mode: 'embedded-or-pages' | 'all-pages' = 'embedded-or-pages',
  onProgress?: (pct: number, msg: string) => void
): Promise<{ images: { name: string; bytes: Uint8Array; dataUrl: string; width: number; height: number }[]; modeUsed: string }> {
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const extracted: { name: string; bytes: Uint8Array; dataUrl: string; width: number; height: number }[] = [];

  try {
    if (mode === 'embedded-or-pages') {
      const seenNames = new Set<string>();
      for (let i = 1; i <= pdf.numPages; i++) {
        onProgress?.(Math.round((i / pdf.numPages) * 70), `Scanning page ${i} for embedded images...`);
        const page = await pdf.getPage(i);
        // Trigger resource loading
        const opList = await page.getOperatorList();
        const vp = page.getViewport({ scale: 1 });
        const tmpCanvas = document.createElement('canvas');
        tmpCanvas.width = Math.max(1, Math.round(vp.width));
        tmpCanvas.height = Math.max(1, Math.round(vp.height));
        const tmpCtx = tmpCanvas.getContext('2d')!;
        await page.render({ canvasContext: tmpCtx, viewport: vp, canvas: tmpCanvas }).promise;

        for (let k = 0; k < opList.fnArray.length; k++) {
          const fn = opList.fnArray[k];
          if (
            fn === pdfjsLib.OPS.paintImageXObject ||
            fn === (pdfjsLib.OPS as Record<string, number>).paintJpegXObject
          ) {
            const imgName = opList.argsArray[k]?.[0];
            if (!imgName || seenNames.has(`${i}_${imgName}`)) continue;
            seenNames.add(`${i}_${imgName}`);
            try {
              const imgObj: any = page.objs.get(imgName);
              if (imgObj && imgObj.width && imgObj.height) {
                const c = document.createElement('canvas');
                c.width = imgObj.width;
                c.height = imgObj.height;
                const ctx = c.getContext('2d')!;
                if (imgObj.bitmap) {
                  ctx.drawImage(imgObj.bitmap, 0, 0);
                } else if (imgObj.data) {
                  const imageData = ctx.createImageData(imgObj.width, imgObj.height);
                  const srcData = imgObj.data;
                  if (srcData.length === imgObj.width * imgObj.height * 4) {
                    imageData.data.set(srcData);
                  } else if (srcData.length === imgObj.width * imgObj.height * 3) {
                    for (let p = 0, q = 0; p < srcData.length; p += 3, q += 4) {
                      imageData.data[q] = srcData[p];
                      imageData.data[q + 1] = srcData[p + 1];
                      imageData.data[q + 2] = srcData[p + 2];
                      imageData.data[q + 3] = 255;
                    }
                  }
                  ctx.putImageData(imageData, 0, 0);
                }
                const bytes = await canvasToPngBytes(c);
                extracted.push({
                  name: `page${i}_img${extracted.length + 1}.png`,
                  bytes,
                  dataUrl: c.toDataURL('image/png'),
                  width: imgObj.width,
                  height: imgObj.height,
                });
              }
            } catch {
              // Ignore inaccessible XObject
            }
          }
        }
      }
    }

    if (extracted.length > 0) {
      return { images: extracted, modeUsed: 'Embedded Image XObjects' };
    }

    // Fallback: export high-res rendered page snapshots
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(Math.round((i / pdf.numPages) * 95), `Exporting page ${i} visual image...`);
      const page = await pdf.getPage(i);
      const vp = page.getViewport({ scale: 2 });
      const c = document.createElement('canvas');
      c.width = Math.round(vp.width);
      c.height = Math.round(vp.height);
      const ctx = c.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
      const bytes = await canvasToPngBytes(c);
      extracted.push({
        name: `page_${i}.png`,
        bytes,
        dataUrl: c.toDataURL('image/png'),
        width: c.width,
        height: c.height,
      });
    }
    return { images: extracted, modeUsed: 'Full-Page High-Res Snapshots (no raster XObjects embedded)' };
  } finally {
    await pdf.destroy();
  }
}

export async function extractTextFromPdfEngine(
  inputBytes: Uint8Array,
  includePageHeaders = true
): Promise<{ text: string; pages: string[] }> {
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const pages: string[] = [];
  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      const page = await pdf.getPage(i);
      const tc = await page.getTextContent();
      const rowMap = new Map<number, { x: number; str: string }[]>();
      for (const item of tc.items as any[]) {
        if (!item.str) continue;
        const y = Math.round((item.transform?.[5] || 0) / 5) * 5;
        const x = item.transform?.[4] || 0;
        if (!rowMap.has(y)) rowMap.set(y, []);
        rowMap.get(y)!.push({ x, str: item.str });
      }
      const lines = Array.from(rowMap.entries())
        .sort((a, b) => b[0] - a[0])
        .map(([, items]) => items.sort((a, b) => a.x - b.x).map(it => it.str).join(' ').trim())
        .filter(Boolean);
      pages.push(lines.join('\n'));
    }
  } finally {
    await pdf.destroy();
  }

  const text = pages
    .map((p, idx) => (includePageHeaders ? `--- Page ${idx + 1} ---\n${p}` : p))
    .join('\n\n');
  return { text, pages };
}

// ============================================================================
// COMPARE PDF (VISUAL PIXEL OVERLAY DIFF + TEXT LINE DIFF)
// ============================================================================

export interface PdfComparisonResult {
  pageCountA: number;
  pageCountB: number;
  pageDiffs: {
    page: number;
    diffPercent: number;
    diffDataUrl: string;
    addedLines: string[];
    removedLines: string[];
  }[];
}

export async function comparePdfsEngine(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  onProgress?: (pct: number, msg: string) => void
): Promise<PdfComparisonResult> {
  const pdfA = await pdfjsLib.getDocument({ data: bytesA.slice() }).promise;
  const pdfB = await pdfjsLib.getDocument({ data: bytesB.slice() }).promise;
  const textA = await extractTextFromPdfEngine(bytesA, false);
  const textB = await extractTextFromPdfEngine(bytesB, false);
  const maxPages = Math.min(20, Math.max(pdfA.numPages, pdfB.numPages));
  const pageDiffs: PdfComparisonResult['pageDiffs'] = [];

  try {
    for (let i = 1; i <= maxPages; i++) {
      onProgress?.(Math.round((i / maxPages) * 90), `Comparing page ${i} of ${maxPages}...`);
      const scale = 1.25;
      const renderOne = async (pdf: any, pNum: number) => {
        if (pNum > pdf.numPages) return null;
        const page = await pdf.getPage(pNum);
        const vp = page.getViewport({ scale });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width);
        c.height = Math.round(vp.height);
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, c.width, c.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: c }).promise;
        return c;
      };

      const cA = await renderOne(pdfA, i);
      const cB = await renderOne(pdfB, i);
      const w = Math.max(cA?.width || 1, cB?.width || 1);
      const h = Math.max(cA?.height || 1, cB?.height || 1);

      const diffCanvas = document.createElement('canvas');
      diffCanvas.width = w;
      diffCanvas.height = h;
      const dCtx = diffCanvas.getContext('2d')!;
      dCtx.fillStyle = '#ffffff';
      dCtx.fillRect(0, 0, w, h);

      const normA = document.createElement('canvas');
      normA.width = w;
      normA.height = h;
      const ctxA = normA.getContext('2d')!;
      ctxA.fillStyle = '#ffffff';
      ctxA.fillRect(0, 0, w, h);
      if (cA) ctxA.drawImage(cA, 0, 0);

      const normB = document.createElement('canvas');
      normB.width = w;
      normB.height = h;
      const ctxB = normB.getContext('2d')!;
      ctxB.fillStyle = '#ffffff';
      ctxB.fillRect(0, 0, w, h);
      if (cB) ctxB.drawImage(cB, 0, 0);

      const dataA = ctxA.getImageData(0, 0, w, h).data;
      const dataB = ctxB.getImageData(0, 0, w, h).data;
      const outImg = dCtx.createImageData(w, h);
      let changedPixels = 0;

      for (let p = 0; p < dataA.length; p += 4) {
        const lumA = (dataA[p] + dataA[p + 1] + dataA[p + 2]) / 3;
        const lumB = (dataB[p] + dataB[p + 1] + dataB[p + 2]) / 3;
        const delta = Math.abs(lumA - lumB);
        if (delta > 28) {
          changedPixels++;
          if (lumA < lumB) {
            // Present in A only (removed) -> crimson tint
            outImg.data[p] = 220;
            outImg.data[p + 1] = 38;
            outImg.data[p + 2] = 38;
            outImg.data[p + 3] = 255;
          } else {
            // Present in B only (added) -> blue tint
            outImg.data[p] = 37;
            outImg.data[p + 1] = 99;
            outImg.data[p + 2] = 235;
            outImg.data[p + 3] = 255;
          }
        } else {
          // Softened shared background
          const soft = Math.min(255, Math.round(lumA * 0.45 + 140));
          outImg.data[p] = soft;
          outImg.data[p + 1] = soft;
          outImg.data[p + 2] = soft;
          outImg.data[p + 3] = 255;
        }
      }
      dCtx.putImageData(outImg, 0, 0);

      const linesA = new Set((textA.pages[i - 1] || '').split('\n').map(l => l.trim()).filter(Boolean));
      const linesB = new Set((textB.pages[i - 1] || '').split('\n').map(l => l.trim()).filter(Boolean));
      const removedLines = Array.from(linesA).filter(l => !linesB.has(l));
      const addedLines = Array.from(linesB).filter(l => !linesA.has(l));

      pageDiffs.push({
        page: i,
        diffPercent: Number(((changedPixels / (w * h)) * 100).toFixed(2)),
        diffDataUrl: diffCanvas.toDataURL('image/png'),
        addedLines,
        removedLines,
      });
    }

    return {
      pageCountA: pdfA.numPages,
      pageCountB: pdfB.numPages,
      pageDiffs,
    };
  } finally {
    await pdfA.destroy();
    await pdfB.destroy();
  }
}

// ============================================================================
// OCR PDF (TESSERACT.JS -> SEARCHABLE PDF WITH INVISIBLE TEXT LAYER + TXT)
// ============================================================================

export async function ocrPdfEngine(
  inputBytes: Uint8Array,
  lang: 'eng' | 'hin' | 'eng+hin' = 'eng',
  onProgress?: (pct: number, msg: string) => void
): Promise<{ pdfBytes: Uint8Array; text: string }> {
  const pdf = await pdfjsLib.getDocument({ data: inputBytes.slice() }).promise;
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const allText: string[] = [];

  onProgress?.(10, `Initializing OCR engine (${lang})...`);
  const worker = await createWorker(lang);

  try {
    for (let i = 1; i <= pdf.numPages; i++) {
      onProgress?.(
        15 + Math.round(((i - 1) / pdf.numPages) * 80),
        `Running OCR on page ${i} of ${pdf.numPages}...`
      );
      const page = await pdf.getPage(i);
      const origVp = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: 2.0 });
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(vp.width);
      canvas.height = Math.round(vp.height);
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: vp, canvas }).promise;

      const { data } = await worker.recognize(canvas);
      const pageText = (data.text || '').trim();
      allText.push(`--- Page ${i} ---\n${pageText}`);

      const jpgBytes = await canvasToJpegBytes(canvas, 0.88);
      const embedded = await out.embedJpg(jpgBytes);
      const newPage = out.addPage([origVp.width, origVp.height]);
      newPage.drawImage(embedded, { x: 0, y: 0, width: origVp.width, height: origVp.height });

      // Embed invisible searchable text layer over the scanned page image
      const lines = pageText.split('\n').filter(Boolean);
      let y = origVp.height - 28;
      for (const line of lines) {
        if (y < 14) break;
        newPage.drawText(safeWinAnsi(line).slice(0, 120), {
          x: 24,
          y,
          size: 9,
          font,
          color: rgb(0, 0, 0),
          opacity: 0.01,
        });
        y -= 13;
      }
    }
    onProgress?.(100, 'Searchable OCR PDF ready');
    return { pdfBytes: await out.save(), text: allText.join('\n\n') };
  } finally {
    await worker.terminate();
    await pdf.destroy();
  }
}

// ============================================================================
// HTML TO PDF ENGINE
// ============================================================================

export async function htmlToPdfEngine(
  htmlContent: string,
  options: {
    pageSize: 'A4' | 'Letter';
    orientation: 'portrait' | 'landscape';
    marginMm: number;
  }
): Promise<Uint8Array> {
  if (!htmlContent.trim()) {
    throw new Error('Please enter HTML markup or upload an .html file.');
  }

  // Try html2pdf.js first for rich CSS layout rendering
  try {
    const html2pdfModule: any = await import('html2pdf.js');
    const html2pdf = html2pdfModule.default || html2pdfModule;

    const container = document.createElement('div');
    container.style.position = 'fixed';
    container.style.left = '-9999px';
    container.style.top = '0';
    container.style.width = options.orientation === 'landscape' ? '1060px' : '794px';
    container.style.background = '#ffffff';
    container.style.color = '#0f172a';
    container.style.padding = '24px';
    container.style.fontFamily = 'system-ui, -apple-system, sans-serif';
    container.innerHTML = htmlContent;
    document.body.appendChild(container);

    try {
      const worker = html2pdf()
        .set({
          margin: options.marginMm,
          filename: 'converted.pdf',
          image: { type: 'jpeg', quality: 0.94 },
          html2canvas: { scale: 2, useCORS: true, backgroundColor: '#ffffff' },
          jsPDF: {
            unit: 'mm',
            format: options.pageSize.toLowerCase(),
            orientation: options.orientation,
          },
        })
        .from(container);
      const ab: ArrayBuffer = await worker.outputPdf('arraybuffer');
      if (ab && ab.byteLength > 200) {
        return new Uint8Array(ab);
      }
    } finally {
      document.body.removeChild(container);
    }
  } catch {
    // Graceful pdf-lib text fallback if html2canvas encounters restricted styles
  }

  const doc = await PDFDocument.create();
  const base = STANDARD_PAGE_SIZES[options.pageSize] || STANDARD_PAGE_SIZES.A4;
  const dims: [number, number] = options.orientation === 'landscape' ? [base[1], base[0]] : [base[0], base[1]];
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const plainText = htmlContent.replace(/<style[\s\S]*?<\/style>/gi, '').replace(/<[^>]+>/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const lines = plainText.split('\n');
  let page = doc.addPage(dims);
  let y = dims[1] - 48;

  for (const line of lines) {
    const safe = safeWinAnsi(line.trim());
    if (!safe) {
      y -= 10;
      continue;
    }
    if (y < 48) {
      page = doc.addPage(dims);
      y = dims[1] - 48;
    }
    page.drawText(safe.slice(0, 100), { x: 42, y, size: 11, font, color: rgb(0.1, 0.12, 0.16) });
    y -= 16;
  }

  return doc.save();
}
