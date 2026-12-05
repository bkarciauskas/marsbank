import type { BankSnapshot } from "../domain";
import type { DemoScenarioId } from "./scenarios";

export type DemoLedgerFault = "reserve-settlement-hold";

export function demoLedgerFaultFor(
  scenario: DemoScenarioId | null,
): DemoLedgerFault | undefined {
  return scenario === "debug-mode" ? "reserve-settlement-hold" : undefined;
}

function holdReserveAvailable(
  before: BankSnapshot,
  after: BankSnapshot,
): BankSnapshot {
  const prior = before.accounts.find((account) => account.id === "acc-reserve");
  if (!prior || !("available" in prior)) {
    return after;
  }

  return {
    ...after,
    accounts: after.accounts.map((account) => {
      if (account.id !== "acc-reserve" || !("available" in account)) {
        return account;
      }
      return { ...account, available: prior.available };
    }),
  };
}

export function applyDemoLedgerFault(
  fault: DemoLedgerFault,
  before: BankSnapshot,
  after: BankSnapshot,
): BankSnapshot {
  switch (fault) {
    case "reserve-settlement-hold":
      return holdReserveAvailable(before, after);
  }
}
