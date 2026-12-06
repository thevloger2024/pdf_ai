# MARK 3 — PDF AI Master Plan

> Canonical working document for MARK 3, based on a repository audit of the current `main` branch. This document distinguishes implemented behavior from advertised, incomplete, risky, or unverified behavior.
>
> **Reviewed:** 2026-12-06  
> **Repository:** `thevloger2024/pdf_ai`  
> **Default branch:** `main`  
> **Project identity:** MARK 3 — PDF AI  
> **Repository baseline:** 64 tracked files in the recursive Git tree; no root `README.md` was found.

---

## 1. Project Identity and Purpose

PDF AI is a browser-based document utility website branded as **PDF AI — Fast & Secure PDF Tools**. The current implementation is a React + TypeScript single-page application deployed through Firebase Hosting, with Firebase Authentication and Firestore used for account/profile, activity-log, tool-usage, and site-settings data.

The implemented product scope is broader than PDF alone: it includes PDF manipulation, image/document compression, format conversion, text/CSV/Markdown splitting, batch file renaming, local file history, user profiles, and an admin dashboard.

### Project boundaries

- MARK 3 is PDF AI. Keep it separate from MARK 1, MARK 2, MARK 4, MARK 16, MARK 31, MARK 32, and all other MARK projects.
- Canonical repository: `thevloger2024/pdf_ai`; default branch: `main`.
- Preserve the existing browser-first processing approach unless the owner explicitly approves a backend/cloud-processing change.
- Do not claim that an AI analyzer exists or is operational until a real, tested AI integration is implemented. Current routing and dependencies do not show a working Gemini/AI analysis workflow.
- Never commit secrets, private user documents, API credentials, or service-account JSON.
- Existing Firebase web configuration is client-side configuration, not a substitute for Firestore security rules.

---

## 2. Repository and Technology Baseline

### Repository facts

| Item | Observed value |
|---|---|
| Repository | `thevloger2024/pdf_ai` |
| Default branch | `main` |
| Visibility | Public |
| Tracked files in recursive tree | 64 |
| Root README | Not found |
| Hosting config | Firebase Hosting, output directory `dist` |
| Frontend | React 19 + TypeScript |
| Build tool | Vite |
| Styling | Tailwind CSS 4 |
| Authentication | Firebase Authentication, Google sign-in |
| Data | Cloud Firestore |
| Local history | IndexedDB through `idb-keyval` |
| PDF libraries | `pdf-lib`, `pdfjs-dist`, `react-pdf` |
| Other document libraries | `xlsx`, `docx`, `pptxgenjs`, `jszip`, `papaparse`, `marked` |
| PWA | `vite-plugin-pwa` |

### Main application structure

- `src/App.tsx` — application shell, auth state, route definitions, header/footer, theme, language switch.
- `src/main.tsx` — React entry point.
- `src/pages/` — all tool pages, hubs, account/admin pages, and static pages.
- `src/components/` — file uploader, PDF preview, navigation, history modal, progress bar, SEO, splash screen, guided tour.
- `src/lib/firebase.ts` — Firebase initialization, Google auth, Firestore activity and tool statistics.
- `src/lib/storage.ts` — IndexedDB history storage and cleanup.
- `src/lib/utils.ts` — class helper and file sharing.
- `src/contexts/LanguageContext.tsx` and `src/i18n/translations.ts` — English/Hindi language support.
- `src/hooks/useKeyboardShortcuts.ts` — Escape, Ctrl/Cmd+S and Ctrl/Cmd+O shortcuts.
- `firestore.rules` — Firestore authorization rules.
- `firebase.json` — Hosting configuration and SPA rewrite.
- `vite.config.ts` — React, Tailwind and PWA configuration.
- `.github/workflows/` — Firebase Hosting build/deploy workflows.
- Root `.cjs` scripts — historical source-editing helpers; inspect before executing, and do not run blindly.

### Available scripts in package.json

- `npm run dev` — Vite development server.
- `npm run build` — production Vite build.
- `npm run start` — Vite preview server (not a separate production backend).
- `npm run preview` — Vite preview server.
- `npm run lint` — TypeScript `tsc --noEmit`.
- No `test` script is currently defined.

The lockfiles are present. Dependency installation/build/lint/test/deployment were not executed as part of this source review; do not describe them as passing.

---

