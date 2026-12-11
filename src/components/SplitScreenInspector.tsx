import React, { useState } from 'react';
import { motion } from 'motion/react';
import { 
  X, Download, Copy, Check, RotateCcw, FileText, Sparkles, 
  Eye, Edit3, Globe, Layers, AlertCircle, ShieldCheck
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { downloadFile } from '../lib/utils';
import { ConversionReport } from '../lib/documentIR';

interface SplitScreenInspectorProps {
  isOpen: boolean;
  onClose: () => void;
  fileName: string;
  sourceType: string;
  extractedMarkdown: string;
  report?: ConversionReport;
  onSaveContent?: (newMarkdown: string) => void;
  previewUrl?: string;
}

export const SplitScreenInspector: React.FC<SplitScreenInspectorProps> = ({
  isOpen,
  onClose,
  fileName,
  sourceType,
  extractedMarkdown,
  report,
  onSaveContent,
  previewUrl,
}) => {
  const [content, setContent] = useState(extractedMarkdown);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'editor' | 'report'>('editor');

  if (!isOpen) return null;

  const handleCopy = () => {
    navigator.clipboard.writeText(content);
    setCopied(true);
    toast.success('Extracted content copied to clipboard!');
    setTimeout(() => setCopied(false), 2000);
  };

  const handleReset = () => {
    setContent(extractedMarkdown);
    toast('Content reset to original extraction', { icon: '🔄' });
  };

  const handleDownloadMarkdown = () => {
    const baseName = fileName.replace(/\.[^.]+$/i, '');
    const blob = new Blob([content], { type: 'text/markdown' });
    downloadFile(blob, `${baseName}.md`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/80 backdrop-blur-md">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="bg-white dark:bg-slate-900 rounded-2xl w-full max-w-6xl h-[90vh] flex flex-col overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800"
      >
        {/* Header Bar */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 bg-slate-50 dark:bg-slate-850">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
              <FileText className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base text-slate-900 dark:text-slate-100 truncate">
                  {fileName}
                </h3>
                <span className="px-2 py-0.5 text-xs font-mono uppercase bg-blue-100 dark:bg-blue-900/50 text-blue-700 dark:text-blue-300 rounded-md">
                  {sourceType}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                <Globe className="w-3.5 h-3.5 text-emerald-500" />
                <span>Detected: <strong>{report?.detectedLanguage || 'Hindi / English'}</strong></span>
                <span aria-hidden="true">·</span>
                <span>{content.length} chars</span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('editor')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'editor'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              Split Inspector
            </button>
            <button
              onClick={() => setActiveTab('report')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                activeTab === 'report'
                  ? 'bg-blue-600 text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200'
              }`}
            >
              Conversion Report
            </button>

            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content Viewport */}
        {activeTab === 'editor' ? (
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 divide-y md:divide-y-0 md:divide-x divide-slate-200 dark:divide-slate-800 overflow-hidden">
            {/* Left: Original Preview or Visual View */}
            <div className="p-4 overflow-y-auto bg-slate-100 dark:bg-slate-950 flex flex-col">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Eye className="w-4 h-4 text-blue-500" />
                  Source Preview
                </span>
                <span className="text-xs text-slate-400">100% Fidelity</span>
              </div>

              {previewUrl ? (
                <div className="flex-1 flex items-center justify-center rounded-xl overflow-hidden bg-slate-900 border border-slate-200 dark:border-slate-800 p-2">
                  <img src={previewUrl} alt={fileName} className="max-h-[60vh] w-auto object-contain" referrerPolicy="no-referrer" />
                </div>
              ) : (
                <div className="flex-1 p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-sans text-xs leading-relaxed overflow-y-auto whitespace-pre-wrap text-slate-800 dark:text-slate-200">
                  {content.substring(0, 3000) || '(No preview content available)'}
                </div>
              )}
            </div>

            {/* Right: Editable Extraction Panel */}
            <div className="p-4 overflow-y-auto flex flex-col bg-white dark:bg-slate-900">
              <div className="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 dark:border-slate-800">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider flex items-center gap-1.5">
                  <Edit3 className="w-4 h-4 text-emerald-500" />
                  Extracted Markdown / Structure Editor
                </span>

                <div className="flex items-center gap-2">
                  <button
                    onClick={handleCopy}
                    className="p-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-blue-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                    title="Copy Markdown"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                  </button>
                  <button
                    onClick={handleReset}
                    className="p-1.5 text-xs text-slate-600 dark:text-slate-300 hover:text-amber-600 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center gap-1"
                    title="Reset changes"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              <textarea
                value={content}
                onChange={e => {
                  setContent(e.target.value);
                  onSaveContent?.(e.target.value);
                }}
                className="flex-1 w-full p-4 font-mono text-xs leading-relaxed bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 border border-slate-200 dark:border-slate-800 rounded-xl outline-none focus:ring-2 focus:ring-blue-500 resize-none"
                placeholder="Extracted document markdown content..."
              />

              <div className="pt-3 mt-3 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <span className="text-xs text-slate-400">
                  Edits are applied to your exported file automatically.
                </span>
                <button
                  onClick={handleDownloadMarkdown}
                  className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl flex items-center gap-1.5 shadow-sm transition-colors"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Download .MD</span>
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Report View Tab */
          <div className="flex-1 p-6 overflow-y-auto bg-slate-50 dark:bg-slate-950">
            <div className="max-w-2xl mx-auto bg-white dark:bg-slate-900 rounded-2xl p-6 border border-slate-200 dark:border-slate-800 shadow-sm space-y-6">
              <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <h4 className="font-bold text-lg text-slate-900 dark:text-slate-100">
                    Smart Conversion Report
                  </h4>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    Detailed processing audit and structure analysis for {fileName}
                  </p>
                </div>
                <span className="px-3 py-1 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-700 dark:text-emerald-300 font-semibold text-xs rounded-full">
                  Status: {report?.status || 'Successful'}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 text-xs">
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                  <span className="text-slate-400 block mb-1">Detected Language</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{report?.detectedLanguage || 'Hindi'}</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                  <span className="text-slate-400 block mb-1">Character Count</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{report?.metrics.characterCount || content.length}</span>
                </div>
                <div className="p-3 bg-slate-50 dark:bg-slate-800 rounded-xl">
                  <span className="text-slate-400 block mb-1">OCR Status</span>
                  <span className="font-bold text-slate-900 dark:text-slate-100 text-sm">{report?.metrics.ocrUsed ? 'OCR Applied' : 'Native Text'}</span>
                </div>
              </div>

              {report?.warnings && report.warnings.length > 0 && (
                <div className="p-4 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 rounded-xl text-xs text-amber-800 dark:text-amber-200 space-y-1">
                  <div className="font-bold flex items-center gap-1.5">
                    <AlertCircle className="w-4 h-4" />
                    <span>Processing Warnings</span>
                  </div>
                  <ul className="list-disc list-inside space-y-0.5 pl-2">
                    {report.warnings.map((w, idx) => (
                      <li key={idx}>{w}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          </div>
        )}
      </motion.div>
    </div>
  );
};
