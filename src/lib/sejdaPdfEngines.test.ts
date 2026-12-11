import test from 'node:test';
import assert from 'node:assert/strict';
import { PDFDocument } from 'pdf-lib';
import {
  parsePageRanges,
  toRoman,
  formatBatesNumber,
  interpolateHeaderFooter,
  computeNupLayout,
  computeAlternateMixOrder,
  computeSplitGroups,
  generateSamplePdfBytes,
  rotatePdfBytes,
  deletePagesBytes,
  extractPagesBytes,
  alternateMixPdfBytes,
  cropPdfBytes,
  resizePdfBytes,
  nupPdfBytes,
  splitInHalfPdfBytes,
  splitByPagesPdfBytes,
  splitBySizePdfBytes,
  addHeaderFooterPdfBytes,
  addPageNumbersPdfBytes,
  addBatesNumberingPdfBytes,
  removeAnnotationsPdfBytes,
  readPdfMetadataBytes,
  editPdfMetadataBytes,
  createFormFieldsPdfBytes,
  readFormFieldsBytes,
  fillFormFieldsPdfBytes,
  flattenAcroFormPdfBytes,
  applyVisualEditsPdfBytes,
  addBookmarksTocPdfBytes,
} from './sejdaPdfHelpers';

// ============================================================================
// 1. PURE HELPER TESTS
// ============================================================================

test('parsePageRanges parses single pages, ranges, open bounds, odd, and even', () => {
  assert.deepEqual(parsePageRanges('1, 3-5, 8', 10), [1, 3, 4, 5, 8]);
  assert.deepEqual(parsePageRanges('8-', 10), [8, 9, 10]);
  assert.deepEqual(parsePageRanges('-3', 10), [1, 2, 3]);
  assert.deepEqual(parsePageRanges('odd', 6), [1, 3, 5]);
  assert.deepEqual(parsePageRanges('even', 6), [2, 4, 6]);
  assert.deepEqual(parsePageRanges('5-3, 99, 0', 6), [3, 4, 5]);
});

test('toRoman converts integers accurately', () => {
  assert.equal(toRoman(1), 'I');
  assert.equal(toRoman(4), 'IV');
  assert.equal(toRoman(9), 'IX');
  assert.equal(toRoman(42), 'XLII');
  assert.equal(toRoman(2026), 'MMXXVI');
  assert.equal(toRoman(14, true), 'xiv');
});

test('formatBatesNumber pads digits and attaches prefix/suffix', () => {
  assert.equal(formatBatesNumber('CASE-', 1, 6), 'CASE-000001');
  assert.equal(formatBatesNumber('EXH_', 42, 4, '-CONF'), 'EXH_0042-CONF');
});

test('interpolateHeaderFooter replaces all supported tokens', () => {
  const result = interpolateHeaderFooter(
    '[FILENAME] | Page [PAGE] of [TOTAL] ([ROMAN]) - [DATE]',
    3,
    10,
    'annual_report.pdf',
    '2026-12-11'
  );
  assert.equal(result, 'annual_report | Page 3 of 10 (III) - 2026-12-11');
});

test('computeNupLayout produces non-overlapping grid cells in PDF coordinates', () => {
  const l4 = computeNupLayout(4, 595, 842, 20, 10, 'horizontal');
  assert.equal(l4.cols, 2);
  assert.equal(l4.rows, 2);
  assert.equal(l4.cells.length, 4);
  // Top-left cell has higher Y than bottom-left cell in PDF coordinates
  assert.ok(l4.cells[0].y > l4.cells[2].y);
  assert.ok(l4.cells[0].x < l4.cells[1].x);

  const l9 = computeNupLayout(9, 595, 842);
  assert.equal(l9.cells.length, 9);
});

test('computeAlternateMixOrder interleaves pages with step and reverseB', () => {
  const normal = computeAlternateMixOrder(3, 3, 1, 1, false);
  assert.deepEqual(
    normal.map(e => `${e.source}${e.pageIndex + 1}`),
    ['A1', 'B1', 'A2', 'B2', 'A3', 'B3']
  );

  const reversed = computeAlternateMixOrder(2, 2, 1, 1, true);
  assert.deepEqual(
    reversed.map(e => `${e.source}${e.pageIndex + 1}`),
    ['A1', 'B2', 'A2', 'B1']
  );
});