## 3. Implemented Application Routes

The current route table in `src/App.tsx` includes:

| Route | Page | Current purpose |
|---|---|---|
| `/` | Home | Tool directory and recent local file history |
| `/convert` | Convert | Converter directory |
| `/convert/:type` | ConvertTool | Format conversion workflows |
| `/compress` | Compress | PDF compression |
| `/compress-hub` | CompressHub | Compression tool directory |
| `/compress-tool/:type` | CompressTool | Image, Excel, Markdown, PPT compression |
| `/merge-hub` | MergeHub | Merge tool directory |
| `/merge-pdfs` | MergePdfs | Merge multiple PDF files |
| `/merge-pages` | MergePages | Select page ranges from multiple PDFs and merge |
| `/split` | SplitHub | Split tool directory |
| `/split-pdf` | SplitPdf | Select/reorder/extract PDF pages |
| `/split-text` | SplitText | Split text, CSV and Markdown |
| `/chunk` | Chunk | Split PDF into page-count chunks |
| `/edit` | Edit | Extract text, edit it, and create a new PDF |
| `/rename` | BatchRename | Batch rename files and download a ZIP |
| `/watermark` | Watermark | Add text watermark to PDF pages |
| `/admin` | Admin | Admin overview, users, logs, stats, developer profile |
| `/profile` | Profile | Account details and activity history |
| `/developer` | Developer | Developer profile and contact UI |
| `/about` | StaticPage | About content |
| `/privacy` | StaticPage | Privacy text |
| `/contact` | StaticPage | Contact text |

The translations include an `AI Insights` label, and metadata advertises a Gemini server-side capability, but there is no corresponding AI Insights route/page or Gemini SDK in the current package dependencies. Treat AI analysis as **not verified / not implemented in this repository snapshot**.

---

## 4. Current Feature Inventory

### PDF tools

1. **PDF compression**
   - Reads PDF pages through PDF.js.
   - Renders each page to a canvas and embeds JPEG images into a new PDF.
   - Uses target-size-based heuristic scale/quality settings.
   - Important limitation: rasterization removes selectable/searchable text and may remove links, forms, vector content, accessibility structure, and other PDF semantics. The target size is heuristic, not a guaranteed output size.

2. **PDF merge**
   - Accepts multiple PDFs.
   - Supports drag-and-drop ordering.
   - Uses pdf-lib to copy pages into a combined PDF.
   - Saves output to local history and logs the activity for signed-in users.

3. **Merge selected pages**
   - Accepts multiple PDFs and page ranges such as `1, 3, 5-10`.
   - Supports file ordering.
   - Uses pdf-lib to copy selected pages into one output PDF.
   - Page-range validation should be strengthened; invalid tokens are currently silently ignored.

4. **PDF split**
   - Reads page count and shows selectable page tiles.
   - Supports selecting all/clearing, reordering, previewing and extracting selected pages.
   - Uses pdf-lib to produce a new PDF.

5. **PDF chunk**
   - Splits one PDF into multiple PDFs by configured pages per chunk.
   - Offers individual outputs and a ZIP archive.

6. **PDF watermark**
   - Configurable text, page selection, position, opacity, color and font size.
   - Uses pdf-lib and Helvetica Bold.
   - Unicode font support and out-of-page text bounds require review.

7. **PDF text editor**
   - Extracts text with PDF.js.
   - Allows editing extracted text in a textarea.
   - Rebuilds a new PDF using pdf-lib.
   - This is a text extraction/reconstruction utility, not a layout-preserving editor. Current code truncates each line to 100 characters, uses simple line placement, and does not preserve original images/layout/fonts.

8. **PDF preview**
   - Uses react-pdf and PDF.js worker.
   - Supports optional page controls.
   - Preview width is based on `window.innerWidth`; responsive/SSR and resize behavior should be tested.

### Conversion tools

The converter directory advertises:
- PDF to Word (DOCX)
- PDF to Markdown
- PDF to Text
- PDF to JPG
- PDF to PNG
- PDF to Excel
- PDF to PowerPoint
- Excel to Markdown
- Excel to JSON
- Markdown to JSON
- Markdown to HTML
- Markdown to JavaScript
- Markdown to Python
- JSON to JavaScript
- JSON to Python

