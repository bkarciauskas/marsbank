import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { seedSnapshot } from "@/lib/fixtures";
import { updateCard } from "@/lib/ledger";
import { tokens } from "@/lib/money";
import { BankProvider, useBank } from "@/lib/store";
import CardsPage from "./page";

function ResetTrigger() {
  const { reset } = useBank();
  return (
    <button onClick={() => void reset()} type="button">
      Reset demo
    </button>
  );
}

describe("CardsPage", () => {
  it("renders seeded per-sol spend caps and airlock channel switches for each card", () => {
    render(
      <BankProvider>
        <CardsPage />
      </BankProvider>,
    );

    const panels = screen.getAllByRole("article");
    expect(panels).toHaveLength(2);

    const physical = panels[0]!;
    expect(within(physical).getByText("50,000 tokens per sol cap")).toBeInTheDocument();
    expect(
      within(physical).getByLabelText("Per-sol spend cap"),
    ).toHaveValue("50,000");
    expect(
      within(physical).getByRole("switch", {
        name: "Habitat airlock transit tap",
      }),
    ).toHaveAttribute("aria-checked", "true");
    expect(
      within(physical).getByRole("switch", {
        name: "Off-habitat remote merchants",
      }),
    ).toHaveAttribute("aria-checked", "true");

    const virtual = panels[1]!;
    expect(within(virtual).getByText("100,000 tokens per sol cap")).toBeInTheDocument();
    expect(
      within(virtual).getByLabelText("Per-sol spend cap"),
    ).toHaveValue("100,000");
  });

  it("saves a whole-token per-sol spend cap, rejects invalid entries, and supports removing the cap", async () => {
    render(
      <BankProvider>
        <CardsPage />
      </BankProvider>,
    );

    const physical = screen.getAllByRole("article")[0]!;
    const input = within(physical).getByLabelText("Per-sol spend cap");

    fireEvent.change(input, { target: { value: "12.5" } });
    fireEvent.click(within(physical).getByRole("button", { name: "Save cap" }));
    expect(
      await within(physical).findByRole("alert"),
    ).toHaveTextContent("Enter a positive whole-token cap, such as 50,000.");

    fireEvent.change(input, { target: { value: "0" } });
    fireEvent.click(within(physical).getByRole("button", { name: "Save cap" }));
    expect(
      await within(physical).findByRole("alert"),
    ).toHaveTextContent("Enter a positive whole-token cap, such as 50,000.");

    fireEvent.change(input, { target: { value: "75,000" } });
    fireEvent.click(within(physical).getByRole("button", { name: "Save cap" }));
    expect(
      await within(physical).findByText("75,000 tokens per sol cap"),
    ).toBeInTheDocument();
    expect(within(physical).getByRole("status")).toHaveTextContent(
      "Sol spend cap saved: 75,000 tokens per sol.",
    );

    fireEvent.click(within(physical).getByRole("button", { name: "Remove cap" }));
    expect(
      await within(physical).findByText("No per-sol spend cap"),
    ).toBeInTheDocument();
    expect(input).toHaveValue("");
  });

  it("toggles habitat airlock transit tap and off-habitat remote merchants per card and restores on demo reset", async () => {
    render(
      <BankProvider>
        <ResetTrigger />
        <CardsPage />
      </BankProvider>,
    );

    const [physical, virtual] = screen.getAllByRole("article");
    const airlockSwitch = within(physical!).getByRole("switch", {
      name: "Habitat airlock transit tap",
    });
    const remoteSwitch = within(physical!).getByRole("switch", {
      name: "Off-habitat remote merchants",
    });

    fireEvent.click(airlockSwitch);
    expect(await within(physical!).findByText("Off")).toBeInTheDocument();
    expect(airlockSwitch).toHaveAttribute("aria-checked", "false");
    expect(remoteSwitch).toHaveAttribute("aria-checked", "true");
    expect(
      within(virtual!).getByRole("switch", {
        name: "Habitat airlock transit tap",
      }),
    ).toHaveAttribute("aria-checked", "true");

    fireEvent.click(screen.getByRole("button", { name: "Reset demo" }));
    expect(
      await within(physical!).findByText("50,000 tokens per sol cap"),
    ).toBeInTheDocument();
    expect(airlockSwitch).toHaveAttribute("aria-checked", "true");
  });

  it("disables the cap input while a cap save is pending and keeps each channel switch disabled independently", async () => {
    const initial = structuredClone(seedSnapshot);
    const cardId = initial.cards[0]!.id;
    const afterCap = updateCard(initial, cardId, {
      solSpendCap: tokens(75_000),
    });
    const afterAirlock = updateCard(afterCap, cardId, {
      channels: { airlockTap: false },
    });
    const afterRemote = updateCard(afterAirlock, cardId, {
      channels: { offHabitatRemote: false },
    });

    const pendingPatches: Array<(response: Response) => void> = [];
    vi.stubGlobal(
      "fetch",
      vi.fn((input: RequestInfo | URL, init?: RequestInit) => {
        const url = typeof input === "string" ? input : String(input);
        if (url === "/api/register") {
          return Promise.resolve(
            new Response(JSON.stringify({ snapshot: initial }), {
              headers: { "Content-Type": "application/json" },
              status: 200,
            }),
          );
        }
        if (url === "/api/cards" && init?.method === "PATCH") {
          return new Promise<Response>((resolve) => {
            pendingPatches.push(resolve);
          });
        }
        return Promise.resolve(new Response(null, { status: 404 }));
      }),
    );

    render(
      <BankProvider>
        <CardsPage />
      </BankProvider>,
    );

    const physical = screen.getAllByRole("article")[0]!;
    const input = within(physical).getByLabelText("Per-sol spend cap");
    const saveButton = within(physical).getByRole("button", {
      name: "Save cap",
    });

    fireEvent.change(input, { target: { value: "75,000" } });
    fireEvent.click(saveButton);

    expect(input).toBeDisabled();
    expect(saveButton).toBeDisabled();

    await act(async () => {
      pendingPatches[0]!(
        new Response(JSON.stringify({ snapshot: afterCap }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    });

    expect(input).not.toBeDisabled();
    expect(input).toHaveValue("75,000");

    const airlockSwitch = within(physical).getByRole("switch", {
      name: "Habitat airlock transit tap",
    });
    const remoteSwitch = within(physical).getByRole("switch", {
      name: "Off-habitat remote merchants",
    });

    fireEvent.click(airlockSwitch);
    fireEvent.click(remoteSwitch);

    expect(airlockSwitch).toBeDisabled();
    expect(remoteSwitch).toBeDisabled();

    await act(async () => {
      pendingPatches[2]!(
        new Response(JSON.stringify({ snapshot: afterRemote }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    });

    expect(airlockSwitch).toBeDisabled();
    expect(remoteSwitch).not.toBeDisabled();

    await act(async () => {
      pendingPatches[1]!(
        new Response(JSON.stringify({ snapshot: afterAirlock }), {
          headers: { "Content-Type": "application/json" },
          status: 200,
        }),
      );
    });

    expect(airlockSwitch).not.toBeDisabled();
    expect(airlockSwitch).toHaveAttribute("aria-checked", "false");
    expect(remoteSwitch).toHaveAttribute("aria-checked", "false");
  });
});
