export function hasFsErrorCode(error: unknown, code: string): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === code
  );
}

export function isMissingPath(error: unknown): boolean {
  return hasFsErrorCode(error, "ENOENT");
}
