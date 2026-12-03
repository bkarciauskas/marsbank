// @vitest-environment node
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import {
  collectInventory,
  compareInventory,
  customPropertiesFromCss,
  renderMarkdown,
  routeFromPageFile,
} from "./design-drift.mjs";

const inventory = {
  routes: ["/", "/banking", "/banking/cards"],
  components: [
    "components/banking/account-list.tsx",
    "components/banking/new-widget.tsx",
  ],
  tokens: ["--desk-ink", "--desk-new"],
};

const manifest = {
  routes: { "/": { status: "ignored" }, "/banking": { screens: ["20:2"] } },
  components: {
    "components/banking/account-list.tsx": { figma: ["11:28"] },
    "components/banking/removed.tsx": { figma: ["1:1"] },
  },
  elements: {
    ".request-queue-item": {
      status: "proposed",
      source: "components/banking/transfer-form.tsx",
    },
    ".mapped-thing": { status: "mapped", source: "components/x.tsx" },
  },
  tokens: { "--desk-ink": { variable: "VariableID:2:73" } },
};

describe("routeFromPageFile", () => {
  it("maps app page files to routes", () => {
    expect(routeFromPageFile("app/page.tsx")).toBe("/");
    expect(routeFromPageFile("app/banking/accounts/[accountId]/page.tsx")).toBe(
      "/banking/accounts/[accountId]",
    );
    expect(routeFromPageFile("app/(public)/login/page.tsx")).toBe("/login");
  });
});

describe("customPropertiesFromCss", () => {
  it("lists each declared custom property once", () => {
    const css = ":root {\n  --ink: #fff;\n  --blue: #356cff;\n}\nhtml[data-theme='light'] {\n  --blue: #2454d6;\n  color: var(--ink);\n}";
    expect(customPropertiesFromCss(css)).toEqual(["--blue", "--ink"]);
  });
});

describe("compareInventory", () => {
  it("reports unmapped, stale, and open entries", () => {
    const report = compareInventory(inventory, manifest);
    expect(report.unmappedRoutes).toEqual(["/banking/cards"]);
    expect(report.unmappedComponents).toEqual(["components/banking/new-widget.tsx"]);
    expect(report.unmappedTokens).toEqual(["--desk-new"]);
    expect(report.staleComponents).toEqual(["components/banking/removed.tsx"]);
    expect(report.openElements.map((entry) => entry.key)).toEqual([".request-queue-item"]);
    expect(report.drift).toBe(4);
    expect(report.open).toBe(1);
  });

  it("limits unmapped and open entries to changed files", () => {
    const report = compareInventory(inventory, manifest, {
      changedFiles: ["app/banking/cards/page.tsx"],
    });
    expect(report.unmappedRoutes).toEqual(["/banking/cards"]);
    expect(report.unmappedComponents).toEqual([]);
    expect(report.unmappedTokens).toEqual([]);
    expect(report.openElements).toEqual([]);
  });

  it("matches changed route-group page files to unmapped routes", () => {
    const groupedInventory = {
      routes: ["/", "/login", "/banking"],
      components: [],
      tokens: [],
    };
    const groupedManifest = { routes: { "/": { status: "ignored" } } };
    const report = compareInventory(groupedInventory, groupedManifest, {
      changedFiles: ["app/(public)/login/page.tsx"],
    });
    expect(report.unmappedRoutes).toEqual(["/login"]);
    expect(report.unmappedRoutes).not.toContain("/banking");
  });

  it("renders a clean summary when nothing drifted", () => {
    const clean = compareInventory(
      { routes: ["/banking"], components: [], tokens: [] },
      { routes: { "/banking": { screens: ["20:2"] } } },
    );
    expect(renderMarkdown(clean)).toContain("Every route, component file, and token is mapped");
  });
});

describe("design/figma-map.json", () => {
  it("names the Mars Bank design system file and uses Figma node IDs", () => {
    const map = JSON.parse(
      readFileSync(resolve("design/figma-map.json"), "utf8"),
    ) as {
      fileKey: string;
      routes: Record<string, { screens?: string[] }>;
      components: Record<string, { figma?: string[] }>;
    };
    expect(map.fileKey).toBe("WV9rQu1zH0OmIgzkYtaI77");
    const ids = [
      ...Object.values(map.routes).flatMap((entry) => entry.screens ?? []),
      ...Object.values(map.components).flatMap((entry) => entry.figma ?? []),
    ];
    expect(ids.length).toBeGreaterThan(0);
    for (const id of ids) expect(id).toMatch(/^\d+:\d+$/);
  });

  it("maps every route, component file, and globals.css token with no stale entries", () => {
    const repoRoot = resolve(".");
    const raw = collectInventory(repoRoot);
    const liveInventory = {
      ...raw,
      // Ignore the transient demo plant file if agent-guardrails.test.ts runs concurrently.
      components: raw.components.filter(
        (file) => file !== "components/demo/planted-ledger-import.tsx",
      ),
    };
    const liveManifest = JSON.parse(
      readFileSync(resolve("design/figma-map.json"), "utf8"),
    );
    const report = compareInventory(liveInventory, liveManifest);
    expect(
      report.drift,
      `${renderMarkdown(report)}\nAdd new routes/components/tokens to design/figma-map.json (e.g. { "status": "missing-in-figma" }) or remove stale entries.`,
    ).toBe(0);
  });
});
