import fs from "node:fs";
import path from "node:path";
import { inTree, type DemoWorkspace } from "./workspace";

export type HookActivityEntry = {
  at: string;
  event: string;
  detail: string;
  ok?: boolean;
};

export function hookActivityFile(workspace: DemoWorkspace): string {
  return inTree(workspace, path.join(".cursor", "hooks", "demo-activity.jsonl"));
}

export function clearHookActivity(workspace: DemoWorkspace): void {
  fs.rmSync(hookActivityFile(workspace), { force: true });
}

export function readHookActivity(workspace: DemoWorkspace): HookActivityEntry[] {
  try {
    const raw = fs.readFileSync(hookActivityFile(workspace), "utf8");
    return raw
      .split("\n")
      .filter(Boolean)
      .map((line) => parseEntry(line))
      .filter((entry): entry is HookActivityEntry => entry !== null);
  } catch (error) {
    if (isMissingPath(error)) return [];
    throw error;
  }
}

function parseEntry(line: string): HookActivityEntry | null {
  try {
    const value: unknown = JSON.parse(line);
    if (
      typeof value !== "object" ||
      value === null ||
      typeof (value as { at?: unknown }).at !== "string" ||
      typeof (value as { event?: unknown }).event !== "string" ||
      typeof (value as { detail?: unknown }).detail !== "string"
    ) {
      return null;
    }
    const entry: HookActivityEntry = {
      at: (value as { at: string }).at,
      event: (value as { event: string }).event,
      detail: (value as { detail: string }).detail,
    };
    if (typeof (value as { ok?: unknown }).ok === "boolean") {
      entry.ok = (value as { ok: boolean }).ok;
    }
    return entry;
  } catch {
    return null;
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
