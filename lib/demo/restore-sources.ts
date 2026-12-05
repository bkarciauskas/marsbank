import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { inTree, repoRoot, type DemoWorkspace } from "./workspace";

export const hooksWalkSourceFiles = [
  "components/banking/transfer-form.tsx",
  "components/banking/transfer-form.test.tsx",
  "app/banking/transfer/page.tsx",
] as const;

export function restoreDemoSources(workspace: DemoWorkspace): void {
  for (const file of hooksWalkSourceFiles) {
    const result = spawnSync("git", ["show", `:${file}`], {
      cwd: repoRoot(workspace),
    });
    if (result.status !== 0) {
      const stderr = result.stderr?.toString("utf8").trim();
      throw new Error(stderr || "Could not restore demo source files.");
    }
    const destination = inTree(workspace, file);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.writeFileSync(destination, result.stdout);
  }
}
