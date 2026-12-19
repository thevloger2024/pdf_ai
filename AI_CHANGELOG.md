# MARK 3 — AI Change Log

Canonical append-only record for AI-assisted changes in `thevloger2024/pdf_ai`. Read `PROJECT_SAFETY_RULES.md` and `MARK-3-MASTER-PLAN.md` before making changes. Never rewrite or delete earlier entries.

## 2026-12-13 — ChatGPT (GPT-6) — Apply universal project workflow-safety rule

- Owner request: every MARK project must preserve its existing website/project workflows and record every change, even small changes, in its own repository.
- Added `PROJECT_SAFETY_RULES.md` and `AGENTS.md`; linked the rules from `README.md`; added the rule to the canonical `MARK-3-MASTER-PLAN.md`.
- Explicit protected surfaces: PDF processing/output tools, IndexedDB history, Google sign-in/Auth, Firestore rules/data, admin/profile, routes/PWA and the approved deployment workflow.
- Verification: documentation read-back only; no application source, Firebase, Auth/OAuth, Firestore, hosting workflow, dependencies or deployment changed. Tests/build: **NOT RUN** (documentation-only).
- Remaining risk: this policy branch must be reviewed/merged; it does not itself test the live website.


## 2026-12-19 — ChatGPT (GPT-6) — Plan visual image placement in Edit PDF

- Owner request: let users position an image on a selected PDF page, resize it, and optionally apply the same placement to every page.
- Updated `MARK-3-MASTER-PLAN.md` before implementation with the workflow boundary, page-relative placement behavior, local-only processing, image validation, privacy, and verification requirements.
- Implementation is in progress on `feat/pdf-edit-image-placement`; no source, Firebase/Auth, Firestore, or hosting configuration has been changed yet.


## 2026-12-19 — ChatGPT (GPT-6) — Implement image placement in Edit PDF

- Added the **Image on PDF** panel to the existing Edit PDF route. Users can upload a PNG/JPG/WebP image, drag it over a page preview, resize it, and apply it to the selected page or all pages.
- Apply-to-all preserves the exact image dimensions and top-left offsets across pages. It rejects a placement that cannot fit on every target page instead of silently scaling/moving the image.
- Uses local browser image decoding/conversion and pdf-lib to preserve the original PDF page content; generated output is downloadable/shareable and uses existing IndexedDB history. Added image size/pixel limits and object-URL cleanup. No new dependency or cloud file transfer.
- Existing text editing remains present; no login/Auth, Firebase configuration, Firestore rules/data, routes or deployment workflows were modified.
- Verification status at documentation update: **CI pending; browser interaction test NOT RUN**. Do not claim deployment or test success until GitHub Actions confirms it.


## 2026-12-19 — ChatGPT (GPT-6) — Merge image-placement feature into main

- Merged the reviewed image-placement implementation from `feat/pdf-edit-image-placement` into the canonical `main` branch while preserving the existing main history.
- GitHub Pages is the requested static release target; the existing Pages workflow remains the only automated build/deploy path touched by the main-branch push. Firebase manual-release workflow and Netlify were not intentionally triggered.
- Pages workflow result for this merge commit: pending verification. Browser-based real-PDF validation remains NOT RUN.


## 2026-12-19 — ChatGPT (GPT-6) — Set Edit PDF as the sole active focus

- Owner decision: concentrate MARK 3 development exclusively on the existing Edit PDF tool until the owner changes this priority.
- Other PDF AI tools and unrelated routes are to remain stable; no parallel enhancements/refactors for them during this focus period.
- Scope includes stabilizing and testing current text editing and image placement, then building an editor-only backlog with acceptance criteria. Keep Auth, Firebase, Firestore, existing data, and hosting workflow boundaries protected.
- Documentation updated in `MARK-3-MASTER-PLAN.md`. No application source or runtime behavior changed in this scope-setting update.
