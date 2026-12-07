import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const repoRoot = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_HOST = "127.0.0.1";
export const DEFAULT_DIST_DIR = ".next-e2e";
export const TRACKED_WHILE_DEV = ["next-env.d.ts", "tsconfig.json"];
export const MAX_LOG_CHARS = 80_000;
export const TRIMMED_LOG_CHARS = 40_000;

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function appendLog(current, chunk) {
  const next = current + chunk.toString();
  return next.length > MAX_LOG_CHARS ? next.slice(-TRIMMED_LOG_CHARS) : next;
}

export function createTrackedSnapshot(
  rootDir = repoRoot,
  files = TRACKED_WHILE_DEV,
) {
  const snapshots = new Map(
    files.map((file) => [file, readFileSync(join(rootDir, file))]),
  );

  return function restoreTracked() {
    for (const [file, contents] of snapshots) {
      writeFileSync(join(rootDir, file), contents);
    }
  };
}

export function childHasExited(child) {
  return child.exitCode !== null || child.signalCode != null;
}

export async function waitForLogin(
  child,
  baseUrl,
  {
    timeoutMs = 120_000,
    pollIntervalMs = 400,
    fetchImpl = fetch,
    sleepImpl = sleep,
    now = Date.now,
  } = {},
) {
  const deadline = now() + timeoutMs;
  let last = "no response yet";
  while (now() < deadline) {
    if (childHasExited(child)) {
      const status = child.exitCode ?? child.signalCode;
      throw new Error(
        `Next exited (${status}) before /login was ready. Last: ${last}`,
      );
    }
    try {
      const response = await fetchImpl(`${baseUrl}/login`);
      if (response.status === 200) return;
      last = `HTTP ${response.status}`;
    } catch (error) {
      last = error instanceof Error ? error.message : String(error);
    }
    await sleepImpl(pollIntervalMs);
  }
  throw new Error(`Timed out waiting for ${baseUrl}/login. Last: ${last}`);
}

export function stopProcess(
  child,
  killProcess = process.kill.bind(process),
  signal = "SIGTERM",
) {
  if (!child.pid || childHasExited(child)) return;
  try {
    killProcess(-child.pid, signal);
  } catch {
    child.kill(signal);
  }
}

function waitForChildExit(child, timeoutMs) {
  if (childHasExited(child)) return Promise.resolve();
  return new Promise((resolve) => {
    const onExit = () => {
      clearTimeout(timer);
      resolve();
    };
    const timer = setTimeout(() => {
      child.off?.("exit", onExit);
      resolve();
    }, timeoutMs);
    child.once("exit", onExit);
  });
}

export async function terminateProcess(
  child,
  {
    killProcess = process.kill.bind(process),
    termTimeoutMs = 5_000,
    killTimeoutMs = 2_000,
  } = {},
) {
  if (!child.pid || childHasExited(child)) return;
  const termWait = waitForChildExit(child, termTimeoutMs);
  stopProcess(child, killProcess, "SIGTERM");
  await termWait;
  if (childHasExited(child)) return;
  const killWait = waitForChildExit(child, killTimeoutMs);
  stopProcess(child, killProcess, "SIGKILL");
  await killWait;
}

export function startDevServer({
  port,
  host = DEFAULT_HOST,
  distDir = DEFAULT_DIST_DIR,
  rootDir = repoRoot,
}) {
  const restoreTracked = createTrackedSnapshot(rootDir);
  const baseUrl = `http://${host}:${port}`;
  const nextBin = join(rootDir, "node_modules", "next", "dist", "bin", "next");
  const child = spawn(
    process.execPath,
    [nextBin, "dev", "--hostname", host, "--port", String(port)],
    {
      cwd: rootDir,
      env: {
        ...process.env,
        PATH: `${dirname(process.execPath)}${delimiter}${process.env.PATH ?? ""}`,
        NEXT_TELEMETRY_DISABLED: "1",
        MARSBANK_NEXT_DIST_DIR: distDir,
      },
      stdio: ["ignore", "pipe", "pipe"],
      detached: true,
    },
  );

  let log = "";
  const collect = (chunk) => {
    log = appendLog(log, chunk);
  };
  child.stdout?.on("data", collect);
  child.stderr?.on("data", collect);

  let stopped = false;
  async function stop() {
    if (stopped) return;
    stopped = true;
    await terminateProcess(child);
    restoreTracked();
  }

  return {
    baseUrl,
    host,
    port,
    child,
    waitForLogin: (options) => waitForLogin(child, baseUrl, options),
    recentLog: (chars = 4000) => log.slice(-chars),
    stop,
  };
}
