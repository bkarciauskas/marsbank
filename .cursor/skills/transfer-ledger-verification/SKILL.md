---
name: transfer-ledger-verification
description: Formal TLA+ verification of Mars Bank transfers (both ledger repositories, route, transfer form, and step-contract). Use when editing transfer/ledger code or updating verification.
---

# Transfer ledger verification

Files live in `verification/transfer-ledger/` (`TransferLedger.tla` header maps actions to code; `covered-files.txt` lists covered files; `check.sh` encodes the baseline).

1. **Check drift:** `bash verification/transfer-ledger/check.sh --drift`. If no covered transfer function changed, stop.
2. **Run TLC + step-contract:** `npm run verify:transfer-ledger` (needs Java 11+; ~70s on 8 cores). Use `--set Switch=FALSE baseline` to test switch toggles.
3. **Sync model & `sync-commit`:** Update `TransferLedger.tla`, `MC.tla`, `step-contract.test.ts`, and `check.sh` for intended changes. Only after a clean committed pass and diff review, run `git rev-parse HEAD > verification/transfer-ledger/sync-commit`. Never move `sync-commit` to silence `--drift` without review.
4. **Never weaken properties or drop scenarios to hide findings.** Open known findings:
   - **Retry double-pay (`finding-retry-*`):** `postTransfer` mints a new `requestId` per call; a network error mid-commit lets a retry pay twice (`reference-retry-same-request-id-postgres` shows the fix).
   - **Card/loan overpay loss (`finding-overpay-memory`):** `credit()` clamps `owed`/`remaining` at 0 via `Math.max(0, ...)`, destroying excess tokens (`step-contract.test.ts` pins `knownOverpayLoss`).
