import {
  PDFDocument,
  StandardFonts,
  rgb,
  degrees,
  PDFName,
  PDFPage,
  PDFFont,
  PDFTextField,
  PDFCheckBox,
  PDFDropdown,
} from 'pdf-lib';

// ============================================================================
// 1. PURE CALCULATION & FORMATTING HELPERS (100% deterministic & unit-tested)
// ============================================================================

/**
 * Parses human-readable page ranges like "1, 3-5, 8-" into 1-based sorted unique page numbers.
 */
export function parsePageRanges(input: string, totalPages: number): number[] {
  if (!input.trim() || totalPages <= 0) return [];
  const result = new Set<number>();
  const parts = input.split(/[,;\s]+/).map(s => s.trim()).filter(Boolean);

  for (const part of parts) {
    if (part.toLowerCase() === 'odd') {
      for (let i = 1; i <= totalPages; i += 2) result.add(i);
      continue;
    }
    if (part.toLowerCase() === 'even') {
      for (let i = 2; i <= totalPages; i += 2) result.add(i);
      continue;
    }
    if (part.toLowerCase() === 'all') {
      for (let i = 1; i <= totalPages; i++) result.add(i);
      continue;
    }
    const rangeMatch = part.match(/^(\d*)-(\d*)$/);
    if (rangeMatch) {
      const start = rangeMatch[1] ? parseInt(rangeMatch[1], 10) : 1;
      const end = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : totalPages;
      if (start >= 1 && end >= 1) {
        const lo = Math.max(1, Math.min(start, end));
        const hi = Math.min(totalPages, Math.max(start, end));
        for (let p = lo; p <= hi; p++) result.add(p);
      }
      continue;
    }
    const single = parseInt(part, 10);
    if (!Number.isNaN(single) && single >= 1 && single <= totalPages) {
      result.add(single);
    }
  }

  return Array.from(result).sort((a, b) => a - b);
}

/**
 * Converts a positive integer into uppercase or lowercase Roman numerals.
 */
export function toRoman(num: number, lowercase = false): string {
  if (num <= 0 || num > 3999) return String(num);
  const table: [number, string][] = [
    [1000, 'M'], [900, 'CM'], [500, 'D'], [400, 'CD'],
    [100, 'C'], [90, 'XC'], [50, 'L'], [40, 'XL'],
    [10, 'X'], [9, 'IX'], [5, 'V'], [4, 'IV'], [1, 'I'],
  ];
  let n = Math.floor(num);
  let out = '';
  for (const [val, sym] of table) {
    while (n >= val) {
      out += sym;
      n -= val;
    }
  }
  return lowercase ? out.toLowerCase() : out;
}

/**
 * Formats a legal Bates stamp string, e.g. CASE-000001-CONF.
 */
export function formatBatesNumber(
  prefix: string,
  currentNumber: number,
  digits: number,
  suffix = ''
): string {
  const padded = String(Math.max(0, Math.floor(currentNumber))).padStart(
    Math.max(1, Math.min(12, Math.floor(digits))),
    '0'
  );
  return `${prefix}${padded}${suffix}`;
}

/**
 * Interpolates dynamic placeholders inside Header/Footer text.
 * Supported tokens: [PAGE], [TOTAL], [ROMAN], [FILENAME], [DATE]
 */
export function interpolateHeaderFooter(
  template: string,
  pageNumber: number,
  totalPages: number,
  fileName: string,
  dateStr?: string
): string {
  const cleanName = fileName.replace(/\.pdf$/i, '');
  const resolvedDate = dateStr || new Date().toISOString().slice(0, 10);
  return template
    .replace(/\[PAGE\]/gi, String(pageNumber))
    .replace(/\[TOTAL\]/gi, String(totalPages))
    .replace(/\[ROMAN\]/gi, toRoman(pageNumber))
    .replace(/\[FILENAME\]/gi, cleanName)
    .replace(/\[DATE\]/gi, resolvedDate);
}

export interface NupCell {
  x: number;
  y: number;
  width: number;
  height: number;
  col: number;
  row: number;
}

export type NupCount = 2 | 4 | 6 | 8 | 9;

/**
 * Computes exact cell rectangles (PDF bottom-left origin coordinates) for N-up imposition.
 */
export function computeNupLayout(
  pagesPerSheet: NupCount,
  sheetWidth: number,
  sheetHeight: number,
  margin = 18,
  gutter = 10,
  order: 'horizontal' | 'vertical' = 'horizontal'
): { cols: number; rows: number; cells: NupCell[] } {
  const isLandscape = sheetWidth >= sheetHeight;
  let cols = 2;
  let rows = 1;
  switch (pagesPerSheet) {
    case 2:
      cols = isLandscape ? 2 : 1;
      rows = isLandscape ? 1 : 2;
      break;
    case 4:
      cols = 2;
      rows = 2;
      break;
    case 6:
      cols = isLandscape ? 3 : 2;
      rows = isLandscape ? 2 : 3;
      break;
    case 8:
      cols = isLandscape ? 4 : 2;
      rows = isLandscape ? 2 : 4;
      break;
    case 9:
      cols = 3;
      rows = 3;
      break;
  }

  const usableW = Math.max(10, sheetWidth - margin * 2 - gutter * (cols - 1));
  const usableH = Math.max(10, sheetHeight - margin * 2 - gutter * (rows - 1));
  const cellW = usableW / cols;
  const cellH = usableH / rows;

  const cells: NupCell[] = [];
  if (order === 'horizontal') {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = margin + c * (cellW + gutter);
        // Row 0 is the TOP row in PDF coordinates
        const y = sheetHeight - margin - (r + 1) * cellH - r * gutter;
        cells.push({ x, y, width: cellW, height: cellH, col: c, row: r });
      }
    }
  } else {
    for (let c = 0; c < cols; c++) {
      for (let r = 0; r < rows; r++) {
        const x = margin + c * (cellW + gutter);
        const y = sheetHeight - margin - (r + 1) * cellH - r * gutter;
        cells.push({ x, y, width: cellW, height: cellH, col: c, row: r });
      }
    }
  }

  return { cols, rows, cells };
}

