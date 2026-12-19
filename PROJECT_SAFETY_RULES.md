# Project Safety Rules — Mandatory Workflow Protection

**Applies to:** MARK 3 — PDF AI  
**Canonical repository:** `thevloger2024/pdf_ai`  
**Effective:** 2026-12-13

A feature is not successful if it breaks an existing PDF workflow, account, document, user record, route, hosting target, deployment process or security boundary.

## 1. No-regression rule

- Read this file and `MARK-3-MASTER-PLAN.md` before any change. Inspect the current branch/commit, working tree, source, tests, package scripts, Firebase config, workflow files and the currently approved deployment source.
- Preserve every existing PDF/image/document tool, accepted formats, preview, output/download, local history, Google sign-in, profile/admin, language/theme, SEO, PWA and routing behaviour unless the owner explicitly requests a change.
- Make small, additive, reversible changes. Do not combine unrelated refactors, dependency upgrades or hosting changes with a feature.
- MARK 3 remains PDF AI and must not be mixed with MARK 1, MARK 4, MARK 16, MARK 31, MARK 32 or MARK 33.

## 2. Verification gates

For each change run the relevant available checks: dependency installation/lockfile validation, TypeScript lint, production Vite build, PDF-tool regression tests, auth/rules tests, and browser/mobile smoke tests for affected workflows. Add tests for every bug fixed.

- No merge/deploy when a required check fails.
- Mark unavailable checks **NOT RUN**; source review is not a build pass.
- Verify representative inputs and outputs for affected document tools, including malformed/large-file handling and memory cleanup.
- Review the final diff for secrets, private documents, unexpected generated output and unrelated workflow changes.

## 3. Firebase, authentication and deployment protection

- Preserve Firebase project/database/App IDs, Firestore rules and collections, Authentication/OAuth/authorized-domain configuration, Storage and service-account secrets unless the owner approves the exact change.
- Never treat Firebase client config as an authorization control. Never weaken Firestore rules or make global stats/settings public-write.
- Preserve the currently approved manual production release gate and target; never switch Firebase/GitHub Pages/Netlify/Vercel, change workflow triggers, change domains or deploy without explicit approval for that deployment.
- Do not enable Netlify previews or alter Pages/Firebase production workflows as an incidental side effect.
- Never upload user PDFs, images, account data or activity content to a new backend without explicit owner approval and a clear consent/privacy design.

## 4. Data and change control

- DB/rules changes must be least-privilege, tested for unauthenticated/normal/admin users, backward-compatible and accompanied by a rollback plan.
- Any data migration requires a verified backup, validation queries, staging test and explicit owner approval before destructive work.
- Use dedicated branches; do not force-push or overwrite other work.
- Update the existing master plan before implementing any new feature, architecture, dependency, security, data or deployment decision.
- Record every work batch—even a one-line fix—in the canonical AI changelog. If no changelog exists, create a root `AI_CHANGELOG.md`. Keep prior entries append-only.

## 5. Release discipline

No production release until type-check/lint, build, relevant tool regression tests, auth/rules tests and affected browser routes pass. Test the deployed URL only after an explicitly authorized deployment. Provide a rollback to the last known-good artifact. Never claim zero bugs or zero crashes.

## 6. MARK 3 protected workflows

PDF merge/split/compress/chunk/watermark/edit/convert, image and document compression, batch rename, local IndexedDB history, Google sign-in, user profile/activity, admin tools, public routes, current Firebase target and the existing hosting release boundaries are protected.


## 7. Universal change-control and PR batching

Follow `MARK-UNIVERSAL-CHANGE-CONTROL.md`. Root `AI_CHANGELOG.md` is the sole active append-only audit register for every plan, source, website, route, configuration, test, CI, release and deployment change. Every work batch must record requester, actor, IST timestamp, rationale, before/after, exact files, affected site/routes, test PASS/FAIL/NOT RUN, branch/commit/PR, provider/site/URL/deploy ID/status and rollback. Group related implementation, plan, tests and changelog into one PR; reuse an open matching PR instead of opening one per small change. A PR cannot cross independent repositories. Existing MARK 3 restrictions on Firebase/Auth/Firestore, data, user documents, hosting and deployment remain unchanged.


## 7. Universal change-control and PR batching

Follow `MARK-UNIVERSAL-CHANGE-CONTROL.md`. Root `AI_CHANGELOG.md` is the sole active append-only audit record for every plan, source, UI, route, PDF workflow, test, configuration, CI, security, hosting, release and deployment change. Every batch records requester/actor/IST time, reason, before/after, affected site/routes, exact file paths, checks PASS/FAIL/NOT RUN, branch/commit/PR, provider/site/URL/deploy ID/status, approval, rollback and remaining risks. Combine related work in one branch/PR and include plan/tests/log together; reuse a matching open PR. A PR cannot span separate repositories. Do not relax MARK 3's protected Firebase/Auth/Firestore/user-document/hosting or release boundaries to reduce PR/check counts.
