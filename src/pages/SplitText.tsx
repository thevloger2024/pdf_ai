import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import SEO from '../components/SEO';
import { FileUploader } from '../components/FileUploader';
import { ProgressBar } from '../components/ProgressBar';
import { Download, Loader2, FileText, Settings, ArrowLeft, RefreshCw, Check, Sparkles } from 'lucide-react';
import { toast } from 'react-hot-toast';
import { saveToHistory } from '../lib/storage';
import { logActivity, logToolAccess } from '../lib/firebase';
import { User } from '../types';
import JSZip from 'jszip';

type ChunkStatus = {
  id: number;
  name: string;
  content: string;
  status: 'pending' | 'processing' | 'success' | 'error';
  url?: string;
  blob?: Blob;
  errorMessage?: string;
};

export default function SplitText({ user }: { user: User | null }) {
  const [searchParams] = useSearchParams();
  const type = searchParams.get('type') || 'csv';
  
  const [file, setFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [progressLabel, setProgressLabel] = useState('');
  
  const [splitMethod, setSplitMethod] = useState<'lines' | 'content' | 'ai'>('lines');
  const [linesPerFile, setLinesPerFile] = useState<number>(1000);
  const [aiMarkers, setAiMarkers] = useState<string[]>([]);
  const [isDetecting, setIsDetecting] = useState(false);
  
  const [results, setResults] = useState<{name: string, url: string}[]>([]);
  const [zipUrl, setZipUrl] = useState<string | null>(null);
  
  const [chunksState, setChunksState] = useState<ChunkStatus[]>([]);
  const [hasErrors, setHasErrors] = useState(false);
  const [previewChunks, setPreviewChunks] = useState<{name: string, summary: string}[]>([]);
  const [textPreview, setTextPreview] = useState<string>('');

  useEffect(() => {
    logToolAccess('split_text_' + type);
  }, [type]);

  const handleAiDetect = async () => {
    if (!textPreview) return;
    setIsDetecting(true);
    try {
      const res = await fetch('/api/ai-split-detect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: textPreview, type })
      });
      if (!res.ok) {
         const data = await res.json();
         throw new Error(data.error || 'Failed to detect');
      }
      const data = await res.json();
      if (data.splitPoints && data.splitPoints.length > 0) {
        setAiMarkers(data.splitPoints);
        toast.success('AI found optimal split points!');
      } else {
        toast.error('AI could not find logical split points.');
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error detecting split points.');
    } finally {
      setIsDetecting(false);
    }
  };

  useEffect(() => {
    if (!textPreview) return;
    try {
      let chunks = [];
      const baseName = file ? file.name.substring(0, file.name.lastIndexOf('.')) : 'file';
      const isCodeContent = (type === 'md' || type === 'json' || type === 'py' || type === 'js') && splitMethod === 'content';
      
      if (splitMethod === 'ai') {
        if (aiMarkers.length === 0) {
           chunks.push({ name: 'Waiting for AI analysis...', summary: 'Click "Analyze Document"' });
        } else {
           try {
             const escaped = aiMarkers.map(m => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
             const regex = new RegExp("(" + escaped + ")", "m");
             const parts = textPreview.split(regex);
             
             let chunkNum = 1;
             let currentContent = parts[0] || '';
             
             for (let i = 1; i < Math.min(parts.length, 10); i += 2) {
                const header = parts[i] || '';
                const body = parts[i+1] || '';
                if (currentContent.trim()) {
                   chunks.push({ name: `${baseName}_part${chunkNum}.${type === 'csv' || type === 'excel' ? 'csv' : (['md','json','py','js'].includes(type) ? type : 'txt')}`, summary: currentContent.substring(0, 50).replace(/\n/g, ' ') });
                   chunkNum++;
                }
                currentContent = header + body;
             }
             if (currentContent.trim()) {
                chunks.push({ name: `${baseName}_part${chunkNum}.${type === 'csv' || type === 'excel' ? 'csv' : (['md','json','py','js'].includes(type) ? type : 'txt')}`, summary: currentContent.substring(0, 50).replace(/\n/g, ' ') });
             }
           } catch(e) {
             chunks.push({ name: 'Error building preview', summary: 'AI markers invalid' });
           }
        }
      } else if (isCodeContent) {
        let parts: string[] = [];
        if (type === 'md') {
          parts = textPreview.split(/(^#+ .*$)/m);
        } else if (type === 'py') {
          parts = textPreview.split(/(^class .*?:$|^def .*?:$)/m);
        } else if (type === 'js') {
          parts = textPreview.split(/(^class .*?\{|^function .*?\(.*?\) *\{|^(?:export )?const .*? = .*?=>)/m);
        } else if (type === 'json') {
          try {
            const data = JSON.parse(textPreview);
            if (Array.isArray(data)) {
              for (let i = 0; i < Math.min(data.length, 5); i++) {
                chunks.push({ name: `${baseName}_part${i+1}.json`, summary: 'Array Item ' + i });
              }
            } else if (typeof data === 'object' && data !== null) {
              const keys = Object.keys(data).slice(0, 5);
              for (let i = 0; i < keys.length; i++) {
                chunks.push({ name: `${baseName}_part${i+1}.json`, summary: 'Key: ' + keys[i] });
              }
            }
          } catch(e) {
            chunks.push({ name: 'Preview limited for malformed JSON', summary: 'Will fallback to lines' });
          }
        }
        
        if (type !== 'json') {
          let chunkNum = 1;
          for (let i = 1; i < Math.min(parts.length, 10); i += 2) {
             const header = parts[i];
             if (header && header.trim()) {
               chunks.push({ name: `${baseName}_part${chunkNum}.${type}`, summary: header.trim().substring(0, 50) });
               chunkNum++;
             }
          }
        }
      } else {
        const lines = textPreview.split('\n');
        let chunkNum = 1;
        for (let i = 0; i < Math.min(lines.length, linesPerFile * 5); i += linesPerFile) {
          const chunkLines = lines.slice(i, i + linesPerFile);
          if (chunkLines.length > 0) {
            chunks.push({ name: `${baseName}_part${chunkNum}.txt`, summary: `Lines ${i+1} to ${i + chunkLines.length}` });
            chunkNum++;
          }
        }
      }
      setPreviewChunks(chunks);
    } catch(e) {
      console.error('Preview error', e);
    }
  }, [textPreview, splitMethod, linesPerFile, type, file, aiMarkers]);

  const handleFileSelect = (selectedFile: File) => {
    setFile(selectedFile);
    setResults([]);
    setZipUrl(null);
    setChunksState([]);
    setHasErrors(false);
    selectedFile.slice(0, 1024 * 50).text().then(t => setTextPreview(t));
  };

  const executeChunks = async (chunksToProcess: ChunkStatus[]) => {
    setIsProcessing(true);
    setHasErrors(false);
    
    let currentChunks = [...chunksState];
    if (currentChunks.length === 0) {
      currentChunks = chunksToProcess;
    }
    
    let anyError = false;

    for (let i = 0; i < currentChunks.length; i++) {
      const chunk = currentChunks[i];
      if (chunk.status === 'success') continue;

      currentChunks[i].status = 'processing';
      if (i % 5 === 0) {
        setChunksState([...currentChunks]);
        setProgress(((i + 1) / currentChunks.length) * 100);
        setProgressLabel(`Processing chunk ${chunk.id}...`);
        await new Promise(r => setTimeout(r, 10)); // UI yield
      }

      try {
        if (!chunk.content) throw new Error("Chunk content empty");
        const mimeType = (type === 'csv' || type === 'excel') ? 'text/csv' : 'text/plain';
        const blob = new Blob([chunk.content], { type: mimeType });
        
        currentChunks[i].status = 'success';
        currentChunks[i].blob = blob;
        currentChunks[i].url = URL.createObjectURL(blob);
      } catch (err: any) {
        console.error('Text chunk error:', err);
        currentChunks[i].status = 'error';
        currentChunks[i].errorMessage = err.message || 'Memory limit exceeded';
        anyError = true;
      }
    }

    setChunksState([...currentChunks]);
    setHasErrors(anyError);

    const successfulChunks = currentChunks.filter(c => c.status === 'success' && c.blob);
    if (successfulChunks.length > 0) {
      try {
        setProgressLabel('Generating ZIP archive...');
        const zip = new JSZip();
        const urls: {name: string, url: string}[] = [];
        for (const c of successfulChunks) {
          zip.file(c.name, c.blob!);
          urls.push({ name: c.name, url: c.url! });
        }
        
        await new Promise(r => setTimeout(r, 50)); // Memory yield
        
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        setZipUrl(URL.createObjectURL(zipBlob));
        setResults(urls);
      } catch (err: any) {
         console.error('Zip generation failed', err);
         toast.error('Failed to generate ZIP. Try smaller chunk sizes.');
      }
    }

    setIsProcessing(false);
    setProgressLabel('');
    if (!anyError) {
      toast.success('Successfully split file!');
      if (user) {
        logActivity(user.uid, 'split_text_' + type, { chunks: successfulChunks.length });
      }
    } else {
      toast.error('Some chunks failed. You can retry them.');
    }
  };

  const processSplit = async () => {
    if (!file) return;
    setIsProcessing(true);
    setProgress(0);
    setChunksState([]);
    setHasErrors(false);
    
    try {
      setProgressLabel('Reading file...');
      const text = await file.text();
      const baseName = file.name.substring(0, file.name.lastIndexOf('.')) || file.name;
      const isCodeContent = (type === 'md' || type === 'json' || type === 'py' || type === 'js') && splitMethod === 'content';
      
      const extractedChunks: {name: string, content: string}[] = [];
      let fileIndex = 1;
      
      let finalParts: string[] = [];
      
      if (splitMethod === 'ai' && aiMarkers.length > 0) {
         const escaped = aiMarkers.map(m => m.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|');
         const regex = new RegExp("(" + escaped + ")", "m");
         finalParts = text.split(regex);
         
         let currentPart = finalParts[0] || '';
         const ext = type === 'csv' || type === 'excel' ? 'csv' : (['md','json','py','js'].includes(type) ? type : 'txt');
         
         for (let i = 1; i < finalParts.length; i += 2) {
           const header = finalParts[i] || '';
           const content = finalParts[i+1] || '';
           
           if (currentPart.trim()) {
             extractedChunks.push({
               name: `${baseName}_part${fileIndex}.${ext}`,
               content: currentPart
             });
             fileIndex++;
           }
           currentPart = header + content;
           if (i % 20 === 0) {
             setProgress((i / finalParts.length) * 50);
             await new Promise(r => setTimeout(r, 0));
           }
         }
         if (currentPart.trim()) {
           extractedChunks.push({
             name: `${baseName}_part${fileIndex}.${ext}`,
             content: currentPart
           });
         }
      } else if (isCodeContent) {
        let parts: string[] = [];
        let ext = type;
        
        if (type === 'md') {
          parts = text.split(/(^#+ .*$)/m);
        } else if (type === 'py') {
          parts = text.split(/(^class .*?:$|^def .*?:$)/m);
        } else if (type === 'js') {
          parts = text.split(/(^class .*?\{|^function .*?\(.*?\) *\{|^(?:export )?const .*? = .*?=>)/m);
        } else if (type === 'json') {
          try {
            const data = JSON.parse(text);
            parts.push('');
            if (Array.isArray(data)) {
              for (let i = 0; i < data.length; i++) {
                parts.push('');
                parts.push(JSON.stringify(data[i], null, 2));
              }
            } else if (typeof data === 'object' && data !== null) {
              const keys = Object.keys(data);
              for (const key of keys) {
                parts.push('');
                parts.push(JSON.stringify({ [key]: data[key] }, null, 2));
              }
            } else {
              parts.push('');
              parts.push(text);
            }
          } catch(e) {
            parts.push('');
            parts.push('');
            parts.push(text);
          }
        }

        let currentPart = parts[0] || '';
        
        for (let i = 1; i < parts.length; i += 2) {
          const header = parts[i];
          const content = parts[i+1] || '';
          
          if (currentPart.trim()) {
            extractedChunks.push({
              name: `${baseName}_part${fileIndex}.${ext}`,
              content: currentPart
            });
            fileIndex++;
          }
          currentPart = header + '\n' + content;
          if (i % 20 === 0) {
            setProgress((i / parts.length) * 50);
            await new Promise(r => setTimeout(r, 0));
          }
        }
        if (currentPart.trim()) {
          extractedChunks.push({
            name: `${baseName}_part${fileIndex}.${ext}`,
            content: currentPart
          });
        }
      } else {
        let currentIndex = 0;
        const hasHeader = (type === 'csv' || type === 'excel');
        let headerLine = '';
        if (hasHeader) {
           const firstNewline = text.indexOf('\n');
           headerLine = firstNewline !== -1 ? text.substring(0, firstNewline) : text;
           currentIndex = firstNewline !== -1 ? firstNewline + 1 : text.length;
        }
        
        while (currentIndex < text.length) {
          let linesCollected = 0;
          let chunkStart = currentIndex;
          let chunkEnd = currentIndex;
          
          while (linesCollected < linesPerFile && chunkEnd < text.length) {
             const nextNewline = text.indexOf('\n', chunkEnd);
             if (nextNewline === -1) {
               chunkEnd = text.length;
               linesCollected++;
               break;
             }
             chunkEnd = nextNewline + 1;
             linesCollected++;
          }
          
          if (chunkEnd > chunkStart) {
             const chunkStr = text.substring(chunkStart, chunkEnd);
             const finalContent = hasHeader ? headerLine + '\n' + chunkStr : chunkStr;
             if (finalContent.trim()) {
               const ext = type === 'csv' || type === 'excel' ? 'csv' : (['md','json','py','js'].includes(type) ? type : 'txt');
               extractedChunks.push({
                 name: `${baseName}_part${fileIndex}.${ext}`,
                 content: finalContent
               });
               fileIndex++;
             }
             currentIndex = chunkEnd;
          }
          if (fileIndex % 100 === 0) {
            setProgress((currentIndex / text.length) * 50);
            await new Promise(r => setTimeout(r, 0));
          }
        }
      }

      const initialChunks: ChunkStatus[] = extractedChunks.map((c, idx) => ({
        id: idx + 1,
        name: c.name,
        content: c.content,
        status: 'pending'
      }));

      setChunksState(initialChunks);
      await executeChunks(initialChunks);
      
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || "Failed to split file. Memory limit exceeded?");
      setIsProcessing(false);
    }
  };

  const handleRetryFailed = async () => {
    await executeChunks(chunksState);
  };

  const getTitle = () => {
    if (type === 'excel') return 'Split to Excel';
    if (type === 'md') return 'Split Markdown';
    if (type === 'json') return 'Split JSON';
    if (type === 'py') return 'Split Python';
    if (type === 'js') return 'Split JavaScript';
    return 'Split Text/CSV';
  };

  return (
    <div className="max-w-5xl mx-auto px-4 py-12 md:py-20">
      <SEO title={`${getTitle()} - PDF AI`} description="Split large text, CSV, or Markdown files easily." />
      
      <div className="text-center mb-12">
        <h1 className="text-3xl md:text-4xl font-extrabold text-slate-900 dark:text-slate-200 mb-4">{getTitle()}</h1>
        <p className="text-slate-600 dark:text-slate-400">Upload your file and choose how you want to split it.</p>
      </div>

      {!file ? (
        <FileUploader onFileSelect={handleFileSelect} title={`Select File`} />
      ) : results.length === 0 && chunksState.length === 0 ? (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-2xl mx-auto">
          <div className="flex items-center gap-4 mb-8 pb-6 border-b border-slate-100 dark:border-slate-700/50">
            <div className="w-12 h-12 bg-blue-100 dark:bg-blue-900/50 text-blue-600 dark:text-blue-400 rounded-xl flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-200 truncate max-w-[300px]">{file.name}</h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB</p>
            </div>
          </div>

          {!isProcessing ? (
            <div>
              <div className="mb-6">
                <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Split Method</label>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  <button 
                    onClick={() => setSplitMethod('lines')}
                    className={`py-3 px-4 rounded-xl border-2 font-medium transition-colors ${splitMethod === 'lines' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    By Lines
                  </button>
                  {['md','json','py','js'].includes(type) && (
                    <button 
                      onClick={() => setSplitMethod('content')}
                      className={`py-3 px-4 rounded-xl border-2 font-medium transition-colors ${splitMethod === 'content' ? 'border-blue-600 bg-blue-50 text-blue-700 dark:bg-blue-900/20 dark:text-blue-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                    >
                      By Content
                    </button>
                  )}
                  <button 
                    onClick={() => setSplitMethod('ai')}
                    className={`py-3 px-4 rounded-xl border-2 font-medium transition-colors flex items-center justify-center gap-2 ${splitMethod === 'ai' ? 'border-purple-600 bg-purple-50 text-purple-700 dark:bg-purple-900/20 dark:text-purple-400' : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:bg-slate-50 dark:hover:bg-slate-800'}`}
                  >
                    <Sparkles className="w-4 h-4" /> AI Detect
                  </button>
                </div>
              </div>

              {splitMethod === 'ai' && (
                <div className="mb-8 p-4 bg-purple-50 dark:bg-purple-900/10 rounded-xl border border-purple-200 dark:border-purple-800/30">
                  <p className="text-sm text-purple-800 dark:text-purple-300 mb-4">
                    AI will analyze the document structure and suggest optimal split points based on semantic shifts or headers.
                  </p>
                  <button
                    onClick={handleAiDetect}
                    disabled={isDetecting}
                    className="px-4 py-2 bg-purple-600 hover:bg-purple-700 text-white rounded-lg font-medium transition-colors flex items-center gap-2 disabled:opacity-70"
                  >
                    {isDetecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Settings className="w-4 h-4" />}
                    {isDetecting ? 'Analyzing Document...' : 'Analyze Document'}
                  </button>
                  
                  {aiMarkers.length > 0 && (
                    <div className="mt-4">
                      <h4 className="text-xs font-semibold text-purple-900 dark:text-purple-200 uppercase tracking-wider mb-2">Detected Split Points:</h4>
                      <div className="flex flex-wrap gap-2">
                        {aiMarkers.map((marker, i) => (
                          <span key={i} className="text-xs font-mono bg-white dark:bg-slate-800 px-2 py-1 rounded border border-purple-200 dark:border-purple-700/50 shadow-sm">
                            {marker}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {splitMethod === 'lines' && (
                <div className="mb-8">
                  <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-2">Lines per file</label>
                  <input 
                    type="number" 
                    value={linesPerFile} 
                    onChange={(e) => setLinesPerFile(Number(e.target.value) || 1)}
                    className="w-full px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 focus:ring-2 focus:ring-blue-500 outline-none mb-2"
                    min="1"
                  />
                </div>
              )}
              
              {previewChunks.length > 0 && (
                <div className="mb-8">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-300 mb-3 flex items-center gap-2">
                    <FileText className="w-4 h-4 text-blue-500" /> Boundary Preview
                  </h3>
                  <div className="bg-slate-50 dark:bg-slate-900/50 rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden">
                    {previewChunks.map((chunk, idx) => (
                      <div key={idx} className="flex justify-between items-center p-3 border-b border-slate-100 dark:border-slate-800/60 last:border-0 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors">
                        <span className="text-sm font-medium text-slate-800 dark:text-slate-200 truncate pr-4">{chunk.name}</span>
                        <span className="text-xs font-mono text-slate-500 bg-slate-200 dark:bg-slate-800 px-2 py-1 rounded-md max-w-[200px] truncate shrink-0">{chunk.summary}</span>
                      </div>
                    ))}
                    <div className="p-2 text-center text-xs text-slate-500 dark:text-slate-400 bg-slate-100 dark:bg-slate-800/80">
                      Showing first {previewChunks.length} chunks...
                    </div>
                  </div>
                </div>
              )}

              <div className="flex gap-4">
                <button onClick={() => setFile(null)} className="flex-1 px-6 py-3 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 rounded-xl font-medium hover:bg-slate-50 transition-colors">
                  Cancel
                </button>
                <button 
                  onClick={processSplit} 
                  disabled={isProcessing || (splitMethod === 'lines' && linesPerFile < 1) || (splitMethod === 'ai' && aiMarkers.length === 0)}
                  className="flex-1 px-6 py-3 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-medium transition-colors flex justify-center items-center gap-2 disabled:opacity-70 disabled:cursor-not-allowed"
                >
                  <Settings className="w-5 h-5" /> Start Splitting
                </button>
              </div>
            </div>
          ) : (
            <div className="text-center py-8">
              <Loader2 className="w-12 h-12 text-blue-600 dark:text-blue-400 animate-spin mx-auto mb-6" />
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-200 mb-2">Processing...</h3>
              <p className="text-slate-500 dark:text-slate-400 mb-6">{progressLabel}</p>
              <ProgressBar progress={progress} />
            </div>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-800/90 rounded-3xl p-8 border border-slate-200 dark:border-slate-700/50 shadow-sm max-w-2xl mx-auto">
          <div className="text-center mb-8">
            <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${hasErrors ? 'bg-amber-100 text-amber-600 dark:text-amber-400' : 'bg-emerald-100 text-emerald-600 dark:text-emerald-400'}`}>
              {hasErrors ? <Loader2 className="w-8 h-8" /> : <Check className="w-8 h-8" />}
            </div>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-200 mb-2">
              {hasErrors ? 'Processing Completed with Errors' : 'Successfully Split!'}
            </h2>
            <p className="text-slate-500 dark:text-slate-400">
              {results.length} files generated out of {chunksState.length} total.
            </p>
            {hasErrors && (
              <button
                onClick={handleRetryFailed}
                disabled={isProcessing}
                className="mt-4 px-6 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-lg transition-colors flex items-center gap-2 mx-auto"
              >
                {isProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                Retry Failed Chunks
              </button>
            )}
          </div>

          <div className="space-y-3 mb-8 max-h-[40vh] overflow-y-auto">
            {chunksState.map((chunk, idx) => (
              <div key={idx} className={`flex justify-between items-center p-4 rounded-xl border ${chunk.status === 'error' ? 'bg-red-50 dark:bg-red-900/20 border-red-200 dark:border-red-800/50' : 'bg-slate-50 dark:bg-slate-900/50 border-slate-100 dark:border-slate-800'}`}>
                <div className="flex-1 min-w-0 pr-4">
                  <h3 className="text-sm font-semibold text-slate-800 dark:text-slate-200 truncate">{chunk.name}</h3>
                  {chunk.errorMessage && (
                    <p className="text-xs text-red-600 dark:text-red-400 mt-1 truncate">{chunk.errorMessage}</p>
                  )}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {chunk.status === 'success' && chunk.url && (
                    <a href={chunk.url} download={chunk.name} className="p-2 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-200 dark:hover:bg-blue-900/50 rounded-lg transition-colors">
                      <Download className="w-4 h-4" />
                    </a>
                  )}
                  {chunk.status === 'error' && (
                    <span className="text-xs font-medium text-red-600 dark:text-red-400 bg-red-100 dark:bg-red-900/30 px-2 py-1 rounded">Failed</span>
                  )}
                  {chunk.status === 'processing' && (
                    <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />
                  )}
                </div>
              </div>
            ))}
          </div>

          <div className="flex gap-4">
            <button onClick={() => { setFile(null); setChunksState([]); setHasErrors(false); setResults([]); }} className="flex-1 py-3 text-slate-600 dark:text-slate-400 font-medium hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors">
              Process Another
            </button>
            {zipUrl && (
              <a href={zipUrl} download={`split_${file.name}.zip`} className="flex-1 py-3 bg-blue-600 hover:bg-blue-700 text-white font-medium rounded-xl transition-colors flex items-center justify-center gap-2">
                <Download className="w-5 h-5" /> Download ZIP
              </a>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
