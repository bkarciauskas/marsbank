import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PAYID_STEP_UP_THRESHOLD, SOL_SEND_LIMIT } from "@/lib/ledger";
import { formatTokens, tokens } from "@/lib/money";
import { PayIdTransferLimits } from "./payid-transfer-limits";

describe("PayIdTransferLimits", () => {
  it("renders the resident PayID and default sol transfer thresholds", () => {
    render(<PayIdTransferLimits payId="cameron@marsbank.mars" />);

    const card = screen.getByRole("region", {
      name: "PayID & transfer limits",
    });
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
      "cameron@marsbank.mars",
      formatTokens(SOL_SEND_LIMIT),
      `Over ${formatTokens(PAYID_STEP_UP_THRESHOLD)}`,
    ]);
    expect(values[1]).toBe("250,000 tokens");
    expect(values[2]).toBe("Over 50,000 tokens");

    for (const dd of card.querySelectorAll("dd")) {
      expect(dd).not.toHaveClass("spendable");
    }
  });

  it("formats custom whole-token threshold overrides", () => {
    render(
      <PayIdTransferLimits
        dailySolSendLimit={tokens(100_000)}
        payId="aaron@marsbank.mars"
        stepUpThreshold={tokens(25_000)}
      />,
    );

    expect(screen.getByText("aaron@marsbank.mars")).toBeInTheDocument();
    expect(screen.getByText("100,000 tokens")).toBeInTheDocument();
    expect(screen.getByText("Over 25,000 tokens")).toBeInTheDocument();
  });
});
