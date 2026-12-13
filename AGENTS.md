# Repository Contributor Instructions

Read `PROJECT_SAFETY_RULES.md` and `MARK-3-MASTER-PLAN.md` before editing anything.

- Preserve all existing PDF tools, file outputs, login/auth, Firestore rules/data, admin/profile, routes, PWA and the currently approved hosting workflow.
- Update the master plan before a new requirement, architecture, security, dependency, data or deployment change.
- Use a dedicated branch; inspect the baseline and affected tests first.
- Run TypeScript lint, build and targeted PDF/auth/rules/browser smoke tests. Failed or unrun checks block merge/deploy claims.
- No hosting-provider switch, workflow trigger edit, Firebase project/rules/auth change, data migration or production deploy without exact owner approval.
- Record every change in root `AI_CHANGELOG.md` (append-only), even a small fix.
- Never commit service-account keys, API secrets or user documents.
