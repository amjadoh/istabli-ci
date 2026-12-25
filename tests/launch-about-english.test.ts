// إسطبلي (إصلاحات الإطلاق، فحص TestSprite): صفحة «عن إسطبلي» بالواجهة الإنجليزية لا يبقى فيها نص عربي ثابت:
// الشعار تحت العنوان يتبع اللغة (latinTagline من brand.json)، وسطر الشفافية الافتراضي يُترجم بقاموس الواجهة (systemLabel).
// ما يكتبه مشرف المنصة بنفسه يبقى كما كتبه، والنصوص العربية لم تتغير.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DEFAULT_TRANSPARENCY } from "../functions/src/layer-text";
import { ar } from "../src/i18n/ar";

const arabic = /[؀-ۿ]/;
const brand = JSON.parse(readFileSync("brand.json", "utf8")) as { tagline: string; latinTagline: string };

test("«عن إسطبلي» بالإنجليزية: الشعار وسطر الشفافية الافتراضي بلا عربي", async () => {
  const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, writable: true, configurable: true });
  const previous = new Map(["window", "localStorage", "document"].map((k) => [k, Object.getOwnPropertyDescriptor(globalThis, k)]));
  try {
    fake("window", {});
    fake("localStorage", { getItem: (key: string) => (key === "stables.language" ? "en" : null) });
    fake("document", { documentElement: {} });
    const { language, systemLabel } = await import("../src/i18n");
    const { BRAND } = await import("../src/brand");
    assert.equal(language, "en");
    assert.equal(BRAND.tagline, brand.latinTagline, "الشعار تحت العنوان بالإنجليزية من brand.json");
    assert.doesNotMatch(BRAND.tagline, arabic);
    const line = systemLabel(DEFAULT_TRANSPARENCY);
    assert.doesNotMatch(line, arabic, "سطر الشفافية الافتراضي مترجم");
    assert.match(line, /platform administrator/i);
    assert.equal(systemLabel("نص كتبه المشرف بنفسه"), "نص كتبه المشرف بنفسه", "نص المشرف يبقى كما كتبه");
  } finally {
    for (const [k, d] of previous) d ? Object.defineProperty(globalThis, k, d) : delete (globalThis as Record<string, unknown>)[k];
  }
});

test("العربية كما هي: الشعار وسطر الشفافية الافتراضي بنصهما", () => {
  assert.equal(brand.tagline, "إسطبلك وخيل لك أقرب إليك");
  assert.equal(ar.defaultTransparencyStatement, DEFAULT_TRANSPARENCY, "مفتاح القاموس يطابق نص الخادم حرفًا فيترجمه systemLabel");
});

test("صفحة «عن إسطبلي» تعرض الشعار والشفافية عبر آلية الترجمة", () => {
  const source = readFileSync("src/layers-ui.tsx", "utf8");
  const about = source.slice(source.indexOf("function AboutPage"), source.indexOf("function DeleteAccountPage"));
  assert.match(about, /<p className="muted">\{BRAND\.tagline\}<\/p>/);
  assert.match(about, /\{line \? systemLabel\(line\) : "…"\}/);
});
