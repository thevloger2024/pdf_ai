import React, { useMemo, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  Search,
  X,
  ChevronDown,
  ChevronRight,
  FileText,
  Image as ImageIcon,
  Music,
  Video,
  Table,
  Presentation,
  Archive,
  Code2,
  Box,
  Type,
  Check,
  Clock,
  Star,
  Lock,
  Cpu,
  Server,
} from 'lucide-react';
import {
  FORMAT_CATEGORIES,
  UNIVERSAL_FORMAT_DIRECTORY,
  FormatCategoryId,
  FormatDirectoryEntry,
  ServerCapabilities,
  ConversionCompatibility,
  getConversionCompatibility,
  getRecentlyUsedFormats,
} from '../lib/formatDirectory';

interface FormatSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSelect: (ext: string) => void;
  selectedFormat?: string;
  /** Single source ext (e.g. 'pdf') or array of queued source exts for bulk mode */
  sourceExts: string[];
  capabilities: ServerCapabilities;
  mode?: 'single' | 'bulk';
  fileName?: string;
}

const CATEGORY_ICONS: Record<FormatCategoryId, React.ComponentType<{ className?: string }>> = {
  documents: FileText,
  images: ImageIcon,
  audio: Music,
  video: Video,
  spreadsheets: Table,
  presentations: Presentation,
  archives: Archive,
  data_dev: Code2,
  cad_3d: Box,
  fonts: Type,
};