export interface MixEntry {
  source: 'A' | 'B';
  pageIndex: number; // 0-based
}

/**
 * Computes interleaved page sequence for Sejda's Alternate & Mix PDF tool.
 */
export function computeAlternateMixOrder(
  countA: number,
  countB: number,
  stepA = 1,
  stepB = 1,
  reverseB = false
): MixEntry[] {
  const sA = Math.max(1, Math.floor(stepA));
  const sB = Math.max(1, Math.floor(stepB));
  const listA = Array.from({ length: countA }, (_, i) => i);
  const listB = Array.from({ length: countB }, (_, i) => i);
  if (reverseB) listB.reverse();

  const out: MixEntry[] = [];
  let idxA = 0;
  let idxB = 0;

  while (idxA < listA.length || idxB < listB.length) {
    for (let k = 0; k < sA && idxA < listA.length; k++) {
      out.push({ source: 'A', pageIndex: listA[idxA++] });
    }
    for (let k = 0; k < sB && idxB < listB.length; k++) {
      out.push({ source: 'B', pageIndex: listB[idxB++] });
    }
  }

  return out;
}

/**
 * Splits a page count into groups of 1-based page arrays according to mode.
 */
export function computeSplitGroups(
  totalPages: number,
  mode: 'every-n' | 'all-single' | 'odd-even' | 'custom-ranges',
  options: { everyN?: number; rangesText?: string } = {}
): { label: string; pages: number[] }[] {
  if (totalPages <= 0) return [];

  if (mode === 'all-single') {
    return Array.from({ length: totalPages }, (_, i) => ({
      label: `page_${i + 1}`,
      pages: [i + 1],
    }));
  }

  if (mode === 'odd-even') {
    const odd: number[] = [];
    const even: number[] = [];
    for (let p = 1; p <= totalPages; p++) {
      if (p % 2 === 1) odd.push(p);
      else even.push(p);
    }
    const groups: { label: string; pages: number[] }[] = [];
    if (odd.length) groups.push({ label: 'odd_pages', pages: odd });
    if (even.length) groups.push({ label: 'even_pages', pages: even });
    return groups;
  }

  if (mode === 'custom-ranges' && options.rangesText?.trim()) {
    const rawGroups = options.rangesText
      .split(/[,\n]+/)
      .map(s => s.trim())
      .filter(Boolean);
    const groups: { label: string; pages: number[] }[] = [];
    rawGroups.forEach((rg, idx) => {
      const parsed = parsePageRanges(rg, totalPages);
      if (parsed.length > 0) {
        groups.push({ label: `part_${idx + 1}_p${parsed[0]}-${parsed[parsed.length - 1]}`, pages: parsed });
      }
    });
    return groups;
  }

  const step = Math.max(1, Math.floor(options.everyN || 1));
  const groups: { label: string; pages: number[] }[] = [];
  for (let start = 1; start <= totalPages; start += step) {
    const end = Math.min(totalPages, start + step - 1);
    const pages: number[] = [];
    for (let p = start; p <= end; p++) pages.push(p);
    groups.push({ label: `pages_${start}-${end}`, pages });
  }
  return groups;
}

export function hexToPdfRgb(hex: string): { r: number; g: number; b: number } {
  let clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    clean = clean.split('').map(ch => ch + ch).join('');
  }
  const num = parseInt(clean, 16);
  if (Number.isNaN(num)) return { r: 0.1, g: 0.1, b: 0.1 };
  return {
    r: ((num >> 16) & 255) / 255,
    g: ((num >> 8) & 255) / 255,
    b: (num & 255) / 255,
  };
}

export function safeWinAnsi(text: string): string {
  return text
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/\u2013/g, '-')
    .replace(/\u2014/g, '--')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '?');
}

export const STANDARD_PAGE_SIZES: Record<string, [number, number]> = {
  A4: [595.28, 841.89],
  Letter: [612, 792],
  Legal: [612, 1008],
  A3: [841.89, 1190.55],
  A5: [419.53, 595.28],
};

// ============================================================================
// 2. CORE PDF-LIB BINARY TRANSFORMATION ENGINES (Node + Browser Compatible)
// ============================================================================

