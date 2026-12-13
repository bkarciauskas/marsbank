import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { Account, CreditAccount } from "@/lib/domain";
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

  it("links Clear balance and Pay custom amount when a funding account covers the debt", () => {
    render(
      <CreditUtilisation account={credit} accounts={seedSnapshot.accounts} />,
    );

    expect(
      screen.getByText(
        /Settling from Sol Account · 1,000,184,220 tokens available/,
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: /clear balance/i }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&amount=82640&note=Clear+Expedition+Credit",
    );
    expect(
      screen.getByRole("link", { name: /pay custom amount/i }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Payment+to+Expedition+Credit",
    );
  });

  it("disables Clear balance while keeping Pay custom amount active when only partial funds exist", () => {
    const partialAccounts: Account[] = seedSnapshot.accounts.map((account) =>
      account.kind === "offset"
        ? { ...account, available: tokens(20_000), current: tokens(20_000) }
        : account,
    );

    render(<CreditUtilisation account={credit} accounts={partialAccounts} />);

    expect(
      screen.getByRole("button", { name: /clear balance/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("link", { name: /pay custom amount/i }),
    ).toHaveAttribute(
      "href",
      "/banking/transfer?from=acc-everyday&to=acc-credit&note=Payment+to+Expedition+Credit",
    );
  });

  it("disables both settlement actions when no funded deposit or offset account exists", () => {
    const emptyAccounts: Account[] = seedSnapshot.accounts.map((account) =>
      account.kind === "offset"
        ? { ...account, available: tokens(0), current: tokens(0) }
        : account,
    );

    render(<CreditUtilisation account={credit} accounts={emptyAccounts} />);

    expect(
      screen.getByRole("button", { name: /clear balance/i }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: /pay custom amount/i }),
    ).toBeDisabled();
  });

  it("states when no balance is owing instead of offering settlement actions", () => {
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
      screen.queryByRole("link", { name: /clear balance/i }),
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole("link", { name: /pay custom amount/i }),
    ).not.toBeInTheDocument();
  });
});
