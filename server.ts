import express from "express";
import path from "path";
import fs from "fs";
import child_process from "child_process";
import util from "util";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

const execFilePromise = util.promisify(child_process.execFile);

const MAX_UPLOAD_BYTES = 35 * 1024 * 1024; // 35MB decoded binary limit
const TEMP_CONVERSION_DIR = path.resolve(process.cwd(), "temp_conversions");

const FFMPEG_AUDIO_TARGETS: Record<string, { ext: string; mime: string; args: string[] }> = {
  mp3: { ext: "mp3", mime: "audio/mpeg", args: ["-vn", "-c:a", "libmp3lame", "-b:a", "192k"] },
  wav: { ext: "wav", mime: "audio/wav", args: ["-vn", "-c:a", "pcm_s16le"] },
  aac: { ext: "aac", mime: "audio/aac", args: ["-vn", "-c:a", "aac", "-b:a", "192k"] },
  flac: { ext: "flac", mime: "audio/flac", args: ["-vn", "-c:a", "flac"] },
  ogg: { ext: "ogg", mime: "audio/ogg", args: ["-vn", "-c:a", "libvorbis", "-q:a", "5"] },
  opus: { ext: "opus", mime: "audio/opus", args: ["-vn", "-c:a", "libopus", "-b:a", "128k"] },
  m4a: { ext: "m4a", mime: "audio/mp4", args: ["-vn", "-c:a", "aac", "-b:a", "192k"] },
  wma: { ext: "wma", mime: "audio/x-ms-wma", args: ["-vn", "-c:a", "wmav2", "-b:a", "192k"] },
  aiff: { ext: "aiff", mime: "audio/aiff", args: ["-vn", "-c:a", "pcm_s16be"] },
  ac3: { ext: "ac3", mime: "audio/ac3", args: ["-vn", "-c:a", "ac3", "-b:a", "192k"] },
};

const FFMPEG_VIDEO_TARGETS: Record<string, { ext: string; mime: string; args: string[] }> = {
  mp4: { ext: "mp4", mime: "video/mp4", args: ["-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac", "-movflags", "+faststart"] },
  webm: { ext: "webm", mime: "video/webm", args: ["-c:v", "libvpx", "-b:v", "1M", "-c:a", "libvorbis"] },
  mkv: { ext: "mkv", mime: "video/x-matroska", args: ["-c:v", "libx264", "-preset", "fast", "-c:a", "aac"] },
  avi: { ext: "avi", mime: "video/x-msvideo", args: ["-c:v", "mpeg4", "-q:v", "5", "-c:a", "libmp3lame"] },
  mov: { ext: "mov", mime: "video/quicktime", args: ["-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac"] },
  wmv: { ext: "wmv", mime: "video/x-ms-wmv", args: ["-c:v", "wmv2", "-c:a", "wmav2"] },
  flv: { ext: "flv", mime: "video/x-flv", args: ["-c:v", "flv", "-c:a", "libmp3lame", "-ar", "44100"] },
  mpeg: { ext: "mpeg", mime: "video/mpeg", args: ["-c:v", "mpeg2video", "-q:v", "5", "-c:a", "mp2"] },
  mpg: { ext: "mpg", mime: "video/mpeg", args: ["-c:v", "mpeg2video", "-q:v", "5", "-c:a", "mp2"] },
  "3gp": { ext: "3gp", mime: "video/3gpp", args: ["-vf", "scale=352:288:force_original_aspect_ratio=decrease,pad=ceil(iw/2)*2:ceil(ih/2)*2", "-c:v", "mpeg4", "-c:a", "aac", "-ar", "44100"] },
  m4v: { ext: "m4v", mime: "video/x-m4v", args: ["-c:v", "libx264", "-preset", "fast", "-pix_fmt", "yuv420p", "-c:a", "aac"] },
  ts: { ext: "ts", mime: "video/mp2t", args: ["-c:v", "libx264", "-preset", "fast", "-c:a", "aac", "-f", "mpegts"] },
  mts: { ext: "mts", mime: "video/mp2t", args: ["-c:v", "libx264", "-preset", "fast", "-c:a", "aac", "-f", "mpegts"] },
  vob: { ext: "vob", mime: "video/x-ms-vob", args: ["-c:v", "mpeg2video", "-c:a", "ac3", "-f", "vob"] },
  gif: { ext: "gif", mime: "image/gif", args: ["-vf", "fps=10,scale=480:-1:flags=lanczos"] },
};

