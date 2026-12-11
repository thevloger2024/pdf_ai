import React, { useState, useRef } from 'react';
import { 
  FileText, Upload, Download, Sparkles, Check, AlertCircle, 
  Trash2, Sliders, Shield, FileCheck, Loader2, ArrowRight, X, Eye, 
  Layers, Lock
} from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import toast from 'react-hot-toast';
import JSZip from 'jszip';
import { convertWordToPdf, WordConversionOptions, WordConversionResult } from '../lib/wordConverter';
import { saveToHistory } from '../lib/storage';

interface WordFileItem {
  id: string;
  file: File;
  status: 'idle' | 'converting' | 'done' | 'error';
  progress: number;
  progressStep: string;
  result?: WordConversionResult;
  error?: string;
}

interface WordToPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenAiModalWithFile?: (file: File) => void;
}

export const WordToPdfModal: React.FC<WordToPdfModalProps> = ({
  isOpen,
  onClose,
  onOpenAiModalWithFile
}) => {
  const [items, setItems] = useState<WordFileItem[]>([]);
  const [options, setOptions] = useState<WordConversionOptions>({
    margin: 'normal',
    pageSize: 'A4',
    orientation: 'portrait',
    fontSize: 11,
    watermarkText: '',
    watermarkOpacity: 0.15,
    password: '',
    addPageNumbers: true,
  });

  const [activeTab, setActiveTab] = useState<'queue' | 'settings' | 'preview'>('queue');
  const [previewItemId, setPreviewItemId] = useState<string | null>(null);
  const [isProcessingBatch, setIsProcessingBatch] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleFilesSelect = (filesList: FileList | File[]) => {
    const selected = Array.from(filesList).filter(f => 
      f.name.endsWith('.docx') || f.name.endsWith('.doc') || f.type.includes('word') || f.type.includes('document')
    );

    if (selected.length === 0) {
      toast.error('Please select valid MS Word (.docx / .doc) files');
      return;
    }

    const newItems: WordFileItem[] = selected.map(file => ({
      id: Math.random().toString(36).substring(2, 9),
      file,
      status: 'idle',
      progress: 0,
      progressStep: 'Ready',
    }));

    setItems(prev => [...prev, ...newItems]);
    if (!previewItemId && newItems.length > 0) {
      setPreviewItemId(newItems[0].id);
    }
    toast.success(`Added ${newItems.length} Word document(s)`);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesSelect(e.dataTransfer.files);
    }
  };

  const removeItem = (id: string) => {
    setItems(prev => prev.filter(item => item.id !== id));
    if (previewItemId === id) {
      const remaining = items.filter(item => item.id !== id);
      setPreviewItemId(remaining.length > 0 ? remaining[0].id : null);
    }
  };

  const clearAll = () => {
    setItems([]);
    setPreviewItemId(null);
  };

  const convertSingleItem = async (id: string) => {
    const target = items.find(i => i.id === id);
    if (!target) return;

    setItems(prev => prev.map(item => item.id === id ? { ...item, status: 'converting', progress: 5, progressStep: 'Starting...' } : item));

    try {
      const result = await convertWordToPdf(
        target.file,
        options,
        (progress, step) => {
          setItems(prev => prev.map(item => item.id === id ? { ...item, progress, progressStep: step } : item));
        }
      );

      // Save to IndexedDB history
      await saveToHistory(result.title, result.pdfBlob, 'word_to_pdf');

      setItems(prev => prev.map(item => item.id === id ? {
        ...item,
        status: 'done',
        progress: 100,
        progressStep: 'Completed',
        result,
      } : item));

      toast.success(`Successfully converted ${target.file.name}`);
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Conversion failed';
      setItems(prev => prev.map(item => item.id === id ? {
        ...item,
        status: 'error',
        error: errorMsg,
        progressStep: 'Failed',
      } : item));
      toast.error(`Error converting ${target.file.name}: ${errorMsg}`);
    }
  };

  const convertAllBatch = async () => {
    if (items.length === 0) return;
    setIsProcessingBatch(true);

    for (const item of items) {
      if (item.status !== 'done') {
        await convertSingleItem(item.id);
      }
    }

    setIsProcessingBatch(false);
    toast.success('Batch Word to PDF conversion finished!');
  };

  const downloadSingle = (item: WordFileItem) => {
    if (!item.result) return;
    const link = document.createElement('a');
    link.href = item.result.pdfUrl;
    link.download = item.result.title;
    link.click();
    toast.success(`Downloaded ${item.result.title}`);
  };

  const downloadAllZip = async () => {
    const converted = items.filter(i => i.result);
    if (converted.length === 0) {
      toast.error('No converted PDFs available to download');
      return;
    }

    const zip = new JSZip();
    for (const item of converted) {
      if (item.result) {
        zip.file(item.result.title, item.result.pdfBlob);
      }
    }

    const content = await zip.generateAsync({ type: 'blob' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(content);
    link.download = 'Converted_Word_PDFs.zip';
    link.click();
    toast.success('Downloaded ZIP archive with all PDFs!');
  };

  const activePreviewItem = items.find(i => i.id === previewItemId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-md overflow-y-auto">
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        exit={{ opacity: 0, scale: 0.96 }}
        className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center">
              <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                MS Word to PDF Converter
                <span className="text-[10px] font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 rounded-full">
                  Ultra-Fast Local Engine
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Convert .docx and .doc files to high-quality PDFs instantly with zero server latency.
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Navigation Tabs */}
        <div className="px-6 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 py-2">
            <button
              onClick={() => setActiveTab('queue')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                activeTab === 'queue'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5" /> File Queue ({items.length})
            </button>
            <button
              onClick={() => setActiveTab('settings')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                activeTab === 'settings'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Sliders className="w-3.5 h-3.5" /> Layout & Security
            </button>
            {activePreviewItem && (
              <button
                onClick={() => setActiveTab('preview')}
                className={`px-3.5 py-1.5 text-xs font-semibold rounded-xl transition-all flex items-center gap-1.5 ${
                  activeTab === 'preview'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Eye className="w-3.5 h-3.5" /> Document Preview
              </button>
            )}
          </div>

          {items.length > 0 && (
            <div className="flex items-center gap-2">
              <button
                onClick={clearAll}
                className="text-xs text-rose-600 dark:text-rose-400 hover:underline px-2 py-1 font-medium"
              >
                Clear Queue
              </button>
              <button
                onClick={convertAllBatch}
                disabled={isProcessingBatch}
                className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-semibold rounded-xl text-xs shadow-md transition-all flex items-center gap-1.5"
              >
                {isProcessingBatch ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> Converting...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-3.5 h-3.5" /> Convert All ({items.length})
                  </>
                )}
              </button>
            </div>
          )}
        </div>

        {/* Content Body */}
        <div className="p-6 overflow-y-auto flex-1 bg-slate-50/40 dark:bg-slate-950/20">
          {activeTab === 'queue' && (
            <div className="space-y-6">
              {/* Dropzone */}
              <div
                onDragOver={(e) => e.preventDefault()}
                onDrop={handleDrop}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 dark:border-slate-700 hover:border-blue-500 dark:hover:border-blue-400 rounded-2xl p-8 text-center bg-white dark:bg-slate-800/80 cursor-pointer transition-all group"
              >
                <input
                  type="file"
                  ref={fileInputRef}
                  onChange={(e) => e.target.files && handleFilesSelect(e.target.files)}
                  multiple
                  accept=".docx,.doc,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword"
                  className="hidden"
                />
                <div className="w-14 h-14 mx-auto mb-4 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center group-hover:scale-110 transition-transform">
                  <Upload className="w-7 h-7 text-blue-600 dark:text-blue-400" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 mb-1">
                  Drag & Drop MS Word Documents Here
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mb-4">
                  Supports single or batch <span className="font-semibold text-slate-700 dark:text-slate-300">.docx</span> and <span className="font-semibold text-slate-700 dark:text-slate-300">.doc</span> files (up to 100MB)
                </p>
                <button
                  type="button"
                  className="px-4 py-2 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold rounded-xl shadow-sm hover:opacity-90 transition-opacity"
                >
                  Browse Files
                </button>
              </div>

              {/* Items List */}
              {items.length > 0 && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                      Documents Queue
                    </h4>
                    {items.some(i => i.result) && (
                      <button
                        onClick={downloadAllZip}
                        className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 hover:underline flex items-center gap-1"
                      >
                        <Download className="w-3.5 h-3.5" /> Download All as ZIP
                      </button>
                    )}
                  </div>

                  <div className="space-y-2">
                    {items.map(item => (
                      <div
                        key={item.id}
                        className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/80 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-9 h-9 rounded-xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 flex items-center justify-center shrink-0">
                            <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                          </div>
                          <div className="min-w-0">
                            <p className="text-xs font-bold text-slate-900 dark:text-slate-100 truncate">
                              {item.file.name}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                              {(item.file.size / 1024).toFixed(1)} KB · {item.progressStep}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3">
                          {/* Status / Progress Indicator */}
                          {item.status === 'converting' && (
                            <div className="flex items-center gap-2">
                              <div className="w-24 bg-slate-100 dark:bg-slate-700 h-2 rounded-full overflow-hidden">
                                <div
                                  className="bg-blue-600 h-full transition-all duration-200"
                                  style={{ width: `${item.progress}%` }}
                                />
                              </div>
                              <span className="text-[11px] font-mono text-blue-600 dark:text-blue-400 font-semibold">
                                {item.progress}%
                              </span>
                            </div>
                          )}

                          {item.status === 'done' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 text-[11px] font-semibold rounded-lg">
                              <Check className="w-3.5 h-3.5" /> Ready ({item.result?.pageCount} pgs)
                            </span>
                          )}

                          {item.status === 'error' && (
                            <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[11px] font-semibold rounded-lg">
                              <AlertCircle className="w-3.5 h-3.5" /> Error
                            </span>
                          )}

                          {/* Action Buttons */}
                          <div className="flex items-center gap-1">
                            {item.status === 'idle' && (
                              <button
                                onClick={() => convertSingleItem(item.id)}
                                className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs transition-colors shadow-sm"
                              >
                                Convert
                              </button>
                            )}

                            {item.status === 'done' && item.result && (
                              <>
                                <button
                                  onClick={() => downloadSingle(item)}
                                  className="p-1.5 text-slate-600 dark:text-slate-300 hover:text-blue-600 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
                                  title="Download PDF"
                                >
                                  <Download className="w-4 h-4" />
                                </button>
                                {onOpenAiModalWithFile && (
                                  <button
                                    onClick={() => {
                                      const pdfFile = new File([item.result!.pdfBlob], item.result!.title, { type: 'application/pdf' });
                                      onOpenAiModalWithFile(pdfFile);
                                      onClose();
                                    }}
                                    className="p-1.5 text-amber-600 dark:text-amber-400 hover:bg-amber-50 dark:hover:bg-amber-950/60 rounded-xl transition-colors"
                                    title="Open in AI Suite"
                                  >
                                    <Sparkles className="w-4 h-4" />
                                  </button>
                                )}
                              </>
                            )}

                            <button
                              onClick={() => {
                                setPreviewItemId(item.id);
                                setActiveTab('preview');
                              }}
                              className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-xl transition-colors"
                              title="Preview Document"
                            >
                              <Eye className="w-4 h-4" />
                            </button>

                            <button
                              onClick={() => removeItem(item.id)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/60 rounded-xl transition-colors"
                              title="Remove"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          {activeTab === 'settings' && (
            <div className="space-y-6 max-w-2xl mx-auto">
              <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Layout & Page Setup
                </h3>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Margins
                    </label>
                    <select
                      value={options.margin}
                      onChange={(e) => setOptions({ ...options, margin: e.target.value as any })}
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="tight">Tight (18pt / 0.25 inch)</option>
                      <option value="normal">Standard (36pt / 0.5 inch)</option>
                      <option value="wide">Wide (54pt / 0.75 inch)</option>
                    </select>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Page Size & Orientation
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={options.pageSize}
                        onChange={(e) => setOptions({ ...options, pageSize: e.target.value as any })}
                        className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        <option value="A4">A4 Standard</option>
                        <option value="Letter">US Letter</option>
                      </select>
                      <select
                        value={options.orientation}
                        onChange={(e) => setOptions({ ...options, orientation: e.target.value as any })}
                        className="px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200"
                      >
                        <option value="portrait">Portrait</option>
                        <option value="landscape">Landscape</option>
                      </select>
                    </div>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-100 dark:border-slate-700/60 flex items-center justify-between">
                  <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
                    Include Page Numbers in Footer
                  </span>
                  <input
                    type="checkbox"
                    checked={options.addPageNumbers !== false}
                    onChange={(e) => setOptions({ ...options, addPageNumbers: e.target.checked })}
                    className="w-4 h-4 text-blue-600 rounded focus:ring-blue-500"
                  />
                </div>
              </div>

              {/* Watermark Options */}
              <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <FileCheck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" /> Custom Watermark Overlay
                </h3>
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Watermark Text (Optional)
                    </label>
                    <input
                      type="text"
                      value={options.watermarkText}
                      onChange={(e) => setOptions({ ...options, watermarkText: e.target.value })}
                      placeholder="e.g. CONFIDENTIAL or Update Students"
                      className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-blue-500"
                    />
                  </div>
                  {options.watermarkText && (
                    <div>
                      <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        <span>Watermark Opacity</span>
                        <span className="font-mono">{Math.round((options.watermarkOpacity || 0.15) * 100)}%</span>
                      </div>
                      <input
                        type="range"
                        min="0.05"
                        max="0.5"
                        step="0.05"
                        value={options.watermarkOpacity}
                        onChange={(e) => setOptions({ ...options, watermarkOpacity: parseFloat(e.target.value) })}
                        className="w-full accent-blue-600"
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* PDF Security Encryption */}
              <div className="p-4 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm space-y-4">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  <Lock className="w-4 h-4 text-purple-600 dark:text-purple-400" /> PDF Password Encryption
                </h3>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                    User Password Lock (Optional)
                  </label>
                  <input
                    type="password"
                    value={options.password}
                    onChange={(e) => setOptions({ ...options, password: e.target.value })}
                    placeholder="Enter password to lock converted PDF"
                    className="w-full px-3 py-2 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl text-xs font-medium text-slate-800 dark:text-slate-200 focus:ring-2 focus:ring-purple-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1">
                    If set, recipient must enter this password to view the PDF.
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === 'preview' && activePreviewItem && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Preview: {activePreviewItem.file.name}
                </h3>
                {activePreviewItem.result && (
                  <button
                    onClick={() => downloadSingle(activePreviewItem)}
                    className="px-3 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-xl text-xs shadow-sm flex items-center gap-1.5"
                  >
                    <Download className="w-3.5 h-3.5" /> Download Converted PDF
                  </button>
                )}
              </div>

              {activePreviewItem.result ? (
                <div className="bg-white dark:bg-slate-800 p-4 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm">
                  <iframe
                    src={activePreviewItem.result.pdfUrl}
                    className="w-full h-[450px] rounded-xl border-0"
                    title="PDF Preview"
                  />
                </div>
              ) : (
                <div className="p-8 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 text-center space-y-4">
                  <FileText className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    This file has not been converted to PDF yet. Click Convert in the file queue to render preview.
                  </p>
                  <button
                    onClick={() => convertSingleItem(activePreviewItem.id)}
                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold rounded-xl shadow-sm"
                  >
                    Convert Now
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-medium">
          <span className="flex items-center gap-1.5">
            <Shield className="w-4 h-4 text-emerald-500" /> Private client processing (Files stay in browser)
          </span>
          <button
            onClick={onClose}
            className="px-4 py-2 bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-xl transition-colors"
          >
            Close
          </button>
        </div>
      </motion.div>
    </div>
  );
};
