import "@testing-library/jest-dom/vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CopyCoordinates } from "./copy-coordinates";

describe("CopyCoordinates", () => {
  const writeText = vi.fn<(text: string) => Promise<void>>();

  beforeEach(() => {
    vi.useFakeTimers();
    writeText.mockReset();
    writeText.mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("copies formatted branch and number and resets the copied badge after two seconds", async () => {
    render(<CopyCoordinates branch="MARS-001" number="•••• 9072" />);

    const button = screen.getByRole("button", {
      name: "Copy account coordinates MARS-001 · •••• 9072",
    });
    expect(button).toHaveTextContent("MARS-001 · •••• 9072");

    await act(async () => {
      fireEvent.click(button);
      await Promise.resolve();
    });

    expect(writeText).toHaveBeenCalledWith("MARS-001 · •••• 9072");
    expect(button).toHaveAttribute("data-copied", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Copied");

    act(() => {
      vi.advanceTimersByTime(2_000);
    });

    expect(button).not.toHaveAttribute("data-copied");
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("does not show Copied when clipboard access rejects", async () => {
    writeText.mockRejectedValueOnce(new Error("Permission denied"));
    render(<CopyCoordinates branch="MARS-001" number="4188 0091" />);

    await act(async () => {
      fireEvent.click(
        screen.getByRole("button", {
          name: "Copy account coordinates MARS-001 · 4188 0091",
        }),
      );
      await Promise.resolve();
    });

    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });
});
