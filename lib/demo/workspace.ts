import os from "node:os";
import path from "node:path";

declare const demoWorkspaceBrand: unique symbol;

export type DemoWorkspace = {
  readonly [demoWorkspaceBrand]: true;
};

type WorkspaceRoots = {
  kind: "live" | "sandbox";
  repo: string;
  tree: string;
};

const workspaceRoots = new WeakMap<DemoWorkspace, WorkspaceRoots>();

function createWorkspace(roots: WorkspaceRoots): DemoWorkspace {
  const token = Object.freeze({}) as DemoWorkspace;
  workspaceRoots.set(token, roots);
  return token;
}

function rootsOf(workspace: DemoWorkspace): WorkspaceRoots {
  const roots = workspaceRoots.get(workspace);
  if (!roots) {
    throw new Error("Invalid DemoWorkspace.");
  }
  return roots;
}

export function liveDemoWorkspace(): DemoWorkspace {
  const root = process.cwd();
  return createWorkspace({ kind: "live", repo: root, tree: root });
}

export function sandboxDemoWorkspace(tree: string): DemoWorkspace {
  const repo = process.cwd();
  const resolved = path.resolve(tree);
  const rel = path.relative(repo, resolved);
  if (rel === "" || (!rel.startsWith("..") && !path.isAbsolute(rel))) {
    throw new Error(
      `Sandbox workspace must sit outside the repository root: ${resolved}`,
    );
  }
  return createWorkspace({ kind: "sandbox", repo, tree: resolved });
}

export function isLiveWorkspace(workspace: DemoWorkspace): boolean {
  return rootsOf(workspace).kind === "live";
}

export function inTree(workspace: DemoWorkspace, relativePath: string): string {
  return path.join(rootsOf(workspace).tree, relativePath);
}

export function inRepo(workspace: DemoWorkspace, relativePath: string): string {
  return path.join(rootsOf(workspace).repo, relativePath);
}

export function repoRoot(workspace: DemoWorkspace): string {
  return rootsOf(workspace).repo;
}

export function treeRelative(
  workspace: DemoWorkspace,
  absolutePath: string,
): string {
  return path.relative(rootsOf(workspace).tree, absolutePath);
}

export function workspaceLockPath(workspace: DemoWorkspace): string {
  const roots = rootsOf(workspace);
  return roots.kind === "live"
    ? path.join(os.tmpdir(), "marsbank-agent-guardrails.lock")
    : path.join(roots.tree, ".agent-guardrails.lock");
}
