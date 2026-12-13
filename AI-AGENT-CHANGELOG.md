# AI Agent Change Log

This file records material repository changes made by AI agents and the owner-approved scope for each change. Keep entries chronological; do not treat an agent's proposed or committed change as deployed until release verification is recorded.

## 2026-12-13 — ChatGPT — Firebase Hosting target for PDF AI

- **Owner request:** Prepare MARK 3 / PDF AI for Firebase Hosting at `https://pdfai.web.app`.
- **Repository:** `thevloger2024/pdf_ai`, branch `main`.
- **Changed:** `.github/workflows/firebase-hosting-merge.yml`
  - Set the Firebase Hosting site ID to `pdfai`.
  - Kept the previously configured Hosting project ID unchanged pending Firebase Console verification of the project-ID mismatch documented in `MARK-3-MASTER-PLAN.md`.
  - Replaced `npm ci` with `npm install --no-audit --no-fund` because the last Firebase deploy attempt failed on an out-of-sync lockfile; lint and build gates remain required.
  - Preserved manual-only `workflow_dispatch` production deployment.
  - Added an early check for the existing Firebase service-account GitHub secret.
  - Continued excluding the server-only bundle from the public static Hosting artifact.
- **Unchanged:** Firebase client config, Auth/login code, OAuth client IDs, Firestore database ID/rules, user data, app features, Netlify, and GitHub Pages.
- **Commit:** `536d0dd27cce918abb2827ee3761a768811a7bfb`
- **Documentation:** `MARK-3-MASTER-PLAN.md`, section 13, commit `91c7c12ee98d6a63bd9e9165fd9687f14ca761cf`.
- **Release state:** Configuration committed; not yet deployed. Firebase Hosting site creation/availability, GitHub service-account secret, Auth authorized-domain allow-list, workflow success and live URL response still require verification. Do not report the site as live until all release checks pass.


## 2026-12-13 — ChatGPT — Correct Firebase project and configure pdfai.web.app

- **Owner clarification:** The requested production address is exactly `https://pdfai.web.app`.
- **Firebase project verified from the app's existing client config:** `tera-rookery-r98sv`. The app's `firestoreDatabaseId` remains `ai-studio-7761470c-3409-40d6-9834-e02a01b2b653`; it is not substituted for the Firebase project ID.
- **Changed on `main`:**
  - `.github/workflows/firebase-hosting-merge.yml` — use the app's existing Firebase project, run on `main` pushes and manual dispatch, perform dependency install + TypeScript + build checks, remove the server-only build bundle, create/check the `pdfai` Hosting site, and deploy the `pdfai` target to the live channel.
  - `firebase.json` — add Hosting target `pdfai`; preserve `dist`, the SPA rewrite, and the Firestore rules reference.
  - `.firebaserc` — set default project `tera-rookery-r98sv` and map target `pdfai` to site ID `pdfai`.
  - `MARK-3-MASTER-PLAN.md` — add Section 13 documenting the hosting migration and release checks.
- **Commits:** workflow `411fcdcbf62ec642ce50f306588a9100af1181ac`; Hosting config `27149774ccbf8e988daa0f0898fad5285f9065a2`; project/target mapping `94fd84b899e15029ac3c5c481d78864b16552543`; master plan `4454ddaf9855f8d8c9ede2e25e47bb006a86ae25`.
- **Preserved:** `firebase-applet-config.json`, `src/lib/firebase.ts`, `src/App.tsx`, login/Auth persistence, OAuth settings, Firestore database ID/rules, user data, app features, Netlify configuration, and GitHub Pages configuration.
- **Release verification:** Firebase workflow run `49075988565` failed at the secret-presence check because `FIREBASE_SERVICE_ACCOUNT_AI_STUDIO_7761470C_3409_40D6_9834_E02A01B2B653` is missing or empty in GitHub Actions. Therefore dependency install, lint, build, site creation, and deploy did not run. No successful Firebase Hosting release is claimed.
- **Required owner action:** add a valid service-account JSON key as the named GitHub Actions repository secret, with suitable permissions on `tera-rookery-r98sv`. Then rerun the Firebase workflow and verify `pdfai.web.app` plus Google sign-in. Never put the JSON key in source control or chat.


