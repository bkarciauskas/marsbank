---
name: design-sync
description: Two-way sync between Mars Bank code and the Figma file "Mars Bank — Design System". Design to code turns a Figma link posted in #mars-bank-design into a PR. Code to design adds code-only UI to the Figma library on a branch. Use when someone posts a figma.com link to implement, asks to sync a page or component to Figma, asks about design drift, or a design-sync sweep fires.
---

# Design sync

Figma owns design intent: how components and unshipped screens look. Code owns behaviour and token values (`app/globals.css`). `design/figma-map.json` owns which Figma node is which code. Never change a token value in Figma that code has not changed first.

- File: `WV9rQu1zH0OmIgzkYtaI77` ([Mars Bank — Design System](https://www.figma.com/design/WV9rQu1zH0OmIgzkYtaI77))
- Channel: `#mars-bank-design`. Act only on an `@Cursor` mention.
- Jira: `MARS`, following `.cursor/rules/jira-workflow.mdc` (`21` In Progress, `31` Done, `11` To Do).
- Load each Figma skill before its tool: `figma-design-to-code` before `get_design_context`; `figma-use` with `figma-generate-library` (components) or `figma-generate-design` (screens) before `use_figma`. Call `create_session` first and pass its `sessionId` on every Figma call.

## Drift check

```bash
node scripts/design-drift.mjs                 # whole repo, markdown
node scripts/design-drift.mjs --json          # same, for agents
node scripts/design-drift.mjs --base <sha>    # only files changed since <sha>
```

It lists page routes, `components/**/*.tsx` files, and `app/globals.css` custom properties that have no `figma-map.json` entry, entries whose code is gone, and `elements` marked `missing-in-figma` or `proposed`. The `design-drift` workflow runs it on every PR and on `main`; it is informational and never blocks a merge. It does not call Figma.

`figma-map.json` sections:

- `routes`: route → `screens` (frame IDs), or `status: "ignored"` with a reason.
- `components`: file → `figma` (component or set IDs), or ignored.
- `elements`: CSS-class or sub-file UI the file-level map can't see. `status` is `missing-in-figma`, `proposed` (built on a Figma branch, with `branch` and branch node IDs), or `mapped`.
- `tokens`: custom property → Figma `variable` ID (or effect `style` name).

## Design to code (Figma link → PR)

1. **Gate.** The link must be in `WV9rQu1zH0OmIgzkYtaI77` and carry `node-id`. The node, or a frame containing it, must have `Ready for dev` in its name. Otherwise reply once in the thread with what's missing and stop.
2. **Ticket.** Reuse a `MARS` key named in the thread. Otherwise create a Story labelled `design-to-code` with the Figma link. Transition it to `21` before writing code. Reply in the thread with the key. Never name `MARS-5` in a PR title for this work: `reset-demo-board` closes unmerged PRs naming it.
3. **Read.** `get_design_context` with the node ID, `clientFrameworks: "react,nextjs"`, `skillNames: "figma-design-to-code"`. If it answers with a Code Connect prompt, call it again with `disableCodeConnect: false`; Code Connect is deferred. The reference code uses Tailwind with `var(--desk-*)` fallbacks: keep the variables, drop Tailwind. The repo has no Tailwind.
4. **Map.** Look up each instance's main component in `figma-map.json` and reuse that file or class. Unmapped nodes are new UI: put them in the closest existing file. Values come from the `var(--…)` in the reference; Figma variables without code syntax (`space/*`) become literal pixels.
5. **Build** under `AGENTS.md`: token math through `lib/money.ts`, derived figures as pure functions in `lib/ledger.ts` with tests, UI reading `useBank()`, styles in `app/globals.css` next to the related `desk-*` rules. `DESIGN.md` colour rules hold: debt is ink, never signal blue.
6. **Verify.** `npx tsc --noEmit`, `npm run lint`, `npm run test`. Then follow `verify-marsbank` to capture the route at 1440px. Put the Figma screenshot (`get_screenshot` of the node) and the app screenshot side by side in the PR body.
7. **Ship.** Add the new UI to `figma-map.json` in the same PR. Open the PR ready for review, enable squash auto-merge, never press merge. Comment the PR URL on the ticket (it stays `21`) and post it in the thread. After the merge: move the ticket to `31` with the merged URL, and rename the frame suffix from `Ready for dev` to `In code`.

## Code to design (code UI → Figma proposal)

1. **Detect.** Run the drift check. Take `unmapped*` entries and `elements` with `missing-in-figma`. If both are empty, stop and post nothing.
2. **Ticket.** One Task per batch, labelled `design-sync`, listing every item. Transition to `21`.
3. **Branch.** `create_branch` on `WV9rQu1zH0OmIgzkYtaI77`, named `sync/<short-desc>`. If branching fails, build on a `_Proposed` page in the main file instead. Never edit library pages in the main file directly.
4. **Build** with the v1 rules in the Project store's `docs/figma-design-system-plan.md`: auto layout, every fill, stroke, padding, gap and radius bound to a variable, existing components nested as instances, and a description naming the source file. Add a small preview frame showing the component in context. Variant sets share one default per text property, so override text on the preview's instances.
5. **Propose.** Screenshot the component set and preview, then post them with the branch URL in the thread and on the ticket. Set the element to `proposed` with `branch` and the branch node IDs in a small `figma-map.json` PR. Do not merge the Figma branch.
6. **After a person merges the branch in Figma:** re-resolve the new nodes in the main file by name (`search_design_system` or `get_metadata`), set the element to `mapped` with the main-file IDs, and move the ticket to `31` once that PR merges.

## Live demo mode (`figma-demo`)

When a `#mars-bank-design` prompt asks for a live demo run (or targets either repeatable demo item — node `2023:14` `PayID & transfer limits — Ready for dev` on Settings `23:2705`, or `button-leading-icon` in `design/figma-map.json`):

- Label the GitHub PR **`figma-demo`** and **do not enable auto-merge** so `main` stays untouched until a human explicitly merges it and `reset figma demo` can close the PR cleanly.
- For Code to design live demo runs, name the Figma branch with a unique date and run suffix: `sync/<slug>-demo-<yyyymmdd>-<n>` (for example `sync/button-leading-icon-demo-20261203-1`) so repeated demos never collide with older unmerged branches.
- Do not rename node `2023:14` away from `Ready for dev` unless its PR is actually merged onto `main`.
- After a demo, say `reset figma demo` (handled by `.cursor/skills/reset-demo-board/SKILL.md`) to close `figma-demo` PRs, retire live tickets (preserving `MARS-29` and PRs #57/#58), and verify node `2023:14` is still `Ready for dev`.

## Figma facts this workflow relies on

- The file supports branches (Organization or Enterprise plan). `create_branch` returns a new file key; use it as `fileKey` for every call on the branch.
- Existing node IDs and variable IDs are the same on a branch as in main. New nodes made on a branch get new IDs (the request queue item came out as `2003:33`). Re-resolve them after a merge rather than trusting branch IDs.
- Local text and effect style IDs differ between a branch and main. Look styles up by name (`$fig.getStyle('Desk/SM')`), never by an ID copied from another file.
- `get_design_context` works with an explicit node ID; no desktop selection is needed.

## Sweeps

The Project coordinator owns a daily timer that runs the drift check on `origin/main`, and it skips the run when `main` hasn't moved since the last sweep. A merge of a Project-opened PR also triggers a check limited to that PR's files. Run one Figma writer at a time.
