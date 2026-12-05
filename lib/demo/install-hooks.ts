import fs from "node:fs";
import path from "node:path";
import { inRepo, inTree, type DemoWorkspace } from "./workspace";

type HookEntry = { command: string } & Record<string, unknown>;
type HooksConfig = { version: number; hooks: Record<string, HookEntry[]> };

export const hookKits = {
  hooks: {
    dir: "demo/cursor-hooks",
    scripts: [
      "append-activity.mjs",
      "guard-prompt.mjs",
      "guard-secrets.mjs",
      "pii-patterns.mjs",
      "record-edit.mjs",
      "run-tests.mjs",
    ],
  },
  "agent-autopilot": {
    dir: "demo/style-autopilot",
    scripts: ["format-edit.mjs"],
  },
} as const;

export type HookKitId = keyof typeof hookKits;

export function isHookKit(id: string): id is HookKitId {
  return Object.hasOwn(hookKits, id);
}

export function hookKitDir(workspace: DemoWorkspace, id: HookKitId): string {
  return inRepo(workspace, hookKits[id].dir);
}

export function installedHooksJson(workspace: DemoWorkspace): string {
  return inTree(workspace, path.join(".cursor", "hooks.json"));
}

export function installedHookScript(
  workspace: DemoWorkspace,
  file: string,
): string {
  return inTree(workspace, path.join(".cursor", "hooks", file));
}

function installedHooksDir(workspace: DemoWorkspace): string {
  return inTree(workspace, path.join(".cursor", "hooks"));
}

function kitConfig(workspace: DemoWorkspace, id: HookKitId): HooksConfig {
  const file = path.join(hookKitDir(workspace, id), "hooks.json");
  if (!fs.existsSync(file)) {
    throw new Error(`Demo hook kit is missing from ${hookKits[id].dir}.`);
  }
  return JSON.parse(fs.readFileSync(file, "utf8")) as HooksConfig;
}

function kitCommands(workspace: DemoWorkspace, id: HookKitId): Set<string> {
  return new Set(
    Object.values(kitConfig(workspace, id).hooks).flatMap((entries) =>
      entries.map((entry) => entry.command),
    ),
  );
}

function readInstalled(workspace: DemoWorkspace): HooksConfig {
  try {
    return JSON.parse(
      fs.readFileSync(installedHooksJson(workspace), "utf8"),
    ) as HooksConfig;
  } catch (error) {
    if (isMissingPath(error)) return { version: 1, hooks: {} };
    throw error;
  }
}

function writeInstalled(workspace: DemoWorkspace, config: HooksConfig): void {
  const file = installedHooksJson(workspace);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(config, null, 2)}\n`);
}

function withoutKit(
  workspace: DemoWorkspace,
  config: HooksConfig,
  id: HookKitId,
): HooksConfig {
  const owned = kitCommands(workspace, id);
  const hooks: Record<string, HookEntry[]> = {};
  for (const [event, entries] of Object.entries(config.hooks)) {
    const kept = entries.filter((entry) => !owned.has(entry.command));
    if (kept.length > 0) hooks[event] = kept;
  }
  return { ...config, hooks };
}

export function hookKitInstalled(
  workspace: DemoWorkspace,
  id: HookKitId,
): boolean {
  const owned = kitCommands(workspace, id);
  return Object.values(readInstalled(workspace).hooks).some((entries) =>
    entries.some((entry) => owned.has(entry.command)),
  );
}

export function installHookKit(workspace: DemoWorkspace, id: HookKitId): void {
  const kit = hookKits[id];
  const staged = kitConfig(workspace, id);
  fs.mkdirSync(installedHooksDir(workspace), { recursive: true });
  for (const file of kit.scripts) {
    const source = path.join(hookKitDir(workspace, id), file);
    if (!fs.existsSync(source)) {
      throw new Error(`Demo hook kit is missing ${file}.`);
    }
    fs.copyFileSync(source, installedHookScript(workspace, file));
  }
  const config = withoutKit(workspace, readInstalled(workspace), id);
  for (const [event, entries] of Object.entries(staged.hooks)) {
    config.hooks[event] = [...(config.hooks[event] ?? []), ...entries];
  }
  writeInstalled(workspace, config);
}

export function uninstallHookKit(
  workspace: DemoWorkspace,
  id: HookKitId,
): void {
  // Clear hooks.json first so a Cursor reload cannot re-attach deleted scripts.
  if (hookKitInstalled(workspace, id)) {
    writeInstalled(workspace, withoutKit(workspace, readInstalled(workspace), id));
  }
  for (const file of hookKits[id].scripts) {
    fs.rmSync(installedHookScript(workspace, file), { force: true });
  }
}

export function uninstallAllHookKits(workspace: DemoWorkspace): void {
  for (const id of Object.keys(hookKits) as HookKitId[]) {
    uninstallHookKit(workspace, id);
  }
}

function isMissingPath(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === "ENOENT"
  );
}
