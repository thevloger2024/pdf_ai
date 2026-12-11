/**
 * Intermediate Document Representation (IR) Architecture for PDF AI 2.0
 * Provides a unified, structured AST model for documents across all formats,
 * enabling true content-aware translation, video rendering, and Markdown extraction.
 */

export interface TextRun {
  text: string;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  fontSize?: number;
  color?: string;
  fontFamily?: string;
}

export interface IRNode {
  id: string;
  type: 'heading' | 'paragraph' | 'bullet_list' | 'numbered_list' | 'table' | 'image' | 'code_block' | 'quote' | 'page_break';
  level?: number; // For headings 1-6
  runs: TextRun[];
  text?: string; // Full combined text representation
  tableData?: string[][]; // For tables
  imageUrl?: string;
  imageAlt?: string;
  language?: string;
  script?: string;
}

export interface DocumentIR {
  id: string;
  title: string;
  sourceFormat: string;
  detectedLanguage: string;
  detectedScript: string;
  nodes: IRNode[];
  metadata: {
    author?: string;
    createdAt?: string;
    wordCount: number;
    characterCount: number;
    pageCount?: number;
    hasTables: boolean;
    hasImages: boolean;
    hasDevanagari: boolean;
  };
}

export interface ConversionReport {
  id: string;
  fileName: string;
  sourceFormat: string;
  targetFormat: string;
  status: 'successful' | 'partial' | 'failed';
  detectedLanguage: string;
  extractedTextSuccess: boolean;
  fontRenderingSuccess: boolean;
  formattingPreservation: 'full' | 'partial' | 'minimal';
  warnings: string[];
  metrics: {
    characterCount: number;
    wordCount: number;
    headingsDetected: number;
    tablesDetected: number;
    imagesDetected: number;
    ocrUsed: boolean;
  };
}

/**
 * Unicode Script & Language Detector supporting Devanagari (Hindi, Marathi, Sanskrit),
 * Bengali, Tamil, Telugu, Gujarati, Punjabi, Arabic, CJK, and Latin scripts.
 */
export function detectLanguageAndScript(text: string): { language: string; script: string; hasDevanagari: boolean } {
  if (!text || text.trim().length === 0) {
    return { language: 'Unknown', script: 'Latin', hasDevanagari: false };
  }

  // Devanagari Unicode range: \u0900-\u097F
  const devanagariMatches = text.match(/[\u0900-\u097F]/g);
  const devanagariCount = devanagariMatches ? devanagariMatches.length : 0;

  // Bengali range: \u0980-\u09FF
  const bengaliCount = (text.match(/[\u0980-\u09FF]/g) || []).length;
  // Tamil range: \u0B80-\u0BFF
  const tamilCount = (text.match(/[\u0B80-\u0BFF]/g) || []).length;
  // Telugu range: \u0C00-\u0C7F
  const teluguCount = (text.match(/[\u0C00-\u0C7F]/g) || []).length;
  // Gujarati range: \u0A80-\u0AFF
  const gujaratiCount = (text.match(/[\u0A80-\u0AFF]/g) || []).length;
  // Gurmukhi/Punjabi range: \u0A00-\u0A7F
  const punjabiCount = (text.match(/[\u0A00-\u0A7F]/g) || []).length;
  // Arabic/Urdu range: \u0600-\u06FF
  const arabicCount = (text.match(/[\u0600-\u06FF]/g) || []).length;
  // CJK range: \u4E00-\u9FFF
  const cjkCount = (text.match(/[\u4E00-\u9FFF]/g) || []).length;

  const totalChars = text.length;

  if (devanagariCount > 5 || devanagariCount / totalChars > 0.1) {
    // Check if Hindi, Marathi or Sanskrit keywords
    const isMarathi = /\b(आहे|आणि|नाही|आहेत|केले|होते)\b/i.test(text);
    const isSanskrit = /\b(इति|अस्ति|च|तथा|एव|भवति)\b/i.test(text);
    const language = isMarathi ? 'Marathi' : isSanskrit ? 'Sanskrit' : 'Hindi';
    return { language, script: 'Devanagari', hasDevanagari: true };
  }

  if (bengaliCount > 5) return { language: 'Bengali', script: 'Bengali', hasDevanagari: false };
  if (tamilCount > 5) return { language: 'Tamil', script: 'Tamil', hasDevanagari: false };
  if (teluguCount > 5) return { language: 'Telugu', script: 'Telugu', hasDevanagari: false };
  if (gujaratiCount > 5) return { language: 'Gujarati', script: 'Gujarati', hasDevanagari: false };
  if (punjabiCount > 5) return { language: 'Punjabi', script: 'Gurmukhi', hasDevanagari: false };
  if (arabicCount > 5) return { language: 'Arabic/Urdu', script: 'Arabic', hasDevanagari: false };
  if (cjkCount > 5) return { language: 'Chinese/Japanese/Korean', script: 'CJK', hasDevanagari: false };

  return { language: 'English', script: 'Latin', hasDevanagari: false };
}

/**
 * Normalizes text to Unicode NFC form to preserve Devanagari matras & conjuncts.
 */
export function normalizeUnicodeText(text: string): string {
  if (!text) return '';
  try {
    return text.normalize('NFC');
  } catch {
    return text;
  }
}

/**
 * Converts raw HTML string into structured DocumentIR AST nodes.
 */
