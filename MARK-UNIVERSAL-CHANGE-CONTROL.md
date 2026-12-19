# MARK Universal Change Control & PR Batching Rules

**Applies to:** MARK3 — every human and AI contributor  
**Repository:** `thevloger2024/pdf_ai`  
**Project plan/source of truth:** `MARK-3-MASTER-PLAN.md`  
**Single canonical change register:** `AI_CHANGELOG.md`  
**Effective:** 2026-12-19 (Asia/Kolkata)

This file defines the mandatory, repository-wide rule for planning, implementing, reviewing, publishing and recording every change. Project-specific safety, security, ownership, freeze, data, hosting and release rules remain in force; where rules differ, follow the stricter rule.

## 1. One authoritative change register — mandatory

Use **only** `AI_CHANGELOG.md` as the active, append-only audit log for this repository. Do not create another changelog, split work across multiple logs, overwrite old entries, or delete/rewrite history. Existing legacy log files (if any) are historical archives and must not receive new entries unless this project's instructions explicitly name them as canonical.

Record every work batch that changes or proposes to change any of the following:
- Product/site requirements, plans, roadmaps, decisions, scope, feature status or acceptance criteria.
- Website/app UI, pages, routes, content, text, styles, assets, APIs, data models or user workflows.
- Source code, scripts, tests, dependencies, lockfiles, build settings, CI/CD, security, permissions, configuration or documentation.
- Hosting, domains, environment, database/schema/data, integrations, releases, APK/installer/artifacts, production deployment, rollback or hotfixes.
- A failed, reverted, cancelled or abandoned implementation attempt that changed repository files or a live environment.

A single entry may cover several related files in one coherent batch; list **every exact path** and explain the changes. Do not make one changelog entry per file. Append the entry in the same branch/PR/commit batch as the work it records, before merge or release. A chat message is not a permanent project record.

## 2. Required change-log fields

Every entry must contain:
1. **Change ID:** `MARK3-YYYYMMDD-NN` (unique within this project).
2. **Date/time:** ISO 8601 with `Asia/Kolkata` / IST offset.
3. **Requester/approval:** who asked for or approved the work; distinguish request from release approval.
4. **Actor:** human, AI/agent name and model/tool where known.
5. **Status:** PROPOSED / IN PROGRESS / IMPLEMENTED / TESTED / MERGED / DEPLOYED / FAILED / ROLLED BACK. Do not combine these stages or claim a later stage without evidence.
6. **Reason and plan:** objective, relevant plan section/issue/task, acceptance criteria and whether the plan changed.
7. **Before → after:** what the user/site could do before and what changed; record the affected feature, page, route, screen, API, data or workflow.
8. **Exact files:** all paths added, modified or deleted; state NONE where no repository file changed.
9. **Impact review:** user-visible/site impact; protected workflows checked; Auth/data/security/permissions/dependencies/hosting/CI impact, with NONE stated explicitly where applicable.
10. **Git review:** branch, commit SHA, PR number/link and merge SHA (when applicable).
11. **Verification:** exact commands/checks and environment; each result PASS / FAIL / NOT RUN with a brief output/evidence summary. Never turn NOT RUN into PASS.
12. **Deployment record:** provider, project/site, environment, public URL, source commit, deploy/release ID, automatic/manual method, timestamp and READY/FAILED/NOT RUN. Use NONE when not applicable.
13. **Approval and rollback:** required owner approval, last known-good version/artifact and exact rollback/revert method.
14. **Remaining risks:** limitations, follow-up task and tests still required.

Never put passwords, API keys, tokens, private keys, signing material, service-account contents, database credentials, private user/student data, or user-uploaded document/media contents in the log. Store only redacted identifiers and safe summaries.

## 3. Plan-before-implementation rule

- Before implementing a new requirement, feature, change in product behaviour, architecture, dependency, data/security policy, hosting or release decision, update `MARK-3-MASTER-PLAN.md` (or the already-authoritative feature plan referenced by it).
- Include scope, reason, affected workflows, acceptance criteria, risks and verification/rollback plan.
- For a bug fix or small implementation inside already-approved scope, update the plan when its requirements/status/decision/acceptance criteria change; the changelog entry remains mandatory for **every** work batch.
- If work changes the plan itself, record that document change in the same canonical changelog entry.
- Mark proposals as PROPOSED until implemented; mark implementation, test, merge and deployment separately.

