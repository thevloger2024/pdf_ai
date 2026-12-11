import React, { useRef, useState, useEffect } from 'react';
import { PenTool, Type, Upload, Trash2 } from 'lucide-react';

interface SignaturePadProps {
  onSignatureChange: (pngBytes: Uint8Array | null, previewUrl: string | null) => void;
}

export const SignaturePad: React.FC<SignaturePadProps> = ({ onSignatureChange }) => {
  const [mode, setMode] = useState<'draw' | 'type' | 'upload'>('type');
  const [typedName, setTypedName] = useState('A. Sharma');
  const [inkColor, setInkColor] = useState('#0f172a');
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);

  const exportCanvasToParent = (canvas: HTMLCanvasElement) => {
    canvas.toBlob(async blob => {
      if (!blob) return;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      onSignatureChange(bytes, canvas.toDataURL('image/png'));
    }, 'image/png');
  };

  // Render typed signature whenever text or ink color changes in 'type' mode
  useEffect(() => {
    if (mode !== 'type') return;
    const c = document.createElement('canvas');
    c.width = 480;
    c.height = 140;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    if (!typedName.trim()) {
      onSignatureChange(null, null);
      return;
    }
    ctx.fillStyle = inkColor;
    ctx.font = 'italic 54px Georgia, "Times New Roman", serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(typedName.trim(), c.width / 2, c.height / 2);
    exportCanvasToParent(c);
  }, [mode, typedName, inkColor]);

  const getPointerPos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const scaleX = e.currentTarget.width / rect.width;
    const scaleY = e.currentTarget.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d')!;
    const pos = getPointerPos(e);
    ctx.strokeStyle = inkColor;
    ctx.lineWidth = 3.2;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    setIsDrawing(true);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d')!;
    const pos = getPointerPos(e);
    ctx.lineTo(pos.x, pos.y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawing || !canvasRef.current) return;
    setIsDrawing(false);
    exportCanvasToParent(canvasRef.current);
  };

  const clearDraw = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d')!;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    onSignatureChange(null, null);
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = Math.min(600, img.width);
      c.height = Math.round((c.width / img.width) * img.height);
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0, c.width, c.height);
      exportCanvasToParent(c);
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setMode('type')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'type'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Type className="w-3.5 h-3.5" /> Type
          </button>
          <button
            type="button"
            onClick={() => setMode('draw')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'draw'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <PenTool className="w-3.5 h-3.5" /> Draw
          </button>
          <button
            type="button"
            onClick={() => setMode('upload')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md flex items-center gap-1.5 transition-colors whitespace-nowrap ${
              mode === 'upload'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
            }`}
          >
            <Upload className="w-3.5 h-3.5" /> Upload
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          {['#0f172a', '#1d4ed8', '#991b1b'].map(col => (
            <button
              key={col}
              type="button"
              onClick={() => setInkColor(col)}
              aria-label={`Select signature ink ${col}`}
              className={`w-6 h-6 rounded-full border-2 transition-transform ${
                inkColor === col ? 'border-blue-500 scale-110' : 'border-slate-300 dark:border-slate-600'
              }`}
              style={{ backgroundColor: col }}
            />
          ))}
        </div>
      </div>

      {mode === 'type' && (
        <div className="space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Signature Name
            <input
              type="text"
              value={typedName}
              onChange={e => setTypedName(e.target.value)}
              placeholder="Type your full name..."
              className="mt-1 w-full px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
            />
          </label>
          <div className="h-24 rounded-lg border border-slate-200 dark:border-slate-700 bg-white flex items-center justify-center px-4">
            <span
              className="text-3xl italic select-none truncate"
              style={{ fontFamily: 'Georgia, "Times New Roman", serif', color: inkColor }}
            >
              {typedName || 'Signature preview'}
            </span>
          </div>
        </div>
      )}

      {mode === 'draw' && (
        <div className="space-y-2">
          <div className="relative rounded-lg border border-slate-200 dark:border-slate-700 bg-white overflow-hidden">
            <canvas
              ref={canvasRef}
              width={480}
              height={150}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              className="w-full h-36 touch-none cursor-crosshair block"
            />
            <button
              type="button"
              onClick={clearDraw}
              aria-label="Clear drawn signature"
              className="absolute top-2 right-2 px-2 py-1 text-xs rounded-md bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" /> Clear
            </button>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Draw with mouse, stylus, or finger inside the box above.
          </p>
        </div>
      )}

      {mode === 'upload' && (
        <div className="p-4 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/40 text-center">
          <input
            type="file"
            accept="image/png,image/jpeg,image/webp"
            onChange={handleImageUpload}
            className="block w-full text-xs text-slate-600 dark:text-slate-300 file:mr-3 file:py-1.5 file:px-3 file:rounded-lg file:border-0 file:bg-blue-600 file:text-white file:text-xs file:font-medium cursor-pointer"
          />
          <p className="text-xs text-slate-500 mt-2">Upload a transparent PNG or scan of your signature.</p>
        </div>
      )}
    </div>
  );
};
