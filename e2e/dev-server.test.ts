// @vitest-environment node
import { EventEmitter } from "node:events";
import {
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, describe, expect, it, vi } from "vitest";
import type * as DevServerModule from "./dev-server.mjs";

const repoRoot = resolve(".");
const e2eDir = join(repoRoot, "e2e");
const devServerFile = join(e2eDir, "dev-server.mjs");

const LOCAL_LIFECYCLE_DECL =
  /\b(?:(?:async\s+)?function\s+(restoreTracked|waitForLogin|stop)\b|(?:const|let|var)\s+(restoreTracked|waitForLogin|stop)\s*=)/g;
const SHARED_HELPER_IMPORT =
  /from\s+["']\.\/dev-server\.mjs["']/;

function findDevServerLifecycleViolations(
  relPath: string,
  source: string,
): string[] {
  const violations: string[] = [];

  for (const match of source.matchAll(LOCAL_LIFECYCLE_DECL)) {
    const symbol = match[1] ?? match[2] ?? "unknown";
    violations.push(
      `${relPath}: defines local dev-server lifecycle helper "${symbol}" instead of using ./dev-server.mjs`,
    );
  }

  if (/\btrackedWhileDev\b|\bMARSBANK_NEXT_DIST_DIR\b/.test(source)) {
    violations.push(
      `${relPath}: inlines Next dev tracked-file or distDir plumbing instead of using ./dev-server.mjs`,
    );
  }

  if (/\bspawn\s*\(/.test(source) && /\bnext\b/i.test(source)) {
    violations.push(
      `${relPath}: spawns Next directly instead of calling startDevServer() from ./dev-server.mjs`,
    );
  }

  if (
    /from\s+["']playwright["']/.test(source) &&
    !SHARED_HELPER_IMPORT.test(source)
  ) {
    violations.push(
      `${relPath}: Playwright spec must import the shared server helper from ./dev-server.mjs`,
    );
  }

  return violations;
}

async function loadDevServer(): Promise<typeof DevServerModule> {
  const moduleUrl = pathToFileURL(devServerFile).href;
  return (await import(/* @vite-ignore */ moduleUrl)) as typeof DevServerModule;
}

const tempDirs: string[] = [];

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

describe("e2e dev-server lifecycle guard", () => {
  it("flags duplicated Next dev server lifecycle boilerplate and allows clean specs", () => {
    const cleanSpec = `
      import { chromium } from "playwright";
      import { startDevServer } from "./dev-server.mjs";
      const server = startDevServer({ port: 4175 });
      await server.waitForLogin();
      server.stop();
    `;
    expect(
      findDevServerLifecycleViolations("e2e/clean.mjs", cleanSpec),
    ).toEqual([]);

    const duplicatedSpec = `
      import { spawn } from "node:child_process";
      import { chromium } from "playwright";
      const trackedWhileDev = ["next-env.d.ts", "tsconfig.json"];
      function restoreTracked() {}
      async function waitForLogin(child) {}
      function stop(child) {}
      const child = spawn(process.execPath, ["next", "dev"], {
        env: { MARSBANK_NEXT_DIST_DIR: ".next-e2e" },
      });
    `;
    const violations = findDevServerLifecycleViolations(
      "e2e/duplicated.mjs",
      duplicatedSpec,
    );
    expect(violations).toHaveLength(6);
    expect(violations.join("\n")).toContain('helper "restoreTracked"');
    expect(violations.join("\n")).toContain('helper "waitForLogin"');
    expect(violations.join("\n")).toContain('helper "stop"');
    expect(violations.join("\n")).toContain("tracked-file or distDir plumbing");
    expect(violations.join("\n")).toContain("spawns Next directly");
    expect(violations.join("\n")).toContain("./dev-server.mjs");
  });

  it("requires all e2e/*.mjs specs to share e2e/dev-server.mjs without duplicating lifecycle boilerplate", () => {
    const specs = readdirSync(e2eDir, { withFileTypes: true })
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name.endsWith(".mjs") &&
          entry.name !== "dev-server.mjs",
      )
      .map((entry) => `e2e/${entry.name}`)
      .sort();

    expect(specs).toContain("e2e/sign-in.mjs");
    expect(specs).toContain("e2e/incoming-bell.mjs");

    const violations = specs.flatMap((relPath) =>
      findDevServerLifecycleViolations(
        relPath,
        readFileSync(join(repoRoot, relPath), "utf8"),
      ),
    );
    expect(violations).toEqual([]);
    expect(
      existsSync(devServerFile),
      "shared e2e/dev-server.mjs module must exist",
    ).toBe(true);
  });
});

describe("e2e/dev-server.mjs helpers", () => {
  it("caps collected log output at MAX_LOG_CHARS by keeping the latest TRIMMED_LOG_CHARS", async () => {
    const { appendLog, MAX_LOG_CHARS, TRIMMED_LOG_CHARS } =
      await loadDevServer();

    const under = appendLog("hello ", Buffer.from("world"));
    expect(under).toBe("hello world");

    const overflow = appendLog("a".repeat(MAX_LOG_CHARS - 2), "bcde");
    expect(overflow).toHaveLength(TRIMMED_LOG_CHARS);
    expect(overflow.endsWith("bcde")).toBe(true);
  });

  it("snapshots and restores tracked files after Next dev mutates them", async () => {
    const { createTrackedSnapshot } = await loadDevServer();

    const dir = mkdtempSync(join(tmpdir(), "marsbank-e2e-snapshot-"));
    tempDirs.push(dir);
    writeFileSync(join(dir, "next-env.d.ts"), "// original next-env\n");
    writeFileSync(join(dir, "tsconfig.json"), '{"original":true}\n');

    const restore = createTrackedSnapshot(dir, [
      "next-env.d.ts",
      "tsconfig.json",
    ]);

    writeFileSync(join(dir, "next-env.d.ts"), "// mutated by next dev\n");
    writeFileSync(join(dir, "tsconfig.json"), '{"mutated":true}\n');

    restore();

    expect(readFileSync(join(dir, "next-env.d.ts"), "utf8")).toBe(
      "// original next-env\n",
    );
    expect(readFileSync(join(dir, "tsconfig.json"), "utf8")).toBe(
      '{"original":true}\n',
    );
  });

  it("polls /login until HTTP 200, fails fast on early exit, and times out cleanly", async () => {
    const { waitForLogin } = await loadDevServer();

    let attempts = 0;
    const sleepImpl = vi.fn<(ms: number) => Promise<void>>(async () => {});
    let tick = 0;
    const now = () => tick;

    await waitForLogin(
      { exitCode: null },
      "http://127.0.0.1:4173",
      {
        timeoutMs: 5_000,
        pollIntervalMs: 100,
        sleepImpl: async (ms) => {
          tick += ms;
          await sleepImpl(ms);
        },
        now,
        fetchImpl: async () => {
          attempts += 1;
          if (attempts === 1) throw new Error("ECONNREFUSED");
          if (attempts === 2) return { status: 503 };
          return { status: 200 };
        },
      },
    );
    expect(attempts).toBe(3);
    expect(sleepImpl).toHaveBeenCalledTimes(2);

    await expect(
      waitForLogin({ exitCode: 1 }, "http://127.0.0.1:4173", {
        timeoutMs: 1_000,
      }),
    ).rejects.toThrow("Next exited (1) before /login was ready");

    await expect(
      waitForLogin(
        { exitCode: null, signalCode: "SIGKILL" },
        "http://127.0.0.1:4173",
        { timeoutMs: 1_000 },
      ),
    ).rejects.toThrow("Next exited (SIGKILL) before /login was ready");

    let timeoutTick = 0;
    await expect(
      waitForLogin({ exitCode: null }, "http://127.0.0.1:4173", {
        timeoutMs: 250,
        pollIntervalMs: 100,
        now: () => timeoutTick,
        sleepImpl: async (ms) => {
          timeoutTick += ms;
        },
        fetchImpl: async () => ({ status: 502 }),
      }),
    ).rejects.toThrow(
      "Timed out waiting for http://127.0.0.1:4173/login. Last: HTTP 502",
    );
  });

  it("stops the detached process group with SIGTERM and falls back to child.kill", async () => {
    const { stopProcess } = await loadDevServer();

    const killGroup = vi.fn();
    const childKill = vi.fn(() => true);
    stopProcess({ pid: 9001, exitCode: null, kill: childKill }, killGroup);
    expect(killGroup).toHaveBeenCalledWith(-9001, "SIGTERM");
    expect(childKill).not.toHaveBeenCalled();

    const failingKillGroup = vi.fn(() => {
      throw new Error("ESRCH");
    });
    const fallbackKill = vi.fn(() => true);
    stopProcess(
      { pid: 9002, exitCode: null, kill: fallbackKill },
      failingKillGroup,
    );
    expect(failingKillGroup).toHaveBeenCalledWith(-9002, "SIGTERM");
    expect(fallbackKill).toHaveBeenCalledWith("SIGTERM");

    const skippedKillGroup = vi.fn();
    const skippedChildKill = vi.fn(() => true);
    stopProcess(
      { pid: 9003, exitCode: 0, kill: skippedChildKill },
      skippedKillGroup,
    );
    stopProcess(
      {
        pid: 9004,
        exitCode: null,
        signalCode: "SIGTERM",
        kill: skippedChildKill,
      },
      skippedKillGroup,
    );
    stopProcess(
      { pid: undefined, exitCode: null, kill: skippedChildKill },
      skippedKillGroup,
    );
    expect(skippedKillGroup).not.toHaveBeenCalled();
    expect(skippedChildKill).not.toHaveBeenCalled();
  });

  it("handles signal-exited children and awaits bounded SIGKILL escalation in terminateProcess", async () => {
    const { terminateProcess } = await loadDevServer();

    const makeFakeChild = (overrides?: {
      pid?: number;
      exitCode?: number | null;
      signalCode?: NodeJS.Signals | null;
    }) => {
      const emitter = new EventEmitter();
      return Object.assign(emitter, {
        pid: overrides?.pid ?? 9100,
        exitCode: overrides?.exitCode ?? null,
        signalCode: overrides?.signalCode ?? null,
        kill: vi.fn(() => true),
      });
    };

    const alreadySignaled = makeFakeChild({
      pid: 9101,
      exitCode: null,
      signalCode: "SIGTERM",
    });
    const signaledKill = vi.fn();
    await terminateProcess(alreadySignaled, {
      killProcess: signaledKill,
      termTimeoutMs: 50,
      killTimeoutMs: 50,
    });
    expect(signaledKill).not.toHaveBeenCalled();
    expect(alreadySignaled.listenerCount("exit")).toBe(0);

    const graceful = makeFakeChild({ pid: 9102 });
    const gracefulSignals: NodeJS.Signals[] = [];
    await terminateProcess(graceful, {
      killProcess: (_pid, signal) => {
        if (signal) gracefulSignals.push(signal);
        queueMicrotask(() => {
          graceful.signalCode = "SIGTERM";
          graceful.emit("exit");
        });
      },
      termTimeoutMs: 100,
      killTimeoutMs: 100,
    });
    expect(gracefulSignals).toEqual(["SIGTERM"]);

    const stubborn = makeFakeChild({ pid: 9103 });
    const events: string[] = [];
    await terminateProcess(stubborn, {
      killProcess: (_pid, signal) => {
        events.push(`signal:${signal}`);
        if (signal === "SIGKILL") {
          setTimeout(() => {
            stubborn.signalCode = "SIGKILL";
            events.push("exited-after-sigkill");
            stubborn.emit("exit");
          }, 15);
        }
      },
      termTimeoutMs: 20,
      killTimeoutMs: 200,
    });
    events.push("after-terminate");
    expect(events).toEqual([
      "signal:SIGTERM",
      "signal:SIGKILL",
      "exited-after-sigkill",
      "after-terminate",
    ]);

    const unresponsive = makeFakeChild({ pid: 9104 });
    const unresponsiveSignals: NodeJS.Signals[] = [];
    await terminateProcess(unresponsive, {
      killProcess: (_pid, signal) => {
        if (signal) unresponsiveSignals.push(signal);
      },
      termTimeoutMs: 15,
      killTimeoutMs: 15,
    });
    expect(unresponsiveSignals).toEqual(["SIGTERM", "SIGKILL"]);
    expect(unresponsive.listenerCount("exit")).toBe(0);
  });
});
