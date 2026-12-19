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


## 2026-12-19 — ChatGPT (GPT-6) — Harden Edit PDF image overlay controls

- Owner request: improve the image-on-page workflow already added to Edit PDF, making its placement and behavior more accurate, controllable and safe.
- Reviewed the current image overlay implementation and recorded findings, implementation boundaries and acceptance criteria in section 18 of `MARK-3-MASTER-PLAN.md` before source edits.
- Added direct on-page corner resizing while preserving image aspect ratio, retained the size slider, added exact left/top percentage controls, and added keyboard arrow-key positioning (Shift for larger steps).
- Replaced DOM-ref memo sizing with rendered-page measurement and a ResizeObserver. The overlay's width/height/position are clamped against the page; applying is disabled until the preview geometry is ready.
- Reset page/image/placement/output state when a different PDF is selected; added a remove-image action and separated ResizeObserver cleanup from generated-URL cleanup.
- Verify the actual PNG/JPEG/WebP file signature before accepting it, check image decode and pixel limits, keep WebP conversion local, and set the limit to 15 MB / 20 megapixels.
- Preserve the two explicit actions. Validate every target page before drawing; keep same physical image dimensions and top-left offsets for Apply to all pages. Reject rotated pages and non-default crop/media boxes with a clear error until transform support has dedicated tests.
- Added `.github/workflows/edit-pdf-validation.yml` to run `npm run lint` and `npm run build` for relevant pull requests. This is a check-only workflow; it does not publish the site.
- No new dependencies, user-file uploads, Auth/Firebase/Firestore changes, unrelated PDF tool changes, or hosting-setting/workflow modifications.
- Netlify Git integration was verified read-only: pushes to `main` automatically build and publish the existing `pdfaif` site.
- Verification: CI and Netlify Deploy Preview **PENDING**; manual real-browser, real-PDF, mobile touch, history/download/share checks **NOT RUN**.


## 2026-12-19 — ChatGPT (GPT-6) — Verify Netlify Git auto-deployment target

- Owner asked that Git pushes automatically update PDF AI on Netlify.
- Read-only Netlify inspection confirmed GitHub App connection to `thevloger2024/pdf_ai`, production branch `main`, automatic production builds enabled, build command `bun run build`, publish directory `dist`, and repository root as base directory.
- No Netlify settings, site IDs, domains, build triggers or deploys were changed during verification. The existing `main` push is the release path; the GitHub Pages workflow remains preserved.
- Updated section 17/18 of `MARK-3-MASTER-PLAN.md` to supersede the earlier sole-GitHub-Pages wording with the newly verified Netlify Git release path.


## 2026-12-19 — ChatGPT (GPT-6) — Fix duplicate accessibility props in Edit PDF overlay

- The pull-request TypeScript check identified duplicate JSX `role` and `aria-label` attributes on the image overlay.
- Removed the earlier duplicate attributes and retained one accessible `role="group"` and one descriptive label for keyboard movement and resize controls.
- Verification: fix committed to the feature branch; the updated pull-request TypeScript/build checks are pending. Real browser and touch interaction tests remain NOT RUN.


## MARK3-20261219-01 — 2026-12-19 22:17:56 IST — Adopt universal change-control and PR batching

- **Requester / approval:** Project owner requested a single auditable change process across all MARK projects. Governance policy only; no production release approval implied.
- **Actor:** ChatGPT (GPT-6), GitHub-connected documentation workflow.
- **Status:** IMPLEMENTED on `docs/universal-change-control`; PR review/merge PENDING.
- **Reason / plan:** Standardize the audit fields for plan, source, website, route, tests, configuration and deployment changes; avoid PRs per file or tiny fix.
- **Before → after:** Existing MARK 3 plan, safety and changelog instructions existed. A dedicated universal policy now specifies one canonical log, required record fields, plan-before-implementation and consolidated PR batching.
- **Affected site / routes:** Documentation/governance only; PDF AI production pages and `/edit` runtime unchanged.
- **Exact files:** Added `MARK-UNIVERSAL-CHANGE-CONTROL.md`; modified `AGENTS.md`, `PROJECT_SAFETY_RULES.md`, `MARK-3-MASTER-PLAN.md` and this `AI_CHANGELOG.md`. No files deleted.
- **Protected-workflow impact:** No PDF source, Firebase/Auth, Firestore, user documents, dependencies, Netlify, GitHub Pages or deployment workflows changed.
- **Git:** Branch `docs/universal-change-control`; same batch commit is visible in the branch/PR history; PR PENDING.
- **Checks:** Existing rules/plans/log inspected — PASS. App TypeScript/build/browser/PDF checks NOT RUN (documentation-only).
- **Deployment:** Production site impact NONE; Netlify/Firebase/GitHub Pages deployment NOT RUN.
- **Owner approval:** Owner authorized the cross-project documentation rule. No hosting/deployment setting change was requested or performed.
- **Rollback:** Revert this documentation-only batch; last-known-good production artifact is unaffected.
- **Remaining risks:** Review and merge the single consolidated MARK 3 policy PR.


## MARK3-20261219-01 — 2026-12-19 22:17:56 IST — Adopt universal change-control and PR batching

- **Requester / approval:** Project owner requested one common audit and consolidated-PR process across MARK projects; policy approval only, not a production release approval.
- **Actor:** ChatGPT (GPT-6), GitHub-connected documentation workflow.
- **Status:** IMPLEMENTED on `docs/universal-change-control`; PR review/merge PENDING.
- **Reason / plan / acceptance:** Standardize recording of plan, code, website/route, tests, settings, release and deployment changes; avoid a new PR for every file or tiny edit.
- **Before → after / user-visible impact:** Existing MARK 3 plan, contributor instructions, safety rules and root AI_CHANGELOG existed. A dedicated universal policy now defines one canonical log, complete entry fields, plan-before-implementation and coherent-batch PR reuse. User-facing PDF AI behavior is unchanged.
- **Affected site / route:** Documentation only; production site `https://pdfaif.netlify.app`, `/edit`, and every other route unchanged.
- **Exact files:** Added `MARK-UNIVERSAL-CHANGE-CONTROL.md`; modified `AGENTS.md`, `PROJECT_SAFETY_RULES.md`, `MARK-3-MASTER-PLAN.md` and this `AI_CHANGELOG.md`. Deleted: NONE.
- **Protected-workflow impact:** No PDF source, dependencies, Firebase/Auth, Firestore, user documents, Netlify/Pages/Firebase hosting configuration, CI triggers or production data changed.
- **Git:** Branch `docs/universal-change-control`; one consolidated docs commit for this batch; PR PENDING.
- **Checks:** Existing instructions, plan and changelog inspected — PASS. TypeScript/build/PDF browser interaction tests NOT RUN (documentation-only).
- **Deployment:** Production site impact NONE; Netlify/Firebase/GitHub Pages deployment NOT RUN. A branch preview may occur from existing Netlify settings; no setting was changed.
- **Owner approval:** Owner authorized universal governance docs; no production deployment or hosting change approved/performed.
- **Rollback:** Revert this docs-only commit/PR. The last known-good production PDF AI deployment is unaffected.
- **Remaining risks:** Merge the consolidated policy PR after review; continue to document real-PDF/browser checks separately from source/CI checks.
