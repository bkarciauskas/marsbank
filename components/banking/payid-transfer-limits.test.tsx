import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PAYID_STEP_UP_THRESHOLD, SOL_SEND_LIMIT } from "@/lib/ledger";
import { formatTokens } from "@/lib/money";
import { PayIdTransferLimits } from "./payid-transfer-limits";

describe("PayIdTransferLimits", () => {
  it("renders the resident PayID and whole-token transfer thresholds", () => {
    render(<PayIdTransferLimits payId="aaron@marsbank.mars" />);

    const card = screen.getByRole("region", {
      name: "PayID & transfer limits",
    });
    expect(card).toHaveClass("desk-card");
    expect(
      within(card).getByText(
        "Your PayID coordinates and daily sol send thresholds.",
      ),
    ).toBeInTheDocument();

    const terms = Array.from(card.querySelectorAll("dt")).map(
      (node) => node.textContent,
    );
    const values = Array.from(card.querySelectorAll("dd")).map(
      (node) => node.textContent,
    );

    expect(terms).toEqual([
      "PayID",
      "Daily sol send limit",
      "Step-up confirmation",
    ]);
    expect(values).toEqual([
      "aaron@marsbank.mars",
      formatTokens(SOL_SEND_LIMIT),
      `Over ${formatTokens(PAYID_STEP_UP_THRESHOLD)}`,
    ]);
    expect(values[1]).toBe("250,000 tokens");
    expect(values[2]).toBe("Over 50,000 tokens");
  });

  it("is display-only with no interactive controls", () => {
    const { container } = render(
      <PayIdTransferLimits payId="ben@marsbank.mars" />,
    );

    expect(
      container.querySelectorAll("input, button, select, textarea, a"),
    ).toHaveLength(0);
  });
});
