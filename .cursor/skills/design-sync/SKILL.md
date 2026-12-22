---
name: design-sync
description: Two-way sync between Mars Bank code and Figma file "Mars Bank — Design System" (WV9rQu1zH0OmIgzkYtaI77). Use for figma.com links, syncing code UI to Figma, or design-drift sweeps.
---

# Design sync

Figma owns design intent; code owns behaviour and token values (`app/globals.css`); `design/figma-map.json` owns node mappings. Never change a Figma token value before code changes it.

- **File:** `WV9rQu1zH0OmIgzkYtaI77` | **Channel:** `#mars-bank-design` (act only on `@Mars Bank Crew` mention) | **Jira:** `MARS` (`.cursor/rules/jira-workflow.mdc`).
- **MCP order:** Load `figma-design-to-code` before `get_design_context`; `figma-use` + `figma-generate-library`/`figma-generate-design` before `use_figma`. Call `create_session` first and reuse `sessionId`.
- **Design -> Code:** Require link in `WV9rQu1zH0OmIgzkYtaI77` with `node-id` and `Ready for dev` in the node/frame name (else reply once and stop). Reuse thread `MARS` key or create a `design-to-code` Story (never name `MARS-5` in PR titles — `reset-demo-board` closes unmerged PRs naming it). Call `get_design_context` (retry with `disableCodeConnect: false` if prompted); keep `var(--desk-*)`, drop Tailwind classes. Add side-by-side Figma + 1440px app screenshots to the PR, update `figma-map.json`, transition Jira -> `2` (`For review`), enable squash auto-merge (never press merge). After merge: Jira -> `31` (`Done`), rename frame `Ready for dev` -> `In code`.
- **Code -> Design:** Run `node scripts/design-drift.mjs --json`; if no unmapped or `missing-in-figma` entries, stop. Create a `design-sync` Task (`21`), branch Figma via `create_branch` as `sync/<short-desc>` (never edit main library pages directly; fallback to `_Proposed` page if branching fails), build with auto layout + variable bindings + preview frame, mark `proposed` with branch node IDs in a `figma-map.json` PR (Jira -> `2`). After human merges Figma branch, re-resolve main-file IDs by name and mark `mapped`.
- **Figma quirks:** `create_branch` returns a new `fileKey`. New branch nodes get new IDs after merge (re-resolve by name). Local text/effect style IDs differ on branches — look up by name (`$fig.getStyle(...)`).
- **Live demo (`figma-demo`):** For live demo runs or repeatable targets (`2023:14` PayID & transfer limits, `button-leading-icon`), label PR `figma-demo`, keep auto-merge OFF, name Figma branch `sync/<slug>-demo-<yyyymmdd>-<n>`, and do not rename `2023:14` unless merged to `main`.