const IMAGEMAGICK_TARGETS: Record<string, { ext: string; mime: string }> = {
  jpg: { ext: "jpg", mime: "image/jpeg" },
  jpeg: { ext: "jpeg", mime: "image/jpeg" },
  png: { ext: "png", mime: "image/png" },
  webp: { ext: "webp", mime: "image/webp" },
  gif: { ext: "gif", mime: "image/gif" },
  bmp: { ext: "bmp", mime: "image/bmp" },
  tiff: { ext: "tiff", mime: "image/tiff" },
  tif: { ext: "tif", mime: "image/tiff" },
  ico: { ext: "ico", mime: "image/x-icon" },
  avif: { ext: "avif", mime: "image/avif" },
  heic: { ext: "heic", mime: "image/heic" },
  heif: { ext: "heif", mime: "image/heif" },
  jp2: { ext: "jp2", mime: "image/jp2" },
  psd: { ext: "psd", mime: "image/vnd.adobe.photoshop" },
  tga: { ext: "tga", mime: "image/x-tga" },
  dds: { ext: "dds", mime: "image/vnd.ms-dds" },
};

const AUDIO_SOURCE_SET = new Set(["mp3", "wav", "aac", "flac", "ogg", "opus", "m4a", "wma", "aiff", "ac3", "amr", "alac"]);
const VIDEO_SOURCE_SET = new Set(["mp4", "mkv", "avi", "mov", "wmv", "flv", "webm", "mpeg", "mpg", "3gp", "m4v", "ts", "mts", "vob"]);
const IMAGE_SOURCE_SET = new Set(["jpg", "jpeg", "png", "webp", "gif", "bmp", "tiff", "tif", "ico", "avif", "heic", "heif", "jp2", "psd", "tga", "dds"]);

function isBlockedExecutableBuffer(buf: Buffer): boolean {
  if (buf.length < 4) return false;
  // Windows PE (MZ), Linux ELF, macOS Mach-O
  if (buf[0] === 0x4d && buf[1] === 0x5a) return true;
  if (buf[0] === 0x7f && buf[1] === 0x45 && buf[2] === 0x4c && buf[3] === 0x46) return true;
  if (buf[0] === 0xfe && buf[1] === 0xed && buf[2] === 0xfa && (buf[3] === 0xce || buf[3] === 0xcf)) return true;
  if (buf[0] === 0xcf && buf[1] === 0xfa && buf[2] === 0xed && buf[3] === 0xfe) return true;
  return false;
}

function resolveSafeTempPath(fileName: string): string {
  const safeName = path.basename(fileName).replace(/[^a-zA-Z0-9_.-]/g, "_");
  const resolved = path.resolve(TEMP_CONVERSION_DIR, safeName);
  if (!resolved.startsWith(TEMP_CONVERSION_DIR + path.sep)) {
    throw new Error("Invalid file path");
  }
  return resolved;
}

async function checkBinaryExists(bin: string, versionArg: string): Promise<boolean> {
  try {
    await execFilePromise(bin, [versionArg], { timeout: 3000 });
    return true;
  } catch {
    return false;
  }
}

async function resolveBinary(candidates: string[], versionArg: string): Promise<string | null> {
  for (const bin of candidates) {
    if (await checkBinaryExists(bin, versionArg)) {
      return bin;
    }
  }
  return null;
}

let cachedImBin: { bin: string | null; checkedAt: number } | null = null;
async function resolveImageMagickBinary(): Promise<string | null> {
  if (cachedImBin && Date.now() - cachedImBin.checkedAt < 60_000) {
    return cachedImBin.bin;
  }
  // On Windows, bare "convert" invokes System32\convert.exe (disk utility), not ImageMagick.
  const candidates = process.platform === "win32" ? ["magick"] : ["magick", "convert"];
  const bin = await resolveBinary(candidates, "-version");
  cachedImBin = { bin, checkedAt: Date.now() };
  return bin;
}

let cachedGsBin: { bin: string | null; checkedAt: number } | null = null;
async function resolveGhostscriptBinary(): Promise<string | null> {
  if (cachedGsBin && Date.now() - cachedGsBin.checkedAt < 60_000) {
    return cachedGsBin.bin;
  }
  const candidates = process.platform === "win32" ? ["gswin64c", "gswin32c", "gs"] : ["gs"];
  const bin = await resolveBinary(candidates, "-v");
  cachedGsBin = { bin, checkedAt: Date.now() };
  return bin;
}

let cachedBinaryStatus: { ffmpeg: boolean; imagemagick: boolean; libreoffice: boolean; checkedAt: number } | null = null;

