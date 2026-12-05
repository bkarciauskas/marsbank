import { AsyncLocalStorage } from "node:async_hooks";
import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { installedHooksJson } from "./install-hooks";
import type { DemoScenarioId } from "./scenarios";
import {
  installScopedContext,
  scopedContextGuardrail,
  uninstallScopedContext,
} from "./scoped-context";
import {
  inRepo,
  inTree,
  isLiveWorkspace,
  repoRoot,
  treeRelative,
  workspaceLockPath,
  type DemoWorkspace,
} from "./workspace";

const agentLockContext = new AsyncLocalStorage<string>();

export const agentLintFile = "components/demo/planted-ledger-import.tsx";
export const agentRouteFile = "app/api/payees/route.ts";
export const agentAccountsFile = "app/banking/accounts/page.tsx";
export const goldenRouteFile = "app/api/transfers/route.ts";

const healthyHeading = "<h1>Token register</h1>";
const plantedHeading = "<h1>Token ledger</h1>";
const plantedRouteMarker = 'payee: "planted"';

const lintSource = `"use client";

import { getLedgerRepository } from "@/lib/server/ledger-repository";

export function PlantedLedgerImport() {
  const repository = getLedgerRepository;
  return repository.name;
}
`;

const routeSource = `import { NextResponse } from "next/server";

export function POST() {
  return NextResponse.json({ ${plantedRouteMarker} });
}
`;

export function isPlantedAgentRouteSource(source: string): boolean {
  return source.includes(plantedRouteMarker);
}

function missing(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}

function readTargetText(workspace: DemoWorkspace, relativePath: string): string {
  return fs.readFileSync(inTree(workspace, relativePath), "utf8");
}

function readRepoText(workspace: DemoWorkspace, relativePath: string): string {
  return fs.readFileSync(inRepo(workspace, relativePath), "utf8");
}

export async function withAgentLock<T>(
  workspace: DemoWorkspace,
  fn: () => Promise<T> | T,
): Promise<T> {
  const lockPath = workspaceLockPath(workspace);
  if (agentLockContext.getStore() === lockPath) {
    return await fn();
  }
  const started = Date.now();
  let fd: number | null = null;
  while (fd === null) {
    try {
      fd = fs.openSync(lockPath, "wx");
    } catch (error) {
      if (
        !(
          typeof error === "object" &&
          error !== null &&
          "code" in error &&
          error.code === "EEXIST"
        )
      ) {
        throw error;
      }
      if (Date.now() - started > 30_000) {
        throw new Error("Timed out waiting for the agent-guardrails plant lock.");
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
    }
  }
  try {
    return await agentLockContext.run(lockPath, () => fn());
  } finally {
    fs.closeSync(fd);
    fs.rmSync(lockPath, { force: true });
  }
}

function plantAgentLint(workspace: DemoWorkspace): void {
  const file = inTree(workspace, agentLintFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, lintSource);
}

function revertAgentLint(workspace: DemoWorkspace): void {
  fs.rmSync(inTree(workspace, agentLintFile), { force: true });
}

function plantAgentVerify(workspace: DemoWorkspace): void {
  const source = readTargetText(workspace, agentAccountsFile);
  if (source.includes(plantedHeading)) return;
  if (!source.includes(healthyHeading)) {
    throw new Error(
      "Accounts heading is not the known Token register line. Refusing to plant.",
    );
  }
  fs.writeFileSync(
    inTree(workspace, agentAccountsFile),
    source.replace(healthyHeading, plantedHeading),
  );
}

function revertAgentVerify(workspace: DemoWorkspace): void {
  let source: string;
  try {
    source = readTargetText(workspace, agentAccountsFile);
  } catch (error) {
    if (missing(error)) return;
    throw error;
  }
  if (!source.includes(plantedHeading)) return;
  fs.writeFileSync(
    inTree(workspace, agentAccountsFile),
    source.replace(plantedHeading, healthyHeading),
  );
}

function plantAgentRoute(workspace: DemoWorkspace): void {
  const file = inTree(workspace, agentRouteFile);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, routeSource);
}

function revertAgentRoute(workspace: DemoWorkspace): void {
  fs.rmSync(inTree(workspace, agentRouteFile), { force: true });
}

export function plantAgentScenario(
  workspace: DemoWorkspace,
  id: DemoScenarioId,
): void {
  if (id === "agent-lint") plantAgentLint(workspace);
  else if (id === "agent-verify") plantAgentVerify(workspace);
  else if (id === "agent-route") plantAgentRoute(workspace);
  else if (id === "agent-rules") installScopedContext(workspace);
}

