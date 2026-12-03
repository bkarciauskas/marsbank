import { describe, expect, it } from "vitest";
import {
  DESIGN_AGENT_MENTION,
  designSyncLinks,
  designSyncPrompts,
  FIGMA_DEMO_FRAME_URL,
  FIGMA_FILE_KEY,
  FIGMA_UNAPPROVED_SLOT_URL,
} from "./design-sync-prompts";

describe("design sync demo prompts", () => {
  it("covers both sync directions plus the safety gate with unique ids", () => {
    expect(designSyncPrompts.map((prompt) => prompt.direction)).toEqual([
      "figma-to-code",
      "code-to-figma",
      "safety-gate",
    ]);
    expect(new Set(designSyncPrompts.map((prompt) => prompt.id)).size).toBe(3);
  });

  it("starts every prompt with @Cursor and keeps live runs off auto-merge", () => {
    for (const entry of designSyncPrompts) {
      expect(entry.prompt.startsWith(`${DESIGN_AGENT_MENTION} `)).toBe(true);
      if (entry.direction !== "safety-gate") {
        expect(entry.prompt).toContain("figma-demo");
        expect(entry.prompt).toContain("auto-merge off");
      }
    }
  });

  it("targets the repeatable Figma frame, button-leading-icon gap, and unmarked slot", () => {
    const byId = Object.fromEntries(
      designSyncPrompts.map((entry) => [entry.id, entry.prompt]),
    );
    expect(byId["figma-to-code-payid-limits"]).toContain(FIGMA_DEMO_FRAME_URL);
    expect(byId["code-to-figma-button-leading-icon"]).toContain(
      "button-leading-icon",
    );
    expect(byId["safety-gate-unmarked-slot"]).toContain(
      FIGMA_UNAPPROVED_SLOT_URL,
    );
    expect(
      designSyncLinks.some((link) => link.href.includes(FIGMA_FILE_KEY)),
    ).toBe(true);
  });
});
