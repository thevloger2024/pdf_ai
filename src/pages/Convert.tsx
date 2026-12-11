import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import { UniversalFileConverterPanel } from '../components/UniversalFileConverterPanel';
import {
  FileImage,
  Presentation,
  Table,
  ArrowRight,
  RefreshCw,
  FileText,
  FileJson,
  Database,
  Code,
  Globe,
  FileCode,
  Image as ImageIcon,
} from 'lucide-react';
import { motion } from 'motion/react';

const convertTools = [
  { id: 'universal', name: 'Universal Any-to-Any', desc: 'Upload any file and convert to PDF, DOCX, XLSX, PNG, JPG, Text, Markdown & more in batch.', icon: RefreshCw, color: 'text-blue-600', bg: 'bg-blue-50', link: '/universal-converter' },
  { id: 'word2pdf', name: 'Word to PDF Converter', desc: 'Convert MS Word documents (.docx, .doc) instantly to PDF with custom margins and encryption.', icon: FileText, color: 'text-blue-600', bg: 'bg-blue-50', link: '/convert/word2pdf' },
  { id: 'jpg2pdf', name: 'JPG to PDF', desc: 'Convert JPG images directly into high-quality PDF documents.', icon: FileImage, color: 'text-orange-600', bg: 'bg-orange-50', link: '/convert/jpg2pdf' },
  { id: 'png2pdf', name: 'PNG to PDF', desc: 'Convert PNG images with transparency support into PDF files.', icon: FileImage, color: 'text-pink-600', bg: 'bg-pink-50', link: '/convert/png2pdf' },
  { id: 'image-to-pdf', name: 'Image to PDF Merger', desc: 'Combine multiple JPG, PNG, and WebP images into a single PDF document.', icon: ImageIcon, color: 'text-amber-600', bg: 'bg-amber-50', link: '/image-to-pdf' },
  { id: 'docx', name: 'PDF to DOCX', desc: 'Convert PDF to Word document (DOCX) ensuring layout preservation.', icon: FileText, color: 'text-indigo-500', bg: 'bg-indigo-50', link: '/convert/docx' },
  { id: 'md2json', name: 'Markdown to JSON', desc: 'Parse Markdown files into structured JSON without data loss.', icon: FileJson, color: 'text-fuchsia-600', bg: 'bg-fuchsia-50', link: '/convert/md2json' },
  { id: 'excel2json', name: 'Excel to JSON', desc: 'Convert Excel sheets (XLSX) reliably into structured JSON.', icon: Database, color: 'text-lime-600', bg: 'bg-lime-50', link: '/convert/excel2json' },
  { id: 'md', name: 'PDF to Markdown', desc: 'Convert your PDF documents into cleanly formatted Markdown files.', icon: FileText, color: 'text-indigo-600', bg: 'bg-indigo-50', link: '/convert/md' },
  { id: 'excel2md', name: 'Excel to Markdown', desc: 'Convert Excel sheets (XLSX) into Markdown tables.', icon: Table, color: 'text-teal-600', bg: 'bg-teal-50', link: '/convert/excel2md' },
  { id: 'txt', name: 'PDF to Text', desc: 'Extract all readable text from your PDF into a simple text file.', icon: FileText, color: 'text-slate-600', bg: 'bg-slate-50', link: '/convert/txt' },
  { id: 'jpg', name: 'PDF to JPG', desc: 'Convert each page of your PDF into high-quality JPG images.', icon: FileImage, color: 'text-orange-600', bg: 'bg-orange-50', link: '/convert/jpg' },
  { id: 'png', name: 'PDF to PNG', desc: 'Convert PDF pages into transparent, high-res PNG images.', icon: FileImage, color: 'text-pink-600', bg: 'bg-pink-50', link: '/convert/png' },
  { id: 'svg', name: 'PDF to SVG', desc: 'Convert PDF pages into scalable vector graphics (SVG).', icon: FileImage, color: 'text-purple-600', bg: 'bg-purple-50', link: '/convert/svg' },
  { id: 'rtf', name: 'PDF to RTF', desc: 'Extract and format PDF text into a Rich Text Format document.', icon: FileText, color: 'text-cyan-600', bg: 'bg-cyan-50', link: '/convert/rtf' },
  { id: 'excel', name: 'PDF to Excel', desc: 'Extract tabular data and text into structured Excel (XLSX) format.', icon: Table, color: 'text-emerald-600', bg: 'bg-emerald-50', link: '/convert/excel' },
  { id: 'ppt', name: 'PDF to PowerPoint', desc: 'Turn your PDF pages into presentation slides effortlessly.', icon: Presentation, color: 'text-rose-600', bg: 'bg-rose-50', link: '/convert/ppt' },
  { id: 'md2html', name: 'Markdown to HTML', desc: 'Convert Markdown to clean, semantic HTML code.', icon: Globe, color: 'text-orange-500', bg: 'bg-orange-50', link: '/convert/md2html' },
  { id: 'md2js', name: 'Markdown to JavaScript', desc: 'Export Markdown content as a JavaScript file.', icon: Code, color: 'text-yellow-600', bg: 'bg-yellow-50', link: '/convert/md2js' },
  { id: 'md2py', name: 'Markdown to Python', desc: 'Convert Markdown to a Python file.', icon: FileCode, color: 'text-blue-600', bg: 'bg-blue-50', link: '/convert/md2py' },
  { id: 'json2js', name: 'JSON to JavaScript', desc: 'Convert JSON data into a JavaScript module.', icon: Code, color: 'text-yellow-500', bg: 'bg-yellow-50', link: '/convert/json2js' },
  { id: 'json2py', name: 'JSON to Python', desc: 'Convert JSON data into a Python dictionary script.', icon: FileCode, color: 'text-blue-500', bg: 'bg-blue-50', link: '/convert/json2py' },
];

