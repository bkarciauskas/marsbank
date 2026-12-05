import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import {
  clearHookActivity,
  hookActivityFile,
  readHookActivity,
} from "./hook-activity";
import { sandboxDemoWorkspace } from "./workspace";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-hook-activity-test-"),
);
const workspace = sandboxDemoWorkspace(sandbox);

describe("hook activity", () => {
  afterEach(() => {
    clearHookActivity(workspace);
  });

  afterAll(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  it("reads appended jsonl entries and clears them", () => {
    const file = hookActivityFile(workspace);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      `${JSON.stringify({
        at: "2026-09-02T03:00:00.000Z",
        event: "afterFileEdit",
        detail: "Recorded edit · components/banking/transfer-form.tsx",
      })}\n${JSON.stringify({
        at: "2026-09-02T03:00:05.000Z",
        event: "stop",
        detail: "npm test passed",
        ok: true,
      })}\n`,
    );

    expect(readHookActivity(workspace)).toEqual([
      {
        at: "2026-09-02T03:00:00.000Z",
        event: "afterFileEdit",
        detail: "Recorded edit · components/banking/transfer-form.tsx",
      },
      {
        at: "2026-09-02T03:00:05.000Z",
        event: "stop",
        detail: "npm test passed",
        ok: true,
      },
    ]);

    clearHookActivity(workspace);
    expect(fs.existsSync(file)).toBe(false);
    expect(readHookActivity(workspace)).toEqual([]);
  });

  it("skips malformed lines", () => {
    const file = hookActivityFile(workspace);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      `not-json\n${JSON.stringify({
        at: "2026-09-02T03:00:00.000Z",
        event: "stop",
        detail: "ok",
      })}\n`,
    );
    expect(readHookActivity(workspace)).toEqual([
      {
        at: "2026-09-02T03:00:00.000Z",
        event: "stop",
        detail: "ok",
      },
    ]);
  });
});
