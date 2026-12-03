import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CreditAccount, OffsetAccount } from "@/lib/domain";
import { accountId, txnId } from "@/lib/ids";
import type { CreditSolSpend } from "@/lib/ledger";
import { tokens } from "@/lib/money";
import { CreditSettlement } from "./credit-settlement";

const credit: CreditAccount = {
  kind: "credit",
  id: accountId("acc-credit"),
  name: "Expedition Credit",
  productName: "Mars Bank Expedition Credit Line",
  branch: "MARS-001",
  number: "•••• 9072",
  openedOn: "2025-03-01",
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

const spend: CreditSolSpend = {
  sol: 21,
  currentSolTotal: tokens(8_960),
  entries: [
    {
      id: txnId("txn-003"),
      description: "Valles Lift Transit",
      amount: tokens(8_960),
      postedOn: "2026-08-23T18:42:00.000Z",
      shareBasisPoints: 10_000,
    },
  ],
  earlierTotal: tokens(6_660),
  earlierCount: 4,
};

describe("CreditSettlement", () => {
  it("shows Sol 21 card spend breakdown and prefilled clear-balance link", () => {
    render(<CreditSettlement account={credit} source={source} spend={spend} />);

    expect(screen.getByText("Sol 21 card spend")).toBeInTheDocument();
    expect(screen.getAllByText("8,960 tokens")).toHaveLength(2);
    expect(screen.getByText("Valles Lift Transit")).toBeInTheDocument();
    expect(screen.getByText("100%")).toBeInTheDocument();
    expect(screen.getByText("6,660 tokens")).toBeInTheDocument();

    expect(
      screen.getByRole("link", { name: "Clear balance" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&amount=82640&note=Expedition%20Credit%20settlement",
    );
    expect(
      screen.getByRole("link", { name: "Pay custom amount" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Expedition%20Credit%20payment",
    );
  });

  it("prefills a valid custom payment amount and validates invalid inputs", () => {
    render(<CreditSettlement account={credit} source={source} spend={spend} />);

    const input = screen.getByLabelText("Custom payment amount");

    fireEvent.change(input, { target: { value: "25,000" } });
    expect(
      screen.getByRole("link", { name: "Pay 25,000 tokens" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Expedition%20Credit%20payment&amount=25000",
    );

    fireEvent.change(input, { target: { value: "12.5" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Enter whole tokens, such as 10,000.",
    );
    expect(
      screen.getByRole("link", { name: "Pay custom amount" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Expedition%20Credit%20payment",
    );

    fireEvent.change(input, { target: { value: "90000" } });
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Only 82,640 tokens owing on Expedition Credit.",
    );
  });

  it("shows a settled message when nothing is owed and empty-sol copy when no charges exist", () => {
    render(
      <CreditSettlement
        account={{ ...credit, owed: tokens(0) }}
        source={source}
        spend={{
          sol: 21,
          currentSolTotal: tokens(0),
          entries: [],
          earlierTotal: tokens(15_620),
          earlierCount: 5,
        }}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent(
      "Nothing owing on Expedition Credit.",
    );
    expect(
      screen.getByText("No card spend posted on Sol 21."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Clear balance" }),
    ).not.toBeInTheDocument();
  });

  it("flags insufficient balance when source cannot clear the full balance", () => {
    render(
      <CreditSettlement
        account={credit}
        source={{ ...source, available: tokens(10_000), current: tokens(10_000) }}
        spend={spend}
      />,
    );

    expect(
      screen.queryByRole("link", { name: "Clear balance" }),
    ).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Sol Account has 10,000 tokens available, below the 82,640 tokens balance owing.",
    );
  });
});
