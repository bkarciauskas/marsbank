// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import {
  inRepo,
  inTree,
  isLiveWorkspace,
  sandboxDemoWorkspace,
  treeRelative,
} from "./workspace";

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "marsbank-workspace-"));

afterAll(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe("DemoWorkspace", () => {
  it("refuses sandbox paths at or inside the repository root", () => {
    expect(() => sandboxDemoWorkspace(process.cwd())).toThrow(
      /outside the repository root/,
    );
    expect(() =>
      sandboxDemoWorkspace(path.join(process.cwd(), ".cursor", "sandbox")),
    ).toThrow(/outside the repository root/);
  });

  it("separates sandbox writes from repository reads", () => {
    const workspace = sandboxDemoWorkspace(sandbox);
    expect(isLiveWorkspace(workspace)).toBe(false);
    expect(inTree(workspace, ".cursor/hooks.json")).toBe(
      path.join(sandbox, ".cursor/hooks.json"),
    );
    expect(inRepo(workspace, "AGENTS.md")).toBe(
      path.join(process.cwd(), "AGENTS.md"),
    );
    expect(
      treeRelative(workspace, inTree(workspace, ".cursor/hooks.json")),
    ).toBe(path.join(".cursor", "hooks.json"));
  });
});
