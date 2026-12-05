// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  agentAccountsFile,
  agentGuardrail,
  agentLintFile,
  agentRouteFile,
  goldenRouteFile,
  plantAgentScenario,
  revertAgentGuardrails,
  withAgentLock,
} from "./agent-guardrails";
import { inRepo, inTree, sandboxDemoWorkspace } from "./workspace";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-agent-guardrails-test-"),
);
const workspace = sandboxDemoWorkspace(sandbox);
const realAccountsSource = fs.readFileSync(
  inRepo(workspace, agentAccountsFile),
  "utf8",
);

function readSandbox(relativePath: string): string {
  return fs.readFileSync(inTree(workspace, relativePath), "utf8");
}

describe("agent-guardrails plants", () => {
  beforeEach(() => {
    const accountsDest = inTree(workspace, agentAccountsFile);
    fs.mkdirSync(path.dirname(accountsDest), { recursive: true });
    fs.writeFileSync(accountsDest, realAccountsSource);
  });

  afterEach(async () => {
    await withAgentLock(workspace, () => {
      revertAgentGuardrails(workspace);
    });
  });

  afterAll(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  it("writes a UI ledger import that lint rejects, then deletes it", async () => {
    await withAgentLock(workspace, async () => {
      plantAgentScenario(workspace, "agent-lint");
      const output = await agentGuardrail(workspace, "agent-lint");
      expect(output).toContain("useBank()");
      expect(output).toContain("@/lib/store");
      expect(fs.existsSync(inTree(workspace, agentLintFile))).toBe(true);
      expect(fs.existsSync(inRepo(workspace, agentLintFile))).toBe(false);
      revertAgentGuardrails(workspace);
      expect(fs.existsSync(inTree(workspace, agentLintFile))).toBe(false);
    });
  });

  it("renames the accounts heading and restores Token register", async () => {
    await withAgentLock(workspace, async () => {
      const original = readSandbox(agentAccountsFile);
      plantAgentScenario(workspace, "agent-verify");
      expect(readSandbox(agentAccountsFile)).toContain("<h1>Token ledger</h1>");
      expect(readSandbox(agentAccountsFile)).not.toContain(
        "<h1>Token register</h1>",
      );
      const output = await agentGuardrail(workspace, "agent-verify");
      expect(output).toContain("Token register");
      revertAgentGuardrails(workspace);
      expect(readSandbox(agentAccountsFile)).toBe(original);
    });
  });

  it("points a stub payees route at the transfers route and the finish commands", async () => {
    await withAgentLock(workspace, async () => {
      plantAgentScenario(workspace, "agent-route");
      const output = await agentGuardrail(workspace, "agent-route");
      expect(output).toContain(goldenRouteFile);
      expect(output).toContain("getLedgerRepository()");
      expect(output).toContain("npm run lint");
      expect(output).toContain("npx tsc --noEmit");
      expect(fs.existsSync(inTree(workspace, agentRouteFile))).toBe(true);
      expect(fs.existsSync(inRepo(workspace, agentRouteFile))).toBe(false);
      revertAgentGuardrails(workspace);
      expect(fs.existsSync(inTree(workspace, agentRouteFile))).toBe(false);
    });
  });

  it("supports re-entrant withAgentLock calls without deadlocking", async () => {
    const result = await withAgentLock(workspace, async () => {
      return await withAgentLock(workspace, () => "nested-ok");
    });
    expect(result).toBe("nested-ok");
  });
});
