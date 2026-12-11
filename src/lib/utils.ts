import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"
import { toast } from "react-hot-toast"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function formatBytes(bytes?: number, decimals = 1): string {
  if (!bytes || bytes === 0) return '0 B';
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

export const sharePdf = async (blobUrl: string, filename: string) => {
  try {
    if (!navigator.share || !navigator.canShare) {
      toast.error('Sharing is not supported on this browser. Please download the file instead.');
      return;
    }
    const response = await fetch(blobUrl);
    const blob = await response.blob();
    const file = new File([blob], filename, { type: 'application/pdf' });

    if (navigator.canShare({ files: [file] })) {
      await navigator.share({
        title: filename,
        files: [file]
      });
      toast.success('File shared successfully!');
    } else {
      toast.error('Sharing files is not supported on this browser.');
    }
  } catch (error) {
    console.error('Error sharing:', error);
  }
};

export const downloadFile = (blobOrUrl: Blob | string, filename: string) => {
  try {
    let url: string;
    let shouldRevoke = false;
    if (typeof blobOrUrl === 'string') {
      url = blobOrUrl;
    } else {
      url = URL.createObjectURL(blobOrUrl);
      shouldRevoke = true;
    }
    
    const a = document.createElement('a');
    a.style.display = 'none';
    a.href = url;
    a.download = filename;
    a.rel = 'noopener noreferrer';
    document.body.appendChild(a);
    a.click();
    
    setTimeout(() => {
      if (document.body.contains(a)) {
        document.body.removeChild(a);
      }
      if (shouldRevoke) {
        URL.revokeObjectURL(url);
      }
    }, 2500);
    
    toast.success('Download started!');
  } catch (err) {
    console.error('Download error:', err);
    toast.error('Download failed. Please try again.');
  }
};

/**
 * Sanitizes Unicode text to standard WinAnsi characters supported by pdf-lib StandardFonts.
 * Converts smart quotes, em dashes, bullets, and accents to standard ASCII representations.
 */
export function sanitizeWinAnsiText(input: string): string {
  if (!input) return '';
  return input
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'") // smart single quotes
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"') // smart double quotes
    .replace(/[\u2013\u2014\u2015]/g, '-') // en-dash, em-dash, horizontal bar
    .replace(/\u2026/g, '...') // ellipsis
    .replace(/[\u2022\u2023\u25E6\u2043\u2219]/g, '*') // bullets
    .replace(/\u00A9/g, '(c)') // copyright
    .replace(/\u00AE/g, '(R)') // registered
    .replace(/\u2122/g, 'TM') // trademark
    .replace(/[\u00A0\u2000-\u200B\u202F\u205F\u3000]/g, ' ') // various non-breaking and wide spaces
    .replace(/[^\x00-\x7F]/g, (char) => {
      // If char is standard latin-1 accent, keep if supported, otherwise replace or strip
      const code = char.charCodeAt(0);
      if (code >= 160 && code <= 255) return char;
      return '?';
    });
}

/**
 * Wraps text into multiple lines fitting within a maximum width for pdf-lib fonts.
 */
export function wrapPdfText(text: string, font: any, fontSize: number, maxWidth: number): string[] {
  const sanitized = sanitizeWinAnsiText(text);
  const words = sanitized.split(/\s+/);
  const lines: string[] = [];
  let currentLine = '';

  for (const word of words) {
    if (!word) continue;
    const testLine = currentLine ? `${currentLine} ${word}` : word;
    let width = 0;
    try {
      width = font.widthOfTextAtSize(testLine, fontSize);
    } catch {
      width = testLine.length * (fontSize * 0.55);
    }

    if (width <= maxWidth) {
      currentLine = testLine;
    } else {
      if (currentLine) {
        lines.push(currentLine);
      }
      currentLine = word;
    }
  }

  if (currentLine) {
    lines.push(currentLine);
  }

  return lines.length > 0 ? lines : [''];
}
