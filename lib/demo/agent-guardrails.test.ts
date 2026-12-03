// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  agentAccountsFile,
  agentGuardrail,
  agentGuardrailPaths,
  agentLintFile,
  agentRouteFile,
  goldenRouteFile,
  plantAgentLint,
  plantAgentRoute,
  plantAgentVerify,
  revertAgentGuardrails,
  withAgentLock,
} from "./agent-guardrails";
import { scopedContextPaths } from "./scoped-context";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-agent-guardrails-test-"),
);
agentGuardrailPaths.root = sandbox;
scopedContextPaths.root = sandbox;

const realAccountsSource = fs.readFileSync(
  path.join(process.cwd(), agentAccountsFile),
  "utf8",
);

function sandboxPath(relativePath: string): string {
  return path.join(sandbox, relativePath);
}

function readSandbox(relativePath: string): string {
  return fs.readFileSync(sandboxPath(relativePath), "utf8");
}

describe("agent-guardrails plants", () => {
  beforeEach(() => {
    const accountsDest = sandboxPath(agentAccountsFile);
    fs.mkdirSync(path.dirname(accountsDest), { recursive: true });
    fs.writeFileSync(accountsDest, realAccountsSource);
  });

  afterEach(async () => {
    await withAgentLock(() => {
      revertAgentGuardrails();
    });
  });

  afterAll(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  it("writes a UI ledger import that lint rejects, then deletes it", async () => {
    await withAgentLock(async () => {
      plantAgentLint();
      const output = await agentGuardrail("agent-lint");
      expect(output).toContain("useBank()");
      expect(output).toContain("@/lib/store");
      expect(fs.existsSync(sandboxPath(agentLintFile))).toBe(true);
      expect(fs.existsSync(path.join(process.cwd(), agentLintFile))).toBe(false);
      revertAgentGuardrails();
      expect(fs.existsSync(sandboxPath(agentLintFile))).toBe(false);
    });
  });

  it("renames the accounts heading and restores Token register", async () => {
    await withAgentLock(async () => {
      const original = readSandbox(agentAccountsFile);
      plantAgentVerify();
      expect(readSandbox(agentAccountsFile)).toContain("<h1>Token ledger</h1>");
      expect(readSandbox(agentAccountsFile)).not.toContain("<h1>Token register</h1>");
      const output = await agentGuardrail("agent-verify");
      expect(output).toContain("Token register");
      revertAgentGuardrails();
      expect(readSandbox(agentAccountsFile)).toBe(original);
    });
  });

  it("points a stub payees route at the transfers route and the finish commands", async () => {
    await withAgentLock(async () => {
      plantAgentRoute();
      const output = await agentGuardrail("agent-route");
      expect(output).toContain(goldenRouteFile);
      expect(output).toContain("getLedgerRepository()");
      expect(output).toContain("npm run lint");
      expect(output).toContain("npx tsc --noEmit");
      expect(fs.existsSync(sandboxPath(agentRouteFile))).toBe(true);
      expect(fs.existsSync(path.join(process.cwd(), agentRouteFile))).toBe(false);
      revertAgentGuardrails();
      expect(fs.existsSync(sandboxPath(agentRouteFile))).toBe(false);
    });
  });

  it("supports re-entrant withAgentLock calls without deadlocking", async () => {
    const result = await withAgentLock(async () => {
      return await withAgentLock(() => "nested-ok");
    });
    expect(result).toBe("nested-ok");
  });
});
