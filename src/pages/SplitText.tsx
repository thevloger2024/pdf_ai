import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { Download, Loader2, FileText, Settings, ArrowLeft } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { logActivity, logToolAccess } from '../lib/firebase';
import { User } from '../types';
import * as XLSX from 'xlsx';
import Papa from 'papaparse';
import JSZip from 'jszip';

interface SplitResult {
  name: string;
  url: string;
}

interface GeneratedPart {
  name: string;
  blob: Blob;
}

export default function SplitText({ user }: { user: User | null }) {
  const [searchParams] = useSearchParams();
  const type = searchParams.get('type') || 'csv';

  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [splitMethod, setSplitMethod] = useState<'lines' | 'headers'>('lines');
  const [linesPerFile, setLinesPerFile] = useState<number>(1000);
  const [results, setResults] = useState<SplitResult[]>([]);
  const [zipUrl, setZipUrl] = useState<string | null>(null);

  useEffect(() => {
    logToolAccess('split_text_' + type);
  }, [type]);

  // Revoke generated object URLs when a new result set replaces them or the page unmounts.
  useEffect(() => {
    return () => {
      results.forEach((result) => URL.revokeObjectURL(result.url));
      if (zipUrl) URL.revokeObjectURL(zipUrl);
    };
  }, [results, zipUrl]);

  const handleFileSelect = (selectedFile: File) => {
    setFile(selectedFile);
    setResults([]);
    setZipUrl(null);
  };

  const processSplit = async () => {
    if (!file) return;
    const chunkSize = Math.max(1, Math.min(100000, Math.floor(Number(linesPerFile) || 1000)));
    setIsProcessing(true);
    setProgress(0);

    try {
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'split_file';
      const generated: GeneratedPart[] = [];

      if (type === 'excel') {
        // Split the first worksheet into real XLSX files. The first row is repeated as a header.
        setProgress(5);
        const workbook = XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
        const sourceSheetName = workbook.SheetNames[0];
        if (!sourceSheetName) throw new Error('The workbook does not contain any worksheets.');

        const sourceSheet = workbook.Sheets[sourceSheetName];
        const rows = XLSX.utils.sheet_to_json<unknown[]>(sourceSheet, {
          header: 1,
          raw: true,
          defval: '',
          blankrows: false
        });
        if (!rows.length) throw new Error('The first worksheet is empty.');

        const header = rows[0];
        const dataRows = rows.slice(1);
        const partCount = Math.max(1, Math.ceil(dataRows.length / chunkSize));

        for (let i = 0; i < partCount; i++) {
          const partRows = dataRows.slice(i * chunkSize, (i + 1) * chunkSize);
          const outputWorkbook = XLSX.utils.book_new();
          const outputSheet = XLSX.utils.aoa_to_sheet([header, ...partRows]);
          XLSX.utils.book_append_sheet(outputWorkbook, outputSheet, (sourceSheetName || 'Sheet1').slice(0, 31));
          const bytes = XLSX.write(outputWorkbook, { bookType: 'xlsx', type: 'array' });
          generated.push({
            name: baseName + '_part' + (i + 1) + '.xlsx',
            blob: new Blob([bytes], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
          });
          setProgress(10 + ((i + 1) / partCount) * 80);
          if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      } else if (type === 'csv') {
        // Papa Parse keeps quoted fields containing commas and embedded newlines together.
        setProgress(5);
        const parsed = Papa.parse<string[]>(await file.text(), { skipEmptyLines: 'greedy' });
        if (parsed.errors.length) {
          throw new Error('CSV parsing failed: ' + parsed.errors[0].message);
        }
        if (!parsed.data.length) throw new Error('The CSV file is empty.');

        const header = parsed.data[0];
        const dataRows = parsed.data.slice(1);
        const partCount = Math.max(1, Math.ceil(dataRows.length / chunkSize));
        for (let i = 0; i < partCount; i++) {
          const partRows = dataRows.slice(i * chunkSize, (i + 1) * chunkSize);
          const csvContent = Papa.unparse([header, ...partRows], {
            delimiter: parsed.meta.delimiter || ',',
            newline: parsed.meta.linebreak || '\r\n'
          });
          generated.push({
            name: baseName + '_part' + (i + 1) + '.csv',
            blob: new Blob([csvContent], { type: 'text/csv;charset=utf-8' })
          });
          setProgress(10 + ((i + 1) / partCount) * 80);
          if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      } else {
        const text = await file.text();
        let chunks: string[] = [];

        if (type === 'md' && splitMethod === 'headers') {
          // Split before each Markdown heading while keeping the heading in its section.
          chunks = text.split(/(?=^#{1,6}\s+.+$)/m).filter(part => part.trim().length > 0);
        } else {
          const lines = text.split(/\r\n|\n|\r/);
          for (let i = 0; i < lines.length; i += chunkSize) {
            chunks.push(lines.slice(i, i + chunkSize).join('\n'));
          }
        }

        if (!chunks.length) throw new Error('The selected file is empty.');
        const extension = type === 'md' ? 'md' : 'txt';
        for (let i = 0; i < chunks.length; i++) {
          generated.push({
            name: baseName + '_part' + (i + 1) + '.' + extension,
            blob: new Blob([chunks[i]], { type: type === 'md' ? 'text/markdown;charset=utf-8' : 'text/plain;charset=utf-8' })
          });
          setProgress(10 + ((i + 1) / chunks.length) * 80);
          if (i % 5 === 0) await new Promise(resolve => setTimeout(resolve, 0));
        }
      }

      if (!generated.length) throw new Error('No output files were generated.');

      // Build the ZIP from the actual output Blobs before enabling Download All.
      const zip = new JSZip();
      generated.forEach(part => zip.file(part.name, part.blob));
      setProgress(95);
      const zipBlob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE', compressionOptions: { level: 6 } });
      const nextResults = generated.map(part => ({ name: part.name, url: URL.createObjectURL(part.blob) }));
      const nextZipUrl = URL.createObjectURL(zipBlob);

      setResults(nextResults);
      setZipUrl(nextZipUrl);
      setProgress(100);
      if (user) {
        logActivity(user.uid, 'split_text', { type, filesGenerated: generated.length });
      }
      toast.success('Split into ' + generated.length + ' files. ZIP is ready to download.');
    } catch (error) {
      console.error(error);
      toast.error(error instanceof Error ? error.message : 'Failed to split file.');
    } finally {
      setIsProcessing(false);
    }
  };

  const getTitle = () => {
    if (type === 'excel') return 'Split Excel Workbook';
    if (type === 'md') return 'Split Markdown';
    if (type === 'txt') return 'Split Text';
    return 'Split CSV';
  };

  const downloadAll = () => {
    if (!zipUrl || !file) {
      toast.error('The ZIP archive is not ready yet.');
      return;
    }
    const a = document.createElement('a');
    a.href = zipUrl;
    a.download = 'split_' + file.name.replace(/\.[^.]+$/, '') + '.zip';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 md:py-20">
      <SEO title={getTitle() + ' - PDF AI'} description="Split large text, CSV, Excel, or Markdown files in your browser." />

      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-200 mb-4">{getTitle()}</h1>
        <p className="text-slate-600 dark:text-slate-400">Upload your file and choose how you want to split it. Processing happens in your browser.</p>
      </div>

      {!file ? (
        <FileUploader onFileSelect={handleFileSelect} title="Select File" />
      ) : results.length === 0 ? (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-2xl mx-auto">
          <div className="flex items-center gap-4 mb-8 pb-6 border-b border-slate-100 dark:border-slate-700">
            <div className="w-12 h-12 bg-blue-100 text-blue-600 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-200">{file.name}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{(file.size / 1024).toFixed(2)} KB</p>
            </div>
          </div>

          <div className="space-y-6 mb-8">
            {type === 'md' && (
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Split Method</label>
                <div className="flex gap-4">
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={splitMethod === 'lines'} onChange={() => setSplitMethod('lines')} className="text-blue-600" />
                    <span className="text-slate-700 dark:text-slate-300">By Lines</span>
                  </label>
                  <label className="flex items-center gap-2 cursor-pointer">
                    <input type="radio" checked={splitMethod === 'headers'} onChange={() => setSplitMethod('headers')} className="text-blue-600" />
                    <span className="text-slate-700 dark:text-slate-300">By Headers</span>
                  </label>
                </div>
              </div>
            )}

            {(splitMethod === 'lines' || type === 'csv' || type === 'excel') && (
              <div>
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">
                  {type === 'csv' ? 'Records per file (header is repeated)' : type === 'excel' ? 'Rows per workbook (header is repeated)' : 'Lines per file'}
                </label>
                <input
                  type="number"
                  value={linesPerFile}
                  onChange={(e) => setLinesPerFile(Math.max(1, Math.min(100000, Math.floor(Number(e.target.value) || 1))))}
                  className="w-full px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none"
                  min="1"
                  max="100000"
                />
                {type === 'excel' && <p className="text-xs text-slate-500 mt-2">The first worksheet is split into separate XLSX files. Other worksheets are not included in each part.</p>}
              </div>
            )}
          </div>

          <div className="flex gap-4">
            <button onClick={() => setFile(null)} className="flex-1 py-3 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-700/50 rounded-xl transition-colors">
              Cancel
            </button>
            <button
              onClick={processSplit}
              disabled={isProcessing}
              className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors flex justify-center items-center gap-2 disabled:opacity-60"
            >
              {isProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : <Settings className="w-5 h-5" />}
              {isProcessing ? 'Processing...' : 'Split File'}
            </button>
          </div>
          {isProcessing && (
            <div className="mt-6">
              <ProgressBar progress={progress} label="Processing file..." />
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-4xl mx-auto">
          <div className="flex justify-between items-center mb-6 gap-4">
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200">Generated Files ({results.length})</h2>
            <button onClick={downloadAll} disabled={!zipUrl} className="px-6 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-medium rounded-lg transition-colors flex items-center gap-2">
              <Download className="w-4 h-4" /> Download All (.zip)
            </button>
          </div>

          <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-4 max-h-[60vh] overflow-y-auto pr-2">
            {results.map((res, i) => (
              <div key={res.name + i} className="flex items-center justify-between p-4 bg-slate-50 dark:bg-slate-800 rounded-xl border border-slate-200 dark:border-slate-700">
                <span className="text-sm font-medium text-slate-700 dark:text-slate-300 truncate mr-4" title={res.name}>{res.name}</span>
                <a href={res.url} download={res.name} className="p-2 text-blue-600 hover:bg-blue-100 dark:hover:bg-slate-700 rounded-lg transition-colors" aria-label={'Download ' + res.name}>
                  <Download className="w-4 h-4" />
                </a>
              </div>
            ))}
          </div>

          <div className="mt-8 pt-6 border-t border-slate-100 dark:border-slate-700 text-center">
            <button onClick={() => { setFile(null); setResults([]); setZipUrl(null); }} className="text-blue-600 dark:text-blue-400 font-medium hover:underline flex items-center justify-center gap-2 mx-auto">
              <ArrowLeft className="w-4 h-4" /> Split Another File
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
