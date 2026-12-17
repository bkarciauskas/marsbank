import "@testing-library/jest-dom/vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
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
});
