import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { clearHookStamp, hookStampFile } from "./hook-stamp";
import { sandboxDemoWorkspace } from "./workspace";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-hook-stamp-test-"),
);
const workspace = sandboxDemoWorkspace(sandbox);

describe("hook stamp", () => {
  afterEach(() => {
    clearHookStamp(workspace);
  });

  afterAll(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  it("removes the edited-files stamp when present", () => {
    const file = hookStampFile(workspace);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, "components/banking/transfer-form.tsx\n");
    clearHookStamp(workspace);
    expect(fs.existsSync(file)).toBe(false);
  });

  it("ignores a missing stamp", () => {
    expect(() => clearHookStamp(workspace)).not.toThrow();
  });
});
