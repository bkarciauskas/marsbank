import { describe, expect, it } from "vitest";
import { demoResidents, seedSnapshotForSlug } from "./fixtures";
import { PAYID_STEP_UP_THRESHOLD, SOL_SEND_LIMIT } from "./ledger";
import { tokens } from "./money";
import {
  formatStepUpThreshold,
  payIdTransferLimits,
} from "./payid-limits";

describe("payIdTransferLimits", () => {
  it("returns the resident PayID email and whole-token send thresholds", () => {
    const snapshot = seedSnapshotForSlug("cameron");
    expect(payIdTransferLimits(snapshot.customer)).toEqual({
      payId: "cameron@marsbank.mars",
      dailySolSendLimit: SOL_SEND_LIMIT,
      stepUpThreshold: PAYID_STEP_UP_THRESHOLD,
    });
  });

  it("derives the PayID coordinate for every seeded demo resident", () => {
    for (const resident of demoResidents) {
      const snapshot = seedSnapshotForSlug(resident.slug);
      const summary = payIdTransferLimits(snapshot.customer);
      expect(summary.payId).toBe(resident.email);
      expect(Number.isInteger(summary.dailySolSendLimit)).toBe(true);
      expect(Number.isInteger(summary.stepUpThreshold)).toBe(true);
    }
  });
});

describe("formatStepUpThreshold", () => {
  it("formats the threshold with whole-token grouping", () => {
    expect(formatStepUpThreshold(PAYID_STEP_UP_THRESHOLD)).toBe(
      "Over 50,000 tokens",
    );
    expect(formatStepUpThreshold(tokens(100_000))).toBe("Over 100,000 tokens");
  });
});
