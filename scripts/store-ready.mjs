import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { resolve } from "node:path";

export function checkStoreReady(required = process.env.REQUIRE_STORE_READY, settings = JSON.parse(
  readFileSync(new URL("../store-settings.json", import.meta.url), "utf8")
)) {
  if (required !== "1") return;
  const missing = ["owner", "support", "effective"].filter(key => !settings[key]?.trim());
  if (missing.length) throw new Error("أكمل إعداد المتجر في store-settings.json: " + missing.join(", "));
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) checkStoreReady();
