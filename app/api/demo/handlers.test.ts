// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  agentLintFile,
  revertAgentGuardrails,
  withAgentLock,
} from "@/lib/demo/agent-guardrails";
import { hookActivityFile } from "@/lib/demo/hook-activity";
import { hookStampFile } from "@/lib/demo/hook-stamp";
import {
  hookKitInstalled,
  hookKits,
  installedHookScript,
  installedHooksJson,
  uninstallAllHookKits,
} from "@/lib/demo/install-hooks";
import { hooksWalkSourceFiles } from "@/lib/demo/restore-sources";
import { DEMO_SCENARIO_COOKIE } from "@/lib/demo/scenarios";
import { inTree, sandboxDemoWorkspace } from "@/lib/demo/workspace";
import { accountId } from "@/lib/ids";
import { availableBalance } from "@/lib/ledger";
import { tokens } from "@/lib/money";
import { demoConsole } from "@/lib/server/demo-console";
import { getLedgerRepository } from "@/lib/server/ledger-repository";
import { demoHandlers } from "./handlers";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-demo-route-test-"),
);
const workspace = sandboxDemoWorkspace(sandbox);
const demo = demoHandlers(demoConsole(workspace));

function get(cookie = "") {
  return demo.status(
    new NextRequest("http://localhost/api/demo", {
      headers: cookie ? { cookie } : undefined,
    }),
  );
}

function post(body: unknown, cookie = "") {
  return demo.act(
    new NextRequest("http://localhost/api/demo", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(cookie ? { cookie } : {}),
      },
      body: JSON.stringify(body),
    }),
  );
}

