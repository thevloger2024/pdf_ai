import React from 'react';
import { Check, Zap, Sparkles, X, Shield, Lock, Star } from 'lucide-react';

interface PricingModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function PricingModal({ isOpen, onClose }: PricingModalProps) {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-3xl bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl p-6 md:p-8 overflow-hidden">
        
        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Modal Header */}
        <div className="text-center max-w-lg mx-auto mb-8">
          <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider bg-blue-100 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 px-3 py-1 rounded-full mb-3">
            <Sparkles className="w-3.5 h-3.5" /> Unlock Unlimited PDF AI Power
          </span>
          <h2 className="text-2xl md:text-3xl font-extrabold text-slate-900 dark:text-slate-100">
            Simple, Transparent Plans
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-2">
            Process documents with maximum speed, zero data retention, and instant Gemini intelligence.
          </p>
        </div>

        {/* Plans Grid */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
          
          {/* Free Starter Plan */}
          <div className="p-6 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200 dark:border-slate-800 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-slate-900 dark:text-slate-100">Starter Free</h3>
                <span className="text-xs font-semibold text-slate-500 bg-slate-200 dark:bg-slate-700 px-2.5 py-1 rounded-md">Default</span>
              </div>
              <div className="mb-6">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">$0</span>
                <span className="text-xs text-slate-500 ml-1">/ forever</span>
              </div>
              <ul className="space-y-3 text-sm text-slate-600 dark:text-slate-300 mb-8">
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>10 conversions / day limit</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>100% Client-Side PDF Tools</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Standard Compression & Conversion</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-emerald-500 shrink-0" />
                  <span>Basic Gemini AI Summaries</span>
                </li>
              </ul>
            </div>
            <button
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-slate-200 dark:bg-slate-700 hover:bg-slate-300 dark:hover:bg-slate-600 text-slate-800 dark:text-slate-200 rounded-xl font-semibold text-sm transition-colors"
            >
              Current Active Plan
            </button>
          </div>

          {/* Pro Plan */}
          <div className="p-6 rounded-2xl bg-gradient-to-b from-blue-600/10 via-blue-600/5 to-transparent dark:from-blue-900/30 border-2 border-blue-600 dark:border-blue-500 flex flex-col justify-between relative shadow-lg">
            <div className="absolute -top-3 right-6 bg-blue-600 text-white text-[10px] font-bold uppercase tracking-wider px-3 py-0.5 rounded-full shadow-sm flex items-center gap-1">
              <Star className="w-3 h-3 fill-current" /> Recommended
            </div>
            <div>
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-lg font-bold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                  <Zap className="w-5 h-5 fill-current" /> Pro Unlimited
                </h3>
              </div>
              <div className="mb-6">
                <span className="text-3xl font-extrabold text-slate-900 dark:text-slate-100">$9</span>
                <span className="text-xs text-slate-500 ml-1">/ month</span>
              </div>
              <ul className="space-y-3 text-sm text-slate-700 dark:text-slate-200 mb-8">
                <li className="flex items-center gap-2 font-medium">
                  <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span><strong>Unlimited</strong> Conversions & Edits</span>
                </li>
                <li className="flex items-center gap-2 font-medium">
                  <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Unlimited Gemini AI Summaries & Q&A</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Multi-Language PDF Translation</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Batch Processing & Zip Downloads</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="w-4 h-4 text-blue-600 dark:text-blue-400 shrink-0" />
                  <span>Priority Processing Speed</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => {
                alert('Pro upgrade simulation: Your account now has extended limits!');
                onClose();
              }}
              className="w-full py-2.5 px-4 bg-blue-600 hover:bg-blue-700 text-white rounded-xl font-semibold text-sm transition-colors shadow-md flex items-center justify-center gap-2"
            >
              <Zap className="w-4 h-4" /> Upgrade to Pro
            </button>
          </div>

        </div>

        {/* Footer Guarantee */}
        <div className="mt-6 pt-6 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-center gap-6 text-xs text-slate-500 dark:text-slate-400">
          <span className="flex items-center gap-1">
            <Shield className="w-3.5 h-3.5 text-emerald-500" /> 100% Secure SSL Processing
          </span>
          <span className="flex items-center gap-1">
            <Lock className="w-3.5 h-3.5 text-blue-500" /> Zero Storage Data Privacy
          </span>
        </div>

      </div>
    </div>
  );
}