export async function generateSamplePdfBytes(): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle('Sample Quarterly Operations Report');
  doc.setAuthor('PDF AI Studio');
  doc.setSubject('Interactive Demo Document');
  doc.setKeywords(['sample', 'report', 'pdf', 'sejda']);

  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const form = doc.getForm();

  const sections = [
    {
      heading: 'Chapter 1: Executive Summary',
      body: [
        'This sample 4-page PDF document was generated directly in your browser so you can test every PDF tool immediately.',
        'Invoice #INV-2026-001 — Account Reference: ACCT-88412',
        'Confidential Contact: operations@example.com | Phone: (555) 014-8820',
        'Use this file to try N-up imposition, Bates numbering, cropping, headers & footers, form filling, redaction, or splitting.',
      ],
    },
    {
      heading: 'Chapter 2: Financial & Audit Schedule',
      body: [
        'Quarter Q1 Revenue: $412,500 | Operating Margin: 28.4%',
        'Quarter Q2 Revenue: $468,900 | Operating Margin: 31.2%',
        'Invoice #INV-2026-002 — Vendor Approval Pending',
        'All numeric records are aligned and verified prior to final distribution and archival signing.',
      ],
    },
    {
      heading: 'Chapter 3: Interactive Approval Form',
      body: [
        'Please complete the interactive AcroForm fields below using Fill PDF Forms or flatten them permanently using Flatten PDF.',
        'Reviewer Name and Department fields are genuine PDF AcroForm widgets embedded on this page.',
      ],
    },
    {
      heading: 'Chapter 4: Legal Appendix & Sign-Off',
      body: [
        'Invoice #INV-2026-003 — Final Compliance Release',
        'Authorized Signature Block: Use Sign PDF to place your handwritten or typed signature in the area below.',
        'End of Sample Document — Page 4 of 4.',
      ],
    },
  ];

  sections.forEach((sec, idx) => {
    const page = doc.addPage(STANDARD_PAGE_SIZES.A4);
    const { width, height } = page.getSize();

    // Accent top bar
    page.drawRectangle({
      x: 48,
      y: height - 72,
      width: width - 96,
      height: 4,
      color: rgb(0.15, 0.39, 0.92),
    });

    page.drawText(sec.heading, {
      x: 48,
      y: height - 110,
      size: 20,
      font: bold,
      color: rgb(0.08, 0.11, 0.18),
    });

    page.drawText(`Document Section ${idx + 1} of 4`, {
      x: 48,
      y: height - 134,
      size: 11,
      font,
      color: rgb(0.4, 0.45, 0.55),
    });

    let y = height - 180;
    for (const line of sec.body) {
      page.drawText(line, {
        x: 48,
        y,
        size: 11,
        font,
        color: rgb(0.15, 0.2, 0.28),
        maxWidth: width - 96,
        lineHeight: 16,
      });
      y -= 42;
    }

    // Add real AcroForm fields on page 3
    if (idx === 2) {
      page.drawText('Reviewer Full Name:', { x: 48, y: 470, size: 11, font: bold, color: rgb(0.1, 0.1, 0.1) });
      const nameField = form.createTextField('reviewer_name');
      nameField.setText('');
      nameField.addToPage(page, { x: 48, y: 435, width: 260, height: 26 });

      page.drawText('Department:', { x: 330, y: 470, size: 11, font: bold, color: rgb(0.1, 0.1, 0.1) });
      const deptField = form.createTextField('department');
      deptField.setText('Operations');
      deptField.addToPage(page, { x: 330, y: 435, width: 210, height: 26 });

      const approveBox = form.createCheckBox('approved_checkbox');
      approveBox.addToPage(page, { x: 48, y: 385, width: 18, height: 18 });
      page.drawText('I approve this document for public release', {
        x: 76,
        y: 389,
        size: 11,
        font,
        color: rgb(0.15, 0.2, 0.28),
      });
    }

    // Add signature guide box on page 4
    if (idx === 3) {
      page.drawRectangle({
        x: 48,
        y: 260,
        width: 280,
        height: 80,
        borderColor: rgb(0.7, 0.75, 0.82),
        borderWidth: 1,
        color: rgb(0.97, 0.98, 0.99),
      });
      page.drawText('Authorized Signature Area', {
        x: 60,
        y: 270,
        size: 9,
        font,
        color: rgb(0.5, 0.55, 0.62),
      });
    }

    // Subtle page box marker
    page.drawText(`Page ${idx + 1}`, {
      x: width - 92,
      y: 36,
      size: 9,
      font,
      color: rgb(0.55, 0.6, 0.68),
    });
  });

  return doc.save();
}

export async function rotatePdfBytes(
  inputBytes: Uint8Array,
  rotationsByPage: Record<number, number>, // 1-based page -> delta degrees (90, 180, 270)
  defaultAngle = 0
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  pages.forEach((page, i) => {
    const delta = rotationsByPage[i + 1] ?? defaultAngle;
    if (delta !== 0) {
      const current = page.getRotation().angle;
      page.setRotation(degrees((current + delta + 360) % 360));
    }
  });
  return doc.save();
}

export async function deletePagesBytes(
  inputBytes: Uint8Array,
  pagesToDelete: number[] // 1-based
): Promise<Uint8Array> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const deleteSet = new Set(pagesToDelete);
  const keepIndices: number[] = [];
  for (let i = 0; i < total; i++) {
    if (!deleteSet.has(i + 1)) keepIndices.push(i);
  }
  if (keepIndices.length === 0) {
    throw new Error('Cannot delete all pages from the PDF. At least 1 page must remain.');
  }
  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, keepIndices);
  copied.forEach(p => out.addPage(p));
  return out.save();
}

export async function extractPagesBytes(
  inputBytes: Uint8Array,
  pagesToExtract: number[], // 1-based
  asSeparateFiles = false
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const valid = pagesToExtract.filter(p => p >= 1 && p <= total);
  if (valid.length === 0) {
    throw new Error('Please select at least one valid page to extract.');
  }

  if (asSeparateFiles) {
    const results: { name: string; bytes: Uint8Array }[] = [];
    for (const p of valid) {
      const out = await PDFDocument.create();
      const [copied] = await out.copyPages(src, [p - 1]);
      out.addPage(copied);
      results.push({ name: `page_${p}.pdf`, bytes: await out.save() });
    }
    return results;
  }

  const out = await PDFDocument.create();
  const copied = await out.copyPages(src, valid.map(p => p - 1));
  copied.forEach(p => out.addPage(p));
  return [{ name: `extracted_pages.pdf`, bytes: await out.save() }];
}

