import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it } from "vitest";
import { defaultDemoResident } from "@/lib/fixtures";
import { accountId } from "@/lib/ids";
import { tokens } from "@/lib/money";
import { BankProvider, useBank } from "@/lib/store";
import SettingsPage from "./page";

function EverydayAvailable() {
  const { snapshot } = useBank();
  const everyday = snapshot.accounts.find(
    (account) => account.id === accountId("acc-everyday"),
  );
  return (
    <span>
      {everyday && "available" in everyday ? everyday.available : "missing"}
    </span>
  );
}

function DrainEveryday() {
  const { snapshot, transfer } = useBank();
  return (
    <button
      onClick={() =>
        void transfer({
          from: accountId("acc-everyday"),
          to: snapshot.accounts.find((account) => account.kind === "loan")!.id,
          amount: tokens(10_000),
          description: "Test repayment",
        })
      }
      type="button"
    >
      Drain
    </button>
  );
}

describe("SettingsPage", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("restores all shared seeded registers after confirmation", async () => {
    render(
      <BankProvider>
        <DrainEveryday />
        <EverydayAvailable />
        <SettingsPage />
      </BankProvider>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Drain" }));
    expect(
      await screen.findByText(String(defaultDemoResident.everyday - 10_000)),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Restore shared demo" }));
    fireEvent.click(screen.getByRole("button", { name: "Restore all registers" }));
    expect(
      await screen.findByText(String(defaultDemoResident.everyday)),
    ).toBeInTheDocument();
    expect(screen.getByText("All six registers restored.")).toBeInTheDocument();
  });

  it("shows a member ID on the profile", () => {
    render(
      <BankProvider>
        <SettingsPage />
      </BankProvider>,
    );

    expect(screen.getByText("MB-104821")).toBeInTheDocument();
  });

  it("shows PayID & transfer limits between Profile and Appearance", () => {
    render(
      <BankProvider>
        <SettingsPage />
      </BankProvider>,
    );

    const card = screen.getByRole("region", { name: "PayID & transfer limits" });
    expect(within(card).getByText(defaultDemoResident.email)).toBeInTheDocument();
    expect(within(card).getByText("250,000 tokens")).toBeInTheDocument();
    expect(within(card).getByText("Over 50,000 tokens")).toBeInTheDocument();

    const headings = screen
      .getAllByRole("heading", { level: 2 })
      .map((heading) => heading.textContent);
    expect(headings).toEqual([
      "Profile",
      "PayID & transfer limits",
      "Appearance",
      "Shared demo",
    ]);
  });

  it("exposes dark and light appearance controls", () => {
    render(
      <BankProvider>
        <SettingsPage />
      </BankProvider>,
    );

    expect(screen.getByRole("button", { name: "Dark" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Light" })).toBeInTheDocument();
  });

  it("uses desk cards instead of the public register chrome", () => {
    const { container } = render(
      <BankProvider>
        <SettingsPage />
      </BankProvider>,
    );

    expect(container.querySelector(".desk")).not.toBeNull();
    expect(container.querySelectorAll(".desk-card").length).toBeGreaterThanOrEqual(
      3,
    );
    expect(container.querySelector(".desk-primary-action")).not.toBeNull();
    expect(container.querySelector(".page-intro")).toBeNull();
    expect(container.querySelector(".bank-section")).toBeNull();
    expect(container.querySelector(".restore-register")).toBeNull();
  });
});
