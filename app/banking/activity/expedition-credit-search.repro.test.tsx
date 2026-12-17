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

describe("Expedition Credit movement search (MARS-42)", () => {
  beforeEach(() => {
    window.localStorage.clear();
    searchParams.delete("q");
  });

  it("returns tram and rover charges when searching the card account name", () => {
    searchParams.set("q", "Expedition Credit");
    const { container } = renderActivity();

    expect(screen.getByText(/5 matching movements/i)).toBeInTheDocument();
    const rows = container.querySelectorAll(".transaction-row");
    expect(rows).toHaveLength(5);
    expect(container.textContent).toMatch(/rim tram/i);
    expect(container.textContent).toMatch(/rover hire/i);
  });
});