import React, { useState, useEffect } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { File as FileIcon, Loader2 } from 'lucide-react';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// Ensure the worker is set up
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;

interface PdfThumbnailProps {
  file: File | Blob | string | null;
  width?: number;
  className?: string;
}

export function PdfThumbnail({ file, width = 60, className = '' }: PdfThumbnailProps) {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [isValidatedPdf, setIsValidatedPdf] = useState<boolean | null>(null);

  useEffect(() => {
    if (!file) {
      setIsValidatedPdf(false);
      return;
    }

    const checkPdf = async () => {
      if (!file) return;
      try {
        if (typeof file === 'string') {
          if (file.toLowerCase().endsWith('.pdf') || file.startsWith('data:application/pdf')) {
            setIsValidatedPdf(true);
          } else {
            setIsValidatedPdf(false);
          }
          return;
        }

        // Now file is strictly File | Blob (which are objects)
        if (typeof file === 'object' && file !== null) {
          if (file.size === 0) {
            setIsValidatedPdf(false);
            return;
          }
          
          if (file.type) {
            if (!file.type.toLowerCase().includes('pdf')) {
              setIsValidatedPdf(false);
              return;
            }
            if (file.type === 'application/pdf') {
              setIsValidatedPdf(true);
              return;
            }
          }

          if ('name' in file && typeof file.name === 'string') {
            if (!file.name.toLowerCase().endsWith('.pdf')) {
              setIsValidatedPdf(false);
              return;
            }
          }

          // Fallback: Check magic bytes for '%PDF-'
          const buffer = await file.slice(0, 5).arrayBuffer();
          const bytes = new Uint8Array(buffer);
          const header = String.fromCharCode(...bytes);
          if (header === '%PDF-') {
            setIsValidatedPdf(true);
          } else {
            setIsValidatedPdf(false);
          }
        }
      } catch (err) {
        console.error('Failed to validate PDF:', err);
        setIsValidatedPdf(false);
      }
    };

    checkPdf();
  }, [file]);

  if (!file || isValidatedPdf === false) {
    return (
      <div className={`flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded overflow-hidden ${className}`} style={{ width, height: width * 1.4 }}>
        <FileIcon className="text-slate-400 w-1/2 h-1/2" />
      </div>
    );
  }

  return (
    <div className={`relative flex items-center justify-center bg-slate-100 dark:bg-slate-800 rounded overflow-hidden ${className}`} style={{ width, height: width * 1.4 }}>
      {loading && !error && (
        <div className="absolute inset-0 flex items-center justify-center z-10">
          <Loader2 className="w-4 h-4 animate-spin text-slate-400" />
        </div>
      )}
      {error && (
        <div className="absolute inset-0 flex items-center justify-center z-10 bg-slate-100 dark:bg-slate-800">
          <FileIcon className="text-slate-400 w-1/2 h-1/2" />
        </div>
      )}
      <div className="opacity-0 transition-opacity duration-300" style={{ opacity: loading ? 0 : 1 }}>
        {isValidatedPdf === true && (
          <Document
            file={file}
            loading={null}
            onLoadSuccess={() => {}}
            onLoadError={() => {
              setError(true);
              setLoading(false);
            }}
            className="flex justify-center"
          >
            <Page
              pageNumber={1}
              width={width}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              onRenderSuccess={() => setLoading(false)}
              onRenderError={() => {
                setError(true);
                setLoading(false);
              }}
              className="shadow-sm bg-white"
            />
          </Document>
        )}
      </div>
    </div>
  );
}
