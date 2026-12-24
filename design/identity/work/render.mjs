// أداة عمل: ترسم ملفات SVG في لوحة واحدة للمراجعة بالعين.  node design/identity/work/render.mjs out.png a.svg b.svg ...
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const [, , out, ...files] = process.argv;
const cell = (file) => {
  const svg = readFileSync(file, "utf8").replace(/<\?xml[^>]*>/, "");
  const sized = (px) => svg.replace(/<svg /, `<svg width="${px}" height="${px}" `);
  return `<figure><div class="big">${sized(300)}</div><div class="row"><span class="dark">${sized(96)}</span><span class="tile">${sized(64)}</span><span class="tile">${sized(36)}</span></div><figcaption>${file.split("/").pop()}</figcaption></figure>`;
};
const html = `<body style="margin:16px;font:13px sans-serif;background:#eee"><style>
figure{display:inline-flex;flex-direction:column;gap:8px;margin:8px;padding:12px;background:#fff;border-radius:12px;vertical-align:top}
.big{background:#FAF6EF}.row{display:flex;gap:10px;align-items:center}.dark{background:#171210;padding:8px;border-radius:12px;display:flex}.tile{display:flex}
.dark svg{filter:invert(1) hue-rotate(180deg)}</style>${files.map(cell).join("")}</body>`;
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1400, height: 900 } });
await page.setContent(html);
await page.screenshot({ path: out, fullPage: true });
await browser.close();
