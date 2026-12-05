---
name: verify-marsbank
description: Drive Mars Bank's web UI on a dedicated local port and prove banking user paths with Playwright screenshots, ARIA snapshots, and register API evidence.
---

# Verify Mars Bank

Do not treat Vitest component tests as proof of the running app.

- **Fast smoke:** `npm run test:e2e` (isolated ports `4173`/`4174`, proves login + Accounts + incoming bell).
- **Screenshot/evidence harness (isolated port `4317`, `MARSBANK_NEXT_DIST_DIR=.next-verify`):**
  ```bash
  node .cursor/skills/verify-marsbank/scripts/launch.mjs
  node .cursor/skills/verify-marsbank/scripts/doctor.mjs
  node .cursor/skills/verify-marsbank/scripts/drive.mjs <login|accounts|balances|transfer|cards|activity|notifications|reports|settings>
  node .cursor/skills/verify-marsbank/scripts/cleanup.mjs
  ```
- **Isolation rules:** Never attach to `:3000` or any process this run did not start. Never `pkill next`; always stop with `cleanup.mjs` (which preserves `.cursor/skills/verify-marsbank/evidence/<runId>/<feature>/`).
- **Proof rules:** Exercise real UI controls (click the `label` wrapping a resident radio — the input is 1px-clipped; do not hand-set `marsbank-demo-session` or stub `/api/*`). Capture before + after states plus `/api/register` JSON. Run `drive.mjs settings` to restore seed balances after mutating drives.
- **PR media:** `pr-evidence.mjs publish` commits pinned-SHA PNGs/GIF under `docs/verification/<slug>/`; `pr-evidence.mjs check` verifies logged-out HTTP 200 loading. On private repos, raw GitHub URLs 404 — drag-and-drop into the GitHub PR editor instead.
