import React, { useEffect, useMemo, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Upload,
  FileText,
  Loader2,
  RotateCw,
  Plus,
  Trash2,
  Sparkles,
  ArrowRight,
  Check,
  AlertCircle,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import SEO from '../components/SEO';
import { getSejdaToolById, SEJDA_TOOLS } from '../lib/sejdaToolsCatalog';
import {
  generateSamplePdfBytes,
  parsePageRanges,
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
  CropMargins,
  NupCount,
  StampPosition,
  PdfMetadataInfo,
  FormFieldSpec,
  DetectedFormField,
  VisualOverlayItem,
  BookmarkEntry,
  STANDARD_PAGE_SIZES,
} from '../lib/sejdaPdfHelpers';
import {
  bundleFilesToZip,
  getPdfPageCount,
  renderPdfThumbnails,
  protectPdfEngine,
  unlockPdfEngine,
  repairPdfEngine,
  grayscalePdfEngine,
  rasterFlattenPdfEngine,
  permanentRedactPdfEngine,
  deskewPdfEngine,
  splitByBookmarksEngine,
  splitByTextEngine,
  pdfToImagesEngine,
  extractImagesFromPdfEngine,
  extractTextFromPdfEngine,
  comparePdfsEngine,
  ocrPdfEngine,
  htmlToPdfEngine,
} from '../lib/sejdaBrowserEngines';
import { SignaturePad } from '../components/sejda/SignaturePad';
import { InteractivePdfCanvas } from '../components/sejda/InteractivePdfCanvas';
import { ToolResultPanel, ProcessedOutput } from '../components/sejda/ToolResultPanel';
import { saveToHistory } from '../lib/storage';
import { User } from '../types';

interface LoadedFile {
  name: string;
  bytes: Uint8Array;
  pageCount: number;
}

const DEFAULT_HTML_SAMPLE = `<!DOCTYPE html>
<html>
<head>
  <style>
    body { font-family: Arial, sans-serif; color: #0f172a; line-height: 1.6; }
    h1 { color: #1d4ed8; border-bottom: 2px solid #e2e8f0; padding-bottom: 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 16px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 12px; text-align: left; }
    th { background: #f1f5f9; }
  </style>
</head>
<body>
  <h1>Project Invoice #2026-104</h1>
  <p>Prepared for <strong>Client Operations Team</strong> · Date: 2026-12-11</p>
  <table>
    <thead>
      <tr><th>Deliverable</th><th>Quantity</th><th>Amount</th></tr>
    </thead>
    <tbody>
      <tr><td>PDF Workflow Automation Setup</td><td>1</td><td>$1,200.00</td></tr>
      <tr><td>Document OCR &amp; Indexing</td><td>4</td><td>$480.00</td></tr>
      <tr><td><strong>Total Due</strong></td><td></td><td><strong>$1,680.00</strong></td></tr>
    </tbody>
  </table>
</body>
</html>`;

interface SejdaToolPageProps {
  forcedToolId?: string;
  user?: User | null;
}

export default function SejdaToolPage({ forcedToolId }: SejdaToolPageProps) {
  const { toolId: paramToolId } = useParams<{ toolId: string }>();
  const toolId = forcedToolId || paramToolId || 'nup-pdf';
  const tool = getSejdaToolById(toolId) || SEJDA_TOOLS[0];

  // Loaded file state
  const [files, setFiles] = useState<LoadedFile[]>([]);
  const [secondFile, setSecondFile] = useState<LoadedFile | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [thumbnails, setThumbnails] = useState<{ page: number; dataUrl: string }[]>([]);
  const [isLoadingFile, setIsLoadingFile] = useState(false);

  // Processing & output state
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressMsg, setProgressMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [output, setOutput] = useState<ProcessedOutput | null>(null);

  // --- Tool-specific parameter states ---
  // Rotate / Delete / Extract
  const [rotations, setRotations] = useState<Record<number, number>>({});
  const [selectedPages, setSelectedPages] = useState<number[]>([]);
  const [pageRangeText, setPageRangeText] = useState('1, 3');
  const [extractSeparate, setExtractSeparate] = useState(false);

  // Alternate & Mix
  const [mixStepA, setMixStepA] = useState(1);
  const [mixStepB, setMixStepB] = useState(1);
  const [mixReverseB, setMixReverseB] = useState(false);

  // Crop
  const [cropMargins, setCropMargins] = useState<CropMargins>({ top: 36, right: 36, bottom: 36, left: 36 });
  const [cropPagesText, setCropPagesText] = useState('');

  // Resize
  const [resizeMode, setResizeMode] = useState<'page-size' | 'add-margins'>('page-size');
  const [resizeTarget, setResizeTarget] = useState<keyof typeof STANDARD_PAGE_SIZES>('Letter');
  const [resizeOrientation, setResizeOrientation] = useState<'auto' | 'portrait' | 'landscape'>('auto');
  const [resizeMargins, setResizeMargins] = useState<CropMargins>({ top: 36, right: 36, bottom: 36, left: 36 });

  // N-up
  const [nupCount, setNupCount] = useState<NupCount>(4);
  const [nupPageSize, setNupPageSize] = useState<keyof typeof STANDARD_PAGE_SIZES>('A4');
  const [nupOrientation, setNupOrientation] = useState<'landscape' | 'portrait'>('portrait');
  const [nupOrder, setNupOrder] = useState<'horizontal' | 'vertical'>('horizontal');
  const [nupBorders, setNupBorders] = useState(true);

  // Split in Half
  const [splitHalfDir, setSplitHalfDir] = useState<'vertical' | 'horizontal'>('vertical');
  const [splitHalfRatio, setSplitHalfRatio] = useState(0.5);
  const [splitHalfRtl, setSplitHalfRtl] = useState(false);

  // Split by Pages / Size / Bookmarks / Text
  const [splitPagesMode, setSplitPagesMode] = useState<'every-n' | 'all-single' | 'odd-even' | 'custom-ranges'>('every-n');
  const [splitEveryN, setSplitEveryN] = useState(2);
  const [splitCustomRanges, setSplitCustomRanges] = useState('1-2, 3-4');
  const [splitMaxSize, setSplitMaxSize] = useState(100);
  const [splitSizeUnit, setSplitSizeUnit] = useState<'KB' | 'MB'>('KB');
  const [splitTextQuery, setSplitTextQuery] = useState('Invoice #');
  const [splitTextCase, setSplitTextCase] = useState(false);

  // Header & Footer
  const [headerLeft, setHeaderLeft] = useState('[FILENAME]');
  const [headerCenter, setHeaderCenter] = useState('');
  const [headerRight, setHeaderRight] = useState('[DATE]');
  const [footerLeft, setFooterLeft] = useState('Confidential');
  const [footerCenter, setFooterCenter] = useState('Page [PAGE] of [TOTAL]');
  const [footerRight, setFooterRight] = useState('');
  const [hfFontSize, setHfFontSize] = useState(10);
  const [hfColor, setHfColor] = useState('#334155');
  const [hfStartPage, setHfStartPage] = useState(1);

  // Page Numbers
  const [pnPosition, setPnPosition] = useState<StampPosition>('bottom-center');
  const [pnFormat, setPnFormat] = useState<'number' | 'page-of-total' | 'roman' | 'custom'>('page-of-total');
  const [pnStartPage, setPnStartPage] = useState(1);
  const [pnStartNumber, setPnStartNumber] = useState(1);
  const [pnFontSize, setPnFontSize] = useState(11);

  // Bates Numbering
  const [batesPrefix, setBatesPrefix] = useState('CASE-');
  const [batesSuffix, setBatesSuffix] = useState('');
  const [batesStart, setBatesStart] = useState(1);
  const [batesDigits, setBatesDigits] = useState(6);
  const [batesPosition, setBatesPosition] = useState<StampPosition>('bottom-right');
  const [batesMerge, setBatesMerge] = useState(false);

  // Security (Protect, Unlock, Flatten, Redact)
  const [userPassword, setUserPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [allowPrint, setAllowPrint] = useState(true);
  const [allowCopy, setAllowCopy] = useState(false);
  const [allowModify, setAllowModify] = useState(false);
  const [unlockPassword, setUnlockPassword] = useState('');
  const [flattenMode, setFlattenMode] = useState<'forms' | 'raster'>('forms');
  const [redactKeywords, setRedactKeywords] = useState('Confidential, operations@example.com');

  // Metadata
  const [metaInfo, setMetaInfo] = useState<PdfMetadataInfo>({
    title: '',
    author: '',
    subject: '',
    keywords: '',
    creator: '',
    producer: '',
    pageCount: 0,
  });
  const [stripMetadata, setStripMetadata] = useState(false);

  // Visual Edit / Annotate / Redact / Create Forms / Sign
  const [activeToolBrush, setActiveToolBrush] = useState<'text' | 'whiteout' | 'highlight' | 'rect'>('text');
  const [brushText, setBrushText] = useState('Approved for Release');
  const [brushColor, setBrushColor] = useState('#1d4ed8');
  const [overlays, setOverlays] = useState<VisualOverlayItem[]>([]);

  const [sigBytes, setSigBytes] = useState<Uint8Array | null>(null);
  const [sigPreviewUrl, setSigPreviewUrl] = useState<string | null>(null);
  const [sigPos, setSigPos] = useState({ page: 1, xRatio: 0.1, yRatio: 0.65, widthRatio: 0.34, heightRatio: 0.1 });
  const [sigIncludeDate, setSigIncludeDate] = useState(true);

  const [newFieldType, setNewFieldType] = useState<'text' | 'checkbox' | 'dropdown'>('text');
  const [newFieldName, setNewFieldName] = useState('applicant_name');
  const [newFieldOptions, setNewFieldOptions] = useState('Approved, Pending, Rejected');
  const [placedFields, setPlacedFields] = useState<FormFieldSpec[]>([]);

  const [detectedFields, setDetectedFields] = useState<DetectedFormField[]>([]);
  const [formFillValues, setFormFillValues] = useState<Record<string, string | boolean>>({});
  const [fillFlatten, setFillFlatten] = useState(false);

  // Deskew / Grayscale / OCR / PDF to JPG / Bookmarks / HTML to PDF
  const [grayscaleMode, setGrayscaleMode] = useState<'vector-gs' | 'raster-canvas'>('vector-gs');
  const [deskewMode, setDeskewMode] = useState<'auto' | 'manual'>('auto');
  const [deskewAngle, setDeskewAngle] = useState(2);
  const [ocrLang, setOcrLang] = useState<'eng' | 'hin' | 'eng+hin'>('eng');
  const readQueryImgFormat = (): 'jpg' | 'png' | null => {
    if (typeof window === 'undefined') return null;
    const search = window.location.search || (window.location.hash.includes('?') ? window.location.hash.slice(window.location.hash.indexOf('?')) : '');
    const fmt = new URLSearchParams(search).get('format');
    return fmt === 'png' || fmt === 'jpg' ? fmt : null;
  };
  const [imgFormat, setImgFormat] = useState<'jpg' | 'png'>(() => readQueryImgFormat() ?? 'jpg');
  const currentQueryKey = typeof window !== 'undefined' ? window.location.search + window.location.hash : '';
  useEffect(() => {
    const fmt = readQueryImgFormat();
    if (fmt) setImgFormat(fmt);
  }, [currentQueryKey]);
  const [imgDpi, setImgDpi] = useState<72 | 150 | 300>(150);
  const [bookmarks, setBookmarks] = useState<BookmarkEntry[]>([
    { title: 'Chapter 1: Executive Summary', page: 1 },
    { title: 'Chapter 2: Financial Schedule', page: 2 },
    { title: 'Chapter 3: Approval Form', page: 3 },
    { title: 'Chapter 4: Legal Sign-Off', page: 4 },
  ]);
  const [htmlInput, setHtmlInput] = useState(DEFAULT_HTML_SAMPLE);
  const [htmlPageSize, setHtmlPageSize] = useState<'A4' | 'Letter'>('A4');
  const [htmlOrientation, setHtmlOrientation] = useState<'portrait' | 'landscape'>('portrait');
  const [htmlMarginMm, setHtmlMarginMm] = useState(12);

  // Reset state when switching tools
  useEffect(() => {
    setFiles([]);
    setSecondFile(null);
    setThumbnails([]);
    setCurrentPage(1);
    setOutput(null);
    setErrorMsg(null);
    setRotations({});
    setSelectedPages([]);
    setOverlays([]);
    setPlacedFields([]);
    setDetectedFields([]);
    setFormFillValues({});
  }, [toolId]);

  const primaryFile = files[0] || null;
  const isTwoFileTool = toolId === 'alternate-mix' || toolId === 'compare-pdf';
  const isMultiFileTool = toolId === 'bates-numbering';
  const isHtmlTool = toolId === 'html-to-pdf';
  const needsThumbnails = ['rotate-pdf', 'delete-pages', 'extract-pages'].includes(toolId);
  const needsCanvasPreview = [
    'crop-pdf',
    'split-in-half',
    'edit-pdf',
    'annotate-pdf',
    'redact-pdf',
    'sign-pdf',
    'create-forms',
    'resize-pdf',
    'nup-pdf',
    'header-footer',
    'page-numbers',
    'bates-numbering',
  ].includes(toolId);

  const inspectLoadedPrimary = async (loaded: LoadedFile) => {
    setCurrentPage(toolId === 'sign-pdf' ? loaded.pageCount : 1);
    if (toolId === 'sign-pdf') {
      setSigPos(prev => ({ ...prev, page: loaded.pageCount }));
    }

    if (toolId === 'pdf-metadata') {
      const m = await readPdfMetadataBytes(loaded.bytes);
      setMetaInfo(m);
    }
    if (toolId === 'fill-forms') {
      const flds = await readFormFieldsBytes(loaded.bytes);
      setDetectedFields(flds);
      const init: Record<string, string | boolean> = {};
      flds.forEach(f => {
        init[f.name] = f.value;
      });
      setFormFillValues(init);
    }
    if (needsThumbnails) {
      const thumbs = await renderPdfThumbnails(loaded.bytes, 36, 0.35);
      setThumbnails(thumbs);
    }
  };

  const handleLoadFiles = async (fileList: FileList | null, slot: 'primary' | 'secondary' = 'primary') => {
    if (!fileList || fileList.length === 0) return;
    setIsLoadingFile(true);
    setErrorMsg(null);
    setOutput(null);

    try {
      if (isHtmlTool) {
        const text = await fileList[0].text();
        setHtmlInput(text);
        toast.success(`Loaded ${fileList[0].name}`);
        return;
      }

      const loadedList: LoadedFile[] = [];
      for (const f of Array.from(fileList)) {
        const bytes = new Uint8Array(await f.arrayBuffer());
        let pageCount = 1;
        try {
          pageCount = await getPdfPageCount(bytes);
        } catch {
          // Encrypted or damaged PDF (unlock-pdf / repair-pdf) still loads cleanly!
          pageCount = 0;
        }
        loadedList.push({ name: f.name, bytes, pageCount });
      }

      if (slot === 'secondary') {
        setSecondFile(loadedList[0]);
      } else if (isMultiFileTool) {
        setFiles(prev => [...prev, ...loadedList]);
        if (files.length === 0 && loadedList[0]) {
          await inspectLoadedPrimary(loadedList[0]);
        }
      } else {
        setFiles([loadedList[0]]);
        await inspectLoadedPrimary(loadedList[0]);
      }
      toast.success(`Loaded ${loadedList.length} PDF ${loadedList.length === 1 ? 'file' : 'files'}`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to read uploaded file.');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleLoadSamplePdf = async () => {
    setIsLoadingFile(true);
    setErrorMsg(null);
    setOutput(null);
    try {
      const bytes = await generateSamplePdfBytes();
      const sampleA: LoadedFile = { name: 'sample_report.pdf', bytes, pageCount: 4 };
      setFiles([sampleA]);
      await inspectLoadedPrimary(sampleA);

      if (isTwoFileTool) {
        const modifiedB = await applyVisualEditsPdfBytes(bytes, [
          {
            id: 'diff-marker',
            type: 'text',
            page: 1,
            xRatio: 0.1,
            yRatio: 0.45,
            widthRatio: 0.6,
            heightRatio: 0.05,
            text: 'REVISION B: Updated Q2 Margin 34.5%',
            fontSize: 13,
            colorHex: '#1d4ed8',
          },
        ]);
        setSecondFile({ name: 'sample_report_v2.pdf', bytes: modifiedB, pageCount: 4 });
      }
      toast.success('Sample 4-page PDF loaded');
    } catch (err: any) {
      setErrorMsg(err?.message || 'Failed to generate sample PDF');
    } finally {
      setIsLoadingFile(false);
    }
  };

  const handleCanvasClick = (xRatio: number, yRatio: number) => {
    if (toolId === 'sign-pdf') {
      setSigPos(prev => ({
        ...prev,
        page: currentPage,
        xRatio: Math.max(0, Math.min(1 - prev.widthRatio, xRatio - prev.widthRatio / 2)),
        yRatio: Math.max(0, Math.min(1 - prev.heightRatio, yRatio - prev.heightRatio / 2)),
      }));
      return;
    }

    if (toolId === 'create-forms') {
      const fieldId = `f_${Date.now()}`;
      const uniqueName = newFieldName.trim() || `field_${placedFields.length + 1}`;
      setPlacedFields(prev => [
        ...prev,
        {
          id: fieldId,
          type: newFieldType,
          name: prev.some(p => p.name === uniqueName) ? `${uniqueName}_${prev.length + 1}` : uniqueName,
          page: currentPage,
          xRatio,
          yRatio,
          widthRatio: newFieldType === 'checkbox' ? 0.04 : 0.34,
          heightRatio: newFieldType === 'checkbox' ? 0.03 : 0.038,
          options:
            newFieldType === 'dropdown'
              ? newFieldOptions.split(',').map(s => s.trim()).filter(Boolean)
              : undefined,
        },
      ]);
      return;
    }

    if (toolId === 'redact-pdf') {
      setOverlays(prev => [
        ...prev,
        {
          id: `red_${Date.now()}`,
          type: 'redact',
          page: currentPage,
          xRatio: Math.max(0, xRatio - 0.14),
          yRatio: Math.max(0, yRatio - 0.02),
          widthRatio: 0.28,
          heightRatio: 0.045,
        },
      ]);
      return;
    }

    if (toolId === 'edit-pdf' || toolId === 'annotate-pdf') {
      const mode = toolId === 'annotate-pdf' && activeToolBrush === 'text' ? 'highlight' : activeToolBrush;
      setOverlays(prev => [
        ...prev,
        {
          id: `ov_${Date.now()}`,
          type: mode,
          page: currentPage,
          xRatio,
          yRatio,
          widthRatio: mode === 'highlight' ? 0.36 : 0.3,
          heightRatio: mode === 'highlight' ? 0.032 : 0.045,
          text: mode === 'text' ? brushText || 'Note' : undefined,
          fontSize: 13,
          colorHex: brushColor,
        },
      ]);
    }
  };

  const makeDownloadUrl = (bytes: Uint8Array, mime: string) => {
    return URL.createObjectURL(new Blob([bytes], { type: mime }));
  };

  const baseName = primaryFile ? primaryFile.name.replace(/\.pdf$/i, '') : 'document';

  const handleProcess = async () => {
    setErrorMsg(null);
    setOutput(null);

    if (!isHtmlTool && !primaryFile) {
      setErrorMsg('Please upload a PDF file or click "Load Sample PDF" first.');
      return;
    }
    if (isTwoFileTool && !secondFile) {
      setErrorMsg('Please upload both Document A and Document B to continue.');
      return;
    }

    setIsProcessing(true);
    setProgressMsg(`Running ${tool.name}...`);

    try {
      let result: ProcessedOutput | null = null;

      switch (toolId) {
        case 'rotate-pdf': {
          const outBytes = await rotatePdfBytes(primaryFile!.bytes, rotations, 0);
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_rotated.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: 'PDF pages rotated successfully',
          };
          break;
        }

        case 'delete-pages': {
          const targets = selectedPages.length > 0 ? selectedPages : parsePageRanges(pageRangeText, primaryFile!.pageCount);
          if (targets.length === 0) throw new Error('Select at least one page to delete.');
          const outBytes = await deletePagesBytes(primaryFile!.bytes, targets);
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_trimmed.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: `Removed ${targets.length} ${targets.length === 1 ? 'page' : 'pages'}`,
            details: [`Deleted pages: ${targets.join(', ')}`, `Remaining pages: ${count}`],
          };
          break;
        }

        case 'extract-pages': {
          const targets = selectedPages.length > 0 ? selectedPages : parsePageRanges(pageRangeText, primaryFile!.pageCount);
          const parts = await extractPagesBytes(primaryFile!.bytes, targets, extractSeparate);
          if (parts.length === 1) {
            const count = await getPdfPageCount(parts[0].bytes);
            result = {
              downloadUrl: makeDownloadUrl(parts[0].bytes, 'application/pdf'),
              downloadName: `${baseName}_extracted.pdf`,
              sizeBytes: parts[0].bytes.length,
              pageCountOut: count,
              summary: `Extracted ${targets.length} pages into a new PDF`,
            };
          } else {
            const zipBytes = await bundleFilesToZip(parts);
            result = {
              downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
              downloadName: `${baseName}_extracted_pages.zip`,
              sizeBytes: zipBytes.length,
              summary: `Extracted ${parts.length} separate PDF files`,
              details: parts.map(p => `${p.name} (${(p.bytes.length / 1024).toFixed(1)} KB)`),
            };
          }
          break;
        }

        case 'alternate-mix': {
          const outBytes = await alternateMixPdfBytes(
            primaryFile!.bytes,
            secondFile!.bytes,
            mixStepA,
            mixStepB,
            mixReverseB
          );
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_mixed.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: `Interleaved ${primaryFile!.pageCount} + ${secondFile!.pageCount} pages`,
          };
          break;
        }

        case 'crop-pdf': {
          const targetPages = cropPagesText.trim()
            ? parsePageRanges(cropPagesText, primaryFile!.pageCount)
            : undefined;
          const outBytes = await cropPdfBytes(primaryFile!.bytes, cropMargins, targetPages);
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_cropped.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: 'PDF margins cropped cleanly',
            details: [
              `Trimmed Top ${cropMargins.top}pt, Right ${cropMargins.right}pt, Bottom ${cropMargins.bottom}pt, Left ${cropMargins.left}pt`,
            ],
          };
          break;
        }

        case 'resize-pdf': {
          const outBytes = await resizePdfBytes(primaryFile!.bytes, {
            mode: resizeMode,
            targetSize: resizeTarget,
            orientation: resizeOrientation,
            margins: resizeMargins,
          });
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_resized.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary:
              resizeMode === 'add-margins'
                ? 'Added custom outer page margins'
                : `Resized all pages to ${resizeTarget} (${resizeOrientation})`,
          };
          break;
        }

        case 'nup-pdf': {
          const outBytes = await nupPdfBytes(primaryFile!.bytes, {
            pagesPerSheet: nupCount,
            pageSize: nupPageSize,
            orientation: nupOrientation,
            order: nupOrder,
            drawBorders: nupBorders,
          });
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_${nupCount}up.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: `Combined ${primaryFile!.pageCount} pages into ${count} ${nupCount}-up ${count === 1 ? 'sheet' : 'sheets'}`,
          };
          break;
        }

        case 'split-in-half': {
          const outBytes = await splitInHalfPdfBytes(primaryFile!.bytes, {
            direction: splitHalfDir,
            splitRatio: splitHalfRatio,
            rightToLeft: splitHalfRtl,
          });
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_split_half.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: `Split ${primaryFile!.pageCount} spreads into ${count} individual pages`,
          };
          break;
        }

        case 'split-by-pages': {
          const parts = await splitByPagesPdfBytes(primaryFile!.bytes, splitPagesMode, {
            everyN: splitEveryN,
            rangesText: splitCustomRanges,
          });
          const zipBytes = await bundleFilesToZip(parts);
          result = {
            downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
            downloadName: `${baseName}_split_pages.zip`,
            sizeBytes: zipBytes.length,
            summary: `Split PDF into ${parts.length} files`,
            details: parts.map(p => `${p.name} (${(p.bytes.length / 1024).toFixed(1)} KB)`),
          };
          break;
        }

        case 'split-by-size': {
          const maxBytes = splitSizeUnit === 'MB' ? splitMaxSize * 1024 * 1024 : splitMaxSize * 1024;
          const parts = await splitBySizePdfBytes(primaryFile!.bytes, maxBytes);
          const zipBytes = await bundleFilesToZip(parts);
          result = {
            downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
            downloadName: `${baseName}_split_by_size.zip`,
            sizeBytes: zipBytes.length,
            summary: `Split into ${parts.length} size-bounded PDF chunks`,
            details: parts.map(p => `${p.name} (${(p.bytes.length / 1024).toFixed(1)} KB)`),
          };
          break;
        }

        case 'split-by-bookmarks': {
          const res = await splitByBookmarksEngine(primaryFile!.bytes, 2);
          const zipBytes = await bundleFilesToZip(res.files);
          result = {
            downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
            downloadName: `${baseName}_bookmarks_split.zip`,
            sizeBytes: zipBytes.length,
            summary:
              res.foundBookmarks > 0
                ? `Split into ${res.files.length} files using ${res.foundBookmarks} PDF bookmarks`
                : `No embedded outline found; split cleanly into ${res.files.length} section files`,
            details: res.files.map(p => `${p.name} (${(p.bytes.length / 1024).toFixed(1)} KB)`),
          };
          break;
        }

        case 'split-by-text': {
          const res = await splitByTextEngine(primaryFile!.bytes, splitTextQuery, splitTextCase);
          const zipBytes = await bundleFilesToZip(res.files);
          result = {
            downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
            downloadName: `${baseName}_split_by_text.zip`,
            sizeBytes: zipBytes.length,
            summary: `Found ${res.matchesFound} text matches and created ${res.files.length} PDFs`,
            details: res.files.map(p => `${p.name} (${(p.bytes.length / 1024).toFixed(1)} KB)`),
          };
          break;
        }

        case 'header-footer': {
          const outBytes = await addHeaderFooterPdfBytes(primaryFile!.bytes, {
            headerLeft,
            headerCenter,
            headerRight,
            footerLeft,
            footerCenter,
            footerRight,
            fontSize: hfFontSize,
            colorHex: hfColor,
            startPage: hfStartPage,
            fileName: primaryFile!.name,
          });
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_header_footer.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: 'Applied headers and footers across document',
          };
          break;
        }

        case 'page-numbers': {
          const outBytes = await addPageNumbersPdfBytes(primaryFile!.bytes, {
            position: pnPosition,
            format: pnFormat,
            startPage: pnStartPage,
            startNumber: pnStartNumber,
            fontSize: pnFontSize,
          });
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_numbered.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: 'Stamped page numbers onto PDF',
          };
          break;
        }

        case 'bates-numbering': {
          const res = await addBatesNumberingPdfBytes(
            files.map(f => ({ name: f.name, bytes: f.bytes })),
            {
              prefix: batesPrefix,
              suffix: batesSuffix,
              startNumber: batesStart,
              digits: batesDigits,
              position: batesPosition,
              mergeOutput: batesMerge,
            }
          );
          if (res.files.length === 1) {
            result = {
              downloadUrl: makeDownloadUrl(res.files[0].bytes, 'application/pdf'),
              downloadName: res.files[0].name,
              sizeBytes: res.files[0].bytes.length,
              summary: `Applied Bates numbers ${batesPrefix}${String(batesStart).padStart(batesDigits, '0')} through ${batesPrefix}${String(res.lastNumber).padStart(batesDigits, '0')}`,
            };
          } else {
            const zipBytes = await bundleFilesToZip(res.files);
            result = {
              downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
              downloadName: `bates_numbered_bundle.zip`,
              sizeBytes: zipBytes.length,
              summary: `Bates-stamped ${res.files.length} files (ended at #${res.lastNumber})`,
              details: res.files.map(f => f.name),
            };
          }
          break;
        }

        case 'protect-pdf': {
          const outBytes = await protectPdfEngine(primaryFile!.bytes, {
            userPassword,
            ownerPassword,
            allowPrint,
            allowCopy,
            allowModify,
          });
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_protected.pdf`,
            sizeBytes: outBytes.length,
            summary: 'PDF encrypted with password protection',
            details: [
              `Printing: ${allowPrint ? 'Allowed' : 'Restricted'} · Copying: ${allowCopy ? 'Allowed' : 'Restricted'} · Editing: ${allowModify ? 'Allowed' : 'Restricted'}`,
            ],
          };
          break;
        }

        case 'unlock-pdf': {
          const outBytes = await unlockPdfEngine(primaryFile!.bytes, unlockPassword);
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_unlocked.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: 'Password and permission restrictions removed',
          };
          break;
        }

        case 'repair-pdf': {
          const res = await repairPdfEngine(primaryFile!.bytes);
          const count = await getPdfPageCount(res.bytes);
          result = {
            downloadUrl: makeDownloadUrl(res.bytes, 'application/pdf'),
            downloadName: `${baseName}_repaired.pdf`,
            sizeBytes: res.bytes.length,
            pageCountOut: count,
            summary: 'PDF structure repaired and rebuilt',
            details: [`Engine: ${res.engine}`],
          };
          break;
        }

        case 'grayscale-pdf': {
          const res = await grayscalePdfEngine(primaryFile!.bytes, grayscaleMode, (_p, msg) =>
            setProgressMsg(msg)
          );
          const count = await getPdfPageCount(res.bytes);
          result = {
            downloadUrl: makeDownloadUrl(res.bytes, 'application/pdf'),
            downloadName: `${baseName}_grayscale.pdf`,
            sizeBytes: res.bytes.length,
            pageCountOut: count,
            summary: 'Converted PDF to grayscale',
            details: [`Engine: ${res.engine}`],
          };
          break;
        }

        case 'flatten-pdf': {
          const outBytes =
            flattenMode === 'forms'
              ? await flattenAcroFormPdfBytes(primaryFile!.bytes)
              : await rasterFlattenPdfEngine(primaryFile!.bytes, 1.8, (_p, m) => setProgressMsg(m));
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_flattened.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary:
              flattenMode === 'forms'
                ? 'Flattened interactive form fields into static content'
                : 'Rasterized and flattened all PDF pages permanently',
          };
          break;
        }

        case 'remove-annotations': {
          const res = await removeAnnotationsPdfBytes(primaryFile!.bytes);
          result = {
            downloadUrl: makeDownloadUrl(res.bytes, 'application/pdf'),
            downloadName: `${baseName}_no_annotations.pdf`,
            sizeBytes: res.bytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: `Removed ${res.removedCount} annotation ${res.removedCount === 1 ? 'object' : 'objects'}`,
          };
          break;
        }

        case 'pdf-metadata': {
          const outBytes = await editPdfMetadataBytes(primaryFile!.bytes, metaInfo, stripMetadata);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_metadata.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: stripMetadata ? 'Stripped all PDF metadata properties' : 'Updated PDF metadata tags',
          };
          break;
        }

        case 'edit-pdf':
        case 'annotate-pdf': {
          if (overlays.length === 0) {
            throw new Error('Click anywhere on the PDF preview to place at least one edit or annotation.');
          }
          const outBytes = await applyVisualEditsPdfBytes(primaryFile!.bytes, overlays);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_edited.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: `Saved PDF with ${overlays.length} visual ${overlays.length === 1 ? 'edit' : 'edits'}`,
          };
          break;
        }

        case 'sign-pdf': {
          if (!sigBytes) {
            throw new Error('Please draw, type, or upload a signature first.');
          }
          const outBytes = await applyVisualEditsPdfBytes(primaryFile!.bytes, [], sigBytes, {
            ...sigPos,
            dateLabel: sigIncludeDate ? `Signed on ${new Date().toISOString().slice(0, 10)}` : undefined,
          });
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_signed.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: `Signed PDF on page ${sigPos.page}`,
          };
          break;
        }

        case 'create-forms': {
          if (placedFields.length === 0) {
            throw new Error('Click anywhere on the PDF preview to add at least one form field.');
          }
          const outBytes = await createFormFieldsPdfBytes(primaryFile!.bytes, placedFields);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_fillable.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: `Created ${placedFields.length} fillable AcroForm ${placedFields.length === 1 ? 'field' : 'fields'}`,
            details: placedFields.map(f => `${f.name} (${f.type}, page ${f.page})`),
          };
          break;
        }

        case 'fill-forms': {
          const outBytes = await fillFormFieldsPdfBytes(primaryFile!.bytes, formFillValues, fillFlatten);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_filled.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: fillFlatten ? 'Filled and flattened PDF form' : 'Saved filled PDF form',
          };
          break;
        }

        case 'redact-pdf': {
          const kws = redactKeywords.split(',').map(s => s.trim()).filter(Boolean);
          if (overlays.length === 0 && kws.length === 0) {
            throw new Error('Add at least one blackout box on the preview or enter keywords to redact.');
          }
          const res = await permanentRedactPdfEngine(primaryFile!.bytes, overlays, kws, (_p, m) =>
            setProgressMsg(m)
          );
          result = {
            downloadUrl: makeDownloadUrl(res.bytes, 'application/pdf'),
            downloadName: `${baseName}_redacted.pdf`,
            sizeBytes: res.bytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: `Permanently redacted ${res.redactedCount} sensitive areas`,
            details: ['Redacted regions were permanently rasterized so underlying text cannot be recovered.'],
          };
          break;
        }

        case 'deskew-pdf': {
          const res = await deskewPdfEngine(primaryFile!.bytes, deskewMode, deskewAngle, (_p, m) =>
            setProgressMsg(m)
          );
          result = {
            downloadUrl: makeDownloadUrl(res.bytes, 'application/pdf'),
            downloadName: `${baseName}_deskewed.pdf`,
            sizeBytes: res.bytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: 'Straightened scanned PDF pages',
            details: [
              `Applied rotation angles: ${res.detectedAngles.map((a, i) => `P${i + 1}: ${a.toFixed(1)}°`).join(', ')}`,
            ],
          };
          break;
        }

        case 'ocr-pdf': {
          const res = await ocrPdfEngine(primaryFile!.bytes, ocrLang, (_p, m) => setProgressMsg(m));
          result = {
            downloadUrl: makeDownloadUrl(res.pdfBytes, 'application/pdf'),
            downloadName: `${baseName}_searchable_ocr.pdf`,
            sizeBytes: res.pdfBytes.length,
            pageCountOut: primaryFile!.pageCount,
            summary: 'OCR completed — Searchable PDF ready',
            extractedText: res.text,
          };
          break;
        }

        case 'pdf-to-jpg': {
          const imgs = await pdfToImagesEngine(primaryFile!.bytes, imgFormat, imgDpi, (_p, m) =>
            setProgressMsg(m)
          );
          const zipBytes = await bundleFilesToZip(imgs.map(i => ({ name: i.name, bytes: i.bytes })));
          result = {
            downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
            downloadName: `${baseName}_${imgFormat}_${imgDpi}dpi.zip`,
            sizeBytes: zipBytes.length,
            summary: `Rendered ${imgs.length} ${imgFormat.toUpperCase()} images at ${imgDpi} DPI`,
            galleryImages: imgs,
          };
          break;
        }

        case 'extract-images': {
          const res = await extractImagesFromPdfEngine(primaryFile!.bytes, 'embedded-or-pages', (_p, m) =>
            setProgressMsg(m)
          );
          const zipBytes = await bundleFilesToZip(res.images.map(i => ({ name: i.name, bytes: i.bytes })));
          result = {
            downloadUrl: makeDownloadUrl(zipBytes, 'application/zip'),
            downloadName: `${baseName}_images.zip`,
            sizeBytes: zipBytes.length,
            summary: `Extracted ${res.images.length} images`,
            details: [`Extraction method: ${res.modeUsed}`],
            galleryImages: res.images,
          };
          break;
        }

        case 'pdf-to-text': {
          const res = await extractTextFromPdfEngine(primaryFile!.bytes, true);
          const txtBytes = new TextEncoder().encode(res.text);
          result = {
            downloadUrl: makeDownloadUrl(txtBytes, 'text/plain;charset=utf-8'),
            downloadName: `${baseName}.txt`,
            sizeBytes: txtBytes.length,
            summary: `Extracted text from ${res.pages.length} PDF pages`,
            extractedText: res.text,
          };
          break;
        }

        case 'bookmarks': {
          const validBms = bookmarks.filter(b => b.title.trim() && b.page >= 1);
          const outBytes = await addBookmarksTocPdfBytes(primaryFile!.bytes, validBms, true);
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `${baseName}_with_bookmarks.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: `Added ${validBms.length} bookmarks and Table of Contents page`,
          };
          break;
        }

        case 'compare-pdf': {
          const comp = await comparePdfsEngine(primaryFile!.bytes, secondFile!.bytes, (_p, m) =>
            setProgressMsg(m)
          );
          result = {
            summary: `Compared ${comp.pageDiffs.length} pages visually and textually`,
            comparison: comp,
          };
          break;
        }

        case 'html-to-pdf': {
          const outBytes = await htmlToPdfEngine(htmlInput, {
            pageSize: htmlPageSize,
            orientation: htmlOrientation,
            marginMm: htmlMarginMm,
          });
          const count = await getPdfPageCount(outBytes);
          result = {
            downloadUrl: makeDownloadUrl(outBytes, 'application/pdf'),
            downloadName: `webpage_converted.pdf`,
            sizeBytes: outBytes.length,
            pageCountOut: count,
            summary: 'Converted HTML markup to PDF',
          };
          break;
        }

        default:
          throw new Error(`Unsupported tool engine: ${toolId}`);
      }

      if (result) {
        setOutput(result);
        toast.success(result.summary);
        const outName = result.downloadName || primaryFile?.name || 'output.pdf';
        if (result.downloadUrl) {
          fetch(result.downloadUrl)
            .then((r) => r.blob())
            .then((blob) => saveToHistory(outName, blob, tool.name))
            .catch(() => {});
        } else if (result.extractedText) {
          const textBlob = new Blob([result.extractedText], { type: 'text/plain;charset=utf-8' });
          saveToHistory(outName, textBlob, tool.name).catch(() => {});
        }
      }
    } catch (err: any) {
      const msg = err?.message || 'Processing failed. Please check your inputs and try again.';
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setIsProcessing(false);
      setProgressMsg('');
    }
  };

  const relatedTools = useMemo(
    () =>
      SEJDA_TOOLS.filter(t => t.category === tool.category && t.id !== tool.id).slice(0, 4),
    [tool]
  );

  const Icon = tool.icon;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 w-full">
      <SEO title={`${tool.name} - PDF AI`} description={tool.description} />

      {/* Tool Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-6 border-b border-slate-200 dark:border-slate-800 mb-8">
        <div className="flex items-start gap-4">
          <div className={`w-12 h-12 rounded-xl ${tool.bgColor} flex items-center justify-center shrink-0 border border-slate-200/80 dark:border-slate-700/80`}>
            <Icon className={`w-6 h-6 ${tool.color}`} />
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-2 mb-1">
              <Link to="/" className="hover:text-blue-600 dark:hover:text-blue-400">All Tools</Link>
              <span aria-hidden="true">/</span>
              <span className="capitalize">{tool.category.replace('_', ' ')}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono">{tool.sourceFormats.join(', ')} → {tool.targetFormats.join(', ')}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight">
              {tool.name}
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400 mt-1 max-w-2xl">
              {tool.description}
            </p>
          </div>
        </div>

        {!isHtmlTool && (
          <button
            type="button"
            onClick={handleLoadSamplePdf}
            disabled={isLoadingFile}
            className="px-4 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:border-blue-500 hover:text-blue-600 dark:hover:text-blue-400 transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 self-start md:self-auto"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Load Sample PDF
          </button>
        )}
      </div>

      {/* Upload Dropzone (unless HTML-to-PDF) */}
      {!isHtmlTool && (
        <div className={`grid gap-4 mb-6 ${isTwoFileTool ? 'grid-cols-1 md:grid-cols-2' : 'grid-cols-1'}`}>
          <label className="block p-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer text-center">
            <input
              type="file"
              accept=".pdf,application/pdf"
              multiple={isMultiFileTool}
              onChange={e => handleLoadFiles(e.target.files, 'primary')}
              className="sr-only"
            />
            <Upload className="w-7 h-7 mx-auto text-blue-600 dark:text-blue-400 mb-2" />
            <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
              {primaryFile
                ? isMultiFileTool
                  ? `${files.length} PDF files loaded (click to add more)`
                  : primaryFile.name
                : isTwoFileTool
                ? 'Upload Document A (Original / Odd Pages)'
                : isMultiFileTool
                ? 'Select one or more PDF files'
                : 'Select a PDF file to process'}
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
              {primaryFile
                ? `${primaryFile.pageCount || '?'} pages · ${(primaryFile.bytes.length / 1024).toFixed(1)} KB`
                : 'Processed securely in your browser or ephemeral server stream'}
            </p>
          </label>

          {isTwoFileTool && (
            <label className="block p-6 rounded-xl border-2 border-dashed border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-blue-500 dark:hover:border-blue-500 transition-colors cursor-pointer text-center">
              <input
                type="file"
                accept=".pdf,application/pdf"
                onChange={e => handleLoadFiles(e.target.files, 'secondary')}
                className="sr-only"
              />
              <Upload className="w-7 h-7 mx-auto text-indigo-600 dark:text-indigo-400 mb-2" />
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {secondFile
                  ? secondFile.name
                  : toolId === 'compare-pdf'
                  ? 'Upload Document B (Modified Draft)'
                  : 'Upload Document B (Even Pages)'}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 font-mono tabular-nums">
                {secondFile
                  ? `${secondFile.pageCount} pages · ${(secondFile.bytes.length / 1024).toFixed(1)} KB`
                  : 'Required second PDF document'}
              </p>
            </label>
          )}
        </div>
      )}

      {/* Multi-file list for Bates Numbering */}
      {isMultiFileTool && files.length > 0 && (
        <div className="mb-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
          <div className="text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
            Queued PDF Files ({files.length})
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {files.map((f, idx) => (
              <div key={`${f.name}-${idx}`} className="py-2 flex items-center justify-between text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  <FileText className="w-4 h-4 text-blue-600 shrink-0" />
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{f.name}</span>
                  <span className="text-slate-400 font-mono tabular-nums">{f.pageCount} pages</span>
                </div>
                <button
                  type="button"
                  onClick={() => setFiles(prev => prev.filter((_, i) => i !== idx))}
                  aria-label={`Remove ${f.name}`}
                  className="text-slate-400 hover:text-red-600 p-1"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Error banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-800 text-red-700 dark:text-red-300 text-sm flex items-start gap-2.5"
        >
          <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Output Result Panel (prominently visible above options once ready) */}
      {output && (
        <div className="mb-8">
          <ToolResultPanel
            output={output}
            originalSize={primaryFile?.bytes.length}
            onReset={() => setOutput(null)}
          />
        </div>
      )}

      {/* Main Interactive Workspace Grid */}
      {(primaryFile || isHtmlTool) && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start mb-10">
          {/* Left / Main Controls Column */}
          <div className={`${needsCanvasPreview && primaryFile ? 'lg:col-span-5' : 'lg:col-span-12'} bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5`}>
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-100 pb-3 border-b border-slate-100 dark:border-slate-800">
              Tool Options &amp; Mechanism
            </h2>

            {/* ROTATE PDF */}
            {toolId === 'rotate-pdf' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const next: Record<number, number> = {};
                      for (let p = 1; p <= primaryFile!.pageCount; p++) next[p] = ((rotations[p] || 0) + 90) % 360;
                      setRotations(next);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200"
                  >
                    Rotate All +90°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...rotations };
                      for (let p = 1; p <= primaryFile!.pageCount; p += 2) next[p] = ((next[p] || 0) + 90) % 360;
                      setRotations(next);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200"
                  >
                    Rotate Odd +90°
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = { ...rotations };
                      for (let p = 2; p <= primaryFile!.pageCount; p += 2) next[p] = ((next[p] || 0) + 90) % 360;
                      setRotations(next);
                    }}
                    className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200"
                  >
                    Rotate Even +90°
                  </button>
                  <button
                    type="button"
                    onClick={() => setRotations({})}
                    className="px-3 py-1.5 text-xs font-medium rounded-lg text-slate-500 hover:text-slate-800"
                  >
                    Reset
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {thumbnails.map(t => {
                    const deg = rotations[t.page] || 0;
                    return (
                      <button
                        key={t.page}
                        type="button"
                        onClick={() => setRotations(prev => ({ ...prev, [t.page]: ((prev[t.page] || 0) + 90) % 360 }))}
                        className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-blue-500 bg-slate-50 dark:bg-slate-950 flex flex-col items-center gap-2"
                      >
                        <div className="w-full h-28 flex items-center justify-center overflow-hidden">
                          <img
                            src={t.dataUrl}
                            alt={`Page ${t.page}`}
                            className="max-h-24 max-w-full object-contain transition-transform"
                            style={{ transform: `rotate(${deg}deg)` }}
                          />
                        </div>
                        <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300 flex items-center gap-1">
                          <RotateCw className="w-3 h-3" /> P{t.page} ({deg}°)
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* DELETE PAGES & EXTRACT PAGES */}
            {(toolId === 'delete-pages' || toolId === 'extract-pages') && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Page Ranges (e.g. 1, 3-4, odd, even)
                    <input
                      type="text"
                      value={pageRangeText}
                      onChange={e => setPageRangeText(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                  {toolId === 'extract-pages' && (
                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 pt-5">
                      <input
                        type="checkbox"
                        checked={extractSeparate}
                        onChange={e => setExtractSeparate(e.target.checked)}
                        className="rounded"
                      />
                      Save each extracted page as a separate PDF (ZIP)
                    </label>
                  )}
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Or click page thumbnails below to toggle selection ({selectedPages.length} selected):
                </p>

                <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-5 gap-3">
                  {thumbnails.map(t => {
                    const active = selectedPages.includes(t.page);
                    return (
                      <button
                        key={t.page}
                        type="button"
                        onClick={() =>
                          setSelectedPages(prev =>
                            prev.includes(t.page) ? prev.filter(p => p !== t.page) : [...prev, t.page].sort((a, b) => a - b)
                          )
                        }
                        className={`relative p-2 rounded-lg border-2 transition-colors flex flex-col items-center gap-1.5 ${
                          active
                            ? toolId === 'delete-pages'
                              ? 'border-red-500 bg-red-50/50 dark:bg-red-950/30'
                              : 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950'
                        }`}
                      >
                        <img src={t.dataUrl} alt={`Page ${t.page}`} className="h-24 object-contain" />
                        <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          Page {t.page}
                        </span>
                        {active && (
                          <span className={`absolute top-1.5 right-1.5 w-5 h-5 rounded-full text-white flex items-center justify-center ${toolId === 'delete-pages' ? 'bg-red-600' : 'bg-blue-600'}`}>
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* ALTERNATE & MIX */}
            {toolId === 'alternate-mix' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pages from Doc A per turn
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={mixStepA}
                    onChange={e => setMixStepA(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Pages from Doc B per turn
                  <input
                    type="number"
                    min={1}
                    max={20}
                    value={mixStepB}
                    onChange={e => setMixStepB(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300 pt-5">
                  <input
                    type="checkbox"
                    checked={mixReverseB}
                    onChange={e => setMixReverseB(e.target.checked)}
                  />
                  Reverse Document B order (simplex stack scan)
                </label>
              </div>
            )}

            {/* CROP PDF */}
            {toolId === 'crop-pdf' && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  {(['top', 'right', 'bottom', 'left'] as const).map(side => (
                    <label key={side} className="block text-xs font-medium text-slate-700 dark:text-slate-300 capitalize">
                      {side} Trim ({cropMargins[side]} pt)
                      <input
                        type="range"
                        min={0}
                        max={220}
                        value={cropMargins[side]}
                        onChange={e => setCropMargins(prev => ({ ...prev, [side]: Number(e.target.value) }))}
                        className="mt-1.5 w-full"
                      />
                    </label>
                  ))}
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Apply to Pages (leave blank for all pages)
                  <input
                    type="text"
                    value={cropPagesText}
                    onChange={e => setCropPagesText(e.target.value)}
                    placeholder="All pages (or e.g. 1-3, 5)"
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
              </div>
            )}

            {/* RESIZE PDF */}
            {toolId === 'resize-pdf' && (
              <div className="space-y-4">
                <div className="inline-flex p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                  <button
                    type="button"
                    onClick={() => setResizeMode('page-size')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${resizeMode === 'page-size' ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-500'}`}
                  >
                    Change Page Size
                  </button>
                  <button
                    type="button"
                    onClick={() => setResizeMode('add-margins')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md ${resizeMode === 'add-margins' ? 'bg-white dark:bg-slate-900 shadow-xs text-slate-900 dark:text-slate-100' : 'text-slate-500'}`}
                  >
                    Add Margins / Padding
                  </button>
                </div>

                {resizeMode === 'page-size' ? (
                  <div className="grid grid-cols-2 gap-3">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Target Page Size
                      <select
                        value={resizeTarget}
                        onChange={e => setResizeTarget(e.target.value as keyof typeof STANDARD_PAGE_SIZES)}
                        className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        {Object.keys(STANDARD_PAGE_SIZES).map(sz => (
                          <option key={sz} value={sz}>{sz}</option>
                        ))}
                      </select>
                    </label>
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Orientation
                      <select
                        value={resizeOrientation}
                        onChange={e => setResizeOrientation(e.target.value as any)}
                        className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                      >
                        <option value="auto">Auto-detect</option>
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </label>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {(['top', 'right', 'bottom', 'left'] as const).map(side => (
                      <label key={side} className="block text-xs font-medium text-slate-700 dark:text-slate-300 capitalize">
                        Add {side} margin (pt)
                        <input
                          type="number"
                          min={0}
                          max={300}
                          value={resizeMargins[side]}
                          onChange={e => setResizeMargins(prev => ({ ...prev, [side]: Number(e.target.value) }))}
                          className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* N-UP PDF */}
            {toolId === 'nup-pdf' && (
              <div className="space-y-4">
                <div>
                  <span className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Pages Per Sheet
                  </span>
                  <div className="grid grid-cols-5 gap-2">
                    {([2, 4, 6, 8, 9] as NupCount[]).map(n => (
                      <button
                        key={n}
                        type="button"
                        onClick={() => setNupCount(n)}
                        className={`py-2 text-xs font-semibold rounded-lg border transition-colors ${
                          nupCount === n
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-blue-400'
                        }`}
                      >
                        {n}-up
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Sheet Size
                    <select
                      value={nupPageSize}
                      onChange={e => setNupPageSize(e.target.value as any)}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="A4">A4</option>
                      <option value="Letter">Letter</option>
                      <option value="A3">A3</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Orientation
                    <select
                      value={nupOrientation}
                      onChange={e => setNupOrientation(e.target.value as any)}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>
                </div>

                <div className="flex flex-wrap items-center gap-4">
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    Order:
                    <select
                      value={nupOrder}
                      onChange={e => setNupOrder(e.target.value as any)}
                      className="px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    >
                      <option value="horizontal">Horizontal (Left → Right)</option>
                      <option value="vertical">Vertical (Top → Bottom)</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={nupBorders}
                      onChange={e => setNupBorders(e.target.checked)}
                    />
                    Draw thin borders around sub-pages
                  </label>
                </div>
              </div>
            )}

            {/* SPLIT IN HALF */}
            {toolId === 'split-in-half' && (
              <div className="space-y-4">
                <div className="flex gap-2">
                  {(['vertical', 'horizontal'] as const).map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setSplitHalfDir(d)}
                      className={`px-3.5 py-2 text-xs font-semibold rounded-lg border capitalize ${
                        splitHalfDir === d
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      Split {d}ly
                    </button>
                  ))}
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Cut Line Position ({Math.round(splitHalfRatio * 100)}%)
                  <input
                    type="range"
                    min={0.25}
                    max={0.75}
                    step={0.01}
                    value={splitHalfRatio}
                    onChange={e => setSplitHalfRatio(Number(e.target.value))}
                    className="mt-1.5 w-full"
                  />
                </label>
                {splitHalfDir === 'vertical' && (
                  <label className="flex items-center gap-2 text-xs font-medium text-slate-700 dark:text-slate-300">
                    <input
                      type="checkbox"
                      checked={splitHalfRtl}
                      onChange={e => setSplitHalfRtl(e.target.checked)}
                    />
                    Right-to-left page ordering (for Hebrew / Arabic / Manga scans)
                  </label>
                )}
              </div>
            )}

            {/* SPLIT BY PAGES */}
            {toolId === 'split-by-pages' && (
              <div className="space-y-4">
                <div className="flex flex-wrap gap-2">
                  {[
                    { id: 'every-n', label: 'Every N Pages' },
                    { id: 'all-single', label: 'Every Single Page' },
                    { id: 'odd-even', label: 'Odd & Even' },
                    { id: 'custom-ranges', label: 'Custom Ranges' },
                  ].map(m => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => setSplitPagesMode(m.id as any)}
                      className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${
                        splitPagesMode === m.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {m.label}
                    </button>
                  ))}
                </div>
                {splitPagesMode === 'every-n' && (
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 max-w-xs">
                    Split every N pages
                    <input
                      type="number"
                      min={1}
                      max={100}
                      value={splitEveryN}
                      onChange={e => setSplitEveryN(Math.max(1, Number(e.target.value)))}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                    />
                  </label>
                )}
                {splitPagesMode === 'custom-ranges' && (
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Ranges (comma-separated parts, e.g. 1-2, 3-4)
                    <input
                      type="text"
                      value={splitCustomRanges}
                      onChange={e => setSplitCustomRanges(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                    />
                  </label>
                )}
              </div>
            )}

            {/* SPLIT BY SIZE */}
            {toolId === 'split-by-size' && (
              <div className="flex items-end gap-3 max-w-sm">
                <label className="flex-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Maximum Size Per File
                  <input
                    type="number"
                    min={10}
                    value={splitMaxSize}
                    onChange={e => setSplitMaxSize(Math.max(1, Number(e.target.value)))}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </label>
                <select
                  value={splitSizeUnit}
                  onChange={e => setSplitSizeUnit(e.target.value as any)}
                  className="px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="KB">KB</option>
                  <option value="MB">MB</option>
                </select>
              </div>
            )}

            {/* SPLIT BY BOOKMARKS */}
            {toolId === 'split-by-bookmarks' && (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Automatically reads the PDF document outline (Table of Contents bookmarks) and splits each chapter into its own named PDF file inside a ZIP archive. If a PDF has no embedded outline, it falls back cleanly to 2-page section splitting.
              </p>
            )}

            {/* SPLIT BY TEXT */}
            {toolId === 'split-by-text' && (
              <div className="space-y-3 max-w-md">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Start a new PDF whenever a page contains text:
                  <input
                    type="text"
                    value={splitTextQuery}
                    onChange={e => setSplitTextQuery(e.target.value)}
                    placeholder="e.g. Invoice #, Chapter, Statement"
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={splitTextCase}
                    onChange={e => setSplitTextCase(e.target.checked)}
                  />
                  Match exact letter case
                </label>
              </div>
            )}

            {/* HEADER & FOOTER */}
            {toolId === 'header-footer' && (
              <div className="space-y-3">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Dynamic tokens: <code className="font-mono">[PAGE]</code>, <code className="font-mono">[TOTAL]</code>, <code className="font-mono">[ROMAN]</code>, <code className="font-mono">[FILENAME]</code>, <code className="font-mono">[DATE]</code>
                </p>
                <div className="grid grid-cols-3 gap-2">
                  <input type="text" value={headerLeft} onChange={e => setHeaderLeft(e.target.value)} placeholder="Header Left" className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="text" value={headerCenter} onChange={e => setHeaderCenter(e.target.value)} placeholder="Header Center" className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="text" value={headerRight} onChange={e => setHeaderRight(e.target.value)} placeholder="Header Right" className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="text" value={footerLeft} onChange={e => setFooterLeft(e.target.value)} placeholder="Footer Left" className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="text" value={footerCenter} onChange={e => setFooterCenter(e.target.value)} placeholder="Footer Center" className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                  <input type="text" value={footerRight} onChange={e => setFooterRight(e.target.value)} placeholder="Footer Right" className="px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800" />
                </div>
                <div className="grid grid-cols-3 gap-3">
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Font Size
                    <input type="number" min={7} max={24} value={hfFontSize} onChange={e => setHfFontSize(Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Start Page
                    <input type="number" min={1} value={hfStartPage} onChange={e => setHfStartPage(Number(e.target.value))} className="mt-1 w-full px-2.5 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                  <label className="block text-xs text-slate-600 dark:text-slate-400">
                    Text Color
                    <input type="color" value={hfColor} onChange={e => setHfColor(e.target.value)} className="mt-1 w-full h-8 rounded cursor-pointer" />
                  </label>
                </div>
              </div>
            )}

            {/* PAGE NUMBERS */}
            {toolId === 'page-numbers' && (
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Position
                  <select value={pnPosition} onChange={e => setPnPosition(e.target.value as StampPosition)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="bottom-center">Bottom Center</option>
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="top-center">Top Center</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Numbering Format
                  <select value={pnFormat} onChange={e => setPnFormat(e.target.value as any)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="page-of-total">Page 1 of N</option>
                    <option value="number">1, 2, 3...</option>
                    <option value="roman">Roman (I, II, III...)</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  First Numbered Page
                  <input type="number" min={1} value={pnStartPage} onChange={e => setPnStartPage(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Starting Number
                  <input type="number" min={1} value={pnStartNumber} onChange={e => setPnStartNumber(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Font Size ({pnFontSize}pt)
                  <input type="range" min={8} max={24} value={pnFontSize} onChange={e => setPnFontSize(Number(e.target.value))} className="mt-2 w-full" />
                </label>
              </div>
            )}

            {/* BATES NUMBERING */}
            {toolId === 'bates-numbering' && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Prefix
                    <input type="text" value={batesPrefix} onChange={e => setBatesPrefix(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Suffix (optional)
                    <input type="text" value={batesSuffix} onChange={e => setBatesSuffix(e.target.value)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Start Number
                    <input type="number" min={0} value={batesStart} onChange={e => setBatesStart(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Zero-Pad Digits
                    <input type="number" min={1} max={10} value={batesDigits} onChange={e => setBatesDigits(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Stamp Position
                  <select value={batesPosition} onChange={e => setBatesPosition(e.target.value as StampPosition)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="bottom-right">Bottom Right</option>
                    <option value="bottom-left">Bottom Left</option>
                    <option value="bottom-center">Bottom Center</option>
                    <option value="top-right">Top Right</option>
                    <option value="top-left">Top Left</option>
                    <option value="top-center">Top Center</option>
                  </select>
                </label>
                <div className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-800/60 text-xs font-mono text-slate-700 dark:text-slate-300">
                  Preview: {batesPrefix}{String(batesStart).padStart(batesDigits, '0')}{batesSuffix}
                </div>
                {files.length > 1 && (
                  <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                    <input type="checkbox" checked={batesMerge} onChange={e => setBatesMerge(e.target.checked)} />
                    Merge all Bates-numbered files into one PDF
                  </label>
                )}
              </div>
            )}

            {/* PROTECT PDF */}
            {toolId === 'protect-pdf' && (
              <div className="space-y-4 max-w-lg">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Open Password (Required to view)
                    <input
                      type="password"
                      value={userPassword}
                      onChange={e => setUserPassword(e.target.value)}
                      placeholder="Enter open password"
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Owner Password (Optional)
                    <input
                      type="password"
                      value={ownerPassword}
                      onChange={e => setOwnerPassword(e.target.value)}
                      placeholder="Defaults to open password"
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                </div>
                <div className="flex flex-wrap gap-4 text-xs text-slate-700 dark:text-slate-300">
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={allowPrint} onChange={e => setAllowPrint(e.target.checked)} />
                    Allow Printing
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={allowCopy} onChange={e => setAllowCopy(e.target.checked)} />
                    Allow Copying Text
                  </label>
                  <label className="flex items-center gap-2">
                    <input type="checkbox" checked={allowModify} onChange={e => setAllowModify(e.target.checked)} />
                    Allow Modifying
                  </label>
                </div>
              </div>
            )}

            {/* UNLOCK PDF */}
            {toolId === 'unlock-pdf' && (
              <div className="max-w-md space-y-2">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Current PDF Password (leave blank if only owner-restricted)
                  <input
                    type="password"
                    value={unlockPassword}
                    onChange={e => setUnlockPassword(e.target.value)}
                    placeholder="Enter document password"
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
              </div>
            )}

            {/* FLATTEN PDF */}
            {toolId === 'flatten-pdf' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
                <button
                  type="button"
                  onClick={() => setFlattenMode('forms')}
                  className={`p-4 text-left rounded-xl border transition-colors ${
                    flattenMode === 'forms'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Flatten Form Fields Only</div>
                  <p className="text-xs text-slate-500 mt-1">Makes AcroForm inputs read-only while preserving sharp selectable vector text.</p>
                </button>
                <button
                  type="button"
                  onClick={() => setFlattenMode('raster')}
                  className={`p-4 text-left rounded-xl border transition-colors ${
                    flattenMode === 'raster'
                      ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                      : 'border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">Flatten Everything (Rasterize)</div>
                  <p className="text-xs text-slate-500 mt-1">Converts every page into a non-editable high-DPI image layer.</p>
                </button>
              </div>
            )}

            {/* METADATA */}
            {toolId === 'pdf-metadata' && (
              <div className="space-y-4">
                <label className="flex items-center gap-2 text-xs font-semibold text-red-600 dark:text-red-400">
                  <input type="checkbox" checked={stripMetadata} onChange={e => setStripMetadata(e.target.checked)} />
                  Remove all metadata tags completely (privacy wipe)
                </label>
                {!stripMetadata && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {(['title', 'author', 'subject', 'keywords', 'creator', 'producer'] as const).map(key => (
                      <label key={key} className="block text-xs font-medium text-slate-700 dark:text-slate-300 capitalize">
                        {key}
                        <input
                          type="text"
                          value={metaInfo[key]}
                          onChange={e => setMetaInfo(prev => ({ ...prev, [key]: e.target.value }))}
                          className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                        />
                      </label>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* EDIT / ANNOTATE PDF */}
            {(toolId === 'edit-pdf' || toolId === 'annotate-pdf') && (
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { id: 'text', label: 'Add Text' },
                    { id: 'whiteout', label: 'Whiteout' },
                    { id: 'highlight', label: 'Highlight' },
                    { id: 'rect', label: 'Border Box' },
                  ].map(b => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setActiveToolBrush(b.id as any)}
                      className={`py-2 text-xs font-semibold rounded-lg border ${
                        activeToolBrush === b.id
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
                {activeToolBrush === 'text' && (
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Text to Place on Click
                    <input
                      type="text"
                      value={brushText}
                      onChange={e => setBrushText(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                )}
                <div className="flex items-center justify-between text-xs text-slate-600 dark:text-slate-400">
                  <label className="flex items-center gap-2">
                    Color
                    <input type="color" value={brushColor} onChange={e => setBrushColor(e.target.value)} className="w-7 h-7 rounded cursor-pointer" />
                  </label>
                  <span>{overlays.length} placed · Click preview to place</span>
                </div>
                {overlays.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setOverlays([])}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Clear all placed edits
                  </button>
                )}
              </div>
            )}

            {/* SIGN PDF */}
            {toolId === 'sign-pdf' && (
              <div className="space-y-4">
                <SignaturePad
                  onSignatureChange={(bytes, url) => {
                    setSigBytes(bytes);
                    setSigPreviewUrl(url);
                  }}
                />
                <div className="grid grid-cols-2 gap-3 text-xs">
                  <label className="block text-slate-600 dark:text-slate-400">
                    Signature Width ({Math.round(sigPos.widthRatio * 100)}%)
                    <input
                      type="range"
                      min={0.15}
                      max={0.6}
                      step={0.02}
                      value={sigPos.widthRatio}
                      onChange={e => setSigPos(p => ({ ...p, widthRatio: Number(e.target.value) }))}
                      className="mt-1 w-full"
                    />
                  </label>
                  <label className="flex items-center gap-2 text-slate-700 dark:text-slate-300 pt-4">
                    <input
                      type="checkbox"
                      checked={sigIncludeDate}
                      onChange={e => setSigIncludeDate(e.target.checked)}
                    />
                    Include signing date
                  </label>
                </div>
                <p className="text-xs text-slate-500">
                  Click anywhere on the PDF preview to reposition your signature on page {sigPos.page}.
                </p>
              </div>
            )}

            {/* CREATE FORMS */}
            {toolId === 'create-forms' && (
              <div className="space-y-3">
                <div className="grid grid-cols-3 gap-2">
                  {(['text', 'checkbox', 'dropdown'] as const).map(ft => (
                    <button
                      key={ft}
                      type="button"
                      onClick={() => setNewFieldType(ft)}
                      className={`py-2 text-xs font-semibold rounded-lg border capitalize ${
                        newFieldType === ft
                          ? 'bg-blue-600 text-white border-blue-600'
                          : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {ft}
                    </button>
                  ))}
                </div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Field Name
                  <input
                    type="text"
                    value={newFieldName}
                    onChange={e => setNewFieldName(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                  />
                </label>
                {newFieldType === 'dropdown' && (
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Dropdown Options (comma-separated)
                    <input
                      type="text"
                      value={newFieldOptions}
                      onChange={e => setNewFieldOptions(e.target.value)}
                      className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                  </label>
                )}
                <p className="text-xs text-slate-500">
                  Click anywhere on the PDF preview to drop a new <strong className="capitalize">{newFieldType}</strong> field ({placedFields.length} added).
                </p>
              </div>
            )}

            {/* FILL FORMS */}
            {toolId === 'fill-forms' && (
              <div className="space-y-4">
                {detectedFields.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    No interactive AcroForm fields were detected in this PDF. Try clicking "Load Sample PDF" (which includes 3 real form fields on page 3) or use Create Forms first.
                  </p>
                ) : (
                  <div className="space-y-3 max-w-xl">
                    {detectedFields.map(f => (
                      <div key={f.name} className="p-3 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950/40">
                        {f.type === 'checkbox' ? (
                          <label className="flex items-center gap-2 text-sm font-medium text-slate-800 dark:text-slate-200">
                            <input
                              type="checkbox"
                              checked={Boolean(formFillValues[f.name])}
                              onChange={e => setFormFillValues(prev => ({ ...prev, [f.name]: e.target.checked }))}
                            />
                            <span className="font-mono text-xs">{f.name}</span>
                          </label>
                        ) : f.type === 'dropdown' ? (
                          <label className="block text-xs font-mono text-slate-600 dark:text-slate-400">
                            {f.name}
                            <select
                              value={String(formFillValues[f.name] || '')}
                              onChange={e => setFormFillValues(prev => ({ ...prev, [f.name]: e.target.value }))}
                              className="mt-1 w-full px-3 py-2 text-sm font-sans rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            >
                              {(f.options || []).map(o => (
                                <option key={o} value={o}>{o}</option>
                              ))}
                            </select>
                          </label>
                        ) : (
                          <label className="block text-xs font-mono text-slate-600 dark:text-slate-400">
                            {f.name}
                            <input
                              type="text"
                              value={String(formFillValues[f.name] || '')}
                              onChange={e => setFormFillValues(prev => ({ ...prev, [f.name]: e.target.value }))}
                              placeholder={`Enter ${f.name}...`}
                              className="mt-1 w-full px-3 py-2 text-sm font-sans rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                            />
                          </label>
                        )}
                      </div>
                    ))}
                    <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300">
                      <input type="checkbox" checked={fillFlatten} onChange={e => setFillFlatten(e.target.checked)} />
                      Flatten form fields after filling (lock values permanently)
                    </label>
                  </div>
                )}
              </div>
            )}

            {/* REDACT PDF */}
            {toolId === 'redact-pdf' && (
              <div className="space-y-3">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Auto-Redact Keywords (comma-separated)
                  <input
                    type="text"
                    value={redactKeywords}
                    onChange={e => setRedactKeywords(e.target.value)}
                    placeholder="e.g. SSN, Confidential, email@domain.com"
                    className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                  />
                </label>
                <p className="text-xs text-slate-500">
                  Click on the PDF preview to add manual blackout rectangles ({overlays.length} manual boxes). Output pages are permanently burned into pixels so underlying text cannot be copied.
                </p>
              </div>
            )}

            {/* GRAYSCALE PDF */}
            {toolId === 'grayscale-pdf' && (
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => setGrayscaleMode('vector-gs')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${grayscaleMode === 'vector-gs' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  Vector DeviceGray (Preserves Text)
                </button>
                <button
                  type="button"
                  onClick={() => setGrayscaleMode('raster-canvas')}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg border ${grayscaleMode === 'raster-canvas' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
                >
                  In-Browser Luminance Grayscale
                </button>
              </div>
            )}

            {/* DESKEW PDF */}
            {toolId === 'deskew-pdf' && (
              <div className="space-y-3 max-w-md">
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setDeskewMode('auto')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${deskewMode === 'auto' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
                  >
                    Auto-Detect Skew Angle
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeskewMode('manual')}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border ${deskewMode === 'manual' ? 'bg-blue-600 text-white border-blue-600' : 'border-slate-200 dark:border-slate-700'}`}
                  >
                    Manual Angle
                  </button>
                </div>
                {deskewMode === 'manual' && (
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Straighten Angle ({deskewAngle}°)
                    <input
                      type="range"
                      min={-12}
                      max={12}
                      step={0.5}
                      value={deskewAngle}
                      onChange={e => setDeskewAngle(Number(e.target.value))}
                      className="mt-1.5 w-full"
                    />
                  </label>
                )}
              </div>
            )}

            {/* OCR PDF */}
            {toolId === 'ocr-pdf' && (
              <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 max-w-xs">
                OCR Recognition Language
                <select
                  value={ocrLang}
                  onChange={e => setOcrLang(e.target.value as any)}
                  className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                >
                  <option value="eng">English (eng)</option>
                  <option value="hin">Hindi / Devanagari (hin)</option>
                  <option value="eng+hin">English + Hindi Bilingual</option>
                </select>
              </label>
            )}

            {/* PDF TO JPG / PNG */}
            {toolId === 'pdf-to-jpg' && (
              <div className="grid grid-cols-2 gap-3 max-w-md">
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Output Format
                  <select value={imgFormat} onChange={e => setImgFormat(e.target.value as any)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                    <option value="jpg">JPG (Smaller Size)</option>
                    <option value="png">PNG (Lossless)</option>
                  </select>
                </label>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                  Resolution (DPI)
                  <select value={imgDpi} onChange={e => setImgDpi(Number(e.target.value) as any)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono">
                    <option value={72}>72 DPI (Screen)</option>
                    <option value={150}>150 DPI (Standard)</option>
                    <option value={300}>300 DPI (Print High-Res)</option>
                  </select>
                </label>
              </div>
            )}

            {/* BOOKMARKS */}
            {toolId === 'bookmarks' && (
              <div className="space-y-3 max-w-xl">
                {bookmarks.map((bm, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <input
                      type="text"
                      value={bm.title}
                      onChange={e =>
                        setBookmarks(prev => prev.map((b, i) => (i === idx ? { ...b, title: e.target.value } : b)))
                      }
                      placeholder="Chapter title"
                      className="flex-1 px-3 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
                    />
                    <input
                      type="number"
                      min={1}
                      max={primaryFile?.pageCount || 999}
                      value={bm.page}
                      onChange={e =>
                        setBookmarks(prev => prev.map((b, i) => (i === idx ? { ...b, page: Number(e.target.value) } : b)))
                      }
                      className="w-20 px-2.5 py-1.5 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono"
                    />
                    <button
                      type="button"
                      onClick={() => setBookmarks(prev => prev.filter((_, i) => i !== idx))}
                      aria-label={`Delete bookmark ${bm.title}`}
                      className="p-2 text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setBookmarks(prev => [...prev, { title: `Section ${prev.length + 1}`, page: 1 }])}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1 hover:underline"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Bookmark Entry
                </button>
              </div>
            )}

            {/* HTML TO PDF */}
            {toolId === 'html-to-pdf' && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Page Size
                    <select value={htmlPageSize} onChange={e => setHtmlPageSize(e.target.value as any)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                      <option value="A4">A4</option>
                      <option value="Letter">Letter</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Orientation
                    <select value={htmlOrientation} onChange={e => setHtmlOrientation(e.target.value as any)} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800">
                      <option value="portrait">Portrait</option>
                      <option value="landscape">Landscape</option>
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                    Margin ({htmlMarginMm} mm)
                    <input type="number" min={0} max={40} value={htmlMarginMm} onChange={e => setHtmlMarginMm(Number(e.target.value))} className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 font-mono" />
                  </label>
                </div>

                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">HTML Source Code</span>
                  <label className="text-xs font-semibold text-blue-600 dark:text-blue-400 cursor-pointer hover:underline">
                    Upload .html file
                    <input type="file" accept=".html,.htm" onChange={e => handleLoadFiles(e.target.files)} className="sr-only" />
                  </label>
                </div>
                <textarea
                  rows={10}
                  value={htmlInput}
                  onChange={e => setHtmlInput(e.target.value)}
                  className="w-full p-3 text-xs font-mono rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200"
                />
              </div>
            )}

            {/* SIMPLE SINGLE-CLICK TOOLS INFO */}
            {['repair-pdf', 'remove-annotations', 'extract-images', 'pdf-to-text', 'compare-pdf'].includes(toolId) && (
              <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                Ready to execute <strong>{tool.name}</strong>. Click the primary action button below to process your document with full client/server verification.
              </p>
            )}

            {/* Primary Action Button */}
            <div className="pt-2">
              <button
                type="button"
                disabled={isProcessing}
                onClick={handleProcess}
                className="w-full sm:w-auto px-6 py-3 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-semibold rounded-lg flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
              >
                {isProcessing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{progressMsg || 'Processing...'}</span>
                  </>
                ) : (
                  <>
                    <span>Process PDF</span>
                    <ArrowRight className="w-4 h-4" />
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Right Live Interactive PDF Preview Column */}
          {needsCanvasPreview && primaryFile && (
            <div className="lg:col-span-7">
              <InteractivePdfCanvas
                pdfBytes={primaryFile.bytes}
                pageCount={primaryFile.pageCount}
                currentPage={currentPage}
                onPageChange={setCurrentPage}
                cropMargins={toolId === 'crop-pdf' ? cropMargins : undefined}
                splitGuide={
                  toolId === 'split-in-half'
                    ? { direction: splitHalfDir, ratio: splitHalfRatio }
                    : undefined
                }
                overlays={['edit-pdf', 'annotate-pdf', 'redact-pdf'].includes(toolId) ? overlays : undefined}
                onRemoveOverlay={id => setOverlays(prev => prev.filter(o => o.id !== id))}
                formFields={toolId === 'create-forms' ? placedFields : undefined}
                onRemoveFormField={id => setPlacedFields(prev => prev.filter(f => f.id !== id))}
                signaturePreview={
                  toolId === 'sign-pdf' && sigPreviewUrl
                    ? { url: sigPreviewUrl, ...sigPos }
                    : null
                }
                onCanvasClick={
                  ['edit-pdf', 'annotate-pdf', 'redact-pdf', 'sign-pdf', 'create-forms'].includes(toolId)
                    ? handleCanvasClick
                    : undefined
                }
                clickHint={
                  toolId === 'sign-pdf'
                    ? 'Click anywhere on the page to position your signature'
                    : toolId === 'create-forms'
                    ? `Click anywhere on the page to insert a ${newFieldType} form field`
                    : toolId === 'redact-pdf'
                    ? 'Click on sensitive text to place blackout redaction boxes'
                    : ['edit-pdf', 'annotate-pdf'].includes(toolId)
                    ? `Click anywhere on the page to place ${activeToolBrush}`
                    : `Live Preview · ${primaryFile.name}`
                }
              />
            </div>
          )}
        </div>
      )}

      {/* Related PDF Tools Workflow Bar */}
      {relatedTools.length > 0 && (
        <div className="pt-8 border-t border-slate-200 dark:border-slate-800">
          <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-4">
            Continue with related PDF tools
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {relatedTools.map(rt => {
              const RIcon = rt.icon;
              return (
                <Link
                  key={rt.id}
                  to={rt.route}
                  className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-500 transition-colors flex items-start gap-3"
                >
                  <div className={`w-9 h-9 rounded-lg ${rt.bgColor} flex items-center justify-center shrink-0`}>
                    <RIcon className={`w-4 h-4 ${rt.color}`} />
                  </div>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                      {rt.name}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {rt.description}
                    </p>
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
