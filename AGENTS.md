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
