import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CreditAccount } from "@/lib/domain";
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
});
