import "@testing-library/jest-dom/vitest";
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { SOL_SEND_LIMIT, STEP_UP_THRESHOLD } from "@/lib/ledger";
import { formatTokens } from "@/lib/money";
import { PayIdTransferLimits } from "./payid-transfer-limits";

describe("PayIdTransferLimits", () => {
  it("renders the resident PayID and sol transfer limits", () => {
    render(<PayIdTransferLimits payId="cameron@marsbank.mars" />);

    const card = screen.getByRole("region", { name: "PayID & transfer limits" });
    expect(
      within(card).getByText(
        "Your PayID coordinates and daily sol send thresholds.",
      ),
    ).toBeInTheDocument();
    expect(within(card).getByText("PayID")).toBeInTheDocument();
    expect(within(card).getByText("cameron@marsbank.mars")).toBeInTheDocument();
    expect(within(card).getByText("Daily sol send limit")).toBeInTheDocument();
    expect(
      within(card).getByText(formatTokens(SOL_SEND_LIMIT)),
    ).toBeInTheDocument();
    expect(within(card).getByText("Step-up confirmation")).toBeInTheDocument();
    expect(
      within(card).getByText(`Over ${formatTokens(STEP_UP_THRESHOLD)}`),
    ).toBeInTheDocument();
  });

  it("displays the signed-in resident PayID dynamically", () => {
    render(<PayIdTransferLimits payId="aaron@marsbank.mars" />);

    expect(screen.getByText("aaron@marsbank.mars")).toBeInTheDocument();
    expect(screen.queryByText("cameron@marsbank.mars")).not.toBeInTheDocument();
  });
});
