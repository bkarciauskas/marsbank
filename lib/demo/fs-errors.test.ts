// @vitest-environment node
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hasFsErrorCode, isMissingPath } from "./fs-errors";

describe("fs-errors", () => {
  it("detects real Node ENOENT errors and ENOENT-shaped objects", () => {
    const missingFile = path.join(
      os.tmpdir(),
      `marsbank-missing-${process.pid}-${Date.now()}.txt`,
    );
    let caught: unknown;
    try {
      fs.readFileSync(missingFile, "utf8");
    } catch (error) {
      caught = error;
    }

    expect(isMissingPath(caught)).toBe(true);
    expect(isMissingPath({ code: "ENOENT" })).toBe(true);
    expect(hasFsErrorCode(caught, "ENOENT")).toBe(true);
    expect(hasFsErrorCode(caught, "EEXIST")).toBe(false);
  });

  it("rejects non-ENOENT error codes and non-object values", () => {
    expect(isMissingPath({ code: "EEXIST" })).toBe(false);
    expect(isMissingPath({ code: "EACCES" })).toBe(false);
    expect(isMissingPath({ code: 2 })).toBe(false);
    expect(isMissingPath(new Error("ENOENT"))).toBe(false);
    expect(isMissingPath(null)).toBe(false);
    expect(isMissingPath(undefined)).toBe(false);
    expect(isMissingPath("ENOENT")).toBe(false);
    expect(isMissingPath(0)).toBe(false);
    expect(isMissingPath({})).toBe(false);
  });

  it("matches arbitrary filesystem error codes via hasFsErrorCode", () => {
    expect(hasFsErrorCode({ code: "EEXIST" }, "EEXIST")).toBe(true);
    expect(hasFsErrorCode({ code: "EEXIST" }, "ENOENT")).toBe(false);
    expect(hasFsErrorCode(new Error("EEXIST"), "EEXIST")).toBe(false);
    expect(hasFsErrorCode(null, "EEXIST")).toBe(false);
  });
});
