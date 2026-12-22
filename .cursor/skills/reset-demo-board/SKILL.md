---
name: reset-demo-board
description: Resets the Mars Bank Jira demo board, GitHub demo pull requests, Cursor Project board, Agent SDK bug-triage demo artifacts, and Figma design-sync demo artifacts to demo-ready state without touching marsbank-plan work, marsbank-ios tickets (MARS-33..41), demo-example PRs, demo-bug-seed tickets, or permanent Figma baselines (PRs #57/#58 and MARS-29).
disable-model-invocation: true
---

# Reset the Mars Bank demo board

Run only when explicitly asked. Never edit `features.md` or `demo-plan.md`. Live 5-column `MARS` board (`1189`) transitions: `11` `To Do`, `21` `In Progress`, `2` `For review` (board column `For Review`), `31` `Done`, `3` `Cancelled` (board column `Canceled`). Never force-push `main`. Full pre-demo pairs `demo-reset` Teardown -> this skill -> `demo-reset` Pre-demo.

## IDs & boundaries
- **Jira:** `fe-anysphere-demo.atlassian.net`, `cloudId: 564eb250-21c1-45d7-81f9-527d6bf705ad`, project `MARS` (board `1189`). Ben `accountId: 712020:03561c63-15cd-478b-a933-718f6a201f8e`.
- **Protected (never touch/cancel/revert):** `demo-example` PRs `#30`/`#31`/`#35`; merged `#25`, `#33`, `#57`, `#58`; `MARS-3` (`31` `Done`); `MARS-12..21+` (`marsbank-plan` / `Demo Plan`); `MARS-23`, `MARS-24` (`demo-bug-seed`, keep in `11` `To Do`); `MARS-29` (`31` `Done`) & `.request-queue-item` baseline; `MARS-33..41` (`marsbank-ios` Epic & stories on Origin `flylo-air/marsbank-ios`).
- **Descriptions:** Restore `MARS-5..11` from `/cursor/stores/bc-7f1a60e0-ea46-4d78-9dca-57979f5bcd65/docs/features.md` (exact whole-token key bullet sentence + `*Layers:*` line; do not toggle checkboxes).
- **Scopes:** `reset MARS-N` (`N=1..11`) -> only that story; `reset bug triage`/`reset sdk bugs` -> step 3 only; `reset figma demo`/`reset design sync` -> step 4 only; refuse `MARS-12..21+` and `MARS-33..41` (`marsbank-ios`) unless confirmed; full reset -> all steps.

## Target state & steps
1. **Board stories (`MARS-1..11`) & `slack-demo`:**
   - `MARS-1/#30`, `MARS-2/#31`, `MARS-4/#35`: Jira `2` (`For review`, Ben), keep PRs/branches, Project `For Review` (Ben, `Feature`).
   - `MARS-5`: Jira `11` (`To Do`, Ben, restore description), close non-`demo-example` PRs & delete branches, Project `Queued` (Ben, clear stale links).
   - `MARS-6..11`: Jira `11` (`To Do`, `assignee: null`, restore descriptions), close non-`demo-example` PRs & delete branches, Project `Queued` (unowned, clear stale links).
   - `slack-demo`: JQL `project = MARS AND labels = slack-demo` -> transition `3` (`Cancelled`), `assignee: null`, add reset comment; close PRs/branches; Project `Canceled`.
2. **Cursor Project board:** Coordinator runs `UpdateTrackedTasks`; workers report needed updates via `SendToAgent`.
3. **Agent SDK bug-triage reset (`marsbank-triage`):**
   - Bot runs on Cursor-managed hosting as Agent SDK deployment `marsbank-triage` from `https://origin.cursor.com/flylo-air/agent-sdk-demo` (`agents/marsbank-triage`, `@grok/agent-sdk`).
   - Keep `MARS-23` & `MARS-24` (`demo-bug-seed`) in `11` (`To Do`).
   - JQL `project = MARS AND issuetype = Bug AND (labels is EMPTY OR labels not in (demo-bug-seed, canceled))` -> skip `demo-bug-seed`/`marsbank-plan`/`marsbank-ios`; add labels `canceled` + `demo-reset`, transition `3` (`Cancelled`); cancel ad-hoc Project tasks.
   - Close bot-opened bug-fix PRs & delete branches; if a fix for an unfiled demo bug (Activity search missing account/payee, or `sentThisSol` counting received credits) merged into `main`, flag for clean revert PR.
   - No local state wipe needed (state lives in hosted `ctx.host.kv` with 24h TTL dedupe plus live Jira/GitHub lookups); optionally verify `marsbank-triage` is `running` via `cursor-agent-sdk` `get_deployment` (`slug: "marsbank-triage"`).
4. **Figma design-sync reset (`WV9rQu1zH0OmIgzkYtaI77`, `#mars-bank-design` `C0CN89MPD4H`):**
   - Close open `figma-demo` / live `design-to-code` / `design-sync` PRs (not `#57`/`#58`/`MARS-29`) & delete branches; if one merged to `main`, open a clean `git revert` PR.
   - JQL `project = MARS AND labels in (design-to-code, design-sync) AND key != MARS-29 AND (labels is EMPTY OR labels != canceled)` -> add `canceled` + `demo-reset`, `assignee: null`, transition `3` (`Cancelled`), comment; cancel ad-hoc Project tasks.
   - Via Figma MCP (`create_session`): ensure node `2023:14` on Settings `23:2705` is named `PayID & transfer limits — Ready for dev`; remove any temporary `_Proposed` page. Leave Slack history as-is; note optional manual archiving of `sync/*-demo-*` Figma branches.
5. **Report:** Summarize changed Jira keys, closed/kept PRs, Project updates, `marsbank-triage` deployment status, and Figma node `2023:14` / `button-leading-icon` baseline confirmation.
