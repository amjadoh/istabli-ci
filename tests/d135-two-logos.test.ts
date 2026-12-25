// إسطبلي (D-135، أمجد ٢٤ ديسمبر): «شعار اسطبلي موجود وشعار مالك الاسطبل موجود بدون مايكون مربك وبدون ما اخفي هويت تطبيق اسطبلي».
// إسطبلي وحده في بداية الرأس، والإسطبل المفتوح واسمه في الطرف الثاني. والملف المطبوع صادر من الإسطبل، وإسطبلي في آخره.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StableButton } from "../src/stable-button";
import { FINANCE } from "../src/i18n/finance";
import { emptyState } from "../functions/src/domain";

const LOGO = "data:image/png;base64,iVBORw0KGgo=";
const button = (over = {}) => renderToStaticMarkup(createElement(StableButton, { name: "إسطبل الواحة", logo: LOGO, ready: true, member: "محمد العتيبي", membership: "مالك الإسطبل", open: false, onToggle: () => {}, ...over }));
const text = (html: string) => html.replace(/<svg[\s\S]*?<\/svg>/g, "").replace(/<[^>]+>/g, "|").replace(/\|+/g, "|");

test("زر الإسطبل: الشعار في المربع، واسم الإسطبل، وتحته العضو باسمه الأول وعضويته، واسم يقرؤه القارئ الصوتي", () => {
  const html = button();
  assert.equal(text(html), "|إسطبل الواحة|محمد| · مالك الإسطبل|");
  assert.match(html, /<span class="stable-avatar small" aria-hidden="true"><img src="data:image\/png;base64,iVBORw0KGgo=" alt=""\/><\/span><\/button>$/, "المربع آخر الزر، عند حافة الرأس");
  assert.match(html, /aria-label="إسطبل الواحة، حساب محمد العتيبي، مالك الإسطبل، افتح المزيد"/);
  assert.match(html, /aria-expanded="false"/);
});
test("إسطبل بلا شعار: أول حرف من اسمه. وقبل أن تصل بطاقته يتأخر الحرف لحظة، فلا يظهر ثم يتبدل بالشعار، ولا يبقى المربع فارغًا بشبكة مقطوعة", () => {
  assert.match(button({ logo: "" }), /<span class="stable-avatar small" aria-hidden="true"><span class="low">و<\/span><\/span>/);
  const waiting = button({ ready: false, logo: "" });
  assert.match(waiting, /<span class="stable-avatar small" aria-hidden="true"><span class="late"><span class="low">و<\/span><\/span><\/span>/);
  assert.match(readFileSync("src/layers.css", "utf8"), /\.late \{ animation: stable-letter 0s 0\.8s both; \}/);
  assert.doesNotMatch(button({ ready: false }), /late/, "وصل الشعار فلا حرف");
});
test("(العطل 94) الحرف يتوسط المربع بحبره: ما حبره تحت السطر يُرفع، والسطر بمقاس الحرف فلا يُقص مع تكبير خط الجوال", () => {
  for (const [name, letter] of [["إسطبل الجولة السابعة", "ج"], ["مربط العز", "ع"], ["إسطبل نجد", "ن"]]) assert.match(button({ name, logo: "" }), new RegExp(`<span class="low">${letter}</span>`), name);
  for (const name of ["إسطبل الأثيل", "مربط الخيل", "إسطبل طويق", "Najd Stable"]) assert.doesNotMatch(button({ name, logo: "" }), /class="low"/, name);
  const css = readFileSync("src/layers.css", "utf8");
  assert.match(css, /\.stable-avatar \{[^}]*line-height: 1;/);
  assert.match(css, /\.stable-avatar \.low \{ display: block; transform: translateY\(-0\.22em\); \}/);
});
test("قبل أن يصل اسم الإسطبل لا يُكتب «إسطبلي» مكانه، وقبل اكتمال البيانات لا تُكتب العضوية", () => {
  const html = button({ name: "", membership: "" });
  assert.equal(text(html), "|محمد|");
  assert.match(html, /aria-label="حساب محمد العتيبي، افتح المزيد"/);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /<StableButton name=\{stableName\}/);
  assert.doesNotMatch(app.match(/stableName = [^\n]+/)![0], /BRAND/);
});

