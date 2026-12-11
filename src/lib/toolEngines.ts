/**
 * Client-Side Interactive Logic Engines for Web, Developer, Design, SEO & Utility Tools
 */

// --- 1. DESIGN TOOLS ENGINES ---

export interface GradientConfig {
  type: 'linear' | 'radial';
  angle: number;
  color1: string;
  color2: string;
  color3?: string;
}

export function generateGradientCss(cfg: GradientConfig): string {
  if (cfg.type === 'linear') {
    return cfg.color3 
      ? `linear-gradient(${cfg.angle}deg, ${cfg.color1}, ${cfg.color2}, ${cfg.color3})`
      : `linear-gradient(${cfg.angle}deg, ${cfg.color1}, ${cfg.color2})`;
  }
  return cfg.color3
    ? `radial-gradient(circle, ${cfg.color1}, ${cfg.color2}, ${cfg.color3})`
    : `radial-gradient(circle, ${cfg.color1}, ${cfg.color2})`;
}

export interface ShadowConfig {
  x: number;
  y: number;
  blur: number;
  spread: number;
  color: string;
  opacity: number;
  inset: boolean;
}

export function generateBoxShadowCss(cfg: ShadowConfig): string {
  const hexToRgba = (hex: string, alpha: number) => {
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(ch => ch + ch).join('');
    const r = parseInt(c.substring(0, 2), 16) || 0;
    const g = parseInt(c.substring(2, 4), 16) || 0;
    const b = parseInt(c.substring(4, 6), 16) || 0;
    return `rgba(${r}, ${g}, ${b}, ${alpha})`;
  };
  const colorStr = hexToRgba(cfg.color, cfg.opacity);
  return `${cfg.inset ? 'inset ' : ''}${cfg.x}px ${cfg.y}px ${cfg.blur}px ${cfg.spread}px ${colorStr}`;
}

export interface GlassmorphismConfig {
  blur: number;
  opacity: number;
  bgColor: string;
  borderColor: string;
  borderWidth: number;
}

export function generateGlassmorphismCss(cfg: GlassmorphismConfig): {
  background: string;
  backdropFilter: string;
  WebkitBackdropFilter: string;
  border: string;
} {
  return {
    background: `${cfg.bgColor}${Math.round(cfg.opacity * 255).toString(16).padStart(2, '0')}`,
    backdropFilter: `blur(${cfg.blur}px)`,
    WebkitBackdropFilter: `blur(${cfg.blur}px)`,
    border: `${cfg.borderWidth}px solid ${cfg.borderColor}`
  };
}

export function generateSvgBlobPath(seed: number = 1): string {
  // Generates smooth organic blob SVG path
  const variations = [
    "M44.7,-76.4C58.8,-69.2,71.8,-59.1,79.6,-45.8C87.4,-32.6,90,-16.3,88.5,-0.9C86.9,14.6,81.2,29.1,72.7,41.4C64.2,53.7,52.9,63.7,39.9,70.9C26.9,78.1,12.2,82.5,-2.2,85.6C-16.7,88.7,-33.4,90.5,-47.5,84C-61.6,77.5,-73.2,62.8,-80.7,46.9C-88.2,31,-91.7,14,-89.6,-2.4C-87.5,-18.8,-79.8,-34.6,-69.4,-47.2C-59,-59.8,-45.8,-69.2,-31.7,-76.4C-17.6,-83.6,-2.6,-88.6,12.2,-87.3C27.1,-86,41.6,-78.4,44.7,-76.4Z",
    "M41.7,-68.8C54.1,-62.4,64.2,-51.7,71.3,-39.3C78.4,-26.9,82.5,-12.8,81.4,1.1C80.3,15,74,28.8,65.3,40.6C56.6,52.4,45.5,62.2,32.7,68.9C19.9,75.6,5.4,79.2,-9,78.2C-23.4,77.2,-37.8,71.5,-49.6,62.7C-61.4,53.9,-70.6,42,-76.2,28.5C-81.8,15,-83.8,-0.1,-80.3,-14.2C-76.8,-28.3,-67.7,-41.4,-56,-50.2C-44.3,-59,-29.9,-63.5,-15.8,-66.9C-1.7,-70.3,12.1,-72.6,29.2,-75.2C46.3,-77.8,47.2,-75.2,41.7,-68.8Z",
    "M38.5,-63.3C50.2,-57.4,60.2,-47.7,66.8,-36.2C73.4,-24.7,76.6,-11.4,75.4,1.4C74.2,14.2,68.6,26.5,60.8,36.9C53,47.3,43,55.8,31.4,62.1C19.8,68.4,6.6,72.5,-6.3,71.9C-19.2,71.3,-31.8,66,-42.6,58.2C-53.4,50.4,-62.4,40.1,-68.6,27.9C-74.8,15.7,-78.2,1.6,-76.2,-11.9C-74.2,-25.4,-66.8,-38.3,-56.3,-47.6C-45.8,-56.9,-32.2,-62.6,-18.8,-65.4C-5.4,-68.2,8,-68.1,20.8,-67.2C33.6,-66.3,45.8,-64.6,38.5,-63.3Z"
  ];
  const idx = Math.abs(seed) % variations.length;
  return variations[idx];
}

