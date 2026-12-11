import React, { useState, useRef, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import {
  RefreshCw,
  FileText,
  Download,
  AlertCircle,
  AlertTriangle,
  Trash2,
  Archive,
  FolderArchive,
  Sliders,
  Eye,
  Plus,
  ChevronDown,
  X,
  Music,
  Video,
  Image as ImageIcon,
  Table,
  Code2,
  Presentation,
  Search,
  CheckCircle2,
} from 'lucide-react';
import { toast } from 'react-hot-toast';
import { FileUploader } from './FileUploader';
import { OutputPreviewModal, OutputPreviewData } from './OutputPreviewModal';
import { FormatSelectorModal } from './FormatSelectorModal';
import {
  convertUniversalFile,
  createZipArchive,
  DetectedFile,
  ConversionOptions,
} from '../lib/universalConverter';
import {
  FORMAT_BY_EXT,
  ServerCapabilities,
  detectFileFormatBySignature,
  fetchServerCapabilities,
  getConversionCompatibility,
  pickDefaultTargetForSource,
  recordRecentlyUsedFormat,
  UNIVERSAL_FORMAT_DIRECTORY,
} from '../lib/formatDirectory';
import { downloadFile } from '../lib/utils';
import { saveToHistory, saveRecentFileToLocalStorage } from '../lib/storage';
import { logActivity } from '../lib/firebase';
import { useProcessing } from '../contexts/ProcessingContext';
import { User } from '../types';

interface UniversalFileConverterPanelProps {
  user?: User | null;
  initialTargetFormat?: string;
  compactHeader?: boolean;
}

const INITIAL_CAPABILITIES: ServerCapabilities = {
  online: false,
  ffmpeg: false,
  imagemagick: false,
  libreoffice: false,
  audioTargets: [],
  videoTargets: [],
  imageTargets: [],
  checkedAt: 0,
};

export const UniversalFileConverterPanel: React.FC<UniversalFileConverterPanelProps> = ({
  user,
  initialTargetFormat = '',
  compactHeader = false,
}) => {
  const { startProcessing, updateProgress, finishProcessing } = useProcessing();
  const [capabilities, setCapabilities] = useState<ServerCapabilities>(INITIAL_CAPABILITIES);
  const [queue, setQueue] = useState<DetectedFile[]>([]);
  const [isDetecting, setIsDetecting] = useState(false);
  const [isConvertingAll, setIsConvertingAll] = useState(false);
  const [isCreatingZip, setIsCreatingZip] = useState(false);
  const [showAdvancedSettings, setShowAdvancedSettings] = useState(false);
  const [previewModalUrl, setPreviewModalUrl] = useState<string | null>(null);
  const [previewModalName, setPreviewModalName] = useState<string>('');
  const [activeOutputPreview, setActiveOutputPreview] = useState<OutputPreviewData | null>(null);
  const [selectorTarget, setSelectorTarget] = useState<
    | { mode: 'single'; itemId: string; sourceExt: string; selectedFormat: string; fileName: string }
    | { mode: 'bulk' }
    | { mode: 'browse' }
    | null
  >(null);

  const [compressionPreset, setCompressionPreset] = useState<'high' | 'balanced' | 'compact'>('balanced');
  const [options, setOptions] = useState<ConversionOptions>({
    quality: 0.85,
    maxWidth: undefined,
    rotation: 0,
    grayscale: false,
  });

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let mounted = true;
    fetchServerCapabilities().then(caps => {
      if (mounted) setCapabilities(caps);
    });
    return () => {
      mounted = false;
    };
  }, []);

  const handlePresetChange = (preset: 'high' | 'balanced' | 'compact') => {
    setCompressionPreset(preset);
    if (preset === 'high') setOptions(prev => ({ ...prev, quality: 0.95 }));
    else if (preset === 'balanced') setOptions(prev => ({ ...prev, quality: 0.85 }));
    else setOptions(prev => ({ ...prev, quality: 0.62 }));
  };

  const handleFilesAdded = async (files: File[]) => {
    if (!files || files.length === 0) return;
    setIsDetecting(true);

    try {
      const caps = capabilities.checkedAt > 0 ? capabilities : await fetchServerCapabilities();
      if (caps.checkedAt !== capabilities.checkedAt) setCapabilities(caps);

      const newItems: DetectedFile[] = [];
      let blockedCount = 0;

      for (const file of files) {
        const detection = await detectFileFormatBySignature(file);

        if (detection.isBlocked) {
          blockedCount++;
          toast.error(`${file.name}: ${detection.blockReason || 'File blocked.'}`);
          continue;
        }

        const detectedExt = detection.detectedExt;
        let chosenTarget = '';

        if (
          initialTargetFormat &&
          getConversionCompatibility(detectedExt, initialTargetFormat, caps).supported
        ) {
          chosenTarget = initialTargetFormat.toLowerCase();
        } else {
          chosenTarget = pickDefaultTargetForSource(detectedExt, caps);
        }

        let previewUrl: string | undefined;
        if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'bmp', 'svg'].includes(detectedExt)) {
          previewUrl = URL.createObjectURL(file);
        }

        const isUnsupportedSource = !chosenTarget;

        newItems.push({
          id: `${file.name}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          file,
          name: file.name,
          baseName: detection.baseName,
          ext: detectedExt,
          declaredExt: detection.declaredExt,
          size: file.size,
          category: detection.category,
          targetFormat: chosenTarget,
          status: detection.isEncryptedPdf || isUnsupportedSource ? 'error' : 'idle',
          progress: 0,
          progressStep: detection.isEncryptedPdf
            ? 'Encrypted PDF'
            : isUnsupportedSource
            ? 'Unsupported format'
            : 'Ready',
          previewUrl,
          detection,
          errorMessage: detection.isEncryptedPdf
            ? 'Password-protected PDF detected. Unlock this PDF before converting.'
            : isUnsupportedSource
            ? `No conversion engine is available for .${detectedExt.toUpperCase()} files.`
            : undefined,
        });
      }

      if (newItems.length > 0) {
        setQueue(prev => [...prev, ...newItems]);
        toast.success(`Added ${newItems.length} file${newItems.length > 1 ? 's' : ''} — formats verified by signature`);
      } else if (blockedCount === 0) {
        toast.error('No valid files could be queued.');
      }
    } finally {
      setIsDetecting(false);
    }
  };

  const handleFormatChange = (id: string, targetFormat: string) => {
    recordRecentlyUsedFormat(targetFormat);
    setQueue(prev =>
      prev.map(item =>
        item.id === id
          ? {
              ...item,
              targetFormat,
              status: item.detection?.isEncryptedPdf ? 'error' : 'idle',
              progress: 0,
              progressStep: 'Ready',
              resultBlob: undefined,
              resultUrl: undefined,
              resultName: undefined,
              errorMessage: item.detection?.isEncryptedPdf ? item.errorMessage : undefined,
            }
          : item
      )
    );
  };

  const handleBulkFormatApply = (targetFormat: string) => {
    recordRecentlyUsedFormat(targetFormat);
    let updatedCount = 0;
    let skippedCount = 0;

    setQueue(prev =>
      prev.map(item => {
        if (item.detection?.isEncryptedPdf) {
          skippedCount++;
          return item;
        }
        const compat = getConversionCompatibility(item.ext, targetFormat, capabilities);
        if (compat.supported) {
          updatedCount++;
          return {
            ...item,
            targetFormat,
            status: 'idle',
            progress: 0,
            progressStep: 'Ready',
            resultBlob: undefined,
            resultUrl: undefined,
            resultName: undefined,
            errorMessage: undefined,
          };
        }
        skippedCount++;
        return item;
      })
    );

    if (updatedCount > 0) {
      toast.success(
        `Set output to .${targetFormat.toUpperCase()} for ${updatedCount} compatible file${updatedCount > 1 ? 's' : ''}${
          skippedCount > 0 ? ` (${skippedCount} incompatible skipped)` : ''
        }`
      );
    } else {
      toast.error(`None of the queued files can be converted to .${targetFormat.toUpperCase()}.`);
    }
  };

  const handleRemove = (id: string) => {
    setQueue(prev => {
      const target = prev.find(q => q.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      if (target?.resultUrl) URL.revokeObjectURL(target.resultUrl);
      return prev.filter(q => q.id !== id);
    });
  };

  const handleClearAll = () => {
    queue.forEach(item => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    });
    setQueue([]);
    toast('Conversion queue cleared');
  };

  const convertQueueItem = async (item: DetectedFile): Promise<boolean> => {
    if (!item.targetFormat) {
      toast.error(`Select a compatible output format for ${item.name}`);
      return false;
    }

    if (item.detection?.isEncryptedPdf) {
      toast.error(`${item.name} is password-protected.`);
      return false;
    }

    const compat = getConversionCompatibility(item.ext, item.targetFormat, capabilities);
    if (!compat.supported) {
      setQueue(prev =>
        prev.map(q =>
          q.id === item.id
            ? { ...q, status: 'error', progress: 0, progressStep: 'Unavailable', errorMessage: compat.reason || 'Unsupported conversion' }
            : q
        )
      );
      toast.error(compat.reason || 'Unsupported conversion');
      return false;
    }

    recordRecentlyUsedFormat(item.targetFormat);

    startProcessing({
      tool: 'convert',
      title: `Converting ${item.name} → .${item.targetFormat.toUpperCase()}`,
      fileName: item.name,
      status: 'Initializing conversion...',
      progress: 10,
    });

    setQueue(prev =>
      prev.map(q =>
        q.id === item.id
          ? { ...q, status: 'converting', progress: 10, progressStep: 'Starting...', errorMessage: undefined }
          : q
      )
    );

    try {
      const result = await convertUniversalFile(
        item.file,
        item.targetFormat,
        (percent, step) => {
          updateProgress(percent, step);
          setQueue(prev => prev.map(q => (q.id === item.id ? { ...q, progress: percent, progressStep: step } : q)));
        },
        options,
        item.ext,
        capabilities
      );

      const url = URL.createObjectURL(result.blob);
      setQueue(prev =>
        prev.map(q =>
          q.id === item.id
            ? {
                ...q,
                status: 'success',
                progress: 100,
                progressStep: 'Converted',
                resultBlob: result.blob,
                resultUrl: url,
                resultName: result.fileName,
                engineUsed: result.engine,
              }
            : q
        )
      );

      finishProcessing('Conversion complete');
      await saveToHistory(result.fileName, result.blob, `universal_to_${item.targetFormat}`);
      saveRecentFileToLocalStorage(
        result.fileName,
        `Universal (${item.ext.toUpperCase()} → ${item.targetFormat.toUpperCase()})`,
        result.blob.size
      );

      if (user) {
        logActivity(user.uid, 'universal_convert', { from: item.ext, to: item.targetFormat });
      }
      return true;
    } catch (err: any) {
      finishProcessing('Conversion failed');
      const msg = err?.message || 'Conversion failed';
      setQueue(prev =>
        prev.map(q =>
          q.id === item.id
            ? { ...q, status: 'error', progress: 0, progressStep: 'Failed', errorMessage: msg }
            : q
        )
      );
      toast.error(`${item.name}: ${msg}`);
      return false;
    }
  };

  const handleConvertSingle = async (id: string) => {
    const item = queue.find(q => q.id === id);
    if (!item) return;
    const ok = await convertQueueItem(item);
    if (ok) {
      toast.success(`Converted ${item.name} to .${item.targetFormat.toUpperCase()}`);
    }
  };

  const handleConvertAll = async () => {
    const pending = queue.filter(q => q.status !== 'success' && q.targetFormat && !q.detection?.isEncryptedPdf);
    if (pending.length === 0) {
      toast('No pending compatible files to convert.');
      return;
    }

    setIsConvertingAll(true);
    let successCount = 0;
    let failCount = 0;

    for (const item of pending) {
      const ok = await convertQueueItem(item);
      if (ok) successCount++;
      else failCount++;
    }

    setIsConvertingAll(false);
    if (user && successCount > 0) {
      logActivity(user.uid, 'universal_batch_convert', { count: successCount });
    }
    if (successCount > 0 && failCount === 0) {
      toast.success(`Converted all ${successCount} file${successCount > 1 ? 's' : ''} successfully.`);
    } else if (successCount > 0) {
      toast(`Batch finished: ${successCount} converted, ${failCount} failed.`);
    }
  };

  const handleDownloadAllZip = async () => {
    const convertedItems = queue.filter(q => q.status === 'success' && q.resultBlob && q.resultName);
    if (convertedItems.length === 0) {
      toast.error('Convert at least one file before downloading a ZIP bundle.');
      return;
    }

    setIsCreatingZip(true);
    const toastId = toast.loading('Creating ZIP archive...');
    try {
      const zipBlob = await createZipArchive(
        convertedItems.map(item => ({ name: item.resultName!, blob: item.resultBlob! }))
      );
      const zipUrl = URL.createObjectURL(zipBlob);
      downloadFile(zipUrl, `pdfai_converted_${new Date().toISOString().slice(0, 10)}.zip`);
      setTimeout(() => URL.revokeObjectURL(zipUrl), 15000);
      toast.success(`Downloaded ${convertedItems.length} files as .ZIP`, { id: toastId });
    } catch {
      toast.error('Failed to generate ZIP archive', { id: toastId });
    } finally {
      setIsCreatingZip(false);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  const renderCategoryIcon = (category: string) => {
    switch (category) {
      case 'images':
        return <ImageIcon className="w-5 h-5 text-pink-600 dark:text-pink-400" />;
      case 'audio':
        return <Music className="w-5 h-5 text-violet-600 dark:text-violet-400" />;
      case 'video':
        return <Video className="w-5 h-5 text-rose-600 dark:text-rose-400" />;
      case 'spreadsheets':
        return <Table className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />;
      case 'presentations':
        return <Presentation className="w-5 h-5 text-amber-600 dark:text-amber-400" />;
      case 'archives':
        return <Archive className="w-5 h-5 text-slate-600 dark:text-slate-300" />;
      case 'data_dev':
        return <Code2 className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />;
      default:
        return <FileText className="w-5 h-5 text-blue-600 dark:text-blue-400" />;
    }
  };

  const convertedCount = queue.filter(q => q.status === 'success').length;
  const convertibleQueueCount = queue.filter(q => q.targetFormat && !q.detection?.isEncryptedPdf).length;
  const queuedExts = Array.from(new Set(queue.map(q => q.ext).filter(Boolean)));

  return (
    <section
      aria-label="Universal File Converter"
      className="bg-white dark:bg-slate-800/95 rounded-2xl border border-slate-200 dark:border-slate-700/80 shadow-sm overflow-hidden"
    >
      {/* Top Bar */}
      <div className="px-5 sm:px-7 py-5 border-b border-slate-100 dark:border-slate-700/80 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-start gap-3.5 min-w-0">
          <div className="w-11 h-11 rounded-xl bg-blue-600 text-white flex items-center justify-center shrink-0">
            <RefreshCw className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
              <h2 className={`${compactHeader ? 'text-xl sm:text-2xl' : 'text-2xl'} font-extrabold text-slate-900 dark:text-slate-100 tracking-tight`}>
                Universal File Converter
              </h2>
              <span className="text-xs font-mono tabular-nums text-slate-500 dark:text-slate-400">
                {UNIVERSAL_FORMAT_DIRECTORY.length} directory formats · 10 categories
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
              Upload one or multiple files. Formats are verified automatically by file signature—choose any compatible output and convert in batch.
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setSelectorTarget({ mode: 'browse' })}
          className="inline-flex items-center justify-center gap-2 px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
        >
          <Search className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
          <span>Browse Format Directory</span>
        </button>
      </div>

      {/* Main Content */}
      <div className="p-5 sm:p-7">
        {/* Upload Dropzone */}
        <FileUploader
          multiple={true}
          accept="*/*"
          title={isDetecting ? 'Inspecting file signatures...' : 'Drop files here or click to upload'}
          subtitle="Documents, Images, Audio, Video, Spreadsheets, Presentations, Data & Code, or ZIP archives"
          onFilesSelect={handleFilesAdded}
        />

        {/* Active Queue */}
        {queue.length > 0 && (
          <div className="mt-7 pt-6 border-t border-slate-100 dark:border-slate-700/80">
            {/* Queue Controls */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-slate-100 dark:border-slate-700/80">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-slate-100">Conversion Queue</h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                  <span>{queue.length} queued</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  <span>{convertedCount} converted</span>
                  {capabilities.online && (
                    <>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>
                        Engines: Browser
                        {capabilities.ffmpeg ? ' + FFmpeg' : ''}
                        {capabilities.imagemagick ? ' + ImageMagick' : ''}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setSelectorTarget({ mode: 'bulk' })}
                  disabled={isConvertingAll}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-700 border border-slate-200 dark:border-slate-600 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Convert All To...</span>
                  <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                </button>

                <button
                  type="button"
                  onClick={() => setShowAdvancedSettings(prev => !prev)}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-xl border transition-colors whitespace-nowrap shrink-0 ${
                    showAdvancedSettings
                      ? 'bg-blue-50 dark:bg-blue-950/40 text-blue-700 dark:text-blue-300 border-blue-200 dark:border-blue-800'
                      : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-600 hover:bg-slate-50 dark:hover:bg-slate-700'
                  }`}
                >
                  <Sliders className="w-3.5 h-3.5" />
                  <span>Quality & Settings</span>
                </button>

                <input
                  type="file"
                  ref={fileInputRef}
                  multiple
                  className="hidden"
                  onChange={e => {
                    if (e.target.files) handleFilesAdded(Array.from(e.target.files));
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isConvertingAll}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Files</span>
                </button>

                <button
                  type="button"
                  onClick={handleConvertAll}
                  disabled={isConvertingAll || convertibleQueueCount === 0}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isConvertingAll ? 'animate-spin' : ''}`} />
                  <span>{isConvertingAll ? 'Converting...' : `Convert All (${convertibleQueueCount})`}</span>
                </button>

                <button
                  type="button"
                  onClick={handleClearAll}
                  disabled={isConvertingAll}
                  className="p-2 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                  title="Clear queue"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Settings Drawer */}
            {showAdvancedSettings && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                    Image Quality Preset
                  </label>
                  <div className="flex rounded-lg border border-slate-200 dark:border-slate-600 p-0.5 bg-white dark:bg-slate-800">
                    {(['high', 'balanced', 'compact'] as const).map(preset => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => handlePresetChange(preset)}
                        className={`flex-1 py-1 rounded text-center font-medium capitalize transition-colors ${
                          compressionPreset === preset ? 'bg-blue-600 text-white' : 'text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                    Max Width (Images)
                  </label>
                  <select
                    value={options.maxWidth || ''}
                    onChange={e =>
                      setOptions(prev => ({ ...prev, maxWidth: e.target.value ? Number(e.target.value) : undefined }))
                    }
                    className="w-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-600 rounded-lg px-2.5 py-1.5 text-slate-800 dark:text-slate-200 outline-none"
                  >
                    <option value="">Original dimensions</option>
                    <option value="1920">1920px (Full HD)</option>
                    <option value="1280">1280px (HD)</option>
                    <option value="800">800px (Web)</option>
                  </select>
                </div>

                <div>
                  <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">
                    Rotation (Images)
                  </label>
                  <div className="flex items-center gap-1">
                    {[0, 90, 180, 270].map(deg => (
                      <button
                        key={deg}
                        type="button"
                        onClick={() => setOptions(prev => ({ ...prev, rotation: deg }))}
                        className={`flex-1 py-1 rounded border text-center font-mono tabular-nums font-medium transition-colors ${
                          options.rotation === deg
                            ? 'bg-blue-600 text-white border-blue-600'
                            : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-600'
                        }`}
                      >
                        {deg}°
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col justify-center">
                  <label className="font-semibold text-slate-700 dark:text-slate-200 block mb-1.5">Color Filter</label>
                  <label className="flex items-center gap-2 cursor-pointer pt-0.5">
                    <input
                      type="checkbox"
                      checked={!!options.grayscale}
                      onChange={e => setOptions(prev => ({ ...prev, grayscale: e.target.checked }))}
                      className="rounded border-slate-300 text-blue-600 focus:ring-blue-500 w-4 h-4 cursor-pointer"
                    />
                    <span className="text-slate-700 dark:text-slate-300">Grayscale output</span>
                  </label>
                </div>
              </div>
            )}

            {/* Batch ZIP Download Banner */}
            {convertedCount > 0 && (
              <div className="mt-5 p-4 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-slate-900 dark:text-slate-100">
                      {convertedCount} file{convertedCount > 1 ? 's' : ''} converted and verified
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Preview or download individual files below, or export everything in a single ZIP archive.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleDownloadAllZip}
                  disabled={isCreatingZip}
                  className="inline-flex items-center justify-center gap-2 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0"
                >
                  <FolderArchive className="w-4 h-4" />
                  <span>{isCreatingZip ? 'Packaging ZIP...' : `Download All (${convertedCount}) as .ZIP`}</span>
                </button>
              </div>
            )}

            {/* File Rows */}
            <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-700/70">
              {queue.map(item => {
                const targetEntry = item.targetFormat ? FORMAT_BY_EXT[item.targetFormat] : undefined;
                return (
                  <div
                    key={item.id}
                    className="py-3.5 px-2 flex flex-col lg:flex-row lg:items-center justify-between gap-3.5 hover:bg-slate-50/70 dark:hover:bg-slate-700/20 rounded-xl transition-colors"
                  >
                    {/* Left: Thumbnail + File Metadata */}
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      {item.previewUrl ? (
                        <button
                          type="button"
                          onClick={() => {
                            setPreviewModalUrl(item.previewUrl!);
                            setPreviewModalName(item.name);
                          }}
                          className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-slate-200 dark:border-slate-600 relative group bg-slate-100 dark:bg-slate-700"
                          title="Inspect source image"
                        >
                          <img src={item.previewUrl} alt={item.name} className="w-full h-full object-cover" />
                          <span className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-white">
                            <Eye className="w-4 h-4" />
                          </span>
                        </button>
                      ) : (
                        <div className="w-11 h-11 rounded-xl bg-slate-100 dark:bg-slate-700/80 flex items-center justify-center shrink-0 border border-slate-200 dark:border-slate-600">
                          {renderCategoryIcon(item.category)}
                        </div>
                      )}

                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate" title={item.name}>
                            {item.name}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5 font-mono tabular-nums">
                          <span className="uppercase font-semibold text-slate-700 dark:text-slate-200">
                            .{item.ext || 'FILE'}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{formatSize(item.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span
                            className={
                              item.status === 'success'
                                ? 'text-emerald-600 dark:text-emerald-400 font-semibold'
                                : item.status === 'error'
                                ? 'text-rose-600 dark:text-rose-400 font-semibold'
                                : 'text-slate-600 dark:text-slate-300'
                            }
                          >
                            {item.status === 'converting'
                              ? item.progressStep
                              : item.status === 'success'
                              ? `Converted (${formatSize(item.resultBlob?.size || 0)})`
                              : item.status === 'error'
                              ? item.progressStep
                              : 'Ready'}
                          </span>
                        </div>

                        {item.detection?.mismatch && item.detection.mismatchNote && (
                          <p className="text-[11px] text-amber-700 dark:text-amber-400 mt-1 flex items-center gap-1">
                            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                            <span>{item.detection.mismatchNote}</span>
                          </p>
                        )}

                        {item.status === 'converting' && (
                          <div className="w-full max-w-xs h-1.5 bg-slate-100 dark:bg-slate-700 rounded-full mt-2 overflow-hidden">
                            <div
                              className="h-full bg-blue-600 transition-all duration-300"
                              style={{ width: `${item.progress}%` }}
                            />
                          </div>
                        )}

                        {item.status === 'error' && item.errorMessage && (
                          <p className="text-xs text-rose-600 dark:text-rose-400 mt-1 flex items-center gap-1">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                            <span>{item.errorMessage}</span>
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Right: Format Picker + Actions */}
                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        disabled={item.status === 'converting' || item.detection?.isEncryptedPdf}
                        onClick={() =>
                          setSelectorTarget({
                            mode: 'single',
                            itemId: item.id,
                            sourceExt: item.ext,
                            selectedFormat: item.targetFormat,
                            fileName: item.name,
                          })
                        }
                        className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-600 bg-slate-50 dark:bg-slate-900/60 hover:border-blue-400 text-xs font-semibold text-slate-800 dark:text-slate-100 transition-colors disabled:opacity-50 whitespace-nowrap"
                        title="Open searchable format directory"
                      >
                        <span className="text-slate-400 font-normal">To</span>
                        <span className="font-mono uppercase text-blue-600 dark:text-blue-400">
                          {item.targetFormat ? `.${item.targetFormat}` : 'Choose'}
                        </span>
                        {targetEntry && (
                          <span className="hidden xl:inline text-slate-500 dark:text-slate-400 font-normal max-w-[120px] truncate">
                            {targetEntry.name}
                          </span>
                        )}
                        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                      </button>

                      {item.status !== 'success' && (
                        <button
                          type="button"
                          onClick={() => handleConvertSingle(item.id)}
                          disabled={item.status === 'converting' || !item.targetFormat || item.detection?.isEncryptedPdf}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-700 dark:text-blue-300 bg-blue-50 dark:bg-blue-950/50 hover:bg-blue-100 dark:hover:bg-blue-900/60 disabled:opacity-50 rounded-xl transition-colors whitespace-nowrap"
                        >
                          <RefreshCw className={`w-3.5 h-3.5 ${item.status === 'converting' ? 'animate-spin' : ''}`} />
                          <span>{item.status === 'converting' ? 'Converting...' : 'Convert'}</span>
                        </button>
                      )}

                      {item.status === 'success' && item.resultBlob && item.resultName && item.resultUrl && (
                        <>
                          <button
                            type="button"
                            onClick={() =>
                              setActiveOutputPreview({
                                file: item.resultBlob!,
                                fileName: item.resultName!,
                                originalFile: item.file,
                                originalName: item.name,
                                toolName: `Universal Converter (.${item.ext.toUpperCase()} → .${item.targetFormat.toUpperCase()})`,
                              })
                            }
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-pink-700 dark:text-pink-300 bg-pink-50 dark:bg-pink-950/40 hover:bg-pink-100 dark:hover:bg-pink-900/50 border border-pink-200 dark:border-pink-800 rounded-xl transition-colors whitespace-nowrap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadFile(item.resultUrl!, item.resultName!)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-xl transition-colors whitespace-nowrap"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                        </>
                      )}

                      <button
                        type="button"
                        onClick={() => handleRemove(item.id)}
                        disabled={item.status === 'converting'}
                        className="p-1.5 text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
                        title="Remove file"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Format Directory Selector Modal */}
      <FormatSelectorModal
        isOpen={Boolean(selectorTarget)}
        onClose={() => setSelectorTarget(null)}
        capabilities={capabilities}
        mode={selectorTarget?.mode === 'bulk' ? 'bulk' : 'single'}
        fileName={selectorTarget?.mode === 'single' ? selectorTarget.fileName : undefined}
        selectedFormat={selectorTarget?.mode === 'single' ? selectorTarget.selectedFormat : undefined}
        sourceExts={
          selectorTarget?.mode === 'single'
            ? [selectorTarget.sourceExt]
            : selectorTarget?.mode === 'bulk'
            ? queuedExts
            : queuedExts
        }
        onSelect={ext => {
          if (selectorTarget?.mode === 'single') {
            handleFormatChange(selectorTarget.itemId, ext);
          } else if (selectorTarget?.mode === 'bulk') {
            handleBulkFormatApply(ext);
          }
        }}
      />

      {/* Source Thumbnail Modal */}
      <AnimatePresence>
        {previewModalUrl && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm"
            onClick={() => setPreviewModalUrl(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              onClick={e => e.stopPropagation()}
              className="bg-white dark:bg-slate-900 rounded-2xl max-w-2xl w-full p-4 overflow-hidden shadow-2xl border border-slate-200 dark:border-slate-800"
            >
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                <span className="font-semibold text-sm text-slate-900 dark:text-slate-100 truncate">
                  {previewModalName}
                </span>
                <button
                  type="button"
                  onClick={() => setPreviewModalUrl(null)}
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              <div className="mt-4 flex items-center justify-center bg-slate-50 dark:bg-slate-950 rounded-xl p-4 max-h-[70vh] overflow-auto">
                <img src={previewModalUrl} alt={previewModalName} className="max-w-full max-h-[60vh] object-contain rounded-lg" />
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Real Output Preview Modal */}
      <OutputPreviewModal
        isOpen={Boolean(activeOutputPreview)}
        onClose={() => setActiveOutputPreview(null)}
        data={activeOutputPreview}
      />
    </section>
  );
};
