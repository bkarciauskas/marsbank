import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { PayIdTransferLimits } from "./payid-transfer-limits";

describe("PayIdTransferLimits", () => {
  it("shows the resident PayID, daily sol send limit, and step-up threshold", () => {
    render(
      <PayIdTransferLimits customer={{ email: "cameron@marsbank.mars" }} />,
    );

    expect(
      screen.getByRole("heading", { level: 2, name: "PayID & transfer limits" }),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        "Your PayID coordinates and daily sol send thresholds.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByText("PayID")).toBeInTheDocument();
    expect(screen.getByText("cameron@marsbank.mars")).toBeInTheDocument();
    expect(screen.getByText("Daily sol send limit")).toBeInTheDocument();
    expect(screen.getByText("250,000 tokens")).toBeInTheDocument();
    expect(screen.getByText("Step-up confirmation")).toBeInTheDocument();
    expect(screen.getByText("Over 50,000 tokens")).toBeInTheDocument();
  });

  it("renders the signed-in resident email and keeps thresholds free of spendable styling", () => {
    render(<PayIdTransferLimits customer={{ email: "aaron@marsbank.mars" }} />);

    expect(screen.getByText("aaron@marsbank.mars")).toBeInTheDocument();
    expect(screen.getByText("250,000 tokens")).not.toHaveClass("spendable");
    expect(screen.getByText("Over 50,000 tokens")).not.toHaveClass("spendable");
  });
});
