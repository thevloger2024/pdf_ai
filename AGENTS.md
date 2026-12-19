# Repository Contributor Instructions

Read `PROJECT_SAFETY_RULES.md` and `MARK-3-MASTER-PLAN.md` before editing anything.

- Preserve all existing PDF tools, file outputs, login/auth, Firestore rules/data, admin/profile, routes, PWA and the currently approved hosting workflow.
- Update the master plan before a new requirement, architecture, security, dependency, data or deployment change.
- Use a dedicated branch; inspect the baseline and affected tests first.
- Run TypeScript lint, build and targeted PDF/auth/rules/browser smoke tests. Failed or unrun checks block merge/deploy claims.
- No hosting-provider switch, workflow trigger edit, Firebase project/rules/auth change, data migration or production deploy without exact owner approval.
- Record every change in root `AI_CHANGELOG.md` (append-only), even a small fix.
- Never commit service-account keys, API secrets or user documents.


## Universal change-control requirement
Read `MARK-UNIVERSAL-CHANGE-CONTROL.md` before any change. `AI_CHANGELOG.md` at repository root is the one append-only audit log for all MARK 3 planning, source, site, route, test, configuration and deployment changes. Append one complete entry per coherent work batch in the same PR. Batch related files and use one PR; reuse an existing open PR for the same scope. A GitHub PR cannot span separate repositories. Do not change the existing hosting, auth, Firebase, Firestore or deployment approvals as part of this policy.


## Universal change-control — mandatory
Read `MARK-UNIVERSAL-CHANGE-CONTROL.md` before every change. Root `AI_CHANGELOG.md` is the single active append-only audit register for all MARK 3 plans, source, website/routes, tests, configuration, security, CI, deployment and release work. Record every coherent batch with requester/actor/IST time, rationale, before/after behaviour, affected pages/routes, exact files, checks PASS/FAIL/NOT RUN, branch/commit/PR, deployment provider/site/URL/deploy ID/status, owner approvals and rollback. Group related code, plan, tests and changelog into one PR; reuse an existing matching PR. Do not open a PR per file or tiny fix. A GitHub PR is scoped to one repository and cannot span separate MARK repos. Existing MARK 3 focus on Edit PDF and all Firebase/Auth/data/hosting restrictions remain binding.
