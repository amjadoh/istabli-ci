// أداة عمل: لقطة لصفحة HTML محلية.  node shot.mjs in.html out.png [width]
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const [, , file, out, width = "1100"] = process.argv;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Number(width), height: 800 } });
await page.setContent(readFileSync(file, "utf8"), { waitUntil: "networkidle" }).catch(() => {});
await page.waitForTimeout(1500);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
