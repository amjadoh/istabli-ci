// إسطبلي (الجولة ٢٥): صندوق الخطأ في شاشة الفتح كان في الداكن خلفية فاتحة تحت نص فاتح.
// صار لون الخطأ على السطح الثاني من brand.json؛ هنا نحسب التباين للوضعين ونتأكد أن القاعدة تقرأ هذين اللونين.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const brand = JSON.parse(readFileSync("brand.json", "utf8")) as { colors: Record<"dark" | "light", Record<string, string>> };
const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(v => v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };

test("لون الخطأ على السطح الثاني مقروء في الوضعين (٤٫٥ على الأقل)", () => {
  for (const theme of ["dark", "light"] as const) {
    const palette = brand.colors[theme];
    assert.ok(contrast(palette.danger, palette.surface2) >= 4.5, theme + " " + contrast(palette.danger, palette.surface2).toFixed(2));
  }
});

test("شاشة الفتح تأخذ لون الخطأ وسطحه من brand.json", () => {
  const theme = readFileSync("src/theme.ts", "utf8");
  assert.match(theme, /setProperty\("--opening-surface", palette\.surface2\)/);
  assert.match(theme, /setProperty\("--opening-danger", palette\.danger\)/);
  const css = readFileSync("src/brand.css", "utf8");
  const rule = css.match(/html\[data-theme\] \.startup-recovery \.notice\.error \{([^}]*)\}/)?.[1] || "";
  assert.match(rule, /color: var\(--opening-danger\)/);
  assert.match(rule, /background: var\(--opening-surface\)/);
  // القاعدة بعد قاعدة لون نص الشاشة العامة، وأخص منها، فلا يعود النص الفاتح فوقها.
  assert.ok(css.indexOf(".startup-recovery .notice.error") > css.indexOf(".startup-content :is(h1,p)"));
});