## 4. One consolidated PR per coherent batch — Git/CI usage rule

- Do not create a separate PR for every file, tiny fix, plan edit, changelog append or related subtask.
- Group all related implementation, tests, plan updates and the one changelog entry into **one coherent branch and one PR** for this repository.
- If an open PR already covers the same project/task/scope, add the related commits to that existing branch and update that PR; do not open a duplicate.
- Create a new PR only when there is no suitable open PR and the work is a new independently reviewable batch. Unrelated/high-risk scopes may require separate PRs under the existing project rules.
- Do not push after each individual file edit. Finish the batch, review the full diff, append the changelog, run checks, then publish the consolidated commit(s) and PR.
- Fetch/inspect the latest base branch once at the start of a batch and refresh again only when needed to resolve a real base-branch change. Never force-push, rewrite history or overwrite another contributor.
- A PR belongs to one GitHub repository. A single GitHub PR **cannot** modify multiple independent MARK repositories. For a coordinated multi-project rollout, use one consolidated PR per affected repository—not one PR per file or per small change.
- Keep existing project-specific requirements for dedicated branches, agent ownership, approvals, reviews and PRs. This rule does not authorize direct pushes to protected branches, bypassing reviews, CI, branch protection or owner approval.

## 5. Test, merge and release gates

- Run relevant lint/type-check, unit/integration/regression tests, production build and affected user-journey/browser/device/data/security checks.
- Any required failure blocks merge/deploy until fixed or reverted. If unavailable, mark **NOT RUN** with the reason and do not claim release readiness.
- Check the final diff for unrelated files, secrets, user data, unexpected generated files and unauthorized workflow/configuration changes.
- Treat plan update, commit, PR open, PR merge, deployment, public availability and device/browser verification as distinct states.
- No production deploy, database write/migration, user-data change, hosting/provider switch, auth/security change, app signing/release, public binary release or workflow-trigger change without the exact owner approval required by this project's rules.
- Avoid extra deploy previews and workflow runs where the repository's existing configuration permits; do not modify CI/deploy triggers merely to save quota without approval.

## 6. Website and deployment visibility

Whenever a site/app is affected, the log must identify:
- Site/app and provider/environment (production, preview, staging, local).
- Exact page, route, screen, API or workflow changed.
- User-visible before/after behaviour.
- Public/preview URL and commit SHA.
- Deployment mechanism (Git auto-deploy or manually approved), deployment ID/release ID and final state.
- Post-deploy smoke checks and anything still NOT RUN.

For a docs-only, code-only or non-deployed batch, explicitly record **production site impact: NONE** and **deployment: NOT RUN**. Do not claim a website changed merely because a Git commit was pushed.

## 7. Preserve project identity and existing safeguards

- Keep this repository and project isolated from every other MARK project.
- Read `AGENTS.md`, `PROJECT_SAFETY_RULES.md`, this file, the plan and relevant feature docs before work.
- Project-specific rules such as Android freezes, one-writer ownership, Firebase-only production, manual deployment, database protection, privacy restrictions and device-release gates remain mandatory.
- A universal rule never overrides a more restrictive owner instruction.

## 8. Copy-ready entry template

Append a completed entry in `AI_CHANGELOG.md` using this structure:

```md
## CHANGE-ID — YYYY-MM-DD HH:mm:ss IST — Short title

- **Requester / approval:**
- **Actor / tool:**
- **Status:**
- **Reason / plan / acceptance criteria:**
- **Before → after / user-visible impact:**
- **Affected site / app / route / workflow:**
- **Exact files (added / modified / deleted):**
- **Protected-workflow and security impact:**
- **Branch / commit / PR / merge SHA:**
- **Checks:** command — PASS/FAIL/NOT RUN — evidence
- **Deployment:** provider / environment / site / URL / commit / deploy ID / status / timestamp
- **Owner approval:**
- **Rollback:**
- **Remaining risks / follow-up:**
```

**Completion rule:** no change batch is complete until its full, factual entry exists in the single canonical register above.