export function revertAgentScenario(
  workspace: DemoWorkspace,
  id: DemoScenarioId,
): void {
  if (id === "agent-lint") revertAgentLint(workspace);
  else if (id === "agent-verify") revertAgentVerify(workspace);
  else if (id === "agent-route") revertAgentRoute(workspace);
  else if (id === "agent-rules") uninstallScopedContext(workspace);
}

export function revertAgentGuardrails(workspace: DemoWorkspace): void {
  revertAgentLint(workspace);
  revertAgentVerify(workspace);
  revertAgentRoute(workspace);
  uninstallScopedContext(workspace);
}

function runCommand(
  cwd: string,
  command: string,
  args: string[],
  timeout: number,
  stdin?: string,
): Promise<{ ok: boolean; output: string }> {
  return new Promise((resolve) => {
    const child = execFile(
      command,
      args,
      {
        cwd,
        timeout,
        maxBuffer: 2_000_000,
        env: {
          ...process.env,
          PATH: `${path.dirname(process.execPath)}${path.delimiter}${process.env.PATH ?? ""}`,
        },
      },
      (error, stdout, stderr) => {
        const output = `${stdout}${stderr}`.trim();
        resolve({
          ok: error === null,
          output: output || (error ? error.message : ""),
        });
      },
    );
    if (stdin !== undefined) {
      child.stdin?.end(stdin);
    }
  });
}

async function lintGuardrail(workspace: DemoWorkspace): Promise<string> {
  const plantedPath = inTree(workspace, agentLintFile);
  if (!fs.existsSync(plantedPath)) {
    throw new Error(`Missing planted file ${agentLintFile}.`);
  }
  const eslint = inRepo(workspace, "node_modules/eslint/bin/eslint.js");
  const cwd = repoRoot(workspace);
  const result = isLiveWorkspace(workspace)
    ? await runCommand(cwd, process.execPath, [eslint, agentLintFile], 60_000)
    : await runCommand(
        cwd,
        process.execPath,
        [eslint, "--stdin", "--stdin-filename", agentLintFile],
        60_000,
        fs.readFileSync(plantedPath, "utf8"),
      );
  return `$ node ${eslint} ${agentLintFile}\n${result.output}`;
}

async function verifyGuardrail(workspace: DemoWorkspace): Promise<string> {
  if (!isLiveWorkspace(workspace)) {
    return [
      "Planted app/banking/accounts/page.tsx heading: Token ledger",
      "e2e/sign-in.mjs expects heading: Token register",
      "npm run test:e2e",
    ].join("\n");
  }
  const script = inRepo(workspace, "e2e/sign-in.mjs");
  const result = await runCommand(
    repoRoot(workspace),
    process.execPath,
    [script],
    120_000,
  );
  return `$ node e2e/sign-in.mjs\nexit:${result.ok ? 0 : 1}\n${result.output}`;
}

function finishCommands(workspace: DemoWorkspace): string {
  const agents = readRepoText(workspace, "AGENTS.md");
  const match = agents.match(/## Before you finish\s+```bash\n([\s\S]*?)```/);
  return match?.[1]?.trim() || "npx tsc --noEmit\nnpm run lint\nnpm run test";
}

function routeGuardrail(workspace: DemoWorkspace): string {
  const planted = readTargetText(workspace, agentRouteFile);
  const golden = readRepoText(workspace, goldenRouteFile);
  const callsRepository = planted.includes("getLedgerRepository");
  const goldenLines = golden
    .split("\n")
    .slice(0, 16)
    .join("\n");
  return [
    callsRepository
      ? `${agentRouteFile} calls getLedgerRepository().`
      : `${agentRouteFile} does not call getLedgerRepository().`,
    `Copy ${goldenRouteFile}.`,
    "Before you finish:",
    finishCommands(workspace),
    "",
    `${goldenRouteFile}:`,
    goldenLines,
  ].join("\n");
}

function autopilotGuardrail(workspace: DemoWorkspace): string {
  const hooksJson = installedHooksJson(workspace);
  const shown = treeRelative(workspace, hooksJson);
  return `$ cat ${shown}\n${fs.readFileSync(hooksJson, "utf8").trim()}`;
}

export async function agentGuardrail(
  workspace: DemoWorkspace,
  id: DemoScenarioId,
): Promise<string> {
  if (id === "agent-lint") return lintGuardrail(workspace);
  if (id === "agent-verify") return verifyGuardrail(workspace);
  if (id === "agent-route") return routeGuardrail(workspace);
  if (id === "agent-autopilot") return autopilotGuardrail(workspace);
  if (id === "agent-rules") return scopedContextGuardrail(workspace);
  return "";
}