export const FormatSelectorModal: React.FC<FormatSelectorModalProps> = ({
  isOpen,
  onClose,
  onSelect,
  selectedFormat,
  sourceExts,
  capabilities,
  mode = 'single',
  fileName,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [showOnlyCompatible, setShowOnlyCompatible] = useState(false);
  const [recentFormats, setRecentFormats] = useState<string[]>([]);
  const [expandedCategories, setExpandedCategories] = useState<Record<string, boolean>>({});
  const [hoveredReason, setHoveredReason] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setRecentFormats(getRecentlyUsedFormats());
    setSearchQuery('');
    setHoveredReason(null);

    // Auto-expand categories that have compatible formats for the uploaded file(s)
    const initialExpanded: Record<string, boolean> = {};
    for (const cat of FORMAT_CATEGORIES) {
      const hasCompat = UNIVERSAL_FORMAT_DIRECTORY.some(
        entry =>
          entry.category === cat.id &&
          sourceExts.some(src => getConversionCompatibility(src, entry.ext, capabilities).supported)
      );
      initialExpanded[cat.id] = hasCompat;
    }
    setExpandedCategories(initialExpanded);
  }, [isOpen, sourceExts, capabilities]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  // Evaluate compatibility for every directory entry
  const evaluatedEntries = useMemo(() => {
    return UNIVERSAL_FORMAT_DIRECTORY.map(entry => {
      if (sourceExts.length === 0) {
        return {
          entry,
          compatibility: { supported: false, reason: 'Upload a file first to see compatible conversions.' } as ConversionCompatibility,
          compatibleFileCount: 0,
        };
      }
      let compatibleFileCount = 0;
      let firstSupported: ConversionCompatibility | null = null;
      let firstReason: string | undefined;

      for (const src of sourceExts) {
        const res = getConversionCompatibility(src, entry.ext, capabilities);
        if (res.supported) {
          compatibleFileCount++;
          if (!firstSupported) firstSupported = res;
        } else if (!firstReason) {
          firstReason = res.reason;
        }
      }

      return {
        entry,
        compatibility: firstSupported || { supported: false, reason: firstReason || 'Conversion not supported.' },
        compatibleFileCount,
      };
    });
  }, [sourceExts, capabilities]);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredByCategory = useMemo(() => {
    const map: Record<FormatCategoryId, typeof evaluatedEntries> = {
      documents: [],
      images: [],
      audio: [],
      video: [],
      spreadsheets: [],
      presentations: [],
      archives: [],
      data_dev: [],
      cad_3d: [],
      fonts: [],
    };

    for (const item of evaluatedEntries) {
      if (showOnlyCompatible && !item.compatibility.supported) continue;
      if (normalizedQuery) {
        const catMeta = FORMAT_CATEGORIES.find(c => c.id === item.entry.category);
        const hay = `${item.entry.ext} ${item.entry.name} ${item.entry.aliases?.join(' ') || ''} ${catMeta?.label || ''}`.toLowerCase();
        if (!hay.includes(normalizedQuery)) continue;
      }
      map[item.entry.category].push(item);
    }
    return map;
  }, [evaluatedEntries, normalizedQuery, showOnlyCompatible]);

  const popularCompatible = useMemo(() => {
    const seen = new Set<string>();
    return evaluatedEntries.filter(item => {
      if (!item.entry.popular || !item.compatibility.supported) return false;
      if (seen.has(item.entry.ext)) return false;
      seen.add(item.entry.ext);
      return true;
    });
  }, [evaluatedEntries]);

  const recentEntries = useMemo(() => {
    return recentFormats
      .map(ext => evaluatedEntries.find(item => item.entry.ext === ext))
      .filter((x): x is (typeof evaluatedEntries)[number] => Boolean(x));
  }, [recentFormats, evaluatedEntries]);

  const totalCompatibleCount = useMemo(() => {
    const uniqueExts = new Set<string>();
    for (const item of evaluatedEntries) {
      if (item.compatibility.supported) uniqueExts.add(item.entry.ext);
    }
    return uniqueExts.size;
  }, [evaluatedEntries]);

  const toggleCategory = (catId: FormatCategoryId) => {
    setExpandedCategories(prev => ({ ...prev, [catId]: !prev[catId] }));
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/60 backdrop-blur-sm"
        onClick={onClose}
      >
        <motion.div
          initial={{ opacity: 0, scale: 0.97, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.97, y: 10 }}
          transition={{ duration: 0.16 }}
          onClick={e => e.stopPropagation()}
          className="w-full max-w-4xl max-h-[88vh] flex flex-col bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-2xl overflow-hidden"
        >
          {/* Header */}
          <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800 flex items-start justify-between gap-4">
            <div className="min-w-0">
              <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 truncate">
                {mode === 'bulk'
                  ? 'Select Output Format for Compatible Files'
                  : `Select Output Format${fileName ? ` — ${fileName}` : ''}`}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                {sourceExts.length > 0 ? (
                  <>
                    <span>{totalCompatibleCount} compatible targets</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{UNIVERSAL_FORMAT_DIRECTORY.length} directory formats</span>
                    {mode === 'single' && sourceExts[0] && (
                      <>
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        <span>Source: .{sourceExts[0].toUpperCase()}</span>
                      </>
                    )}
                  </>
                ) : (
                  <span>Universal Format Directory ({UNIVERSAL_FORMAT_DIRECTORY.length} formats across 10 categories)</span>
                )}
              </p>
            </div>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
              aria-label="Close format selector"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Search & Filter Bar */}
          <div className="px-5 py-3 bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                placeholder="Search formats by extension or name (e.g. pdf, mp3, webp, yaml, tiff)..."
                autoFocus
                className="w-full pl-9 pr-8 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-0.5 shrink-0">
              <button
                type="button"
                onClick={() => setShowOnlyCompatible(false)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  !showOnlyCompatible
                    ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                All Formats
              </button>
              <button
                type="button"
                onClick={() => setShowOnlyCompatible(true)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                  showOnlyCompatible
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Compatible Only ({totalCompatibleCount})
              </button>
            </div>
          </div>

          {/* Scrollable Directory Body */}
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-5">
            {/* Recently Used & Popular Quick Rows (hidden during active search) */}
            {!normalizedQuery && (recentEntries.length > 0 || popularCompatible.length > 0) && (
              <div className="space-y-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                {recentEntries.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      <Clock className="w-3.5 h-3.5" />
                      <span>Recently Used</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {recentEntries.map(({ entry, compatibility }) => (
                        <button
                          key={`recent-${entry.id}`}
                          type="button"
                          disabled={!compatibility.supported}
                          onClick={() => {
                            if (compatibility.supported) {
                              onSelect(entry.ext);
                              onClose();
                            }
                          }}
                          title={compatibility.supported ? entry.name : compatibility.reason}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                            !compatibility.supported
                              ? 'bg-slate-50 dark:bg-slate-800/50 text-slate-400 dark:text-slate-500 border-slate-200 dark:border-slate-800 cursor-not-allowed'
                              : selectedFormat === entry.ext
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 border-slate-200 dark:border-slate-700 hover:border-blue-400 hover:bg-blue-50/50 dark:hover:bg-blue-950/30'
                          }`}
                        >
                          <span className="font-mono uppercase">.{entry.ext}</span>
                          {selectedFormat === entry.ext && <Check className="w-3.5 h-3.5" />}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {popularCompatible.length > 0 && (
                  <div>
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                      <Star className="w-3.5 h-3.5 text-amber-500" />
                      <span>Popular Compatible Formats</span>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {popularCompatible.map(({ entry }) => (
                        <button
                          key={`pop-${entry.id}`}
                          type="button"
                          onClick={() => {
                            onSelect(entry.ext);
                            onClose();
                          }}
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors whitespace-nowrap ${
                            selectedFormat === entry.ext
                              ? 'bg-blue-600 text-white border-blue-600'
                              : 'bg-blue-50/60 dark:bg-blue-950/30 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800/70 hover:bg-blue-100 dark:hover:bg-blue-900/40'
                          }`}
                        >
                          <span className="font-mono uppercase">.{entry.ext}</span>
                          <span className="font-normal opacity-80 hidden sm:inline">{entry.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 10 Categorized Accordion Sections */}
            <div className="space-y-2.5">
              {FORMAT_CATEGORIES.map(cat => {
                const items = filteredByCategory[cat.id];
                if (items.length === 0) return null;

                const Icon = CATEGORY_ICONS[cat.id];
                const compatCount = items.filter(i => i.compatibility.supported).length;
                const isExpanded = normalizedQuery ? true : Boolean(expandedCategories[cat.id]);

                return (
                  <div
                    key={cat.id}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => toggleCategory(cat.id)}
                      className="w-full px-4 py-3 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/50 hover:bg-slate-100/80 dark:hover:bg-slate-800 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                          {cat.label}
                        </span>
                        <span className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums whitespace-nowrap">
                          {compatCount > 0 ? `${compatCount} available · ${items.length} listed` : `${items.length} listed · unavailable`}
                        </span>
                      </div>
                      {isExpanded ? (
                        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="p-3 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-2">
                        {items.map(({ entry, compatibility, compatibleFileCount }) => {
                          const isSelected = selectedFormat === entry.ext && compatibility.supported;
                          const isServer = compatibility.engine?.startsWith('server');

                          return (
                            <button
                              key={entry.id}
                              type="button"
                              disabled={!compatibility.supported}
                              onMouseEnter={() => {
                                if (!compatibility.supported && compatibility.reason) {
                                  setHoveredReason(`${entry.ext.toUpperCase()}: ${compatibility.reason}`);
                                } else {
                                  setHoveredReason(null);
                                }
                              }}
                              onClick={() => {
                                if (!compatibility.supported) return;
                                onSelect(entry.ext);
                                onClose();
                              }}
                              title={compatibility.supported ? `${entry.name} (.${entry.ext})` : compatibility.reason}
                              className={`group text-left p-2.5 rounded-xl border transition-all flex flex-col justify-between min-h-[60px] ${
                                !compatibility.supported
                                  ? 'bg-slate-50/70 dark:bg-slate-800/30 border-slate-100 dark:border-slate-800/80 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-70'
                                  : isSelected
                                  ? 'bg-blue-600 border-blue-600 text-white shadow-sm'
                                  : 'bg-white dark:bg-slate-800/90 border-slate-200 dark:border-slate-700 hover:border-blue-400 dark:hover:border-blue-500 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 text-slate-900 dark:text-slate-100'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-1.5 w-full">
                                <span className="font-mono text-xs font-bold uppercase tracking-wide">
                                  .{entry.ext}
                                </span>
                                {compatibility.supported ? (
                                  isSelected ? (
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                  ) : isServer ? (
                                    <Server className="w-3 h-3 text-indigo-500 dark:text-indigo-400 shrink-0" aria-label="Server engine" />
                                  ) : (
                                    <Cpu className="w-3 h-3 text-emerald-600 dark:text-emerald-400 shrink-0" aria-label="Browser engine" />
                                  )
                                ) : (
                                  <Lock className="w-3 h-3 text-slate-300 dark:text-slate-600 shrink-0" />
                                )}
                              </div>
                              <div className="mt-1 flex items-center justify-between gap-1">
                                <span
                                  className={`text-[11px] truncate ${
                                    isSelected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  {entry.name}
                                </span>
                                {mode === 'bulk' && compatibility.supported && sourceExts.length > 1 && (
                                  <span
                                    className={`text-[10px] font-mono tabular-nums shrink-0 ${
                                      isSelected ? 'text-blue-100' : 'text-blue-600 dark:text-blue-400'
                                    }`}
                                  >
                                    {compatibleFileCount}/{sourceExts.length}
                                  </span>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}

              {Object.values(filteredByCategory).every(list => list.length === 0) && (
                <div className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">
                  No formats matched &ldquo;{searchQuery}&rdquo;. Try searching by extension such as <span className="font-mono">pdf</span>, <span className="font-mono">mp3</span>, <span className="font-mono">png</span>, or <span className="font-mono">json</span>.
                </div>
              )}
            </div>
          </div>

          {/* Footer Legend & Unavailability Reason Bar */}
          <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/80 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
            <div className="truncate">
              {hoveredReason ? (
                <span className="text-amber-700 dark:text-amber-400 font-medium">{hoveredReason}</span>
              ) : (
                <span>Only genuinely executable conversions are enabled for your uploaded file type.</span>
              )}
            </div>
            <div className="flex items-center gap-3 shrink-0 font-mono text-[11px]">
              <span className="inline-flex items-center gap-1">
                <Cpu className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                Browser
              </span>
              <span className="inline-flex items-center gap-1">
                <Server className="w-3 h-3 text-indigo-500 dark:text-indigo-400" />
                Server ({capabilities.online ? 'Ready' : 'Offline'})
              </span>
              <span className="inline-flex items-center gap-1">
                <Lock className="w-3 h-3 text-slate-400" />
                Unavailable
              </span>
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
