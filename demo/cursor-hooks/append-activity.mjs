import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hooksDir = path.dirname(fileURLToPath(import.meta.url));

export const activityPath = path.join(hooksDir, "demo-activity.jsonl");

export function appendActivity(entry) {
  try {
    const line = JSON.stringify({
      at: new Date().toISOString(),
      ...entry,
    });
    fs.mkdirSync(path.dirname(activityPath), { recursive: true });
    fs.appendFileSync(activityPath, `${line}\n`);
  } catch (error) {
    console.error("[marsbank-hooks] appendActivity failed", error);
  }
}