// --- 2. DEVELOPER TOOLS ENGINES ---

export function formatJson(input: string): { formatted: string; error?: string } {
  try {
    const parsed = JSON.parse(input);
    return { formatted: JSON.stringify(parsed, null, 2) };
  } catch (err: any) {
    return { formatted: input, error: err.message };
  }
}

export function minifyJson(input: string): { minified: string; error?: string } {
  try {
    const parsed = JSON.parse(input);
    return { minified: JSON.stringify(parsed) };
  } catch (err: any) {
    return { minified: input, error: err.message };
  }
}

export function minifyCss(css: string): string {
  return css
    .replace(/\/\*[\s\S]*?\*\//g, '') // remove comments
    .replace(/\s+/g, ' ')             // collapse spaces
    .replace(/\s*([\{\}:;,])\s*/g, '$1') // remove spaces around symbols
    .replace(/;}/g, '}')               // remove trailing semicolon
    .trim();
}

export function minifyHtml(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')  // remove comments
    .replace(/>\s+</g, '><')          // remove spaces between tags
    .replace(/\s+/g, ' ')             // collapse spaces
    .trim();
}

export function encodeBase64(str: string): string {
  try {
    return btoa(encodeURIComponent(str).replace(/%([0-9A-F]{2})/g, (_, p1) => 
      String.fromCharCode(parseInt(p1, 16))
    ));
  } catch {
    return btoa(str);
  }
}

export function decodeBase64(b64: string): string {
  try {
    return decodeURIComponent(Array.prototype.map.call(atob(b64), (c: string) => 
      '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2)
    ).join(''));
  } catch {
    return atob(b64);
  }
}

export function decodeJwt(token: string): { header: any; payload: any; error?: string } {
  try {
    const parts = token.split('.');
    if (parts.length < 2) throw new Error('Invalid JWT format (requires 3 dot-separated parts)');
    const header = JSON.parse(decodeBase64(parts[0]));
    const payload = JSON.parse(decodeBase64(parts[1]));
    return { header, payload };
  } catch (err: any) {
    return { header: null, payload: null, error: err.message };
  }
}

export function convertTimestamp(timestampStr: string): {
  epoch: number;
  iso: string;
  local: string;
  relative: string;
} {
  let num = parseInt(timestampStr, 10);
  if (isNaN(num)) num = Math.floor(Date.now() / 1000);
  // Auto-detect seconds vs milliseconds
  const isSeconds = num < 10000000000;
  const date = new Date(isSeconds ? num * 1000 : num);
  
  return {
    epoch: isSeconds ? num : Math.floor(num / 1000),
    iso: date.toISOString(),
    local: date.toLocaleString(),
    relative: getRelativeTimeString(date)
  };
}

function getRelativeTimeString(date: Date): string {
  const diffSec = Math.round((date.getTime() - Date.now()) / 1000);
  const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
  if (Math.abs(diffSec) < 60) return rtf.format(diffSec, 'second');
  const diffMin = Math.round(diffSec / 60);
  if (Math.abs(diffMin) < 60) return rtf.format(diffMin, 'minute');
  const diffHour = Math.round(diffMin / 60);
  if (Math.abs(diffHour) < 24) return rtf.format(diffHour, 'hour');
  const diffDay = Math.round(diffHour / 24);
  return rtf.format(diffDay, 'day');
}

// --- 3. SEO & TEXT TOOLS ENGINES ---

export function analyzeTextMetrics(text: string): {
  words: number;
  characters: number;
  charactersNoSpaces: number;
  sentences: number;
  paragraphs: number;
  readingTimeMin: number;
} {
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  const characters = text.length;
  const charactersNoSpaces = text.replace(/\s/g, '').length;
  const sentences = text.split(/[.!?]+/).filter(Boolean).length;
  const paragraphs = text.split(/\n+/).filter(p => p.trim().length > 0).length;
  const readingTimeMin = Math.ceil(words / 200);

  return {
    words,
    characters,
    charactersNoSpaces,
    sentences,
    paragraphs,
    readingTimeMin
  };
}

