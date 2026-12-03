// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { NextRequest } from "next/server";
import { describe, expect, it } from "vitest";
import { demoResidents, seedSnapshotForSlug } from "./fixtures";
import { SOL_SEND_LIMIT, STEP_UP_THRESHOLD } from "./ledger";
import { parseTokenInput, tokens } from "./money";

const repoRoot = resolve(".");

function walkFiles(dir: string, keep: (file: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walkFiles(full, keep);
    return keep(full) ? [full] : [];
  });
}

function toRepoPath(fullPath: string): string {
  return relative(repoRoot, fullPath).split(sep).join("/");
}

const HTTP_METHODS = ["GET", "POST", "PATCH", "PUT", "DELETE"] as const;
const EXEMPT_API_PREFIXES = ["app/api/session/", "app/api/demo/"];
const PLANTED_ROUTE_MARKER = 'payee: "planted"';

function bankingApiRoutes(): string[] {
  return walkFiles(join(repoRoot, "app", "api"), (file) =>
    /[\\/]route\.ts$/.test(file),
  )
    .map(toRepoPath)
    .filter(
      (route) => !EXEMPT_API_PREFIXES.some((prefix) => route.startsWith(prefix)),
    )
    .filter((route) => {
      // Ignore the transient demo plant file if agent-guardrails.test.ts is running concurrently.
      if (route !== "app/api/payees/route.ts") return true;
      try {
        return !readFileSync(join(repoRoot, route), "utf8").includes(
          PLANTED_ROUTE_MARKER,
        );
      } catch {
        return false;
      }
    })
    .sort();
}

describe("architecture and domain invariants", () => {
  it("requires every banking API route handler to authenticate the resident and use getLedgerRepository()", async () => {
    const routes = bankingApiRoutes();
    expect(routes.length).toBeGreaterThanOrEqual(5);

    for (const route of routes) {
      const source = readFileSync(join(repoRoot, route), "utf8");
      expect(
        source,
        `${route} must check the session via authenticatedResident()`,
      ).toMatch(/\bauthenticatedResident\s*\(/);
      expect(
        source,
        `${route} must access state through getLedgerRepository()`,
      ).toMatch(/\bgetLedgerRepository\s*\(/);

      const mod = (await import(join(repoRoot, route))) as Record<
        string,
        unknown
      >;
      const exportedMethods = HTTP_METHODS.filter(
        (method) => typeof mod[method] === "function",
      );
      expect(
        exportedMethods.length,
        `${route} should export at least one HTTP handler`,
      ).toBeGreaterThan(0);

      for (const method of exportedMethods) {
        const handler = mod[method] as (req: NextRequest) => Promise<Response>;
        const request = new NextRequest(`http://localhost/${route}`, {
          method,
        });
        const response = await handler(request);
        expect(
          response.status,
          `${method} ${route} must return 401 without a demo session cookie`,
        ).toBe(401);
      }
    }
  });

  it("keeps pure domain modules free of React, Next, store, and database imports", () => {
    const domainFiles = readdirSync(join(repoRoot, "lib"), {
      withFileTypes: true,
    })
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".ts") &&
          !entry.name.endsWith(".test.ts") &&
          !entry.name.startsWith("use-"),
      )
      .map((entry) => `lib/${entry.name}`)
      .sort();

    expect(domainFiles).toContain("lib/money.ts");
    expect(domainFiles).toContain("lib/domain.ts");
    expect(domainFiles).toContain("lib/ledger.ts");
    expect(domainFiles).toContain("lib/notifications.ts");

    const forbidden =
      /from\s+["'](react|react-dom|next(?:\/[^"']*)?|postgres|pg(?:\/[^"']*)?|@\/lib\/server(?:\/[^"']*)?|\.\.?\/server(?:\/[^"']*)?|@\/lib\/store|\.\/store|@\/app(?:\/[^"']*)?|@\/components(?:\/[^"']*)?)["']/;

    for (const file of domainFiles) {
      const source = readFileSync(join(repoRoot, file), "utf8");
      expect(source, `${file} must remain a pure domain module`).not.toMatch(
        forbidden,
      );
    }
  });

  it("enforces whole-token invariants across seed fixtures and risk thresholds", () => {
    expect(Number.isInteger(SOL_SEND_LIMIT)).toBe(true);
    expect(Number.isInteger(STEP_UP_THRESHOLD)).toBe(true);
    expect(SOL_SEND_LIMIT).toBeGreaterThan(STEP_UP_THRESHOLD);
    expect(STEP_UP_THRESHOLD).toBeGreaterThan(0);

    expect(() => tokens(12.5)).toThrow();
    expect(() => tokens(Number.NaN)).toThrow();
    expect(parseTokenInput("12.5")).toBeNull();
    expect(parseTokenInput("-5")).toBeNull();
    expect(parseTokenInput("10,000")).toBe(10_000);

    for (const resident of demoResidents) {
      expect(resident.email).toMatch(/@marsbank\.mars$/);
      const snapshot = seedSnapshotForSlug(resident.slug);
      for (const account of snapshot.accounts) {
        if (
          account.kind === "transaction" ||
          account.kind === "savings" ||
          account.kind === "offset"
        ) {
          expect(Number.isInteger(account.available)).toBe(true);
          expect(Number.isInteger(account.current)).toBe(true);
          expect(account.available).toBeGreaterThanOrEqual(0);
          expect(account.available).toBeLessThanOrEqual(account.current);
        } else if (account.kind === "credit") {
          expect(Number.isInteger(account.limit)).toBe(true);
          expect(Number.isInteger(account.owed)).toBe(true);
          expect(account.owed).toBeGreaterThanOrEqual(0);
          expect(account.owed).toBeLessThanOrEqual(account.limit);
        } else if (account.kind === "loan") {
          expect(Number.isInteger(account.principal)).toBe(true);
          expect(Number.isInteger(account.remaining)).toBe(true);
          expect(account.remaining).toBeGreaterThanOrEqual(0);
          expect(account.remaining).toBeLessThanOrEqual(account.principal);
        }
      }
      for (const txn of snapshot.transactions) {
        expect(Number.isInteger(txn.amount)).toBe(true);
        expect(txn.amount).toBeGreaterThan(0);
      }
    }
  });

  it("preserves the authenticated light desk canvas and flat ledger cards in globals.css", () => {
    const css = readFileSync(join(repoRoot, "app", "globals.css"), "utf8");
    expect(css).toMatch(/\.banking-shell\s*\{[^}]*--desk-canvas:\s*#f2f3f5/i);
    expect(css).toMatch(/\.banking-shell\s*\{[^}]*--desk-chrome:\s*#101518/i);
    const deskCardMatch = css.match(/^\.desk-card\s*\{([^}]*)\}/m);
    expect(deskCardMatch).not.toBeNull();
    expect(deskCardMatch?.[1] ?? "").not.toMatch(/box-shadow\s*:/i);
  });
});
