---
name: demo-fix
description: Fix the planted Mars Bank offset-available hold with TDD, prove it with verify-marsbank, and open a pull request. Use only when a human types /demo-fix. Updates a Cursor canvas after every stage.
disable-model-invocation: true
---

# Fix the planted hold

Invoke `/tdd` and read `verify-marsbank/SKILL.md`. Require `node .cursor/skills/demo-pstack/scripts/plant.mjs status` -> `planted` (else tell human to run `/demo-break`). Never merge, push to `main`, or keep the planted `debit`.

Track stages (`canvas`, `tests-red`, `fix`, `tests-green`, `verify`, `pr`) via `node .cursor/skills/demo-pstack/scripts/tracker.mjs init|start|done <id>`, saving the canvas at `canvasPath` after each stage and linking it in chat:

1. **canvas:** `init`, then `done canvas`.
2. **tests-red:** Add `lib/ledger.offset-available.test.ts` asserting `applyTransfer` of `10_000` from `acc-everyday` to `acc-habitat-loan` drops `availableBalance` from `1_000_184_220` to `1_000_174_220` and posts debit+credit legs. Run `npx vitest run lib/ledger.offset-available.test.ts lib/ledger.test.ts` and require a red `available` assertion before editing `lib/ledger.ts`.
3. **fix:** `node .cursor/skills/demo-pstack/scripts/plant.mjs revert` -> require `healthy`.
4. **tests-green:** Re-run the same vitest command -> require pass.
5. **verify:** Run `verify-marsbank` `drive.mjs transfer` -> require `acc-everyday.available` dropped by `10000`.
6. **pr:** Commit only the new test file, open a ready PR with verify evidence paths/screenshots, do not merge. Lead final reply with total runtime from last canvas save.
