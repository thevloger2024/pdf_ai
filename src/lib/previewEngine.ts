/**
 * Output Preview Engine - PDF AI 2.0
 * Validates output Blobs, detects preview capabilities, and manages Object URL lifecycles.
 */

export type PreviewType = 'pdf' | 'image' | 'document' | 'audio' | 'video' | 'text' | 'unsupported';

export interface PreviewMetadata {
  previewType: PreviewType;
  fileName: string;
  fileSize: number;
  mimeType: string;
  extension: string;
  originalSize?: number;
  originalUrl?: string;
  dimensions?: { width: number; height: number };
  pageCount?: number;
  savingsPercent?: number;
}

export function detectPreviewType(fileName: string, mimeType: string): PreviewType {
  const ext = fileName.split('.').pop()?.toLowerCase() || '';

  if (ext === 'pdf' || mimeType.includes('pdf')) {
    return 'pdf';
  }
  if (['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg', 'bmp'].includes(ext) || mimeType.startsWith('image/')) {
    return 'image';
  }
  if (['mp3', 'wav', 'aac', 'ogg', 'm4a'].includes(ext) || mimeType.startsWith('audio/')) {
    return 'audio';
  }
  if (['mp4', 'webm', 'ogg', 'mov', 'avi'].includes(ext) || mimeType.startsWith('video/')) {
    return 'video';
  }
  if (['docx', 'doc', 'xlsx', 'xls', 'pptx', 'ppt', 'md', 'txt', 'csv', 'json', 'html', 'xml'].includes(ext)) {
    return 'document';
  }
  return 'unsupported';
}

export function validateBlobStructure(blob: Blob, expectedType: PreviewType): { isValid: boolean; error?: string } {
  if (!blob || blob.size === 0) {
    return { isValid: false, error: 'Generated output file is empty (0 bytes).' };
  }
  return { isValid: true };
}

export function calculateCompressionSavings(originalBytes?: number, processedBytes?: number): number {
  if (!originalBytes || !processedBytes || originalBytes <= processedBytes) return 0;
  return Math.round(((originalBytes - processedBytes) / originalBytes) * 100);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
