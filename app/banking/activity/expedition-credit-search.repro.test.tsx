import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { seedSnapshot } from "@/lib/fixtures";
import { BankProvider } from "@/lib/store";
import ActivityPage from "./page";

const searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
}));

describe("Expedition Credit global search", () => {
  beforeEach(() => {
    window.localStorage.clear();
    searchParams.set("q", "Expedition Credit");
  });

  it("includes credit-card movements when the query matches the account name", () => {
    const expeditionCredit = seedSnapshot.accounts.find(
      (account) => account.name === "Expedition Credit",
    );
    if (!expeditionCredit) {
      throw new Error("expected Expedition Credit in demo seed");
    }
    const creditMovementCount = seedSnapshot.transactions.filter(
      (transaction) => transaction.accountId === expeditionCredit.id,
    ).length;

    expect(creditMovementCount).toBeGreaterThan(0);

    const { container } = render(
      <BankProvider>
        <ActivityPage />
      </BankProvider>,
    );

    expect(screen.queryByText(/0 matching movements/i)).not.toBeInTheDocument();
    expect(container.querySelectorAll(".transaction-row").length).toBe(
      creditMovementCount,
    );
  });
});