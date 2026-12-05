// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { hooksWalkSourceFiles, restoreDemoSources } from "./restore-sources";
import { inRepo, inTree, sandboxDemoWorkspace } from "./workspace";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-restore-sources-test-"),
);
const workspace = sandboxDemoWorkspace(sandbox);

afterAll(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe("restoreDemoSources", () => {
  it("restores transfer-form.tsx into the sandbox from the git index without touching the live tree", () => {
    const sandboxForm = inTree(workspace, hooksWalkSourceFiles[0]);
    const liveForm = inRepo(workspace, hooksWalkSourceFiles[0]);
    const liveStatBefore = fs.statSync(liveForm);

    fs.mkdirSync(path.dirname(sandboxForm), { recursive: true });
    fs.writeFileSync(
      sandboxForm,
      "export function SendForm() {}\n// demo-restore-marker\n",
    );
    expect(fs.readFileSync(sandboxForm, "utf8")).toContain(
      "demo-restore-marker",
    );

    restoreDemoSources(workspace);

    const restored = fs.readFileSync(sandboxForm, "utf8");
    expect(restored).not.toContain("demo-restore-marker");
    expect(restored).toMatch(/export function TransferForm\(/);
    expect(fs.statSync(liveForm).mtimeMs).toBe(liveStatBefore.mtimeMs);
  });
});
