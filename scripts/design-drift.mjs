#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const OPEN_STATUSES = new Set(["missing-in-figma", "proposed"]);

/** @param {string} dir @param {(file: string) => boolean} keep @returns {string[]} */
function walk(dir, keep) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return walk(path, keep);
    return keep(path) ? [path] : [];
  });
}

/** @param {string} pageFile repo-relative path such as app/banking/page.tsx */
export function routeFromPageFile(pageFile) {
  const segments = pageFile.split(/[\\/]/).slice(1, -1);
  return `/${segments.filter((segment) => !/^\(.*\)$/.test(segment)).join("/")}`;
}

/** @param {string} css */
export function customPropertiesFromCss(css) {
  const names = new Set();
  for (const match of css.matchAll(/^\s*(--[a-z0-9-]+)\s*:/gim)) {
    names.add(match[1]);
  }
  return [...names].sort();
}

/** @param {string} repoRoot */
export function collectInventory(repoRoot) {
  const toRepoPath = (/** @type {string} */ path) =>
    relative(repoRoot, path).split(sep).join("/");
  const routes = walk(join(repoRoot, "app"), (path) => /[\\/]page\.tsx$/.test(path))
    .map((path) => routeFromPageFile(toRepoPath(path)))
    .sort();
  const components = walk(
    join(repoRoot, "components"),
    (path) => path.endsWith(".tsx") && !/\.(test|spec)\.tsx$/.test(path),
  )
    .map(toRepoPath)
    .sort();
  const tokens = customPropertiesFromCss(
    readFileSync(join(repoRoot, "app", "globals.css"), "utf8"),
  );
  return { routes, components, tokens };
}

/**
 * @param {{ routes: string[], components: string[], tokens: string[] }} inventory
 * @param {{ routes?: Record<string, object>, components?: Record<string, object>, elements?: Record<string, { status?: string, source?: string, note?: string }>, tokens?: Record<string, object> }} manifest
 * @param {{ changedFiles?: string[] }} [options]
 */
export function compareInventory(inventory, manifest, options = {}) {
  const diff = (/** @type {string[]} */ actual, /** @type {Record<string, object>} */ mapped = {}) => ({
    unmapped: actual.filter((key) => !(key in mapped)),
    stale: Object.keys(mapped).filter((key) => !actual.includes(key)),
  });
  const routes = diff(inventory.routes, manifest.routes);
  const components = diff(inventory.components, manifest.components);
  const tokens = diff(inventory.tokens, manifest.tokens);
  const open = Object.entries(manifest.elements ?? {})
    .filter(([, entry]) => OPEN_STATUSES.has(entry.status ?? ""))
    .map(([key, entry]) => ({
      key,
      status: entry.status ?? "",
      source: entry.source ?? "",
      note: entry.note ?? "",
    }));

  const changed = options.changedFiles;
  const touches = (/** @type {string} */ file) => !changed || changed.includes(file);
  const routeTouched = (/** @type {string} */ route) =>
    !changed ||
    changed.some(
      (file) => /[\\/]page\.tsx$/.test(file) && routeFromPageFile(file) === route,
    );

  const report = {
    unmappedRoutes: routes.unmapped.filter(routeTouched),
    unmappedComponents: components.unmapped.filter(touches),
    unmappedTokens: changed && !changed.includes("app/globals.css") ? [] : tokens.unmapped,
    staleRoutes: routes.stale,
    staleComponents: components.stale,
    staleTokens: tokens.stale,
    openElements: changed ? open.filter((entry) => touches(entry.source)) : open,
  };
  const drift =
    report.unmappedRoutes.length +
    report.unmappedComponents.length +
    report.unmappedTokens.length +
    report.staleRoutes.length +
    report.staleComponents.length +
    report.staleTokens.length;
  return { ...report, drift, open: report.openElements.length };
}

/** @param {ReturnType<typeof compareInventory>} report */
export function renderMarkdown(report) {
  const section = (/** @type {string} */ title, /** @type {string[]} */ items) =>
    items.length ? [`**${title}**`, ...items.map((item) => `- \`${item}\``), ""] : [];
  const lines = [
    "## Design drift",
    "",
    report.drift === 0 && report.open === 0
      ? "Every route, component file, and token is mapped in `design/figma-map.json`."
      : `${report.drift} unmapped or stale entries, ${report.open} open Figma gaps. Add entries to \`design/figma-map.json\`; the design-sync skill adds missing UI to Figma.`,
    "",
    ...section("Routes with no Figma screen", report.unmappedRoutes),
    ...section("Component files with no Figma node", report.unmappedComponents),
    ...section("CSS custom properties with no Figma variable", report.unmappedTokens),
    ...section("Manifest routes that no longer exist", report.staleRoutes),
    ...section("Manifest component files that no longer exist", report.staleComponents),
    ...section("Manifest tokens no longer in app/globals.css", report.staleTokens),
    ...section(
      "Known code UI not yet in the Figma library",
      report.openElements.map((entry) => `${entry.key} (${entry.status}, ${entry.source})`),
    ),
  ];
  return `${lines.join("\n").trimEnd()}\n`;
}

/** @param {string} repoRoot @param {string} base */
function changedFilesSince(repoRoot, base) {
  return execFileSync("git", ["diff", "--name-only", `${base}...HEAD`], {
    cwd: repoRoot,
    encoding: "utf8",
  })
    .split("\n")
    .filter(Boolean);
}

/** @param {string[]} argv */
function main(argv) {
  const repoRoot = resolve(fileURLToPath(new URL("..", import.meta.url)));
  const flag = (/** @type {string} */ name) => argv.includes(name);
  const baseIndex = argv.indexOf("--base");
  const base = baseIndex === -1 ? undefined : argv[baseIndex + 1];

  const manifest = JSON.parse(readFileSync(join(repoRoot, "design", "figma-map.json"), "utf8"));
  const report = compareInventory(collectInventory(repoRoot), manifest, {
    changedFiles: base ? changedFilesSince(repoRoot, base) : undefined,
  });

  if (flag("--json")) {
    process.stdout.write(`${JSON.stringify({ base: base ?? null, ...report }, null, 2)}\n`);
  } else {
    process.stdout.write(renderMarkdown(report));
  }
  if (process.env.GITHUB_STEP_SUMMARY && !base) {
    appendFileSync(process.env.GITHUB_STEP_SUMMARY, renderMarkdown(report));
  }
  if (flag("--strict") && report.drift > 0) process.exitCode = 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2));
}
