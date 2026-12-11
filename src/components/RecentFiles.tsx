import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { 
  Clock, 
  FileText, 
  Download, 
  Trash2, 
  ArrowRight, 
  ExternalLink, 
  Sparkles,
  Image as ImageIcon,
  Combine,
  FileMinus,
  SplitSquareHorizontal,
  FileDown,
  Droplets,
  FolderArchive,
  RefreshCw,
  X
} from 'lucide-react';
import { 
  RecentProcessedFile, 
  getRecentFilesFromLocalStorage, 
  removeRecentFileFromLocalStorage, 
  clearRecentFilesFromLocalStorage,
  syncRecentFilesIfEmpty,
  getHistory,
  HistoryItem
} from '../lib/storage';
import { downloadFile, formatBytes } from '../lib/utils';
import { toast } from 'react-hot-toast';

interface RecentFilesProps {
  onOpenFullHistory?: () => void;
  onViewAll?: () => void;
  onClearHistory?: () => void;
  history?: HistoryItem[];
  className?: string;
}

// Map tool identifiers to display names, routes, and icons
const getToolMeta = (toolKey: string) => {
  const key = toolKey.toLowerCase();
  
  if (key.includes('merge') || key === 'merge_pages') {
    return {
      label: 'Merge PDF',
      route: '/merge-hub',
      icon: Combine,
      color: 'text-purple-600 dark:text-purple-400',
      bg: 'bg-purple-50 dark:bg-purple-900/20 border-purple-200 dark:border-purple-800/40',
    };
  }
  if (key.includes('image_to_pdf') || key.includes('image-to-pdf')) {
    return {
      label: 'Image to PDF',
      route: '/image-to-pdf',
      icon: ImageIcon,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/40',
    };
  }
  if (key.includes('compress')) {
    return {
      label: 'Compress',
      route: '/compress-hub',
      icon: FileMinus,
      color: 'text-emerald-600 dark:text-emerald-400',
      bg: 'bg-emerald-50 dark:bg-emerald-900/20 border-emerald-200 dark:border-emerald-800/40',
    };
  }
  if (key.includes('split')) {
    return {
      label: 'Split PDF',
      route: '/split',
      icon: SplitSquareHorizontal,
      color: 'text-amber-600 dark:text-amber-400',
      bg: 'bg-amber-50 dark:bg-amber-900/20 border-amber-200 dark:border-amber-800/40',
    };
  }
  if (key.includes('chunk')) {
    return {
      label: 'Chunk PDF',
      route: '/chunk',
      icon: FileDown,
      color: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800/40',
    };
  }
  if (key.includes('watermark')) {
    return {
      label: 'Watermark',
      route: '/watermark',
      icon: Droplets,
      color: 'text-cyan-600 dark:text-cyan-400',
      bg: 'bg-cyan-50 dark:bg-cyan-900/20 border-cyan-200 dark:border-cyan-800/40',
    };
  }
  if (key.includes('rename')) {
    return {
      label: 'Batch Rename',
      route: '/rename',
      icon: FolderArchive,
      color: 'text-indigo-600 dark:text-indigo-400',
      bg: 'bg-indigo-50 dark:bg-indigo-900/20 border-indigo-200 dark:border-indigo-800/40',
    };
  }
  if (key.includes('convert')) {
    return {
      label: 'Convert',
      route: '/convert',
      icon: RefreshCw,
      color: 'text-blue-600 dark:text-blue-400',
      bg: 'bg-blue-50 dark:bg-blue-900/20 border-blue-200 dark:border-blue-800/40',
    };
  }
  if (key.includes('edit')) {
    return {
      label: 'Edit PDF',
      route: '/edit',
      icon: FileText,
      color: 'text-orange-600 dark:text-orange-400',
      bg: 'bg-orange-50 dark:bg-orange-900/20 border-orange-200 dark:border-orange-800/40',
    };
  }

  return {
    label: toolKey || 'Processed',
    route: '/merge-hub',
    icon: FileText,
    color: 'text-slate-600 dark:text-slate-400',
    bg: 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700',
  };
};

