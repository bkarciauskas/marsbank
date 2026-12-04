import { describe, expect, it } from "vitest";
import {
  DESIGN_AGENT_MENTION,
  designSyncLinks,
  designSyncPrompts,
  FIGMA_BUTTON_COMPONENT_URL,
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

  it("starts every prompt with @Mars Bank Crew and keeps live runs off auto-merge", () => {
    expect(DESIGN_AGENT_MENTION).toBe("@Mars Bank Crew");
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
      designSyncPrompts.map((entry) => [entry.id, entry]),
    );
    expect(byId["figma-to-code-payid-limits"]?.prompt).toContain(
      FIGMA_DEMO_FRAME_URL,
    );
    expect(byId["code-to-figma-button-leading-icon"]?.prompt).toContain(
      "button-leading-icon",
    );
    expect(byId["code-to-figma-button-leading-icon"]?.seeIt).toContain(
      "/banking/accounts/acc-everyday",
    );
    expect(byId["code-to-figma-button-leading-icon"]?.seeIt).not.toContain(
      "/banking/accounts/acc-credit",
    );
    expect(byId["safety-gate-unmarked-slot"]?.prompt).toContain(
      FIGMA_UNAPPROVED_SLOT_URL,
    );
    expect(
      designSyncLinks.some((link) => link.href.includes(FIGMA_FILE_KEY)),
    ).toBe(true);
    expect(FIGMA_BUTTON_COMPONENT_URL).toBe(
      "https://www.figma.com/design/WV9rQu1zH0OmIgzkYtaI77?node-id=5-4",
    );
    expect(
      designSyncLinks.some((link) => link.href === FIGMA_BUTTON_COMPONENT_URL),
    ).toBe(true);
  });
});
