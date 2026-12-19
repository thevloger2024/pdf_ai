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

---

## 12. Sejda Benchmark and Existing-Tool Functional Enablement

**Benchmark reviewed:** 2026-12-11  
**Reference:** [Sejda official PDF tools](https://www.sejda.com/) and [Sejda online PDF editor](https://www.sejda.com/pdf-editor).

This section records a feature benchmark and an implementation scope. It does not mean any new tool has already been implemented. Do not copy Sejda branding, source code, assets, or proprietary UI. Use the public product only as a functional reference.

### 12.1 Scope decision

The first objective is to make every PDF/document tool already offered by PDF AI genuinely usable end-to-end and improve the correctness of its output. Do not add a large catalogue of new tools before existing advertised workflows are working and tested. Keep PDF AI browser-first and local-file processing by default. Do not upload user PDFs or add paid/third-party processing APIs without explicit owner approval and a clear consent flow.

### 12.2 Sejda capabilities used as functional references

Sejda's official tool catalogue groups capabilities across merge, split, edit/sign, compression, security, conversion, page management, document metadata, scans/OCR and automation. Specific reference workflows include:

- Merge: combine PDFs/images, alternate and mix pages, organize page order.
- Split: extract selected pages, split by ranges/every page, bookmarks, two-page scans, target file size or recurring text.
- Edit and sign: add/edit text, images, links and shapes; fill forms; create form fields; draw/type/upload signatures; annotate and highlight.
- Security and output: password protect/unlock, flatten forms/annotations, redact, watermark.
- Page/document operations: crop, rotate, flip, resize, grayscale, page numbers, headers/footers, Bates numbering, bookmarks, metadata editing, extract images, remove annotations.
- Conversion and scans: PDF to Word/Excel/PowerPoint/images/text, Word/HTML/images to PDF, OCR and deskew.
- Advanced: repair damaged PDFs, compare two PDFs, and chain multiple operations into workflows.

These are benchmark examples, not a commitment to implement every Sejda product feature in this phase.

### 12.3 Existing PDF AI tools — required functional work

| Existing PDF AI tool | Current audited behavior / known limitation | Required acceptance checks |
|---|---|---|
| PDF Merge | Implemented with pdf-lib; page copying and drag ordering exist. | Multiple PDFs, mixed page sizes, reordered inputs, invalid/encrypted files, correct page count and output openability. |
| Merge Selected Pages | Implemented; malformed page-range tokens may be silently ignored. | Strict range parser; explain invalid, duplicate, reversed and out-of-range tokens; preserve requested order. |
| PDF Split / Extract | Implemented with selectable/reorderable page tiles. | Single/multiple selection, ordering, all/clear, page boundaries, empty selection, encrypted/corrupt inputs. |
| PDF Chunk | Implemented by pages-per-chunk with individual and ZIP output. | Exact chunk boundaries, final partial chunk, safe names, ZIP contents, large-file handling. |
| PDF Compress | Current rasterization can remove selectable text, links, forms, vector content and accessibility semantics; output target size is heuristic. | Clear mode/trade-off explanation; preserve original by default; add safe image/resource optimization where possible; validate page appearance, output size and searchable text according to selected mode. Never promise a target size that was not achieved. |
| PDF Watermark | Implemented with text watermark settings; Unicode and off-page bounds need review. | Per-page/range selection, opacity, color, position, font-size bounds, repeated preview/export consistency, image watermark only if supported safely. |
| PDF Text Editor | Currently extracts text and reconstructs a new text-only PDF; it is not a layout-preserving editor. | Keep this limitation explicit unless replaced by a real editing engine; prevent silent line truncation; support wrapping and safe page overflow; preserve original pages/layout only when actually supported. |
| PDF Converters | Several PDF/document/image conversions are routed through client-side libraries; output fidelity varies by format. | Validate each advertised conversion independently; report unsupported content honestly; test fonts, tables, images, multi-page inputs, layout, output MIME/extension and file openability. |
| Text / CSV / Markdown Split | Download All ZIP is not correctly generated; Excel mode emits CSV-named parts; raw newline splitting can break quoted CSV records. | Generate ZIP before enabling Download All; use PapaParse/CSV-aware parsing; create real XLSX or label the mode accurately; preserve quoted multiline cells and headers. |
| Batch Rename | Duplicate generated names may collide inside ZIP output. | Deterministic collision-safe names, extension preservation, path traversal protection, Unicode/special character tests and correct ZIP manifest. |
| Image / Office compression | Existing browser-side compression/repacking. | Validate output opens, compare actual byte size, preserve supported formats and warn when recompression does not reduce size. |
| Local history / file download | IndexedDB history is local and capped at 100 items. | Clear/restore/download flows, stale object URL cleanup, storage quota errors and no private file content uploaded for history. |

### 12.4 Priority order

1. **P0 — Make existing controls truthful and functional:** fix Split Text ZIP download, CSV parsing/XLSX labeling, batch-rename collisions, page-range validation, PDF editor text truncation/wrapping, and output/error handling.
2. **P1 — Improve core PDF workflows:** strengthen merge/split/chunk/watermark, introduce compression modes with explicit quality/semantics trade-offs, and validate every currently advertised converter.
3. **P2 — Add test coverage:** introduce unit tests for page ranges, file naming, CSV splitting and format selection; add browser-level workflow tests for upload → configure → process → preview → download. Add malformed, encrypted and oversized input coverage.
4. **P3 — Consider Sejda-inspired new tools only after P0–P2:** page rotate/delete/crop/organize, fill/sign, annotation, protect/unlock, OCR, compare, repair, redact, flatten and metadata. Evaluate technical feasibility, privacy, licensing, browser memory and dependency size separately before adding each.

### 12.5 Safety, privacy and implementation rules

- Keep PDF processing in the browser unless the owner separately approves a server-side design.
- Never place Gemini, OCR-provider, signing or other private API keys in Vite client-side variables or committed source.
- Do not pretend that browser-only libraries can perform true OCR, robust repair, arbitrary existing-text replacement, or standards-grade redaction unless the selected implementation actually supports it.
- Redaction must remove underlying text/image data, not merely paint a black rectangle over it. Provide a warning and test copied/searchable text in the exported result.
- Password removal/unlocking must require the proper password/authorization; do not bypass document security.
- Preserve the original input and offer a new output file; do not overwrite the user's source PDF.
- Show progress, cancellation where safe, file/page limits, precise errors, and confirmed completion states.
- Avoid changing Firebase project/database IDs, Firestore rules, authentication, deployment configuration or production hosting as part of tool-parity work unless the owner explicitly approves that separate change.
- Update this master plan when implementation status changes from planned to implemented, with commit SHA and actual lint/build/test evidence.

### 12.6 Benchmark notes

The Sejda online editor documents adding and editing text, images, hyperlinks, shapes, form fields, fill/sign, find/replace, whiteout and annotations. Its tool catalogue also lists split by bookmarks/size/text, OCR, deskew, repair, metadata, flatten, redact, crop, rotate, flip, grayscale and workflow automation. The PDF AI implementation must independently validate feasibility and privacy rather than assume these capabilities are available in its current dependency stack.

### 12.7 Implementation log — first reliability pass

**Work branch:** `feat/mark3-sejda-tool-reliability`  
**Base:** Sejda benchmark documentation branch; no production branch changes.

The following targeted source changes have been committed to this feature branch:

| File | Change | Verification state |
|---|---|---|
| `src/pages/SplitText.tsx` | Generate Download All ZIP from real output Blobs before showing results; use Papa Parse for quoted/multiline CSV records; produce actual XLSX parts from the first worksheet for Excel mode; repeat the first row as a header; clean up generated object URLs. | Source updated; build and browser tests not yet run. |
| `src/pages/BatchRename.tsx` | Sanitize ZIP entry names, prevent path-like names, make duplicate output names unique case-insensitively, and re-check uniqueness at archive creation. | Source updated; build and browser tests not yet run. |
| `src/pages/MergePages.tsx` | Strictly reject malformed, reversed, empty and out-of-range ranges; preserve the page order provided by the user; show the specific validation error. | Source updated; build and browser tests not yet run. |
| `src/pages/Watermark.tsx` | Strict page-range validation, robust invalid-PDF handling, whitespace-normalized watermark text, and font-size fitting to available page width. | Source updated; build and browser tests not yet run. |
| `src/pages/Edit.tsx` | Reconstruct approximate text rows using PDF coordinates and wrap long text onto additional pages rather than truncating after 100 characters. The output remains a reflowed text-only PDF, not an original-layout editor. | Source updated; build and browser tests not yet run. |

**Important:** These are committed source edits, not yet confirmed working releases. No `npm ci`, `npm run lint`, `npm run build`, unit test, browser workflow, or live production deployment was executed during this pass. Do not merge or describe these changes as production-ready until the build and manual acceptance checks pass.

Required next verification:
1. Install dependencies from the committed lockfile in a clean environment.
2. Run `npm run lint` and `npm run build`.
3. Test CSV files containing quoted commas and embedded newlines; split a multi-sheet workbook and confirm the documented first-sheet behavior; open every generated XLSX and ZIP.
4. Test duplicate/case-colliding/unsafe rename names and verify every file is present in the ZIP.
5. Test page ranges such as `1, 3-5`, `5-2`, `1,,3`, `0`, and a range beyond the PDF page count; verify requested page order.
6. Test watermark ranges and narrow/wide page dimensions; verify no invalid range produces an unchanged “successful” output.
7. Test long text wrapping across multiple generated pages; verify the text remains readable and the UI continues to explain that original PDF layout is not preserved.
8. Review the Netlify deploy preview before any merge to `main`.



### 12.8 Lockfile repair and automated verification

**Verification commit:** `9344734e353707171ce8c172323cdfa53c0d7c6b`  
**One-time workflow run:** [GitHub Actions run 48753186475](https://github.com/thevloger2024/pdf_ai/actions/runs/48753186475).

The feature branch initially failed `npm ci` because `package.json` declared `docx` and `marked`, but the committed `package-lock.json` did not include those direct dependencies or all platform/optional package lock entries required by the dependency tree. The lockfile was regenerated from the declared package manifest and committed to the feature branch.

**Automated verification on the updated feature branch:**
- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`: passed.
- `npm ci --no-audit --no-fund`: passed.
- `npm run lint`: passed.
- `npm run build`: passed.

The one-time workflow file `.github/workflows/mark3-one-time-lock-repair.yml` is temporary scaffolding and must be removed after verification. Keep the repaired `package-lock.json`; do not regenerate it by hand. The Firebase PR workflow may still require approval or a separate preview check, and no live Netlify production deployment has been performed.

### 12.9 Second reliability pass — merge, split, chunk and compression

**Code branch:** `feat/mark3-sejda-tool-reliability`  
**Latest application-code validation:** [GitHub Actions run 48754225499](https://github.com/thevloger2024/pdf_ai/actions/runs/48754225499).  
**Repaired lockfile commit:** `a440288bce922f9d411bb918c28ab41ce35e19ed`.

| File | Change | Verification |
|---|---|---|
| `src/pages/MergePdfs.tsx` | Re-selectable file input, per-file encrypted/damaged PDF errors, zero-page validation, total-page activity metadata, safe output naming, live progress and object-URL cleanup. A local-history failure no longer discards the generated PDF. | Node 24 automated lint/build pass; manual PDF samples not yet run. |
| `src/pages/SplitPdf.tsx` | Adds two output modes: selected pages as one combined PDF, or each selected page as an individual PDF inside a ZIP. Respects the user's drag-reordered page order, uses correct output filenames for keyboard download, cleans object URLs and shows progress. | Node 24 automated lint/build pass; manual page-order/ZIP inspection not yet run. |
| `src/pages/Chunk.tsx` | Validates source PDF and chunk size, creates every output PDF and the ZIP before publishing results, uses safer names, cleans generated URLs, and reports progress. | Node 24 automated lint/build pass; ZIP contents not yet manually inspected. |
| `src/pages/Compress.tsx` | Preserves original PDF page dimensions while downsampling embedded page images; caps canvas dimensions and pixel budget per page; releases canvas memory; fails on missing/failed image encoding instead of silently omitting a page; explains lossy compression and warns when output is not smaller; displays progress. | Node 24 automated lint/build pass; visual quality comparison and selectable-text check remain manual acceptance tests. |
| `src/pages/SplitText.tsx`, `BatchRename.tsx`, `MergePages.tsx`, `Watermark.tsx`, `Edit.tsx` | Changes from the first reliability pass remain part of this branch; see §12.7. | Same automated build gate applies. |

### 12.10 Final automated verification for this branch snapshot

**Run:** `48754225499`  
**Lockfile commit produced by the run:** `a440288bce922f9d411bb918c28ab41ce35e19ed`  
**Toolchain used:** Node.js 24 with its npm version.

All steps completed successfully:
- `npm install --package-lock-only --ignore-scripts --no-audit --no-fund`
- `npm ci --no-audit --no-fund`
- `npm run lint`
- `npm run build`

The regenerated npm lockfile includes all platform-specific optional dependency entries that were missing from the older lockfile. This resolves the `npm ci` lockfile mismatch observed by GitHub Actions.

**Scope of verification:** this proves dependency installation, TypeScript validation and Vite production compilation. It does not prove full browser behavior, visual quality, correct output on every PDF type, encrypted-file compatibility or large-file performance. Those require real sample PDFs and manual workflow acceptance tests. There is still no automated `test` script in `package.json`.

The temporary workflow `.github/workflows/mark3-one-time-lock-repair.yml` is verification scaffolding only and must not remain in the project. Keep the updated `package-lock.json`. The Firebase PR workflow has a separate `action_required` status on the bot-updated PR head; do not describe that workflow as passing until GitHub allows it to execute.



### 12.11 Google AI Studio GitHub import and two-way sync

**Canonical repository:** `https://github.com/thevloger2024/pdf_ai`  
**Branches and import target:** `main` contains the owner's latest `pdf-ai.zip` snapshot (commit `ebdec0c6122b8e8015094611f14948d36117c5b1`); `feat/mark3-sejda-tool-reliability` remains the separate Sejda reliability development branch.  
**Default branch:** `main`  
**Repository visibility at documentation time:** public.  
**Important:** Do not create a second repository, rename this repository, delete it, force-push it, or merge the feature branch merely to make AI Studio connect.

**Latest ZIP sync and connection boundary (December 11, 2026):** The owner pushed the contents of `pdf-ai.zip` to `main` in commit `ebdec0c6122b8e8015094611f14948d36117c5b1` (68 files changed). GitHub confirmed this commit as the `main` head immediately after the ZIP push; later workflow-safety and documentation commits were added on top. To continue editing that exact snapshot in AI Studio, import `main`. A repository code file, workflow, README or environment variable cannot grant Google OAuth consent or create the AI Studio-to-GitHub binding; the owner must authorize the Google AI Studio GitHub App and use the supported import/link controls in AI Studio.

Google AI Studio's supported workflow is:
1. Open Google AI Studio Build mode: `https://aistudio.google.com/apps`.
2. In the prompt input area, choose **Add files (+) → Import from GitHub**.
3. Authorize the official Google AI Studio GitHub App when prompted.
4. Select `thevloger2024/pdf_ai`. Choose `main` when continuing from the latest ZIP snapshot. Choose `feat/mark3-sejda-tool-reliability` only when intentionally continuing the separate Sejda reliability work. These branches are not interchangeable; do not assume changes from one are present in the other.
5. After import, open the app's **Settings → GitHub** tab and confirm that the existing repository/branch is linked for two-way sync. Use **Pull** before starting to edit if GitHub has newer commits.
6. Before any AI Studio push, review the file/commit diff and verify it targets `thevloger2024/pdf_ai` and the intended branch. Never let AI Studio create a replacement repository for this project.

**Firebase workflow safety follow-up (December 11, 2026):** The ZIP snapshot changed the Firebase workflows so a push to `main` could trigger a live Firebase deploy. GitHub Actions run `48769791010` was triggered by commit `ebdec0c` but failed at `npm ci`; the build and Firebase deploy steps were skipped, so that run did not deploy. The previously approved safeguards were restored on `main`: `firebase-hosting-merge.yml` is manual-dispatch only (commit `031befe239a4defe9bc3abd84389329e9662069e`), and `firebase-hosting-pull-request.yml` is build-only (commit `4a6afcbf540991fec6b54be1180efd4e2e6307d1`). Do not switch either workflow back to automatic live deployment without the owner's separate approval.

GitHub authorization troubleshooting:
- Open GitHub **Settings → Applications → Installed GitHub Apps → Google AI Studio → Configure**. Under repository access, grant Google AI Studio access to `thevloger2024/pdf_ai` (or use All repositories only if the owner explicitly prefers that), then save.
- Return to AI Studio and refresh the Build project. Try **Import from GitHub** again.
- If Google AI Studio opens its already-installed-app settings page but still loops back to “Connect to GitHub”, Google AI Developers Forum support guidance describes uninstalling the Google AI Studio GitHub App and then starting **Import from GitHub → Sign in to GitHub to continue** to reinstall and reauthorize it. This is a last-resort account-authorization reset: first download a ZIP backup of any AI Studio-only/unpushed work. Uninstalling the GitHub App does not delete this repository or its commit history, but do not disconnect or discard the AI Studio project itself.
- If an older AI Studio workspace was already disconnected and now only shows **Create new repository**, current forum guidance says that workspace may not restore its old repo binding. Back up any unpushed workspace work, then use a fresh **Import from GitHub** workspace for this existing repo; do not rename/delete the canonical repo as a workaround.

**Current handoff boundary:** ChatGPT can update and validate the GitHub repository, but cannot complete the user's Google OAuth/install/permission consent inside their signed-in Google AI Studio browser session. The first-time authorization must be completed by the repository owner in the Google/GitHub UI. No AI Studio sync has been confirmed until the GitHub tab visibly reports the linked repository and branch.

**Original deployment pause (superseded):** The owner later explicitly authorized GitHub Pages deployment on 2026-12-11 at 10:26 UTC after changing the repository to public. Netlify remains paused; Firebase live deployment remains manual and is not part of this deployment.


### 12.12 Development-only hosting controls — December 11, 2026

The user requested that development continue without Netlify, Firebase Hosting or GitHub Pages production deployment until the PDF tool acceptance tests are complete.

Changes made on `feat/mark3-sejda-tool-reliability`:
- `.github/workflows/firebase-hosting-pull-request.yml` is now a build-only validation workflow. It runs on feature-branch pushes and pull requests, using `npm ci`, `npm run lint` and `npm run build`. It does not publish a Firebase preview.
- `.github/workflows/firebase-hosting-merge.yml` now uses `workflow_dispatch` only. A future live Firebase deployment therefore requires an explicit manual workflow run.
- Draft PR #3 was closed without merging to stop new Netlify PR deploy-preview requests. The feature branch and all commits remain intact and can be imported by Google AI Studio.
- The branch remains the active development source; `main` is not the current AI Studio import target.

**CI follow-up:** Runs `48755355019` and `48755362202` were started by the workflow changes; record their final status after completion. Previous Node 24 run `48754225499` successfully ran lockfile regeneration, `npm ci`, `npm run lint` and `npm run build`.

**Netlify boundary:** No Netlify Agent Runner or deployment action is to be started. The PR close prevents further PR-driven previews, but it cannot cancel any preview deploy request that Netlify had already accepted from earlier commits. Such existing previews are not production publishes. Do not merge/reopen the PR while Netlify is paused.

**Updated owner authorization (2026-12-11 10:26 UTC):** The owner changed this repository to public and explicitly authorized deploying the active feature branch to GitHub Pages. Keep PR #3 closed/unmerged, do not deploy Netlify or Firebase, and do not merge into `main` as part of this hosting switch. GitHub Pages is the selected static hosting target for the current feature branch.


### 12.13 GitHub Pages deployment — December 11, 2026

**Owner authorization:** The owner confirmed the repository was changed to public and explicitly requested deployment to GitHub Pages.
**Repository:** `thevloger2024/pdf_ai` (public; verified through GitHub repository metadata).
**Deployment source branch:** `feat/mark3-sejda-tool-reliability`.
**Expected project-site URL:** `https://thevloger2024.github.io/pdf_ai/`.
**Scope:** Publish the static Vite build only. Do not merge this branch into `main`, reopen PR #3, or trigger Netlify/Firebase hosting.

Deployment-specific compatibility changes:
- `vite.config.ts` uses `/pdf_ai/` as the Vite base only when `GITHUB_PAGES=true`; local development and the existing Firebase root deployment retain `/`.
- The PWA manifest icon path follows the selected Vite base.
- `src/App.tsx` supplies Vite's `BASE_URL` as React Router's `basename`, so client-side routes operate below the repository project path.
- The Pages workflow copies the built `index.html` to `404.html` to support direct navigation and refreshes on client-side routes, and creates `.nojekyll`.
- `.github/workflows/github-pages.yml` runs `npm ci`, TypeScript lint, and the Vite build before uploading/deploying the `dist` artifact. It deploys on pushes to this feature branch and supports manual workflow dispatch.

One-time GitHub repository setting:
- Under repository **Settings → Pages → Build and deployment → Source**, select **GitHub Actions**. GitHub's `configure-pages` action does not self-enable this setting with the default repository `GITHUB_TOKEN`; it requires a separately granted administration token for automatic enablement. If the first workflow fails at the Pages setup step, select GitHub Actions in Settings → Pages, then rerun the workflow.

Firebase Authentication caveat:
- The GitHub Pages host is `thevloger2024.github.io`. Google sign-in will require that hostname to be added under Firebase Console → Authentication → Settings → Authorized domains. The static site can load before this is done, but sign-in may report `auth/unauthorized-domain` until the domain is authorized.
- No Firebase app IDs, Firestore rules, login code or authentication settings are changed by this Pages setup.

Public exposure note:
- GitHub Pages content is publicly accessible. Do not deploy secrets, private source documents, service-account JSON, or private API keys in the static artifact. Firebase web client configuration is not a private server credential; Firestore security depends on correct rules and backend authorization.
- This workflow uses only the Vite `dist` output, not the repository root, so project documentation and development files are not copied into the hosted artifact.


**First Pages CI correction:** Initial deployment workflow run `48763948522` correctly installed dependencies but the existing TypeScript compiler did not know Vite's `ImportMeta.env` type used by the Router basename. Added `src/vite-env.d.ts` with the standard `vite/client` reference before retrying the workflow. Do not bypass or disable the TypeScript validation gate.


### 12.14 Google AI Studio `main` → GitHub Pages deployment alignment — December 11, 2026

**Owner request:** Keep Google AI Studio working in the existing canonical repository and make commits it pushes to `main` update the already-approved GitHub Pages site. The Sejda reliability branch remains separate; this change does not merge it into `main`.

**Verified cause before the fix:**
- Google AI Studio's latest commits were landing in `main`, including `d51f5d9`.
- The GitHub Pages workflow only listened for pushes to `feat/mark3-sejda-tool-reliability`, so pushes to `main` never started a site deployment.
- The main-branch Vite config did not set the `/pdf_ai/` project-site base, and the React Router instance did not use Vite's `BASE_URL`; simply changing the workflow branch would have produced broken assets/routes.
- The main-branch `package.json` and `package-lock.json` were out of sync (`@google/genai` version mismatch and dependencies absent from the lockfile). The earlier Firebase/Pages run therefore failed at `npm ci` before building.
- Main's build script also emits `dist/server.cjs` and its source map; these are not part of the public static Pages site and must be removed before uploading the artifact.

**Changes made for the main deployment source:**
- GitHub Pages now runs on pushes to `main` and still supports manual `workflow_dispatch`.
- The Pages build uses `npm install --no-audit --no-fund` so AI Studio's package-manifest changes can be reconciled during the runner build rather than failing immediately on the stale committed lockfile.
- The Pages workflow removes `dist/server.cjs` and `dist/server.cjs.map` before uploading the public static artifact.
- Vite now uses `/pdf_ai/` only when `GITHUB_PAGES=true`; local/Firebase-root builds retain `/`. The PWA icon path follows the same base.
- React Router uses `import.meta.env.BASE_URL`, and `src/vite-env.d.ts` references `vite/client` for TypeScript validation.
- The build-only Firebase PR workflow also uses runner-time `npm install` for manifest/lockfile tolerance. It remains a build-only check and does not deploy.

**Deployment boundaries preserved:**
- `firebase-hosting-merge.yml` remains `workflow_dispatch` only. No Firebase production deployment is enabled by this change.
- Netlify remains paused and untouched.
- No feature-branch merge, authentication/login edit, Firestore rules change, Firebase project/app ID change, secret change, or user-document/data migration is part of this fix.
- The committed main-branch lockfile remains a follow-up maintenance item; runner-time install is the current deployment compatibility measure. Prefer committing a freshly generated lockfile in a separate verified change when a trusted Node/npm environment is available.

**Verification:** Check the GitHub Pages workflow run for the resulting main commit. A green lint/build/deploy run is required before claiming that the website has updated; if installation or compilation fails, the previous Pages deployment remains in place.


---

## 13. Firebase Hosting deployment — \`pdfai.web.app\` (December 13, 2026)

**Owner request:** Deploy MARK 3 / PDF AI to Firebase Hosting at \`https://pdfai.web.app\`.

### 13.1 Verified project and Hosting site mapping

- Canonical repository: \`thevloger2024/pdf_ai\`, branch \`main\`.
- Firebase Web App project ID: \`tera-rookery-r98sv\` (from \`firebase-applet-config.json\`).
- \` .firebaserc\` default project: \`tera-rookery-r98sv\`; Hosting target \`pdfai\` maps to site ID \`pdfai\`.
- \`firebase.json\` Hosting target: \`pdfai\`; public directory remains \`dist\`; SPA rewrite to \`/index.html\` and Firestore rules reference remain intact.
- Explicit Firestore database ID: \`ai-studio-7761470c-3409-40d6-9834-e02a01b2b653\`. This is a database ID, not the Firebase project ID. It is preserved exactly.
- Requested Hosting site ID: \`pdfai\`; intended Firebase-provisioned URL: \`https://pdfai.web.app\`.
- Firebase Hosting site IDs are globally unique and bound to the Firebase project in which they are created. Ensure site ID \`pdfai\` exists inside project \`tera-rookery-r98sv\`; if it is not listed in that project's Hosting page, create an additional Hosting site with that exact ID before deploying. Do not create it in another project.

### 13.2 Repository changes and deployment workflow

- \`firebase.json\` and \`.firebaserc\` include the \`pdfai\` Hosting target mapping. Their configuration is preserved.
- \`.github/workflows/firebase-hosting-merge.yml\` is the production deploy workflow. Current workflow:
  - Is \`workflow_dispatch\` only: deployment is manually started, not triggered by every push.
  - Targets Firebase project \`tera-rookery-r98sv\` and Hosting target \`pdfai\`.
  - Uses \`npm install --no-audit --no-fund\` because the prior Firebase run failed on an out-of-sync lockfile under \`npm ci\`.
  - Requires TypeScript lint and \`npm run build\` to pass.
  - Removes \`dist/server.cjs\` and \`dist/server.cjs.map\` before Hosting upload; verifies \`dist/index.html\` exists.
  - Deploys the \`live\` channel only after the owner manually runs the workflow.
- Workflow change commits:
  - \`536d0dd27cce918abb2827ee3761a768811a7bfb\` — initial Hosting target draft.
  - \`f226f9b38f177ed8dc94c3273743d73ceef582d2\` — use supported Firebase Hosting target input.
  - \`b75d09cadc8f498464802ce2cf6bb4eb9222d3c7\` — use the verified project ID and project-specific service-account secret.
- Firebase action multisite routing uses the \`target\` input together with the repo's \`.firebaserc\` mapping; do not use an unsupported \`siteId\` input.

### 13.3 Required GitHub/Firebase prerequisite

- In GitHub repository **Settings → Secrets and variables → Actions**, add a repository secret named exactly \`FIREBASE_SERVICE_ACCOUNT_TERA_ROOKERY_R98SV\`.
- The secret value must be the service-account JSON key for an account authorized to deploy Firebase Hosting in project \`tera-rookery-r98sv\` (at minimum, Firebase Hosting Admin and any project/API access required by the Firebase deploy action).
- Earlier run \`49075988565\` used the old \`FIREBASE_SERVICE_ACCOUNT_AI_STUDIO_...\` name and failed at the explicit presence check because the environment variable was empty. That run did not install dependencies, lint, build, create a site, or deploy. Do not reuse an unrelated project key without confirming its permissions.
- Never paste a service-account private key into chat or commit it to GitHub.
- In Firebase Console → Hosting for project \`tera-rookery-r98sv\`, confirm that site ID \`pdfai\` exists. If missing, add an additional Hosting site with exact ID \`pdfai\`. Firebase's multisite documentation specifies that the site ID generates \`SITE_ID.web.app\` and must be globally unique.
- In Firebase Console → Authentication → Settings → Authorized domains for project \`tera-rookery-r98sv\`, confirm \`pdfai.web.app\` is allowed; add it if it is missing. Do not change OAuth client IDs or the configured \`authDomain\`.

### 13.4 Explicitly preserved

- No changes to \`firebase-applet-config.json\`, \`src/lib/firebase.ts\`, \`src/App.tsx\`, Google sign-in code, Auth persistence, OAuth client settings, Firestore rules, Firestore database ID, user documents, or Storage configuration.
- Deployment is limited to Firebase Hosting. It does not deploy Firestore rules, Functions, or Storage rules.
- The Node/Express server bundle is removed before the static Hosting upload and must never be exposed as a public downloadable file.
- Netlify and GitHub Pages configurations have not been deleted or disabled by this task.

### 13.5 Verification and release status

- Repository Hosting target and deploy workflow have been committed. This is configuration, not proof of a live deployment.
- Run \`49075988565\` failed at the service-account secret presence check before build/deploy.
- A later Firebase deploy run must show successful dependency installation, TypeScript lint, production build, static output validation, and live Hosting deployment.
- After a successful workflow, verify \`https://pdfai.web.app\`, direct-route refresh, representative PDF tool upload/process/download workflows, and Google sign-in/sign-out on the new host.
- Do not announce the site as live until the workflow succeeds and the URL is externally reachable. Login/Auth source, client config, Firestore rules/database, user data, and existing app behavior must remain unchanged.


---

## 14. Owner-confirmed Firebase target and read-only verification — December 13, 2026

**Owner confirmation:** Use the existing Firebase project `tera-rookery-r98sv` as the only MARK 3 Firebase Hosting deployment target. Do not use the conflicting `pdf-ai-fin` project/App ID found in the pasted prompt's final lines.

### 14.1 Repository configuration verified on `main`

- `firebase-applet-config.json` identifies Firebase project `tera-rookery-r98sv`, Web App ID `1:274842973423:web:c0b032fbc5ec87a997171a`, Auth domain `tera-rookery-r98sv.firebaseapp.com`, and Firestore database ID `ai-studio-7761470c-3409-40d6-9834-e02a01b2b653`.
- `src/lib/firebase.ts` initializes Firebase from that checked-in Web App config and opens Firestore using the explicit `firestoreDatabaseId`.
- `.firebaserc` sets the default project to `tera-rookery-r98sv` and maps Hosting target `pdfai` to site ID `pdfai` within that project.
- `firebase.json` deploys only the `dist` directory through target `pdfai`, preserves the SPA rewrite to `/index.html`, and references `firestore.rules`.
- `firestore.rules` contains the existing default-deny rule and the `users`, `activity_logs`, `stats`, and `site_settings` authorization blocks. No rule changes were made during this audit.

### 14.2 What is and is not remotely verified

**Verified from repository configuration:**
- The Web App ID and project ID recorded in source match the owner-confirmed target.
- The application references the specified Firestore database ID.
- Hosting target mapping is configured as `pdfai` in project `tera-rookery-r98sv`.
- The production GitHub Actions workflow is manual-only and expects the secret `FIREBASE_SERVICE_ACCOUNT_TERA_ROOKERY_R98SV`.

**Not verified against live Firebase APIs / Console in this audit:**
- Whether Web App ID `1:274842973423:web:c0b032fbc5ec87a997171a` currently appears in the live project's registered Web Apps list.
- Whether Firestore database `ai-studio-7761470c-3409-40d6-9834-e02a01b2b653` exists and its current edition/location/state.
- Whether Hosting site ID `pdfai` exists in project `tera-rookery-r98sv`, and whether its live channel has a deployed release.
- Whether the project is currently on Spark and has no linked Cloud Billing account.
- Whether `pdfai.web.app` currently serves the intended app and whether Google sign-in succeeds there.

Reason: the audit runtime had no installed/authenticated Firebase CLI session or connected Firebase MCP tool. Do not treat repository configuration as proof of remote resource existence or billing plan.

### 14.3 Last observed deployment blocker

- GitHub Actions run `49075988565` failed at the explicit Firebase service-account secret-presence check before dependency installation, lint, build, site lookup/provisioning, or deployment.
- The workflow requires the repository secret `FIREBASE_SERVICE_ACCOUNT_TERA_ROOKERY_R98SV`, containing a service-account JSON key authorized for `tera-rookery-r98sv`.
- Recheck the current secret and rerun the workflow only after the owner has added/verified the secret. Never print or commit its value.
- No successful Firebase Hosting deployment is claimed.

### 14.4 Safety and next read-only checks

- No Firebase Web App configuration, Authentication/OAuth settings, Firestore database, Firestore rules, user data, Hosting site, billing plan, or production release was changed in this audit.
- Do not run `firebase use`, `firebase init`, `hosting:sites:create`, a deploy command, or any billing operation as part of verification.
- From the repository root, use explicitly scoped, read-only CLI checks to list Web Apps, Firestore databases, and Hosting sites for project `tera-rookery-r98sv`. Inspect the Spark/Blaze plan separately in Firebase Console → Usage and billing. Deploy only after the existing project resources, Spark plan and service-account permissions have been confirmed.

---

## 15. Repository-wide workflow safety rule — 2026-12-13

All AI and human contributors must follow the root `PROJECT_SAFETY_RULES.md`. This supplements—not replaces—the detailed PDF tool, authentication, Firestore, privacy, hosting and deployment findings above.

- No feature may knowingly regress existing PDF/document processing, local file history, account/admin, routes, PWA, Firestore or current hosting.
- Update this master plan before implementation of new requirements or architecture. Use small, reversible branches and test affected tools, authentication/rules and routes before merge.
- No Firebase project/database/rules/Auth/OAuth, hosting provider, deploy workflow trigger or production deployment change without explicit owner approval for the exact operation.
- Destructive data migrations require a verified backup, staging validation, rollback and explicit approval.
- Every change, however small, must be recorded in root `AI_CHANGELOG.md`; entries are append-only. Failed/NOT RUN checks must be reported honestly.


## 16. Add image to PDF pages — December 19, 2026

**Owner requirement:** Extend the existing Edit PDF tool so a user can upload an image, place it visually on a chosen PDF page, drag it to the desired location, resize it, and export a new PDF. Provide a separate **Apply to all pages** action that repeats the same image placement, size and relative position across every page.

**Implementation boundary:** Keep the existing text extraction/reconstruction workflow intact. Add a separate image-placement workflow inside the existing Edit PDF route. The image operation must load the original PDF and add an image overlay with pdf-lib, preserving existing page content rather than rebuilding the document from extracted text. Support PNG/JPEG directly and convert supported browser image formats to PNG locally; do not upload PDF or image content to a new backend.

**Placement behavior:** The user selects the page used for positioning, drags the image over a live PDF page preview, and adjusts its width with a size control. The preview placement is expressed in page-relative coordinates. Apply-to-all repeats the same relative position and size on every page, including documents with different page dimensions. The current-page action affects only the selected page. Keep the existing text editor, PDF tools, history, login, Firestore rules, and routes unchanged.

**Safety and verification:** Enforce a reasonable image file-size and pixel-dimension limit, validate image decoding, reject encrypted/corrupt PDFs with a clear error, clamp placement inside page bounds, revoke temporary object URLs, save the generated PDF to local history, and log only non-sensitive tool metadata. No new dependency or cloud upload is needed. Run TypeScript lint, production build, and a GitHub Pages build/deployment check; browser interaction and PDF output tests must be reported separately if unavailable in the automated environment.


### 16.1 Implementation recorded — December 19, 2026

- Added `src/components/PDFImagePlacementEditor.tsx` and mounted it below the existing text editor in `src/pages/Edit.tsx`.
- The new flow uses React-PDF for the selected-page preview and pointer-based drag positioning, with a width slider for image resizing.
- The **Apply to this page** action edits only the chosen page. **Apply to all pages** repeats the exact same physical image width/height and the same top-left offsets on every page. If any target page is too small for that exact placement, the operation is rejected with a visible correction message rather than silently changing the image size or location.
- PNG and JPEG are embedded directly; WebP and other browser-decodable image files are converted locally to PNG. The image file is capped at 15 MB and 30 megapixels.
- The original PDF is loaded and amended with pdf-lib, preserving its existing page content; the generated PDF is available to download/share and is saved to the existing IndexedDB history. Activity logging contains page count/action metadata only.
- No new package, upload backend, Firebase/Auth/Firestore/rules change, domain change or hosting workflow change was introduced.
- Automated TypeScript lint, production build and GitHub Pages deployment are pending CI results. Interactive browser testing with real PDFs/images remains **NOT RUN** in this repository editing environment.


## 17. Owner-approved development focus — Edit PDF only (December 19, 2026)

**Priority decision:** The owner has selected the existing **Edit PDF** tool as the sole active improvement focus for MARK 3 / PDF AI. Concentrate development effort on making this editor substantially more capable and polished before starting work on other PDF AI tools.

### 17.1 Scope boundary

- Active feature area: the existing `/edit` route and the components, local processing helpers, tests, and documentation directly needed by that editor.
- Keep all other PDF AI tools and unrelated product areas stable. Do not start enhancements or refactors for merge, split, compress, watermark, convert, rename, account/profile/admin, PWA, SEO, or other routes while this focus decision remains in force, unless the owner explicitly changes the priority.
- Existing editor functions remain protected: current text extraction/reconstruction, the new image placement workflow, selected-page preview, apply-to-all behavior, download/share, and local history.
- New editor features must be additive, documented in the canonical MARK 3 plan and changelog, and tested without changing authentication, Firestore rules/data, Firebase project configuration, or hosting workflow boundaries.
- Continue using a dedicated branch for implementation, run lint/build and targeted editor/PDF regression checks, and review the diff. The existing Netlify Git integration is now verified to publish every push to `main` to the `pdfaif` production site. Preserve the existing GitHub Pages workflow unless the owner separately asks to change it.

### 17.2 Completion approach

- First stabilize and manually test the image placement and existing text-edit workflows.
- Then prioritize further improvements inside Edit PDF only, based on user requests and verified gaps. Keep a clear backlog and record acceptance criteria before each feature batch.
- This is a focus policy, not a claim that the editor is already a full layout-preserving PDF editor; preserve the current limitations and test findings until they are resolved.


## 18. Stabilize and improve the Edit PDF image overlay — December 19, 2026

**Owner request:** Make the existing image-on-PDF workflow reliable and easier to control. A user should be able to add an image as a visible overlay above the PDF page, move it to an exact location, resize it directly on the page as well as through controls, and apply it to one page or all pages.

### 18.1 Findings in the existing implementation

- Resizing was available only through a range slider; there was no direct on-page resize handle or precise X/Y positioning.
- Preview geometry was read from a DOM ref inside `useMemo`. Ref changes do not trigger rendering, so the overlay height calculation could use a stale/fallback value.
- Changing image size adjusted the horizontal position but did not consistently clamp the vertical position to keep the full image inside the page.
- Selecting a different PDF did not reset page count, selected page, selected image, image dimensions, preview geometry, or output state.
- The UI did not provide keyboard positioning for a user who could not drag with a pointer.
- PDF pages with non-zero rotation can be rendered in a visual orientation that does not match the unrotated coordinate axes used by pdf-lib. Until rotation-aware drawing is implemented and verified, rotated target pages must be rejected with an explicit explanation instead of risking incorrect placement.
- Existing PDF and image data must remain local; only non-sensitive activity metadata may use the existing logger.

### 18.2 Planned implementation

- Track the actual rendered PDF page dimensions with a render callback and resize observer; use those measured dimensions to calculate image preview bounds.
- Keep placement in normalized page-relative coordinates and convert to PDF points using the selected page dimensions.
- Support moving the image by pointer drag, direct proportional X/Y controls, keyboard arrow-key nudging (Shift for larger steps), and a corner resize handle that preserves image aspect ratio. Keep the existing size slider as an accessible alternative.
- Clamp image width, height, left and top so the complete image remains within the preview page. Re-clamp when page size, image aspect ratio or size changes.
- Reset all image-placement state when the source PDF changes. Release observers, pointer capture and temporary object URLs when no longer needed.
- Validate supported PNG/JPEG/WebP input, decoding, file bytes and pixel count; reject unsupported or malformed images with a useful message.
- Preserve both explicit actions: **Apply to this page** edits only the selected page; **Apply to all pages** repeats the same physical image dimensions and same top-left physical offset across all pages and rejects the operation if it cannot fit every page.
- Reject rotated target pages with a clear message until rotation-aware coordinate transforms have dedicated tests. Preserve normal unrotated pages and existing page content.
- Keep output download/share and IndexedDB history. Keep the existing text extraction/reconstruction workflow and all other PDF AI tools unchanged.

### 18.3 Acceptance criteria

1. Upload PNG, JPEG and WebP; reject malformed, unsupported, over-limit and undecodable files safely.
2. Drag the overlay to all page edges without clipping; direct X/Y controls and keyboard nudging match the preview.
3. Resize using both the corner handle and slider; aspect ratio is preserved and no portion can leave the page.
4. Switching among pages retains the chosen placement settings; switching to a different PDF resets stale state.
5. Apply-to-page changes only the selected page.
6. Apply-to-all repeats identical physical width/height and top-left offsets; pages too small for the placement produce a clear error and no partial output.
7. Rotated target pages produce an explicit unsupported-orientation message rather than a misplaced image.
8. Existing PDF content, text editor, download/share and local history continue to work.
9. Run TypeScript lint and production build; report real-PDF/browser interaction checks separately if the environment cannot run them.

### 18.4 Scope and release

- Changes are limited to the existing Edit PDF image-placement component and this editor's documentation.
- No dependency, authentication, Firebase, Firestore, unrelated route, hosting configuration or other PDF tool changes.
- Work on a dedicated branch and merge through review. The repository's already verified Netlify Git integration automatically builds and publishes pushes to `main`; do not create a separate manual deployment or alter Netlify settings.


### 18.5 Implementation recorded — December 19, 2026

- Updated the existing `PDFImagePlacementEditor` without adding a dependency or changing any other PDF tool.
- The overlay can now be moved by pointer drag, positioned with exact normalized left/top percentage fields, nudged with arrow keys (Shift for larger moves), and resized using a corner handle or the size slider. The aspect ratio is preserved.
- Actual rendered page dimensions are observed and used to calculate overlay height and the maximum safe width. Position and size are re-clamped after resize, page render/resize, and image changes so the full image stays inside the selected page.
- Changing the source PDF resets page count, selected page, selected image, geometry and generated output. Users can also remove the chosen image without clearing the PDF.
- The input format is verified from its file signature (PNG/JPEG/WebP), then decoded and checked against the 15 MB / 20 megapixel limits. WebP conversion remains local.
- Apply-to-page and apply-to-all remain separate. Apply-to-all uses the reference page's physical image dimensions and top-left offsets on every target page, and validates all pages before drawing so an invalid target produces no partial output.
- Rotated pages and pages with non-default crop/media boxes are explicitly rejected until their coordinate transforms are implemented and tested. This prevents silently misplaced images.
- Added `.github/workflows/edit-pdf-validation.yml`, a path-filtered pull-request check that runs TypeScript checks and a production build. It does not deploy or change Netlify/Pages/Firebase workflows.
- Netlify Git integration was separately verified read-only: `thevloger2024/pdf_ai` / `main` automatically deploys to the existing `pdfaif` production site. No Netlify setting was modified.
- Verification at this point: automated PR checks and Netlify Deploy Preview are **PENDING**. Real-browser interaction and real-PDF output checks remain **NOT RUN** until tested.


### 18.6 Deployment clarification — December 19, 2026

- The owner requested Git-based automatic Netlify production deployments. A read-only Netlify Agent Runner inspection confirmed that `pdfaif` is connected to GitHub repository `thevloger2024/pdf_ai`, with `main` as its production branch.
- Verified Netlify build settings: base directory is repository root, build command is `bun run build`, and publish directory is `dist`. Pushes to `main` automatically build and publish to `https://pdfaif.netlify.app`.
- No Netlify setting was changed because the required Git connection and automatic production behavior were already enabled.
- Keep the existing GitHub Pages workflow intact for now; do not remove or reconfigure it as part of this Edit PDF improvement.
- This deployment clarification supersedes the earlier wording in section 17.1 that described GitHub Pages as the sole release path. Do not run a separate manual production deploy for this feature; merge the reviewed branch to `main` and let the connected Git workflow publish it.


## 19. Universal change-control and consolidated PR rule — 2026-12-19

Every plan, requirement, source, website/route, test, configuration, security, hosting and deployment change must follow `MARK-UNIVERSAL-CHANGE-CONTROL.md`. Root `AI_CHANGELOG.md` is the only active append-only audit register for MARK 3. Each coherent batch must include one entry recording requester/actor/IST time, reason, before/after, affected site/routes, exact paths, tests PASS/FAIL/NOT RUN, commit/PR, provider/site/deploy ID/status, approval and rollback. Group related files, plan updates and tests in one PR; reuse an open matching PR. A single PR cannot modify independent repositories. The current Netlify/GitHub Pages/Firebase release boundaries and all Auth/data restrictions remain unchanged.


## 19. Universal change-control and consolidated PR rule — 2026-12-19

All MARK 3 contributors follow `MARK-UNIVERSAL-CHANGE-CONTROL.md`. Root `AI_CHANGELOG.md` remains the only active append-only audit register for every product requirement, plan, Edit PDF feature, source file, site/route, test, configuration, security, CI, hosting, release and deployment change. Each coherent batch records requester, actor, IST timestamp, reason, before/after user-visible behavior, affected pages/routes, exact paths, PASS/FAIL/NOT RUN checks, branch/commit/PR, deployment provider/site/URL/deploy ID/status, approval, rollback and remaining risks. Group related implementation, plan, tests and log in one PR; reuse a matching open PR. A GitHub PR cannot span independent repositories. The Edit PDF-only focus and existing protected Auth/Firebase/data/hosting rules remain unchanged.
