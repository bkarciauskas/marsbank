#!/usr/bin/env node
// Signs in as Aaron and opens Accounts. Starts its own Next server.
import { chromium } from "playwright";
import { startDevServer } from "./dev-server.mjs";

const port = Number(process.env.MARSBANK_E2E_PORT ?? 4173);
const server = startDevServer({ port });

let browser;
try {
  await server.waitForLogin();
  browser = await chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  const page = await browser.newPage();
  await page.goto(`${server.baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page
    .locator("label")
    .filter({ has: page.getByRole("radio", { name: /aaron/i }) })
    .click();
  const email = page.locator("#mars-bank-id");
  const filled = await email.inputValue();
  if (filled !== "aaron@marsbank.mars") {
    throw new Error(`Expected Aaron's Mars Bank ID, saw ${filled}`);
  }
  await page.getByRole("button", { name: "Enter Mars Bank" }).click();
  await page.waitForURL("**/banking");
  await page
    .getByRole("heading", { name: /Good (morning|afternoon|evening), Aaron/ })
    .waitFor({ timeout: 15_000 });
  await page
    .getByRole("navigation", { name: "Banking" })
    .getByRole("link", { name: "Accounts" })
    .click();
  await page.waitForURL("**/banking/accounts");
  await page.getByRole("heading", { name: "Token register" }).waitFor();
  await page.getByRole("link", { name: /Sol Account/ }).waitFor();
  const heading = await page.getByRole("heading", { level: 1 }).innerText();
  console.log(JSON.stringify({ ok: true, url: page.url(), heading }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  console.error(server.recentLog());
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  await server.stop();
}

process.exit(process.exitCode ?? 0);
