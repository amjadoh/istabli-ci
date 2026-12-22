import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

// إسطبلي (الجولة ٢٥): قياس فعلي بخط الواجهة (Noto Sans Arabic) عند ٣٢٠ بكسل: شبكة الأيام عرضها ٢٤٧ بكسل
// (سبع خانات ٣١ بكسل وست فجوات ٥ بكسل)، و«خميس» بحجم ١١ بكسل عرضها ٣٣ بكسل فتتجاوز خانتها.
// الإصلاح في CSS وحده: فجوة أضيق وخط أصغر على الشاشات الضيقة. هذا الحساب يثبت أن أعرض اسم مقيس يتسع.
// إسطبلي (دمج فرع الموقع): الفرعان أصلحا الخانة نفسها؛ بقيت قاعدة واحدة (max-width:374.98px، فجوة ٣ وخط ١٠، والحشو الأفقي صفر
// أصلًا في ‎.svc-days button‎) تشمل ٣٦٠ أيضًا، حيث كانت «خميس» تساوي خانتها تمامًا بلا هامش. والقياس بالخط الحقيقي في mobile-design-check.
test("أسماء أيام الحجز تتسع لخاناتها عند ٣٢٠ و٣٦٠ بكسل", () => {
  const css = readFileSync("src/services.css", "utf8");
  const rule = css.match(/@media \(max-width:(\d+(?:\.\d+)?)px\)\{\.svc-days\{gap:(\d+(?:\.\d+)?)px\}\.svc-days button\{font-size:(\d+(?:\.\d+)?)px\}\}/);
  assert.ok(rule, "قاعدة الشاشة الضيقة لشبكة الأيام");
  assert.equal(css.match(/@media \([^)]*\)\{\.svc-days\{/g)?.length, 1, "قاعدة واحدة لشبكة الأيام");
  assert.match(css, /\.svc-days button\{[^}]*padding:6px 0;/, "بلا حشو أفقي في الخانة");
  const max = Number(rule[1]), gap = Number(rule[2]), font = Number(rule[3]);
  assert.ok(max >= 360, "القاعدة تشمل ٣٦٠");
  const border = 2;
  // عرض الشبكة: ٢٤٧ عند ٣٢٠ (سبع خانات ٣١ وست فجوات ٥)، ويزيد ٤٠ عند ٣٦٠.
  for (const grid of [7 * 31 + 6 * 5, 7 * 31 + 6 * 5 + 40]) {
    const cell = (grid - 6 * gap) / 7 - border;
    const widest = 33 * font / 11;
    assert.ok(widest <= cell, `«خميس» ${widest.toFixed(1)} بكسل والخانة ${cell.toFixed(1)} بكسل`);
  }
  assert.ok(font >= 10, "الخط لا يصغر عن ١٠ بكسل");
  // الأسماء نفسها لا تتغير.
  assert.match(readFileSync("src/service-copy.ts", "utf8"), /shortDay/);
});