export async function alternateMixPdfBytes(
  bytesA: Uint8Array,
  bytesB: Uint8Array,
  stepA = 1,
  stepB = 1,
  reverseB = false
): Promise<Uint8Array> {
  const docA = await PDFDocument.load(bytesA, { ignoreEncryption: true });
  const docB = await PDFDocument.load(bytesB, { ignoreEncryption: true });
  const order = computeAlternateMixOrder(docA.getPageCount(), docB.getPageCount(), stepA, stepB, reverseB);

  const out = await PDFDocument.create();
  for (const entry of order) {
    const src = entry.source === 'A' ? docA : docB;
    const [copied] = await out.copyPages(src, [entry.pageIndex]);
    out.addPage(copied);
  }
  return out.save();
}

export interface CropMargins {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export async function cropPdfBytes(
  inputBytes: Uint8Array,
  margins: CropMargins, // in PDF points (72 pt = 1 inch)
  targetPages?: number[] // 1-based, undefined = all
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const pages = doc.getPages();
  const pageSet = targetPages && targetPages.length > 0 ? new Set(targetPages) : null;

  pages.forEach((page, i) => {
    if (pageSet && !pageSet.has(i + 1)) return;
    const box = page.getCropBox() || page.getMediaBox();
    const newX = box.x + Math.max(0, margins.left);
    const newY = box.y + Math.max(0, margins.bottom);
    const newW = Math.max(36, box.width - Math.max(0, margins.left) - Math.max(0, margins.right));
    const newH = Math.max(36, box.height - Math.max(0, margins.top) - Math.max(0, margins.bottom));
    page.setCropBox(newX, newY, newW, newH);
    page.setMediaBox(newX, newY, newW, newH);
  });

  return doc.save();
}

export async function resizePdfBytes(
  inputBytes: Uint8Array,
  options: {
    mode: 'page-size' | 'add-margins';
    targetSize?: keyof typeof STANDARD_PAGE_SIZES;
    orientation?: 'auto' | 'portrait' | 'landscape';
    margins?: CropMargins;
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const srcPages = src.getPages();

  for (let i = 0; i < srcPages.length; i++) {
    const srcPage = srcPages[i];
    const { width: sw, height: sh } = srcPage.getSize();
    const embedded = await out.embedPage(srcPage);

    if (options.mode === 'add-margins') {
      const m = options.margins || { top: 36, right: 36, bottom: 36, left: 36 };
      const newW = sw + m.left + m.right;
      const newH = sh + m.top + m.bottom;
      const page = out.addPage([newW, newH]);
      page.drawPage(embedded, { x: m.left, y: m.bottom, width: sw, height: sh });
    } else {
      const base = STANDARD_PAGE_SIZES[options.targetSize || 'A4'] || STANDARD_PAGE_SIZES.A4;
      let targetW = base[0];
      let targetH = base[1];
      const isSrcLandscape = sw > sh;
      if (options.orientation === 'landscape' || (options.orientation === 'auto' && isSrcLandscape)) {
        if (targetW < targetH) [targetW, targetH] = [targetH, targetW];
      } else if (options.orientation === 'portrait') {
        if (targetW > targetH) [targetW, targetH] = [targetH, targetW];
      }

      const m = options.margins || { top: 0, right: 0, bottom: 0, left: 0 };
      const availW = Math.max(20, targetW - m.left - m.right);
      const availH = Math.max(20, targetH - m.top - m.bottom);
      const scale = Math.min(availW / sw, availH / sh);
      const drawW = sw * scale;
      const drawH = sh * scale;
      const dx = m.left + (availW - drawW) / 2;
      const dy = m.bottom + (availH - drawH) / 2;

      const page = out.addPage([targetW, targetH]);
      page.drawPage(embedded, { x: dx, y: dy, width: drawW, height: drawH });
    }
  }

  return out.save();
}

export async function nupPdfBytes(
  inputBytes: Uint8Array,
  options: {
    pagesPerSheet: NupCount;
    pageSize?: keyof typeof STANDARD_PAGE_SIZES;
    orientation?: 'landscape' | 'portrait';
    order?: 'horizontal' | 'vertical';
    drawBorders?: boolean;
    margin?: number;
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const srcPages = src.getPages();
  const base = STANDARD_PAGE_SIZES[options.pageSize || 'A4'] || STANDARD_PAGE_SIZES.A4;
  const orientation = options.orientation || (options.pagesPerSheet === 2 || options.pagesPerSheet === 6 || options.pagesPerSheet === 8 ? 'landscape' : 'portrait');
  const sheetW = orientation === 'landscape' ? Math.max(base[0], base[1]) : Math.min(base[0], base[1]);
  const sheetH = orientation === 'landscape' ? Math.min(base[0], base[1]) : Math.max(base[0], base[1]);

  const layout = computeNupLayout(
    options.pagesPerSheet,
    sheetW,
    sheetH,
    options.margin ?? 18,
    10,
    options.order || 'horizontal'
  );

  const embeddedPages = await out.embedPages(srcPages);

  for (let start = 0; start < embeddedPages.length; start += options.pagesPerSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < options.pagesPerSheet; slot++) {
      const idx = start + slot;
      if (idx >= embeddedPages.length) break;
      const emb = embeddedPages[idx];
      const cell = layout.cells[slot];
      const scale = Math.min(cell.width / emb.width, cell.height / emb.height);
      const drawW = emb.width * scale;
      const drawH = emb.height * scale;
      const dx = cell.x + (cell.width - drawW) / 2;
      const dy = cell.y + (cell.height - drawH) / 2;

      sheet.drawPage(emb, { x: dx, y: dy, width: drawW, height: drawH });

      if (options.drawBorders) {
        sheet.drawRectangle({
          x: dx,
          y: dy,
          width: drawW,
          height: drawH,
          borderColor: rgb(0.75, 0.78, 0.82),
          borderWidth: 0.6,
        });
      }
    }
  }

  return out.save();
}

export async function splitInHalfPdfBytes(
  inputBytes: Uint8Array,
  options: {
    direction: 'vertical' | 'horizontal';
    splitRatio?: number; // 0.2 to 0.8, default 0.5
    rightToLeft?: boolean;
    excludePages?: number[];
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const ratio = Math.max(0.2, Math.min(0.8, options.splitRatio ?? 0.5));
  const excludeSet = new Set(options.excludePages || []);
  const total = src.getPageCount();

  for (let i = 0; i < total; i++) {
    if (excludeSet.has(i + 1)) {
      const [single] = await out.copyPages(src, [i]);
      out.addPage(single);
      continue;
    }

    const [p1, p2] = await out.copyPages(src, [i, i]);
    const box = p1.getCropBox() || p1.getMediaBox();

    if (options.direction === 'vertical') {
      const splitW = box.width * ratio;
      const restW = box.width - splitW;
      // Left half
      p1.setCropBox(box.x, box.y, splitW, box.height);
      p1.setMediaBox(box.x, box.y, splitW, box.height);
      // Right half
      p2.setCropBox(box.x + splitW, box.y, restW, box.height);
      p2.setMediaBox(box.x + splitW, box.y, restW, box.height);

      if (options.rightToLeft) {
        out.addPage(p2);
        out.addPage(p1);
      } else {
        out.addPage(p1);
        out.addPage(p2);
      }
    } else {
      const topH = box.height * ratio;
      const bottomH = box.height - topH;
      // Top half (higher y in PDF coordinates)
      p1.setCropBox(box.x, box.y + bottomH, box.width, topH);
      p1.setMediaBox(box.x, box.y + bottomH, box.width, topH);
      // Bottom half
      p2.setCropBox(box.x, box.y, box.width, bottomH);
      p2.setMediaBox(box.x, box.y, box.width, bottomH);

      out.addPage(p1);
      out.addPage(p2);
    }
  }

  return out.save();
}

export async function splitByPagesPdfBytes(
  inputBytes: Uint8Array,
  mode: 'every-n' | 'all-single' | 'odd-even' | 'custom-ranges',
  options: { everyN?: number; rangesText?: string } = {}
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const groups = computeSplitGroups(src.getPageCount(), mode, options);
  const results: { name: string; bytes: Uint8Array }[] = [];

  for (const group of groups) {
    const out = await PDFDocument.create();
    const copied = await out.copyPages(src, group.pages.map(p => p - 1));
    copied.forEach(p => out.addPage(p));
    results.push({ name: `${group.label}.pdf`, bytes: await out.save() });
  }
  return results;
}

export async function splitBySizePdfBytes(
  inputBytes: Uint8Array,
  maxBytesPerChunk: number
): Promise<{ name: string; bytes: Uint8Array }[]> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const limit = Math.max(10 * 1024, maxBytesPerChunk); // minimum 10KB guard
  const results: { name: string; bytes: Uint8Array }[] = [];

  let chunkStart = 0;
  let partNum = 1;

  while (chunkStart < total) {
    let currentDoc = await PDFDocument.create();
    let lastValidBytes: Uint8Array | null = null;
    let endIdx = chunkStart;

    while (endIdx < total) {
      const candidateDoc = await PDFDocument.create();
      const indices = Array.from({ length: endIdx - chunkStart + 1 }, (_, k) => chunkStart + k);
      const copied = await candidateDoc.copyPages(src, indices);
      copied.forEach(p => candidateDoc.addPage(p));
      const candidateBytes = await candidateDoc.save();

      if (candidateBytes.length <= limit || endIdx === chunkStart) {
        currentDoc = candidateDoc;
        lastValidBytes = candidateBytes;
        endIdx++;
        if (candidateBytes.length > limit) break;
      } else {
        break;
      }
    }

    const finalBytes = lastValidBytes || (await currentDoc.save());
    results.push({
      name: `part_${partNum}_p${chunkStart + 1}-${endIdx}.pdf`,
      bytes: finalBytes,
    });
    partNum++;
    chunkStart = endIdx;
  }

  return results;
}

export interface HeaderFooterOptions {
  headerLeft?: string;
  headerCenter?: string;
  headerRight?: string;
  footerLeft?: string;
  footerCenter?: string;
  footerRight?: string;
  fontSize?: number;
  colorHex?: string;
  margin?: number;
  startPage?: number;
  fileName?: string;
}

export async function addHeaderFooterPdfBytes(
  inputBytes: Uint8Array,
  options: HeaderFooterOptions
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const size = options.fontSize ?? 10;
  const margin = options.margin ?? 28;
  const startPage = options.startPage ?? 1;
  const c = hexToPdfRgb(options.colorHex || '#334155');
  const color = rgb(c.r, c.g, c.b);
  const fileName = options.fileName || 'document.pdf';

  const drawSlot = (page: PDFPage, text: string | undefined, align: 'left' | 'center' | 'right', y: number, f: PDFFont) => {
    if (!text?.trim()) return;
    const resolved = safeWinAnsi(text);
    const { width } = page.getSize();
    const tw = f.widthOfTextAtSize(resolved, size);
    let x = margin;
    if (align === 'center') x = (width - tw) / 2;
    else if (align === 'right') x = width - margin - tw;
    page.drawText(resolved, { x: Math.max(8, x), y, size, font: f, color });
  };

  pages.forEach((page, i) => {
    const pageNum = i + 1;
    if (pageNum < startPage) return;
    const { height } = page.getSize();
    const topY = height - margin;
    const bottomY = margin - size * 0.3;

    if (options.headerLeft) drawSlot(page, interpolateHeaderFooter(options.headerLeft, pageNum, total, fileName), 'left', topY, font);
    if (options.headerCenter) drawSlot(page, interpolateHeaderFooter(options.headerCenter, pageNum, total, fileName), 'center', topY, font);
    if (options.headerRight) drawSlot(page, interpolateHeaderFooter(options.headerRight, pageNum, total, fileName), 'right', topY, font);

    if (options.footerLeft) drawSlot(page, interpolateHeaderFooter(options.footerLeft, pageNum, total, fileName), 'left', bottomY, font);
    if (options.footerCenter) drawSlot(page, interpolateHeaderFooter(options.footerCenter, pageNum, total, fileName), 'center', bottomY, font);
    if (options.footerRight) drawSlot(page, interpolateHeaderFooter(options.footerRight, pageNum, total, fileName), 'right', bottomY, font);
  });

  return doc.save();
}

export type StampPosition =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export async function addPageNumbersPdfBytes(
  inputBytes: Uint8Array,
  options: {
    position: StampPosition;
    format: 'number' | 'page-of-total' | 'roman' | 'custom';
    customTemplate?: string;
    startPage?: number;
    startNumber?: number;
    fontSize?: number;
    colorHex?: string;
    margin?: number;
  }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const pages = doc.getPages();
  const total = pages.length;
  const startPage = Math.max(1, options.startPage ?? 1);
  const startNumber = options.startNumber ?? 1;
  const size = options.fontSize ?? 11;
  const margin = options.margin ?? 28;
  const c = hexToPdfRgb(options.colorHex || '#1e293b');
  const color = rgb(c.r, c.g, c.b);

  pages.forEach((page, i) => {
    const pageIdx1 = i + 1;
    if (pageIdx1 < startPage) return;
    const displayNum = startNumber + (pageIdx1 - startPage);
    let label = String(displayNum);
    if (options.format === 'page-of-total') {
      label = `Page ${displayNum} of ${total - startPage + startNumber}`;
    } else if (options.format === 'roman') {
      label = toRoman(displayNum);
    } else if (options.format === 'custom' && options.customTemplate) {
      label = interpolateHeaderFooter(options.customTemplate, displayNum, total, '');
    }

    const safeLabel = safeWinAnsi(label);
    const { width, height } = page.getSize();
    const tw = font.widthOfTextAtSize(safeLabel, size);
    const isTop = options.position.startsWith('top');
    const y = isTop ? height - margin : margin;

    let x = margin;
    if (options.position.endsWith('center')) x = (width - tw) / 2;
    else if (options.position.endsWith('right')) x = width - margin - tw;

    page.drawText(safeLabel, { x: Math.max(8, x), y, size, font, color });
  });

  return doc.save();
}

export async function addBatesNumberingPdfBytes(
  files: { name: string; bytes: Uint8Array }[],
  options: {
    prefix: string;
    suffix?: string;
    startNumber: number;
    digits: number;
    position: StampPosition;
    fontSize?: number;
    colorHex?: string;
    margin?: number;
    mergeOutput?: boolean;
  }
): Promise<{ files: { name: string; bytes: Uint8Array }[]; lastNumber: number }> {
  let counter = options.startNumber;
  const size = options.fontSize ?? 10;
  const margin = options.margin ?? 24;
  const c = hexToPdfRgb(options.colorHex || '#0f172a');
  const color = rgb(c.r, c.g, c.b);

  const stampDoc = async (doc: PDFDocument) => {
    const font = await doc.embedFont(StandardFonts.CourierBold);
    const pages = doc.getPages();
    for (const page of pages) {
      const label = safeWinAnsi(formatBatesNumber(options.prefix, counter++, options.digits, options.suffix || ''));
      const { width, height } = page.getSize();
      const tw = font.widthOfTextAtSize(label, size);
      const isTop = options.position.startsWith('top');
      const y = isTop ? height - margin : margin;
      let x = margin;
      if (options.position.endsWith('center')) x = (width - tw) / 2;
      else if (options.position.endsWith('right')) x = width - margin - tw;

      page.drawText(label, { x: Math.max(8, x), y, size, font, color });
    }
  };

  if (options.mergeOutput && files.length > 1) {
    const merged = await PDFDocument.create();
    for (const f of files) {
      const src = await PDFDocument.load(f.bytes, { ignoreEncryption: true });
      const copied = await merged.copyPages(src, src.getPageIndices());
      copied.forEach(p => merged.addPage(p));
    }
    await stampDoc(merged);
    return {
      files: [{ name: `bates_merged.pdf`, bytes: await merged.save() }],
      lastNumber: counter - 1,
    };
  }

  const outputs: { name: string; bytes: Uint8Array }[] = [];
  for (const f of files) {
    const doc = await PDFDocument.load(f.bytes, { ignoreEncryption: true });
    await stampDoc(doc);
    outputs.push({
      name: `bates_${f.name}`,
      bytes: await doc.save(),
    });
  }
  return { files: outputs, lastNumber: counter - 1 };
}

export async function removeAnnotationsPdfBytes(inputBytes: Uint8Array): Promise<{ bytes: Uint8Array; removedCount: number }> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  let removedCount = 0;
  const annotsKey = PDFName.of('Annots');

  for (const page of doc.getPages()) {
    const annots = page.node.lookup(annotsKey);
    if (annots) {
      // Count items if it's a PDFArray
      if (typeof (annots as any).size === 'function') {
        removedCount += (annots as any).size();
      } else {
        removedCount += 1;
      }
      page.node.delete(annotsKey);
    }
  }

  return { bytes: await doc.save(), removedCount };
}

export interface PdfMetadataInfo {
  title: string;
  author: string;
  subject: string;
  keywords: string;
  creator: string;
  producer: string;
  pageCount: number;
}

export async function readPdfMetadataBytes(inputBytes: Uint8Array): Promise<PdfMetadataInfo> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  return {
    title: doc.getTitle() || '',
    author: doc.getAuthor() || '',
    subject: doc.getSubject() || '',
    keywords: doc.getKeywords() || '',
    creator: doc.getCreator() || '',
    producer: doc.getProducer() || '',
    pageCount: doc.getPageCount(),
  };
}

