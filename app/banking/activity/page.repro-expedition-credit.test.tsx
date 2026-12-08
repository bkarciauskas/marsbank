import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { BankProvider } from "@/lib/store";
import ActivityPage from "./page";

const searchParams = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useSearchParams: () => searchParams,
}));

function renderActivity() {
  return render(
    <BankProvider>
      <ActivityPage />
    </BankProvider>,
  );
}

describe("ActivityPage Expedition Credit search", () => {
  beforeEach(() => {
    window.localStorage.clear();
    searchParams.delete("q");
  });

  it("returns tram and rover movements when the query matches the credit account name", () => {
    searchParams.set("q", "Expedition Credit");
    const { container } = renderActivity();

    expect(screen.queryByText(/0 matching movements/i)).not.toBeInTheDocument();
    const rows = container.querySelectorAll(".transaction-row");
    expect(rows.length).toBeGreaterThan(0);
    expect(screen.getByText(/rim tram day pass/i)).toBeInTheDocument();
    expect(screen.getByText(/north ridge rover hire/i)).toBeInTheDocument();
  });
});