## 2026-12-13 — ChatGPT — Reconcile final Firebase Hosting workflow

- **Reason:** Review found that the previous Hosting action used an unsupported `siteId` input, and the Hosting project ID needed to match the already-checked-in `.firebaserc` and Firebase Web App configuration.
- **Verified existing configuration:** `firebase.json` has Hosting target `pdfai`; `.firebaserc` maps target `pdfai` to site ID `pdfai` in project `tera-rookery-r98sv`; `firebase-applet-config.json` also identifies `tera-rookery-r98sv` as its Firebase project. The Firestore database ID remains the separately named `ai-studio-7761470c-3409-40d6-9834-e02a01b2b653`.
- **Changed:** `.github/workflows/firebase-hosting-merge.yml` now uses the supported `target: pdfai` input, project ID `tera-rookery-r98sv`, and the project-specific secret `FIREBASE_SERVICE_ACCOUNT_TERA_ROOKERY_R98SV`. It stays manual-only (`workflow_dispatch`), retains lint/build checks and excludes the server bundle.
- **Documentation:** Replaced duplicate/outdated Section 13 content in `MARK-3-MASTER-PLAN.md` with one reconciled deployment record.
- **Commits:** workflow correction `f226f9b38f177ed8dc94c3273743d73ceef582d2`; final project/secret correction `b75d09cadc8f498464802ce2cf6bb4eb9222d3c7`; master plan reconciliation `e3862bb4f7b06a2d5cc38daa4d39f697be7183c6`.
- **Important release blocker:** Firebase workflow run `49075988565` failed at the service-account secret check because the older AI-Studio-named secret was empty. The current workflow requires `FIREBASE_SERVICE_ACCOUNT_TERA_ROOKERY_R98SV` with a valid service-account JSON key authorized on project `tera-rookery-r98sv`. The Hosting site `pdfai` must exist in that same project. No successful live deploy is claimed.
- **Preserved:** login/Auth code, Firebase client configuration, Firestore database ID/rules, user data, and existing app functionality.


## 2026-12-13 — ChatGPT — Owner-confirmed Firebase target and read-only audit

- **Owner confirmation:** MARK 3's Firebase target is `tera-rookery-r98sv`. The alternative `pdf-ai-fin` / App ID `1:984493970435:web:144220359baae82a2eaa36` in the attached prompt is not the target.
- **Repository-side checks:** Confirmed `firebase-applet-config.json`, `src/lib/firebase.ts`, `.firebaserc`, `firebase.json`, and `firestore.rules` on `main`.
- **Confirmed config:** Web App ID `1:274842973423:web:c0b032fbc5ec87a997171a`; Firestore database ID `ai-studio-7761470c-3409-40d6-9834-e02a01b2b653`; Hosting target/site `pdfai`; project ID `tera-rookery-r98sv`.
- **Remote verification still pending:** Live Web App registration, actual Firestore DB existence/edition, actual Hosting site + live channel, currently active Spark billing plan, and live URL / Google sign-in could not be verified because this execution environment had no Firebase CLI authentication or connected Firebase MCP tool.
- **Deployment status:** Latest observed Firebase Hosting run `49075988565` failed at the missing/empty `FIREBASE_SERVICE_ACCOUNT_TERA_ROOKERY_R98SV` presence check, before build or deployment. This is not proof of a current secret value; check the current repository secret state before retrying.
- **Safety:** No Firebase project resource, code configuration, login/OAuth setting, Firestore rule/data, Hosting site or billing configuration was changed. No deployment was triggered.
- **Documentation:** Updated `MARK-3-MASTER-PLAN.md` Section 14 with exact verified/unverified boundaries.
