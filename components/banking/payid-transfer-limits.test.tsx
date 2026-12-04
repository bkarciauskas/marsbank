import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SOL_SEND_LIMIT, STEP_UP_THRESHOLD } from "@/lib/ledger";
import { formatTokens, tokens } from "@/lib/money";
import { PayIdTransferLimits } from "./payid-transfer-limits";

describe("PayIdTransferLimits", () => {
  it("renders the resident PayID and ledger risk thresholds", () => {
    render(<PayIdTransferLimits payId="aaron@marsbank.mars" />);

    const card = screen.getByRole("region", {
      name: "PayID & transfer limits",
    });
    expect(
      within(card).getByText(
        "Your PayID coordinates and daily sol send thresholds.",
      ),
    ).toBeInTheDocument();
    expect(within(card).getByText("PayID")).toBeInTheDocument();
    expect(within(card).getByText("aaron@marsbank.mars")).toBeInTheDocument();
    expect(within(card).getByText("Daily sol send limit")).toBeInTheDocument();
    expect(
      within(card).getByText(formatTokens(SOL_SEND_LIMIT)),
    ).toBeInTheDocument();
    expect(within(card).getByText("Step-up confirmation")).toBeInTheDocument();
    expect(
      within(card).getByText(`Over ${formatTokens(STEP_UP_THRESHOLD)}`),
    ).toBeInTheDocument();
  });

  it("formats custom daily limit and step-up threshold values", () => {
    render(
      <PayIdTransferLimits
        dailyLimit={tokens(100_000)}
        payId="ben@marsbank.mars"
        stepUpThreshold={tokens(25_000)}
      />,
    );

    expect(screen.getByText("ben@marsbank.mars")).toBeInTheDocument();
    expect(screen.getByText("100,000 tokens")).toBeInTheDocument();
    expect(screen.getByText("Over 25,000 tokens")).toBeInTheDocument();
  });
});
