import { motion } from 'motion/react';
import { Link } from 'react-router-dom';
import SEO from '../components/SEO';

interface StaticPageProps {
  title: string;
  content: string;
}

interface ContentSection {
  heading: string;
  paragraphs: string[];
}

interface PageContent {
  description: string;
  intro: string;
  sections: ContentSection[];
}

const CONTACT_EMAIL = 'thevloger2024@gmail.com';

const PAGE_CONTENT: Record<string, PageContent> = {
  'About Us': {
    description: 'Learn about PDF AI, an online workspace for PDF and document tools.',
    intro: 'PDF AI is a web-based workspace that brings everyday PDF and document tasks together in one place. It is designed to make common document workflows easier to access from a modern browser.',
    sections: [
      {
        heading: 'What you can do',
        paragraphs: [
          'PDF AI provides tools for merging, splitting, compressing, editing, signing, protecting, unlocking, converting, organizing and working with PDF files. The site also includes selected image, document and web utilities.',
          'The AI PDF Assistant can summarize extracted PDF text, answer questions about that text and translate it. AI features are optional; visitors can use the available non-AI tools without submitting document text to the AI assistant.',
        ],
      },
      {
        heading: 'How processing works',
        paragraphs: [
          'Processing depends on the selected feature. Many operations run in the browser, while selected conversion and advanced operations use the PDF AI service to complete the requested task.',
          'The AI PDF Assistant extracts readable text in the browser and sends the extracted text, along with the relevant question or chat context, to the service for processing by Google Gemini. Please review the Privacy Policy before using AI features with personal or confidential documents.',
        ],
      },
      {
        heading: 'Independent project',
        paragraphs: [
          'PDF AI is independently developed and maintained. Features and supported formats may change as the product is improved. We aim to explain important processing and privacy behaviour clearly and provide a direct contact route for questions or corrections.',
        ],
      },
    ],
  },
  'Privacy Policy': {
    description: 'Read how PDF AI handles account details, documents, browser storage and advertising.',
    intro: 'This Privacy Policy explains what information PDF AI processes when you visit or use the website, how that information is used, and the choices available to you. Please read it before using document or AI features.',
    sections: [
      {
        heading: '1. Information processed',
        paragraphs: [
          'Account information: If you choose Google sign-in, Firebase Authentication is used to authenticate you. The application may store your Firebase user ID, email address, display name, profile photo URL, last-login timestamp and account role in its Firebase database.',
          'Usage and activity information: When you are signed in, selected tool activity may be recorded, including the tool/action used, file name, the question submitted to the AI assistant and related feature details. Aggregate counters are also used to understand tool usage. Do not include sensitive personal information in an AI question.',
          'Browser history and preferences: PDF AI uses browser local storage for preferences such as the selected theme and recent processed-file details. It uses IndexedDB in your browser to keep the recent processing history, which can include generated file blobs. This data remains in that browser until you clear it through the site, browser settings or browser data controls.',
        ],
      },
      {
        heading: '2. Documents and AI features',
        paragraphs: [
          'The exact processing path depends on the tool. Many features process files in your browser. Some server-based conversion and PDF operations send the file data to the PDF AI service over the network so the requested operation can be completed. The server code uses temporary processing files and attempts to remove temporary input and output files when the request finishes. PDF AI is not a long-term cloud file-storage service.',
          'When you use the AI PDF Assistant, readable text is extracted from the PDF in your browser (up to the feature limit shown in the interface). The extracted text is sent to the PDF AI service for the requested summary, question-and-answer or translation operation. The service uses Google Gemini for AI processing. Chat questions and relevant conversation context may also be sent. Google processes this information under its own applicable terms and privacy practices.',
          'Only upload files you are permitted to process. Do not submit confidential, highly sensitive or regulated information to an AI feature unless you are comfortable with the processing described above and have the authority to share it with the service providers involved.',
        ],
      },
      {
        heading: '3. Cookies and browser technologies',
        paragraphs: [
          'The site uses browser storage technologies for essential functionality, such as remembering theme preferences, recent files, local processing history and authentication state. Clearing browser storage may remove those preferences or local history.',
          'When Google AdSense is enabled on this website, Google and its advertising partners may use cookies or similar technologies to serve, measure and, where permitted, personalize advertisements. Third-party vendors may use information about visits to this and other websites to provide relevant advertising. Advertising technologies are not required for the PDF tools themselves.',
        ],
      },
      {
        heading: '4. Advertising and your choices',
        paragraphs: [
          'AdSense advertising is not active until the site owner configures the correct publisher ID and ad-unit IDs and the site is approved by Google. Once enabled, visitors can manage personalized-ad settings through Google Ads Settings. Visitors can also review industry opt-out choices where available.',
          'For visitors in the European Economic Area, the United Kingdom and Switzerland, Google publisher consent requirements may apply. The site owner must configure an appropriate Google-certified consent management platform in AdSense before serving ads in those regions where the policy requires it.',
        ],
      },
      {
        heading: '5. Service providers',
        paragraphs: [
          'PDF AI relies on third-party services to operate parts of the website. These include Netlify for hosting and deployment, Firebase Authentication and Firestore for account and activity features, and Google Gemini for AI requests. If AdSense is enabled, Google and its advertising partners may also process advertising-related information. These providers process information under their own terms and privacy policies.',
        ],
      },
      {
        heading: '6. Retention and security',
        paragraphs: [
          'Local history and recent-file details remain in the browser until you clear them or remove the relevant browser data. Server-side temporary processing files are intended to be cleaned up after the requested operation. Account and activity records may remain in Firebase for as long as needed to operate the account and service, subject to applicable deletion requests and operational requirements.',
          'We use the security features available from our hosting and service providers, but no website or internet transmission can be guaranteed to be completely secure. Please avoid submitting information that you would not be comfortable processing through the selected feature and its service providers.',
        ],
      },
      {
        heading: '7. Your choices and requests',
        paragraphs: [
          'You can use browser controls to clear local storage and IndexedDB history. You can sign out of your account using the website controls. To ask a question about personal information, request correction or request deletion of account-related records, email the contact address below and describe the account or request. We may need to verify the request before acting on it.',
        ],
      },
      {
        heading: '8. Changes to this policy',
        paragraphs: [
          'This policy may be updated when website features, service providers or legal requirements change. The latest version will be published on this page with its revision date.',
        ],
      },
    ],
  },
  'Terms of Use': {
    description: 'Terms for using the PDF AI website and document processing tools.',
    intro: 'By accessing or using PDF AI, you agree to these Terms of Use. Do not use the website if you do not agree with these terms.',
    sections: [
      {
        heading: 'Permitted use',
        paragraphs: [
          'You may use PDF AI for lawful personal, educational or business document tasks. You are responsible for ensuring that you own or have permission to use, upload, convert, edit or otherwise process every file you submit.',
          'You must not use the website to violate copyright, privacy or other rights; process unlawful material; interfere with the service; attempt unauthorized access; distribute malware; or disrupt other users.',
        ],
      },
      {
        heading: 'Your files and results',
        paragraphs: [
          'You retain the rights you already hold in files that you submit. You are responsible for reviewing the results of every operation before relying on or distributing them. PDF conversion, OCR, editing and AI-generated summaries or translations may contain errors or omit information.',
          'Do not rely on PDF AI as the only source for legal, medical, financial, academic or other high-impact decisions. Keep your own copy of important original documents.',
        ],
      },
      {
        heading: 'Availability and third-party services',
        paragraphs: [
          'Features may be added, changed, limited or discontinued. Some operations depend on external hosting, authentication, conversion or AI providers and may be unavailable when those services are unavailable or impose limits.',
          'Third-party services are subject to their own terms and privacy policies. Your use of Google sign-in or AI features may involve processing by those providers as described in the Privacy Policy.',
        ],
      },
      {
        heading: 'Disclaimer',
        paragraphs: [
          'PDF AI is provided on an as-available basis. To the extent permitted by applicable law, the site is provided without warranties that it will be uninterrupted, error-free or suitable for every purpose. You are responsible for checking processed files and keeping backups of important documents.',
        ],
      },
      {
        heading: 'Contact',
        paragraphs: [
          'Questions about these Terms can be sent to the PDF AI contact address.',
        ],
      },
    ],
  },
  'Contact Us': {
    description: 'Contact the PDF AI team for support, privacy requests or feedback.',
    intro: 'For help with PDF AI, questions about a tool, feedback, correction requests or privacy enquiries, contact the site team by email.',
    sections: [
      {
        heading: 'Email support',
        paragraphs: [
          'Please include the page or tool name, a description of the issue and the browser/device you are using. Do not attach confidential documents, passwords or sensitive personal information unless it is necessary and you are authorized to share it.',
        ],
      },
      {
        heading: 'Privacy and account requests',
        paragraphs: [
          'Use the same email address to request information about account records, correction or deletion of account-related data. We may ask for reasonable verification before handling a request.',
        ],
      },
    ],
  },
};

