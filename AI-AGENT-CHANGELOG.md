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
