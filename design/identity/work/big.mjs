// أداة عمل: ترسم ملف SVG واحداً بحجم كبير للمراجعة الدقيقة.  node big.mjs out.png file.svg [file2.svg]
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const [, , out, ...files] = process.argv;
const html = `<body style="margin:0;display:flex;background:#FAF6EF">${files.map((f) => readFileSync(f, "utf8").replace("<svg ", '<svg width="640" height="640" ')).join("")}</body>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 640 * files.length, height: 640 } });
await page.setContent(html);
await page.screenshot({ path: out });
await browser.close();
