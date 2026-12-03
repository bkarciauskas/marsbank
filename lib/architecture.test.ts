// @vitest-environment node
import { spawnSync } from "node:child_process";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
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

  it("never pairs signal blue (var(--blue)) with debt, cap, budget, limit, owed, loan, or overspend UI", () => {
    const debtOrCapKeyword =
      /\b(?:debt|cap|caps|budget|budgets|limit|limits|owed|owing|loan|loans|overspend|exceeded)\b/i;
    const debtOrCapPath =
      /(?:debt|cap|budget|limit|owed|loan|overspend)/i;
    const signalBlue = /var\(\s*--blue\b/;
    const allowedPseudo = /(?::focus(?:-visible)?|::selection)\b/;

    function findSignalBlueViolations(relPath: string, source: string): string[] {
      if (!signalBlue.test(source)) return [];
      const violations: string[] = [];

      if (relPath.endsWith(".css")) {
        const cleaned = source.replace(/\/\*[\s\S]*?\*\//g, "");
        const rulePattern = /([^{}@]+)\{([^{}]*)\}/g;
        for (const match of cleaned.matchAll(rulePattern)) {
          const selector = match[1]?.trim() ?? "";
          const body = match[2] ?? "";
          if (!signalBlue.test(body)) continue;
          if (allowedPseudo.test(selector)) continue;
          if (
            debtOrCapPath.test(relPath) ||
            debtOrCapKeyword.test(selector) ||
            debtOrCapKeyword.test(body) ||
            /(?:debt|cap|budget|limit|owed|loan|overspend|exceeded)/i.test(selector)
          ) {
            violations.push(`${relPath}: selector "${selector}" uses var(--blue)`);
          }
        }
        return violations;
      }

      if (debtOrCapPath.test(relPath)) {
        violations.push(`${relPath}: debt/cap/budget/limit/loan component uses var(--blue)`);
        return violations;
      }

      const lines = source.split("\n");
      lines.forEach((line, index) => {
        if (!signalBlue.test(line)) return;
        const window = lines
          .slice(Math.max(0, index - 3), Math.min(lines.length, index + 4))
          .join("\n");
        if (debtOrCapKeyword.test(window)) {
          violations.push(`${relPath}:${index + 1}: pairs var(--blue) with debt/cap/limit context`);
        }
      });
      return violations;
    }

    // Verify the detector catches the recurring Task 1 failure patterns and ignores valid focus/selection uses.
    expect(
      findSignalBlueViolations(
        "components/banking/habit-budgets.tsx",
        `const HABIT_SWATCH = { habitat: "var(--blue)" };`,
      ).length,
    ).toBeGreaterThan(0);
    expect(
      findSignalBlueViolations(
        "components/banking/reports-surface.css",
        `.budget-figures dd.spendable { color: var(--blue); }\n.budget-habit-link:hover { color: var(--blue); }`,
      ),
    ).toHaveLength(2);
    expect(
      findSignalBlueViolations(
        "components/banking/transfer-surface.css",
        `.banking-shell .transfer-form ::selection { background: var(--blue); }`,
      ),
    ).toEqual([]);

    const bankingFiles = walkFiles(
      join(repoRoot, "components", "banking"),
      (file) =>
        /\.(?:ts|tsx|css)$/.test(file) && !/\.test\.(?:ts|tsx)$/.test(file),
    )
      .map(toRepoPath)
      .sort();

    expect(bankingFiles.length).toBeGreaterThan(0);

    const violations = bankingFiles.flatMap((relPath) =>
      findSignalBlueViolations(relPath, readFileSync(join(repoRoot, relPath), "utf8")),
    );
    expect(violations).toEqual([]);
  });

  it("maintains valid transfer-ledger covered files and strict --drift enforcement", () => {
    const dir = join(repoRoot, "verification", "transfer-ledger");
    const coveredPath = join(dir, "covered-files.txt");
    const syncCommitPath = join(dir, "sync-commit");
    const checkScriptPath = join(dir, "check.sh");

    expect(existsSync(coveredPath)).toBe(true);
    expect(existsSync(syncCommitPath)).toBe(true);
    expect(existsSync(checkScriptPath)).toBe(true);

    const coveredFiles = readFileSync(coveredPath, "utf8")
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line.length > 0 && !line.startsWith("#"));
    expect(coveredFiles.length).toBeGreaterThan(0);

    for (const file of coveredFiles) {
      expect(existsSync(join(repoRoot, file)), `covered file missing: ${file}`).toBe(true);
    }

    const syncCommit = readFileSync(syncCommitPath, "utf8").trim();
    expect(syncCommit).toMatch(/^[0-9a-f]{40}$/);

    // If the repo clone includes syncCommit (non-shallow), verify check.sh matches git diff.
    const hasSyncCommit =
      spawnSync("git", ["cat-file", "-e", `${syncCommit}^{commit}`], {
        cwd: repoRoot,
        encoding: "utf8",
      }).status === 0;
    if (hasSyncCommit) {
      const gitDiff = spawnSync(
        "git",
        ["diff", "--quiet", syncCommit, "--", ...coveredFiles],
        { cwd: repoRoot, encoding: "utf8" },
      );
      expect(gitDiff.status === 0 || gitDiff.status === 1).toBe(true);
      const hasDrift = gitDiff.status === 1;

      const driftNonStrict = spawnSync("bash", [checkScriptPath, "--drift"], {
        cwd: repoRoot,
        encoding: "utf8",
      });
      expect(driftNonStrict.status).toBe(0);

      const driftStrict = spawnSync(
        "bash",
        [checkScriptPath, "--drift", "--strict"],
        { cwd: repoRoot, encoding: "utf8" },
      );
      expect(driftStrict.status === 0).toBe(!hasDrift);
    }

    // Always verify both clean (exit 0) and drifted (exit 1) paths in an isolated git repo
    // so the check is independent of shallow CI checkouts.
    const scratch = mkdtempSync(join(tmpdir(), "marsbank-drift-strict-"));
    try {
      const scratchVerify = join(scratch, "verification", "transfer-ledger");
      mkdirSync(scratchVerify, { recursive: true });
      mkdirSync(join(scratch, "lib"), { recursive: true });
      copyFileSync(checkScriptPath, join(scratchVerify, "check.sh"));
      writeFileSync(join(scratch, "lib", "ledger.ts"), "export const v = 1;\n");
      writeFileSync(join(scratchVerify, "covered-files.txt"), "lib/ledger.ts\n");

      const git = (args: string[]) =>
        spawnSync("git", args, {
          cwd: scratch,
          encoding: "utf8",
          env: {
            ...process.env,
            GIT_AUTHOR_NAME: "Test",
            GIT_AUTHOR_EMAIL: "test@marsbank.mars",
            GIT_COMMITTER_NAME: "Test",
            GIT_COMMITTER_EMAIL: "test@marsbank.mars",
          },
        });

      expect(git(["init"]).status).toBe(0);
      expect(git(["add", "."]).status).toBe(0);
      expect(git(["commit", "-m", "init"]).status).toBe(0);
      const headSha = git(["rev-parse", "HEAD"]).stdout.trim();
      writeFileSync(join(scratchVerify, "sync-commit"), `${headSha}\n`);

      const scratchCheck = join(scratchVerify, "check.sh");
      expect(
        spawnSync("bash", [scratchCheck, "--drift"], { cwd: scratch }).status,
      ).toBe(0);
      expect(
        spawnSync("bash", [scratchCheck, "--drift", "--strict"], { cwd: scratch })
          .status,
      ).toBe(0);

      writeFileSync(join(scratch, "lib", "ledger.ts"), "export const v = 2;\n");
      expect(
        spawnSync("bash", [scratchCheck, "--drift"], { cwd: scratch }).status,
      ).toBe(0);
      expect(
        spawnSync("bash", [scratchCheck, "--drift", "--strict"], { cwd: scratch })
          .status,
      ).toBe(1);
    } finally {
      rmSync(scratch, { recursive: true, force: true });
    }
  });
});
