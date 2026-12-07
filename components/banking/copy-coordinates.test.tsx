import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CopyCoordinates } from "./copy-coordinates";

describe("CopyCoordinates", () => {
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("copies formatted branch and account number and resets the copied badge", async () => {
    vi.useFakeTimers();
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<CopyCoordinates branch="MARS-001" number="1038 4821" />);

    const button = screen.getByRole("button", {
      name: "Copy account coordinates MARS-001 · 1038 4821",
    });
    await act(async () => {
      fireEvent.click(button);
    });

    expect(writeText).toHaveBeenCalledWith("MARS-001 · 1038 4821");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");
    expect(button).toHaveAttribute("data-copied", "true");

    act(() => {
      vi.advanceTimersByTime(2_000);
    });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(button).not.toHaveAttribute("data-copied");
  });

  it("leaves state uncopied when clipboard write fails", async () => {
    const writeText = vi.fn().mockRejectedValue(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<CopyCoordinates branch="MARS-001" number="•••• 9072" />);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name: "Copy account coordinates MARS-001 · •••• 9072",
        }),
      );
    });

    expect(writeText).toHaveBeenCalledWith("MARS-001 · •••• 9072");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
