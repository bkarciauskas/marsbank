// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import { hookActivityFile } from "@/lib/demo/hook-activity";
import { sandboxDemoWorkspace } from "@/lib/demo/workspace";
import { demoConsole } from "@/lib/server/demo-console";
import { demoHandlers } from "../handlers";

const sandbox = fs.mkdtempSync(
  path.join(os.tmpdir(), "marsbank-hook-activity-route-test-"),
);
const workspace = sandboxDemoWorkspace(sandbox);
const demo = demoHandlers(demoConsole(workspace));

describe("hook activity route handler", () => {
  afterEach(() => {
    fs.rmSync(hookActivityFile(workspace), { force: true });
  });

  afterAll(() => {
    fs.rmSync(sandbox, { recursive: true, force: true });
  });

  it("returns recorded hook events", async () => {
    const file = hookActivityFile(workspace);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(
      file,
      `${JSON.stringify({
        at: "2026-09-02T03:00:00.000Z",
        event: "afterFileEdit",
        detail: "Recorded edit · transfer-form.tsx",
      })}\n`,
    );

    const response = await demo.hookActivity();
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      entries: [
        {
          at: "2026-09-02T03:00:00.000Z",
          event: "afterFileEdit",
          detail: "Recorded edit · transfer-form.tsx",
        },
      ],
    });
  });
});
