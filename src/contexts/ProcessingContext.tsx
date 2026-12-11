import React, { createContext, useContext, useState, useCallback, useEffect, useRef } from 'react';

export type ToolProcessingType = 
  | 'compress' 
  | 'merge' 
  | 'convert' 
  | 'split' 
  | 'chunk' 
  | 'watermark' 
  | 'edit' 
  | 'general';

export interface StartProcessingOptions {
  tool: ToolProcessingType;
  title: string;
  fileName?: string;
  status?: string;
  progress?: number;
  cancellable?: boolean;
  onCancel?: () => void;
}

export interface ProcessingState {
  isActive: boolean;
  isComplete: boolean;
  tool: ToolProcessingType;
  title: string;
  fileName?: string;
  status: string;
  progress: number; // 0 - 100
  startTime: number;
  cancellable: boolean;
  onCancel?: () => void;
}

interface ProcessingContextType {
  state: ProcessingState;
  startProcessing: (options: StartProcessingOptions) => void;
  updateProgress: (progress: number, status?: string) => void;
  finishProcessing: (completionMessage?: string) => void;
  resetProcessing: () => void;
  cancelProcessing: () => void;
}

const initialState: ProcessingState = {
  isActive: false,
  isComplete: false,
  tool: 'general',
  title: '',
  fileName: undefined,
  status: '',
  progress: 0,
  startTime: 0,
  cancellable: false,
  onCancel: undefined,
};

const ProcessingContext = createContext<ProcessingContextType | undefined>(undefined);

export const ProcessingProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ProcessingState>(initialState);
  const completionTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Clear timeout on unmount
  useEffect(() => {
    return () => {
      if (completionTimeoutRef.current) {
        clearTimeout(completionTimeoutRef.current);
      }
    };
  }, []);

  const startProcessing = useCallback((options: StartProcessingOptions) => {
    if (completionTimeoutRef.current) {
      clearTimeout(completionTimeoutRef.current);
      completionTimeoutRef.current = null;
    }

    setState({
      isActive: true,
      isComplete: false,
      tool: options.tool,
      title: options.title,
      fileName: options.fileName,
      status: options.status || 'Starting process...',
      progress: Math.max(0, Math.min(100, options.progress ?? 0)),
      startTime: Date.now(),
      cancellable: !!options.cancellable,
      onCancel: options.onCancel,
    });
  }, []);

  const updateProgress = useCallback((progress: number, status?: string) => {
    setState((prev) => {
      if (!prev.isActive && !prev.isComplete) return prev;
      const clamped = Math.max(0, Math.min(100, progress));
      return {
        ...prev,
        progress: clamped,
        status: status !== undefined ? status : prev.status,
      };
    });
  }, []);

  const finishProcessing = useCallback((completionMessage?: string) => {
    setState((prev) => ({
      ...prev,
      progress: 100,
      isComplete: true,
      status: completionMessage || 'Complete!',
    }));

    if (completionTimeoutRef.current) {
      clearTimeout(completionTimeoutRef.current);
    }

    completionTimeoutRef.current = setTimeout(() => {
      setState(initialState);
      completionTimeoutRef.current = null;
    }, 2400);
  }, []);

  const resetProcessing = useCallback(() => {
    if (completionTimeoutRef.current) {
      clearTimeout(completionTimeoutRef.current);
      completionTimeoutRef.current = null;
    }
    setState(initialState);
  }, []);

  const cancelProcessing = useCallback(() => {
    if (state.onCancel) {
      state.onCancel();
    }
    resetProcessing();
  }, [state, resetProcessing]);

  // Global event listener for events dispatched outside React component trees
  useEffect(() => {
    const handleCustomProgress = (event: Event) => {
      const e = event as CustomEvent<{
        action: 'start' | 'update' | 'finish' | 'reset';
        options?: StartProcessingOptions;
        progress?: number;
        status?: string;
        message?: string;
      }>;

      if (!e.detail) return;
      const { action, options, progress, status, message } = e.detail;

      if (action === 'start' && options) {
        startProcessing(options);
      } else if (action === 'update' && progress !== undefined) {
        updateProgress(progress, status);
      } else if (action === 'finish') {
        finishProcessing(message);
      } else if (action === 'reset') {
        resetProcessing();
      }
    };

    window.addEventListener('app-global-progress', handleCustomProgress);
    return () => {
      window.removeEventListener('app-global-progress', handleCustomProgress);
    };
  }, [startProcessing, updateProgress, finishProcessing, resetProcessing]);

  return (
    <ProcessingContext.Provider
      value={{
        state,
        startProcessing,
        updateProgress,
        finishProcessing,
        resetProcessing,
        cancelProcessing,
      }}
    >
      {children}
    </ProcessingContext.Provider>
  );
};

