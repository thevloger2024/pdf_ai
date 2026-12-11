import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import { 
  FileText, ArrowRight, RefreshCw, Sparkles, Search, 
  ShieldCheck, Zap, Lock, Languages, MessageSquare, Activity, CheckCircle2, SlidersHorizontal,
  Wrench, Palette, Code, Globe, Calculator, Layers
} from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../contexts/LanguageContext';
import { getHistory, clearHistory, HistoryItem, clearRecentFilesFromLocalStorage } from '../lib/storage';
import { HistoryModal } from '../components/HistoryModal';
import { RecentFiles } from '../components/RecentFiles';
import { AiPdfModal } from '../components/AiPdfModal';
import { PricingModal } from '../components/PricingModal';
import { WordToPdfModal } from '../components/WordToPdfModal';
import { QADashboardModal } from '../components/QADashboardModal';
import { ToolWorkspaceModal } from '../components/ToolWorkspaceModal';
import { TOOL_REGISTRY, TOOL_CATEGORIES, ToolCategory, ToolItem } from '../lib/toolRegistry';
import { User } from '../types';

interface HomeProps {
  user?: User | null;
}

export default function Home({ user }: HomeProps) {
  const { t } = useLanguage();
  const [history, setHistory] = useState<HistoryItem[]>([]);
  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [isAiModalOpen, setIsAiModalOpen] = useState(false);
  const [isPricingModalOpen, setIsPricingModalOpen] = useState(false);
  const [isWordModalOpen, setIsWordModalOpen] = useState(false);
  const [isQaModalOpen, setIsQaModalOpen] = useState(false);
  const [activeWorkspaceTool, setActiveWorkspaceTool] = useState<ToolItem | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory>('all');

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

  const filteredTools = TOOL_REGISTRY.filter(tool => {
    const matchesCategory = selectedCategory === 'all' || tool.category === selectedCategory;
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || 
      tool.name.toLowerCase().includes(q) || 
      tool.description.toLowerCase().includes(q) ||
      tool.sourceFormats.some(f => f.toLowerCase().includes(q)) ||
      tool.targetFormats.some(f => f.toLowerCase().includes(q));
    return matchesCategory && matchesSearch;
  });

  const handleToolClick = (tool: ToolItem) => {
    if (tool.actionKey === 'open-word-modal') {
      setIsWordModalOpen(true);
    } else if (tool.actionKey === 'open-ai-modal') {
      setIsAiModalOpen(true);
    } else {
      setActiveWorkspaceTool(tool);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 md:py-16 flex flex-col min-h-screen">
      <SEO 
        title="Update Students PDF AI - 100+ Professional PDF, Image, Design, Dev & SEO Tools" 
        description="Comprehensive 100+ tool suite: Merge, Split, Compress, OCR Hindi PDF, Word to Video, CSS generators, Code minifiers, SEO meta tags, and Web utilities with zero data retention." 
      />
      
      {/* Hero Section */}
      <div className="text-center max-w-4xl mx-auto mb-12">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-700 dark:text-blue-300 text-xs font-semibold mb-6 shadow-xs"
        >
          <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>100+ Tools Ecosystem: PDF, Image, Design, Dev, SEO & Web Utilities</span>
        </motion.div>

        <motion.h1 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-4xl sm:text-5xl md:text-6xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight mb-6 leading-tight"
        >
          Universal Document & Digital Toolkit <br className="hidden sm:inline" />
          <span className="bg-gradient-to-r from-blue-600 via-indigo-600 to-purple-600 bg-clip-text text-transparent">
            Over 100 Specialized Web Tools
          </span>
        </motion.h1>

        <motion.p 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
          className="text-base sm:text-lg text-slate-600 dark:text-slate-300 max-w-2xl mx-auto mb-8 leading-relaxed"
        >
          Convert MS Word Devanagari text to PDF/Video, format code, generate CSS gradients, create QR codes, and edit PDFs with zero storage retention.
        </motion.p>

        {/* Hero CTAs */}
        <motion.div 
          initial={{ opacity: 0, y: 15 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
          className="flex flex-wrap justify-center items-center gap-3 sm:gap-4 mb-10"
        >
          <Link
            to="/universal-converter"
            className="px-6 py-3.5 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-2xl shadow-lg hover:shadow-blue-500/25 transition-all duration-200 flex items-center gap-2 text-sm"
          >
            <RefreshCw className="w-4 h-4" /> Universal Any-to-Any Converter
          </Link>
          <button
            onClick={() => setIsAiModalOpen(true)}
            className="px-6 py-3.5 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold rounded-2xl shadow-lg hover:shadow-indigo-500/25 transition-all duration-200 flex items-center gap-2 text-sm"
          >
            <Sparkles className="w-4 h-4" /> Launch AI Suite
          </button>
          <button
            onClick={() => setIsQaModalOpen(true)}
            className="px-5 py-3.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 font-semibold rounded-2xl transition-colors text-sm flex items-center gap-2 border border-slate-200 dark:border-slate-700"
          >
            <Activity className="w-4 h-4 text-emerald-500" /> QA Test Hub
          </button>
        </motion.div>

        {/* Claim-to-Proof Indicators */}
        <div className="flex flex-wrap items-center justify-center gap-4 sm:gap-6 text-xs text-slate-500 dark:text-slate-400 font-medium">
          <span className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-emerald-500" /> 100% In-Browser Privacy
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="flex items-center gap-1.5">
            <Lock className="w-4 h-4 text-blue-500" /> Zero Server Storage
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="flex items-center gap-1.5">
            <Zap className="w-4 h-4 text-amber-500" /> Instant Processing
          </span>
          <span aria-hidden="true" className="hidden sm:inline">·</span>
          <span className="flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-indigo-500" /> 100+ Live Tools
          </span>
        </div>
      </div>

      {/* Prominent Banner */}
      <div className="max-w-5xl mx-auto mb-10 w-full">
        <Link 
          to="/universal-converter"
          className="group block p-6 sm:p-8 rounded-3xl bg-gradient-to-r from-slate-900 via-indigo-950 to-blue-950 text-white shadow-xl hover:shadow-2xl transition-all duration-300 border border-blue-500/30 relative overflow-hidden"
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 relative z-10">
            <div className="flex items-start gap-4">
              <div className="w-12 h-12 rounded-2xl bg-blue-500/20 border border-blue-400/30 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                <RefreshCw className="w-6 h-6 text-blue-400" />
              </div>
              <div>
                <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-500/20 text-blue-300 text-xs font-semibold mb-2">
                  <CheckCircle2 className="w-3.5 h-3.5 text-blue-400" /> Version 2.0 Engine
                </div>
                <h3 className="text-xl sm:text-2xl font-bold tracking-tight">Universal Any-to-Any Format Converter</h3>
                <p className="text-slate-300 text-sm mt-1 max-w-xl">
                  Batch convert Word to Video (.webm), PDF to Markdown (with OCR), DOCX to PDF (Hindi supported), and export single or ZIP archives.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-sm font-semibold text-blue-300 group-hover:text-white transition-colors shrink-0">
              Open Engine <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
            </div>
          </div>
        </Link>
      </div>

      {/* Categorized Hub & Real-Time Search Bar */}
      <div id="tools-section" className="mt-4 mb-16 flex-1">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-6">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight flex items-center gap-2">
              All Tools & Converters Hub
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-100 dark:bg-blue-950 text-blue-700 dark:text-blue-300 border border-blue-300 dark:border-blue-800">
                {TOOL_REGISTRY.length} Available
              </span>
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Select a specialized category or search for any PDF, Image, Design, Developer, SEO, or Web Utility tool.
            </p>
          </div>

          {/* Search Bar */}
          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              placeholder="Search across 100+ tools (e.g. merge, qr, json, hindi)..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-10 pr-4 py-2.5 rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/50 shadow-xs transition-colors"
            />
          </div>
        </div>

        {/* Category Filter Chips */}
        <div className="flex items-center gap-2 overflow-x-auto pb-3 scrollbar-none mb-8">
          {TOOL_CATEGORIES.map(cat => {
            const Icon = cat.icon;
            const isSelected = selectedCategory === cat.id;
            const count = cat.id === 'all' 
              ? TOOL_REGISTRY.length 
              : TOOL_REGISTRY.filter(t => t.category === cat.id).length;

            return (
              <button
                key={cat.id}
                onClick={() => setSelectedCategory(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold flex items-center gap-2 whitespace-nowrap transition-all ${
                  isSelected
                    ? 'bg-pink-600 text-white shadow-md shadow-pink-500/20 scale-[1.02]'
                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-pink-50 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{cat.label}</span>
                <span className={`px-1.5 py-0.2 rounded-md text-[10px] ${isSelected ? 'bg-pink-700 text-white' : 'bg-slate-100 dark:bg-slate-700 text-slate-500'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {/* Tools Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTools.map((tool) => {
            const Icon = tool.icon;
            const targetFormat = tool.targetFormats[0]?.toLowerCase() || '';
            const routeUrl = tool.route === '/universal-converter' 
              ? `/universal-converter?target=${targetFormat}&tool=${tool.id}` 
              : tool.route === '/convert'
              ? `/convert/${targetFormat}`
              : tool.route;

            return (
              <motion.div
                key={tool.id}
                whileHover={{ y: -3, scale: 1.01 }}
                transition={{ duration: 0.18 }}
                onClick={() => {
                  if (routeUrl) {
                    window.location.href = routeUrl;
                  } else {
                    handleToolClick(tool);
                  }
                }}
                className="group relative bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200/80 dark:border-slate-700/80 shadow-xs hover:shadow-xl hover:border-pink-300 dark:hover:border-pink-600 transition-all flex flex-col justify-between cursor-pointer"
              >
                <div>
                  <div className="flex items-start justify-between gap-3 mb-4">
                    <div className={`p-3 rounded-2xl ${tool.bgColor} border border-slate-100 dark:border-slate-800 group-hover:scale-105 transition-transform`}>
                      <Icon className={`w-6 h-6 ${tool.color}`} />
                    </div>
                    {tool.isNew && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-pink-100 dark:bg-pink-950 text-pink-700 dark:text-pink-300 border border-pink-300 dark:border-pink-800 uppercase tracking-wider">
                        NEW 2.0
                      </span>
                    )}
                    {tool.isAi && (
                      <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 border border-indigo-300 dark:border-indigo-800 uppercase tracking-wider flex items-center gap-1">
                        <Sparkles className="w-3 h-3" /> AI
                      </span>
                    )}
                  </div>

                  <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100 mb-2 group-hover:text-pink-600 dark:group-hover:text-pink-400 transition-colors">
                    {tool.name}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed mb-4">
                    {tool.description}
                  </p>
                </div>

                <div>
                  {/* Format details */}
                  <div className="flex items-center gap-1.5 flex-wrap text-[11px] font-mono text-slate-500 dark:text-slate-400 mb-4 pt-3 border-t border-slate-100 dark:border-slate-700/50">
                    <span className="text-slate-400 dark:text-slate-500">In:</span>
                    {tool.sourceFormats.slice(0, 3).join(', ')}
                    {tool.sourceFormats.length > 3 && ` +${tool.sourceFormats.length - 3}`}
                    <span className="text-slate-400 dark:text-slate-500 ml-1">→ Out:</span>
                    <span className="font-bold text-pink-600 dark:text-pink-400">{tool.targetFormats.join(', ')}</span>
                  </div>

                  <div className="w-full py-2.5 px-4 bg-slate-50 dark:bg-slate-700/50 group-hover:bg-pink-600 group-hover:text-white dark:group-hover:bg-pink-600 text-slate-700 dark:text-slate-200 text-xs font-semibold rounded-xl flex items-center justify-center gap-2 transition-colors shadow-xs">
                    <span>{routeUrl ? 'Open Tool Engine' : 'Launch Feature Workspace'}</span>
                    <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                  </div>
                </div>
              </motion.div>
            );
          })}
        </div>

        {filteredTools.length === 0 && (
          <div className="p-12 text-center rounded-2xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-500">
            <Search className="w-8 h-8 mx-auto mb-3 text-slate-400" />
            <p className="font-semibold text-base text-slate-700 dark:text-slate-300">No tools match "{searchQuery}"</p>
            <p className="text-xs text-slate-400 mt-1">Try searching for "PDF", "Word", "Video", or "Hindi"</p>
          </div>
        )}
      </div>

      {/* Recent Files Component - RELOCATED TO VERY BOTTOM AS REQUESTED */}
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
      <AiPdfModal
        isOpen={isAiModalOpen}
        onClose={() => setIsAiModalOpen(false)}
      />
      <PricingModal
        isOpen={isPricingModalOpen}
        onClose={() => setIsPricingModalOpen(false)}
      />
      <WordToPdfModal
        isOpen={isWordModalOpen}
        onClose={() => setIsWordModalOpen(false)}
      />
      <QADashboardModal
        isOpen={isQaModalOpen}
        onClose={() => setIsQaModalOpen(false)}
      />
      <ToolWorkspaceModal
        tool={activeWorkspaceTool}
        isOpen={!!activeWorkspaceTool}
        onClose={() => setActiveWorkspaceTool(null)}
      />
    </div>
  );
}
