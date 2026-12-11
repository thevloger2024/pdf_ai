import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import {
  RefreshCw,
  FileText,
  Layers,
  FolderArchive,
  ShieldCheck,
  Clock,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import SEO from '../components/SEO';
import { UniversalFileConverterPanel } from '../components/UniversalFileConverterPanel';
import {
  getRecentFilesFromLocalStorage,
  clearRecentFilesFromLocalStorage,
  RecentProcessedFile,
} from '../lib/storage';
import { User } from '../types';

interface UniversalConverterProps {
  user?: User | null;
}

export default function UniversalConverter({ user }: UniversalConverterProps) {
  const [initialTarget, setInitialTarget] = useState('');
  const [recentFiles, setRecentFiles] = useState<RecentProcessedFile[]>([]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetParam = params.get('target');
    if (targetParam) {
      setInitialTarget(targetParam.toLowerCase());
    }
    setRecentFiles(getRecentFilesFromLocalStorage());
    const handleRecentUpdate = (e: CustomEvent<RecentProcessedFile[]>) => {
      setRecentFiles(e.detail || []);
    };
    window.addEventListener('recent-files-updated', handleRecentUpdate as EventListener);
    return () => {
      window.removeEventListener('recent-files-updated', handleRecentUpdate as EventListener);
    };
  }, []);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 md:py-16">
      <SEO
        title="Universal File Converter - PDF AI"
        description="Convert documents, images, audio, video, spreadsheets, structured data, and archives in bulk with automatic signature detection and a 10-category format directory."
      />

      {/* Page Header */}
      <div className="text-center max-w-3xl mx-auto mb-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-16 h-16 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-4 border border-blue-200 dark:border-blue-800"
        >
          <RefreshCw className="w-8 h-8" />
        </motion.div>
        <motion.h1
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-3xl sm:text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight mb-3"
        >
          Universal File Converter
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="text-slate-600 dark:text-slate-300 text-base sm:text-lg"
        >
          Upload one or multiple files. Automatic binary signature detection identifies each format and unlocks every supported target conversion.
        </motion.p>
      </div>

      {/* Main Interactive Converter */}
      <div className="mb-12">
        <UniversalFileConverterPanel user={user} initialTargetFormat={initialTarget} />
      </div>

      {/* Local Storage Recent Files Section */}
      {recentFiles.length > 0 && (
        <div className="bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-6 mb-12 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-blue-600 dark:text-blue-400" />
              <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">
                Recent Conversions
              </h3>
            </div>
            <button
              type="button"
              onClick={() => {
                clearRecentFilesFromLocalStorage();
                setRecentFiles([]);
                toast('Recent history cleared');
              }}
              className="text-xs text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 transition-colors"
            >
              Clear History
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-700/60">
            {recentFiles.map(rec => (
              <div key={rec.id} className="py-2.5 flex items-center justify-between gap-4 text-xs">
                <div className="min-w-0 flex items-center gap-2">
                  <FileText className="w-4 h-4 text-slate-400 shrink-0" />
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">{rec.name}</span>
                  <span className="text-slate-400 hidden sm:inline">({rec.tool})</span>
                </div>
                <div className="shrink-0 text-slate-400 font-mono tabular-nums text-[11px]">
                  {new Date(rec.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Feature Highlights Grid */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="p-6 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center mb-4">
            <Layers className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
            Signature-Verified Batch Queue
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Every file is inspected via magic bytes before conversion. Mix PDFs, spreadsheets, images, audio, and video in one batch queue.
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mb-4">
            <FolderArchive className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
            Preview, Single, or ZIP Export
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Inspect the real converted output file before downloading individually, or bundle every converted item into a combined ZIP archive.
          </p>
        </div>

        <div className="p-6 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700">
          <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center mb-4">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 mb-1.5">
            Safe, Honest Engine Routing
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Documents and structured data convert locally in your browser; media and advanced image codecs route securely to verified server engines with immediate cleanup.
          </p>
        </div>
      </div>
    </div>
  );
}
