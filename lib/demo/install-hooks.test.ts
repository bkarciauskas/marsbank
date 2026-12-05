// @vitest-environment node

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, afterEach, describe, expect, it } from "vitest";
import {
  hookKitDir,
  hookKitInstalled,
  hookKits,
  installedHookScript,
  installedHooksJson,
  installHookKit,
  uninstallAllHookKits,
  uninstallHookKit,
} from "./install-hooks";
import { sandboxDemoWorkspace } from "./workspace";

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), "marsbank-hooks-test-"));
const workspace = sandboxDemoWorkspace(sandbox);

const handWritten = `${JSON.stringify(
  {
    version: 1,
    hooks: {
      afterFileEdit: [{ command: "node scripts/my-own-hook.mjs" }],
    },
  },
  null,
  2,
)}\n`;

function installedJson(): string {
  return fs.readFileSync(installedHooksJson(workspace), "utf8");
}

function installedCommands(event: string): string[] {
  const config = JSON.parse(installedJson()) as {
    hooks: Record<string, { command: string }[]>;
  };
  return (config.hooks[event] ?? []).map((entry) => entry.command);
}

afterEach(() => {
  uninstallAllHookKits(workspace);
  fs.rmSync(installedHooksJson(workspace), { force: true });
});

afterAll(() => {
  fs.rmSync(sandbox, { recursive: true, force: true });
});

describe("hook kits", () => {
  it("installs into the sandbox tree, not live .cursor hooks", () => {
    expect(installedHooksJson(workspace)).toBe(
      path.join(sandbox, ".cursor", "hooks.json"),
    );
    expect(installedHookScript(workspace, "record-edit.mjs")).toBe(
      path.join(sandbox, ".cursor", "hooks", "record-edit.mjs"),
    );
  });

  it("installs the Cursor Hooks kit as staged and resets to an empty config", () => {
    installHookKit(workspace, "hooks");
    expect(installedJson()).toBe(
      fs.readFileSync(
        path.join(hookKitDir(workspace, "hooks"), "hooks.json"),
        "utf8",
      ),
    );
    for (const file of hookKits.hooks.scripts) {
      expect(fs.readFileSync(installedHookScript(workspace, file), "utf8")).toBe(
        fs.readFileSync(path.join(hookKitDir(workspace, "hooks"), file), "utf8"),
      );
    }

    uninstallHookKit(workspace, "hooks");
    expect(hookKitInstalled(workspace, "hooks")).toBe(false);
    expect(JSON.parse(installedJson())).toEqual({ version: 1, hooks: {} });
    for (const file of hookKits.hooks.scripts) {
      expect(fs.existsSync(installedHookScript(workspace, file))).toBe(false);
    }
  });

  it("adds the style hook on Setup and Reset restores hooks.json byte for byte", () => {
    fs.mkdirSync(path.dirname(installedHooksJson(workspace)), {
      recursive: true,
    });
    fs.writeFileSync(installedHooksJson(workspace), handWritten);
    installHookKit(workspace, "hooks");
    const before = installedJson();

    installHookKit(workspace, "agent-autopilot");
    installHookKit(workspace, "agent-autopilot");
    expect(installedCommands("afterFileEdit")).toEqual([
      "node scripts/my-own-hook.mjs",
      "node .cursor/hooks/record-edit.mjs",
      "node .cursor/hooks/format-edit.mjs",
    ]);
    expect(
      fs.existsSync(installedHookScript(workspace, "format-edit.mjs")),
    ).toBe(true);

    uninstallHookKit(workspace, "agent-autopilot");
    uninstallHookKit(workspace, "agent-autopilot");
    expect(installedJson()).toBe(before);
    expect(
      fs.existsSync(installedHookScript(workspace, "format-edit.mjs")),
    ).toBe(false);
    for (const file of hookKits.hooks.scripts) {
      expect(fs.existsSync(installedHookScript(workspace, file))).toBe(true);
    }
  });

  it("leaves the style hook in place when the Cursor Hooks kit installs and resets", () => {
    fs.mkdirSync(path.dirname(installedHooksJson(workspace)), {
      recursive: true,
    });
    fs.writeFileSync(installedHooksJson(workspace), handWritten);
    installHookKit(workspace, "agent-autopilot");
    const before = installedJson();

    installHookKit(workspace, "hooks");
    installHookKit(workspace, "hooks");
    expect(hookKitInstalled(workspace, "agent-autopilot")).toBe(true);
    uninstallHookKit(workspace, "hooks");
    uninstallHookKit(workspace, "hooks");

    expect(installedJson()).toBe(before);
    expect(
      fs.existsSync(installedHookScript(workspace, "format-edit.mjs")),
    ).toBe(true);
    for (const file of hookKits.hooks.scripts) {
      expect(fs.existsSync(installedHookScript(workspace, file))).toBe(false);
    }
  });
});