export async function editPdfMetadataBytes(
  inputBytes: Uint8Array,
  meta: Partial<Omit<PdfMetadataInfo, 'pageCount'>>,
  stripAll = false
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  if (stripAll) {
    doc.setTitle('');
    doc.setAuthor('');
    doc.setSubject('');
    doc.setKeywords([]);
    doc.setCreator('');
    doc.setProducer('');
  } else {
    if (meta.title !== undefined) doc.setTitle(meta.title);
    if (meta.author !== undefined) doc.setAuthor(meta.author);
    if (meta.subject !== undefined) doc.setSubject(meta.subject);
    if (meta.keywords !== undefined) {
      doc.setKeywords(meta.keywords.split(/[,;]+/).map(s => s.trim()).filter(Boolean));
    }
    if (meta.creator !== undefined) doc.setCreator(meta.creator);
    if (meta.producer !== undefined) doc.setProducer(meta.producer);
  }
  return doc.save();
}

export interface FormFieldSpec {
  id: string;
  type: 'text' | 'checkbox' | 'dropdown';
  name: string;
  page: number; // 1-based
  xRatio: number; // 0..1 from left
  yRatio: number; // 0..1 from top
  widthRatio: number; // 0..1
  heightRatio: number; // 0..1
  options?: string[];
  defaultValue?: string;
}

