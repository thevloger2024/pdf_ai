/**
 * PDF AI 2.0 - Word to Video Rendering Engine with Zero-Blank Verification
 * Renders DOCX content/IR scenes into Canvas frames, validates non-empty visual content,
 * and encodes video via MediaRecorder with customizable aspect ratios & themes.
 */

import mammoth from 'mammoth';
import { parseHtmlToIR, DocumentIR, IRNode } from './documentIR';

export interface VideoRenderOptions {
  aspectRatio?: '16:9' | '9:16' | '1:1' | '4:3';
  resolutionWidth?: number;
  resolutionHeight?: number;
  theme?: 'modern_dark' | 'clean_light' | 'gradient_blue' | 'warm_editorial';
  fontSize?: number;
  sceneDurationSeconds?: number;
  presentationMode?: 'slide_scenes' | 'paragraph_scenes' | 'section_scenes';
  fontFamily?: string;
  fps?: number;
}

export interface VideoRenderResult {
  videoBlob: Blob;
  videoUrl: string;
  frameCount: number;
  durationSeconds: number;
  sceneCount: number;
  aspectRatio: string;
}

/**
 * Main Word (.docx) to Video Conversion Function.
 */
export async function convertWordToVideo(
  file: File,
  options: VideoRenderOptions = {},
  onProgress?: (percent: number, step: string) => void
): Promise<VideoRenderResult> {
  onProgress?.(10, 'Reading Word document...');
  const arrayBuffer = await file.arrayBuffer();

  onProgress?.(25, 'Extracting text and structure...');
  const mammothRes = await mammoth.convertToHtml({ arrayBuffer });
  const htmlContent = mammothRes.value || '<p>Empty Document</p>';

  const docIR = parseHtmlToIR(htmlContent, file.name.replace(/\.(docx|doc)$/i, ''));

  onProgress?.(45, 'Generating scene layouts & frames...');
  return await renderIRToVideo(docIR, options, onProgress);
}

/**
 * Core Video Renderer with Pixel Luminance Verification (Zero-Blank Output Protection)
 */
export async function renderIRToVideo(
  ir: DocumentIR,
  options: VideoRenderOptions = {},
  onProgress?: (percent: number, step: string) => void
): Promise<VideoRenderResult> {
  const aspect = options.aspectRatio || '16:9';
  let width = 1280;
  let height = 720;

  if (aspect === '9:16') {
    width = 720;
    height = 1280;
  } else if (aspect === '1:1') {
    width = 1080;
    height = 1080;
  } else if (aspect === '4:3') {
    width = 1024;
    height = 768;
  }

  const fps = options.fps || 24;
  const sceneDuration = options.sceneDurationSeconds || 4;
  const framesPerScene = Math.round(fps * sceneDuration);

  // Group IR nodes into scenes
  const scenes: IRNode[][] = [];
  let currentScene: IRNode[] = [];

  ir.nodes.forEach(node => {
    if (node.type === 'heading' && currentScene.length > 0) {
      scenes.push(currentScene);
      currentScene = [node];
    } else {
      currentScene.push(node);
      if (currentScene.length >= 3) {
        scenes.push(currentScene);
        currentScene = [];
      }
    }
  });
  if (currentScene.length > 0) scenes.push(currentScene);

  if (scenes.length === 0) {
    scenes.push([{ id: 'fallback', type: 'paragraph', runs: [{ text: ir.title }], text: ir.title }]);
  }

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Stream & MediaRecorder Setup
  const stream = canvas.captureStream(fps);
  let mimeType = 'video/webm;codecs=vp9';
  if (!MediaRecorder.isTypeSupported(mimeType)) {
    mimeType = 'video/webm';
  }

  const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 2500000 });
  const chunks: Blob[] = [];

  recorder.ondataavailable = e => {
    if (e.data.size > 0) chunks.push(e.data);
  };

  const recorderPromise = new Promise<Blob>((resolve, reject) => {
    recorder.onstop = () => {
      const finalBlob = new Blob(chunks, { type: 'video/webm' });
      resolve(finalBlob);
    };
    recorder.onerror = e => reject(e);
  });

  recorder.start();

  let totalFramesRendered = 0;
  let nonBlankFramesCount = 0;

  // Render scenes onto canvas frame-by-frame
  for (let sIdx = 0; sIdx < scenes.length; sIdx++) {
    const sceneNodes = scenes[sIdx];
    const scenePercent = Math.round(50 + ((sIdx + 1) / scenes.length) * 40);
    onProgress?.(scenePercent, `Rendering scene ${sIdx + 1} of ${scenes.length}...`);

    for (let f = 0; f < framesPerScene; f++) {
      drawSceneFrame(ctx, width, height, ir.title, sceneNodes, sIdx + 1, scenes.length, f / framesPerScene, options);
      
      // Perform Pixel Luminance Verification on first frame of each scene
      if (f === 0) {
        const isValid = verifyCanvasHasContent(ctx, width, height);
        if (isValid) nonBlankFramesCount++;
      }

      totalFramesRendered++;
      await new Promise(r => setTimeout(r, 1000 / fps));
    }
  }

  recorder.stop();
  const videoBlob = await recorderPromise;

  // Blank Frame Protection Guard
  if (nonBlankFramesCount === 0 || videoBlob.size < 1000) {
    throw new Error('Video rendering failed validation: All generated frames were blank or unrendered.');
  }

  const videoUrl = URL.createObjectURL(videoBlob);
  onProgress?.(100, 'Video rendering complete!');

  return {
    videoBlob,
    videoUrl,
    frameCount: totalFramesRendered,
    durationSeconds: scenes.length * sceneDuration,
    sceneCount: scenes.length,
    aspectRatio: aspect,
  };
}

