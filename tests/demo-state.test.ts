// إسطبلي (T-141): إسطبل المثال يُبنى بأوامر التطبيق، فلو تغيّرت قاعدة ينكسر هنا لا في صور التسويق.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { DEMO_NOW, demoState } from "./ui/demo-state";
import { horseStatement } from "../src/owner-statement";

test("إسطبل المثال: دفتر محسوب باليد، وصور موجودة، ولا مخزون بالسالب", (t) => {
  mock.timers.enable({ apis: ["Date"], now: new Date(DEMO_NOW) });
  t.after(() => mock.timers.reset());
  const s = demoState(), due = Object.fromEntries(s.horses.map((h) => { const x = horseStatement(s, h, DEMO_NOW.slice(0, 10)); return [h.name, [x.late, x.upcoming.reduce((n, y) => n + y.amount, 0)]]; }));
  // متأخر: برق 1,800 + حدوة 250 − 1,000. سلطان 1,800 + بيطرية 400. وضحى 2,000 + استحمام 120 − 1,000. والقادم رسوم ديسمبر وخدماته.
  assert.deepEqual(due, { "شامخ": [0, 2050], "الجوهرة": [0, 2750], "برق": [1050, 1800], "نجمة": [0, 2060], "سلطان": [2200, 1800], "وضحى": [1120, 2000], "هبوب": [0, 0] });
  for (const m of s.mealTypes) assert.ok(Number(m.currentStock) > 0, m.name);
  assert.deepEqual(s.financialPeriods.filter((p) => p.closed).map((p) => p.id).sort(), ["2026-10", "2026-11"]);
  for (const h of s.horses) if (h.photoURL) assert.ok(existsSync("public" + h.photoURL), String(h.photoURL));
});
