---
name: demo-reset
description: Refresh kept-open Mars Bank demo-example pull requests onto main, or restore the worktree, app ledger, disposable demo pull requests, and Project board after a demo without touching marsbank-plan or marsbank-ios work. Never merge, and never force-push main.
disable-model-invocation: true
---

# Demo reset

Pick flow: **Pre-demo** (refresh `demo-example` PRs), **Teardown** (`/demo-reset`), or **Full** (Teardown -> `reset-demo-board/SKILL.md` -> Pre-demo). Never run `git reset --hard`, force-push `main`, merge, or delete progress canvases / `verify-marsbank` evidence. Workers lack `UpdateTrackedTasks` — report board updates to coordinator via `SendToAgent`.

## Pre-demo
Run `node .cursor/skills/demo-reset/scripts/refresh-demo-examples.mjs` (rebases open `demo-example` PRs `#30`/`#31`/`#35` onto `origin/main` with `--force-with-lease`; intentional failing `demo-example` check keeps them unmerged). Leave rebase conflicts unresolved and report them.

## Teardown
1. `node .cursor/skills/demo-pstack/scripts/plant.mjs revert` -> require `healthy`.
2. `node .cursor/skills/verify-marsbank/scripts/cleanup.mjs` (even if no instance exists).
3. `git status` — report leftover `/demo-fix` files; leave unless asked to drop.
4. If local server is running, `POST /api/demo` `{"action":"reset-all"}` (or signed-in `POST /api/reset` `{"confirmation":"RESET ALL REGISTERS"}` to preserve local `transfer-form.tsx` edits).
5. Close disposable unmerged PRs in `bkarciauskas/marsbank` without merging and delete their head branches: non-`demo-example` PRs naming `MARS-1..11`, `slack-demo`, `figma-demo` / live `design-to-code` / `design-sync` (except `MARS-29`), `/demo-fix` test runs, or Agent SDK `marsbank-triage` runs. Never touch `demo-example` PRs (`#30/#31/#35`), `marsbank-plan` (`MARS-12..21+`), `marsbank-ios` (`MARS-33..41`), or merged PRs (`#33`, `#57`, `#58`).
6. Sync Cursor Project board (coordinator): keep `MARS-1/#30`, `MARS-2/#31`, `MARS-4/#35` in `For Review` (Ben); `MARS-3/#33` in `Done` (Ben); `MARS-5` in `Queued` (Ben); `MARS-6..11` in `Queued` (unowned); cancel ad-hoc demo tasks; leave `Demo Plan` (`MARS-12..21+`) and `marsbank-ios` (`MARS-33..41`) untouched.
