import React, { useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  FileMinus, 
  Combine, 
  RefreshCw, 
  SplitSquareHorizontal, 
  FileDown, 
  Droplets, 
  FileText, 
  Loader2, 
  CheckCircle2, 
  ChevronUp, 
  ChevronDown, 
  X 
} from 'lucide-react';
import { useProcessing, ToolProcessingType } from '../contexts/ProcessingContext';

// Color themes and icons based on tool type
const getToolConfig = (tool: ToolProcessingType) => {
  switch (tool) {
    case 'compress':
      return {
        icon: FileMinus,
        gradient: 'from-emerald-500 via-teal-500 to-cyan-500',
        badgeBg: 'bg-emerald-50 dark:bg-emerald-950/50 text-emerald-600 dark:text-emerald-400 border-emerald-200 dark:border-emerald-800',
        glow: 'shadow-[0_0_15px_rgba(16,185,129,0.5)]',
        barColor: 'bg-gradient-to-r from-emerald-500 to-teal-500',
        accentText: 'text-emerald-600 dark:text-emerald-400',
      };
    case 'merge':
      return {
        icon: Combine,
        gradient: 'from-purple-600 via-indigo-500 to-pink-500',
        badgeBg: 'bg-purple-50 dark:bg-purple-950/50 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-800',
        glow: 'shadow-[0_0_15px_rgba(147,51,234,0.5)]',
        barColor: 'bg-gradient-to-r from-purple-600 to-indigo-500',
        accentText: 'text-purple-600 dark:text-purple-400',
      };
    case 'convert':
      return {
        icon: RefreshCw,
        gradient: 'from-blue-600 via-indigo-500 to-sky-400',
        badgeBg: 'bg-blue-50 dark:bg-blue-950/50 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-800',
        glow: 'shadow-[0_0_15px_rgba(37,99,235,0.5)]',
        barColor: 'bg-gradient-to-r from-blue-600 to-cyan-500',
        accentText: 'text-blue-600 dark:text-blue-400',
      };
    case 'split':
      return {
        icon: SplitSquareHorizontal,
        gradient: 'from-amber-500 via-orange-500 to-yellow-400',
        badgeBg: 'bg-amber-50 dark:bg-amber-950/50 text-amber-600 dark:text-amber-400 border-amber-200 dark:border-amber-800',
        glow: 'shadow-[0_0_15px_rgba(245,158,11,0.5)]',
        barColor: 'bg-gradient-to-r from-amber-500 to-orange-500',
        accentText: 'text-amber-600 dark:text-amber-400',
      };
    case 'chunk':
      return {
        icon: FileDown,
        gradient: 'from-indigo-600 via-blue-500 to-teal-400',
        badgeBg: 'bg-indigo-50 dark:bg-indigo-950/50 text-indigo-600 dark:text-indigo-400 border-indigo-200 dark:border-indigo-800',
        glow: 'shadow-[0_0_15px_rgba(79,70,229,0.5)]',
        barColor: 'bg-gradient-to-r from-indigo-600 to-blue-500',
        accentText: 'text-indigo-600 dark:text-indigo-400',
      };
    case 'watermark':
      return {
        icon: Droplets,
        gradient: 'from-cyan-500 via-blue-500 to-indigo-500',
        badgeBg: 'bg-cyan-50 dark:bg-cyan-950/50 text-cyan-600 dark:text-cyan-400 border-cyan-200 dark:border-cyan-800',
        glow: 'shadow-[0_0_15px_rgba(6,182,212,0.5)]',
        barColor: 'bg-gradient-to-r from-cyan-500 to-blue-500',
        accentText: 'text-cyan-600 dark:text-cyan-400',
      };
    case 'edit':
      return {
        icon: FileText,
        gradient: 'from-orange-500 via-rose-500 to-amber-500',
        badgeBg: 'bg-orange-50 dark:bg-orange-950/50 text-orange-600 dark:text-orange-400 border-orange-200 dark:border-orange-800',
        glow: 'shadow-[0_0_15px_rgba(249,115,22,0.5)]',
        barColor: 'bg-gradient-to-r from-orange-500 to-rose-500',
        accentText: 'text-orange-600 dark:text-orange-400',
      };
    default:
      return {
        icon: FileText,
        gradient: 'from-blue-600 via-indigo-500 to-purple-600',
        badgeBg: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700',
        glow: 'shadow-[0_0_15px_rgba(59,130,246,0.5)]',
        barColor: 'bg-gradient-to-r from-blue-600 to-indigo-600',
        accentText: 'text-blue-600 dark:text-blue-400',
      };
  }
};