/** يشغّل PDF خارج المتصفح ويعيد النصوص والصور المرسومة بأماكنها. `broken`: الصور لا تُحمَّل، أو تبقى معلّقة (`hangs`). */
async function printed(call: (m: typeof import("../src/export")) => Promise<unknown>, broken: boolean | "hangs" = false) {
  const names = ["window", "localStorage", "document", "Image"] as const, kept = names.map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const), makeUrl = URL.createObjectURL;
  const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  await import("jspdf"); // قبل النافذة الوهمية
  const pixel = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=";
  const texts: { text: string; x: number; y: number }[] = [], images: { src: string; x: number; y: number; w: number; h: number }[] = [];
  try {
    fake("window", {}); fake("localStorage", { getItem: () => null });
    // شعار الإسطبل ٣٠٠×١٥٠ (عريض)، وشعار إسطبلي ٥٦٨×٧٢٠.
    fake("Image", class { src = ""; get naturalWidth() { return this.src === LOGO ? 300 : 568; } get naturalHeight() { return this.src === LOGO ? 150 : 720; } decode() { return broken === "hangs" ? new Promise(() => {}) : broken ? Promise.reject(new Error("x")) : Promise.resolve(); } });
    fake("document", { documentElement: {}, fonts: { ready: Promise.resolve() }, createElement: () => ({ click() {}, toDataURL: () => pixel, getContext: () => ({ fillRect() {},
      fillText: (value: string, x: number, y: number) => texts.push({ text: value.replace(/[\u2066-\u2069]/g, ""), x, y }), drawImage: (i: { src: string }, x: number, y: number, w: number, h: number) => images.push({ src: i.src, x, y, w, h }) }) }) });
    URL.createObjectURL = () => "blob:x";
    await call(await import("../src/export"));
  } finally {
    URL.createObjectURL = makeUrl;
    for (const [key, prop] of kept) if (prop) Object.defineProperty(globalThis, key, prop); else Reflect.deleteProperty(globalThis, key);
  }
  return { texts, images };
}
const state = () => ({ ...emptyState(), settings: [{ id: "main", stableName: "إسطبل الواحة" }], owners: [{ id: "o1", name: "فهد" }] }) as any;

test("الكشف المطبوع: شعار الإسطبل واسمه أول الصفحة، ثم العنوان، وشعار إسطبلي صغير في آخرها", async () => {
  const { texts, images } = await printed((m) => m.exportStatement(state(), "o1", "2026-12-24", "PDF", undefined, false, LOGO));
  assert.deepEqual(texts.slice(0, 2).map((x) => x.text), ["إسطبل الواحة", FINANCE.statement]);
  const [own, brand] = images;
  assert.equal(images.length, 2);
  assert.equal(own.src, LOGO); assert.equal(own.x + own.w, 1170, "يلاصق الحافة اليمنى"); assert.equal(own.w / own.h, 2, "بنسبته"); assert.ok(own.y + own.h <= 215 && own.w <= 220);
  assert.ok(texts[0].x < own.x, "الاسم بجانب الشعار لا فوقه");
  assert.match(brand.src, /\/brand\/site-logo-light\.webp$/); assert.ok(brand.y > 1600 && brand.y + brand.h < 1754 && brand.h <= 90);
  const last = texts.slice(-2).map((x) => x.text);
  assert.deepEqual(last, ["صدر عبر إسطبلي", "صفحة 1"]);
  assert.ok(texts.at(-2)!.x < brand.x && texts.at(-1)!.x === 70);
});
test("إسطبل بلا شعار، أو صورة لم تُحمَّل: الملف يخرج بنصه كاملًا", async () => {
  const plain = await printed((m) => m.exportStatement(state(), "o1", "2026-12-24", "PDF"));
  assert.equal(plain.images.length, 1); assert.equal(plain.texts[0].x, 1170);
  const broken = await printed((m) => m.exportStatement(state(), "o1", "2026-12-24", "PDF", undefined, false, LOGO), true);
  assert.equal(broken.images.length, 0);
  assert.deepEqual(broken.texts.map((x) => x.text), plain.texts.map((x) => x.text));
});
test("صورة معلّقة بشبكة مقطوعة: الملف يخرج بنصه بعد 4 ثوانٍ ولا ينتظرها", async (t) => {
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const file = printed((m) => m.exportStatement(state(), "o1", "2026-12-24", "PDF", undefined, false, LOGO), "hangs");
  let done = false;
  void file.then(() => { done = true; });
  for (let i = 0; i < 200 && !done; i++) { await new Promise((next) => setImmediate(next)); t.mock.timers.tick(100); }
  const { images, texts } = await file;
  assert.equal(images.length, 0); assert.equal(texts[0].text, "إسطبل الواحة");
});