async function getBinaryStatus() {
  if (cachedBinaryStatus && Date.now() - cachedBinaryStatus.checkedAt < 60_000) {
    return cachedBinaryStatus;
  }
  const [ffmpeg, imagemagick, libreoffice] = await Promise.all([
    checkBinaryExists("ffmpeg", "-version"),
    resolveImageMagickBinary().then(Boolean),
    checkBinaryExists("soffice", "--version"),
  ]);
  cachedBinaryStatus = { ffmpeg, imagemagick, libreoffice, checkedAt: Date.now() };
  return cachedBinaryStatus;
}

dotenv.config();

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json({ limit: "50mb" }));

  // Health Check Route
  app.get("/api/health", async (_req, res) => {
    const bins = await getBinaryStatus();
    res.json({
      status: "ok",
      timestamp: new Date().toISOString(),
      engines: {
        ffmpeg: bins.ffmpeg,
        imagemagick: bins.imagemagick,
        libreoffice: bins.libreoffice,
      },
    });
  });

  // Universal Converter Capabilities Route
  app.get("/api/universal-convert/capabilities", async (_req, res) => {
    const bins = await getBinaryStatus();
    res.json({
      online: true,
      ffmpeg: bins.ffmpeg,
      imagemagick: bins.imagemagick,
      libreoffice: bins.libreoffice,
      audioTargets: bins.ffmpeg ? Object.keys(FFMPEG_AUDIO_TARGETS) : [],
      videoTargets: bins.ffmpeg ? Object.keys(FFMPEG_VIDEO_TARGETS) : [],
      imageTargets: bins.imagemagick ? Object.keys(IMAGEMAGICK_TARGETS) : [],
    });
  });

  // Shared Gemini client setup
  const getAiClient = () => {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return null;
    return new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  };

  // Route 1: Document Structure Split Detection
  app.post("/api/ai-split-detect", async (req, res) => {
    try {
      const { text, type } = req.body;
      if (!text) return res.status(400).json({ error: "Text is required" });

      const ai = getAiClient();
      if (ai) {
        try {
          const prompt = `Analyze the following document (type: ${type}) and identify the primary structural delimiters that mark new sections, chapters, or semantic shifts.
Return ONLY a JSON array of exact string literals that can be used to split the document. For example, if it's a markdown file, return ["# ", "## "]. If it's a novel, return ["Chapter 1", "Chapter 2", "Chapter 3"].
Return ONLY a valid JSON array of strings. Do not include any other formatting.

Document preview:
${text.substring(0, 30000)}`;

          const response = await ai.models.generateContent({
            model: "gemini-4-hydrogen",
            contents: prompt,
          });

          const cleaned = (response.text || "").replace(/```json/g, "").replace(/```/g, "").trim();
          const splitPoints = JSON.parse(cleaned);
          if (Array.isArray(splitPoints) && splitPoints.length > 0) {
            return res.json({ splitPoints });
          }
        } catch (apiErr) {
          console.warn("Gemini API call failed, falling back to heuristic parsing:", apiErr);
        }
      }

      // Intelligent structural fallback
      let fallbackSplits: string[] = [];
      if (type === 'md' || type === 'markdown') {
        const mdHeaders = text.match(/^(#{1,3}\s+[^\n]+)/gm);
        if (mdHeaders && mdHeaders.length > 1) {
          fallbackSplits = (Array.from(new Set(mdHeaders)) as string[]).slice(0, 15);
        } else {
          fallbackSplits = ["# ", "## ", "### "];
        }
      } else if (type === 'json') {
        fallbackSplits = ['},\n  {', '},\n{', '},{'];
      } else if (type === 'py' || type === 'js') {
        const funcs = text.match(/^(def\s+\w+|function\s+\w+|class\s+\w+|const\s+\w+\s*=\s*(?:async\s*)?\()/gm);
        if (funcs && funcs.length > 1) {
          fallbackSplits = (Array.from(new Set(funcs)) as string[]).slice(0, 12);
        } else {
          fallbackSplits = ["def ", "class ", "function "];
        }
      } else {
        const chapters = text.match(/^(Chapter\s+\d+|Section\s+\d+|Part\s+\d+|\d+\.\s+[A-Z])/gim);
        if (chapters && chapters.length > 1) {
          fallbackSplits = (Array.from(new Set(chapters)) as string[]).slice(0, 15);
        } else {
          fallbackSplits = ["Chapter 1", "Chapter 2", "Section 1", "---"];
        }
      }

      return res.json({ splitPoints: fallbackSplits });
    } catch (error: any) {
      res.status(500).json({ error: error.message || "Failed to analyze document" });
    }
  });

  // Route 2: AI Document Summarizer
  app.post("/api/gemini/summarize", async (req, res) => {
    try {
      const { text, language = "en" } = req.body;
      if (!text || text.trim().length === 0) {
        return res.status(400).json({ error: "Document text is required for summarization." });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({ error: "AI service is currently unconfigured. Please verify process.env.GEMINI_API_KEY." });
      }

      const prompt = `You are an expert document analyst. Analyze the following PDF document text and produce a structured JSON response containing:
1. "title": A concise descriptive document title.
2. "overview": A high-level 2-3 sentence executive summary.
3. "keyPoints": An array of 4 to 8 clear bullet points capturing key facts or findings.
4. "actionItems": An array of any actionable steps, recommendations, or deadlines found in the document (if none, return empty array).

Output Language: ${language === 'hi' ? 'Hindi' : 'English'}

Document Content:
${text.substring(0, 40000)}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
        config: {
          responseMimeType: "application/json",
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              overview: { type: Type.STRING },
              keyPoints: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              },
              actionItems: {
                type: Type.ARRAY,
                items: { type: Type.STRING }
              }
            },
            required: ["title", "overview", "keyPoints", "actionItems"]
          }
        }
      });

      const parsed = JSON.parse(response.text || "{}");
      return res.json(parsed);
    } catch (error: any) {
      console.error("Gemini summarize error:", error);
      res.status(500).json({ error: error.message || "Failed to summarize document." });
    }
  });

  // Route 3: AI Document Q&A Chat
  app.post("/api/gemini/chat", async (req, res) => {
    try {
      const { text, question, history = [] } = req.body;
      if (!text || !question) {
        return res.status(400).json({ error: "Document context and user question are required." });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({ error: "AI service is currently unconfigured." });
      }

      const systemInstruction = `You are PDF AI Assistant. Answer the user's question accurately based strictly on the provided PDF document context.
If the answer cannot be determined from the document, politely inform the user while offering reasonable context. Keep answers clear, direct, and well-structured with markdown where helpful.

DOCUMENT CONTEXT:
${text.substring(0, 45000)}`;

      const formattedHistory = history.map((msg: any) => ({
        role: msg.sender === 'user' ? 'user' : 'model',
        parts: [{ text: msg.text }]
      }));

      const chat = ai.chats.create({
        model: "gemini-4-hydrogen",
        config: {
          systemInstruction,
        },
        history: formattedHistory
      });

      const response = await chat.sendMessage({ message: question });
      return res.json({ answer: response.text });
    } catch (error: any) {
      console.error("Gemini chat error:", error);
      res.status(500).json({ error: error.message || "Failed to get AI answer." });
    }
  });

  // Route 4: AI Document Translator
  app.post("/api/gemini/translate", async (req, res) => {
    try {
      const { text, targetLanguage = "Hindi" } = req.body;
      if (!text) {
        return res.status(400).json({ error: "Document text is required for translation." });
      }

      const ai = getAiClient();
      if (!ai) {
        return res.status(503).json({ error: "AI service is currently unconfigured." });
      }

      const prompt = `Translate the following text into ${targetLanguage}. Maintain paragraph structure, headings, bullet points, and original formatting accurately. Do not add introductory conversational filler.

TEXT TO TRANSLATE:
${text.substring(0, 35000)}`;

      const response = await ai.models.generateContent({
        model: "gemini-4-hydrogen",
        contents: prompt,
      });

      return res.json({ translatedText: response.text });
    } catch (error: any) {
      console.error("Gemini translate error:", error);
      res.status(500).json({ error: error.message || "Failed to translate document." });
    }
  });

  // Route 5: Universal Server-Side Media & Image Converter (FFmpeg & ImageMagick)
  app.post("/api/universal-convert", async (req, res) => {
    let inputPath = "";
    let outputPath = "";

    try {
      const { fileData, filename = "upload.bin", sourceExt: rawSourceExt = "", targetFormat: rawTarget = "", options = {} } = req.body || {};

      if (!fileData || typeof fileData !== "string") {
        return res.status(400).json({ error: "Missing file payload." });
      }

      const targetFormat = String(rawTarget).toLowerCase().trim();
      const sourceExt = String(rawSourceExt || path.extname(String(filename)).replace(".", "")).toLowerCase().trim();

      if (!/^[a-z0-9]{1,8}$/.test(targetFormat)) {
        return res.status(400).json({ error: "Invalid target format." });
      }

      const buffer = Buffer.from(fileData, "base64");
      if (buffer.length === 0) {
        return res.status(400).json({ error: "Uploaded file is empty (0 bytes)." });
      }
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(413).json({ error: "File exceeds maximum 35MB server conversion limit." });
      }
      if (isBlockedExecutableBuffer(buffer)) {
        return res.status(400).json({ error: "Executable binary files are blocked for security." });
      }

      if (!fs.existsSync(TEMP_CONVERSION_DIR)) {
        fs.mkdirSync(TEMP_CONVERSION_DIR, { recursive: true });
      }

      const bins = await getBinaryStatus();
      const safeBase = path
        .basename(String(filename))
        .replace(/\.[^.]+$/i, "")
        .replace(/[^a-zA-Z0-9_-]/g, "_")
        .slice(0, 80) || "converted";
      const safeSrcExt = /^[a-z0-9]{1,8}$/.test(sourceExt) ? sourceExt : "bin";
      const jobId = `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

      inputPath = resolveSafeTempPath(`${jobId}_in.${safeSrcExt}`);
      fs.writeFileSync(inputPath, buffer);

      // Route A: Audio or Video via FFmpeg
      const isMediaSource = AUDIO_SOURCE_SET.has(safeSrcExt) || VIDEO_SOURCE_SET.has(safeSrcExt);
      const audioTarget = FFMPEG_AUDIO_TARGETS[targetFormat];
      const videoTarget = FFMPEG_VIDEO_TARGETS[targetFormat];

      if (isMediaSource && (audioTarget || (VIDEO_SOURCE_SET.has(safeSrcExt) && videoTarget))) {
        if (!bins.ffmpeg) {
          return res.status(503).json({ error: "FFmpeg engine is not installed on this server." });
        }

        const spec = audioTarget || videoTarget!;
        outputPath = resolveSafeTempPath(`${jobId}_out.${spec.ext}`);

        const ffmpegArgs = ["-y", "-hide_banner", "-loglevel", "error", "-i", inputPath, ...spec.args, outputPath];
        await execFilePromise("ffmpeg", ffmpegArgs, { timeout: 60000, maxBuffer: 4 * 1024 * 1024 });

        if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size === 0) {
          return res.status(422).json({ error: "Conversion produced an empty file. The source media may be corrupted or incompatible." });
        }

        const outBuf = fs.readFileSync(outputPath);
        return res.json({
          success: true,
          fileBase64: outBuf.toString("base64"),
          filename: `${safeBase}.${spec.ext}`,
          mime: spec.mime,
          size: outBuf.length,
          engine: "server-ffmpeg",
        });
      }

      // Route B: Extended Images via ImageMagick
      const imgTarget = IMAGEMAGICK_TARGETS[targetFormat];
      if (IMAGE_SOURCE_SET.has(safeSrcExt) && imgTarget) {
        if (!bins.imagemagick) {
          return res.status(503).json({ error: "ImageMagick engine is not installed on this server." });
        }

        outputPath = resolveSafeTempPath(`${jobId}_out.${imgTarget.ext}`);
        // Flatten first frame for multi-layer formats like PSD when exporting to flat images
        const inputArg = safeSrcExt === "psd" ? `${inputPath}[0]` : inputPath;
        const imArgs: string[] = [inputArg];

        if (options && typeof options === "object") {
          const rot = Number(options.rotation);
          if (rot === 90 || rot === 180 || rot === 270) {
            imArgs.push("-rotate", String(rot));
          }
          const maxW = Number(options.maxWidth);
          if (Number.isFinite(maxW) && maxW >= 64 && maxW <= 8000) {
            imArgs.push("-resize", `${Math.round(maxW)}x>`);
          }
          if (options.grayscale === true) {
            imArgs.push("-colorspace", "Gray");
          }
          const q = Number(options.quality);
          if (Number.isFinite(q) && q > 0 && q <= 1) {
            imArgs.push("-quality", String(Math.max(10, Math.min(100, Math.round(q * 100)))));
          }
        }

        if (imgTarget.ext === "ico") {
          imArgs.push("-resize", "256x256>");
        }
        if (imgTarget.ext === "jpg" || imgTarget.ext === "jpeg" || imgTarget.ext === "bmp") {
          imArgs.push("-background", "white", "-alpha", "remove", "-alpha", "off");
        }

        imArgs.push(outputPath);
        const imBin = await resolveImageMagickBinary();
        if (!imBin) {
          return res.status(503).json({
            error: "ImageMagick is not installed on the server. Install ImageMagick (magick) to enable server-side image conversion.",
          });
        }
        await execFilePromise(imBin, imArgs, { timeout: 30000, maxBuffer: 4 * 1024 * 1024 });

        if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size === 0) {
          return res.status(422).json({ error: "Image conversion produced an empty output." });
        }

        const outBuf = fs.readFileSync(outputPath);
        return res.json({
          success: true,
          fileBase64: outBuf.toString("base64"),
          filename: `${safeBase}.${imgTarget.ext}`,
          mime: imgTarget.mime,
          size: outBuf.length,
          engine: "server-imagemagick",
        });
      }

      return res.status(400).json({
        error: `Server conversion from .${safeSrcExt.toUpperCase()} to .${targetFormat.toUpperCase()} is not supported.`,
      });
    } catch (error: any) {
      console.error("Universal convert server error:", error);
      const detail = error?.stderr ? String(error.stderr).slice(0, 260) : error?.message || "Conversion failed.";
      return res.status(422).json({
        error: "Server conversion failed",
        details: detail,
      });
    } finally {
      try {
        if (inputPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      } catch {}
      try {
        if (outputPath && fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
      } catch {}
    }
  });

  // Dedicated Server-Side LibreOffice / unoconv Universal Conversion Endpoint & Word-to-PDF Bridge Alias
  app.post(["/api/convert/libreoffice", "/api/convert/word-to-pdf"], async (req, res) => {
    let inputPath = "";
    let expectedPdfPath = "";
    try {
      const { fileData, filename = "document.docx" } = req.body;
      
      if (!fileData || typeof fileData !== 'string') {
        return res.status(400).json({
          error: "Invalid input",
          details: "Missing or invalid 'fileData' base64 string in request body."
        });
      }

      const buffer = Buffer.from(fileData, 'base64');
      if (buffer.length === 0) {
        return res.status(400).json({
          error: "Empty File",
          details: "Uploaded file is 0 bytes and cannot be converted."
        });
      }
      if (buffer.length > MAX_UPLOAD_BYTES) {
        return res.status(413).json({
          error: "File Too Large",
          details: "Uploaded file exceeds 35MB server limit."
        });
      }
      if (isBlockedExecutableBuffer(buffer)) {
        return res.status(400).json({
          error: "Blocked File",
          details: "Executable binaries are not permitted."
        });
      }

      if (!fs.existsSync(TEMP_CONVERSION_DIR)) fs.mkdirSync(TEMP_CONVERSION_DIR, { recursive: true });

      const fileId = Date.now() + '_' + Math.random().toString(36).substring(2, 8);
      const cleanBaseName = path.basename(String(filename)).replace(/[^a-zA-Z0-9_.-]/g, '_');
      inputPath = resolveSafeTempPath(`${fileId}_${cleanBaseName}`);
      const pdfFileName = `${fileId}_${cleanBaseName.replace(/\.[^.]+$/i, '')}.pdf`;
      expectedPdfPath = resolveSafeTempPath(pdfFileName);

      fs.writeFileSync(inputPath, buffer);

      const cliCalls: Array<{ bin: string; args: string[] }> = [
        { bin: "soffice", args: ["--headless", "--convert-to", "pdf", "--outdir", TEMP_CONVERSION_DIR, inputPath] },
        { bin: "libreoffice", args: ["--headless", "--convert-to", "pdf", "--outdir", TEMP_CONVERSION_DIR, inputPath] },
        { bin: "unoconv", args: ["-f", "pdf", "-o", expectedPdfPath, inputPath] },
      ];

      let libreSuccess = false;
      let lastError = "";

      for (const call of cliCalls) {
        try {
          await execFilePromise(call.bin, call.args, { timeout: 15000 });
          if (fs.existsSync(expectedPdfPath) && fs.statSync(expectedPdfPath).size > 0) {
            libreSuccess = true;
            break;
          }
        } catch (cmdErr: any) {
          lastError = cmdErr.message || String(cmdErr);
        }
      }

      if (libreSuccess && fs.existsSync(expectedPdfPath)) {
        const pdfBuffer = fs.readFileSync(expectedPdfPath);

        // Respond with binary stream if client requested PDF or JSON payload
        const acceptHeader = req.headers.accept || '';
        if (acceptHeader.includes('application/pdf')) {
          res.setHeader('Content-Type', 'application/pdf');
          res.setHeader('Content-Disposition', `attachment; filename="${cleanBaseName.replace(/\.[^.]+$/i, '')}.pdf"`);
          return res.send(pdfBuffer);
        }

        return res.json({
          success: true,
          pdfBase64: pdfBuffer.toString('base64'),
          filename: `${cleanBaseName.replace(/\.[^.]+$/i, '')}.pdf`,
          size: pdfBuffer.length,
          method: 'libreoffice-unoconv-bridge',
        });
      }

      return res.status(422).json({
        error: "Conversion Failed",
        details: "LibreOffice/unoconv CLI engine could not parse document. File may be encrypted, corrupted, or LibreOffice service is offline.",
        lastError
      });

    } catch (error: any) {
      console.error("LibreOffice conversion endpoint error:", error);
      return res.status(500).json({
        error: "Internal Server Error",
        details: error.message || "An unexpected error occurred during document conversion."
      });
    } finally {
      try {
        if (inputPath && fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      } catch {}
      try {
        if (expectedPdfPath && fs.existsSync(expectedPdfPath)) fs.unlinkSync(expectedPdfPath);
      } catch {}
    }
  });

  // ============================================================================
  // SEJDA-GRADE SERVER PDF ENGINES (Ghostscript: Protect, Unlock, Repair, Grayscale)
  // ============================================================================
  async function runGhostscriptPdfOp(
    fileData: string,
    extraArgs: string[],
    errorContext: string
  ): Promise<Buffer> {
    if (!fileData || typeof fileData !== "string") {
      throw Object.assign(new Error("Missing PDF payload."), { status: 400 });
    }
    const buffer = Buffer.from(fileData, "base64");
    if (buffer.length === 0) {
      throw Object.assign(new Error("Uploaded PDF file is empty."), { status: 400 });
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw Object.assign(new Error("PDF exceeds 35MB server processing limit."), { status: 413 });
    }
    if (isBlockedExecutableBuffer(buffer)) {
      throw Object.assign(new Error("Executable files are not allowed."), { status: 400 });
    }

    if (!fs.existsSync(TEMP_CONVERSION_DIR)) {
      fs.mkdirSync(TEMP_CONVERSION_DIR, { recursive: true });
    }

    const jobId = `gs_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const inputPath = resolveSafeTempPath(`${jobId}_in.pdf`);
    const outputPath = resolveSafeTempPath(`${jobId}_out.pdf`);

    try {
      fs.writeFileSync(inputPath, buffer);
      const args = [
        "-q",
        "-dNOPAUSE",
        "-dBATCH",
        "-dSAFER",
        "-sDEVICE=pdfwrite",
        ...extraArgs,
        `-sOutputFile=${outputPath}`,
        inputPath,
      ];
      const gsBin = await resolveGhostscriptBinary();
      if (!gsBin) {
        throw Object.assign(
          new Error("Ghostscript is not installed on the server. Install Ghostscript (gswin64c on Windows or gs on Linux/macOS) and restart the server."),
          { status: 503 }
        );
      }
      await execFilePromise(gsBin, args, { timeout: 30000, maxBuffer: 4 * 1024 * 1024 });
      if (!fs.existsSync(outputPath) || fs.statSync(outputPath).size === 0) {
        throw Object.assign(new Error(`${errorContext} produced an empty PDF.`), { status: 422 });
      }
      return fs.readFileSync(outputPath);
    } finally {
      try {
        if (fs.existsSync(inputPath)) fs.unlinkSync(inputPath);
      } catch {}
      try {
        if (fs.existsSync(outputPath)) fs.unlinkSync(outputPath);
      } catch {}
    }
  }

  app.post("/api/pdf/protect", async (req, res) => {
    try {
      const {
        fileData,
        userPassword = "",
        ownerPassword = "",
        allowPrint = true,
        allowCopy = false,
        allowModify = false,
      } = req.body || {};

      const cleanUser = String(userPassword ?? "").slice(0, 128);
      const rawOwner = String(ownerPassword ?? "").slice(0, 128);
      if (!cleanUser.trim() && !rawOwner.trim()) {
        return res.status(400).json({ error: "Please provide a password to protect the PDF." });
      }
      const cleanOwner = rawOwner || cleanUser;

      // Compute standard PDF permissions bitmask (negative 32-bit signed integer per PDF spec)
      let perms = -3904; // base restricted mask
      if (allowPrint) perms |= 4 | 2048; // low & high resolution printing
      if (allowModify) perms |= 8 | 32 | 256 | 1024;
      if (allowCopy) perms |= 16 | 512;

      const gsArgs = [
        `-sOwnerPassword=${cleanOwner}`,
        ...(cleanUser ? [`-sUserPassword=${cleanUser}`] : []),
        "-dEncryptionR=3",
        "-dKeyLength=128",
        `-dPermissions=${perms}`,
      ];

      const outBuf = await runGhostscriptPdfOp(fileData, gsArgs, "PDF encryption");
      return res.json({
        success: true,
        pdfBase64: outBuf.toString("base64"),
        size: outBuf.length,
        engine: "ghostscript-rc4-128",
      });
    } catch (err: any) {
      const status = err?.status || 422;
      return res.status(status).json({
        error: err?.message || "Failed to encrypt PDF.",
      });
    }
  });

  app.post("/api/pdf/unlock", async (req, res) => {
    try {
      const { fileData, password = "" } = req.body || {};
      const cleanPwd = String(password ?? "").slice(0, 128);
      const gsArgs = cleanPwd ? [`-sPDFPassword=${cleanPwd}`] : [];
      const outBuf = await runGhostscriptPdfOp(fileData, gsArgs, "PDF decryption");
      return res.json({
        success: true,
        pdfBase64: outBuf.toString("base64"),
        size: outBuf.length,
        engine: "ghostscript-unlock",
      });
    } catch (err: any) {
      const msg = String(err?.stderr || err?.message || "");
      const isBadPwd = /password|invalidaccess/i.test(msg);
      return res.status(err?.status || 422).json({
        error: isBadPwd
          ? "Incorrect PDF password. Please verify the password and try again."
          : err?.message || "Failed to unlock PDF.",
      });
    }
  });

  app.post("/api/pdf/repair", async (req, res) => {
    try {
      const { fileData } = req.body || {};
      const outBuf = await runGhostscriptPdfOp(
        fileData,
        ["-dPDFSETTINGS=/prepress", "-dCompatibilityLevel=1.6"],
        "PDF repair"
      );
      return res.json({
        success: true,
        pdfBase64: outBuf.toString("base64"),
        size: outBuf.length,
        engine: "ghostscript-repair",
      });
    } catch (err: any) {
      return res.status(err?.status || 422).json({
        error: err?.message || "Failed to repair PDF structure.",
      });
    }
  });

  app.post("/api/pdf/grayscale", async (req, res) => {
    try {
      const { fileData } = req.body || {};
      const outBuf = await runGhostscriptPdfOp(
        fileData,
        [
          "-sColorConversionStrategy=Gray",
          "-dProcessColorModel=/DeviceGray",
          "-dCompatibilityLevel=1.5",
        ],
        "PDF grayscale conversion"
      );
      return res.json({
        success: true,
        pdfBase64: outBuf.toString("base64"),
        size: outBuf.length,
        engine: "ghostscript-devicegray",
      });
    } catch (err: any) {
      return res.status(err?.status || 422).json({
        error: err?.message || "Failed to convert PDF to grayscale.",
      });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false, ws: false },
      appType: "spa",
    });

    // When HMR is disabled in middlewareMode, Vite 6's default /@vite/client still
    // attempts to open a WebSocket and rejects with "WebSocket closed without opened."
    // Serve a minimal no-WebSocket shim that preserves CSS injection and HMR no-op APIs.
    app.get("/@vite/client", (_req, res) => {
      res.setHeader("Content-Type", "application/javascript; charset=utf-8");
      res.setHeader("Cache-Control", "no-cache");
      res.send(`const sheetsMap = new Map();
let lastInsertedStyle;
export function updateStyle(id, content) {
  let style = sheetsMap.get(id);
  if (!style) {
    style = document.createElement("style");
    style.setAttribute("type", "text/css");
    style.setAttribute("data-vite-dev-id", id);
    style.textContent = content;
    if (!lastInsertedStyle) {
      document.head.appendChild(style);
      setTimeout(() => { lastInsertedStyle = undefined; }, 0);
    } else {
      lastInsertedStyle.insertAdjacentElement("afterend", style);
    }
    lastInsertedStyle = style;
  } else {
    style.textContent = content;
  }
  sheetsMap.set(id, style);
}
export function removeStyle(id) {
  const style = sheetsMap.get(id);
  if (style) {
    document.head.removeChild(style);
    sheetsMap.delete(id);
  }
}
export function createHotContext() {
  return {
    data: {},
    accept() {},
    acceptExports() {},
    dispose() {},
    prune() {},
    decline() {},
    invalidate() {},
    on() {},
    off() {},
    send() {},
  };
}
export function injectQuery(url, queryToInject) {
  if (!url || (url[0] !== "." && url[0] !== "/")) return url;
  const pathname = url.replace(/[?#].*$/, "");
  const { search, hash } = new URL(url, "http://vite.dev");
  return \`\${pathname}?\${queryToInject}\${search ? "&" + search.slice(1) : ""}\${hash || ""}\`;
}
export class ErrorOverlay extends HTMLElement {}
`);
    });

    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => res.sendFile(path.join(distPath, "index.html")));
  }

  app.listen(PORT, "0.0.0.0", () => console.log(`Server running on http://localhost:${PORT}`));
}

startServer();