export const GlobalProgressBar: React.FC = () => {
  const { state, cancelProcessing } = useProcessing();
  const [isMinimized, setIsMinimized] = useState(false);

  if (!state.isActive && !state.isComplete) {
    return null;
  }

  const config = getToolConfig(state.tool);
  const ToolIcon = config.icon;
  const safeProgress = Math.max(0, Math.min(100, state.progress));

  return (
    <>
      {/* 1. Top Viewport Progress Line (fixed to very top edge of window) */}
      <div 
        className="fixed top-0 left-0 right-0 z-[100] h-1 sm:h-1.5 pointer-events-none bg-slate-200/40 dark:bg-slate-800/40 backdrop-blur-xs overflow-hidden"
        role="progressbar"
        aria-valuenow={Math.round(safeProgress)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={state.title}
      >
        <motion.div
          className={`h-full bg-gradient-to-r ${config.gradient} ${config.glow}`}
          initial={{ width: '0%' }}
          animate={{ width: `${safeProgress}%` }}
          transition={{ duration: 0.25, ease: 'easeOut' }}
        />
      </div>

      {/* 2. Floating Dock Card (bottom-left, avoiding feedback button at bottom-right) */}
      <div className="fixed bottom-6 left-6 z-50 pointer-events-auto max-w-[calc(100vw-3rem)] sm:max-w-md">
        <AnimatePresence mode="wait">
          {isMinimized ? (
            /* Minimized Pill View */
            <motion.button
              key="minimized"
              initial={{ opacity: 0, scale: 0.85, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.85, y: 15 }}
              onClick={() => setIsMinimized(false)}
              className="flex items-center gap-2.5 px-3.5 py-2 rounded-full bg-white dark:bg-slate-800 shadow-xl border border-slate-200 dark:border-slate-700/80 text-slate-800 dark:text-slate-200 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-750 transition-all cursor-pointer group"
              title="Click to expand processing status"
            >
              {state.isComplete ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
              ) : (
                <Loader2 className={`w-4 h-4 animate-spin ${config.accentText}`} />
              )}
              <span className="truncate max-w-[140px] sm:max-w-[200px]">
                {state.isComplete ? 'Complete!' : state.title || 'Processing...'}
              </span>
              <span className={`font-mono text-[11px] px-1.5 py-0.5 rounded-full ${config.badgeBg}`}>
                {Math.round(safeProgress)}%
              </span>
              <ChevronUp className="w-3.5 h-3.5 text-slate-400 group-hover:text-slate-600 transition-colors" />
            </motion.button>
          ) : (
            /* Full Expanded Card */
            <motion.div
              key="expanded"
              initial={{ opacity: 0, y: 25, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 25, scale: 0.95 }}
              transition={{ type: 'spring', damping: 25, stiffness: 300 }}
              className="w-80 sm:w-96 rounded-2xl bg-white/95 dark:bg-slate-800/95 backdrop-blur-md shadow-2xl border border-slate-200/90 dark:border-slate-700/80 p-4 overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-start justify-between gap-3 mb-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className={`w-9 h-9 rounded-xl ${config.badgeBg} flex items-center justify-center shrink-0 border shadow-2xs relative`}>
                    {state.isComplete ? (
                      <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                    ) : (
                      <>
                        <ToolIcon className="w-4 h-4" />
                        <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 bg-blue-500 rounded-full animate-ping" />
                      </>
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <h4 className="text-sm font-bold text-slate-900 dark:text-slate-100 truncate">
                        {state.isComplete ? 'Operation Completed!' : state.title || 'Processing File'}
                      </h4>
                    </div>
                    {state.fileName && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate" title={state.fileName}>
                        {state.fileName}
                      </p>
                    )}
                  </div>
                </div>

                {/* Minimize & Cancel Actions */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => setIsMinimized(true)}
                    className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700/60 transition-colors"
                    title="Minimize"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>

                  {state.cancellable && !state.isComplete && (
                    <button
                      onClick={cancelProcessing}
                      className="p-1 rounded-md text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/30 transition-colors"
                      title="Cancel operation"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Progress Track */}
              <div className="space-y-1.5 mb-2">
                <div className="flex justify-between items-center text-xs">
                  <span className="text-slate-600 dark:text-slate-300 font-medium truncate max-w-[200px]">
                    {state.status || 'Working...'}
                  </span>
                  <span className="font-mono font-bold text-slate-900 dark:text-slate-100">
                    {Math.round(safeProgress)}%
                  </span>
                </div>

                <div className="w-full bg-slate-100 dark:bg-slate-700/80 rounded-full h-2 overflow-hidden">
                  <motion.div
                    className={`h-full rounded-full ${state.isComplete ? 'bg-emerald-500' : config.barColor}`}
                    initial={{ width: 0 }}
                    animate={{ width: `${safeProgress}%` }}
                    transition={{ duration: 0.2, ease: 'easeOut' }}
                  />
                </div>
              </div>

              {/* Footer info */}
              <div className="flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-700/40">
                <span className="flex items-center gap-1">
                  {!state.isComplete && <Loader2 className="w-3 h-3 animate-spin text-slate-400" />}
                  {state.isComplete ? 'Finalized' : 'Processing in browser'}
                </span>
                <span className="font-medium capitalize text-slate-500 dark:text-slate-400">
                  {state.tool} Tool
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
};
