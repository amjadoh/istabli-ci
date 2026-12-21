// يولّد صور الهوية المعتمدة من design/identity/approved/approved.json (ختم الشمع الفحمي):
// أيقونات التطبيق، وصورة الختم المستخدمة داخل التطبيق، وصور العرض المصطنعة للخيل.
// يُشغَّل يدوياً عند تغيير الهوية:  python3 design/identity/work/approved.py && node scripts/make-assets.mjs
// يحتاج اتصالاً بالإنترنت لتحميل خطَّي الختم (Aref Ruqaa و Cinzel) من Google Fonts أثناء الرسم.
import { mkdirSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { root } from "./env.mjs";

const approved = JSON.parse(readFileSync(join(root, "design/identity/approved/approved.json"), "utf8"));
const marks = JSON.parse(readFileSync(join(root, "src/marks.json"), "utf8"));
const out = (path) => {
  const file = join(root, path);
  mkdirSync(join(file, ".."), { recursive: true });
  return file;
};

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
async function png(svgBody, size, file) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(
    `<!doctype html><html><head><meta charset="utf-8">${approved.fonts}</head><body style="margin:0;background:transparent">` +
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="${size}" height="${size}">${svgBody}</svg></body></html>`,
    { waitUntil: "networkidle" },
  );
  await page.evaluate(() => document.fonts.ready);
  const ready = await page.evaluate(() => document.fonts.check('700 20px "Aref Ruqaa"') && document.fonts.check('700 20px "Cinzel"'));
  if (!ready) throw new Error("لم يُحمَّل خط الختم؛ تحقق من الاتصال بالإنترنت");
  await page.screenshot({ path: out(file), omitBackground: true });
}
// الأيقونة المعتمدة: الختم على مربع أسود بزوايا مستديرة.
await png(approved.icon, 512, "public/icons/icon-512.png");
await png(approved.icon, 192, "public/icons/icon-192.png");
await png(approved.icon, 180, "public/icons/icon-180.png");
await png(approved.icon, 64, "public/icons/icon-64.png");
await png(approved.maskable, 512, "public/icons/icon-maskable-512.png");
// الختم وحده (خلفية شفافة) للاستخدام داخل التطبيق.
await png(approved.seal, 512, "public/brand/seal-512.png");
await png(approved.seal, 256, "public/brand/seal-256.png");
rmSync(join(root, "public/icons/icon.svg"), { force: true });

// صور عرض مصطنعة (رسوم لا صور حقيقية): مشهد بسيط برأس خيل، بألوان مختلفة لكل خيل.
const scenes = [
  ["#F4D9B0", "#E9A66B", "#7A4A2A", "#3B2416"], ["#CFE3EE", "#9DBFD3", "#5C7A5A", "#2A2622"],
  ["#F7E7C6", "#D9B36C", "#8A6A3A", "#5B3A22"], ["#E8D5D0", "#C79A8E", "#6F5148", "#F4F0EA"],
  ["#D9E4D0", "#A9C29A", "#58734E", "#6B4A30"], ["#E6DDF0", "#B9A6D3", "#5E5273", "#1F1A17"],
];
await page.setViewportSize({ width: 800, height: 600 });
for (const [index, [sky, glow, ground, coat]] of scenes.entries()) {
  await page.setContent(
    `<body style="margin:0"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 600" width="800" height="600">` +
      `<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${sky}"/><stop offset="1" stop-color="${glow}"/></linearGradient></defs>` +
      `<rect width="800" height="600" fill="url(#s)"/><circle cx="${180 + index * 70}" cy="170" r="70" fill="#fff" opacity=".45"/>` +
      `<path d="M0 470 Q200 420 400 455 T800 440 V600 H0z" fill="${ground}"/>` +
      `<g transform="translate(${190 + (index % 2) * 60} -20) scale(10.5)" fill="${coat}"><path d="${marks.head}"/><circle cx="32.4" cy="31.3" r="1.2" fill="${sky}"/></g></svg></body>`,
  );
  await page.screenshot({ path: out(`demo/photos/${index + 1}.jpg`), type: "jpeg", quality: 72 });
}
await browser.close();
console.log("✓ أيقونات الهوية المعتمدة وصورة الختم وصور العرض جاهزة");
