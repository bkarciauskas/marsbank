export interface DesignInventory {
  routes: string[];
  components: string[];
  tokens: string[];
}

export interface DesignManifest {
  routes?: Record<string, object>;
  components?: Record<string, object>;
  elements?: Record<string, { status?: string; source?: string; note?: string }>;
  tokens?: Record<string, object>;
}

export interface OpenElement {
  key: string;
  status: string;
  source: string;
  note: string;
}

export interface DriftReport {
  unmappedRoutes: string[];
  unmappedComponents: string[];
  unmappedTokens: string[];
  staleRoutes: string[];
  staleComponents: string[];
  staleTokens: string[];
  openElements: OpenElement[];
  drift: number;
  open: number;
}

export function routeFromPageFile(pageFile: string): string;
export function customPropertiesFromCss(css: string): string[];
export function collectInventory(repoRoot: string): DesignInventory;
export function compareInventory(
  inventory: DesignInventory,
  manifest: DesignManifest,
  options?: { changedFiles?: string[] },
): DriftReport;
export function renderMarkdown(report: DriftReport): string;
