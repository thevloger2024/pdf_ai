import { PDFPreview } from '../components/PDFPreview';
import { toast } from "react-hot-toast";
import SEO from '../components/SEO';
import { useState, useEffect } from 'react';
import { useParams, Navigate, Link } from 'react-router-dom';
import { motion } from 'motion/react';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { Download, Loader2, RefreshCw, Share2, Image as ImageIcon, ArrowRight, FolderArchive, Archive, Trash2, Plus, Sparkles, FileText } from 'lucide-react';
import { User } from '../types';
import { logActivity, logToolAccess } from '../lib/firebase';
import { sharePdf, downloadFile } from '../lib/utils';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';
import { saveToHistory } from '../lib/storage';
import { useProcessing } from '../contexts/ProcessingContext';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import JSZip from 'jszip';
import PptxGenJS from 'pptxgenjs';
import * as XLSX from 'xlsx';
import { marked } from 'marked';
import { Document, Packer, Paragraph, TextRun } from 'docx';
import { convertWordToPdf } from '../lib/wordConverter';
import { convertUniversalFile, createZipArchive } from '../lib/universalConverter';

// Setup PDF.js worker
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjsLib.GlobalWorkerOptions.workerSrc = workerUrl;

const types: Record<string, { name: string, ext: string, mime: string, accepted?: string }> = {
  word2pdf: { name: 'Word to PDF Converter', ext: 'pdf', mime: 'application/pdf', accepted: '.docx,.doc' },
  docx: { name: 'PDF to Word', ext: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', accepted: '.pdf' },
  jpg: { name: 'PDF to JPG', ext: 'jpg', mime: 'image/jpeg', accepted: '.pdf' },
  png: { name: 'PDF to PNG', ext: 'png', mime: 'image/png', accepted: '.pdf' },
  jpg2pdf: { name: 'JPG to PDF', ext: 'pdf', mime: 'application/pdf', accepted: '.jpg,.jpeg' },
  png2pdf: { name: 'PNG to PDF', ext: 'pdf', mime: 'application/pdf', accepted: '.png' },
  img2pdf: { name: 'Image to PDF', ext: 'pdf', mime: 'application/pdf', accepted: '.jpg,.jpeg,.png,.webp,.bmp' },
  svg: { name: 'PDF to SVG', ext: 'svg', mime: 'image/svg+xml', accepted: '.pdf' },
  rtf: { name: 'PDF to RTF', ext: 'rtf', mime: 'application/rtf', accepted: '.pdf' },
  excel: { name: 'PDF to Excel', ext: 'xlsx', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', accepted: '.pdf' },
  ppt: { name: 'PDF to PowerPoint', ext: 'pptx', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', accepted: '.pdf' },
  txt: { name: 'PDF to Text', ext: 'txt', mime: 'text/plain', accepted: '.pdf' },
  md: { name: 'PDF to Markdown', ext: 'md', mime: 'text/markdown', accepted: '.pdf' },
  excel2md: { name: 'Excel to Markdown', ext: 'md', mime: 'text/markdown', accepted: '.xlsx,.xls' },
  md2json: { name: 'Markdown to JSON', ext: 'json', mime: 'application/json', accepted: '.md,.markdown' },
  excel2json: { name: 'Excel to JSON', ext: 'json', mime: 'application/json', accepted: '.xlsx,.xls,.csv' },
  md2html: { name: 'Markdown to HTML', ext: 'html', mime: 'text/html', accepted: '.md,.markdown' },
  md2js: { name: 'Markdown to JavaScript', ext: 'js', mime: 'text/javascript', accepted: '.md,.markdown' },
  md2py: { name: 'Markdown to Python', ext: 'py', mime: 'text/x-python', accepted: '.md,.markdown' },
  json2js: { name: 'JSON to JavaScript', ext: 'js', mime: 'text/javascript', accepted: '.json' },
  json2py: { name: 'JSON to Python', ext: 'py', mime: 'text/x-python', accepted: '.json' }
};

export default function ConvertTool({ user }: { user: User | null }) {


  const { type } = useParams<{ type: string }>();
  useEffect(() => {
    if (type) logToolAccess('convert_' + type);
  }, [type]);
  const [file, setFile] = useState<File | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [batchResults, setBatchResults] = useState<{ name: string; url: string; blob: Blob; size: number }[]>([]);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isZipping, setIsZipping] = useState(false);
  const [progress, setProgress] = useState<number>(0);
  const [progressLabel, setProgressLabel] = useState<string>('');
  const [result, setResult] = useState<{ url: string, name: string } | null>(null);

  const handleFilesSelect = (selectedFiles: File[]) => {
    if (!selectedFiles || selectedFiles.length === 0) return;
    setFiles(selectedFiles);
    setBatchResults([]);
    setResult(null);
    if (selectedFiles.length === 1) {
      setFile(selectedFiles[0]);
    } else {
      setFile(null);
    }
  };

  useKeyboardShortcuts({
    onEscape: () => {
      setFile(null);
      setFiles([]);
      setBatchResults([]);
      setResult(null);
      toast('File cleared', { icon: '🧹' });
    },
    onSave: () => {
      if (result) {
        downloadFile(result.url, result.name);
      } else if (file && !isProcessing) {
        handleConvert();
      }
    }
  });

  if (!type || !(type in types)) {
    return <Navigate to="/convert" replace />;
  }

  const toolInfo = types[type as keyof typeof types];
  const { startProcessing, updateProgress, finishProcessing, resetProcessing } = useProcessing();

  const handleResult = async (blob: Blob, name: string) => {
    setResult({ url: URL.createObjectURL(blob), name });
    await saveToHistory(name, blob, `convert_to_${type}`);
    finishProcessing(`${toolInfo.name} converted successfully!`);
  };

  const handleBatchConvert = async () => {
    if (files.length === 0) return;
    setIsProcessing(true);
    setProgress(0);
    setProgressLabel(`Starting batch conversion of ${files.length} files...`);
    const results: { name: string; url: string; blob: Blob; size: number }[] = [];

    try {
      for (let i = 0; i < files.length; i++) {
        const curFile = files[i];
        setProgress(Math.round(((i) / files.length) * 100));
        setProgressLabel(`Converting file ${i + 1} of ${files.length}: ${curFile.name}`);

        const targetExt = toolInfo.ext;
        const res = await convertUniversalFile(curFile, targetExt, (p, step) => {
          const overall = Math.round(((i + p / 100) / files.length) * 100);
          setProgress(overall);
          setProgressLabel(`[${i + 1}/${files.length}] ${step}`);
        });

        const url = URL.createObjectURL(res.blob);
        results.push({
          name: res.fileName,
          url,
          blob: res.blob,
          size: res.blob.size,
        });

        await saveToHistory(res.fileName, res.blob, `batch_convert_${type}`);
      }

      setBatchResults(results);
      setProgress(100);
      setProgressLabel('Batch conversion complete!');
      toast.success(`Successfully converted ${results.length} files!`);
      if (user) {
        logActivity(user.uid, `batch_convert_${type}`, { count: results.length });
      }
    } catch (err: any) {
      console.error('Batch convert error:', err);
      toast.error(`Batch conversion error: ${err.message || 'Failed'}`);
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDownloadBatchZip = async () => {
    if (batchResults.length === 0) return;
    setIsZipping(true);
    const toastId = toast.loading('Generating ZIP archive...');
    try {
      const itemsToZip = batchResults.map(b => ({ name: b.name, blob: b.blob }));
      const zipBlob = await createZipArchive(itemsToZip);
      const zipUrl = URL.createObjectURL(zipBlob);
      downloadFile(zipUrl, `${type}_batch_converted_${new Date().toISOString().slice(0, 10)}.zip`);
      toast.success('ZIP downloaded successfully!', { id: toastId });
    } catch (err: any) {
      console.error(err);
      toast.error('Failed to create ZIP', { id: toastId });
    } finally {
      setIsZipping(false);
    }
  };

  useEffect(() => {
    if (isProcessing) {
      updateProgress(progress, progressLabel || 'Converting document...');
    }
  }, [progress, progressLabel, isProcessing, updateProgress]);

  const handleConvert = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(0);
    setProgressLabel('Reading file...');
    setResult(null);
    startProcessing({
      tool: 'convert',
      title: toolInfo.name,
      fileName: file.name,
      status: 'Reading file...',
      progress: 5,
    });

    try {
      const arrayBuffer = await file.arrayBuffer();
      const baseFilename = file.name.replace(/\.[^/.]+$/, '');

      if (type === 'word2pdf') {
        setProgress(20);
        setProgressLabel('Converting MS Word document to PDF...');
        const res = await convertWordToPdf(file, { margin: 'normal', addPageNumbers: true }, (prog, step) => {
          setProgress(prog);
          setProgressLabel(step);
        });
        await handleResult(res.pdfBlob, res.title);
        if (user) {
          logActivity(user.uid, `convert_word_to_pdf`, { filename: file.name });
        }
        return;
      }

      if (type === 'jpg2pdf' || type === 'png2pdf' || type === 'img2pdf') {
        setProgress(25);
        setProgressLabel('Encoding image into PDF document...');
        const pdfDoc = await PDFDocument.create();
        let embeddedImage: any = null;

        // Try direct embedding first for JPG or PNG
        try {
          if (file.type === 'image/jpeg' || /\.(jpg|jpeg)$/i.test(file.name)) {
            embeddedImage = await pdfDoc.embedJpg(arrayBuffer);
          } else if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
            embeddedImage = await pdfDoc.embedPng(arrayBuffer);
          }
        } catch (embedErr) {
          console.warn('Native PDF embedding fallback triggered:', embedErr);
        }

        // Fallback to canvas rendering (handles WebP, BMP, corrupted color-space PNGs, etc.)
        if (!embeddedImage) {
          setProgress(40);
          setProgressLabel('Optimizing image format...');
          const objectUrl = URL.createObjectURL(file);
          const img = new Image();
          await new Promise((resolve, reject) => {
            img.onload = resolve;
            img.onerror = () => reject(new Error('Failed to load image for conversion'));
            img.src = objectUrl;
          });

          const canvas = document.createElement('canvas');
          canvas.width = img.naturalWidth;
          canvas.height = img.naturalHeight;
          const ctx = canvas.getContext('2d');
          if (!ctx) throw new Error('Canvas rendering context not available');

          // White background for transparent PNG or canvas draw
          ctx.fillStyle = '#FFFFFF';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0);
          URL.revokeObjectURL(objectUrl);

          const canvasBlob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
          if (!canvasBlob) throw new Error('Failed to process image canvas');
          const canvasBuffer = await canvasBlob.arrayBuffer();
          embeddedImage = await pdfDoc.embedJpg(canvasBuffer);
        }

        setProgress(75);
        setProgressLabel('Building PDF page...');
        const page = pdfDoc.addPage([embeddedImage.width, embeddedImage.height]);
        page.drawImage(embeddedImage, {
          x: 0,
          y: 0,
          width: embeddedImage.width,
          height: embeddedImage.height,
        });

        const pdfBytes = await pdfDoc.save();
        const pdfBlob = new Blob([pdfBytes], { type: 'application/pdf' });
        setProgress(100);
        setProgressLabel('Completed!');
        await handleResult(pdfBlob, `${baseFilename}.pdf`);

        if (user) {
          logActivity(user.uid, `convert_${type}`, { filename: file.name });
        }
        return;
      }

      if (type === 'excel2json') {
        const wb = XLSX.read(arrayBuffer, { type: 'array' });
        const resultData = {};
        
        wb.SheetNames.forEach(sheetName => {
          const ws = wb.Sheets[sheetName];
          resultData[sheetName] = XLSX.utils.sheet_to_json(ws);
        });
        
        // If there's only one sheet, we can just return its array to be cleaner, but returning the mapped object is safer to not lose data.
        const finalJson = wb.SheetNames.length === 1 ? resultData[wb.SheetNames[0]] : resultData;
        const jsonBlob = new Blob([JSON.stringify(finalJson, null, 2)], { type: toolInfo.mime });
        await handleResult(jsonBlob, `${baseFilename}.json`);
        
      } else if (type === 'md2json') {
        const textDecoder = new TextDecoder('utf-8');
        const mdText = textDecoder.decode(arrayBuffer);
        
        // High-level: Process massive markdown files in chunks to avoid UI freezing and memory limits
        const chunkSize = 1024 * 1024 * 2; // 2MB string chunks
        
        if (mdText.length > chunkSize) {
          const blobParts = ['[\n'];
          let startIndex = 0;
          let isFirst = true;
          
          while (startIndex < mdText.length) {
            setProgress(10 + (startIndex / mdText.length) * 80);
            setProgressLabel(`Processing chunk...`);
            let endIndex = startIndex + chunkSize;
            if (endIndex < mdText.length) {
               const nextNewline = mdText.indexOf('\n\n', endIndex);
               if (nextNewline !== -1 && nextNewline - endIndex < 500000) {
                 endIndex = nextNewline + 2;
               }
            } else {
               endIndex = mdText.length;
            }
            
            const chunk = mdText.substring(startIndex, endIndex);
            const tokens = marked.lexer(chunk);
            
            let jsonString = JSON.stringify(tokens, null, 2).trim();
            if (jsonString.startsWith('[')) jsonString = jsonString.substring(1);
            if (jsonString.endsWith(']')) jsonString = jsonString.substring(0, jsonString.length - 1);
            
            if (jsonString.trim().length > 0) {
               if (!isFirst) blobParts.push(',\n');
               blobParts.push(jsonString);
               isFirst = false;
            }
            
            startIndex = endIndex;
            // Yield to main thread to prevent UI freeze (High-level non-blocking processing)
            await new Promise(r => setTimeout(r, 10));
          }
          
          blobParts.push('\n]');
          const jsonBlob = new Blob(blobParts, { type: toolInfo.mime });
          await handleResult(jsonBlob, `${baseFilename}.json`);
        } else {
          const tokens = marked.lexer(mdText);
          const jsonBlob = new Blob([JSON.stringify(tokens, null, 2)], { type: toolInfo.mime });
          await handleResult(jsonBlob, `${baseFilename}.json`);
        }
        
      } else if (type === 'md2html') {
        const textDecoder = new TextDecoder('utf-8');
        const mdText = textDecoder.decode(arrayBuffer);
        const html = await marked.parse(mdText);
        const htmlBlob = new Blob([html], { type: toolInfo.mime });
        await handleResult(htmlBlob, `${baseFilename}.html`);
        
      } else if (type === 'md2js') {
        const textDecoder = new TextDecoder('utf-8');
        const mdText = textDecoder.decode(arrayBuffer);
        const escaped = mdText.replace(/\\/g, '\\\\').replace(/`/g, '\\`').replace(/\$/g, '\\$');
        const jsText = `export const markdownContent = \`${escaped}\`;\n`;
        const jsBlob = new Blob([jsText], { type: toolInfo.mime });
        await handleResult(jsBlob, `${baseFilename}.js`);

      } else if (type === 'md2py') {
        const textDecoder = new TextDecoder('utf-8');
        const mdText = textDecoder.decode(arrayBuffer);
        const escaped = mdText.replace(/\\/g, '\\\\').replace(/"""/g, '\\"\\"\\"');
        const pyText = `markdown_content = """\n${escaped}\n"""\n`;
        const pyBlob = new Blob([pyText], { type: toolInfo.mime });
        await handleResult(pyBlob, `${baseFilename}.py`);

      } else if (type === 'json2js') {
        const textDecoder = new TextDecoder('utf-8');
        const jsonText = textDecoder.decode(arrayBuffer);
        JSON.parse(jsonText); // validate JSON
        const jsText = `export default ${jsonText};\n`;
        const jsBlob = new Blob([jsText], { type: toolInfo.mime });
        await handleResult(jsBlob, `${baseFilename}.js`);

      } else if (type === 'json2py') {
        const textDecoder = new TextDecoder('utf-8');
        const jsonText = textDecoder.decode(arrayBuffer);
        JSON.parse(jsonText); // validate JSON
        // Basic mapping for Python dict
        const pyStr = jsonText.replace(/\btrue\b/g, 'True').replace(/\bfalse\b/g, 'False').replace(/\bnull\b/g, 'None');
        const pyText = `data = ${pyStr}\n`;
        const pyBlob = new Blob([pyText], { type: toolInfo.mime });
        await handleResult(pyBlob, `${baseFilename}.py`);

      } else if (type === 'excel2md') {
        // Handle Excel to Markdown
        const wb = XLSX.read(arrayBuffer, { type: 'array' });
        let mdText = `# ${baseFilename}\n\n`;
        
        for (let i = 0; i < wb.SheetNames.length; i++) {
          const sheetName = wb.SheetNames[i];
          setProgress(10 + (i / wb.SheetNames.length) * 80);
          setProgressLabel(`Converting sheet ${i + 1} of ${wb.SheetNames.length}...`);
          
          const ws = wb.Sheets[sheetName];
          const data = XLSX.utils.sheet_to_json(ws, { header: 1 }) as any[][];
          
          if (data.length > 0) {
            mdText += `## ${sheetName}\n\n`;
            
            // Render Markdown Table
            const headers = data[0] || [];
            const cols = headers.length || 1; // At least one column
            mdText += `| ${headers.map(h => String(h || '').replace(/\|/g, '\\|')).join(' | ')} |\n`;
            mdText += `| ${Array(cols).fill('---').join(' | ')} |\n`;
            
            for (let r = 1; r < data.length; r++) {
              const row = data[r] || [];
              const paddedRow = Array.from({ length: cols }, (_, i) => row[i] || '');
              mdText += `| ${paddedRow.map(c => String(c).replace(/\|/g, '\\|')).join(' | ')} |\n`;
            }
            mdText += '\n\n';
          }
          await new Promise(r => setTimeout(r, 10)); // Yield to UI
        }
        
        const textBlob = new Blob([mdText.trim() || 'No data found.'], { type: toolInfo.mime });
        await handleResult(textBlob, `${baseFilename}.md`);

        if (user) {
          logActivity(user.uid, `convert_excel_to_md`);
        }
      } else {
        // Handle all PDF based conversions
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        const numPages = pdf.numPages;

        if (type === 'jpg' || type === 'png' || type === 'svg') {
          const zip = new JSZip();
          let singleBlob: Blob | null = null;

          for (let i = 1; i <= numPages; i++) {
            setProgress(10 + (i / numPages) * 80);
            setProgressLabel(`Processing page ${i} of ${numPages}...`);
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 2.0 }); // High quality scale
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            if (!context) continue;

            canvas.height = viewport.height;
            canvas.width = viewport.width;

            // For JPG, set white background before rendering
            if (type === 'jpg' || type === 'svg') {
              context.fillStyle = '#FFFFFF';
              context.fillRect(0, 0, canvas.width, canvas.height);
            }

            await page.render({ canvasContext: context, viewport } as any).promise;

            const blob = await new Promise<Blob | null>(resolve => {
              if (type === 'svg') {
                const imgData = canvas.toDataURL('image/jpeg', 0.9);
                const svgContent = `<svg xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}"><image href="${imgData}" width="${canvas.width}" height="${canvas.height}"/></svg>`;
                resolve(new Blob([svgContent], { type: toolInfo.mime }));
              } else {
                canvas.toBlob(resolve, toolInfo.mime, 0.9);
              }
            });
            
            if (blob) {
              if (numPages === 1) {
                singleBlob = blob;
              } else {
                zip.file(`${baseFilename}_page_${i}.${toolInfo.ext}`, blob);
              }
            }
          }

          if (numPages === 1 && singleBlob) {
            await handleResult(singleBlob, `${baseFilename}.${toolInfo.ext}`);
          } else {
            const zipBlob = await zip.generateAsync({ type: 'blob' });
            await handleResult(zipBlob, `${baseFilename}_images.zip`);
          }
        } else if (type === 'ppt') {
          const pptx = new PptxGenJS();
          
          for (let i = 1; i <= numPages; i++) {
            setProgress(10 + (i / numPages) * 80);
            setProgressLabel(`Processing page ${i} of ${numPages}...`);
            const page = await pdf.getPage(i);
            const viewport = page.getViewport({ scale: 2.0 });
            const canvas = document.createElement('canvas');
            const context = canvas.getContext('2d');
            if (!context) continue;

            canvas.height = viewport.height;
            canvas.width = viewport.width;
            context.fillStyle = '#FFFFFF'; // White bg
            context.fillRect(0, 0, canvas.width, canvas.height);

            await page.render({ canvasContext: context, viewport } as any).promise;
            const imgData = canvas.toDataURL('image/jpeg', 0.9);
            
            const slide = pptx.addSlide();
            slide.addImage({ data: imgData, x: 0, y: 0, w: '100%', h: '100%' });
          }
          
          const pptBlob = await pptx.write({ outputType: 'blob' }) as Blob;
          await handleResult(pptBlob, `${baseFilename}.pptx`);

        } else if (type === 'excel') {
          const wb = XLSX.utils.book_new();

          for (let i = 1; i <= numPages; i++) {
            setProgress(10 + (i / numPages) * 80);
            setProgressLabel(`Extracting table data from page ${i} of ${numPages}...`);
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            
            // Group text items by Y coordinate (rows within 5 units of vertical space)
            const rowGroups: { [y: number]: any[] } = {};
            
            textContent.items.forEach((item: any) => {
              const y = Math.round(item.transform[5] / 4.5) * 4.5;
              if (!rowGroups[y]) rowGroups[y] = [];
              rowGroups[y].push(item);
            });

            // Sort rows top to bottom (Y descending in PDF space)
            const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);
            const sheetData: string[][] = [];
            
            sortedY.forEach(y => {
              // Sort items left to right
              const rowItems = rowGroups[y].sort((a: any, b: any) => a.transform[4] - b.transform[4]);
              
              // Intelligent column spacing: words within 12pt stay in same cell, wider gaps create new columns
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
                lastWidth = item.width || (str.length * 5.5);
              }
              if (currentCell) cells.push(currentCell.trim());
              if (cells.length > 0) sheetData.push(cells);
            });

            const ws = XLSX.utils.aoa_to_sheet(sheetData.length > 0 ? sheetData : [['(No extractable text found on this page)']]);
            XLSX.utils.book_append_sheet(wb, ws, `Page ${i}`);
          }

          const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
          const excelBlob = new Blob([wbout], { type: toolInfo.mime });
          await handleResult(excelBlob, `${baseFilename}.xlsx`);
        } else if (type === 'txt' || type === 'md' || type === 'rtf') {
          let fullText = '';
          
          for (let i = 1; i <= numPages; i++) {
            setProgress(10 + (i / numPages) * 80);
            setProgressLabel(`Processing page ${i} of ${numPages}...`);
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            
            const rowGroups: { [y: number]: any[] } = {};
            
            textContent.items.forEach((item: any) => {
              const y = Math.round(item.transform[5] / 5) * 5;
              if (!rowGroups[y]) rowGroups[y] = [];
              rowGroups[y].push(item);
            });

            const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);
            
            if (type === 'md') {
              fullText += `## Page ${i}\n\n`;
            } else if (type === 'rtf') {
              fullText += `Page ${i}\\par\\par\n`;
            }
            
            sortedY.forEach(y => {
              const rowItems = rowGroups[y].sort((a, b) => a.transform[4] - b.transform[4]);
              let line = rowItems.map(item => item.str).join(' ');
              if (type === 'rtf') {
                // Escape special RTF characters
                line = line.replace(/\\/g, '\\\\').replace(/{/g, '\\{').replace(/}/g, '\\}');
                fullText += line + '\\par\n';
              } else {
                fullText += line + '\n';
              }
            });
            if (type !== 'rtf') {
              fullText += '\n\n';
            } else {
              fullText += '\\par\n';
            }
          }

          let finalOutput = fullText.trim() || 'No readable text found.';
          if (type === 'rtf') {
            finalOutput = `{\\rtf1\\ansi\\ansicpg1252\\deff0\\nouicompat{\\fonttbl{\\f0\\fnil\\fcharset0 Calibri;}}\\viewkind4\\uc1\\pard\\sa200\\sl276\\slmult1\\f0\\fs22\\lang9 ${finalOutput}}`;
          }

          const textBlob = new Blob([finalOutput], { type: toolInfo.mime });
          await handleResult(textBlob, `${baseFilename}.${toolInfo.ext}`);
        } else if (type === 'docx') {
          const children = [];
          for (let i = 1; i <= numPages; i++) {
            setProgress(10 + (i / numPages) * 80);
            setProgressLabel(`Processing page ${i} of ${numPages}...`);
            const page = await pdf.getPage(i);
            const textContent = await page.getTextContent();
            
            const rowGroups: { [y: number]: any[] } = {};
            
            textContent.items.forEach((item: any) => {
              const y = Math.round(item.transform[5] / 5) * 5;
              if (!rowGroups[y]) rowGroups[y] = [];
              rowGroups[y].push(item);
            });

            const sortedY = Object.keys(rowGroups).map(Number).sort((a, b) => b - a);
            
            sortedY.forEach(y => {
              const rowItems = rowGroups[y].sort((a, b) => a.transform[4] - b.transform[4]);
              const text = rowItems.map((item: any) => item.str).join(' ');
              children.push(new Paragraph({
                children: [new TextRun(text)]
              }));
            });
            children.push(new Paragraph({ text: '' }));
          }

          const doc = new Document({
            sections: [{
              properties: {},
              children: children.length > 0 ? children : [new Paragraph({ text: 'No readable text found.' })],
            }],
          });

          const docxBlob = await Packer.toBlob(doc);
          await handleResult(docxBlob, `${baseFilename}.docx`);
        }

        if (user) {
          logActivity(user.uid, `convert_pdf_to_${type}`, { pages: numPages });
        }
      }

    } catch (error) {
      console.error(error);
      toast.error(`An error occurred while converting the PDF. Please ensure the file is a valid PDF.`);
      resetProcessing();
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-12 md:py-20">
      <SEO title={toolInfo.name} description={`Convert your file securely using our ${toolInfo.name} tool.`} />

      {/* Cross-format banner pointing to Universal Converter */}
      <div className="mb-8 p-4 rounded-2xl bg-blue-50/80 dark:bg-blue-950/40 border border-blue-200 dark:border-blue-800/60 flex flex-col sm:flex-row items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2.5">
          <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400 shrink-0" />
          <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
            <strong>Need to convert multiple formats at once?</strong> Upload any file type with our Universal Any-to-Any Converter.
          </p>
        </div>
        <Link 
          to="/universal-converter" 
          className="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-semibold whitespace-nowrap transition-colors"
        >
          <span>Universal Converter</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </Link>
      </div>

      <div className="text-center mb-10">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-100 mb-3">{toolInfo.name}</h1>
        <p className="text-slate-600 dark:text-slate-400 text-sm sm:text-base">
          Select one or multiple files to convert them quickly and securely in your browser.
        </p>
        
        {(type === 'jpg2pdf' || type === 'png2pdf' || type === 'img2pdf') && (
          <div className="mt-4 inline-flex items-center gap-2 px-4 py-2 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 rounded-full text-xs font-medium border border-amber-200 dark:border-amber-800/60">
            <span>Want to merge multiple images into one PDF?</span>
            <Link to="/image-to-pdf" className="font-bold underline hover:text-amber-900 dark:hover:text-amber-100 flex items-center gap-1">
              Merge Images to PDF <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        )}
      </div>

      {files.length === 0 && !file ? (
        <FileUploader 
          multiple={true}
          onFilesSelect={handleFilesSelect}
          onFileSelect={(f) => {
            setFile(f);
            setFiles([f]);
          }}
          title="Select file(s)" 
          subtitle="Drag & drop single or multiple files here"
          accept={toolInfo.accepted || ".pdf"}
        />
      ) : files.length > 1 ? (
        /* Multi-File Batch Queue UI */
        <motion.div initial={{ opacity: 0, scale: 0.98 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-6 sm:p-8 border border-slate-200 dark:border-slate-700/60 shadow-sm">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-6 border-b border-slate-100 dark:border-slate-700">
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100">
                Batch Files ({files.length} items)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Target format: <span className="font-semibold text-blue-600 dark:text-blue-400">.{toolInfo.ext.toUpperCase()}</span>
                <span className="mx-1.5">·</span>
                <span className="font-mono tabular-nums">{batchResults.length} converted</span>
              </p>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => {
                  setFiles([]);
                  setBatchResults([]);
                  setFile(null);
                }}
                disabled={isProcessing}
                className="px-3 py-2 text-xs font-medium text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white bg-slate-100 dark:bg-slate-700 rounded-xl transition-colors"
              >
                Clear All
              </button>
              {batchResults.length < files.length && (
                <button
                  onClick={handleBatchConvert}
                  disabled={isProcessing}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition-colors shadow-sm"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isProcessing ? 'animate-spin' : ''}`} />
                  <span>{isProcessing ? 'Converting...' : `Convert All (${files.length})`}</span>
                </button>
              )}
            </div>
          </div>

          {/* Progress bar */}
          {isProcessing && (
            <div className="my-6">
              <ProgressBar progress={progress} label={progressLabel} />
            </div>
          )}

          {/* Batch ZIP Banner if any files converted */}
          {batchResults.length > 0 && (
            <div className="mt-6 p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
                  <Archive className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {batchResults.length} of {files.length} Files Converted!
                  </h4>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    Download files one by one below or download all combined as a ZIP archive.
                  </p>
                </div>
              </div>
              <button
                onClick={handleDownloadBatchZip}
                disabled={isZipping}
                className="inline-flex items-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-xl transition-colors shadow-sm whitespace-nowrap"
              >
                <FolderArchive className="w-4 h-4" />
                <span>{isZipping ? 'Creating ZIP...' : 'Download All as .ZIP'}</span>
              </button>
            </div>
          )}

          {/* Files List */}
          <div className="mt-6 divide-y divide-slate-100 dark:divide-slate-700/60">
            {files.map((f, i) => {
              const base = f.name.replace(/\.[^/.]+$/, '');
              const expectedName = `${base}.${toolInfo.ext}`;
              const convertedItem = batchResults.find(b => b.name === expectedName || b.name.startsWith(base));

              return (
                <div key={i} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="min-w-0 flex-1 flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center shrink-0">
                      <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                        {f.name}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
                        {(f.size / 1024).toFixed(1)} KB
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span className={convertedItem ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-slate-500'}>
                          {convertedItem ? 'Converted' : isProcessing ? 'In queue' : 'Ready'}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Individual Download Button */}
                  {convertedItem ? (
                    <button
                      onClick={() => downloadFile(convertedItem.url, convertedItem.name)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors shadow-sm"
                      title={`Download ${convertedItem.name}`}
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>Download</span>
                    </button>
                  ) : (
                    <span className="text-xs text-slate-400 dark:text-slate-500">Pending</span>
                  )}
                </div>
              );
            })}
          </div>
        </motion.div>
      ) : (
        /* Single-File UI */
        <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm">
          {!result ? (
            <div className="max-w-md mx-auto text-center">
              <div className="flex items-center justify-between bg-slate-50 dark:bg-slate-900/50 p-4 rounded-xl border border-slate-100 dark:border-slate-800 mb-8">
                <span className="font-medium text-slate-700 dark:text-slate-300 truncate mr-4">{file?.name}</span>
                <span className="text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums">
                  {file ? (file.size / (1024 * 1024)).toFixed(2) : '0'} MB
                </span>
              </div>

              <div className="flex gap-4">
                <button 
                  onClick={() => {
                    setFile(null);
                    setFiles([]);
                  }} 
                  className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors"
                >
                  Cancel
                </button>
                <button 
                  onClick={handleConvert} 
                  disabled={isProcessing}
                  className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  {isProcessing ? <><Loader2 className="w-5 h-5 animate-spin" /> Converting...</> : 'Convert Now'}
                </button>
              </div>
              
              {isProcessing && (
                <div className="mt-6 text-left">
                  <ProgressBar progress={progress} label={progressLabel} />
                </div>
              )}
            </div>
          ) : (
            <div className="text-center max-w-md mx-auto">
              <div className="mb-6 w-full flex justify-center">
                {result.name.toLowerCase().endsWith('.pdf') ? (
                  <PDFPreview file={result.url} />
                ) : result.name.toLowerCase().match(/\.(jpg|jpeg|png|webp|svg)$/) ? (
                  <img src={result.url} alt="Converted preview" className="max-w-full h-auto rounded shadow-md border border-slate-200 dark:border-slate-700 max-h-[300px] object-contain" />
                ) : (
                  <div className="w-20 h-20 bg-emerald-100 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto mb-6">
                    <RefreshCw className="w-10 h-10" />
                  </div>
                )}
              </div>
              <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">Conversion Complete!</h2>
              <p className="text-slate-500 dark:text-slate-400 mb-8">Your converted file is ready for download.</p>

              <div className="flex flex-col sm:flex-row gap-4">
                <button onClick={() => { setFile(null); setFiles([]); setResult(null); }} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                  Convert Another
                </button>
                <button onClick={() => sharePdf(result.url, result.name)} className="flex-1 px-6 py-3 bg-blue-50 dark:bg-blue-500/10 hover:bg-blue-100 text-blue-700 dark:text-blue-400 rounded-xl font-medium transition-colors flex justify-center items-center gap-2">
                  <Share2 className="w-5 h-5" /> Share
                </button>
                <button 
                  onClick={() => downloadFile(result.url, result.name)}
                  className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 cursor-pointer shadow-sm"
                >
                  <Download className="w-5 h-5" /> Download
                </button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </div>
  );
}