export async function createFormFieldsPdfBytes(
  inputBytes: Uint8Array,
  fields: FormFieldSpec[]
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const form = doc.getForm();
  const pages = doc.getPages();

  for (const field of fields) {
    const page = pages[Math.max(0, Math.min(pages.length - 1, field.page - 1))];
    const { width, height } = page.getSize();
    const w = Math.max(16, field.widthRatio * width);
    const h = Math.max(16, field.heightRatio * height);
    const x = Math.max(0, Math.min(width - w, field.xRatio * width));
    const y = Math.max(0, Math.min(height - h, height - field.yRatio * height - h));
    const safeName = field.name.trim() || `field_${field.id}`;

    if (field.type === 'text') {
      const tf = form.createTextField(safeName);
      if (field.defaultValue) tf.setText(field.defaultValue);
      tf.addToPage(page, { x, y, width: w, height: h });
    } else if (field.type === 'checkbox') {
      const cb = form.createCheckBox(safeName);
      cb.addToPage(page, { x, y, width: Math.min(w, 24), height: Math.min(h, 24) });
      if (field.defaultValue === 'true') cb.check();
    } else if (field.type === 'dropdown') {
      const dd = form.createDropdown(safeName);
      const opts = field.options && field.options.length > 0 ? field.options : ['Option A', 'Option B', 'Option C'];
      dd.addOptions(opts);
      if (field.defaultValue && opts.includes(field.defaultValue)) dd.select(field.defaultValue);
      dd.addToPage(page, { x, y, width: w, height: h });
    }
  }

  return doc.save();
}

