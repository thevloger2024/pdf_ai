import React, { useState } from 'react';
import { 
  Sparkles, FileText, MessageSquare, Languages, Loader2, 
  X, Copy, Check, Download, ArrowRight, Upload, HelpCircle, FileCheck
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import { toast } from 'react-hot-toast';
import { saveToHistory } from '../lib/storage';
import { logActivity } from '../lib/firebase';
import { User } from '../types';

// Set worker path for pdfjs
pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.mjs`;

interface AiPdfModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: User | null;
  initialFile?: File | null;
}

type TabType = 'summary' | 'chat' | 'translate';

export function AiPdfModal({ isOpen, onClose, user, initialFile }: AiPdfModalProps) {
  const [activeTab, setActiveTab] = useState<TabType>('summary');
  const [file, setFile] = useState<File | null>(initialFile || null);
  const [extractedText, setExtractedText] = useState<string>('');
  const [isExtracting, setIsExtracting] = useState<boolean>(false);
  
  // Summary state
  const [isSummarizing, setIsSummarizing] = useState<boolean>(false);
  const [summaryData, setSummaryData] = useState<{
    title?: string;
    overview?: string;
    keyPoints?: string[];
    actionItems?: string[];
  } | null>(null);

  // Chat state
  const [chatMessages, setChatMessages] = useState<{ sender: 'user' | 'ai'; text: string }[]>([]);
  const [chatInput, setChatInput] = useState<string>('');
  const [isSendingChat, setIsSendingChat] = useState<boolean>(false);

  // Translation state
  const [targetLang, setTargetLang] = useState<string>('Hindi');
  const [translatedText, setTranslatedText] = useState<string>('');
  const [isTranslating, setIsTranslating] = useState<boolean>(false);

  // Copy state
  const [copiedField, setCopiedField] = useState<string | null>(null);

  if (!isOpen) return null;

  const extractTextFromPdf = async (selectedFile: File) => {
    setIsExtracting(true);
    try {
      const arrayBuffer = await selectedFile.arrayBuffer();
      const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
      let fullText = '';
      const maxPages = Math.min(pdf.numPages, 30); // Max 30 pages for performance

      for (let i = 1; i <= maxPages; i++) {
        const page = await pdf.getPage(i);
        const textContent = await page.getTextContent();
        const pageText = textContent.items.map((item: any) => item.str).join(' ');
        fullText += `--- Page ${i} ---\n` + pageText + '\n\n';
      }

      if (!fullText.trim()) {
        throw new Error("Could not extract readable text from PDF. It might be a scanned image.");
      }

      setExtractedText(fullText);
      setFile(selectedFile);
      toast.success(`Extracted text from ${selectedFile.name} (${maxPages} pages)`);
      
      // Auto-trigger summary on upload if summary tab is active
      generateSummary(fullText);
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to extract text from PDF');
    } finally {
      setIsExtracting(false);
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      extractTextFromPdf(selected);
    }
  };

  const generateSummary = async (textToUse?: string) => {
    const text = textToUse || extractedText;
    if (!text) {
      toast.error('Please upload a PDF document first.');
      return;
    }

    setIsSummarizing(true);
    try {
      const res = await fetch('/api/gemini/summarize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Summarization failed');
      }

      const data = await res.json();
      setSummaryData(data);
      
      if (user && file) {
        logActivity(user.uid, 'ai_summarize', { fileName: file.name });
        saveToHistory(file.name, new Blob([JSON.stringify(data)], { type: 'application/json' }), 'ai_summarize');
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Failed to summarize document');
    } finally {
      setIsSummarizing(false);
    }
  };

  const handleSendChat = async () => {
    if (!chatInput.trim() || !extractedText) return;

    const userMsg = chatInput.trim();
    setChatInput('');
    const newMessages = [...chatMessages, { sender: 'user' as const, text: userMsg }];
    setChatMessages(newMessages);
    setIsSendingChat(true);

    try {
      const res = await fetch('/api/gemini/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: extractedText,
          question: userMsg,
          history: chatMessages
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Failed to get AI answer');
      }

      const data = await res.json();
      setChatMessages([...newMessages, { sender: 'ai' as const, text: data.answer }]);
      
      if (user && file) {
        logActivity(user.uid, 'ai_chat', { fileName: file.name, question: userMsg });
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Error communicating with AI');
    } finally {
      setIsSendingChat(false);
    }
  };

  const handleTranslate = async () => {
    if (!extractedText) {
      toast.error('Please upload a PDF document first.');
      return;
    }

    setIsTranslating(true);
    try {
      const res = await fetch('/api/gemini/translate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: extractedText,
          targetLanguage: targetLang
        })
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || 'Translation failed');
      }

      const data = await res.json();
      setTranslatedText(data.translatedText);
      toast.success(`Document translated to ${targetLang}!`);

      if (user && file) {
        logActivity(user.uid, 'ai_translate', { fileName: file.name, targetLang });
      }
    } catch (err: any) {
      console.error(err);
      toast.error(err.message || 'Translation error');
    } finally {
      setIsTranslating(false);
    }
  };

  const copyToClipboard = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(label);
    toast.success('Copied to clipboard!');
    setTimeout(() => setCopiedField(null), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-in fade-in duration-200">
      <div className="relative w-full max-w-4xl max-h-[90vh] bg-white dark:bg-slate-900 rounded-3xl border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden">
        
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-blue-600/10 text-blue-600 dark:text-blue-400 rounded-xl">
              <Sparkles className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                PDF AI Intelligence Suite
                <span className="text-[10px] font-semibold tracking-wider uppercase bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-300 px-2 py-0.5 rounded-full">
                  Gemini 3.8
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {file ? file.name : 'Upload any PDF to summarize, chat, or translate.'}
              </p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Upload bar if no file */}
        {!file && (
          <div className="p-8 text-center bg-slate-50/30 dark:bg-slate-800/20 border-b border-slate-200 dark:border-slate-800">
            <label className="inline-flex flex-col items-center justify-center p-6 border-2 border-dashed border-blue-300 dark:border-blue-800/60 hover:border-blue-500 dark:hover:border-blue-500 rounded-2xl cursor-pointer bg-white dark:bg-slate-800/80 transition-all max-w-md w-full mx-auto group">
              <Upload className="w-10 h-10 text-blue-500 mb-3 group-hover:scale-110 transition-transform" />
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">Click or Drag PDF File Here</span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">Processes up to 30 pages instantly</span>
              <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
            </label>
          </div>
        )}

        {/* Tab Selection */}
        <div className="flex items-center gap-2 px-6 pt-4 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 shrink-0">
          <button
            onClick={() => setActiveTab('summary')}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl transition-colors border-b-2 ${
              activeTab === 'summary' 
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30' 
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <FileText className="w-4 h-4" /> AI Summary
          </button>
          <button
            onClick={() => setActiveTab('chat')}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl transition-colors border-b-2 ${
              activeTab === 'chat' 
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30' 
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <MessageSquare className="w-4 h-4" /> Ask PDF (Q&A)
          </button>
          <button
            onClick={() => setActiveTab('translate')}
            className={`flex items-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-t-xl transition-colors border-b-2 ${
              activeTab === 'translate' 
                ? 'border-blue-600 text-blue-600 dark:text-blue-400 bg-blue-50/50 dark:bg-blue-950/30' 
                : 'border-transparent text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
            }`}
          >
            <Languages className="w-4 h-4" /> Translate PDF
          </button>

          {file && (
            <label className="ml-auto text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline cursor-pointer flex items-center gap-1">
              <Upload className="w-3.5 h-3.5" /> Change PDF
              <input type="file" accept=".pdf" onChange={handleFileUpload} className="hidden" />
            </label>
          )}
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {isExtracting && (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2 className="w-10 h-10 text-blue-600 dark:text-blue-400 animate-spin mb-3" />
              <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Extracting PDF text content...</p>
            </div>
          )}

          {!isExtracting && !extractedText && (
            <div className="py-12 text-center text-slate-500 dark:text-slate-400">
              <HelpCircle className="w-12 h-12 mx-auto mb-3 opacity-40 text-blue-500" />
              <p className="text-base font-semibold text-slate-700 dark:text-slate-300">No PDF Loaded Yet</p>
              <p className="text-xs mt-1">Upload a PDF above to activate AI Summary, Q&A Chat, and Translation.</p>
            </div>
          )}

          {!isExtracting && extractedText && (
            <>
              {/* TAB 1: SUMMARY */}
              {activeTab === 'summary' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h3 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-blue-600 dark:text-blue-400" /> Document Overview & Key Takeaways
                    </h3>
                    <button
                      onClick={() => generateSummary()}
                      disabled={isSummarizing}
                      className="px-3 py-1.5 text-xs font-medium bg-blue-600 hover:bg-blue-700 text-white rounded-lg transition-colors flex items-center gap-1.5"
                    >
                      {isSummarizing ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      {isSummarizing ? 'Analyzing...' : 'Regenerate Summary'}
                    </button>
                  </div>

                  {isSummarizing ? (
                    <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800">
                      <Loader2 className="w-8 h-8 text-blue-600 animate-spin mx-auto mb-2" />
                      <p className="text-sm font-medium text-slate-700 dark:text-slate-300">Gemini is analyzing document insights...</p>
                    </div>
                  ) : summaryData ? (
                    <div className="space-y-4">
                      {/* Overview Box */}
                      <div className="p-5 bg-blue-50/60 dark:bg-blue-950/30 border border-blue-100 dark:border-blue-900/50 rounded-2xl relative">
                        <button 
                          onClick={() => copyToClipboard(summaryData.overview || '', 'overview')}
                          className="absolute top-4 right-4 p-1.5 text-blue-600 dark:text-blue-400 hover:bg-blue-100 dark:hover:bg-blue-900/50 rounded-lg transition-colors"
                          title="Copy Overview"
                        >
                          {copiedField === 'overview' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        </button>
                        <h4 className="text-sm font-bold text-blue-900 dark:text-blue-300 mb-1">{summaryData.title || 'Executive Summary'}</h4>
                        <p className="text-sm text-slate-700 dark:text-slate-300 leading-relaxed pr-8">{summaryData.overview}</p>
                      </div>

                      {/* Key Points */}
                      {summaryData.keyPoints && summaryData.keyPoints.length > 0 && (
                        <div className="p-5 bg-white dark:bg-slate-800/80 border border-slate-200 dark:border-slate-800 rounded-2xl">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-3">Key Takeaways</h4>
                          <ul className="space-y-2">
                            {summaryData.keyPoints.map((point, idx) => (
                              <li key={idx} className="text-sm text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
                                <span className="w-1.5 h-1.5 bg-blue-600 rounded-full mt-2 shrink-0" />
                                <span>{point}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {/* Action Items */}
                      {summaryData.actionItems && summaryData.actionItems.length > 0 && (
                        <div className="p-5 bg-amber-50/60 dark:bg-amber-950/20 border border-amber-200 dark:border-amber-900/40 rounded-2xl">
                          <h4 className="text-xs font-bold uppercase tracking-wider text-amber-800 dark:text-amber-400 mb-3">Action Items & Next Steps</h4>
                          <ul className="space-y-2">
                            {summaryData.actionItems.map((item, idx) => (
                              <li key={idx} className="text-sm text-slate-700 dark:text-slate-300 flex items-start gap-2.5">
                                <FileCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                                <span>{item}</span>
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/30 rounded-2xl">
                      <p className="text-sm text-slate-500">Click "Regenerate Summary" to analyze this PDF with AI.</p>
                    </div>
                  )}
                </div>
              )}

              {/* TAB 2: CHAT Q&A */}
              {activeTab === 'chat' && (
                <div className="flex flex-col h-[400px] bg-slate-50 dark:bg-slate-800/40 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
                  <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {chatMessages.length === 0 ? (
                      <div className="h-full flex flex-col items-center justify-center text-center p-6">
                        <MessageSquare className="w-8 h-8 text-blue-500 opacity-60 mb-2" />
                        <p className="text-sm font-semibold text-slate-800 dark:text-slate-200">Ask Anything About This Document</p>
                        <p className="text-xs text-slate-500 max-w-sm mt-1">
                          Type questions like "What is the main conclusion?", "Summarize page 2", or "What are the financial metrics?"
                        </p>
                      </div>
                    ) : (
                      chatMessages.map((msg, idx) => (
                        <div key={idx} className={`flex ${msg.sender === 'user' ? 'justify-end' : 'justify-start'}`}>
                          <div className={`max-w-[80%] p-3.5 rounded-2xl text-sm leading-relaxed ${
                            msg.sender === 'user' 
                              ? 'bg-blue-600 text-white rounded-br-none' 
                              : 'bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 rounded-bl-none shadow-sm'
                          }`}>
                            {msg.text}
                          </div>
                        </div>
                      ))
                    )}
                    {isSendingChat && (
                      <div className="flex justify-start">
                        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 p-3 rounded-2xl rounded-bl-none text-xs text-slate-500 flex items-center gap-2">
                          <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                          <span>Gemini is searching document context...</span>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="p-3 bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
                      placeholder="Ask a question about this PDF..."
                      className="flex-1 px-4 py-2.5 bg-slate-100 dark:bg-slate-800 rounded-xl text-sm text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    <button
                      onClick={handleSendChat}
                      disabled={isSendingChat || !chatInput.trim()}
                      className="p-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl transition-colors"
                    >
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* TAB 3: TRANSLATION */}
              {activeTab === 'translate' && (
                <div className="space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-4 bg-slate-50 dark:bg-slate-800/50 rounded-2xl border border-slate-200 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <Languages className="w-5 h-5 text-blue-600" />
                      <span className="text-sm font-bold text-slate-900 dark:text-slate-100">Target Language:</span>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto">
                      <select
                        value={targetLang}
                        onChange={(e) => setTargetLang(e.target.value)}
                        className="px-3 py-1.5 bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 rounded-xl text-sm font-medium text-slate-800 dark:text-slate-200 focus:outline-none focus:ring-2 focus:ring-blue-500"
                      >
                        <option value="Hindi">Hindi (हिंदी)</option>
                        <option value="English">English</option>
                        <option value="Spanish">Spanish (Español)</option>
                        <option value="French">French (Français)</option>
                        <option value="German">German (Deutsch)</option>
                        <option value="Japanese">Japanese (日本語)</option>
                      </select>
                      <button
                        onClick={handleTranslate}
                        disabled={isTranslating}
                        className="px-4 py-1.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white text-xs font-semibold rounded-xl transition-colors flex items-center gap-1.5 shrink-0"
                      >
                        {isTranslating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Languages className="w-3.5 h-3.5" />}
                        {isTranslating ? 'Translating...' : 'Translate Document'}
                      </button>
                    </div>
                  </div>

                  {translatedText ? (
                    <div className="relative p-5 bg-white dark:bg-slate-800/90 border border-slate-200 dark:border-slate-800 rounded-2xl max-h-[350px] overflow-y-auto">
                      <button 
                        onClick={() => copyToClipboard(translatedText, 'translation')}
                        className="absolute top-4 right-4 p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-slate-100 bg-slate-100 dark:bg-slate-700 rounded-lg transition-colors"
                        title="Copy Translation"
                      >
                        {copiedField === 'translation' ? <Check className="w-4 h-4 text-green-600" /> : <Copy className="w-4 h-4" />}
                      </button>
                      <pre className="font-sans text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                        {translatedText}
                      </pre>
                    </div>
                  ) : (
                    <div className="p-8 text-center bg-slate-50 dark:bg-slate-800/30 rounded-2xl text-slate-500 text-sm">
                      Select target language above and click "Translate Document".
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
