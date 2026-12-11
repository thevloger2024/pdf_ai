import React, { useRef, useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Upload, File as FileIcon, X, Check } from 'lucide-react';
import { clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';
import { toast } from 'react-hot-toast';
import { useLanguage } from '../contexts/LanguageContext';
import { useKeyboardShortcuts } from '../hooks/useKeyboardShortcuts';

export function FileUploader({ 
  onFileSelect, 
  onFilesSelect,
  multiple = false,
  accept = ".pdf",
  title = "Choose file",
  subtitle = "or drop files here"
}: { 
  onFileSelect?: (file: File) => void, 
  onFilesSelect?: (files: File[]) => void,
  multiple?: boolean,
  accept?: string,
  title?: string,
  subtitle?: string
}) {
  const [isDragging, setIsDragging] = useState(false);
  const { t } = useLanguage();
  const safeTitle = title === 'Choose file' ? t('upload.choose') : title;
  const safeSubtitle = subtitle === 'or drop files here' ? t('upload.drop') : subtitle;
  const [isGlobalDragging, setIsGlobalDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useKeyboardShortcuts({
    onOpen: () => {
      fileInputRef.current?.click();
    }
  });


  useEffect(() => {
    let dragCounter = 0;

    const handleWindowDragOver = (e: DragEvent) => {
      e.preventDefault();
    };

    const handleWindowDragEnter = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.types.includes('Files')) {
        dragCounter++;
        if (dragCounter === 1) {
          setIsGlobalDragging(true);
        }
      }
    };

    const handleWindowDragLeave = (e: DragEvent) => {
      e.preventDefault();
      if (e.dataTransfer?.types.includes('Files')) {
        dragCounter--;
        if (dragCounter === 0) {
          setIsGlobalDragging(false);
        }
      }
    };

    const handleWindowDrop = (e: DragEvent) => {
      e.preventDefault();
      dragCounter = 0;
      setIsGlobalDragging(false);
      setIsDragging(false);
      
      if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
        const rawFiles = Array.from(e.dataTransfer.files);
        const validFiles = rawFiles.filter(file => {
          const ext = file.name.split('.').pop()?.toLowerCase();
          return !accept || accept === '*' ||
            (file.type && accept.includes(file.type)) || 
            (ext && accept.includes('.' + ext)) ||
            (accept.includes('.pdf') && ext === 'pdf');
        });

        if (validFiles.length > 0) {
          if (onFilesSelect) {
            toast.success(`${validFiles.length} file(s) selected`);
            onFilesSelect(validFiles);
          } else if (onFileSelect) {
            toast.success(`File uploaded successfully: ${validFiles[0].name}`);
            onFileSelect(validFiles[0]);
          }
        } else {
          toast.error(`Invalid file type. Accepted formats: ${accept}`);
        }
      }
    };

    window.addEventListener('dragover', handleWindowDragOver);
    window.addEventListener('dragenter', handleWindowDragEnter);
    window.addEventListener('dragleave', handleWindowDragLeave);
    window.addEventListener('drop', handleWindowDrop);

    return () => {
      window.removeEventListener('dragover', handleWindowDragOver);
      window.removeEventListener('dragenter', handleWindowDragEnter);
      window.removeEventListener('dragleave', handleWindowDragLeave);
      window.removeEventListener('drop', handleWindowDrop);
    };
  }, [accept, onFileSelect, onFilesSelect, multiple]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      const files = Array.from(e.target.files);
      if (onFilesSelect) {
        toast.success(`${files.length} file(s) selected`);
        onFilesSelect(files);
      } else if (onFileSelect) {
        toast.success(`File uploaded successfully: ${files[0].name}`);
        onFileSelect(files[0]);
      }
    }
  };

  return (
    <>
      <div 
        className={twMerge(
          "w-full max-w-2xl mx-auto border-2 border-dashed rounded-3xl p-8 sm:p-12 transition-all duration-300 flex flex-col items-center justify-center text-center cursor-pointer relative overflow-hidden group",
          (isDragging || isGlobalDragging) 
            ? "border-blue-500 bg-blue-50/80 dark:bg-blue-900/30 scale-[1.02] ring-4 ring-blue-500/20 shadow-xl shadow-blue-500/10" 
            : "border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 hover:border-slate-400 dark:hover:border-slate-500"
        )}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current?.click()}
      >
        <input 
          type="file" 
          className="hidden" 
          ref={fileInputRef} 
          onChange={handleFileChange} 
          accept={accept}
          multiple={multiple}
        />
        
        <div className="w-16 h-16 bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400 rounded-full flex items-center justify-center mb-6 group-hover:scale-110 transition-transform">
          <Upload className="w-8 h-8" />
        </div>
        <h3 className="text-2xl font-bold text-slate-900 dark:text-slate-100 mb-2">{safeTitle}</h3>
        <p className="text-slate-500 dark:text-slate-400">{safeSubtitle}</p>
      </div>
    </>
  );
}