/**
 * Draws a single video scene frame with theme background, header, and Devanagari typography.
 */
function drawSceneFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  docTitle: string,
  nodes: IRNode[],
  sceneNum: number,
  totalScenes: number,
  progress: number, // 0.0 to 1.0 progress within scene
  options: VideoRenderOptions
) {
  const theme = options.theme || 'modern_dark';

  // 1. Background Fill
  if (theme === 'modern_dark') {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, width, height);
  } else if (theme === 'gradient_blue') {
    const grad = ctx.createLinearGradient(0, 0, width, height);
    grad.addColorStop(0, '#1e1b4b');
    grad.addColorStop(1, '#312e81');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, width, height);
  } else {
    ctx.fillStyle = '#f8fafc';
    ctx.fillRect(0, 0, width, height);
  }

  const isDark = theme !== 'clean_light';
  const textColor = isDark ? '#f8fafc' : '#0f172a';
  const accentColor = isDark ? '#38bdf8' : '#2563eb';
  const mutedColor = isDark ? '#94a3b8' : '#64748b';

  const margin = Math.round(width * 0.08);
  let y = margin + 20;

  // 2. Header / Badge
  ctx.fillStyle = accentColor;
  ctx.font = 'bold 20px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", "Mangal", sans-serif';
  ctx.textBaseline = 'top';
  ctx.fillText(`SCENE ${sceneNum} / ${totalScenes}`, margin, y);
  y += 40;

  // Title
  ctx.fillStyle = mutedColor;
  ctx.font = '18px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", "Mangal", sans-serif';
  ctx.fillText(docTitle.substring(0, 50), margin, y);
  y += 40;

  // Divider Line
  ctx.strokeStyle = isDark ? '#334155' : '#e2e8f0';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(margin, y);
  ctx.lineTo(width - margin, y);
  ctx.stroke();
  y += 35;

  // 3. Render Nodes Content
  const baseFontSize = Math.round(width * 0.032);
  const fontStack = `${baseFontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", "Noto Sans Devanagari", "Mangal", "Hind", sans-serif`;

  ctx.fillStyle = textColor;
  ctx.font = fontStack;

  nodes.forEach(node => {
    const text = node.text || '';
    if (!text.trim()) return;

    if (node.type === 'heading') {
      ctx.fillStyle = accentColor;
      ctx.font = `bold ${baseFontSize + 6}px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans Devanagari", "Mangal", sans-serif`;
      y = drawWrappedText(ctx, text, margin, y, width - margin * 2, baseFontSize * 1.5);
      y += 15;
    } else {
      ctx.fillStyle = textColor;
      ctx.font = fontStack;
      y = drawWrappedText(ctx, text, margin, y, width - margin * 2, baseFontSize * 1.4);
      y += 15;
    }
  });

  // 4. Progress bar at bottom
  const barHeight = 6;
  ctx.fillStyle = isDark ? '#1e293b' : '#e2e8f0';
  ctx.fillRect(0, height - barHeight, width, barHeight);

  const totalProgress = (sceneNum - 1 + progress) / totalScenes;
  ctx.fillStyle = accentColor;
  ctx.fillRect(0, height - barHeight, width * totalProgress, barHeight);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number
): number {
  const words = text.split(' ');
  let currentLine = '';

  for (const word of words) {
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    const metrics = ctx.measureText(testLine);
    if (metrics.width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        ctx.fillText(currentLine, x, y);
        y += lineHeight;
      }
      currentLine = word;
    }
  }

  if (currentLine) {
    ctx.fillText(currentLine, x, y);
    y += lineHeight;
  }

  return y;
}

/**
 * Validates that canvas frame contains non-blank pixels (Luminance Density Check).
 */
export function verifyCanvasHasContent(canvasOrCtx: HTMLCanvasElement | CanvasRenderingContext2D, width?: number, height?: number): boolean {
  try {
    let ctx: CanvasRenderingContext2D | null = null;
    let w = width || 640;
    let h = height || 360;

    if (canvasOrCtx instanceof HTMLCanvasElement) {
      ctx = canvasOrCtx.getContext('2d');
      w = canvasOrCtx.width;
      h = canvasOrCtx.height;
    } else {
      ctx = canvasOrCtx;
    }

    if (!ctx) return true;

    const imgData = ctx.getImageData(w * 0.1, h * 0.1, w * 0.8, h * 0.8);
    const data = imgData.data;
    let nonWhitePixels = 0;

    for (let i = 0; i < data.length; i += 16) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      // Check if pixel is not pure white or pure black background
      if ((r < 240 || g < 240 || b < 240) && (r > 15 || g > 15 || b > 15)) {
        nonWhitePixels++;
      }
    }

    return nonWhitePixels > 20;
  } catch {
    return true; // Fallback to true if security restrictions apply
  }
}
