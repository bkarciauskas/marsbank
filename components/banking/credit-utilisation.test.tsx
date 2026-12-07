import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CreditAccount } from "@/lib/domain";
import { seedSnapshot } from "@/lib/fixtures";
import { accountId } from "@/lib/ids";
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

  it("links Clear balance and Pay custom amount when a deposit or offset account covers owed", () => {
    render(
      <CreditUtilisation account={credit} accounts={seedSnapshot.accounts} />,
    );

    expect(
      screen.getByRole("link", { name: "Clear balance" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&amount=82640&note=Clear+Expedition+Credit",
    );
    expect(
      screen.getByRole("link", { name: "Pay custom amount" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Payment+to+Expedition+Credit",
    );
  });

  it("disables Clear balance and picks the highest funded source when no single account covers owed", () => {
    const partialAccounts = seedSnapshot.accounts.map((account) => {
      if (account.id === "acc-everyday" && account.kind === "offset") {
        return { ...account, available: tokens(12_000), current: tokens(12_000) };
      }
      if (account.id === "acc-reserve" && account.kind === "offset") {
        return { ...account, available: tokens(45_000), current: tokens(45_000) };
      }
      if (account.id === "acc-offset" && account.kind === "offset") {
        return { ...account, available: tokens(5_000), current: tokens(5_000) };
      }
      return account;
    });

    render(<CreditUtilisation account={credit} accounts={partialAccounts} />);

    expect(
      screen.queryByRole("link", { name: "Clear balance" }),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Clear balance" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("link", { name: "Pay custom amount" }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-reserve&to=acc-credit&note=Payment+to+Expedition+Credit",
    );
    expect(
      screen.getByText(/No single account covers 82,640 tokens owing/i),
    ).toBeInTheDocument();
  });

  it("disables both settlement actions when no deposit or offset account is funded", () => {
    const unfundedAccounts = seedSnapshot.accounts.map((account) =>
      account.kind === "offset" ||
      account.kind === "transaction" ||
      account.kind === "savings"
        ? { ...account, available: tokens(0), current: tokens(0) }
        : account,
    );

    render(<CreditUtilisation account={credit} accounts={unfundedAccounts} />);

    expect(
      screen.getByRole("button", { name: "Clear balance" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "Pay custom amount" }),
    ).toBeDisabled();
    expect(
      screen.getByText(
        /No funded deposit or offset account is available to settle this card/i,
      ),
    ).toBeInTheDocument();
  });

  it("shows cleared copy and omits settlement links when owed is zero", () => {
    render(
      <CreditUtilisation
        account={{ ...credit, owed: tokens(0) }}
        accounts={seedSnapshot.accounts}
      />,
    );

    expect(
      screen.getByText("No balance owing on this card."),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Clear balance" }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: "Pay custom amount" }),
    ).not.toBeInTheDocument();
  });
});
