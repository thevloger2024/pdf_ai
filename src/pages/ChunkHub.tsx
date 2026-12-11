import React from 'react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';
import { motion } from 'motion/react';
import { FileText, FileDown, FileCode2, SplitSquareHorizontal } from 'lucide-react';

export default function ChunkHub() {
  const tools = [
    {
      title: 'Chunk PDF',
      desc: 'Chunk a large PDF into smaller files with equal page counts.',
      icon: SplitSquareHorizontal,
      color: 'text-indigo-600',
      bg: 'bg-indigo-50 dark:bg-indigo-500/10',
      link: '/chunk-pdf'
    },
    {
      title: 'Chunk Markdown',
      desc: 'Chunk massive markdown files by lines.',
      icon: FileCode2,
      color: 'text-purple-600',
      bg: 'bg-purple-50 dark:bg-purple-500/10',
      link: '/split-text?type=md'
    },
    {
      title: 'Chunk JSON',
      desc: 'Chunk massive JSON files by lines to prevent freezing.',
      icon: FileCode2,
      color: 'text-yellow-600',
      bg: 'bg-yellow-50 dark:bg-yellow-500/10',
      link: '/split-text?type=json'
    },
    {
      title: 'Chunk Python',
      desc: 'Chunk Python scripts by lines or blocks.',
      icon: FileCode2,
      color: 'text-blue-500',
      bg: 'bg-blue-50 dark:bg-blue-500/10',
      link: '/split-text?type=py'
    },
    {
      title: 'Chunk JavaScript',
      desc: 'Chunk JS files by lines or blocks.',
      icon: FileCode2,
      color: 'text-yellow-500',
      bg: 'bg-yellow-50 dark:bg-yellow-500/10',
      link: '/split-text?type=js'
    }
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 md:py-20">
      <SEO title="Chunk Tools - PDF AI" description="Chunk large PDFs, JSON, Python, JS, and Markdown files." />
      
      <div className="text-center mb-16">
        <h1 className="text-4xl md:text-5xl font-black text-slate-900 dark:text-slate-100 tracking-tight mb-6">
          Chunk <span className="text-transparent bg-clip-text bg-gradient-to-r from-indigo-600 to-indigo-400">Files</span>
        </h1>
        <p className="text-lg text-slate-600 dark:text-slate-400 max-w-2xl mx-auto leading-relaxed">
          Need to break massive files into smaller chunks to bypass file size limits? Choose a tool below.
        </p>
      </div>

      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {tools.map((tool, i) => (
          <motion.div
            key={tool.link}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.1 }}
          >
            <Link 
              to={tool.link}
              className="group flex flex-col h-full bg-white dark:bg-slate-800/90 rounded-2xl p-6 border border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500 hover:shadow-xl transition-all duration-300"
            >
              <div className={`w-14 h-14 rounded-xl ${tool.bg} flex items-center justify-center mb-6 group-hover:scale-110 transition-transform`}>
                <tool.icon className={`w-7 h-7 ${tool.color}`} />
              </div>
              <h3 className="text-xl font-bold text-slate-900 dark:text-slate-100 mb-2">{tool.title}</h3>
              <p className="text-slate-500 dark:text-slate-400 flex-1">{tool.desc}</p>
            </Link>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