test('computeSplitGroups handles every-n, all-single, odd-even, and custom-ranges', () => {
  assert.equal(computeSplitGroups(5, 'all-single').length, 5);
  assert.deepEqual(
    computeSplitGroups(5, 'every-n', { everyN: 2 }).map(g => g.pages),
    [[1, 2], [3, 4], [5]]
  );
  assert.deepEqual(
    computeSplitGroups(4, 'odd-even').map(g => g.pages),
    [[1, 3], [2, 4]]
  );
  assert.deepEqual(
    computeSplitGroups(6, 'custom-ranges', { rangesText: '1-2, 4-6' }).map(g => g.pages),
    [[1, 2], [4, 5, 6]]
  );
});

// ============================================================================
// 2. END-TO-END PDF-LIB BINARY TRANSFORMATION TESTS
// ============================================================================

test('Sejda PDF binary engines transform real multi-page PDFs end-to-end', async () => {
  const sample = await generateSamplePdfBytes();
  const baseDoc = await PDFDocument.load(sample);
  assert.equal(baseDoc.getPageCount(), 4);

  // Rotate PDF
  const rotatedBytes = await rotatePdfBytes(sample, { 1: 90, 2: 180 }, 0);
  const rotatedDoc = await PDFDocument.load(rotatedBytes);
  assert.equal(rotatedDoc.getPage(0).getRotation().angle, 90);
  assert.equal(rotatedDoc.getPage(1).getRotation().angle, 180);
  assert.equal(rotatedDoc.getPage(2).getRotation().angle, 0);

  // Delete Pages
  const deletedBytes = await deletePagesBytes(sample, [2, 4]);
  const deletedDoc = await PDFDocument.load(deletedBytes);
  assert.equal(deletedDoc.getPageCount(), 2);

  // Extract Pages (single & separate)
  const extractedSingle = await extractPagesBytes(sample, [1, 3], false);
  assert.equal(extractedSingle.length, 1);
  assert.equal((await PDFDocument.load(extractedSingle[0].bytes)).getPageCount(), 2);
  const extractedMulti = await extractPagesBytes(sample, [2, 4], true);
  assert.equal(extractedMulti.length, 2);

  // Alternate & Mix PDF
  const mixedBytes = await alternateMixPdfBytes(sample, deletedBytes, 1, 1, true);
  assert.equal((await PDFDocument.load(mixedBytes)).getPageCount(), 6);

  // Crop PDF
  const origSize = baseDoc.getPage(0).getSize();
  const croppedBytes = await cropPdfBytes(sample, { top: 40, right: 30, bottom: 40, left: 30 });
  const croppedDoc = await PDFDocument.load(croppedBytes);
  const croppedSize = croppedDoc.getPage(0).getSize();
  assert.ok(Math.abs(croppedSize.width - (origSize.width - 60)) < 1);
  assert.ok(Math.abs(croppedSize.height - (origSize.height - 80)) < 1);

  // Resize PDF (add margins & standard page size)
  const paddedBytes = await resizePdfBytes(sample, {
    mode: 'add-margins',
    margins: { top: 20, right: 20, bottom: 20, left: 20 },
  });
  const paddedSize = (await PDFDocument.load(paddedBytes)).getPage(0).getSize();
  assert.ok(Math.abs(paddedSize.width - (origSize.width + 40)) < 1);

  const letterBytes = await resizePdfBytes(sample, {
    mode: 'page-size',
    targetSize: 'Letter',
    orientation: 'portrait',
  });
  const letterSize = (await PDFDocument.load(letterBytes)).getPage(0).getSize();
  assert.ok(Math.abs(letterSize.width - 612) < 1);
  assert.ok(Math.abs(letterSize.height - 792) < 1);

  // N-up PDF (4 pages -> 1 sheet in 4-up, 2 sheets in 2-up)
  const nup4 = await nupPdfBytes(sample, { pagesPerSheet: 4, drawBorders: true });
  assert.equal((await PDFDocument.load(nup4)).getPageCount(), 1);
  const nup2 = await nupPdfBytes(sample, { pagesPerSheet: 2 });
  assert.equal((await PDFDocument.load(nup2)).getPageCount(), 2);

  // Split in Half (4 pages -> 8 half-pages)
  const halvedBytes = await splitInHalfPdfBytes(sample, { direction: 'vertical', splitRatio: 0.5 });
  const halvedDoc = await PDFDocument.load(halvedBytes);
  assert.equal(halvedDoc.getPageCount(), 8);
  assert.ok(Math.abs(halvedDoc.getPage(0).getSize().width - origSize.width / 2) < 1);

  // Split by Pages & Split by Size
  const splitParts = await splitByPagesPdfBytes(sample, 'every-n', { everyN: 2 });
  assert.equal(splitParts.length, 2);
  const sizeParts = await splitBySizePdfBytes(sample, 10 * 1024);
  assert.ok(sizeParts.length >= 1);

  // Header & Footer + Page Numbers + Bates Numbering
  const hfBytes = await addHeaderFooterPdfBytes(sample, {
    headerLeft: 'Confidential',
    footerRight: 'Page [PAGE] of [TOTAL]',
    fileName: 'sample.pdf',
  });
  assert.equal((await PDFDocument.load(hfBytes)).getPageCount(), 4);

  const numBytes = await addPageNumbersPdfBytes(sample, {
    position: 'bottom-center',
    format: 'roman',
  });
  assert.equal((await PDFDocument.load(numBytes)).getPageCount(), 4);

  const bates = await addBatesNumberingPdfBytes(
    [
      { name: 'doc1.pdf', bytes: sample },
      { name: 'doc2.pdf', bytes: deletedBytes },
    ],
    {
      prefix: 'LEGAL-',
      startNumber: 100,
      digits: 6,
      position: 'bottom-right',
    }
  );
  assert.equal(bates.files.length, 2);
  assert.equal(bates.lastNumber, 105);

  // Metadata Read / Edit / Strip
  const metaBefore = await readPdfMetadataBytes(sample);
  assert.equal(metaBefore.title, 'Sample Quarterly Operations Report');
  const editedMetaBytes = await editPdfMetadataBytes(sample, { title: 'Updated Title', author: 'QA Suite' });
  const metaAfter = await readPdfMetadataBytes(editedMetaBytes);
  assert.equal(metaAfter.title, 'Updated Title');
  assert.equal(metaAfter.author, 'QA Suite');
  const strippedMetaBytes = await editPdfMetadataBytes(editedMetaBytes, {}, true);
  assert.equal((await readPdfMetadataBytes(strippedMetaBytes)).title, '');

  // Forms: Read existing, Create new, Fill, Flatten
  const initialFields = await readFormFieldsBytes(sample);
  assert.equal(initialFields.length, 3);
  const withNewForm = await createFormFieldsPdfBytes(sample, [
    {
      id: 'f1',
      type: 'text',
      name: 'custom_notes',
      page: 1,
      xRatio: 0.1,
      yRatio: 0.5,
      widthRatio: 0.3,
      heightRatio: 0.04,
      defaultValue: 'Ready',
    },
    {
      id: 'f2',
      type: 'dropdown',
      name: 'priority_select',
      page: 1,
      xRatio: 0.5,
      yRatio: 0.5,
      widthRatio: 0.25,
      heightRatio: 0.04,
      options: ['High', 'Normal', 'Low'],
      defaultValue: 'High',
    },
  ]);
  const fieldsAfterCreate = await readFormFieldsBytes(withNewForm);
  assert.equal(fieldsAfterCreate.length, 5);

  const filled = await fillFormFieldsPdfBytes(
    withNewForm,
    { reviewer_name: 'Aarav Sharma', approved_checkbox: true },
    false
  );
  const fieldsAfterFill = await readFormFieldsBytes(filled);
  assert.equal(fieldsAfterFill.find(f => f.name === 'reviewer_name')?.value, 'Aarav Sharma');
  assert.equal(fieldsAfterFill.find(f => f.name === 'approved_checkbox')?.value, true);

  const flattened = await flattenAcroFormPdfBytes(filled);
  const fieldsAfterFlatten = await readFormFieldsBytes(flattened);
  assert.equal(fieldsAfterFlatten.length, 0);

  // Remove Annotations
  const cleanedAnnots = await removeAnnotationsPdfBytes(sample);
  assert.ok(cleanedAnnots.removedCount >= 1);

  // Visual Edits & Bookmarks TOC
  const visualBytes = await applyVisualEditsPdfBytes(sample, [
    { id: 'v1', type: 'text', page: 1, xRatio: 0.1, yRatio: 0.2, widthRatio: 0.3, heightRatio: 0.05, text: 'Approved' },
    { id: 'v2', type: 'whiteout', page: 1, xRatio: 0.1, yRatio: 0.3, widthRatio: 0.2, heightRatio: 0.04 },
    { id: 'v3', type: 'highlight', page: 1, xRatio: 0.1, yRatio: 0.4, widthRatio: 0.4, heightRatio: 0.03 },
  ]);
  assert.equal((await PDFDocument.load(visualBytes)).getPageCount(), 4);

  const withToc = await addBookmarksTocPdfBytes(
    sample,
    [
      { title: 'Executive Summary', page: 1 },
      { title: 'Financial Schedule', page: 2 },
    ],
    true
  );
  assert.equal((await PDFDocument.load(withToc)).getPageCount(), 5);
});