export default function Convert() {
  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-16">
      <SEO
        title="Convert Files & PDFs — Universal File Converter"
        description="Convert PDFs, documents, images, audio, video, spreadsheets, and structured data formats seamlessly with Universal File Converter and specialized PDF tools."
      />

      {/* Page Heading */}
      <div className="text-center max-w-3xl mx-auto mb-10">
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          className="w-16 h-16 bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 rounded-2xl flex items-center justify-center mx-auto mb-5"
        >
          <RefreshCw className="w-8 h-8" />
        </motion.div>
        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="text-4xl md:text-5xl font-extrabold text-slate-900 dark:text-slate-100 tracking-tight mb-4"
        >
          Convert Files &amp; PDFs
        </motion.h1>
        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed"
        >
          Start with the Universal File Converter below or choose any dedicated format converter from the full collection.
        </motion.p>
      </div>

      {/* NEW TOP FEATURE: Universal File Converter */}
      <div className="mb-14">
        <UniversalFileConverterPanel compactHeader={true} />
      </div>

      {/* Preserved Specialized Convert Tools Grid */}
      <div className="mb-6 flex items-baseline justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 dark:text-slate-100">
            Dedicated Conversion Tools
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            All {convertTools.length} specialized single-purpose converters remain available below.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {convertTools.map((tool, i) => {
          const Icon = tool.icon;
          return (
            <motion.div
              key={tool.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: Math.min(0.04 * i, 0.4) }}
            >
              <Link
                to={tool.link}
                className="group flex flex-col h-full bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700/50 hover:border-blue-300 hover:shadow-lg transition-all duration-300"
              >
                <div className={`w-14 h-14 rounded-xl ${tool.bg} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                  <Icon className={`w-7 h-7 ${tool.color}`} />
                </div>
                <h3 className="text-xl font-bold text-slate-900 dark:text-slate-200 mb-2">{tool.name}</h3>
                <p className="text-slate-500 dark:text-slate-400 mb-6 flex-1 text-sm">{tool.desc}</p>
                <div className="flex items-center text-blue-600 dark:text-blue-400 font-medium text-sm mt-auto">
                  Start Converting <ArrowRight className="w-4 h-4 ml-1 group-hover:translate-x-1 transition-transform" />
                </div>
              </Link>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
