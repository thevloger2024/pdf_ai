import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import {
  ArrowRight,
  RefreshCw,
  Sparkles,
  Search,
  ShieldCheck,
  Zap,
  Lock,
  FileEdit,
  X,
} from 'lucide-react';
import { getHistory, clearHistory, HistoryItem, clearRecentFilesFromLocalStorage } from '../lib/storage';
import { HistoryModal } from '../components/HistoryModal';
import { RecentFiles } from '../components/RecentFiles';
import { AiPdfModal } from '../components/AiPdfModal';
import { PricingModal } from '../components/PricingModal';
import { WordToPdfModal } from '../components/WordToPdfModal';
import { QADashboardModal } from '../components/QADashboardModal';
import { ToolWorkspaceModal } from '../components/ToolWorkspaceModal';
import { TOOL_REGISTRY, TOOL_CATEGORIES, ToolCategory, ToolItem } from '../lib/toolRegistry';
import { SEJDA_CATEGORIES, SEJDA_TOOLS, SejdaCategoryId, SejdaToolSpec } from '../lib/sejdaToolsCatalog';
import { User } from '../types';

interface HomeProps {
  user?: User | null;
}

type PdfFilterTab = 'all' | SejdaCategoryId;

export default function Home({ user: _user }: HomeProps) {
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [isWordModalOpen, setIsWordModalOpen] = useState(false);
  const [isQaModalOpen, setIsQaModalOpen] = useState(false);
  const [activeWorkspaceTool, setActiveWorkspaceTool] = useState<ToolItem | null>(null);

  const [pdfSearchQuery, setPdfSearchQuery] = useState('');
  const [selectedPdfCategory, setSelectedPdfCategory] = useState<PdfFilterTab>('all');

  const [extraCategory, setExtraCategory] = useState<ToolCategory>('image');
  const [showExtraTools, setShowExtraTools] = useState(false);

  useEffect(() => {
    loadHistory();
  }, []);

  const loadHistory = async () => {
    const items = await getHistory();
    setHistory(items);
  };

  const handleClearHistory = async () => {
    await clearHistory();
    clearRecentFilesFromLocalStorage();
    setHistory([]);
  };

  const normalizedQuery = pdfSearchQuery.toLowerCase().trim();

  const filteredSejdaTools = useMemo(() => {
    return SEJDA_TOOLS.filter((tool) => {
      const matchesCat =
        selectedPdfCategory === 'all' ||
        (selectedPdfCategory === 'popular' ? Boolean(tool.popular) : tool.category === selectedPdfCategory);
      if (!matchesCat) return false;
      if (!normalizedQuery) return true;
      return (
        tool.name.toLowerCase().includes(normalizedQuery) ||
        tool.shortName.toLowerCase().includes(normalizedQuery) ||
        tool.description.toLowerCase().includes(normalizedQuery) ||
        tool.sourceFormats.some((f) => f.toLowerCase().includes(normalizedQuery)) ||
        tool.targetFormats.some((f) => f.toLowerCase().includes(normalizedQuery))
      );
    });
  }, [selectedPdfCategory, normalizedQuery]);

  const groupedSejdaSections = useMemo(() => {
    const catsToDisplay = SEJDA_CATEGORIES.filter((c) => c.id !== 'popular');
    return catsToDisplay
      .map((cat) => ({
        ...cat,
        tools: SEJDA_TOOLS.filter((t) => t.category === cat.id),
      }))
      .filter((section) => section.tools.length > 0);
  }, []);

  const nonPdfCategories = useMemo(
    () => TOOL_CATEGORIES.filter((c) => c.id !== 'all' && c.id !== 'pdf'),
    []
  );

  const filteredExtraTools = useMemo(() => {
    return TOOL_REGISTRY.filter((tool) => {
      if (tool.category === 'pdf') return false;
      if (normalizedQuery) {
        return (
          tool.name.toLowerCase().includes(normalizedQuery) ||
          tool.description.toLowerCase().includes(normalizedQuery)
        );
      }
      return tool.category === extraCategory;
    });
  }, [extraCategory, normalizedQuery]);

  const handleUtilityToolClick = (tool: ToolItem) => {
    if (tool.actionKey === 'open-word-modal') {
      setIsWordModalOpen(true);
    } else if (tool.actionKey === 'open-ai-modal') {
      setIsAiModalOpen(true);
    } else {
      setActiveWorkspaceTool(tool);
    }
  };

  const renderSejdaToolCard = (tool: SejdaToolSpec) => {
    const Icon = tool.icon;
    return (
      <Link
        key={tool.id}
        to={tool.route}
        data-testid={`tool-card-${tool.id}`}
        className="group flex flex-col justify-between rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 hover:border-blue-500/70 dark:hover:border-blue-400/70 transition-colors"
      >
        <div>
          <div className="flex items-start justify-between gap-3 mb-3.5">
            <div className={`w-10 h-10 rounded-lg ${tool.bgColor} flex items-center justify-center shrink-0`}>
              <Icon className={`w-5 h-5 ${tool.color}`} />
            </div>
            <span className="text-[11px] font-mono tabular-nums text-slate-400 dark:text-slate-500 pt-1">
              {tool.sourceFormats[0]} → {tool.targetFormats[0]}
            </span>
          </div>
          <h3 className="text-[15px] font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors mb-1.5">
            {tool.name}
          </h3>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
            {tool.description}
          </p>
        </div>

        <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs font-medium text-slate-600 dark:text-slate-300 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
          <span>Open tool</span>
          <ArrowRight className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5" />
        </div>
      </Link>
    );
  };

  return (
    <div className="w-full min-w-0 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-12 flex flex-col min-h-screen">
      <SEO
        title="PDF AI — Complete Online PDF Suite (49 Free PDF Tools)"
        description="Edit, sign, merge, split, compress, crop, resize, N-up, OCR, deskew, repair, protect, unlock, redact, compare, and convert PDFs directly in your browser."
      />

      {/* Focused Productivity Hero */}
      <section className="max-w-4xl mx-auto text-center mb-10 md:mb-12">
        <p className="text-xs font-semibold uppercase tracking-widest text-blue-600 dark:text-blue-400 mb-3 tabular-nums">
          {SEJDA_TOOLS.length} Live PDF Tools · Zero Watermarks
        </p>

        <h1 className="text-3xl sm:text-5xl font-bold text-slate-900 dark:text-slate-100 tracking-tight leading-[1.12] mb-4">
          Every PDF tool you need, ready in one workspace
        </h1>

        <p className="text-sm sm:text-base text-slate-600 dark:text-slate-300 max-w-2xl mx-auto mb-7 leading-relaxed">
          Edit, sign, fill forms, merge, split, compress, N-up, Bates number, OCR, protect, unlock, and convert PDF files with fast client-side and server-hardened processing.
        </p>

        {/* Primary Action Row */}
        <div className="flex flex-wrap items-center justify-center gap-3 mb-7">
          <Link
            to="/pdf-tool/edit-pdf"
            className="px-5 py-2.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors inline-flex items-center gap-2"
          >
            <FileEdit className="w-4 h-4" />
            Edit a PDF
          </Link>
          <a
            href="#pdf-tools-catalog"
            className="px-5 py-2.5 rounded-lg bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-800 dark:text-slate-200 border border-slate-200 dark:border-slate-700 text-sm font-semibold transition-colors inline-flex items-center gap-2"
          >
            Browse all {SEJDA_TOOLS.length} PDF tools
          </a>
          <button
            type="button"
            onClick={() => setIsAiModalOpen(true)}
            className="px-4 py-2.5 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-medium transition-colors inline-flex items-center gap-2"
          >
            <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            AI PDF Assistant
          </button>
        </div>

        {/* Clean Trust Strip */}
        <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-500 dark:text-slate-400">
          <span className="inline-flex items-center gap-1.5">
            <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            Private processing
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            No file retention
          </span>
          <span aria-hidden="true">·</span>
          <span className="inline-flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            Instant sample PDF testing on every tool
          </span>
        </div>
      </section>

      {/* Complete Sejda-Equivalent PDF Tools Catalog */}
      <section id="pdf-tools-catalog" className="w-full min-w-0 mb-14 flex-1">
        {/* Toolbar: Heading + Search */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 mb-5">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-slate-100 tracking-tight">
              All PDF Tools
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
              {SEJDA_TOOLS.length} dedicated workflows organized across 8 PDF categories.
            </p>
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={pdfSearchQuery}
              onChange={(e) => setPdfSearchQuery(e.target.value)}
              placeholder="Search PDF tools (e.g. N-up, Bates, OCR, Sign)..."
              data-testid="pdf-tools-search"
              className="w-full pl-10 pr-9 py-2.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            {pdfSearchQuery && (
              <button
                type="button"
                onClick={() => setPdfSearchQuery('')}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Segmented Category Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto md:overflow-visible md:flex-wrap pb-3 md:pb-0 mb-7 scrollbar-none">
          <button
            type="button"
            onClick={() => setSelectedPdfCategory('all')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors tabular-nums ${
              selectedPdfCategory === 'all'
                ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900'
                : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            All Categories ({SEJDA_TOOLS.length})
          </button>

          {SEJDA_CATEGORIES.map((cat) => {
            const count =
              cat.id === 'popular'
                ? SEJDA_TOOLS.filter((t) => t.popular).length
                : SEJDA_TOOLS.filter((t) => t.category === cat.id).length;
            const isActive = selectedPdfCategory === cat.id;

            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedPdfCategory(cat.id)}
                className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-medium whitespace-nowrap transition-colors tabular-nums ${
                  isActive
                    ? 'bg-blue-600 text-white'
                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* Catalog Grid: Grouped Directory when 'all' + no search, Flat Filtered Grid otherwise */}
        {selectedPdfCategory === 'all' && !normalizedQuery ? (
          <div className="space-y-10">
            {groupedSejdaSections.map((section) => (
              <div key={section.id} data-testid={`category-section-${section.id}`}>
                <div className="flex items-baseline justify-between gap-4 mb-4">
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-slate-100">
                      {section.label}
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {section.description}
                    </p>
                  </div>
                  <span className="text-xs font-mono tabular-nums text-slate-400 dark:text-slate-500">
                    {section.tools.length} tools
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                  {section.tools.map(renderSejdaToolCard)}
                </div>
              </div>
            ))}
          </div>
        ) : filteredSejdaTools.length > 0 ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {filteredSejdaTools.map(renderSejdaToolCard)}
          </div>
        ) : (
          <div className="p-10 text-center rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
            <Search className="w-7 h-7 mx-auto mb-2.5 text-slate-400" />
            <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">
              No PDF tools match "{pdfSearchQuery}"
            </p>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Try searching for Merge, Split, Sign, Crop, N-up, Bates, OCR, Protect, or Compare.
            </p>
          </div>
        )}
      </section>

      {/* Secondary Universal Converter & Extended Utility Tools */}
      <section className="mb-14 pt-8 border-t border-slate-200 dark:border-slate-800">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
          <div>
            <h2 className="text-lg sm:text-xl font-bold text-slate-900 dark:text-slate-100">
              Extended Document, Image, Developer & Web Utilities
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Universal format converter, Word to Video (Hindi supported), image editors, and developer utilities.
            </p>
          </div>
          <div className="flex items-center gap-2.5">
            <Link
              to="/universal-converter"
              className="px-3.5 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold inline-flex items-center gap-1.5 hover:opacity-90 transition-opacity"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Universal Converter
            </Link>
            <button
              type="button"
              onClick={() => setShowExtraTools((prev) => !prev)}
              className="px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              {showExtraTools ? 'Hide utility suite' : 'Explore utility suite'}
            </button>
          </div>
        </div>

        {(showExtraTools || Boolean(normalizedQuery && filteredExtraTools.length > 0)) && (
          <div className="mt-4">
            {!normalizedQuery && (
              <div className="flex items-center gap-1.5 overflow-x-auto pb-3 mb-5 scrollbar-none">
                {nonPdfCategories.map((cat) => {
                  const Icon = cat.icon;
                  const active = extraCategory === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setExtraCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 whitespace-nowrap transition-colors ${
                        active
                          ? 'bg-blue-600 text-white'
                          : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5" />
                      {cat.label}
                    </button>
                  );
                })}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {filteredExtraTools.map((tool) => {
                const Icon = tool.icon;
                const targetFormat = tool.targetFormats[0]?.toLowerCase() || '';
                const routeUrl =
                  tool.route === '/universal-converter'
                    ? `/universal-converter?target=${targetFormat}&tool=${tool.id}`
                    : tool.route === '/convert'
                    ? `/convert/${targetFormat}`
                    : tool.route;

                const cardBody = (
                  <>
                    <div>
                      <div className="flex items-start justify-between gap-2 mb-3">
                        <div className={`w-9 h-9 rounded-lg ${tool.bgColor} flex items-center justify-center shrink-0`}>
                          <Icon className={`w-4 h-4 ${tool.color}`} />
                        </div>
                        <span className="text-[11px] font-mono text-slate-400 dark:text-slate-500">
                          {tool.sourceFormats[0]} → {tool.targetFormats[0]}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors mb-1">
                        {tool.name}
                      </h3>
                      <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed line-clamp-2">
                        {tool.description}
                      </p>
                    </div>
                  </>
                );

                if (routeUrl) {
                  return (
                    <Link
                      key={tool.id}
                      to={routeUrl}
                      className="group rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-blue-500/70 transition-colors flex flex-col justify-between"
                    >
                      {cardBody}
                    </Link>
                  );
                }

                return (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => handleUtilityToolClick(tool)}
                    className="group text-left rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 hover:border-blue-500/70 transition-colors flex flex-col justify-between"
                  >
                    {cardBody}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Recent Files */}
      <div className="mt-auto pt-8 border-t border-slate-200 dark:border-slate-800">
        <RecentFiles
          history={history}
          onViewAll={() => setIsHistoryModalOpen(true)}
          onClearHistory={handleClearHistory}
        />
      </div>

      {/* Modals */}
      <HistoryModal
        isOpen={isHistoryModalOpen}
        onClose={() => setIsHistoryModalOpen(false)}
        history={history}
        onClearHistory={handleClearHistory}
      />
      <AiPdfModal isOpen={isAiModalOpen} onClose={() => setIsAiModalOpen(false)} />
      <PricingModal isOpen={isPricingModalOpen} onClose={() => setIsPricingModalOpen(false)} />
      <WordToPdfModal isOpen={isWordModalOpen} onClose={() => setIsWordModalOpen(false)} />
      <QADashboardModal isOpen={isQaModalOpen} onClose={() => setIsQaModalOpen(false)} />
      <ToolWorkspaceModal
        tool={activeWorkspaceTool}
        isOpen={!!activeWorkspaceTool}
        onClose={() => setActiveWorkspaceTool(null)}
      />
    </div>
  );
}