The actual conversion logic is in `src/pages/ConvertTool.tsx`. It uses PDF.js, JSZip, PptxGenJS, SheetJS, Marked and docx. Each conversion must be checked for data fidelity, large-file memory use, and output correctness. Some formats are approximate conversions rather than faithful round trips.

### Other file tools

- Image compression for PNG/JPG using browser-image-compression.
- XLSX/PPTX ZIP recompression using JSZip.
- Markdown whitespace/newline minification.
- Text/CSV/Markdown splitting.
- Batch rename with prefix, suffix, sequential numbering, and ZIP output.

### User experience

- Google sign-in through Firebase Authentication.
- User profile and activity log.
- Admin dashboard with user list, activity list, usage counters, developer profile editor.
- English/Hindi language context.
- Dark/light theme.
- Guided first-use tour.
- Splash screen.
- Keyboard shortcuts.
- Local recent-file history stored in IndexedDB, capped at 100 entries.
- PWA manifest and service-worker caching.

---

## 5. Data, Authentication, and Storage Design

### Firebase Authentication

- Google sign-in uses Firebase Auth.
- Auth persistence attempts IndexedDB, then browser local persistence, then in-memory persistence.
- User documents are written to Firestore at `users/{uid}`.
- The current client formats a user's role by comparing the email to the configured admin email.
- Backend/server-side role enforcement does not exist as a separate service in this repository; Firestore rules are the effective security boundary for Firestore data.

### Firestore collections observed

1. `users/{uid}` — account/profile fields and last login.
2. `activity_logs/{logId}` — user ID, action, details and timestamp.
3. `stats/{statId}` — global usage counters.
4. `site_settings/{settingId}` — site settings and developer profile.

### Local browser storage

- IndexedDB keys use the `history_` prefix.
- History items contain generated Blob output, filename, tool identifier and timestamp.
- Maximum history is 100 items.
- Clearing browser/site data can remove local history; history is not a cloud backup.

### Privacy claims must be precise

The application generally processes files in the browser, but signed-in actions send activity metadata to Firestore and tool access updates a global stats document. Do not promise that absolutely no data leaves the device. Explain exactly which data is local and which metadata is transmitted.

---

## 6. Security Review — Priority Findings

### Critical/high priority: Firestore usage-stat write rule

The current `firestore.rules` allows unrestricted writes to `stats/{statId}`:

- `allow write, create, update: if true;`

This allows unauthenticated clients to alter global usage counters. Replace it with a deliberate design: either a trusted server/Cloud Function writes aggregate counters, or authenticated clients may perform only tightly validated, bounded increments to an allowed schema. Never permit arbitrary document replacement from the public internet.

### Admin authorization consistency

- Client role display is based on a hard-coded admin email.
- Firestore `isAdmin()` also compares the authenticated token email to that email.
- Keep the admin identity in one controlled configuration and prefer a Firebase custom claim for admin authorization.
- Do not trust the client-side `role` field for authorization.
- Review account email verification and the behavior when an admin email changes.

### Firestore rules regression requirements

- Preserve user ownership checks for `users` and `activity_logs`.
- Ensure a user cannot create logs for another UID.
- Ensure users cannot read other users' activity.
- Keep `site_settings` public-read only for the specific public fields needed by the site; restrict writes to trusted admin authorization.
- Review catch-all rules carefully whenever adding a collection.
- Add emulator/rules tests for unauthenticated, normal-user, and admin access.

### Client-side file processing

- Enforce file type, size, page-count and memory limits before expensive processing.
- Validate file content rather than trusting extension/MIME alone.
- Catch malformed, encrypted and corrupted PDFs with clear errors.
- Avoid unbounded canvas allocations and release object URLs/canvas memory.
- Do not upload user files unless a feature explicitly requires it and the UI clearly explains the transfer.

### Secrets and configuration

- Firebase web API keys are public client configuration; they are not server secrets.
- Never commit Firebase service-account keys, private keys, server API keys, or credentials.
- The current Firebase configuration has a project/database identity mismatch that must be verified before production changes: `projectId` is `tera-rookery-r98sv`, while `firestoreDatabaseId` and the GitHub Hosting workflow refer to an `ai-studio-7761470c-...` identifier/project. Do not change these values until the intended Firebase project and database are confirmed from the Firebase console.
- The deployment workflow uses a Firebase service-account secret. Keep the secret in GitHub Actions secrets only.

---

