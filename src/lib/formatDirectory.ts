import JSZip from 'jszip';

export type FormatCategoryId =
  | 'documents'
  | 'images'
  | 'audio'
  | 'video'
  | 'spreadsheets'
  | 'presentations'
  | 'archives'
  | 'data_dev'
  | 'cad_3d'
  | 'fonts';

export interface FormatDirectoryEntry {
  id: string;
  ext: string;
  name: string;
  category: FormatCategoryId;
  mime: string;
  popular?: boolean;
  aliases?: string[];
  description?: string;
}

export interface FormatCategoryMeta {
  id: FormatCategoryId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface ServerCapabilities {
  online: boolean;
  ffmpeg: boolean;
  imagemagick: boolean;
  libreoffice: boolean;
  audioTargets: string[];
  videoTargets: string[];
  imageTargets: string[];
  checkedAt: number;
}

export interface SignatureDetectionResult {
  declaredExt: string;
  detectedExt: string;
  baseName: string;
  category: FormatCategoryId | 'other';
  mime: string;
  confidence: 'signature' | 'structure' | 'content' | 'extension';
  mismatch: boolean;
  mismatchNote?: string;
  isEmpty?: boolean;
  isEncryptedPdf?: boolean;
  isBlocked?: boolean;
  blockReason?: string;
}

export interface ConversionCompatibility {
  supported: boolean;
  engine?: 'client' | 'server-ffmpeg' | 'server-imagemagick' | 'server-libreoffice';
  reason?: string;
}

export const FORMAT_CATEGORIES: FormatCategoryMeta[] = [
  { id: 'documents', label: 'Documents', shortLabel: 'Documents', description: 'PDF, Word, text, markup, and eBook formats' },
  { id: 'images', label: 'Images', shortLabel: 'Images', description: 'Raster, vector, icon, and next-gen image formats' },
  { id: 'audio', label: 'Audio', shortLabel: 'Audio', description: 'Lossy, lossless, and studio audio tracks' },
  { id: 'video', label: 'Video', shortLabel: 'Video', description: 'Web, broadcast, and animated video containers' },
  { id: 'spreadsheets', label: 'Spreadsheets', shortLabel: 'Spreadsheets', description: 'Workbooks, tabular CSV/TSV, and sheets' },
  { id: 'presentations', label: 'Presentations', shortLabel: 'Presentations', description: 'Slide decks and presentation packages' },
  { id: 'archives', label: 'Archives & Compressed Files', shortLabel: 'Archives', description: 'ZIP bundles and compressed container formats' },
  { id: 'data_dev', label: 'Data & Development Files', shortLabel: 'Data & Dev', description: 'JSON, YAML, XML, SQL, configs, and source code' },
  { id: 'cad_3d', label: '3D & CAD', shortLabel: '3D & CAD', description: 'Meshes, scenes, and engineering CAD models' },
  { id: 'fonts', label: 'Fonts', shortLabel: 'Fonts', description: 'Desktop and web typography font packages' },
];

export const UNIVERSAL_FORMAT_DIRECTORY: FormatDirectoryEntry[] = [
  // A. Documents
  { id: 'pdf', ext: 'pdf', name: 'PDF Document', category: 'documents', mime: 'application/pdf', popular: true },
  { id: 'doc', ext: 'doc', name: 'Microsoft Word 97-2003', category: 'documents', mime: 'application/msword' },
  { id: 'docx', ext: 'docx', name: 'Microsoft Word Document', category: 'documents', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', popular: true },
  { id: 'odt', ext: 'odt', name: 'OpenDocument Text', category: 'documents', mime: 'application/vnd.oasis.opendocument.text' },
  { id: 'rtf', ext: 'rtf', name: 'Rich Text Format', category: 'documents', mime: 'application/rtf' },
  { id: 'txt', ext: 'txt', name: 'Plain Text', category: 'documents', mime: 'text/plain', popular: true },
  { id: 'html', ext: 'html', name: 'HTML Web Page', category: 'documents', mime: 'text/html', popular: true },
  { id: 'htm', ext: 'htm', name: 'HTM Web Document', category: 'documents', mime: 'text/html' },
  { id: 'xml', ext: 'xml', name: 'XML Document', category: 'documents', mime: 'application/xml' },
  { id: 'epub', ext: 'epub', name: 'EPUB eBook', category: 'documents', mime: 'application/epub+zip' },
  { id: 'mobi', ext: 'mobi', name: 'Mobipocket eBook', category: 'documents', mime: 'application/x-mobipocket-ebook' },
  { id: 'azw3', ext: 'azw3', name: 'Kindle AZW3 eBook', category: 'documents', mime: 'application/vnd.amazon.ebook' },
  { id: 'md', ext: 'md', name: 'Markdown Document', category: 'documents', mime: 'text/markdown', popular: true, aliases: ['markdown'] },
  { id: 'tex', ext: 'tex', name: 'LaTeX Source', category: 'documents', mime: 'application/x-tex' },
  { id: 'wps', ext: 'wps', name: 'WPS Writer Document', category: 'documents', mime: 'application/vnd.ms-works' },

  // B. Images
  { id: 'jpg', ext: 'jpg', name: 'JPEG Image', category: 'images', mime: 'image/jpeg', popular: true },
  { id: 'jpeg', ext: 'jpeg', name: 'JPEG Image (.jpeg)', category: 'images', mime: 'image/jpeg' },
  { id: 'png', ext: 'png', name: 'PNG Image', category: 'images', mime: 'image/png', popular: true },
  { id: 'webp', ext: 'webp', name: 'WebP Image', category: 'images', mime: 'image/webp', popular: true },
  { id: 'gif', ext: 'gif', name: 'GIF Image', category: 'images', mime: 'image/gif' },
  { id: 'bmp', ext: 'bmp', name: 'Bitmap Image', category: 'images', mime: 'image/bmp' },
  { id: 'tiff', ext: 'tiff', name: 'TIFF Image', category: 'images', mime: 'image/tiff' },
  { id: 'tif', ext: 'tif', name: 'TIFF Image (.tif)', category: 'images', mime: 'image/tiff' },
  { id: 'svg', ext: 'svg', name: 'SVG Vector Graphic', category: 'images', mime: 'image/svg+xml' },
  { id: 'ico', ext: 'ico', name: 'Windows Icon', category: 'images', mime: 'image/x-icon' },
  { id: 'heic', ext: 'heic', name: 'HEIC Image', category: 'images', mime: 'image/heic' },
  { id: 'heif', ext: 'heif', name: 'HEIF Image', category: 'images', mime: 'image/heif' },
  { id: 'avif', ext: 'avif', name: 'AVIF Image', category: 'images', mime: 'image/avif' },
  { id: 'raw', ext: 'raw', name: 'Camera RAW Image', category: 'images', mime: 'image/x-raw' },
  { id: 'psd', ext: 'psd', name: 'Adobe Photoshop Document', category: 'images', mime: 'image/vnd.adobe.photoshop' },
  { id: 'eps', ext: 'eps', name: 'Encapsulated PostScript', category: 'images', mime: 'application/postscript' },
  { id: 'ps', ext: 'ps', name: 'PostScript File', category: 'images', mime: 'application/postscript' },
  { id: 'jp2', ext: 'jp2', name: 'JPEG 2000 Image', category: 'images', mime: 'image/jp2' },
  { id: 'jxl', ext: 'jxl', name: 'JPEG XL Image', category: 'images', mime: 'image/jxl' },
  { id: 'tga', ext: 'tga', name: 'Truevision TGA Image', category: 'images', mime: 'image/x-tga' },
  { id: 'dds', ext: 'dds', name: 'DirectDraw Surface', category: 'images', mime: 'image/vnd.ms-dds' },

  // C. Audio
  { id: 'mp3', ext: 'mp3', name: 'MP3 Audio', category: 'audio', mime: 'audio/mpeg', popular: true },
  { id: 'wav', ext: 'wav', name: 'WAV Audio', category: 'audio', mime: 'audio/wav', popular: true },
  { id: 'aac', ext: 'aac', name: 'AAC Audio', category: 'audio', mime: 'audio/aac' },
  { id: 'flac', ext: 'flac', name: 'FLAC Lossless Audio', category: 'audio', mime: 'audio/flac' },
  { id: 'ogg', ext: 'ogg', name: 'OGG Vorbis Audio', category: 'audio', mime: 'audio/ogg' },
  { id: 'opus', ext: 'opus', name: 'Opus Audio', category: 'audio', mime: 'audio/opus' },
  { id: 'm4a', ext: 'm4a', name: 'M4A Audio', category: 'audio', mime: 'audio/mp4' },
  { id: 'wma', ext: 'wma', name: 'Windows Media Audio', category: 'audio', mime: 'audio/x-ms-wma' },
  { id: 'aiff', ext: 'aiff', name: 'AIFF Audio', category: 'audio', mime: 'audio/aiff' },
  { id: 'amr', ext: 'amr', name: 'AMR Voice Audio', category: 'audio', mime: 'audio/amr' },
  { id: 'ac3', ext: 'ac3', name: 'Dolby AC3 Audio', category: 'audio', mime: 'audio/ac3' },
  { id: 'dts', ext: 'dts', name: 'DTS Surround Audio', category: 'audio', mime: 'audio/vnd.dts' },
  { id: 'alac', ext: 'alac', name: 'Apple Lossless Audio', category: 'audio', mime: 'audio/mp4' },

  // D. Video
  { id: 'mp4', ext: 'mp4', name: 'MP4 Video', category: 'video', mime: 'video/mp4', popular: true },
  { id: 'mkv', ext: 'mkv', name: 'Matroska Video', category: 'video', mime: 'video/x-matroska' },
  { id: 'avi', ext: 'avi', name: 'AVI Video', category: 'video', mime: 'video/x-msvideo' },
  { id: 'mov', ext: 'mov', name: 'QuickTime Movie', category: 'video', mime: 'video/quicktime' },
  { id: 'wmv', ext: 'wmv', name: 'Windows Media Video', category: 'video', mime: 'video/x-ms-wmv' },
  { id: 'flv', ext: 'flv', name: 'Flash Video', category: 'video', mime: 'video/x-flv' },
  { id: 'webm', ext: 'webm', name: 'WebM Video', category: 'video', mime: 'video/webm', popular: true },
  { id: 'mpeg', ext: 'mpeg', name: 'MPEG Video', category: 'video', mime: 'video/mpeg' },
  { id: 'mpg', ext: 'mpg', name: 'MPG Video', category: 'video', mime: 'video/mpeg' },
  { id: '3gp', ext: '3gp', name: '3GP Mobile Video', category: 'video', mime: 'video/3gpp' },
  { id: 'm4v', ext: 'm4v', name: 'M4V Video', category: 'video', mime: 'video/x-m4v' },
  { id: 'ts', ext: 'ts', name: 'MPEG Transport Stream', category: 'video', mime: 'video/mp2t' },
  { id: 'mts', ext: 'mts', name: 'AVCHD Video', category: 'video', mime: 'video/mp2t' },
  { id: 'vob', ext: 'vob', name: 'DVD Video Object', category: 'video', mime: 'video/x-ms-vob' },
  { id: 'video_gif', ext: 'gif', name: 'Animated GIF', category: 'video', mime: 'image/gif', description: 'Convert video clip into looping GIF' },

  // E. Spreadsheets
  { id: 'xls', ext: 'xls', name: 'Excel 97-2003 Workbook', category: 'spreadsheets', mime: 'application/vnd.ms-excel' },
  { id: 'xlsx', ext: 'xlsx', name: 'Excel Spreadsheet', category: 'spreadsheets', mime: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', popular: true },
  { id: 'csv', ext: 'csv', name: 'CSV Table', category: 'spreadsheets', mime: 'text/csv', popular: true },
  { id: 'ods', ext: 'ods', name: 'OpenDocument Spreadsheet', category: 'spreadsheets', mime: 'application/vnd.oasis.opendocument.spreadsheet' },
  { id: 'tsv', ext: 'tsv', name: 'Tab-Separated Values', category: 'spreadsheets', mime: 'text/tab-separated-values' },
  { id: 'xlsm', ext: 'xlsm', name: 'Excel Macro Workbook', category: 'spreadsheets', mime: 'application/vnd.ms-excel.sheet.macroEnabled.12' },
  { id: 'xlsb', ext: 'xlsb', name: 'Excel Binary Workbook', category: 'spreadsheets', mime: 'application/vnd.ms-excel.sheet.binary.macroEnabled.12' },
  { id: 'numbers', ext: 'numbers', name: 'Apple Numbers', category: 'spreadsheets', mime: 'application/vnd.apple.numbers' },

  // F. Presentations
  { id: 'ppt', ext: 'ppt', name: 'PowerPoint 97-2003', category: 'presentations', mime: 'application/vnd.ms-powerpoint' },
  { id: 'pptx', ext: 'pptx', name: 'PowerPoint Presentation', category: 'presentations', mime: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', popular: true },
  { id: 'odp', ext: 'odp', name: 'OpenDocument Presentation', category: 'presentations', mime: 'application/vnd.oasis.opendocument.presentation' },
  { id: 'pps', ext: 'pps', name: 'PowerPoint Show', category: 'presentations', mime: 'application/vnd.ms-powerpoint' },
  { id: 'ppsx', ext: 'ppsx', name: 'PowerPoint Slide Show', category: 'presentations', mime: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow' },
  { id: 'key', ext: 'key', name: 'Apple Keynote', category: 'presentations', mime: 'application/vnd.apple.keynote' },

  // G. Archives and Compressed Files
  { id: 'zip', ext: 'zip', name: 'ZIP Archive', category: 'archives', mime: 'application/zip', popular: true },
  { id: 'rar', ext: 'rar', name: 'RAR Archive', category: 'archives', mime: 'application/vnd.rar' },
  { id: '7z', ext: '7z', name: '7-Zip Archive', category: 'archives', mime: 'application/x-7z-compressed' },
  { id: 'tar', ext: 'tar', name: 'TAR Tape Archive', category: 'archives', mime: 'application/x-tar' },
  { id: 'gz', ext: 'gz', name: 'GZIP Compressed File', category: 'archives', mime: 'application/gzip' },
  { id: 'bz2', ext: 'bz2', name: 'BZIP2 Archive', category: 'archives', mime: 'application/x-bzip2' },
  { id: 'xz', ext: 'xz', name: 'XZ Compressed File', category: 'archives', mime: 'application/x-xz' },
  { id: 'iso', ext: 'iso', name: 'ISO Disc Image', category: 'archives', mime: 'application/x-iso9660-image' },
  { id: 'cab', ext: 'cab', name: 'Windows Cabinet', category: 'archives', mime: 'application/vnd.ms-cab-compressed' },

  // H. Data and Development Files
  { id: 'json', ext: 'json', name: 'JSON Data', category: 'data_dev', mime: 'application/json', popular: true },
  { id: 'yaml', ext: 'yaml', name: 'YAML Config', category: 'data_dev', mime: 'application/x-yaml', popular: true },
  { id: 'yml', ext: 'yml', name: 'YML Config', category: 'data_dev', mime: 'application/x-yaml' },
  { id: 'sql', ext: 'sql', name: 'SQL Script', category: 'data_dev', mime: 'application/sql' },
  { id: 'db', ext: 'db', name: 'Database File', category: 'data_dev', mime: 'application/octet-stream' },
  { id: 'sqlite', ext: 'sqlite', name: 'SQLite Database', category: 'data_dev', mime: 'application/vnd.sqlite3' },
  { id: 'js', ext: 'js', name: 'JavaScript Source', category: 'data_dev', mime: 'text/javascript' },
  { id: 'ts_code', ext: 'ts', name: 'TypeScript Source', category: 'data_dev', mime: 'text/typescript' },
  { id: 'css', ext: 'css', name: 'CSS Stylesheet', category: 'data_dev', mime: 'text/css' },
  { id: 'scss', ext: 'scss', name: 'SCSS Stylesheet', category: 'data_dev', mime: 'text/x-scss' },
  { id: 'less', ext: 'less', name: 'LESS Stylesheet', category: 'data_dev', mime: 'text/x-less' },
  { id: 'py', ext: 'py', name: 'Python Script', category: 'data_dev', mime: 'text/x-python' },
  { id: 'java', ext: 'java', name: 'Java Source', category: 'data_dev', mime: 'text/x-java-source' },
  { id: 'c', ext: 'c', name: 'C Source File', category: 'data_dev', mime: 'text/x-c' },
  { id: 'cpp', ext: 'cpp', name: 'C++ Source File', category: 'data_dev', mime: 'text/x-c++' },
  { id: 'php', ext: 'php', name: 'PHP Source File', category: 'data_dev', mime: 'application/x-httpd-php' },
  { id: 'sh', ext: 'sh', name: 'Shell Script (Text)', category: 'data_dev', mime: 'text/plain' },
  { id: 'bat', ext: 'bat', name: 'Batch Script (Text)', category: 'data_dev', mime: 'text/plain' },
  { id: 'ini', ext: 'ini', name: 'INI Configuration', category: 'data_dev', mime: 'text/plain' },
  { id: 'toml', ext: 'toml', name: 'TOML Configuration', category: 'data_dev', mime: 'application/toml' },

  // I. 3D and CAD
  { id: 'stl', ext: 'stl', name: 'STL 3D Mesh', category: 'cad_3d', mime: 'model/stl' },
  { id: 'obj', ext: 'obj', name: 'Wavefront OBJ', category: 'cad_3d', mime: 'model/obj' },
  { id: 'glb', ext: 'glb', name: 'GLB Binary glTF', category: 'cad_3d', mime: 'model/gltf-binary' },
  { id: 'gltf', ext: 'gltf', name: 'glTF 3D Scene', category: 'cad_3d', mime: 'model/gltf+json' },
  { id: 'fbx', ext: 'fbx', name: 'Autodesk FBX', category: 'cad_3d', mime: 'application/octet-stream' },
  { id: '3ds', ext: '3ds', name: '3D Studio Mesh', category: 'cad_3d', mime: 'application/x-3ds' },
  { id: 'ply', ext: 'ply', name: 'Polygon File Format', category: 'cad_3d', mime: 'application/octet-stream' },
  { id: 'step', ext: 'step', name: 'STEP CAD Model', category: 'cad_3d', mime: 'application/step' },
  { id: 'stp', ext: 'stp', name: 'STP CAD Model', category: 'cad_3d', mime: 'application/step' },
  { id: 'iges', ext: 'iges', name: 'IGES CAD Model', category: 'cad_3d', mime: 'model/iges' },
  { id: 'dxf', ext: 'dxf', name: 'AutoCAD DXF', category: 'cad_3d', mime: 'image/vnd.dxf' },
  { id: 'dwg', ext: 'dwg', name: 'AutoCAD Drawing', category: 'cad_3d', mime: 'image/vnd.dwg' },
  { id: 'dae', ext: 'dae', name: 'COLLADA 3D Model', category: 'cad_3d', mime: 'model/vnd.collada+xml' },

  // J. Fonts
  { id: 'ttf', ext: 'ttf', name: 'TrueType Font', category: 'fonts', mime: 'font/ttf' },
  { id: 'otf', ext: 'otf', name: 'OpenType Font', category: 'fonts', mime: 'font/otf' },
  { id: 'woff', ext: 'woff', name: 'Web Open Font Format', category: 'fonts', mime: 'font/woff' },
  { id: 'woff2', ext: 'woff2', name: 'WOFF2 Web Font', category: 'fonts', mime: 'font/woff2' },
];

export const FORMAT_BY_EXT: Record<string, FormatDirectoryEntry> = {};
for (const entry of UNIVERSAL_FORMAT_DIRECTORY) {
  if (!FORMAT_BY_EXT[entry.ext]) {
    FORMAT_BY_EXT[entry.ext] = entry;
  }
}

export const FORMAT_BY_ID: Record<string, FormatDirectoryEntry> = {};
for (const entry of UNIVERSAL_FORMAT_DIRECTORY) {
  FORMAT_BY_ID[entry.id] = entry;
}

// ---------- Recently Used Formats ----------
const RECENT_FORMATS_STORAGE_KEY = 'pdf_ai_universal_recent_formats_v1';
const MAX_RECENT_FORMATS = 8;

export function getRecentlyUsedFormats(): string[] {
  try {
    const raw = localStorage.getItem(RECENT_FORMATS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter((x): x is string => typeof x === 'string' && Boolean(FORMAT_BY_EXT[x])).slice(0, MAX_RECENT_FORMATS);
    }
  } catch {}
  return [];
}

export function recordRecentlyUsedFormat(ext: string): string[] {
  const normalized = ext.toLowerCase();
  if (!FORMAT_BY_EXT[normalized]) return getRecentlyUsedFormats();
  const current = getRecentlyUsedFormats().filter(item => item !== normalized);
  const updated = [normalized, ...current].slice(0, MAX_RECENT_FORMATS);
  try {
    localStorage.setItem(RECENT_FORMATS_STORAGE_KEY, JSON.stringify(updated));
  } catch {}
  return updated;
}

// ---------- Server Capabilities Discovery ----------
const DEFAULT_CAPABILITIES: ServerCapabilities = {
  online: false,
  ffmpeg: false,
  imagemagick: false,
  libreoffice: false,
  audioTargets: [],
  videoTargets: [],
  imageTargets: [],
  checkedAt: 0,
};

let cachedCapabilities: ServerCapabilities | null = null;
let pendingProbe: Promise<ServerCapabilities> | null = null;

export async function fetchServerCapabilities(force = false): Promise<ServerCapabilities> {
  if (!force && cachedCapabilities && Date.now() - cachedCapabilities.checkedAt < 60_000) {
    return cachedCapabilities;
  }
  if (!force && pendingProbe) {
    return pendingProbe;
  }

  pendingProbe = (async () => {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 3500);
      const res = await fetch('/api/universal-convert/capabilities', { signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) {
        cachedCapabilities = { ...DEFAULT_CAPABILITIES, checkedAt: Date.now() };
        return cachedCapabilities;
      }
      const data = await res.json();
      cachedCapabilities = {
        online: true,
        ffmpeg: Boolean(data.ffmpeg),
        imagemagick: Boolean(data.imagemagick),
        libreoffice: Boolean(data.libreoffice),
        audioTargets: Array.isArray(data.audioTargets) ? data.audioTargets : [],
        videoTargets: Array.isArray(data.videoTargets) ? data.videoTargets : [],
        imageTargets: Array.isArray(data.imageTargets) ? data.imageTargets : [],
        checkedAt: Date.now(),
      };
      return cachedCapabilities;
    } catch {
      cachedCapabilities = { ...DEFAULT_CAPABILITIES, checkedAt: Date.now() };
      return cachedCapabilities;
    } finally {
      pendingProbe = null;
    }
  })();

  return pendingProbe;
}

// ---------- Magic-Byte & Binary Signature Detection ----------
const CLIENT_RASTER_IMAGES = new Set(['png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'svg']);
const IMAGEMAGICK_READABLE_IMAGES = new Set([
  'png', 'jpg', 'jpeg', 'webp', 'bmp', 'gif', 'tiff', 'tif', 'ico',
  'avif', 'heic', 'heif', 'jp2', 'psd', 'tga', 'dds',
]);
const AUDIO_EXTS = new Set(['mp3', 'wav', 'aac', 'flac', 'ogg', 'opus', 'm4a', 'wma', 'aiff', 'ac3', 'amr', 'alac']);
const VIDEO_EXTS = new Set(['mp4', 'mkv', 'avi', 'mov', 'wmv', 'flv', 'webm', 'mpeg', 'mpg', '3gp', 'm4v', 'ts', 'mts', 'vob']);
const SPREADSHEET_EXTS = new Set(['xlsx', 'xls', 'xlsm', 'xlsb', 'ods', 'csv', 'tsv']);
const STRUCTURED_DATA_EXTS = new Set(['json', 'yaml', 'yml', 'xml', 'toml', 'ini']);
const CODE_TEXT_EXTS = new Set(['sql', 'js', 'ts', 'css', 'scss', 'less', 'py', 'java', 'c', 'cpp', 'php', 'sh', 'bat', 'tex']);
const DOC_TEXT_EXTS = new Set(['txt', 'md', 'markdown', 'html', 'htm', 'rtf', 'log']);
const BLOCKED_EXECUTABLE_EXTS = new Set(['exe', 'dll', 'msi', 'com', 'scr', 'elf', 'bin', 'app', 'dmg']);

function bytesMatch(bytes: Uint8Array, offset: number, sig: number[]): boolean {
  if (bytes.length < offset + sig.length) return false;
  for (let i = 0; i < sig.length; i++) {
    if (bytes[offset + i] !== sig[i]) return false;
  }
  return true;
}

function asciiAt(bytes: Uint8Array, offset: number, length: number): string {
  if (bytes.length < offset + length) return '';
  let out = '';
  for (let i = 0; i < length; i++) {
    out += String.fromCharCode(bytes[offset + i]);
  }
  return out;
}

function isLikelyUtf8Text(bytes: Uint8Array): boolean {
  if (bytes.length === 0) return false;
  let nullCount = 0;
  let controlCount = 0;
  const len = Math.min(bytes.length, 2048);
  for (let i = 0; i < len; i++) {
    const b = bytes[i];
    if (b === 0) nullCount++;
    else if (b < 9 || (b > 13 && b < 32)) controlCount++;
  }
  return nullCount === 0 && controlCount / len < 0.05;
}

export function getCategoryForExtension(ext: string): FormatCategoryId | 'other' {
  const normalized = ext.toLowerCase();
  if (normalized === 'markdown' || normalized === 'log') return 'documents';
  return FORMAT_BY_EXT[normalized]?.category || 'other';
}

export async function detectFileFormatBySignature(file: File): Promise<SignatureDetectionResult> {
  const rawName = file.name || 'file';
  const parts = rawName.split('.');
  const declaredExt = (parts.length > 1 ? parts.pop() || '' : '').toLowerCase();
  const baseName = (parts.join('.') || 'document').replace(/[\\/:*?"<>|]/g, '_');

  if (file.size === 0) {
    return {
      declaredExt,
      detectedExt: declaredExt || 'unknown',
      baseName,
      category: getCategoryForExtension(declaredExt),
      mime: file.type || 'application/octet-stream',
      confidence: 'extension',
      mismatch: false,
      isEmpty: true,
      isBlocked: true,
      blockReason: 'File is empty (0 bytes) and cannot be converted.',
    };
  }

  if (BLOCKED_EXECUTABLE_EXTS.has(declaredExt)) {
    return {
      declaredExt,
      detectedExt: declaredExt,
      baseName,
      category: 'other',
      mime: file.type || 'application/octet-stream',
      confidence: 'extension',
      mismatch: false,
      isBlocked: true,
      blockReason: `Executable binary files (.${declaredExt}) are blocked for security.`,
    };
  }

  const headSlice = await file.slice(0, 8192).arrayBuffer();
  const bytes = new Uint8Array(headSlice);

  // Block native executable headers (Windows PE MZ, Linux ELF, macOS Mach-O)
  if (
    bytesMatch(bytes, 0, [0x4d, 0x5a]) || // MZ (PE/EXE/DLL)
    bytesMatch(bytes, 0, [0x7f, 0x45, 0x4c, 0x46]) || // ELF
    bytesMatch(bytes, 0, [0xfe, 0xed, 0xfa, 0xce]) || // Mach-O 32
    bytesMatch(bytes, 0, [0xfe, 0xed, 0xfa, 0xcf]) || // Mach-O 64
    bytesMatch(bytes, 0, [0xcf, 0xfa, 0xed, 0xfe]) || // Mach-O reverse
    bytesMatch(bytes, 0, [0xca, 0xfe, 0xba, 0xbe]) // Mach-O fat / Java class
  ) {
    return {
      declaredExt,
      detectedExt: 'executable',
      baseName,
      category: 'other',
      mime: 'application/x-executable',
      confidence: 'signature',
      mismatch: true,
      isBlocked: true,
      blockReason: 'Detected an executable binary signature. Executable uploads are blocked.',
    };
  }

  let detectedExt = '';
  let confidence: SignatureDetectionResult['confidence'] = 'extension';
  let isEncryptedPdf = false;

  // 1. PDF (%PDF-)
  const headAscii = asciiAt(bytes, 0, Math.min(bytes.length, 1024));
  if (headAscii.startsWith('%PDF-')) {
    detectedExt = 'pdf';
    confidence = 'signature';
    // Quick check for /Encrypt in header or tail
    try {
      const tailStart = Math.max(0, file.size - 8192);
      const tailBuf = await file.slice(tailStart, file.size).arrayBuffer();
      const tailStr = new TextDecoder('latin1').decode(tailBuf);
      const headStr = new TextDecoder('latin1').decode(bytes);
      if (headStr.includes('/Encrypt') || tailStr.includes('/Encrypt')) {
        isEncryptedPdf = true;
      }
    } catch {}
  }
  // 2. PNG
  else if (bytesMatch(bytes, 0, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
    detectedExt = 'png';
    confidence = 'signature';
  }
  // 3. JPEG
  else if (bytesMatch(bytes, 0, [0xff, 0xd8, 0xff])) {
    detectedExt = declaredExt === 'jpeg' ? 'jpeg' : 'jpg';
    confidence = 'signature';
  }
  // 4. GIF
  else if (asciiAt(bytes, 0, 6) === 'GIF87a' || asciiAt(bytes, 0, 6) === 'GIF89a') {
    detectedExt = 'gif';
    confidence = 'signature';
  }
  // 5. RIFF containers (WEBP, WAV, AVI)
  else if (asciiAt(bytes, 0, 4) === 'RIFF' && bytes.length >= 12) {
    const subType = asciiAt(bytes, 8, 4);
    if (subType === 'WEBP') {
      detectedExt = 'webp';
      confidence = 'signature';
    } else if (subType === 'WAVE') {
      detectedExt = 'wav';
      confidence = 'signature';
    } else if (subType === 'AVI ') {
      detectedExt = 'avi';
      confidence = 'signature';
    }
  }
  // 6. BMP
  else if (bytesMatch(bytes, 0, [0x42, 0x4d])) {
    detectedExt = 'bmp';
    confidence = 'signature';
  }
  // 7. TIFF
  else if (bytesMatch(bytes, 0, [0x49, 0x49, 0x2a, 0x00]) || bytesMatch(bytes, 0, [0x4d, 0x4d, 0x00, 0x2a])) {
    detectedExt = declaredExt === 'tif' ? 'tif' : 'tiff';
    confidence = 'signature';
  }
  // 8. ICO
  else if (bytesMatch(bytes, 0, [0x00, 0x00, 0x01, 0x00])) {
    detectedExt = 'ico';
    confidence = 'signature';
  }
  // 9. PSD
  else if (asciiAt(bytes, 0, 4) === '8BPS') {
    detectedExt = 'psd';
    confidence = 'signature';
  }
  // 10. DDS
  else if (asciiAt(bytes, 0, 4) === 'DDS ') {
    detectedExt = 'dds';
    confidence = 'signature';
  }
  // 11. JP2
  else if (bytesMatch(bytes, 0, [0x00, 0x00, 0x00, 0x0c, 0x6a, 0x50, 0x20, 0x20])) {
    detectedExt = 'jp2';
    confidence = 'signature';
  }
  // 12. ISO Base Media (ftyp): AVIF, HEIC, HEIF, MP4, M4A, MOV, M4V, 3GP
  else if (asciiAt(bytes, 4, 4) === 'ftyp') {
    const brand = asciiAt(bytes, 8, 4).toLowerCase();
    const compat = asciiAt(bytes, 8, 24).toLowerCase();
    confidence = 'signature';
    if (brand === 'avif' || brand === 'avis' || compat.includes('avif')) detectedExt = 'avif';
    else if (brand === 'heic' || brand === 'heix' || brand === 'heim' || brand === 'heis') detectedExt = 'heic';
    else if (brand === 'mif1' || brand === 'msf1' || brand === 'heif') detectedExt = 'heif';
    else if (brand === 'm4a ' || brand === 'm4b ') detectedExt = 'm4a';
    else if (brand === 'qt  ') detectedExt = 'mov';
    else if (brand.startsWith('3gp') || brand.startsWith('3g2')) detectedExt = '3gp';
    else if (brand === 'm4v ') detectedExt = 'm4v';
    else detectedExt = declaredExt === 'm4a' || declaredExt === 'mov' || declaredExt === 'm4v' ? declaredExt : 'mp4';
  }
  // 13. FLAC
  else if (asciiAt(bytes, 0, 4) === 'fLaC') {
    detectedExt = 'flac';
    confidence = 'signature';
  }
  // 14. OGG / OPUS
  else if (asciiAt(bytes, 0, 4) === 'OggS') {
    const snippet = asciiAt(bytes, 0, Math.min(bytes.length, 64));
    detectedExt = snippet.includes('OpusHead') || declaredExt === 'opus' ? 'opus' : 'ogg';
    confidence = 'signature';
  }
  // 15. AIFF
  else if (asciiAt(bytes, 0, 4) === 'FORM' && asciiAt(bytes, 8, 4) === 'AIFF') {
    detectedExt = 'aiff';
    confidence = 'signature';
  }
  // 16. MP3 (ID3 or MPEG Audio Frame Sync)
  else if (
    asciiAt(bytes, 0, 3) === 'ID3' ||
    (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] === 0xfb || bytes[1] === 0xf3 || bytes[1] === 0xf2))
  ) {
    detectedExt = 'mp3';
    confidence = 'signature';
  }
  // 17. AAC ADTS
  else if (bytes.length >= 2 && bytes[0] === 0xff && (bytes[1] === 0xf1 || bytes[1] === 0xf9)) {
    detectedExt = 'aac';
    confidence = 'signature';
  }
  // 18. AC3
  else if (bytesMatch(bytes, 0, [0x0b, 0x77])) {
    detectedExt = 'ac3';
    confidence = 'signature';
  }
  // 19. FLV
  else if (asciiAt(bytes, 0, 3) === 'FLV') {
    detectedExt = 'flv';
    confidence = 'signature';
  }
  // 20. EBML (WebM / MKV)
  else if (bytesMatch(bytes, 0, [0x1a, 0x45, 0xdf, 0xa3])) {
    const snippet = asciiAt(bytes, 0, Math.min(bytes.length, 128)).toLowerCase();
    detectedExt = snippet.includes('webm') ? 'webm' : 'mkv';
    confidence = 'signature';
  }
  // 21. ASF (WMA / WMV)
  else if (bytesMatch(bytes, 0, [0x30, 0x26, 0xb2, 0x75, 0x8e, 0x66, 0xcf, 0x11])) {
    detectedExt = declaredExt === 'wma' ? 'wma' : 'wmv';
    confidence = 'signature';
  }
  // 22. ZIP / OOXML / ODF / EPUB
  else if (bytesMatch(bytes, 0, [0x50, 0x4b, 0x03, 0x04]) || bytesMatch(bytes, 0, [0x50, 0x4b, 0x05, 0x06])) {
    confidence = 'structure';
    detectedExt = 'zip';
    try {
      // Only inspect ZIP structure if reasonably sized (< 35MB)
      if (file.size <= 35 * 1024 * 1024) {
        const zip = await JSZip.loadAsync(file);
        const fileNames = Object.keys(zip.files);
        if (fileNames.some(f => f === 'word/document.xml')) detectedExt = 'docx';
        else if (fileNames.some(f => f === 'xl/workbook.xml')) detectedExt = declaredExt === 'xlsm' ? 'xlsm' : 'xlsx';
        else if (fileNames.some(f => f === 'xl/workbook.bin')) detectedExt = 'xlsb';
        else if (fileNames.some(f => f === 'ppt/presentation.xml')) detectedExt = declaredExt === 'ppsx' ? 'ppsx' : 'pptx';
        else if (zip.files['mimetype']) {
          const mt = (await zip.files['mimetype'].async('string')).trim();
          if (mt.includes('epub')) detectedExt = 'epub';
          else if (mt.includes('opendocument.text')) detectedExt = 'odt';
          else if (mt.includes('opendocument.spreadsheet')) detectedExt = 'ods';
          else if (mt.includes('opendocument.presentation')) detectedExt = 'odp';
        }
      }
    } catch {
      detectedExt = declaredExt && ['docx', 'xlsx', 'pptx', 'odt', 'ods', 'odp', 'epub', 'zip'].includes(declaredExt) ? declaredExt : 'zip';
    }
  }
  // 23. OLE2 Compound Document (DOC, XLS, PPT)
  else if (bytesMatch(bytes, 0, [0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1])) {
    confidence = 'signature';
    if (['doc', 'xls', 'ppt', 'pps', 'wps'].includes(declaredExt)) {
      detectedExt = declaredExt;
    } else {
      detectedExt = 'doc';
    }
  }
  // 24. Archives (RAR, 7Z, GZ, BZ2, XZ)
  else if (asciiAt(bytes, 0, 4) === 'Rar!') {
    detectedExt = 'rar';
    confidence = 'signature';
  } else if (bytesMatch(bytes, 0, [0x37, 0x7a, 0xbc, 0xaf, 0x27, 0x1c])) {
    detectedExt = '7z';
    confidence = 'signature';
  } else if (bytesMatch(bytes, 0, [0x1f, 0x8b])) {
    detectedExt = 'gz';
    confidence = 'signature';
  } else if (asciiAt(bytes, 0, 3) === 'BZh') {
    detectedExt = 'bz2';
    confidence = 'signature';
  } else if (bytesMatch(bytes, 0, [0xfd, 0x37, 0x7a, 0x58, 0x5a, 0x00])) {
    detectedExt = 'xz';
    confidence = 'signature';
  }
  // 25. SQLite
  else if (asciiAt(bytes, 0, 15) === 'SQLite format 3') {
    detectedExt = declaredExt === 'db' ? 'db' : 'sqlite';
    confidence = 'signature';
  }
  // 26. Fonts
  else if (asciiAt(bytes, 0, 4) === 'wOFF') {
    detectedExt = 'woff';
    confidence = 'signature';
  } else if (asciiAt(bytes, 0, 4) === 'wOF2') {
    detectedExt = 'woff2';
    confidence = 'signature';
  } else if (asciiAt(bytes, 0, 4) === 'OTTO') {
    detectedExt = 'otf';
    confidence = 'signature';
  } else if (bytesMatch(bytes, 0, [0x00, 0x01, 0x00, 0x00])) {
    detectedExt = 'ttf';
    confidence = 'signature';
  }
  // 27. UTF-8 Text & Structured Content Inspection
  else if (isLikelyUtf8Text(bytes)) {
    const sample = new TextDecoder('utf-8').decode(bytes).trimStart();
    confidence = 'content';

    if (sample.startsWith('{\\rtf')) {
      detectedExt = 'rtf';
      confidence = 'signature';
    } else if (/^<svg[\s>]/i.test(sample) || (sample.startsWith('<?xml') && /<svg[\s>]/i.test(sample))) {
      detectedExt = 'svg';
    } else if (/^<!doctype\s+html/i.test(sample) || /^<html[\s>]/i.test(sample)) {
      detectedExt = declaredExt === 'htm' ? 'htm' : 'html';
    } else if (sample.startsWith('<?xml')) {
      detectedExt = 'xml';
    } else if (declaredExt && (CODE_TEXT_EXTS.has(declaredExt) || STRUCTURED_DATA_EXTS.has(declaredExt) || SPREADSHEET_EXTS.has(declaredExt) || DOC_TEXT_EXTS.has(declaredExt))) {
      // Validate JSON specifically if declared .json
      if (declaredExt === 'json') {
        detectedExt = 'json';
      } else {
        detectedExt = declaredExt === 'markdown' ? 'md' : declaredExt;
      }
    } else if ((sample.startsWith('{') || sample.startsWith('[')) && (() => { try { JSON.parse(sample); return true; } catch { return false; } })()) {
      detectedExt = 'json';
    } else {
      detectedExt = declaredExt || 'txt';
    }
  } else {
    detectedExt = declaredExt || 'unknown';
    confidence = 'extension';
  }

  // Normalize aliases
  if (detectedExt === 'markdown') detectedExt = 'md';

  // Determine mismatch (ignore harmless aliases like jpg/jpeg, htm/html, tif/tiff, yml/yaml, md/markdown)
  const canonical = (e: string) => {
    const map: Record<string, string> = {
      jpeg: 'jpg',
      tif: 'tiff',
      htm: 'html',
      yml: 'yaml',
      markdown: 'md',
      mpg: 'mpeg',
      heif: 'heic',
    };
    return map[e] || e;
  };

  const mismatch =
    Boolean(declaredExt) &&
    confidence !== 'extension' &&
    canonical(declaredExt) !== canonical(detectedExt);

  const mismatchNote = mismatch
    ? `Extension says .${declaredExt.toUpperCase()}, but file signature matches .${detectedExt.toUpperCase()}. Using detected format.`
    : undefined;

  const entry = FORMAT_BY_EXT[detectedExt];
  return {
    declaredExt,
    detectedExt,
    baseName,
    category: getCategoryForExtension(detectedExt),
    mime: entry?.mime || file.type || 'application/octet-stream',
    confidence,
    mismatch,
    mismatchNote,
    isEncryptedPdf,
  };
}

// ---------- Smart Honest Compatibility Matrix ----------
const CLIENT_TEXT_EXPORT_TARGETS = ['pdf', 'docx', 'html', 'htm', 'md', 'txt', 'json', 'zip'];
const CLIENT_DATA_TARGETS = ['json', 'yaml', 'yml', 'xml', 'toml', 'ini', 'csv', 'tsv', 'xlsx', 'sql', 'js', 'py', 'html', 'md', 'txt', 'pdf', 'zip'];
const CLIENT_SPREADSHEET_TARGETS = ['xlsx', 'csv', 'tsv', 'json', 'yaml', 'yml', 'xml', 'sql', 'html', 'md', 'txt', 'pdf', 'zip'];
const CLIENT_CODE_TARGETS = ['html', 'pdf', 'txt', 'md', 'json', 'zip'];

export function getConversionCompatibility(
  sourceExtRaw: string,
  targetExtRaw: string,
  capabilities: ServerCapabilities
): ConversionCompatibility {
  const src = sourceExtRaw.toLowerCase() === 'markdown' ? 'md' : sourceExtRaw.toLowerCase();
  const tgt = targetExtRaw.toLowerCase() === 'markdown' ? 'md' : targetExtRaw.toLowerCase();

  if (!src || src === 'unknown' || src === 'executable') {
    return { supported: false, reason: 'Unrecognized or blocked source file format.' };
  }

  // Same format note (allow image re-encoding for quality/resize, block useless identical conversions for others)
  if (src === tgt && !CLIENT_RASTER_IMAGES.has(src) && !IMAGEMAGICK_READABLE_IMAGES.has(src) && !AUDIO_EXTS.has(src) && !VIDEO_EXTS.has(src)) {
    return { supported: false, reason: `File is already in .${tgt.toUpperCase()} format.` };
  }

  // Any recognized file can be packaged into a ZIP archive client-side
  if (tgt === 'zip' && src !== 'zip') {
    return { supported: true, engine: 'client' };
  }

  // 1. PDF source
  if (src === 'pdf') {
    if (['docx', 'png', 'jpg', 'jpeg', 'webp', 'txt', 'md', 'html', 'htm', 'json', 'xlsx', 'csv', 'pptx', 'svg'].includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Direct PDF to .${tgt.toUpperCase()} conversion is not supported.` };
  }

  // 2. Word (.docx, .doc)
  if (src === 'docx' || src === 'doc') {
    if (src === 'doc') {
      if (tgt === 'pdf' && capabilities.libreoffice) {
        return { supported: true, engine: 'server-libreoffice' };
      }
      if (['pdf', 'txt', 'html', 'md', 'json'].includes(tgt)) {
        return { supported: true, engine: 'client' };
      }
      return { supported: false, reason: 'Legacy .DOC binary conversion to this target requires LibreOffice.' };
    }
    // DOCX
    if (['pdf', 'txt', 'html', 'htm', 'md', 'json', 'png', 'webm'].includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `DOCX to .${tgt.toUpperCase()} is not supported.` };
  }

  // 3. RTF / TXT / MD / HTML / HTM
  if (['rtf', 'txt', 'log', 'md', 'html', 'htm', 'tex'].includes(src)) {
    if (CLIENT_TEXT_EXPORT_TARGETS.includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    if (src === 'md' && ['js', 'py'].includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Text document to .${tgt.toUpperCase()} is not supported.` };
  }

  // 4. Spreadsheets (XLSX, XLS, XLSM, XLSB, ODS, CSV, TSV)
  if (SPREADSHEET_EXTS.has(src)) {
    if (CLIENT_SPREADSHEET_TARGETS.includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Spreadsheet to .${tgt.toUpperCase()} is not supported.` };
  }

  // 5. Structured Data (JSON, YAML, YML, XML, TOML, INI)
  if (STRUCTURED_DATA_EXTS.has(src)) {
    if (CLIENT_DATA_TARGETS.includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Structured data to .${tgt.toUpperCase()} is not supported.` };
  }

  // 6. Source Code & Config Files (strictly read as text, never executed)
  if (CODE_TEXT_EXTS.has(src)) {
    if (CLIENT_CODE_TARGETS.includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Code export to .${tgt.toUpperCase()} is not supported.` };
  }

  // 7. Presentations (PPTX)
  if (src === 'pptx' || src === 'ppsx') {
    if (['pdf', 'txt', 'md', 'html', 'json'].includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Presentation to .${tgt.toUpperCase()} is not supported.` };
  }

  // 8. Images
  if (CLIENT_RASTER_IMAGES.has(src) || IMAGEMAGICK_READABLE_IMAGES.has(src)) {
    // Client-side Canvas handles core web images cleanly even offline
    if (CLIENT_RASTER_IMAGES.has(src) && ['pdf', 'png', 'jpg', 'jpeg', 'webp', 'bmp', 'ico'].includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    // Server ImageMagick handles professional & extended image formats
    if (IMAGEMAGICK_READABLE_IMAGES.has(src)) {
      if (tgt === 'pdf' && CLIENT_RASTER_IMAGES.has(src)) {
        return { supported: true, engine: 'client' };
      }
      if (capabilities.imagemagick && capabilities.imageTargets.includes(tgt)) {
        return { supported: true, engine: 'server-imagemagick' };
      }
      if (!capabilities.online && ['tiff', 'tif', 'gif', 'avif', 'heic', 'heif', 'jp2', 'psd', 'tga', 'dds', 'ico'].includes(tgt)) {
        return { supported: false, reason: 'Requires backend ImageMagick service (offline in static mode).' };
      }
    }
    if (['raw', 'jxl', 'eps', 'ps'].includes(tgt)) {
      return { supported: false, reason: `Encoding to .${tgt.toUpperCase()} is not supported by installed image codecs.` };
    }
    return { supported: false, reason: `Image to .${tgt.toUpperCase()} is not supported.` };
  }

  // 9. Audio (FFmpeg backend)
  if (AUDIO_EXTS.has(src)) {
    if (capabilities.ffmpeg && capabilities.audioTargets.includes(tgt)) {
      return { supported: true, engine: 'server-ffmpeg' };
    }
    if (AUDIO_EXTS.has(tgt) && !capabilities.ffmpeg) {
      return { supported: false, reason: 'Audio transcoding requires backend FFmpeg service.' };
    }
    if (['amr', 'dts', 'alac'].includes(tgt)) {
      return { supported: false, reason: `Codec for .${tgt.toUpperCase()} is not enabled on this server.` };
    }
    return { supported: false, reason: `Audio files can only be converted to supported audio formats or ZIP.` };
  }

  // 10. Video (FFmpeg backend — Video->Video, Video->GIF, Video->Audio extraction)
  if (VIDEO_EXTS.has(src)) {
    if (capabilities.ffmpeg && (capabilities.videoTargets.includes(tgt) || capabilities.audioTargets.includes(tgt))) {
      return { supported: true, engine: 'server-ffmpeg' };
    }
    if ((VIDEO_EXTS.has(tgt) || AUDIO_EXTS.has(tgt) || tgt === 'gif') && !capabilities.ffmpeg) {
      return { supported: false, reason: 'Video conversion requires backend FFmpeg service.' };
    }
    return { supported: false, reason: `Video to .${tgt.toUpperCase()} is not supported.` };
  }

  // 11. Archives (ZIP inspect/extract summary)
  if (src === 'zip') {
    if (['json', 'txt', 'html'].includes(tgt)) {
      return { supported: true, engine: 'client' };
    }
    return { supported: false, reason: `Extracting ZIP directly to .${tgt.toUpperCase()} is not supported.` };
  }

  // 12. Unsupported categories (honest messages)
  const srcCat = getCategoryForExtension(src);
  if (srcCat === 'cad_3d') {
    return { supported: false, reason: '3D and CAD geometry conversion requires a dedicated CAD engine not installed here.' };
  }
  if (srcCat === 'fonts') {
    return { supported: false, reason: 'Font transcoding (TTF/OTF/WOFF2) requires a font compiler not installed here.' };
  }
  if (srcCat === 'archives') {
    return { supported: false, reason: `.${src.toUpperCase()} archive extraction requires native archive tools not installed here.` };
  }
  if (['epub', 'mobi', 'azw3', 'odt', 'wps', 'numbers', 'key', 'odp', 'ppt', 'pps'].includes(src)) {
    return { supported: false, reason: `.${src.toUpperCase()} requires LibreOffice or Calibre engine (not installed).` };
  }

  return { supported: false, reason: `Conversion from .${src.toUpperCase()} to .${tgt.toUpperCase()} is not supported.` };
}

export function getAllCompatibleFormatEntries(
  sourceExt: string,
  capabilities: ServerCapabilities
): Array<FormatDirectoryEntry & { compatibility: ConversionCompatibility }> {
  const seenExts = new Set<string>();
  const results: Array<FormatDirectoryEntry & { compatibility: ConversionCompatibility }> = [];

  for (const entry of UNIVERSAL_FORMAT_DIRECTORY) {
    if (seenExts.has(entry.ext)) continue;
    const compat = getConversionCompatibility(sourceExt, entry.ext, capabilities);
    if (compat.supported) {
      seenExts.add(entry.ext);
      results.push({ ...entry, compatibility: compat });
    }
  }
  return results;
}

export function pickDefaultTargetForSource(sourceExt: string, capabilities: ServerCapabilities): string {
  const src = sourceExt.toLowerCase();
  const preferredOrder: Record<string, string[]> = {
    pdf: ['docx', 'png', 'txt'],
    docx: ['pdf', 'txt', 'html'],
    doc: ['pdf', 'txt'],
    xlsx: ['pdf', 'csv', 'json'],
    xls: ['xlsx', 'csv', 'pdf'],
    csv: ['xlsx', 'json', 'pdf'],
    tsv: ['csv', 'xlsx', 'json'],
    ods: ['xlsx', 'csv', 'pdf'],
    png: ['jpg', 'webp', 'pdf'],
    jpg: ['png', 'webp', 'pdf'],
    jpeg: ['png', 'webp', 'pdf'],
    webp: ['png', 'jpg', 'pdf'],
    gif: ['png', 'webp', 'mp4'],
    bmp: ['png', 'jpg', 'pdf'],
    tiff: ['png', 'jpg', 'webp'],
    tif: ['png', 'jpg', 'webp'],
    ico: ['png', 'jpg'],
    heic: ['jpg', 'png', 'webp'],
    heif: ['jpg', 'png', 'webp'],
    avif: ['png', 'jpg', 'webp'],
    psd: ['png', 'jpg'],
    tga: ['png', 'jpg'],
    jp2: ['png', 'jpg'],
    dds: ['png', 'jpg'],
    svg: ['png', 'pdf', 'jpg'],
    md: ['pdf', 'html', 'docx'],
    txt: ['pdf', 'docx', 'html'],
    rtf: ['pdf', 'txt', 'html'],
    html: ['pdf', 'md', 'txt'],
    htm: ['pdf', 'md', 'txt'],
    json: ['yaml', 'csv', 'xlsx', 'pdf'],
    yaml: ['json', 'toml', 'pdf'],
    yml: ['json', 'toml', 'pdf'],
    xml: ['json', 'html', 'txt'],
    toml: ['json', 'yaml', 'txt'],
    ini: ['json', 'yaml', 'txt'],
    pptx: ['pdf', 'txt'],
    mp3: ['wav', 'ogg', 'flac', 'aac'],
    wav: ['mp3', 'flac', 'ogg', 'aac'],
    flac: ['mp3', 'wav', 'aac'],
    ogg: ['mp3', 'wav'],
    opus: ['mp3', 'wav'],
    aac: ['mp3', 'wav'],
    m4a: ['mp3', 'wav'],
    wma: ['mp3', 'wav'],
    aiff: ['mp3', 'wav'],
    ac3: ['mp3', 'wav'],
    mp4: ['webm', 'mp3', 'gif', 'mkv'],
    webm: ['mp4', 'mp3', 'gif'],
    mkv: ['mp4', 'webm', 'mp3'],
    avi: ['mp4', 'webm', 'mp3'],
    mov: ['mp4', 'webm', 'gif'],
    wmv: ['mp4', 'webm'],
    flv: ['mp4', 'webm'],
    mpeg: ['mp4', 'webm'],
    mpg: ['mp4', 'webm'],
    '3gp': ['mp4', 'mp3'],
    m4v: ['mp4', 'webm'],
    ts: ['mp4', 'mkv'],
    mts: ['mp4', 'mkv'],
    vob: ['mp4', 'mkv'],
    zip: ['json', 'txt'],
  };

  const candidates = preferredOrder[src] || ['pdf', 'txt', 'html', 'json', 'zip'];
  for (const cand of candidates) {
    if (getConversionCompatibility(src, cand, capabilities).supported) {
      return cand;
    }
  }

  const allCompatible = getAllCompatibleFormatEntries(src, capabilities);
  return allCompatible[0]?.ext || '';
}
