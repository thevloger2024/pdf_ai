import BatchRename from './pages/BatchRename';
/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { BrowserRouter as Router, Routes, Route, Link, useLocation, useNavigate } from 'react-router-dom';
import React, { useEffect, useState, Suspense } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, formatUser, loginWithGoogle, checkRedirectResult, logout } from './lib/firebase';
import { User } from './types';
import { FileText, MessageSquare, Settings, UserCircle, LogOut, ArrowLeft, RefreshCw, Loader2, Moon, Sun, Info, Lock, Phone, User as UserIcon, Home as HomeIcon, FileMinus, SplitSquareHorizontal, FileDown, FileEdit, Sparkles, Menu, X, Languages, Droplets, Combine, Activity } from 'lucide-react';
import { Toaster, toast } from 'react-hot-toast';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { ProcessingProvider } from './contexts/ProcessingContext';
import { GlobalProgressBar } from './components/GlobalProgressBar';
import { IdleWarning } from './components/IdleWarning';
import { TourGuide } from './components/TourGuide';
import { DesktopNavigation } from './components/Navigation';
import { SplashScreen } from './components/SplashScreen';
import { QADashboardModal } from './components/QADashboardModal';
import { ErrorBoundary } from './components/ErrorBoundary';

// Lazy loaded Pages to drastically improve initial load time and login speed
const Home = React.lazy(() => import('./pages/Home'));
const Compress = React.lazy(() => import('./pages/Compress'));
const SplitHub = React.lazy(() => import('./pages/SplitHub'));
const SplitPdf = React.lazy(() => import('./pages/SplitPdf'));
const SplitText = React.lazy(() => import('./pages/SplitText'));
const ChunkHub = React.lazy(() => import('./pages/ChunkHub'));
const ChunkPdf = React.lazy(() => import('./pages/ChunkPdf'));
const Edit = React.lazy(() => import('./pages/Edit'));
const Watermark = React.lazy(() => import('./pages/Watermark'));
const Admin = React.lazy(() => import('./pages/Admin'));
const StaticPage = React.lazy(() => import('./pages/StaticPage'));
const Convert = React.lazy(() => import('./pages/Convert'));
const ConvertTool = React.lazy(() => import('./pages/ConvertTool'));
const Developer = React.lazy(() => import('./pages/Developer'));
const CompressHub = React.lazy(() => import('./pages/CompressHub'));
const CompressTool = React.lazy(() => import('./pages/CompressTool'));
const MergeHub = React.lazy(() => import('./pages/MergeHub'));
const MergePdfs = React.lazy(() => import('./pages/MergePdfs'));
const MergePages = React.lazy(() => import('./pages/MergePages'));
const ImageToPdf = React.lazy(() => import('./pages/ImageToPdf'));
const Profile = React.lazy(() => import('./pages/Profile'));
const UniversalConverter = React.lazy(() => import('./pages/UniversalConverter'));
const SejdaToolPage = React.lazy(() => import('./pages/SejdaToolPage'));

