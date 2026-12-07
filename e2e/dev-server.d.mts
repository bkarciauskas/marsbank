import type { ChildProcess } from "node:child_process";

export const repoRoot: string;
export const DEFAULT_HOST: string;
export const DEFAULT_DIST_DIR: string;
export const TRACKED_WHILE_DEV: readonly string[];
export const MAX_LOG_CHARS: number;
export const TRIMMED_LOG_CHARS: number;

export interface WaitForLoginOptions {
  timeoutMs?: number;
  pollIntervalMs?: number;
  fetchImpl?: (url: string) => Promise<{ status: number }>;
  sleepImpl?: (ms: number) => Promise<void>;
  now?: () => number;
}

export interface ProcessHandle {
  pid?: number;
  exitCode: number | null;
  signalCode?: NodeJS.Signals | null;
  kill: (signal?: NodeJS.Signals) => boolean;
}

export interface TerminableProcessHandle extends ProcessHandle {
  once: (event: "exit", listener: () => void) => unknown;
  off?: (event: "exit", listener: () => void) => unknown;
}

export interface TerminateProcessOptions {
  killProcess?: (pid: number, signal?: NodeJS.Signals) => boolean | void;
  termTimeoutMs?: number;
  killTimeoutMs?: number;
}

export interface StartDevServerOptions {
  port: number;
  host?: string;
  distDir?: string;
  rootDir?: string;
}

export interface DevServerHandle {
  baseUrl: string;
  host: string;
  port: number;
  child: ChildProcess;
  waitForLogin: (options?: WaitForLoginOptions) => Promise<void>;
  recentLog: (chars?: number) => string;
  stop: () => Promise<void>;
}

export function sleep(ms: number): Promise<void>;
export function appendLog(current: string, chunk: string | Uint8Array): string;
export function createTrackedSnapshot(
  rootDir?: string,
  files?: readonly string[],
): () => void;
export function childHasExited(
  child: Pick<ProcessHandle, "exitCode" | "signalCode">,
): boolean;
export function waitForLogin(
  child: Pick<ProcessHandle, "exitCode" | "signalCode">,
  baseUrl: string,
  options?: WaitForLoginOptions,
): Promise<void>;
export function stopProcess(
  child: ProcessHandle,
  killProcess?: (pid: number, signal?: NodeJS.Signals) => boolean | void,
  signal?: NodeJS.Signals,
): void;
export function terminateProcess(
  child: TerminableProcessHandle,
  options?: TerminateProcessOptions,
): Promise<void>;
export function startDevServer(options: StartDevServerOptions): DevServerHandle;