export const useProcessing = () => {
  const context = useContext(ProcessingContext);
  if (!context) {
    throw new Error('useProcessing must be used within a ProcessingProvider');
  }
  return context;
};

/**
 * Checks if a file conversion pair requires server-side processing (e.g., DOCX/DOC to PDF)
 */
export function isServerSideConversionRequired(sourceExt: string, targetExt: string): boolean {
  const src = (sourceExt || '').toLowerCase();
  const tgt = (targetExt || '').toLowerCase();
  return (src === 'docx' || src === 'doc') && tgt === 'pdf';
}

/**
 * Executes server-side conversion via the /api/convert/libreoffice endpoint
 */
export async function convertViaServerApi(
  file: File,
  targetFormat: string,
  onProgress?: (progress: number, step: string) => void
): Promise<{ blob: Blob; fileName: string; mime: string }> {
  onProgress?.(15, 'Preparing document for server conversion...');
  const arrayBuffer = await file.arrayBuffer();
  
  let binary = '';
  const bytes = new Uint8Array(arrayBuffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  const fileData = btoa(binary);

  onProgress?.(35, 'Transmitting to /api/convert endpoint...');
  const response = await fetch('/api/convert/libreoffice', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileData, filename: file.name }),
  });

  if (!response.ok) {
    let errMsg = 'Server-side conversion failed';
    try {
      const errJson = await response.json();
      errMsg = errJson.details || errJson.error || errMsg;
    } catch {}
    throw new Error(errMsg);
  }

  onProgress?.(75, 'Processing server-returned PDF blob...');
  const json = await response.json();

  if (json.success && json.pdfBase64) {
    const pdfBinaryStr = atob(json.pdfBase64);
    const pdfBytes = new Uint8Array(pdfBinaryStr.length);
    for (let i = 0; i < pdfBinaryStr.length; i++) {
      pdfBytes[i] = pdfBinaryStr.charCodeAt(i);
    }
    const blob = new Blob([pdfBytes.buffer], { type: 'application/pdf' });
    const baseName = file.name.replace(/\.[^.]+$/i, '');
    onProgress?.(100, 'Server conversion finished!');
    return {
      blob,
      fileName: `${baseName}.pdf`,
      mime: 'application/pdf',
    };
  } else {
    throw new Error(json.details || json.message || 'Server returned invalid conversion result');
  }
}

// Global helper dispatchers for non-hook call sites
export const dispatchGlobalProgressStart = (options: StartProcessingOptions) => {
  window.dispatchEvent(new CustomEvent('app-global-progress', {
    detail: { action: 'start', options },
  }));
};

export const dispatchGlobalProgressUpdate = (progress: number, status?: string) => {
  window.dispatchEvent(new CustomEvent('app-global-progress', {
    detail: { action: 'update', progress, status },
  }));
};

export const dispatchGlobalProgressFinish = (message?: string) => {
  window.dispatchEvent(new CustomEvent('app-global-progress', {
    detail: { action: 'finish', message },
  }));
};

export const dispatchGlobalProgressReset = () => {
  window.dispatchEvent(new CustomEvent('app-global-progress', {
    detail: { action: 'reset' },
  }));
};