export function parseHtmlToIR(htmlString: string, title: string = 'Untitled Document'): DocumentIR {
  const normHtml = normalizeUnicodeText(htmlString);
  const parser = new DOMParser();
  const doc = parser.parseFromString(normHtml, 'text/html');

  const nodes: IRNode[] = [];
  let headingCount = 0;
  let tableCount = 0;
  let imageCount = 0;

  const elements = Array.from(doc.body.children);

  if (elements.length === 0 && doc.body.textContent) {
    const rawText = doc.body.textContent.trim();
    nodes.push({
      id: `p-${Date.now()}-0`,
      type: 'paragraph',
      runs: [{ text: rawText }],
      text: rawText,
    });
  } else {
    elements.forEach((el, idx) => {
      const tag = el.tagName.toLowerCase();
      const nodeText = (el.textContent || '').trim();

      if (/^h[1-6]$/.test(tag)) {
        headingCount++;
        const level = parseInt(tag.replace('h', ''), 10);
        nodes.push({
          id: `node-${idx}`,
          type: 'heading',
          level,
          runs: [{ text: nodeText, bold: true }],
          text: nodeText,
        });
      } else if (tag === 'table') {
        tableCount++;
        const rows: string[][] = [];
        const trs = Array.from(el.querySelectorAll('tr'));
        trs.forEach(tr => {
          const cells = Array.from(tr.querySelectorAll('td, th')).map(td => (td.textContent || '').trim());
          if (cells.length > 0) rows.push(cells);
        });
        nodes.push({
          id: `node-${idx}`,
          type: 'table',
          runs: [],
          tableData: rows,
          text: rows.map(r => r.join(' | ')).join('\n'),
        });
      } else if (tag === 'ul' || tag === 'ol') {
        const lis = Array.from(el.querySelectorAll('li'));
        lis.forEach((li, lIdx) => {
          const liText = (li.textContent || '').trim();
          nodes.push({
            id: `node-${idx}-${lIdx}`,
            type: tag === 'ol' ? 'numbered_list' : 'bullet_list',
            runs: [{ text: liText }],
            text: liText,
          });
        });
      } else if (tag === 'img') {
        imageCount++;
        const imgEl = el as HTMLImageElement;
        nodes.push({
          id: `node-${idx}`,
          type: 'image',
          runs: [],
          imageUrl: imgEl.src || '',
          imageAlt: imgEl.alt || 'Document image',
          text: `[Image: ${imgEl.alt || 'Document image'}]`,
        });
      } else if (nodeText.length > 0) {
        nodes.push({
          id: `node-${idx}`,
          type: 'paragraph',
          runs: [{ text: nodeText }],
          text: nodeText,
        });
      }
    });
  }

  const combinedText = nodes.map(n => n.text || '').join('\n');
  const { language, script, hasDevanagari } = detectLanguageAndScript(combinedText);

  return {
    id: `ir-${Date.now()}`,
    title,
    sourceFormat: 'html',
    detectedLanguage: language,
    detectedScript: script,
    nodes,
    metadata: {
      wordCount: combinedText.split(/\s+/).filter(Boolean).length,
      characterCount: combinedText.length,
      hasTables: tableCount > 0,
      hasImages: imageCount > 0,
      hasDevanagari,
    },
  };
}

/**
 * Exports DocumentIR AST into clean Markdown markup.
 */
export function irToMarkdown(ir: DocumentIR): string {
  let mdText = `# ${ir.title}\n\n`;

  ir.nodes.forEach(node => {
    if (node.type === 'heading') {
      const hashes = '#'.repeat(node.level || 2);
      mdText += `${hashes} ${node.text || ''}\n\n`;
    } else if (node.type === 'paragraph') {
      mdText += `${node.text || ''}\n\n`;
    } else if (node.type === 'bullet_list') {
      mdText += `- ${node.text || ''}\n`;
    } else if (node.type === 'numbered_list') {
      mdText += `1. ${node.text || ''}\n`;
    } else if (node.type === 'table' && node.tableData && node.tableData.length > 0) {
      const rows = node.tableData;
      const header = rows[0];
      mdText += `| ${header.join(' | ')} |\n`;
      mdText += `| ${header.map(() => '---').join(' | ')} |\n`;
      for (let r = 1; r < rows.length; r++) {
        mdText += `| ${rows[r].join(' | ')} |\n`;
      }
      mdText += '\n';
    } else if (node.type === 'image') {
      mdText += `![${node.imageAlt || 'Image'}](${node.imageUrl || ''})\n\n`;
    }
  });

  return mdText.trim();
}

/**
 * Exported helper aliases for backward and cross-module compatibility
 */
export const normalizeUnicode = normalizeUnicodeText;

export function parseDocumentIR(rawText: string, title: string = 'Document'): DocumentIR {
  const normText = normalizeUnicodeText(rawText);
  const paragraphs = normText.split(/\n\s*\n/).filter(Boolean);
  const nodes: IRNode[] = paragraphs.map((p, idx) => {
    const isHeading = /^#+\s+/.test(p);
    if (isHeading) {
      const match = p.match(/^(#+)\s+(.*)/);
      const level = match ? match[1].length : 2;
      const text = match ? match[2] : p;
      return {
        id: `node-${idx}`,
        type: 'heading',
        level,
        runs: [{ text }],
        text,
      };
    }
    return {
      id: `node-${idx}`,
      type: 'paragraph',
      runs: [{ text: p }],
      text: p,
    };
  });

  const { language, script, hasDevanagari } = detectLanguageAndScript(normText);

  return {
    id: `ir-${Date.now()}`,
    title,
    sourceFormat: 'text',
    detectedLanguage: language,
    detectedScript: script,
    nodes,
    metadata: {
      wordCount: normText.split(/\s+/).filter(Boolean).length,
      characterCount: normText.length,
      hasTables: false,
      hasImages: false,
      hasDevanagari,
    },
  };
}
