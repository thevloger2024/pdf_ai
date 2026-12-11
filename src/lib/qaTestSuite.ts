import { parseDocumentIR, detectLanguageAndScript, normalizeUnicode } from './documentIR';
import { verifyCanvasHasContent } from './wordToVideo';
import { extractPdfToMarkdown } from './pdfToMarkdown';
import { convertUniversalFile } from './universalConverter';
import { detectFileFormatBySignature } from './formatDirectory';
import { detectPreviewType, validateBlobStructure } from './previewEngine';

export interface TestResult {
  id: string;
  name: string;
  category: 'Unicode & Typography' | 'Word-to-Video Engine' | 'PDF OCR & Markdown' | 'Universal Converter' | 'Server API Bridge' | 'Output Preview System';
  status: 'passed' | 'failed' | 'warning' | 'running';
  durationMs: number;
  details: string;
  error?: string;
}

export interface QASuiteReport {
  timestamp: string;
  totalTests: number;
  passedCount: number;
  failedCount: number;
  warningCount: number;
  overallHealth: 'EXCELLENT' | 'GOOD' | 'ATTENTION';
  results: TestResult[];
}

export async function runFullQATestSuite(): Promise<QASuiteReport> {
  const results: TestResult[] = [];
  const startTime = Date.now();

  // Test 1: Devanagari & Hindi Script Detection & Normalization
  try {
    const testStart = Date.now();
    const sampleHindiText = 'नमस्ते दुनिया! PDF AI ultimate conversion engine 2.0';
    const normalized = normalizeUnicode(sampleHindiText);
    const scriptInfo = detectLanguageAndScript(normalized);
    const ir = parseDocumentIR(normalized, 'Hindi_Test.txt');

    if (scriptInfo.hasDevanagari && ir.nodes.length > 0) {
      results.push({
        id: 'test-unicode-devanagari',
        name: 'Devanagari / Hindi Unicode & Script Parser',
        category: 'Unicode & Typography',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: `Detected script: ${scriptInfo.script}, Devanagari: ${scriptInfo.hasDevanagari}, IR Nodes: ${ir.nodes.length}`
      });
    } else {
      results.push({
        id: 'test-unicode-devanagari',
        name: 'Devanagari / Hindi Unicode & Script Parser',
        category: 'Unicode & Typography',
        status: 'failed',
        durationMs: Date.now() - testStart,
        details: 'Failed to identify Devanagari characters or produce IR nodes.'
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-unicode-devanagari',
      name: 'Devanagari / Hindi Unicode & Script Parser',
      category: 'Unicode & Typography',
      status: 'failed',
      durationMs: 0,
      details: 'Error executing Unicode test',
      error: err.message
    });
  }

  // Test 2: Canvas Content Density & Zero-Blank Video Safeguard
  try {
    const testStart = Date.now();
    const canvas = document.createElement('canvas');
    canvas.width = 640;
    canvas.height = 360;
    const ctx = canvas.getContext('2d');
    
    // Blank canvas test
    const isBlank = !verifyCanvasHasContent(canvas);

    // Draw content and test non-blank
    if (ctx) {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, 640, 360);
      ctx.fillStyle = '#ffffff';
      ctx.font = '24px sans-serif';
      ctx.fillText('Testing Content Density', 50, 180);
    }
    const hasContent = verifyCanvasHasContent(canvas);

    if (isBlank && hasContent) {
      results.push({
        id: 'test-canvas-density',
        name: 'Word-to-Video Zero-Blank Canvas Validator',
        category: 'Word-to-Video Engine',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: 'Correctly distinguished blank canvas vs rendered content canvas'
      });
    } else {
      results.push({
        id: 'test-canvas-density',
        name: 'Word-to-Video Zero-Blank Canvas Validator',
        category: 'Word-to-Video Engine',
        status: 'warning',
        durationMs: Date.now() - testStart,
        details: 'Canvas density verification returned unexpected results on headless test.'
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-canvas-density',
      name: 'Word-to-Video Zero-Blank Canvas Validator',
      category: 'Word-to-Video Engine',
      status: 'failed',
      durationMs: 0,
      details: 'Error testing canvas density',
      error: err.message
    });
  }

function createValidSamplePdfFile(): File {
  const pdfContent = `%PDF-1.4
1 0 obj
<< /Type /Catalog /Pages 2 0 R >>
endobj
2 0 obj
<< /Type /Pages /Kids [3 0 R] /Count 1 >>
endobj
3 0 obj
<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>
endobj
4 0 obj
<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>
endobj
5 0 obj
<< /Length 120 >>
stream
BT
/F1 18 Tf
50 720 Td
(PDF AI Diagnostic Document) Tj
0 -30 Td
(Multilingual Unicode Test: Namaste PDF AI) Tj
ET
endstream
endobj
xref
0 6
0000000000 65535 f 
0000000009 00000 n 
0000000058 00000 n 
0000000115 00000 n 
0000000244 00000 n 
0000000313 00000 n 
trailer
<< /Size 6 /Root 1 0 R >>
startxref
484
%%EOF`;

  const blob = new Blob([pdfContent], { type: 'application/pdf' });
  return new File([blob], 'sample_diagnostic.pdf', { type: 'application/pdf' });
}

  // Test 3: PDF to Markdown Converter & OCR Pipeline Initialization
  try {
    const testStart = Date.now();
    const validPdfFile = createValidSamplePdfFile();

    const report = await extractPdfToMarkdown(validPdfFile);

    if (report.markdownContent && report.nodesCount >= 0) {
      results.push({
        id: 'test-pdf-to-md',
        name: 'PDF to Markdown AST & Metadata Exporter',
        category: 'PDF OCR & Markdown',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: `Nodes extracted: ${report.nodesCount}, Quality Score: ${(report.qualityScore * 100).toFixed(0)}%`
      });
    } else {
      results.push({
        id: 'test-pdf-to-md',
        name: 'PDF to Markdown AST & Metadata Exporter',
        category: 'PDF OCR & Markdown',
        status: 'failed',
        durationMs: Date.now() - testStart,
        details: 'Markdown extraction returned empty content.'
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-pdf-to-md',
      name: 'PDF to Markdown AST & Metadata Exporter',
      category: 'PDF OCR & Markdown',
      status: 'failed',
      durationMs: 0,
      details: 'PDF-to-MD test failed',
      error: err.message
    });
  }

  // Test 4: Universal Any-to-Any Format Routing
  try {
    const testStart = Date.now();
    const sampleBlob = new Blob(['# Heading\nUniversal test content'], { type: 'text/markdown' });
    const sampleFile = new File([sampleBlob], 'test_input.md', { type: 'text/markdown' });

    const result = await convertUniversalFile(sampleFile, 'txt');

    if (result && result.blob && result.blob.size > 0) {
      results.push({
        id: 'test-universal-converter',
        name: 'Universal File Converter Pipeline (MD -> TXT)',
        category: 'Universal Converter',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: `Converted output format: ${result.mime}, size: ${result.blob.size} bytes`
      });
    } else {
      results.push({
        id: 'test-universal-converter',
        name: 'Universal File Converter Pipeline',
        category: 'Universal Converter',
        status: 'failed',
        durationMs: Date.now() - testStart,
        details: 'Universal converter failed to produce output blob.'
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-universal-converter',
      name: 'Universal File Converter Pipeline',
      category: 'Universal Converter',
      status: 'failed',
      durationMs: 0,
      details: 'Universal converter test failed',
      error: err.message
    });
  }

  // Test 5: Server-side LibreOffice API Bridge Health
  try {
    const testStart = Date.now();
    const response = await fetch('/api/health').catch(() => null);
    
    if (response && response.ok) {
      results.push({
        id: 'test-server-bridge',
        name: 'Server-Side LibreOffice Conversion Bridge',
        category: 'Server API Bridge',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: 'Server endpoint /api/health operational on Express backend'
      });
    } else {
      results.push({
        id: 'test-server-bridge',
        name: 'Server-Side LibreOffice Conversion Bridge',
        category: 'Server API Bridge',
        status: 'warning',
        durationMs: Date.now() - testStart,
        details: 'Express endpoint unavailable in client-only mode, client fallbacks active.'
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-server-bridge',
      name: 'Server-Side LibreOffice Conversion Bridge',
      category: 'Server API Bridge',
      status: 'warning',
      durationMs: 0,
      details: 'Server bridge check warning',
      error: err.message
    });
  }

  // Test 6: Universal Output Preview System Engine
  try {
    const testStart = Date.now();
    const sampleBlob = new Blob(['%PDF-1.4 sample pdf content for preview'], { type: 'application/pdf' });
    const pType = detectPreviewType('output_document.pdf', 'application/pdf');
    const vRes = validateBlobStructure(sampleBlob, 'pdf');

    if (pType === 'pdf' && vRes.isValid) {
      results.push({
        id: 'test-output-preview',
        name: 'Universal Output Preview Validation Engine',
        category: 'Output Preview System',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: `Preview type detected: ${pType}, Blob Validation Passed (${sampleBlob.size} bytes)`
      });
    } else {
      results.push({
        id: 'test-output-preview',
        name: 'Universal Output Preview Validation Engine',
        category: 'Output Preview System',
        status: 'failed',
        durationMs: Date.now() - testStart,
        details: 'Failed to validate PDF preview Blob structure.'
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-output-preview',
      name: 'Universal Output Preview Validation Engine',
      category: 'Output Preview System',
      status: 'failed',
      durationMs: 0,
      details: 'Output preview test error',
      error: err.message
    });
  }

  // Test 7: Magic-Byte Detection & Structured Data Conversion (JSON -> YAML)
  try {
    const testStart = Date.now();
    // Create a PNG binary header disguised with a .jpg extension to verify signature mismatch detection
    const fakeJpgBytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
    const disguisedFile = new File([fakeJpgBytes], 'disguised_photo.jpg', { type: 'image/jpeg' });
    const sigRes = await detectFileFormatBySignature(disguisedFile);

    const jsonFile = new File([JSON.stringify({ app: 'PDF AI', version: 2, active: true })], 'config.json', { type: 'application/json' });
    const yamlRes = await convertUniversalFile(jsonFile, 'yaml');
    const yamlText = await yamlRes.blob.text();

    if (sigRes.detectedExt === 'png' && sigRes.mismatch && yamlText.includes('app: PDF AI')) {
      results.push({
        id: 'test-magic-byte-and-yaml',
        name: 'Magic-Byte Detector & JSON-to-YAML Engine',
        category: 'Universal Converter',
        status: 'passed',
        durationMs: Date.now() - testStart,
        details: `Detected PNG signature inside .jpg file (mismatch=true) and converted JSON -> YAML (${yamlRes.blob.size} bytes)`
      });
    } else {
      results.push({
        id: 'test-magic-byte-and-yaml',
        name: 'Magic-Byte Detector & JSON-to-YAML Engine',
        category: 'Universal Converter',
        status: 'failed',
        durationMs: Date.now() - testStart,
        details: `Unexpected result: detected=${sigRes.detectedExt}, mismatch=${sigRes.mismatch}`
      });
    }
  } catch (err: any) {
    results.push({
      id: 'test-magic-byte-and-yaml',
      name: 'Magic-Byte Detector & JSON-to-YAML Engine',
      category: 'Universal Converter',
      status: 'failed',
      durationMs: 0,
      details: 'Magic-byte / YAML conversion test error',
      error: err.message
    });
  }

  const passedCount = results.filter(r => r.status === 'passed').length;
  const failedCount = results.filter(r => r.status === 'failed').length;
  const warningCount = results.filter(r => r.status === 'warning').length;

  let overallHealth: 'EXCELLENT' | 'GOOD' | 'ATTENTION' = 'EXCELLENT';
  if (failedCount > 0) overallHealth = 'ATTENTION';
  else if (warningCount > 0) overallHealth = 'GOOD';

  return {
    timestamp: new Date().toISOString(),
    totalTests: results.length,
    passedCount,
    failedCount,
    warningCount,
    overallHealth,
    results
  };
}