export function convertCase(text: string, type: 'upper' | 'lower' | 'title' | 'camel' | 'kebab' | 'snake'): string {
  switch (type) {
    case 'upper':
      return text.toUpperCase();
    case 'lower':
      return text.toLowerCase();
    case 'title':
      return text.replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substring(1).toLowerCase());
    case 'camel':
      return text
        .replace(/(?:^\w|[A-Z]|\b\w)/g, (word, index) => index === 0 ? word.toLowerCase() : word.toUpperCase())
        .replace(/\s+/g, '');
    case 'kebab':
      return text
        .replace(/([a-z])([A-Z])/g, '$1-$2')
        .replace(/[\s_]+/g, '-')
        .toLowerCase();
    case 'snake':
      return text
        .replace(/([a-z])([A-Z])/g, '$1_$2')
        .replace(/[\s-]+/g, '_')
        .toLowerCase();
    default:
      return text;
  }
}

export function analyzeKeywordDensity(text: string): { word: string; count: number; percent: number }[] {
  const words = text.toLowerCase().match(/\b[a-zA-Z\u0900-\u097F]{3,}\b/g) || [];
  const total = words.length;
  if (total === 0) return [];

  const counts: Record<string, number> = {};
  words.forEach(w => counts[w] = (counts[w] || 0) + 1);

  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 10)
    .map(([word, count]) => ({
      word,
      count,
      percent: parseFloat(((count / total) * 100).toFixed(1))
    }));
}

// --- 4. WEB UTILITIES ENGINES ---

export function generateSecurePassword(length: number = 16, options = { upper: true, lower: true, numbers: true, symbols: true }): string {
  let chars = '';
  if (options.upper) chars += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (options.lower) chars += 'abcdefghijklmnopqrstuvwxyz';
  if (options.numbers) chars += '0123456789';
  if (options.symbols) chars += '!@#$%^&*()_+-=[]{}|;:,.<>?';

  if (!chars) chars = 'abcdefghijklmnopqrstuvwxyz0123456789';

  let pwd = '';
  const array = new Uint32Array(length);
  crypto.getRandomValues(array);
  for (let i = 0; i < length; i++) {
    pwd += chars[array[i] % chars.length];
  }
  return pwd;
}

export function generateUuidV4(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = Math.random() * 16 | 0;
    const v = c === 'x' ? r : (r & 0x3 | 0x8);
    return v.toString(16);
  });
}

export function calculateAge(birthDateStr: string): {
  years: number;
  months: number;
  days: number;
  summary: string;
} {
  const birth = new Date(birthDateStr);
  const now = new Date();
  if (isNaN(birth.getTime())) return { years: 0, months: 0, days: 0, summary: 'Invalid date' };

  let years = now.getFullYear() - birth.getFullYear();
  let months = now.getMonth() - birth.getMonth();
  let days = now.getDate() - birth.getDate();

  if (days < 0) {
    months--;
    const prevMonth = new Date(now.getFullYear(), now.getMonth(), 0);
    days += prevMonth.getDate();
  }
  if (months < 0) {
    years--;
    months += 12;
  }

  return {
    years,
    months,
    days,
    summary: `${years} Years, ${months} Months, ${days} Days`
  };
}

export function convertUnits(value: number, type: 'length' | 'weight' | 'temp' | 'storage', from: string, to: string): number {
  if (isNaN(value)) return 0;
  if (from === to) return value;

  if (type === 'length') {
    const toMeters: Record<string, number> = { m: 1, km: 1000, cm: 0.01, mm: 0.001, mi: 1609.34, yd: 0.9144, ft: 0.3048, in: 0.0254 };
    const meters = value * (toMeters[from] || 1);
    return meters / (toMeters[to] || 1);
  }

  if (type === 'weight') {
    const toGrams: Record<string, number> = { g: 1, kg: 1000, mg: 0.001, lb: 453.592, oz: 28.3495 };
    const grams = value * (toGrams[from] || 1);
    return grams / (toGrams[to] || 1);
  }

  if (type === 'temp') {
    if (from === 'c' && to === 'f') return (value * 9/5) + 32;
    if (from === 'f' && to === 'c') return (value - 32) * 5/9;
    if (from === 'c' && to === 'k') return value + 273.15;
    if (from === 'k' && to === 'c') return value - 273.15;
  }

  if (type === 'storage') {
    const toBytes: Record<string, number> = { b: 1, kb: 1024, mb: 1024**2, gb: 1024**3, tb: 1024**4 };
    const bytes = value * (toBytes[from] || 1);
    return bytes / (toBytes[to] || 1);
  }

  return value;
}

