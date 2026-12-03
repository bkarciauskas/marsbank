import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTypeScript from "eslint-config-next/typescript";

const useBankInstead =
  "Pages, components, and lib/store.tsx do not open the ledger. Read it with useBank() from @/lib/store, or add a route handler under app/api that calls getLedgerRepository().";

const noDirectBankingFetchMessage =
  'UI pages and components reach the bank through useBank() in @/lib/store, not direct fetch("/api/...") calls.';

const postgresOnly =
  "Open Postgres only in lib/server/ledger-repository.ts. Route handlers call getLedgerRepository().";

const domainStaysPure =
  "Domain modules under lib/*.ts stay free of React, Next, lib/store, and the database. Put I/O in lib/server or app/api, and UI in components/ or app/.";

const domainLayering =
  "lib/domain.ts is the base domain-types layer and may only import ./money and ./ids — never higher-level lib/* modules (like ./flow-report, ./ledger, or ./fixtures), UI, Next, or server code.";

const wholeTokens =
  "Model tokens are whole numbers. Use parseTokenInput() or tokens() from @/lib/money.";

const noAny =
  "Do not use `as any`. Brand an amount with tokens() from @/lib/money, or narrow with a type guard.";

const noTokenBrandCastMessage =
  "Do not cast directly to TokenAmount. Construct amounts with tokens(), addTokens(), subtractTokens(), or parseTokenInput() from @/lib/money.";

const dbPaths = [
  { name: "postgres", message: postgresOnly },
  { name: "pg", message: postgresOnly },
  { name: "@vercel/postgres", message: postgresOnly },
  { name: "@neondatabase/serverless", message: postgresOnly },
];

const dbPatterns = [{ group: ["pg/*"], message: postgresOnly }];

const tokenSyntax = [
  {
    selector: "CallExpression[callee.name='parseFloat']",
    message: wholeTokens,
  },
  {
    selector: "CallExpression[callee.name='parseInt']",
    message: wholeTokens,
  },
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.name='Number'][callee.property.name='parseFloat']",
    message: wholeTokens,
  },
  {
    selector:
      "CallExpression[callee.type='MemberExpression'][callee.object.name='Number'][callee.property.name='parseInt']",
    message: wholeTokens,
  },
  {
    selector: "TSAsExpression[typeAnnotation.type='TSAnyKeyword']",
    message: noAny,
  },
  {
    selector: "TSTypeAssertion[typeAnnotation.type='TSAnyKeyword']",
    message: noAny,
  },
];

const noTokenBrandCast = [
  {
    selector: "TSAsExpression[typeAnnotation.typeName.name='TokenAmount']",
    message: noTokenBrandCastMessage,
  },
  {
    selector: "TSTypeAssertion[typeAnnotation.typeName.name='TokenAmount']",
    message: noTokenBrandCastMessage,
  },
];

const noDirectBankingFetch = [
  {
    selector:
      "CallExpression[callee.name='fetch'][arguments.0.type='Literal'][arguments.0.value=/^\\/api\\/(?!session$|demo(?:\\/|$))/]",
    message: noDirectBankingFetchMessage,
  },
  {
    selector:
      "CallExpression[callee.name='fetch'][arguments.0.type='TemplateLiteral'][arguments.0.quasis.0.value.raw=/^\\/api\\/(?!session$|demo(?:\\/|$))/]",
    message: noDirectBankingFetchMessage,
  },
];

const serverPatterns = [
  {
    group: [
      "@/lib/server",
      "@/lib/server/*",
      "@/lib/server/**",
      "**/lib/server",
      "**/lib/server/*",
      "**/lib/server/**",
      "./server",
      "./server/*",
      "./server/**",
      "../server",
      "../server/*",
      "../server/**",
    ],
    message: useBankInstead,
  },
];

export default defineConfig([
  ...nextVitals,
  ...nextTypeScript,
  globalIgnores([
    ".next/**",
    ".next-e2e/**",
    ".next-shots/**",
    ".next-verify/**",
    "public/assets/**",
  ]),
  {
    files: ["**/*.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": ["error", ...tokenSyntax],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["lib/money.ts"],
    rules: {
      "no-restricted-syntax": ["error", ...tokenSyntax, ...noTokenBrandCast],
    },
  },
  {
    files: ["**/*.{ts,tsx}"],
    ignores: ["lib/server/ledger-repository.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: dbPaths,
          patterns: dbPatterns,
        },
      ],
    },
  },
  {
    files: [
      "app/**/*.{ts,tsx}",
      "components/**/*.{ts,tsx}",
      "lib/store.tsx",
      "lib/use-*.ts",
    ],
    ignores: ["app/api/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: dbPaths,
          patterns: [...dbPatterns, ...serverPatterns],
        },
      ],
    },
  },
  {
    files: ["app/**/*.{ts,tsx}", "components/**/*.{ts,tsx}"],
    ignores: ["app/api/**", "**/*.test.{ts,tsx}"],
    rules: {
      "no-restricted-syntax": [
        "error",
        ...tokenSyntax,
        ...noTokenBrandCast,
        ...noDirectBankingFetch,
      ],
    },
  },
  {
    files: ["lib/*.ts"],
    ignores: ["lib/*.test.ts", "lib/use-*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            ...dbPaths,
            { name: "react", message: domainStaysPure },
            { name: "react-dom", message: domainStaysPure },
            { name: "@/lib/store", message: domainStaysPure },
            { name: "./store", message: domainStaysPure },
          ],
          patterns: [
            ...dbPatterns,
            {
              group: [
                "react/*",
                "next",
                "next/*",
                "@/lib/server",
                "@/lib/server/*",
                "@/lib/server/**",
                "./server",
                "./server/*",
                "./server/**",
                "../server",
                "../server/*",
                "@/app",
                "@/app/*",
                "@/components",
                "@/components/*",
              ],
              message: domainStaysPure,
            },
          ],
        },
      ],
    },
  },
  {
    files: ["lib/domain.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              regex: "^(?!\\./(?:money|ids)$).+",
              message: domainLayering,
            },
          ],
        },
      ],
    },
  },
]);
