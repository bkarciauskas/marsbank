import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CreditAccount, OffsetAccount, Transaction } from "@/lib/domain";
import { accountId, txnId } from "@/lib/ids";
import { tokens } from "@/lib/money";
import { CreditUtilisation } from "./credit-utilisation";

const credit: CreditAccount = {
  kind: "credit",
  id: accountId("acc-credit"),
  name: "Expedition Credit",
  productName: "Mars Bank Expedition Credit Line",
  branch: "MARS-001",
  number: "•••• 9072",
  openedOn: "2025-03-11",
  limit: tokens(50_000_000),
  owed: tokens(82_640),
};

const source: OffsetAccount = {
  kind: "offset",
  id: accountId("acc-everyday"),
  name: "Sol Account",
  productName: "Mars Bank Sol Offset Account",
  branch: "MARS-001",
  number: "1038 4821",
  openedOn: "2024-02-12",
  available: tokens(1_000_184_220),
  current: tokens(1_000_184_220),
  linkedLoanId: accountId("acc-habitat-loan"),
};

const solTransactions: Transaction[] = [
  {
    id: txnId("txn-1"),
    accountId: accountId("acc-credit"),
    postedOn: "2026-08-23T18:42:00.000Z",
    description: "Valles Lift Transit",
    amount: tokens(8_960),
    direction: "debit",
  },
  {
    id: txnId("txn-2"),
    accountId: accountId("acc-credit"),
    postedOn: "2026-08-23T12:15:00.000Z",
    description: "Areology Coffee",
    amount: tokens(1_040),
    direction: "debit",
  },
];

describe("CreditUtilisation", () => {
  it("shows owing, available, and limit with the share used", () => {
    render(<CreditUtilisation account={credit} />);

    const meter = screen.getByRole("meter", { name: "Credit limit used" });
    expect(meter).toHaveAttribute("aria-valuenow", "82640");
    expect(meter).toHaveAttribute("aria-valuetext", "0.17% of limit used");
    expect(screen.getByText("0.17%")).toBeInTheDocument();
    expect(screen.getByText("82,640 tokens")).toBeInTheDocument();
    expect(screen.getByText("49,917,360 tokens")).toHaveClass("spendable");
    expect(screen.getByText("50,000,000 tokens")).not.toHaveClass("spendable");
  });

  it("draws no owing fill when nothing is owed", () => {
    render(<CreditUtilisation account={{ ...credit, owed: tokens(0) }} />);

    expect(screen.getByRole("meter").childElementCount).toBe(0);
    expect(screen.getByText("0%")).toBeInTheDocument();
  });

  it("renders current-sol card spend breakdown and quick settlement links", () => {
    render(
      <CreditUtilisation
        account={credit}
        settlementSource={source}
        transactions={solTransactions}
      />,
    );

    const spendRegion = screen.getByRole("region", {
      name: "Sol 21 card spend",
    });
    expect(within(spendRegion).getByText("10,000 tokens")).toBeInTheDocument();
    expect(
      within(spendRegion).getByRole("link", { name: /Transit/i }),
    ).toHaveAttribute("href", "/banking/reports?view=habit&habit=transit");
    expect(
      within(spendRegion).getByRole("link", { name: /Food/i }),
    ).toHaveAttribute("href", "/banking/reports?view=habit&habit=food");

    const settlement = screen.getByRole("region", { name: "Settle balance" });
    expect(
      within(settlement).getByRole("link", { name: /Clear balance/i }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&amount=82640&note=Clear%20Expedition%20Credit%20balance",
    );
    expect(
      within(settlement).getByRole("link", { name: "Pay custom amount" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Expedition%20Credit%20payment",
    );
  });

  it("shows a settled status when owed is zero and no card spend when empty", () => {
    render(
      <CreditUtilisation
        account={{ ...credit, owed: tokens(0) }}
        settlementSource={source}
        transactions={[]}
      />,
    );

    expect(
      screen.getByText("No card spend posted in Sol 21."),
    ).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Balance is clear. No payment is due on Expedition Credit.",
    );
    expect(
      screen.queryByRole("link", { name: /Clear balance/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Pay custom amount" }),
    ).not.toBeInTheDocument();
  });
});
