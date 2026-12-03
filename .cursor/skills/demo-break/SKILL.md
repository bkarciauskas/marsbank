---
name: demo-break
description: Plant the known Mars Bank offset-available hold for a live pstack TDD demo. Use only when a human types /demo-break. Never invent a bug, commit, or merge.
disable-model-invocation: true
---

# Plant the demo bug

1. Run `node .cursor/skills/demo-pstack/scripts/plant.mjs apply` from repo root and require JSON `state: "planted"`.
2. Stop. Do not edit other files, commit, open a PR, merge, or push to `main`.
3. Live talk track (`http://localhost:3000`): sign in as Aaron -> Send -> Between my accounts -> send `10000` from Sol Account to habitat loan -> Sol Account **Available** stays frozen on accounts list / send form (detail hero reads `current`). Leave `lib/ledger.test.ts` red until `/demo-fix`.