// Relative time formatter helper
const formatRelativeTime = (timestamp: number): string => {
  const diff = Date.now() - timestamp;
  const seconds = Math.floor(diff / 1000);
  const minutes = Math.floor(seconds / 60);
  const hours = Math.floor(minutes / 60);
  const days = Math.floor(hours / 24);

  if (seconds < 45) return 'Just now';
  if (minutes < 60) return `${minutes}m ago`;
  if (hours < 24) return `${hours}h ago`;
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days}d ago`;
  return new Date(timestamp).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
};

export const RecentFiles: React.FC<RecentFilesProps> = ({ onOpenFullHistory, className = '' }) => {
  const [recentFiles, setRecentFiles] = useState<RecentProcessedFile[]>([]);
  const [cachedBlobs, setCachedBlobs] = useState<Map<string, Blob>>(new Map());
  const [downloadingId, setDownloadingId] = useState<string | null>(null);

  // Load from localStorage and listen to updates
  useEffect(() => {
    const refreshRecent = async () => {
      let files = getRecentFilesFromLocalStorage();
      if (files.length === 0) {
        // Backfill if empty from existing storage
        files = await syncRecentFilesIfEmpty();
      }
      setRecentFiles(files);

      // Load cached blobs from IndexedDB to allow instant 1-click re-download
      try {
        const historyItems: HistoryItem[] = await getHistory();
        const map = new Map<string, Blob>();
        historyItems.forEach((item) => {
          if (item.blob) {
            map.set(item.name.toLowerCase(), item.blob);
          }
        });
        setCachedBlobs(map);
      } catch (err) {
        console.warn('Failed to load blob cache for recent files', err);
      }
    };

    refreshRecent();

    // Event listener for in-app updates
    const handleRecentUpdated = (e: Event) => {
      const customEvent = e as CustomEvent<RecentProcessedFile[]>;
      if (customEvent.detail) {
        setRecentFiles(customEvent.detail);
      } else {
        setRecentFiles(getRecentFilesFromLocalStorage());
      }
    };

    const handleStorage = (e: StorageEvent) => {
      if (e.key === 'recent_processed_files') {
        setRecentFiles(getRecentFilesFromLocalStorage());
      }
    };

    window.addEventListener('recent-files-updated', handleRecentUpdated);
    window.addEventListener('storage', handleStorage);

    return () => {
      window.removeEventListener('recent-files-updated', handleRecentUpdated);
      window.removeEventListener('storage', handleStorage);
    };
  }, []);

  const handleRemove = (e: React.MouseEvent, id: string, name: string) => {
    e.stopPropagation();
    e.preventDefault();
    const updated = removeRecentFileFromLocalStorage(id);
    setRecentFiles(updated);
    toast.success(`Removed "${name}" from recent files`, { id: `remove-${id}` });
  };

  const handleClearAll = () => {
    clearRecentFilesFromLocalStorage();
    setRecentFiles([]);
    toast('Recent files cleared from quick access', { icon: '🧹' });
  };

  const handleDownload = async (e: React.MouseEvent, file: RecentProcessedFile) => {
    e.stopPropagation();
    e.preventDefault();
    
    setDownloadingId(file.id);
    try {
      // 1. Check local in-memory blob cache
      const blob = cachedBlobs.get(file.name.toLowerCase());
      if (blob) {
        downloadFile(blob, file.name);
        return;
      }

      // 2. Query IndexedDB
      const historyItems = await getHistory();
      const found = historyItems.find(h => h.name.toLowerCase() === file.name.toLowerCase() || h.id === file.id);
      if (found && found.blob) {
        downloadFile(found.blob, file.name);
      } else {
        toast('File cached data is no longer available. Please re-run the tool.', { icon: 'ℹ️' });
      }
    } catch (err) {
      console.error('Failed to download recent file', err);
      toast.error('Could not download file');
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className={`w-full ${className}`}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 flex items-center justify-center border border-blue-200/60 dark:border-blue-800/40">
            <Clock className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100">Recent Files</h2>
              {recentFiles.length > 0 && (
                <span className="inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 dark:bg-blue-900/50 dark:text-blue-300">
                  {recentFiles.length} of 5 stored
                </span>
              )}
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Your last 5 processed files saved in localStorage for quick access
            </p>
          </div>
        </div>

        {/* Header Actions */}
        <div className="flex items-center gap-2 sm:gap-3">
          {onOpenFullHistory && (
            <button
              onClick={onOpenFullHistory}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-300 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5 text-blue-500" />
              <span>All History & Stats</span>
            </button>
          )}

          {recentFiles.length > 0 && (
            <button
              onClick={handleClearAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
              title="Clear last 5 files from localStorage"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Clear Recent</span>
            </button>
          )}
        </div>
      </div>

      {/* Content Container */}
      {recentFiles.length === 0 ? (
        /* Empty State */
        <motion.div
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="bg-white dark:bg-slate-800/90 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700/80 p-8 text-center"
        >
          <div className="w-14 h-14 mx-auto rounded-2xl bg-slate-50 dark:bg-slate-900/60 flex items-center justify-center text-slate-400 dark:text-slate-500 mb-4 border border-slate-200 dark:border-slate-800">
            <Clock className="w-7 h-7" />
          </div>
          <h3 className="text-base sm:text-lg font-bold text-slate-800 dark:text-slate-200 mb-1">
            No recent files yet
          </h3>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto mb-6">
            Whenever you merge, compress, convert, or edit a file, the last 5 file names are automatically saved here for quick 1-click access.
          </p>

          <div className="flex flex-wrap items-center justify-center gap-2">
            <Link
              to="/merge-hub"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-purple-700 dark:text-purple-300 bg-purple-50 dark:bg-purple-900/30 hover:bg-purple-100 rounded-xl transition-colors border border-purple-200/50"
            >
              <Combine className="w-3.5 h-3.5" /> Merge PDF
            </Link>
            <Link
              to="/compress-hub"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-900/30 hover:bg-emerald-100 rounded-xl transition-colors border border-emerald-200/50"
            >
              <FileMinus className="w-3.5 h-3.5" /> Compress PDF
            </Link>
            <Link
              to="/image-to-pdf"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-900/30 hover:bg-amber-100 rounded-xl transition-colors border border-amber-200/50"
            >
              <ImageIcon className="w-3.5 h-3.5" /> Image to PDF
            </Link>
            <Link
              to="/convert"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-900/30 hover:bg-blue-100 rounded-xl transition-colors border border-blue-200/50"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Convert Tool
            </Link>
          </div>
        </motion.div>
      ) : (
        /* List of last 5 files */
        <div className="bg-white dark:bg-slate-800/90 rounded-2xl border border-slate-200 dark:border-slate-700/60 shadow-sm overflow-hidden divide-y divide-slate-100 dark:divide-slate-700/60">
          <AnimatePresence initial={false}>
            {recentFiles.map((file, index) => {
              const meta = getToolMeta(file.tool);
              const ToolIcon = meta.icon;
              const hasCachedBlob = cachedBlobs.has(file.name.toLowerCase());

              return (
                <motion.div
                  key={file.id}
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: 'auto' }}
                  exit={{ opacity: 0, height: 0 }}
                  transition={{ duration: 0.2 }}
                  className="group p-3.5 sm:p-4 flex items-center justify-between hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition-colors gap-3"
                >
                  {/* Left: Icon & File Info */}
                  <div className="flex items-center gap-3.5 min-w-0 flex-1">
                    {/* Index & Tool Icon Badge */}
                    <div className="relative shrink-0">
                      <div className={`w-10 h-10 rounded-xl ${meta.bg} flex items-center justify-center border shadow-xs`}>
                        <ToolIcon className={`w-5 h-5 ${meta.color}`} />
                      </div>
                      <span className="absolute -top-1.5 -left-1.5 w-4 h-4 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 text-[10px] font-bold flex items-center justify-center">
                        {index + 1}
                      </span>
                    </div>

                    {/* File Meta */}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <p 
                          className="font-semibold text-sm sm:text-base text-slate-900 dark:text-slate-100 truncate group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors"
                          title={file.name}
                        >
                          {file.name}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                        <span className={`inline-flex items-center px-2 py-0.5 rounded-md font-medium text-[11px] ${meta.bg} ${meta.color} border`}>
                          {meta.label}
                        </span>
                        <span>•</span>
                        <span>{formatRelativeTime(file.timestamp)}</span>
                        {file.size && (
                          <>
                            <span>•</span>
                            <span className="font-mono text-[11px]">{formatBytes(file.size)}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right: Quick Access Actions */}
                  <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                    {/* 1-Click Download button (if blob is cached) */}
                    {hasCachedBlob && (
                      <button
                        onClick={(e) => handleDownload(e, file)}
                        disabled={downloadingId === file.id}
                        className="p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium bg-blue-50 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 transition-colors flex items-center gap-1.5 cursor-pointer shadow-2xs"
                        title="Download file directly"
                      >
                        <Download className="w-4 h-4" />
                        <span className="hidden sm:inline">Download</span>
                      </button>
                    )}

                    {/* Quick Launch Tool Link */}
                    <Link
                      to={meta.route}
                      className="p-2 sm:px-3 sm:py-1.5 rounded-lg text-xs font-medium bg-slate-100 dark:bg-slate-700/60 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors flex items-center gap-1.5 shadow-2xs"
                      title={`Quick access to ${meta.label}`}
                    >
                      <span className="hidden sm:inline">Open Tool</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </Link>

                    {/* Remove from Recent button */}
                    <button
                      onClick={(e) => handleRemove(e, file.id, file.name)}
                      className="p-1.5 sm:p-2 text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-700 rounded-lg transition-colors cursor-pointer"
                      title="Remove from recent files"
                      aria-label="Remove from recent files"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
};
