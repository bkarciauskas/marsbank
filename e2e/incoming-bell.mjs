#!/usr/bin/env node
// Two browsers: Aaron sends Ben tokens, Ben's bell lights up on the register
// poll, then Ben marks it read. Starts its own Next server.
// MARSBANK_E2E_EVIDENCE=<dir> also saves screenshots and a recording of Ben's browser.
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { sleep, startDevServer } from "./dev-server.mjs";

const port = Number(process.env.MARSBANK_E2E_BELL_PORT ?? 4174);
// lib/store.tsx polls /api/register every 5s; allow one request round-trip on top.
const refreshWindowMs = 5_000;
const slackMs = 2_000;
const evidenceDir = process.env.MARSBANK_E2E_EVIDENCE
  ? resolve(process.env.MARSBANK_E2E_EVIDENCE)
  : null;

const server = startDevServer({ port });

async function signIn(page, resident, givenName) {
  await page.goto(`${server.baseUrl}/login`, { waitUntil: "domcontentloaded" });
  await page
    .locator("label")
    .filter({ has: page.getByRole("radio", { name: new RegExp(resident, "i") }) })
    .click();
  await page.getByRole("button", { name: "Enter Mars Bank" }).click();
  await page.waitForURL("**/banking");
  await page
    .getByRole("heading", {
      name: new RegExp(`Good (morning|afternoon|evening), ${givenName}`),
    })
    .waitFor({ timeout: 15_000 });
}

async function shot(page, name) {
  if (!evidenceDir) return;
  await page.screenshot({ path: join(evidenceDir, name) });
}

const launch = () =>
  chromium.launch({
    channel: "chrome",
    headless: true,
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
const viewport = { width: 1440, height: 900 };

let senderBrowser;
let recipientBrowser;
let recipientContext;
try {
  if (evidenceDir) mkdirSync(evidenceDir, { recursive: true });
  await server.waitForLogin();
  [senderBrowser, recipientBrowser] = await Promise.all([launch(), launch()]);
  const sender = await (await senderBrowser.newContext({ viewport })).newPage();
  recipientContext = await recipientBrowser.newContext({
    viewport,
    ...(evidenceDir ? { recordVideo: { dir: evidenceDir, size: viewport } } : {}),
  });
  const recipient = await recipientContext.newPage();

  await signIn(recipient, "ben", "Ben");
  const quietBell = recipient.getByRole("button", { name: "Notifications", exact: true });
  await quietBell.waitFor();
  await recipient.waitForLoadState("networkidle");
  await shot(recipient, "01-bell-before.png");

  await signIn(sender, "aaron", "Aaron");
  await sender.goto(`${server.baseUrl}/banking/transfer`, { waitUntil: "domcontentloaded" });
  await sender.locator("#transfer-payid").fill("ben@marsbank.mars");
  await sender.getByPlaceholder("0").fill("250");
  await sender.locator("#transfer-description").fill("Dust filters");
  await sender.getByRole("button", { name: "Review route" }).click();
  await sender.getByRole("button", { name: "Send tokens" }).click();
  await sender.getByRole("heading", { name: "Tokens dispatched" }).waitFor();
  const sentAt = Date.now();

  const litBell = recipient.getByRole("button", { name: "Notifications, 1 unread" });
  await litBell.waitFor({ timeout: refreshWindowMs + slackMs });
  const litAfterMs = Date.now() - sentAt;

  await litBell.click();
  const panel = recipient.getByRole("region", { name: "Incoming transfers" });
  await panel.getByText("Aaron sent 250 tokens").waitFor();
  await panel.getByText(/Dust filters/).waitFor();
  await shot(recipient, "02-bell-unread-feed.png");

  await panel.getByRole("button", { name: "Mark all as read" }).click();
  await quietBell.waitFor({ timeout: 2_000 });
  const badges = await recipient.locator(".desk-bell-count").count();
  if (badges !== 0) throw new Error(`Expected no unread badge, saw ${badges}`);
  await shot(recipient, "03-bell-after-read.png");

  await recipient.reload({ waitUntil: "domcontentloaded" });
  await recipient
    .getByRole("heading", { name: /Good (morning|afternoon|evening), Ben/ })
    .waitFor({ timeout: 15_000 });
  await sleep(refreshWindowMs + 500);
  const unreadAfterReload = await recipient
    .getByRole("button", { name: /Notifications, \d+ unread/ })
    .count();
  if (unreadAfterReload !== 0) throw new Error("Read state did not survive a reload");

  const video = recipient.video();
  await recipientContext.close();
  recipientContext = undefined;
  console.log(
    JSON.stringify(
      {
        ok: true,
        sender: "aaron",
        recipient: "ben",
        litAfterMs,
        refreshWindowMs,
        readStateSurvivedReload: true,
        evidence: evidenceDir
          ? { dir: evidenceDir, video: video ? await video.path() : null }
          : null,
      },
      null,
      2,
    ),
  );
} catch (error) {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  console.error(server.recentLog());
  process.exitCode = 1;
} finally {
  if (recipientContext) await recipientContext.close().catch(() => {});
  if (senderBrowser) await senderBrowser.close().catch(() => {});
  if (recipientBrowser) await recipientBrowser.close().catch(() => {});
  await server.stop();
}

process.exit(process.exitCode ?? 0);
