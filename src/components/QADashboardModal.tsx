import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { 
  X, Activity, CheckCircle2, AlertTriangle, XCircle, Play, RefreshCw, 
  Download, ShieldCheck, FileCheck, Server, Cpu, Sparkles
} from 'lucide-react';
import { runFullQATestSuite, QASuiteReport, TestResult } from '../lib/qaTestSuite';

interface QADashboardModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const QADashboardModal: React.FC<QADashboardModalProps> = ({ isOpen, onClose }) => {
  const [report, setReport] = useState<QASuiteReport | null>(null);
  const [isRunning, setIsRunning] = useState(false);

  useEffect(() => {
    if (isOpen && !report && !isRunning) {
      handleRunTests();
    }
  }, [isOpen]);

  const handleRunTests = async () => {
    setIsRunning(true);
    try {
      const res = await runFullQATestSuite();
      setReport(res);
    } catch (err) {
      console.error('Failed to run QA suite:', err);
    } finally {
      setIsRunning(false);
    }
  };

  const handleDownloadReport = () => {
    if (!report) return;
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pdf-ai-qa-report-${new Date().toISOString().slice(0,10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (!isOpen) return null;

  return (
    <AnimatePresence>
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-md">
        <motion.div 
          initial={{ opacity: 0, scale: 0.95, y: 10 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.95, y: 10 }}
          className="w-full max-w-4xl bg-white dark:bg-slate-900 rounded-3xl shadow-2xl border border-slate-200 dark:border-slate-800 overflow-hidden flex flex-col max-h-[90vh]"
        >
          {/* Modal Header */}
          <div className="px-6 py-5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50/50 dark:bg-slate-950/40">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-2xl bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 text-blue-600 dark:text-blue-400">
                <Activity className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                  Automated QA Test Suite & Engine Diagnostics
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-800">
                    Live Audit
                  </span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Real-time validation for Unicode Devanagari rendering, zero-blank canvas output, PDF OCR, and server bridges.
                </p>
              </div>
            </div>

            <button 
              onClick={onClose}
              className="p-2 rounded-xl text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Modal Body */}
          <div className="p-6 overflow-y-auto space-y-6">
            {/* Status Overview Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-700">
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-1">
                  Overall Health
                </div>
                <div className="flex items-center gap-2 text-lg font-bold text-slate-900 dark:text-slate-100">
                  {isRunning ? (
                    <span className="text-blue-500 flex items-center gap-1.5">
                      <RefreshCw className="w-4 h-4 animate-spin" /> Testing...
                    </span>
                  ) : report?.overallHealth === 'EXCELLENT' ? (
                    <span className="text-emerald-600 dark:text-emerald-400 flex items-center gap-1.5">
                      <CheckCircle2 className="w-5 h-5" /> Excellent
                    </span>
                  ) : report?.overallHealth === 'GOOD' ? (
                    <span className="text-amber-600 dark:text-amber-400 flex items-center gap-1.5">
                      <AlertTriangle className="w-5 h-5" /> Good
                    </span>
                  ) : (
                    <span className="text-red-600 dark:text-red-400 flex items-center gap-1.5">
                      <XCircle className="w-5 h-5" /> Needs Attention
                    </span>
                  )}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-emerald-50/50 dark:bg-emerald-950/20 border border-emerald-200/60 dark:border-emerald-800/50">
                <div className="text-xs font-semibold text-emerald-600 dark:text-emerald-400 uppercase tracking-wider mb-1">
                  Tests Passed
                </div>
                <div className="text-2xl font-black text-emerald-700 dark:text-emerald-300">
                  {report ? `${report.passedCount} / ${report.totalTests}` : '-'}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-amber-50/50 dark:bg-amber-950/20 border border-amber-200/60 dark:border-amber-800/50">
                <div className="text-xs font-semibold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-1">
                  Client Warnings
                </div>
                <div className="text-2xl font-black text-amber-700 dark:text-amber-300">
                  {report ? report.warningCount : '-'}
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-rose-50/50 dark:bg-rose-950/20 border border-rose-200/60 dark:border-rose-800/50">
                <div className="text-xs font-semibold text-rose-600 dark:text-rose-400 uppercase tracking-wider mb-1">
                  Test Failures
                </div>
                <div className="text-2xl font-black text-rose-700 dark:text-rose-300">
                  {report ? report.failedCount : '-'}
                </div>
              </div>
            </div>

            {/* Test Results Table / Cards */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-slate-900 dark:text-slate-100 uppercase tracking-wider">
                  Diagnostic Test Suite Executions
                </h3>
                {report && (
                  <span className="text-xs text-slate-500 dark:text-slate-400">
                    Last executed: {new Date(report.timestamp).toLocaleTimeString()}
                  </span>
                )}
              </div>

              {isRunning ? (
                <div className="p-12 text-center rounded-2xl bg-slate-50 dark:bg-slate-800/30 border border-slate-200 dark:border-slate-800 space-y-3">
                  <RefreshCw className="w-8 h-8 text-blue-500 animate-spin mx-auto" />
                  <p className="text-sm font-semibold text-slate-700 dark:text-slate-300">
                    Running diagnostic tests across PDF AI engine modules...
                  </p>
                </div>
              ) : report ? (
                <div className="space-y-3">
                  {report.results.map((test: TestResult) => (
                    <div 
                      key={test.id}
                      className="p-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-800/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs"
                    >
                      <div className="flex items-start gap-3">
                        {test.status === 'passed' && (
                          <CheckCircle2 className="w-5 h-5 text-emerald-500 shrink-0 mt-0.5" />
                        )}
                        {test.status === 'warning' && (
                          <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0 mt-0.5" />
                        )}
                        {test.status === 'failed' && (
                          <XCircle className="w-5 h-5 text-rose-500 shrink-0 mt-0.5" />
                        )}

                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900 dark:text-slate-100 text-sm">
                              {test.name}
                            </span>
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              {test.category}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                            {test.details}
                          </p>
                          {test.error && (
                            <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 font-mono">
                              Error: {test.error}
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center justify-between sm:justify-end gap-3 text-xs shrink-0 pt-2 sm:pt-0 border-t sm:border-t-0 border-slate-100 dark:border-slate-700">
                        <span className="font-mono text-slate-400">
                          {test.durationMs}ms
                        </span>
                        <span className={`font-bold uppercase tracking-wider text-[11px] ${
                          test.status === 'passed' ? 'text-emerald-600 dark:text-emerald-400' :
                          test.status === 'warning' ? 'text-amber-600 dark:text-amber-400' :
                          'text-rose-600 dark:text-rose-400'
                        }`}>
                          {test.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* Modal Footer */}
          <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-950/40 flex flex-wrap items-center justify-between gap-4">
            <button
              onClick={handleRunTests}
              disabled={isRunning}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-semibold rounded-xl text-sm flex items-center gap-2 transition-colors shadow-sm"
            >
              <RefreshCw className={`w-4 h-4 ${isRunning ? 'animate-spin' : ''}`} />
              {isRunning ? 'Running Tests...' : 'Re-Run Diagnostic Suite'}
            </button>

            <button
              onClick={handleDownloadReport}
              disabled={!report || isRunning}
              className="px-4 py-2 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 font-semibold rounded-xl text-sm flex items-center gap-2 transition-colors disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              Download QA Report (JSON)
            </button>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
};
