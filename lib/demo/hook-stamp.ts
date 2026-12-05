import fs from "node:fs";
import path from "node:path";
import { inTree, type DemoWorkspace } from "./workspace";

export function hookStampFile(workspace: DemoWorkspace): string {
  return inTree(workspace, path.join(".cursor", "hooks", ".edited-files"));
}

export function clearHookStamp(workspace: DemoWorkspace): void {
  fs.rmSync(hookStampFile(workspace), { force: true });
}