## 7. Confirmed Code/Behavior Gaps to Address

These are findings from the current source snapshot and should be validated with focused tests before fixing.

1. **No working AI analysis flow found**
   - No AI Insights route/page is registered.
   - No Gemini SDK dependency appears in `package.json`.
   - No server-side API route exists in this Vite/Firebase Hosting-only repository.
   - `metadata.json` advertises a server-side Gemini capability, so metadata/product claims are inconsistent with the code.

2. **Split Text download-all path**
   - `SplitText.tsx` has `zipUrl` state and a Download All handler, but the current processing path does not generate/set the ZIP URL. The Download All control therefore cannot work as intended.
   - The `excel` split mode currently emits CSV-named parts rather than actual XLSX workbooks.
   - CSV splitting by raw newline can break quoted CSV cells containing embedded newlines; use a CSV-aware parser.

3. **PDF editor fidelity**
   - Current editor rebuilds a new text-only PDF.
   - Lines are truncated at 100 characters and wrapping/layout preservation is not implemented.
   - Scanned PDFs with no text layer cannot be edited through this workflow.

4. **PDF compression trade-offs**
   - Rasterization loses text selection/search, vector content, links, forms, accessibility structure and potentially visual fidelity.
   - Target size is not guaranteed by the current scale/quality heuristic.
   - The UI must make this trade-off prominent before the user starts compression.

5. **Batch rename collisions**
   - Duplicate output names can overwrite one another inside the ZIP. The source comment mentions collision handling, but current code does not actually append a unique suffix.
   - Validate generated names and preserve extensions safely.

6. **Developer contact/social links**
   - The contact form currently simulates sending with a timeout; it does not deliver a message.
   - Social link URLs are currently placeholders (`#`) rather than the values stored in the developer profile.
   - UI must not claim that a message was sent until a real delivery mechanism reports success.

7. **SEO and route metadata**
   - `index.html`, `robots.txt`, and `sitemap.xml` contain the older `updatestudents-in.web.app` domain.
   - Sitemap entries such as `/tools/analyze` and `/tools/merge` do not match the current SPA route table.
   - Confirm the canonical production domain and update metadata/sitemap/robots consistently.

8. **Guided tour**
   - Tour code references `nav-tour-mobile-menu`, but the current app shell does not define that target ID. Mobile tour behavior needs verification.

9. **PWA caching**
   - Review service-worker cache invalidation, stale asset behavior, large PDF worker caching, and update prompts.
   - Do not cache user-generated private PDF outputs in a shared service-worker cache.

10. **No automated test suite**
    - No `test` script is present. Add tests for core file-processing logic and Firestore rules before expanding features.

---

## 8. Recommended Roadmap

### Phase 0 — Protect the current project

- [ ] Confirm intended Firebase project ID, Firestore database ID, Hosting site/domain and current deployment target.
- [ ] Back up current `main` commit before edits.
- [ ] Review repository Actions secrets configuration without exposing secret values.
- [ ] Fix the unrestricted `stats` write rule and add rules tests.
- [ ] Verify no service-account/private credentials are committed.
- [ ] Add a root README with local setup, deployment, architecture and limitations.

### Phase 1 — Baseline quality checks

- [ ] Install dependencies using the committed lockfile.
- [ ] Run `npm run lint`; fix TypeScript errors.
- [ ] Run `npm run build`; fix production build failures.
- [ ] Check package-lock/bun-lock consistency and choose the supported package manager.
- [ ] Add a test script and unit tests for parsing/page-range/filename utilities.
- [ ] Record the exact commit SHA and command outputs.

### Phase 2 — Repair existing tool correctness

- [ ] Implement ZIP generation for Split Text Download All.
- [ ] Implement true XLSX splitting or rename the feature to CSV splitting.
- [ ] Use a CSV parser for quoted fields/newlines.
- [ ] Fix batch rename duplicate-name handling.
- [ ] Add robust page-range parsing and user-visible validation.
- [ ] Improve object URL cleanup and large-file memory management.
- [ ] Make compression quality/size trade-offs clear and accurate.
- [ ] Decide whether PDF text editing should remain a text-only reconstruction tool or be redesigned for layout-preserving editing.

### Phase 3 — Authentication, rules and privacy