export interface DetectedFormField {
  name: string;
  type: 'text' | 'checkbox' | 'dropdown' | 'other';
  value: string | boolean;
  options?: string[];
}

export async function readFormFieldsBytes(inputBytes: Uint8Array): Promise<DetectedFormField[]> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const form = doc.getForm();
  const fields = form.getFields();

  return fields.map(f => {
    const name = f.getName();
    if (f instanceof PDFTextField) {
      return { name, type: 'text', value: f.getText() || '' };
    }
    if (f instanceof PDFCheckBox) {
      return { name, type: 'checkbox', value: f.isChecked() };
    }
    if (f instanceof PDFDropdown) {
      return { name, type: 'dropdown', value: f.getSelected()[0] || '', options: f.getOptions() };
    }
    return { name, type: 'other', value: '' };
  });
}

export async function fillFormFieldsPdfBytes(
  inputBytes: Uint8Array,
  values: Record<string, string | boolean>,
  flattenAfter = false
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const form = doc.getForm();

  for (const field of form.getFields()) {
    const name = field.getName();
    if (!(name in values)) continue;
    const val = values[name];
    try {
      if (field instanceof PDFTextField && typeof val === 'string') {
        field.setText(val);
      } else if (field instanceof PDFCheckBox && typeof val === 'boolean') {
        if (val) field.check();
        else field.uncheck();
      } else if (field instanceof PDFDropdown && typeof val === 'string' && val) {
        field.select(val);
      }
    } catch {
      // Skip incompatible field update gracefully
    }
  }

  if (flattenAfter) {
    form.flatten();
  }

  return doc.save();
}

