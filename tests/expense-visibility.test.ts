import { arabicSource } from "./arabic-source";
// إسطبلي: تحقق من النص العربي الذي يستعمله العنصر بعد نقل النصوص إلى القاموس.
import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {expenseInMonth} from "../src/expense-visibility";

test("المصروف لمرة واحدة لا يظهر في شهر لا تكلفة له فيه ولا سداد", () => {
  // إسطبلي: ظهرت في نوفمبر صيانات أشهر سابقة بعبارة «سُدد: ٠٫٠٠» و«سُدد بالكامل» معًا (مراجعة Claude، ٢٨ نوفمبر).
  assert.equal(expenseInMonth("once", 0, 0), false);
  assert.equal(expenseInMonth("once", 280.5, 0), true);
  assert.equal(expenseInMonth("once", 0, 50), true);
  assert.equal(expenseInMonth("monthly", 0, 0), true);
  assert.equal(expenseInMonth("daily", 100, 100), true);
  // مصروف مبلغه غير صالح يبقى ظاهرًا حتى يُصلَح من «بيانات تحتاج مراجعة».
  assert.equal(expenseInMonth("once", 0, 0, -1), true);
  assert.equal(expenseInMonth("once", 0, 0, 300), false);
});

test("بطاقة المصروف لا تقول «تم السداد بالكامل» لشهر بلا تكلفة", () => {
  const app = arabicSource("src/App.tsx");
  // إسطبلي (الجولة ٣٢، B-01 وB-39): البطاقة تحسب تكلفة الشهر والمدفوع مرة واحدة (plan وpaidNow) وتعرض الرقم البارز منهما؛ الشرط نفسه.
  assert.match(app, /const plan = expensePlan\(ms, e, month\), paidNow = expensePaid\(ms, e\.id, month\)/);
  assert.match(app, /plan<=0&&paidNow<=0\?<b>لا تكلفة في هذا الشهر<\/b>/);
  assert.match(app, /expenseInMonth\(e\.frequency, expensePlan\(ms,e,month\), expensePaid\(ms,e\.id,month\), Number\(e\.cost\)\)/);
});
