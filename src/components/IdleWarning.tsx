import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { AlertCircle, X, ShieldAlert } from 'lucide-react';

const IDLE_TIMEOUT_MS = 15 * 60 * 1000; // 15 minutes
// const IDLE_TIMEOUT_MS = 5 * 1000; // 5 seconds for testing? No, stick to 15 mins. Wait, I should make it 15 mins.

export function IdleWarning() {
  const [isIdle, setIsIdle] = useState(false);
  const lastActivity = useRef(Date.now());
  const intervalRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    const handleActivity = () => {
      lastActivity.current = Date.now();
      if (isIdle) {
        setIsIdle(false);
      }
    };

    const events = [
      'mousemove', 'keydown', 'wheel', 'DOMMouseScroll', 'mouseWheel',
      'mousedown', 'touchstart', 'touchmove', 'MSPointerDown', 'MSPointerMove'
    ];

    events.forEach(event => {
      window.addEventListener(event, handleActivity, { passive: true });
    });

    intervalRef.current = setInterval(() => {
      if (Date.now() - lastActivity.current > IDLE_TIMEOUT_MS) {
        setIsIdle(true);
      }
    }, 10000); // Check every 10 seconds

    return () => {
      events.forEach(event => {
        window.removeEventListener(event, handleActivity);
      });
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
      }
    };
  }, [isIdle]);

  return (
    <AnimatePresence>
      {isIdle && (
        <motion.div
          initial={{ opacity: 0, y: 50, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 50, scale: 0.95 }}
          className="fixed bottom-4 left-1/2 -translate-x-1/2 z-[100] px-4 w-full max-w-md"
        >
          <div className="bg-white dark:bg-slate-800 rounded-xl shadow-2xl border border-amber-200 dark:border-amber-900/50 p-4 sm:p-5 flex items-start gap-4">
            <div className="bg-amber-100 dark:bg-amber-900/30 text-amber-600 dark:text-amber-500 p-2 rounded-lg shrink-0">
              <ShieldAlert className="w-6 h-6" />
            </div>
            <div className="flex-1">
              <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
                Are you still there?
              </h3>
              <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                You've been inactive for a while. If you have unsaved files or changes, please save them before your browser clears the session memory.
              </p>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={() => {
                    lastActivity.current = Date.now();
                    setIsIdle(false);
                  }}
                  className="bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-medium transition-colors"
                >
                  I'm still here
                </button>
              </div>
            </div>
            <button
              onClick={() => setIsIdle(false)}
              className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-300 p-1 rounded-full transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