export async function flattenAcroFormPdfBytes(inputBytes: Uint8Array): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const form = doc.getForm();
  try {
    form.flatten();
  } catch {
    // Document may not have form fields; re-saving still normalizes structure
  }
  return doc.save();
}

export interface VisualOverlayItem {
  id: string;
  type: 'text' | 'whiteout' | 'highlight' | 'rect' | 'signature-text' | 'redact';
  page: number; // 1-based
  xRatio: number; // 0..1 from left
  yRatio: number; // 0..1 from top
  widthRatio: number;
  heightRatio: number;
  text?: string;
  fontSize?: number;
  colorHex?: string;
}

export async function applyVisualEditsPdfBytes(
  inputBytes: Uint8Array,
  overlays: VisualOverlayItem[],
  signaturePngBytes?: Uint8Array | null,
  signaturePlacement?: { page: number; xRatio: number; yRatio: number; widthRatio: number; heightRatio: number; dateLabel?: string }
): Promise<Uint8Array> {
  const doc = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const italicFont = await doc.embedFont(StandardFonts.TimesRomanItalic);
  const pages = doc.getPages();

  for (const item of overlays) {
    const page = pages[Math.max(0, Math.min(pages.length - 1, item.page - 1))];
    const { width, height } = page.getSize();
    const w = item.widthRatio * width;
    const h = item.heightRatio * height;
    const x = item.xRatio * width;
    const yTopPdf = height - item.yRatio * height;
    const yBottomPdf = yTopPdf - h;

    if (item.type === 'whiteout') {
      page.drawRectangle({ x, y: yBottomPdf, width: w, height: h, color: rgb(1, 1, 1) });
    } else if (item.type === 'redact') {
      page.drawRectangle({ x, y: yBottomPdf, width: w, height: h, color: rgb(0, 0, 0) });
    } else if (item.type === 'highlight') {
      const c = hexToPdfRgb(item.colorHex || '#facc15');
      page.drawRectangle({ x, y: yBottomPdf, width: w, height: h, color: rgb(c.r, c.g, c.b), opacity: 0.38 });
    } else if (item.type === 'rect') {
      const c = hexToPdfRgb(item.colorHex || '#2563eb');
      page.drawRectangle({ x, y: yBottomPdf, width: w, height: h, borderColor: rgb(c.r, c.g, c.b), borderWidth: 1.5 });
    } else if (item.type === 'text' || item.type === 'signature-text') {
      const c = hexToPdfRgb(item.colorHex || '#0f172a');
      const fs = item.fontSize || (item.type === 'signature-text' ? 24 : 13);
      page.drawText(safeWinAnsi(item.text || ''), {
        x,
        y: yTopPdf - fs,
        size: fs,
        font: item.type === 'signature-text' ? italicFont : font,
        color: rgb(c.r, c.g, c.b),
      });
    }
  }

  if (signaturePngBytes && signaturePlacement) {
    const page = pages[Math.max(0, Math.min(pages.length - 1, signaturePlacement.page - 1))];
    const { width, height } = page.getSize();
    const pngImg = await doc.embedPng(signaturePngBytes);
    const drawW = signaturePlacement.widthRatio * width;
    const drawH = signaturePlacement.heightRatio * height;
    const x = signaturePlacement.xRatio * width;
    const y = height - signaturePlacement.yRatio * height - drawH;
    page.drawImage(pngImg, { x, y, width: drawW, height: drawH });
    if (signaturePlacement.dateLabel) {
      page.drawText(safeWinAnsi(signaturePlacement.dateLabel), {
        x,
        y: Math.max(8, y - 14),
        size: 9,
        font,
        color: rgb(0.3, 0.35, 0.45),
      });
    }
  }

  return doc.save();
}

export interface BookmarkEntry {
  title: string;
  page: number; // 1-based
}

/**
 * Prepends a clean Table of Contents page summarizing the bookmarks and stores outline metadata.
 */
export async function addBookmarksTocPdfBytes(
  inputBytes: Uint8Array,
  bookmarks: BookmarkEntry[],
  insertTocPage = true
): Promise<Uint8Array> {
  const src = await PDFDocument.load(inputBytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const font = await out.embedFont(StandardFonts.Helvetica);
  const bold = await out.embedFont(StandardFonts.HelveticaBold);

  if (insertTocPage && bookmarks.length > 0) {
    const toc = out.addPage(STANDARD_PAGE_SIZES.A4);
    const { width, height } = toc.getSize();
    toc.drawText('Table of Contents', {
      x: 52,
      y: height - 72,
      size: 20,
      font: bold,
      color: rgb(0.08, 0.11, 0.18),
    });
    toc.drawRectangle({
      x: 52,
      y: height - 84,
      width: width - 104,
      height: 1.5,
      color: rgb(0.15, 0.39, 0.92),
    });

    let y = height - 116;
    bookmarks.forEach((bm, idx) => {
      if (y < 60) return;
      const titleText = safeWinAnsi(`${idx + 1}. ${bm.title}`);
      const pageLabel = `Page ${bm.page + 1}`;
      toc.drawText(titleText, { x: 52, y, size: 11, font, color: rgb(0.12, 0.16, 0.24) });
      const pw = font.widthOfTextAtSize(pageLabel, 11);
      toc.drawText(pageLabel, { x: width - 52 - pw, y, size: 11, font: bold, color: rgb(0.15, 0.39, 0.92) });
      y -= 24;
    });
  }

  const copied = await out.copyPages(src, src.getPageIndices());
  copied.forEach(p => out.addPage(p));
  out.setSubject(`Bookmarks: ${bookmarks.map(b => `${b.title} (p.${b.page})`).join('; ')}`);
  return out.save();
}
