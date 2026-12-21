import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("العناصر المختارة في الحجز تأخذ سطح الوضع الواضح لا خلفية فاتحة تحت نص أبيض", () => {
  // إسطبلي: اليوم المختار في «احجز موعدًا» ظهر مربعًا أبيض فارغًا على الجوال (مراجعة Claude، ٢٨ نوفمبر).
  const css = readFileSync("src/brand.css", "utf8");
  const start = css.indexOf(".app.clear-light :is(.bottom-nav button.active");
  assert.ok(start >= 0, "لم أجد قاعدة العناصر المختارة");
  const rule = css.slice(start, css.indexOf("}", start));
  for (const sel of ['.svc-days button[aria-pressed="true"]', '.svc-slots button[aria-pressed="true"]', '.svc-chips button[aria-pressed="true"]', '.platform-tabs button[aria-selected="true"]'])
    assert.ok(rule.includes(sel), `ينقص ${sel}`);
  assert.match(rule, /background: var\(--surface-2\)/);
});