function Layout({ children, user, loading }: { children: React.ReactNode, user: User | null, loading: boolean }) {
  const { t, language, setLanguage } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();
  const [isQaModalOpen, setIsQaModalOpen] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    const saved = localStorage.getItem('theme');
    if (saved) {
      return saved === 'dark';
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  });


  useEffect(() => {
    const root = document.documentElement;
    if (isDarkMode) {
      root.classList.add('dark');
      localStorage.setItem('theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const toggleDarkMode = () => {
    setIsDarkMode(prev => !prev);
  };

  const handleLogin = async () => {
    try {
      await loginWithGoogle();
      toast.success('Successfully logged in!');
    } catch (error: any) {
      const code = error?.code || '';
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        return;
      }
      console.warn('Google sign-in warning:', code || error?.message);
      if (code === 'auth/popup-blocked') {
        toast.error('Login popup was blocked by the browser. Please allow popups or open in a new tab.', { duration: 6000 });
      } else if (error?.message === 'storage-restricted' || error?.message?.includes('closing') || error?.message?.includes('hidden')) {
        toast.error('Third-party cookies/storage are blocked. Please open the app in a new tab to log in.', { duration: 8000 });
      } else if (code === 'auth/unauthorized-domain') {
        toast.error(`Sign-in failed: Domain "${window.location.hostname}" is not authorized in Firebase Authentication.`, { duration: 10000 });
      } else {
        toast.error('Failed to log in. Try opening the app in a new tab if you are in preview.', { duration: 6000 });
      }
    }
  };

  const handleLogout = async () => {
    try {
      await logout();
      toast.success('Logged out successfully.');
    } catch (error) {
      toast.error('Failed to log out.');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200">
      <header className="sticky top-0 z-50 bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <Link to="/" className="flex items-center gap-2 font-display font-extrabold text-xl text-slate-900 dark:text-white tracking-tight whitespace-nowrap shrink-0">
            <FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <span>PDF AI</span>
          </Link>
          
          <div id="nav-tour-tools" className="hidden md:flex items-center">
            <DesktopNavigation />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {user?.role === 'admin' && (
              <Link to="/admin" className="hidden md:inline-flex items-center gap-1 text-xs font-semibold text-purple-600 dark:text-purple-400 hover:underline px-2 py-1 whitespace-nowrap">
                <Settings className="h-4 w-4" /> Admin
              </Link>
            )}
            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label="Toggle color theme"
              className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              {isDarkMode ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'hi' : 'en')}
              aria-label="Toggle language"
              className="md:hidden p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <Languages className="h-5 w-5" />
            </button>
            {!loading && (
              user ? (
                <div className="flex items-center gap-2">
                  <Link to="/profile" className="hidden sm:flex items-center gap-2 hover:opacity-80 transition-opacity" title="View Profile">
                    {user.photoURL ? (
                      <img src={user.photoURL} alt="Profile" className="h-8 w-8 rounded-full border border-slate-200 dark:border-slate-700" referrerPolicy="no-referrer" />
                    ) : (
                      <UserCircle className="h-8 w-8 text-slate-400 dark:text-slate-500" />
                    )}
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    aria-label="Log out"
                    className="p-2 text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 rounded-lg transition-colors"
                  >
                    <LogOut className="h-5 w-5" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={handleLogin}
                  className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-semibold text-xs sm:text-sm transition-colors whitespace-nowrap shrink-0"
                >
                  Sign In
                </button>
              )
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 w-full min-w-0 flex flex-col overflow-x-clip">
        {location.pathname !== '/' && (
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 w-full pt-5 -mb-2">
            <button 
              type="button"
              onClick={() => navigate(-1)} 
              className="flex items-center gap-2 text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-blue-600 dark:hover:text-blue-400 transition-colors w-fit"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </button>
          </div>
        )}
        {children}
      </main>

      <footer className="bg-white dark:bg-slate-900 border-t border-slate-200 dark:border-slate-800 py-10 mt-auto transition-colors duration-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row justify-between items-center gap-6">
          <div className="flex items-center gap-2 text-slate-900 dark:text-slate-100 font-display font-bold text-base">
            <FileText className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            PDF AI
          </div>
          <div className="flex flex-wrap justify-center gap-6 text-sm text-slate-500 dark:text-slate-400">
            <button
              type="button"
              onClick={() => setIsQaModalOpen(true)}
              className="flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors"
            >
              <Activity className="w-4 h-4 text-emerald-500" /> QA Diagnostics
            </button>
            <Link to="/about" className="flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
              <Info className="w-4 h-4" /> About Us
            </Link>
            <Link to="/privacy" className="flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
              <Lock className="w-4 h-4" /> Privacy Policy
            </Link>
            <Link to="/terms" className="flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
              <FileText className="w-4 h-4" /> Terms of Use
            </Link>
            <Link to="/contact" className="flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
              <Phone className="w-4 h-4" /> Contact
            </Link>
            <Link to="/developer" className="flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-slate-200 transition-colors">
              <UserIcon className="w-4 h-4" /> Developer
            </Link>
          </div>
          <div className="text-xs text-slate-400 dark:text-slate-500">
            &copy; {new Date().getFullYear()} {t('footer.rights')}
          </div>
        </div>
      </footer>

      {/* QA Diagnostics Modal */}
      <QADashboardModal
        isOpen={isQaModalOpen}
        onClose={() => setIsQaModalOpen(false)}
      />
    </div>
  );
}

const SEJDA_DIRECT_SLUGS = [
  'edit-pdf', 'sign-pdf', 'create-forms', 'fill-forms', 'annotate-pdf',
  'remove-annotations', 'pdf-metadata', 'alternate-mix', 'split-by-pages',
  'extract-pages', 'delete-pages', 'split-in-half', 'split-by-size',
  'split-by-bookmarks', 'split-by-text', 'grayscale-pdf', 'deskew-pdf',
  'ocr-pdf', 'repair-pdf', 'protect-pdf', 'unlock-pdf', 'flatten-pdf',
  'redact-pdf', 'crop-pdf', 'resize-pdf', 'nup-pdf', 'header-footer',
  'bates-numbering', 'page-numbers', 'rotate-pdf', 'extract-images',
  'bookmarks', 'compare-pdf', 'pdf-to-jpg', 'pdf-to-text', 'html-to-pdf',
];

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [showSplash, setShowSplash] = useState(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('autostart') === '1') return false;
      if (sessionStorage.getItem('pdf_ai_splash_seen') === '1') return false;
      sessionStorage.setItem('pdf_ai_splash_seen', '1');
      return true;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    // Check for redirect result on mount
    checkRedirectResult().then((user) => {
      if (user) toast.success('Successfully logged in!');
    });

    const unsubscribe = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(formatUser(firebaseUser));
      setLoading(false);
    });
    return () => unsubscribe();
  }, []);

  return (
    <ErrorBoundary>
      <Router basename={import.meta.env.BASE_URL}>
        <LanguageProvider>
        <ProcessingProvider>
          <Toaster position="top-right" />
          <GlobalProgressBar />
          <IdleWarning />
          {showSplash && <SplashScreen onComplete={() => setShowSplash(false)} />}
          <TourGuide />
          <Layout user={user} loading={loading}>
            <Suspense fallback={<div className="flex h-[50vh] items-center justify-center"><Loader2 className="w-8 h-8 animate-spin text-blue-600 dark:text-blue-400" /></div>}>
              <Routes>
                <Route path="/" element={<Home user={user} />} />
                <Route path="/all-tools" element={<Home user={user} />} />
                <Route path="/pdf-tool/:toolId" element={<SejdaToolPage user={user} />} />
                {SEJDA_DIRECT_SLUGS.map(slug => (
                  <Route key={slug} path={`/${slug}`} element={<SejdaToolPage forcedToolId={slug} user={user} />} />
                ))}
                <Route path="/universal-converter" element={<UniversalConverter user={user} />} />
                <Route path="/any-converter" element={<UniversalConverter user={user} />} />
                <Route path="/convert" element={<Convert />} />
                <Route path="/convert/:type" element={<ConvertTool user={user} />} />
                <Route path="/compress" element={<Compress user={user} />} />
                <Route path="/compress-hub" element={<CompressHub />} />
                <Route path="/compress-tool/:type" element={<CompressTool user={user} />} />
                <Route path="/merge-hub" element={<MergeHub />} />
                <Route path="/merge-pdfs" element={<MergePdfs user={user} />} />
                <Route path="/merge-pages" element={<MergePages user={user} />} />
                <Route path="/image-to-pdf" element={<ImageToPdf user={user} />} />
                <Route path="/merge-images" element={<ImageToPdf user={user} />} />
                <Route path="/split" element={<SplitHub />} />
                <Route path="/split-pdf" element={<SplitPdf user={user} />} />
                <Route path="/split-text" element={<SplitText user={user} />} />
                <Route path="/chunk" element={<ChunkHub />} />
                <Route path="/chunk-pdf" element={<ChunkPdf user={user} />} />
                <Route path="/edit" element={<Edit user={user} />} />
                <Route path="/rename" element={<BatchRename />} />
                <Route path="/watermark" element={<Watermark user={user} />} />
                <Route path="/admin" element={<Admin user={user} />} />
                <Route path="/profile" element={<Profile user={user} />} />
                <Route path="/developer" element={<Developer />} />
                <Route path="/about" element={<StaticPage title="About Us" content="Welcome to PDF AI. The ultimate tool for processing PDFs quickly, securely, and seamlessly directly in your browser." />} />
                <Route path="/privacy" element={<StaticPage title="Privacy Policy" content="Your privacy is paramount. Most of our tools run directly in your browser meaning your files never leave your device unless using our AI or encryption features. Files uploaded for processing are deleted immediately." />} />
                <Route path="/terms" element={<StaticPage title="Terms of Use" content="These terms apply when you use PDF AI." />} />
                <Route path="/contact" element={<StaticPage title="Contact Us" content="Need help? Contact the PDF AI team." />} />
              </Routes>
            </Suspense>
          </Layout>
        </ProcessingProvider>
      </LanguageProvider>
    </Router>
    </ErrorBoundary>
  );
}
