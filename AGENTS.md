<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

# Mars Bank

Fictional retail demo bank using whole model tokens (not blockchain assets) and an in-memory local ledger (`DB_POSTGRES_URL` for Postgres).

## Domain judgment

- **Two visual worlds:** Public/login uses Orbital Registry (dark graphite/dust, Saira Extra Condensed, square corners); `/banking` uses Search-led Account Desk (light canvas, graphite chrome, Hanken Grotesk, flat cards). Keep it feeling like a credible bank — no sci-fi HUD chrome or fabricated rates/awards.
- **Color semantics:** In `/banking`, signal blue marks spendable money and positive posted movement only — never loan debt, credit owed, original principal, or credit limits. Oxide is reserved for primary actions and active rail edge.
- **Ledger semantics:** Posted movement totals are posted lines, not available balances. Ledger available totals sum spendable deposits only (exclude unused credit and loan balances). When a product changes a shared column's meaning, keep the grid and restate the row's words.
- **Scope & skills:** Leave `/demo` working. For UI changes, verify against a live instance (`.cursor/skills/verify-marsbank/SKILL.md`). For transfer/ledger changes, check `.cursor/skills/transfer-ledger-verification/SKILL.md`. For Figma links/syncs, use `.cursor/skills/design-sync/SKILL.md`.

## Before you finish

```bash
npx tsc --noEmit
npm run lint
npm run test
```