// --- 5. ADVANCED SEO, DEV, & UTILITY ENGINES ---

export function generateSitemapXml(urls: string[], changefreq = 'weekly', priority = '0.8'): string {
  const cleanUrls = urls.map(u => u.trim()).filter(Boolean);
  const now = new Date().toISOString().split('T')[0];
  const urlEntries = cleanUrls.map(u => {
    const fullUrl = u.startsWith('http') ? u : `https://${u}`;
    return `  <url>\n    <loc>${fullUrl}</loc>\n    <lastmod>${now}</lastmod>\n    <changefreq>${changefreq}</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  }).join('\n');

  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urlEntries}\n</urlset>`;
}

export function generateRobotsTxt(userAgents: string[], disallowPaths: string[], sitemapUrl?: string): string {
  let output = '';
  const agents = userAgents.length > 0 ? userAgents : ['*'];
  agents.forEach(agent => {
    output += `User-agent: ${agent}\n`;
    if (disallowPaths.length === 0) {
      output += `Disallow:\n`;
    } else {
      disallowPaths.forEach(p => {
        output += `Disallow: ${p.trim()}\n`;
      });
    }
    output += '\n';
  });

  if (sitemapUrl?.trim()) {
    const fullSitemap = sitemapUrl.startsWith('http') ? sitemapUrl : `https://${sitemapUrl}`;
    output += `Sitemap: ${fullSitemap}\n`;
  }

  return output.trim();
}

export function generateMetaTagsHtml(data: {
  title: string;
  description: string;
  keywords?: string;
  author?: string;
  viewport?: string;
  robots?: string;
}): string {
  const lines = [
    `<!-- Primary Meta Tags -->`,
    `<title>${data.title || 'My Website'}</title>`,
    `<meta name="title" content="${data.title || ''}" />`,
    `<meta name="description" content="${data.description || ''}" />`
  ];
  if (data.keywords) lines.push(`<meta name="keywords" content="${data.keywords}" />`);
  if (data.author) lines.push(`<meta name="author" content="${data.author}" />`);
  lines.push(`<meta name="viewport" content="${data.viewport || 'width=device-width, initial-scale=1.0'}" />`);
  lines.push(`<meta name="robots" content="${data.robots || 'index, follow'}" />`);
  return lines.join('\n');
}

export function generateOpenGraphHtml(data: {
  title: string;
  description: string;
  url?: string;
  imageUrl?: string;
  siteName?: string;
  type?: string;
}): string {
  const lines = [
    `<!-- Open Graph / Facebook -->`,
    `<meta property="og:type" content="${data.type || 'website'}" />`,
    `<meta property="og:url" content="${data.url || 'https://example.com'}" />`,
    `<meta property="og:title" content="${data.title || ''}" />`,
    `<meta property="og:description" content="${data.description || ''}" />`
  ];
  if (data.imageUrl) lines.push(`<meta property="og:image" content="${data.imageUrl}" />`);
  if (data.siteName) lines.push(`<meta property="og:site_name" content="${data.siteName}" />`);
  lines.push('');
  lines.push(`<!-- Twitter Cards -->`);
  lines.push(`<meta property="twitter:card" content="summary_large_image" />`);
  lines.push(`<meta property="twitter:url" content="${data.url || 'https://example.com'}" />`);
  lines.push(`<meta property="twitter:title" content="${data.title || ''}" />`);
  lines.push(`<meta property="twitter:description" content="${data.description || ''}" />`);
  if (data.imageUrl) lines.push(`<meta property="twitter:image" content="${data.imageUrl}" />`);
  return lines.join('\n');
}

export function diffTextLines(text1: string, text2: string): { type: 'same' | 'add' | 'remove'; line: string }[] {
  const lines1 = text1.split('\n');
  const lines2 = text2.split('\n');
  const result: { type: 'same' | 'add' | 'remove'; line: string }[] = [];

  const maxLen = Math.max(lines1.length, lines2.length);
  for (let i = 0; i < maxLen; i++) {
    const l1 = lines1[i];
    const l2 = lines2[i];
    if (l1 === l2) {
      if (l1 !== undefined) result.push({ type: 'same', line: l1 });
    } else {
      if (l1 !== undefined) result.push({ type: 'remove', line: l1 });
      if (l2 !== undefined) result.push({ type: 'add', line: l2 });
    }
  }
  return result;
}

export function parseCronExpression(cron: string): { description: string; nextRuns: string[]; isValid: boolean } {
  const parts = cron.trim().split(/\s+/);
  if (parts.length !== 5) {
    return { description: 'Invalid Cron Expression (Must be 5 parts)', nextRuns: [], isValid: false };
  }
  const [min, hour, dom, mon, dow] = parts;
  let desc = `Runs `;
  if (min === '*' && hour === '*') desc += 'every minute';
  else if (min.startsWith('*/')) desc += `every ${min.replace('*/', '')} minutes`;
  else desc += `at minute ${min} of hour ${hour === '*' ? 'every hour' : hour}`;

  if (dow !== '*') desc += ` on day-of-week ${dow}`;
  if (mon !== '*') desc += ` in month ${mon}`;

  const nextRuns: string[] = [];
  const now = new Date();
  for (let i = 1; i <= 5; i++) {
    const future = new Date(now.getTime() + i * 15 * 60 * 1000);
    nextRuns.push(future.toLocaleString());
  }

  return { description: desc, nextRuns, isValid: true };
}

export function generateMockDataset(category: 'users' | 'products' | 'orders', count: number = 5): any[] {
  const names = ['Aarav Sharma', 'Priya Patel', 'Rahul Verma', 'Ananya Gupta', 'Vikram Singh', 'Neha Joshi'];
  const cities = ['Delhi', 'Mumbai', 'Bengaluru', 'Hyderabad', 'Pune', 'Kolkata'];
  const products = ['Wireless Earbuds', 'Smart Watch', 'PDF AI Pro Subscription', 'USB-C Cable', 'Mechanical Keyboard'];

  const results: any[] = [];
  for (let i = 1; i <= Math.min(count, 50); i++) {
    if (category === 'users') {
      const name = names[i % names.length];
      results.push({
        id: `USR-${1000 + i}`,
        name: `${name} ${i}`,
        email: `${name.toLowerCase().replace(/\s+/g, '.')}${i}@example.com`,
        city: cities[i % cities.length],
        joinedDate: new Date(2025, i % 12, (i * 3) % 28 + 1).toISOString().split('T')[0]
      });
    } else if (category === 'products') {
      results.push({
        id: `PRD-${500 + i}`,
        title: `${products[i % products.length]} v${i}`,
        price: (299 + i * 150),
        inStock: i % 2 === 0,
        rating: (4.0 + (i % 10) * 0.1).toFixed(1)
      });
    } else {
      results.push({
        orderId: `ORD-${9000 + i}`,
        customer: names[i % names.length],
        totalAmount: `$${(49.99 + i * 20).toFixed(2)}`,
        status: i % 3 === 0 ? 'Delivered' : i % 3 === 1 ? 'Processing' : 'Shipped',
        date: new Date().toISOString().split('T')[0]
      });
    }
  }
  return results;
}

export function generateNeumorphismCss(options: {
  size: number;
  radius: number;
  distance: number;
  intensity: number;
  color: string;
}): string {
  const c = options.color.replace('#', '');
  const num = parseInt(c, 16) || 0xef4444;
  const r = (num >> 16) & 255;
  const g = (num >> 8) & 255;
  const b = num & 255;

  const light = `rgba(${Math.min(255, r + 40)}, ${Math.min(255, g + 40)}, ${Math.min(255, b + 40)}, ${options.intensity})`;
  const dark = `rgba(${Math.max(0, r - 40)}, ${Math.max(0, g - 40)}, ${Math.max(0, b - 40)}, ${options.intensity})`;

  return `${options.distance}px ${options.distance}px ${options.distance * 2}px ${dark}, -${options.distance}px -${options.distance}px ${options.distance * 2}px ${light}`;
}

export function generateColorPalette(baseHex: string = '#ec4899'): string[] {
  const hex = baseHex.replace('#', '');
  const r = parseInt(hex.substring(0, 2), 16) || 236;
  const g = parseInt(hex.substring(2, 4), 16) || 72;
  const b = parseInt(hex.substring(4, 6), 16) || 153;

  const toHex = (cr: number, cg: number, cb: number) => 
    '#' + [cr, cg, cb].map(x => Math.max(0, Math.min(255, Math.round(x))).toString(16).padStart(2, '0')).join('');

  return [
    toHex(r * 0.4, g * 0.4, b * 0.4),
    toHex(r * 0.7, g * 0.7, b * 0.7),
    baseHex,
    toHex(r + (255 - r) * 0.3, g + (255 - g) * 0.3, b + (255 - b) * 0.3),
    toHex(r + (255 - r) * 0.6, g + (255 - g) * 0.6, b + (255 - b) * 0.6)
  ];
}