describe("demo route handlers", () => {
  beforeEach(async () => {
    uninstallAllHookKits(workspace);
    await getLedgerRepository().resetAll("cameron");
  });

  afterEach(async () => {
    await withAgentLock(workspace, () => {
      revertAgentGuardrails(workspace);
    });
    uninstallAllHookKits(workspace);
    fs.rmSync(hookStampFile(workspace), { force: true });
    fs.rmSync(hookActivityFile(workspace), { force: true });
  });

  afterAll(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  it("reports an idle console when no walk is staged", async () => {
    const response = await get();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      active: null,
      hooksInstalled: false,
      guardrail: null,
    });
  });

  it("stages a walk, restores registers, and clears the hook stamp", async () => {
    const stampFile = hookStampFile(workspace);
    const activityFile = hookActivityFile(workspace);
    fs.mkdirSync(path.dirname(stampFile), { recursive: true });
    fs.writeFileSync(stampFile, "lib/ledger.ts\n");
    fs.writeFileSync(
      activityFile,
      `${JSON.stringify({
        at: "2026-09-02T03:00:00.000Z",
        event: "afterFileEdit",
        detail: "stale",
      })}\n`,
    );
    await getLedgerRepository().transfer("cameron", "demo-setup-transfer", {
      kind: "own",
      command: {
        from: accountId("acc-everyday"),
        to: accountId("acc-reserve"),
        amount: tokens(10_000),
        description: "",
      },
    });

    const transferForm = inTree(workspace, hooksWalkSourceFiles[0]);
    fs.mkdirSync(path.dirname(transferForm), { recursive: true });
    fs.writeFileSync(transferForm, "// demo-route-restore-marker\n");

    const response = await post({ action: "setup", scenario: "hooks" });
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      active: "hooks",
      hooksInstalled: true,
      guardrail: null,
    });
    expect(response.cookies.get(DEMO_SCENARIO_COOKIE)?.value).toBe("hooks");
    expect(fs.existsSync(stampFile)).toBe(false);
    expect(fs.existsSync(activityFile)).toBe(false);
    expect(hookKitInstalled(workspace, "hooks")).toBe(true);
    expect(fs.existsSync(installedHooksJson(workspace))).toBe(true);
    for (const file of hookKits.hooks.scripts) {
      expect(fs.existsSync(installedHookScript(workspace, file))).toBe(true);
    }
    expect(fs.readFileSync(transferForm, "utf8")).not.toContain(
      "demo-route-restore-marker",
    );
    expect(fs.readFileSync(transferForm, "utf8")).toMatch(
      /export function TransferForm\(/,
    );

    const cameron = await getLedgerRepository().getRegister("cameron");
    const everyday = cameron.accounts.find(
      (account) => account.id === "acc-everyday",
    );
    expect(everyday && availableBalance(everyday)).toBe(1_000_184_220);
  });

  it("clears the staged walk on reset-all", async () => {
    const staged = await post({ action: "setup", scenario: "debug-mode" });
    expect(staged.cookies.get(DEMO_SCENARIO_COOKIE)?.value).toBe("debug-mode");

    const response = await post(
      { action: "reset-all" },
      `${DEMO_SCENARIO_COOKIE}=debug-mode`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      active: null,
      hooksInstalled: false,
      guardrail: null,
    });
    expect(response.cookies.get(DEMO_SCENARIO_COOKIE)?.value).toBe("");
  });

  it("uninstalls hooks when the hooks walk is reset", async () => {
    await post({ action: "setup", scenario: "hooks" });
    expect(hookKitInstalled(workspace, "hooks")).toBe(true);

    const response = await post(
      { action: "reset", scenario: "hooks" },
      `${DEMO_SCENARIO_COOKIE}=hooks`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      active: null,
      hooksInstalled: false,
      guardrail: null,
    });
    expect(hookKitInstalled(workspace, "hooks")).toBe(false);
  });

  it("resets one walk without clearing a different staged walk", async () => {
    const response = await post(
      { action: "reset", scenario: "hooks" },
      `${DEMO_SCENARIO_COOKIE}=debug-mode`,
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      active: "debug-mode",
      hooksInstalled: false,
      guardrail: null,
    });
    expect(response.cookies.get(DEMO_SCENARIO_COOKIE)?.value).toBe("debug-mode");
  });

  it("plants a ledger import on the lint walk and removes it on reset", async () => {
    const staged = await post({ action: "setup", scenario: "agent-lint" });
    const body = (await staged.json()) as {
      active: string;
      guardrail: { output: string };
    };
    expect(body.active).toBe("agent-lint");
    expect(body.guardrail.output).toContain("useBank()");
    expect(fs.existsSync(inTree(workspace, agentLintFile))).toBe(true);

    const reset = await post(
      { action: "reset", scenario: "agent-lint" },
      `${DEMO_SCENARIO_COOKIE}=agent-lint`,
    );
    expect((await reset.json()).active).toBeNull();
    expect(fs.existsSync(inTree(workspace, agentLintFile))).toBe(false);
  });

  it("adds the style hook beside the Cursor Hooks kit and resets only the style hook", async () => {
    await post({ action: "setup", scenario: "hooks" });
    const before = fs.readFileSync(installedHooksJson(workspace), "utf8");

    const staged = await post({ action: "setup", scenario: "agent-autopilot" });
    const body = (await staged.json()) as {
      active: string;
      hooksInstalled: boolean;
      guardrail: { output: string };
    };
    expect(body.active).toBe("agent-autopilot");
    expect(body.hooksInstalled).toBe(true);
    expect(body.guardrail.output).toContain("node .cursor/hooks/format-edit.mjs");
    expect(hookKitInstalled(workspace, "agent-autopilot")).toBe(true);

    const reset = await post(
      { action: "reset", scenario: "agent-autopilot" },
      `${DEMO_SCENARIO_COOKIE}=agent-autopilot`,
    );
    expect((await reset.json()).active).toBeNull();
    expect(hookKitInstalled(workspace, "agent-autopilot")).toBe(false);
    expect(fs.readFileSync(installedHooksJson(workspace), "utf8")).toBe(before);
  });

  it("rejects an unknown action or walk", async () => {
    expect((await post({ action: "stage" })).status).toBe(400);
    expect((await post({ action: "setup", scenario: "other" })).status).toBe(
      400,
    );
  });
});
