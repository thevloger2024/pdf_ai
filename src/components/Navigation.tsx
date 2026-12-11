import React, { useState, useRef, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'motion/react';
import { ChevronDown, LayoutGrid } from 'lucide-react';
import { SEJDA_CATEGORIES, SEJDA_TOOLS, SejdaCategoryId } from '../lib/sejdaToolsCatalog';

const MEGA_MENU_GROUPS: SejdaCategoryId[] = [
  'merge',
  'split',
  'edit_sign',
  'compress_scanned',
  'security',
  'page_layout',
  'convert_from',
  'convert_to',
];

export function DesktopNavigation() {
  const [megaOpen, setMegaOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();

  useEffect(() => {
    setMegaOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!megaOpen) return;
    const handleOutsideClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setMegaOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMegaOpen(false);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [megaOpen]);

  return (
    <nav aria-label="Primary navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600 dark:text-slate-300">
      {/* All Tools Mega-Menu (Sejda-style complete directory) */}
      <div ref={containerRef} className="relative">
        <button
          type="button"
          aria-expanded={megaOpen}
          onClick={() => setMegaOpen(prev => !prev)}
          className={`flex items-center gap-1.5 py-2 hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0 ${
            megaOpen ? 'text-blue-600 dark:text-blue-400' : ''
          }`}
        >
          <LayoutGrid className="w-4 h-4" />
          <span>All PDF Tools</span>
          <ChevronDown className={`w-3.5 h-3.5 transition-transform ${megaOpen ? 'rotate-180' : ''}`} />
        </button>

        <AnimatePresence>
          {megaOpen && (
            <motion.div
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 6 }}
              transition={{ duration: 0.14 }}
              className="fixed left-1/2 -translate-x-1/2 top-16 w-[min(1160px,96vw)] bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl rounded-2xl p-6 z-50 max-h-[80vh] overflow-y-auto"
            >
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
                {MEGA_MENU_GROUPS.map(catId => {
                  const cat = SEJDA_CATEGORIES.find(c => c.id === catId);
                  const tools = SEJDA_TOOLS.filter(t => t.category === catId);
                  if (!cat || tools.length === 0) return null;

                  return (
                    <div key={catId} className="space-y-2">
                      <div className="text-xs font-bold text-slate-900 dark:text-slate-100 pb-1.5 border-b border-slate-100 dark:border-slate-800">
                        {cat.label}
                      </div>
                      <ul className="space-y-1">
                        {tools.map(tool => {
                          const Icon = tool.icon;
                          return (
                            <li key={tool.id}>
                              <Link
                                to={tool.route}
                                onClick={() => setMegaOpen(false)}
                                className="flex items-center gap-2 px-2 py-1.5 rounded-lg text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 hover:text-blue-600 dark:hover:text-blue-400 transition-colors"
                              >
                                <Icon className={`w-3.5 h-3.5 shrink-0 ${tool.color}`} />
                                <span className="truncate">{tool.shortName}</span>
                              </Link>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <Link
        to="/compress"
        className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
      >
        Compress
      </Link>
      <Link
        to="/pdf-tool/edit-pdf"
        className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
      >
        Edit
      </Link>
      <Link
        to="/pdf-tool/sign-pdf"
        className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
      >
        Fill &amp; Sign
      </Link>
      <Link
        to="/merge-pdfs"
        className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
      >
        Merge
      </Link>
      <Link
        to="/universal-converter"
        className="hover:text-blue-600 dark:hover:text-blue-400 transition-colors whitespace-nowrap shrink-0"
      >
        Convert
      </Link>
    </nav>
  );
}