- [ ] Move admin authorization to Firebase custom claims or another trusted authorization mechanism.
- [ ] Test Firestore rules with emulator tests for anonymous/user/admin roles.
- [ ] Restrict global stats writes to a validated trusted path.
- [ ] Restrict public site settings to safe fields.
- [ ] Minimize activity log details and avoid storing document contents or sensitive filenames unnecessarily.
- [ ] Document local IndexedDB retention and clear-history behavior.
- [ ] Review account deletion and user-data cleanup behavior.

### Phase 4 — Product claims and real integrations

- [ ] Decide whether AI Insights is in scope.
- [ ] If in scope, design a real secure server-side Gemini integration; never put a Gemini API key in Vite client variables.
- [ ] Add an explicit consent/transfer notice before sending PDF content to an AI provider.
- [ ] If AI is not in scope, remove misleading Gemini/AI analysis claims from metadata, translations and SEO.
- [ ] Connect the developer contact form to a real delivery mechanism or label it as a non-functional demo until implemented.
- [ ] Populate social links from the saved developer profile and validate URLs.
- [ ] Ensure all UI success states reflect confirmed outcomes.

### Phase 5 — SEO, PWA and accessibility

- [ ] Confirm canonical domain and update all old domain references.
- [ ] Generate sitemap entries from actual routes.
- [ ] Check title/description/Open Graph tags per route.
- [ ] Test installability and service-worker update behavior.
- [ ] Test offline behavior honestly; do not imply all tools work offline if remote fonts/auth are unavailable.
- [ ] Test keyboard navigation, focus states, screen-reader labels, contrast and mobile layouts.
- [ ] Repair the mobile guided tour target.

### Phase 6 — Release verification

- [ ] Verify sign-in/sign-out and admin access in production.
- [ ] Verify Firestore user isolation and stats behavior.
- [ ] Test each converter/compressor/splitter/merger on valid, invalid, encrypted, large and edge-case files.
- [ ] Verify generated outputs open in standard PDF/document applications.
- [ ] Verify PWA update and browser storage behavior.
- [ ] Verify Hosting deployment and rollback path.
- [ ] Record release commit SHA, build result, security-rule version and known issues.

---

## 9. Definition of Done

A task is complete only when:

1. The actual user workflow works, not just the UI.
2. Output files open correctly and preserve the promised content.
3. Invalid and oversized inputs fail safely with clear messages.
4. Firestore rules enforce ownership and admin authorization.
5. Private document data and credentials are not leaked.
6. TypeScript lint and production build pass.
7. Automated tests cover the changed logic and relevant security rules.
8. The exact change is committed to the canonical repository.
9. Deployment-dependent behavior is verified in the deployed environment before being called live.

---

## 10. Rules for Future MARK 3 Work

- Always use `thevloger2024/pdf_ai` on branch `main`, unless the owner explicitly changes the canonical repository.
- Before editing, inspect the complete file tree and read the relevant files in full, including callers and dependencies.
- Make small, targeted changes; do not rewrite unrelated tools.
- Do not overwrite files blindly. Check the current content and SHA before updates.
- Do not run historical root `.cjs` mutation scripts without first reviewing exactly what they change.
- Run lint/build/tests after each coherent change.
- Commit only verified work and state exactly what was and was not tested.
- Keep this document updated whenever scope, architecture, security, deployment or feature status changes.
- Explain technical steps in simple Hinglish when the user needs to run anything locally.

---

## 11. Source Files Reviewed and Scope Notes

The audit used the recursive Git tree, project configuration, route table, tool pages, shared components, Firebase client integration, Firestore rules, storage utilities, translation files, PWA/Hosting configuration, GitHub Actions workflows, and historical maintenance scripts.

Important sources include:

- `package.json`, `index.html`, `vite.config.ts`, `tsconfig.json`
- `firebase.json`, `firestore.rules`, `firebase-applet-config.json`, `firebase-blueprint.json`
- `src/App.tsx`, `src/main.tsx`, `src/types.ts`
- `src/pages/*`
- `src/components/*`
- `src/lib/*`, `src/contexts/*`, `src/hooks/*`, `src/i18n/*`
- `.github/workflows/*`
- Root `*.cjs` maintenance scripts
- `public/*` assets and SEO files

Large dependency lockfiles and binary/asset payloads were inventoried but not semantically reviewed line by line. No local build, Firebase emulator test, production deployment, or live user workflow was executed during this repository review.
