// @vitest-environment node
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { describe, expect, it } from "vitest";

const repoRoot = resolve(".");
const CANONICAL_FS_ERRORS_MODULE = "lib/demo/fs-errors.ts";

function walkFiles(dir: string, keep: (file: string) => boolean): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) return walkFiles(full, keep);
    return keep(full) ? [full] : [];
  });
}

function toRepoPath(fullPath: string): string {
  return relative(repoRoot, fullPath).split(sep).join("/");
}

function lineNumberAt(source: string, index: number): number {
  return source.slice(0, index).split("\n").length;
}

const DUPLICATE_ENOENT_PATTERNS: ReadonlyArray<{
  pattern: RegExp;
  message: string;
}> = [
  {
    pattern: /(?:[!=]==?\s*["']ENOENT["']|["']ENOENT["']\s*[!=]==?)/g,
    message:
      'inline ENOENT comparison — import isMissingPath() from "@/lib/demo/fs-errors"',
  },
  {
    pattern: /\bhasFsErrorCode\s*\([^,)]+,\s*["']ENOENT["']\s*\)/g,
    message:
      'use isMissingPath() instead of hasFsErrorCode(..., "ENOENT")',
  },
  {
    pattern:
      /\b(?:function\s+isMissingPath|(?:const|let|var)\s+isMissingPath\s*=)/g,
    message:
      'duplicate isMissingPath helper — import from "@/lib/demo/fs-errors"',
  },
  {
    pattern:
      /\b(?:function\s+hasFsErrorCode|(?:const|let|var)\s+hasFsErrorCode\s*=)/g,
    message:
      'duplicate hasFsErrorCode helper — import from "@/lib/demo/fs-errors"',
  },
];

function findDuplicateEnoentViolations(
  relPath: string,
  source: string,
): string[] {
  const violations: string[] = [];
  for (const { pattern, message } of DUPLICATE_ENOENT_PATTERNS) {
    for (const match of source.matchAll(pattern)) {
      const line = lineNumberAt(source, match.index ?? 0);
      violations.push(`${relPath}:${line}: ${message}`);
    }
  }
  return violations.sort();
}

describe("no duplicated ENOENT error-code helpers", () => {
  it("flags inline ENOENT checks and local helpers while allowing canonical imports", () => {
    expect(
      findDuplicateEnoentViolations(
        "lib/demo/example.ts",
        `function isMissingPath(err: unknown) {\n  return err !== null && typeof err === "object" && "code" in err && err.code === "ENOENT";\n}`,
      ),
    ).toEqual([
      'lib/demo/example.ts:1: duplicate isMissingPath helper — import from "@/lib/demo/fs-errors"',
      'lib/demo/example.ts:2: inline ENOENT comparison — import isMissingPath() from "@/lib/demo/fs-errors"',
    ]);

    expect(
      findDuplicateEnoentViolations(
        "lib/demo/example.ts",
        `if (hasFsErrorCode(error, "ENOENT")) return [];`,
      ),
    ).toEqual([
      'lib/demo/example.ts:1: use isMissingPath() instead of hasFsErrorCode(..., "ENOENT")',
    ]);

    expect(
      findDuplicateEnoentViolations(
        "lib/demo/example.ts",
        `import { isMissingPath } from "./fs-errors";\nif (isMissingPath(error)) return [];`,
      ),
    ).toEqual([]);
  });

  it("keeps ENOENT error-code handling centralized in lib/demo/fs-errors.ts", () => {
    const productionFiles = ["app", "components", "lib"]
      .flatMap((dir) =>
        walkFiles(
          join(repoRoot, dir),
          (file) =>
            /\.(?:ts|tsx)$/.test(file) && !/\.test\.(?:ts|tsx)$/.test(file),
        ),
      )
      .map(toRepoPath)
      .filter((relPath) => relPath !== CANONICAL_FS_ERRORS_MODULE)
      .sort();

    expect(productionFiles.length).toBeGreaterThan(0);

    const violations = productionFiles.flatMap((relPath) =>
      findDuplicateEnoentViolations(
        relPath,
        readFileSync(join(repoRoot, relPath), "utf8"),
      ),
    );
    expect(violations).toEqual([]);
  });
});
