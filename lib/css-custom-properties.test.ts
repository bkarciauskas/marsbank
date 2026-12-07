// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = resolve(".");
const SKIPPED_DIRS = new Set(["node_modules", "coverage", "dist", "build"]);

interface CustomPropertyDecl {
  name: string;
  value: string;
  line: number;
  refs: string[];
}

function stripCssComments(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, (match) =>
    match.replace(/[^\n]/g, " "),
  );
}

function extractVarRefs(value: string): string[] {
  const refs: string[] = [];
  for (const match of value.matchAll(/\bvar\(\s*(--[A-Za-z0-9_-]+)/g)) {
    const ref = match[1];
    if (ref) refs.push(ref);
  }
  return refs;
}

function lineAt(source: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index; i += 1) {
    if (source.charCodeAt(i) === 10) line += 1;
  }
  return line;
}

function parseDeclarationBlocks(source: string): CustomPropertyDecl[][] {
  const cleaned = stripCssComments(source);
  const blocks: CustomPropertyDecl[][] = [];
  const stack: Array<{ start: number; decls: CustomPropertyDecl[] }> = [];

  const flushChunk = (
    chunkStart: number,
    chunkEnd: number,
    target: CustomPropertyDecl[],
  ) => {
    const raw = cleaned.slice(chunkStart, chunkEnd);
    const match = /^\s*(--[A-Za-z0-9_-]+)\s*:\s*([\s\S]+?)\s*$/.exec(raw);
    if (!match) return;
    const name = match[1];
    const value = match[2];
    if (!name || !value) return;
    const nameOffset = raw.indexOf(name);
    target.push({
      name,
      value,
      line: lineAt(cleaned, chunkStart + Math.max(0, nameOffset)),
      refs: extractVarRefs(value),
    });
  };

  let quote: string | null = null;
  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    if (quote) {
      if (ch === "\\") {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }

    if (ch === '"' || ch === "'") {
      quote = ch;
      continue;
    }

    if (ch === "{") {
      stack.push({ start: i + 1, decls: [] });
      continue;
    }

    if (ch === ";") {
      const top = stack.at(-1);
      if (top) {
        flushChunk(top.start, i, top.decls);
        top.start = i + 1;
      }
      continue;
    }

    if (ch === "}") {
      const finished = stack.pop();
      if (finished) {
        flushChunk(finished.start, i, finished.decls);
        if (finished.decls.length > 0) blocks.push(finished.decls);
      }
      const parent = stack.at(-1);
      if (parent) parent.start = i + 1;
    }
  }

  return blocks;
}

export function findSelfReferentialCustomProperties(
  relPath: string,
  source: string,
): string[] {
  const violations: string[] = [];

  for (const decls of parseDeclarationBlocks(source)) {
    const effective = new Map<string, CustomPropertyDecl>();

    for (const decl of decls) {
      effective.set(decl.name, decl);
      if (decl.refs.includes(decl.name)) {
        violations.push(
          `${relPath}:${decl.line}: ${decl.name}: ${decl.value} references itself`,
        );
      }
    }

    const state = new Map<string, "visiting" | "done">();
    const path: string[] = [];

    const visit = (name: string) => {
      state.set(name, "visiting");
      path.push(name);
      const decl = effective.get(name);
      if (decl) {
        for (const ref of decl.refs) {
          if (ref === name || !effective.has(ref)) continue;
          const refState = state.get(ref);
          if (refState === "visiting") {
            const cycleStart = path.indexOf(ref);
            const cycle = [...path.slice(cycleStart), ref];
            violations.push(
              `${relPath}:${decl.line}: cyclic custom property chain ${cycle.join(" -> ")}`,
            );
          } else if (!refState) {
            visit(ref);
          }
        }
      }
      path.pop();
      state.set(name, "done");
    };

    for (const name of effective.keys()) {
      if (!state.has(name)) visit(name);
    }
  }

  return violations;
}

function collectStylesheets(dir: string): string[] {
  const files: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (entry.name.startsWith(".") || SKIPPED_DIRS.has(entry.name)) continue;
      files.push(...collectStylesheets(join(dir, entry.name)));
    } else if (entry.isFile() && entry.name.endsWith(".css")) {
      files.push(relative(repoRoot, join(dir, entry.name)).split(sep).join("/"));
    }
  }
  return files.sort();
}

describe("CSS custom properties", () => {
  it("flags direct and cyclic self-references while allowing valid var() chains and comments", () => {
    const sample = `
:root {
  /* --ignored: var(--ignored); */
  --nav-rule: var(--nav-rule);
  --wash: var(--wash, #182126);
  --body-font: Saira, sans-serif;
  --desk-font: "Hanken Grotesk", var(--body-font);
  --alpha: var(--beta);
  --beta: var(--alpha);
}
`;
    const violations = findSelfReferentialCustomProperties("sample.css", sample);
    expect(violations).toEqual([
      "sample.css:4: --nav-rule: var(--nav-rule) references itself",
      "sample.css:5: --wash: var(--wash, #182126) references itself",
      "sample.css:9: cyclic custom property chain --alpha -> --beta -> --alpha",
    ]);
  });

  it("bans self-referential CSS custom properties across all stylesheets", () => {
    const stylesheets = collectStylesheets(repoRoot);
    expect(stylesheets).toContain("app/globals.css");

    const violations = stylesheets.flatMap((relPath) =>
      findSelfReferentialCustomProperties(
        relPath,
        readFileSync(join(repoRoot, relPath), "utf8"),
      ),
    );
    expect(violations).toEqual([]);
  });

  it("overrides inherited dark --wash and --rule-soft tokens inside .banking-shell", () => {
    const globals = readFileSync(join(repoRoot, "app", "globals.css"), "utf8");
    const shellBlocks = [
      ...globals.matchAll(/^\.banking-shell\s*\{([^}]*)\}/gm),
    ].map((match) => match[1] ?? "");
    const combined = shellBlocks.join("\n");

    expect(combined).toMatch(/--wash\s*:\s*#f7f8f9\b/i);
    expect(combined).toMatch(/--rule-soft\s*:\s*#e3e5e4\b/i);
  });
});
