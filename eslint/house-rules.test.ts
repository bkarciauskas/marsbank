import { ESLint } from "eslint";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const eslint = new ESLint({ cwd: path.resolve(".") });

async function errors(code: string, filePath: string): Promise<string[]> {
  const [result] = await eslint.lintText(code, {
    filePath: path.resolve(filePath),
  });
  if (!result) {
    throw new Error(`ESLint returned no result for ${filePath}`);
  }
  return result.messages
    .filter((message) => message.severity === 2)
    .map((message) => message.message);
}

describe("house rules", () => {
  it("rejects a page that imports the ledger, and accepts useBank()", async () => {
    const red = await errors(
      `import { getLedgerRepository } from "@/lib/server/ledger-repository";
export const probe = getLedgerRepository;
`,
      "components/banking/probe.tsx",
    );
    expect(red.join("\n")).toContain("useBank()");

    const green = await errors(
      `import { useBank } from "@/lib/store";
export function RegisterName() {
  const { snapshot } = useBank();
  return snapshot.customer.displayName;
}
`,
      "components/banking/probe.tsx",
    );
    expect(green).toEqual([]);
  });

  it("rejects lib/store.tsx importing lib/server", async () => {
    const red = await errors(
      `import { getLedgerRepository } from "./server/ledger-repository";
export const probe = getLedgerRepository;
`,
      "lib/store.tsx",
    );
    expect(red.join("\n")).toContain("useBank()");
  });

  it("rejects direct fetch('/api/...') to banking routes in UI, and allows /api/session and /api/demo", async () => {
    const redLiteral = await errors(
      `export async function probe() {
  return fetch("/api/transfers", { method: "POST" });
}
`,
      "components/banking/probe.tsx",
    );
    expect(redLiteral.join("\n")).toContain("useBank()");

    const redTemplate = await errors(
      `export async function probe(id: string) {
  return fetch(\`/api/goals/\${id}\`);
}
`,
      "app/banking/probe/page.tsx",
    );
    expect(redTemplate.join("\n")).toContain("useBank()");

    const greenSession = await errors(
      `export async function probe() {
  return fetch("/api/session", { method: "DELETE" });
}
`,
      "components/banking/banking-shell.tsx",
    );
    expect(greenSession).toEqual([]);

    const greenDemo = await errors(
      `export async function probe() {
  return fetch("/api/demo", { method: "POST" });
}
`,
      "components/demo/demo-console.tsx",
    );
    expect(greenDemo).toEqual([]);
  });

  it("rejects parseFloat, parseInt, Number.parseFloat, and Number.parseInt", async () => {
    for (const call of [
      `parseFloat("12.5")`,
      `parseInt("12", 10)`,
      `Number.parseFloat("12.5")`,
      `Number.parseInt("12", 10)`,
    ]) {
      const red = await errors(
        `export const amount = ${call};\n`,
        "components/banking/probe.tsx",
      );
      expect(red.join("\n")).toContain("parseTokenInput()");
    }

    const green = await errors(
      `import { parseTokenInput } from "@/lib/money";
export const amount = parseTokenInput("12");
`,
      "components/banking/probe.tsx",
    );
    expect(green).toEqual([]);
  });

  it("rejects `as any` everywhere (including ledger-repository) and `as TokenAmount` outside lib/money.ts", async () => {
    const redAny = await errors(
      `export const amount = "12" as any;\n`,
      "lib/server/ledger-repository.ts",
    );
    expect(redAny.join("\n")).toContain("tokens()");

    const redBrand = await errors(
      `import type { TokenAmount } from "./money";
export const amount = 12.5 as TokenAmount;
`,
      "lib/ledger.ts",
    );
    expect(redBrand.join("\n")).toContain("Do not cast directly to TokenAmount");

    const greenMoney = await errors(
      `export type TokenAmount = number & { readonly __brand: "TokenAmount" };
export function tokens(value: number): TokenAmount {
  return value as TokenAmount;
}
`,
      "lib/money.ts",
    );
    expect(greenMoney).toEqual([]);
  });

  it("rejects React, Next, and server imports in any pure domain module under lib/*.ts", async () => {
    for (const [file, badImport] of [
      ["lib/ledger.ts", `import { useState } from "react"; export const p = useState;`],
      ["lib/notifications.ts", `import { NextResponse } from "next/server"; export const p = NextResponse;`],
      ["lib/future-domain.ts", `import { getLedgerRepository } from "./server/ledger-repository"; export const p = getLedgerRepository;`],
      ["lib/future-domain.ts", `import { useBank } from "./store"; export const p = useBank;`],
    ] as const) {
      const red = await errors(`${badImport}\n`, file);
      expect(red.join("\n")).toContain("Domain modules under lib/*.ts stay free");
    }

    const green = await errors(
      `import { tokens } from "./money";
export const amount = tokens(12);
`,
      "lib/future-domain.ts",
    );
    expect(green).toEqual([]);
  });

  it("restricts lib/domain.ts to only ./money and ./ids (blocks higher-level lib/* imports)", async () => {
    for (const badImport of [
      `import type { OutgoingHabit } from "./flow-report"; export type H = OutgoingHabit;`,
      `import { applyTransfer } from "./ledger"; export const p = applyTransfer;`,
      `import { demoResidents } from "./fixtures"; export const p = demoResidents;`,
      `import type { OutgoingHabit } from "@/lib/flow-report"; export type H = OutgoingHabit;`,
      `import { useState } from "react"; export const p = useState;`,
      `import postgres from "postgres"; export const p = postgres;`,
    ]) {
      const red = await errors(`${badImport}\n`, "lib/domain.ts");
      expect(red.join("\n")).toContain("lib/domain.ts is the base domain-types layer");
    }

    const green = await errors(
      `import type { AccountId } from "./ids";
import type { TokenAmount } from "./money";
export type Balance = { id: AccountId; amount: TokenAmount };
`,
      "lib/domain.ts",
    );
    expect(green).toEqual([]);
  });

  it("rejects postgres and pg outside lib/server/ledger-repository.ts", async () => {
    for (const pkg of ["postgres", "pg", "pg/lib/client"]) {
      const red = await errors(
        `import client from "${pkg}";
export const probe = client;
`,
        "app/api/transfers/route.ts",
      );
      expect(red.join("\n")).toContain("getLedgerRepository()");
    }

    const green = await errors(
      `import postgres from "postgres";
export const probe = postgres;
`,
      "lib/server/ledger-repository.ts",
    );
    expect(green.filter((message) => message.includes("Postgres"))).toEqual([]);
  });

  it("enforces --max-warnings=0 in npm run lint and keeps public image tests warning-free", async () => {
    const pkg = JSON.parse(
      readFileSync(path.resolve("package.json"), "utf8"),
    ) as { scripts?: Record<string, string> };
    expect(pkg.scripts?.lint).toMatch(/--max-warnings(?:=|\s+)0\b/);

    const results = await eslint.lintFiles([
      "app/page.test.tsx",
      "components/public/survey-field.test.tsx",
      "components/public/token-story-slides.test.tsx",
    ]);
    const warnings = results.flatMap((result) =>
      result.messages
        .filter((message) => message.severity >= 1)
        .map((message) => `${path.relative(path.resolve("."), result.filePath)}:${message.line}: ${message.ruleId}`),
    );
    expect(warnings).toEqual([]);
  });
});
