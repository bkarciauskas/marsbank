import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BankProvider } from "@/lib/store";
import ActivityPage from "./page";

const searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
}));

describe("ActivityPage Expedition Credit search", () => {
  beforeEach(() => {
    window.localStorage.clear();
    searchParams.set("q", "Expedition Credit");
  });

  it("includes card movements when the query matches the account name, not only descriptions", () => {
    const { container } = render(
      <BankProvider>
        <ActivityPage />
      </BankProvider>,
    );

    const rows = container.querySelectorAll(".transaction-row");
    expect(rows.length).toBeGreaterThan(0);
    expect(screen.getByText(/rim tram day pass/i)).toBeInTheDocument();
    expect(screen.queryByText(/0 matching movements/i)).not.toBeInTheDocument();
  });
});