export default function StaticPage({ title, content }: StaticPageProps) {
  const page = PAGE_CONTENT[title];
  const description = page?.description || content;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6 md:py-16">
      <SEO title={title} description={description} />
      <motion.article
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-9"
      >
        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.16em] text-blue-600 dark:text-blue-400">
          PDF AI · Information
        </p>
        <h1 className="mb-4 text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {title}
        </h1>
        <p className="mb-8 text-base leading-7 text-slate-600 dark:text-slate-300">
          {page?.intro || content}
        </p>

        {page?.sections.map((section) => (
          <section key={section.heading} className="mb-7 last:mb-0">
            <h2 className="mb-2 text-lg font-semibold text-slate-900 dark:text-slate-100">
              {section.heading}
            </h2>
            {section.paragraphs.map((paragraph, index) => (
              <p
                key={index}
                className="mb-3 text-sm leading-7 text-slate-600 last:mb-0 dark:text-slate-300"
              >
                {paragraph}
              </p>
            ))}
          </section>
        ))}

        {title === 'Privacy Policy' && (
          <section className="mt-7 border-t border-slate-200 pt-6 text-sm leading-7 text-slate-600 dark:border-slate-800 dark:text-slate-300">
            <p className="mb-2">
              Advertising preferences: <a className="text-blue-600 underline dark:text-blue-400" href="https://www.google.com/settings/ads" target="_blank" rel="noreferrer">Google Ads Settings</a>.
            </p>
            <p>
              Additional opt-out information: <a className="text-blue-600 underline dark:text-blue-400" href="https://www.aboutads.info/choices/" target="_blank" rel="noreferrer">YourAdChoices</a> and <a className="text-blue-600 underline dark:text-blue-400" href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google Privacy Policy</a>.
            </p>
          </section>
        )}

        {title === 'Contact Us' && (
          <div className="mt-7 rounded-xl bg-blue-50 p-5 dark:bg-blue-950/30">
            <p className="mb-2 text-sm font-semibold text-slate-900 dark:text-slate-100">
              PDF AI Support
            </p>
            <a
              href={`mailto:${CONTACT_EMAIL}`}
              className="break-all text-sm font-semibold text-blue-700 underline dark:text-blue-300"
            >
              {CONTACT_EMAIL}
            </a>
          </div>
        )}

        <div className="mt-10 flex flex-wrap gap-4 border-t border-slate-200 pt-5 text-xs text-slate-500 dark:border-slate-800 dark:text-slate-400">
          <span>Last updated: December 12, 2026</span>
          <Link to="/" className="font-semibold text-blue-600 hover:underline dark:text-blue-400">
            Back to PDF AI
          </Link>
        </div>
      </motion.article>
    </div>
  );
}
