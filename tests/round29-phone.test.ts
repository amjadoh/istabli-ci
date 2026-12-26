// إسطبلي (الجولة ٢٩، عيوب الجوال): «آخر 6 أشهر» بأرقام لاتينية، وحقل التاريخ بصيغة التطبيق، ومدى المخزون «من … إلى …»،
// وزر «+» المصروف في شهر مقفل يشرح سبب المنع (D65).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { DateInput } from "../src/date-input";
import { InventoryDashboard } from "../src/inventory-dashboard";

const plain = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/[⁦-⁩]/g, "").replace(/\s+/g, " ");

test("«آخر 6 أشهر» بأرقام لاتينية كبقية الأرقام في الواجهة (قبل: «آخر ٦ أشهر»)", () => {
  assert.equal(ar.noPaymentsRecordedInTheLastSix, "لم تُسجّل دفعات في آخر 6 أشهر");
  assert.equal(ar.paymentsReceivedOverSixMonths, "الدفعات المستلمة خلال 6 أشهر");
  for (const key of ["noPaymentsRecordedInTheLastSix", "paymentsReceivedOverSixMonths"] as const)
    assert.doesNotMatch(ar[key], /[٠-٩]/, key);
});

test("حقل التاريخ يعرض يوم/شهر/سنة فوق الحقل الأصلي، ويبقى الحقل الأصلي بقيمته (قبل: 06/15/2026 بترتيب الجهاز)", () => {
  const html = renderToStaticMarkup(createElement(DateInput, { value: "2026-06-15", onChange: () => {}, "aria-label": "تاريخ الدفعة" }));
  assert.match(html, /<span class="date-input has-value"><input[^>]*type="date"[^>]*value="2026-06-15"/);
  assert.match(html, /<span class="date-input-text" aria-hidden="true">⁦?15\/06\/2026⁩?<\/span>/);
  // حقل فارغ: لا نص فوقه، ويظهر الحقل الأصلي كما هو.
  const empty = renderToStaticMarkup(createElement(DateInput, { value: "", onChange: () => {} }));
  assert.match(empty, /^<span class="date-input"><input[^>]*type="date"/);
  assert.doesNotMatch(empty, /date-input-text/);
  const css = readFileSync("src/style.css", "utf8");
  assert.match(css, /\.date-input\.has-value:not\(:focus-within\) > input \{\s*color: transparent;/);
  // والفاتح يفرض color بـ!important على كل عنصر، فالإخفاء بلون التعبئة أيضًا (قبله ظهر التاريخان متراكبين في الفاتح).
  assert.match(css, /\.date-input\.has-value:not\(:focus-within\) > input \{[^}]*-webkit-text-fill-color: transparent;/);
  // كل حقول التاريخ في النماذج المعنية تمر عبر DateInput لا عبر input type=date مباشرة.
  for (const file of ["src/account-ui.tsx", "src/service-day.tsx", "src/services-ui.tsx"])
    assert.match(readFileSync(file, "utf8"), /<DateInput\b/, file);
  assert.match(readFileSync("src/App.tsx", "utf8"), /f\.type === "date"[\s\S]{0,200}<DateInput\b/);
});

test("مدى المخزون «من … إلى …» بالكلمات في اللغتين (قبل: تاريخان بشرطة فيُقرأ المدى مقلوبًا)", () => {
  assert.equal(ar.dateRange, "من {from} إلى {to}");
  assert.equal(en.dateRange, "{from} to {to}");
  const needs = { today: "2026-11-27", start: "2026-11-01", end: "2026-11-30", items: [], needCount: 0, cost: 0, missingPrices: false, incomplete: false };
  const html = plain(renderToStaticMarkup(createElement(InventoryDashboard, { needs: needs as never })));
  assert.match(html, /من 27\/11\/2026 إلى 30\/11\/2026/);
  assert.match(html, /من 01\/11\/2026 إلى 30\/11\/2026/);
  assert.doesNotMatch(html, /2026 — /);
});

test("D65: «+» المصروف في شهر مقفل يعرض سبب المنع بدل أن يكون معطّلًا صامتًا", () => {
  assert.equal(ar.expenseMonthClosedAdd, "{month} مقفل، فلا يُضاف إليه مصروف جديد. لإضافة مصروف اختر شهرًا غير مقفل من «الفترة المعروضة»، ولو كان تاريخه في شهر مقفل.");
  assert.match(en.expenseMonthClosedAdd, /^\{month\} is closed, so no new expense can be added to it\./);
  // «الفترة المعروضة» هو نفس اسم منتقي الشهر في الشاشة.
  assert.match(ar.expenseMonthClosedAdd, new RegExp("«" + ar.periodShown.trim() + "»"));
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /aria-disabled=\{expenseMonthClosed \|\| undefined\}/);
  assert.match(app, /onClick=\{\(\) => expenseMonthClosed \? setExpenseLockShown\(month\) : expenseForm\(\)\}/);
  assert.match(app, /id="expense-month-locked" role="alert"/);
  assert.doesNotMatch(app, /disabled=\{expenseMonthClosed\}/);
});
