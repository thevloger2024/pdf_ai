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
