// إسطبلي (أمر أمجد ٥ ديسمبر): تكلفة التغذية والمستلزمات (سعر الشراء، قيمة المخزون والدفعات، تكلفة خطة التغذية، تكلفة رعاية الخيل)
// لا يراها مالك الخيل ولا وكيله، لا في شاشة ولا بقراءة مباشرة. القواعد يفحصها scripts/owner-isolation-rules-check.cjs على المحاكي.
// هنا: شاشاتهما لا تعرض رقم تكلفة، وما يُحمَّل على المالك (رسوم ومصروف محمَّل) يبقى في كشفه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { horseCardFigures } from "../src/account-labels";
import { FINANCE } from "../src/i18n/finance";
import { ar } from "../src/i18n/ar";

const read = (file: string) => readFileSync(file, "utf8");
// feeding-editor.tsx يستورد ملف CSS فلا يُحمَّل في node؛ يُفحص نص المكوّنين.
const editor = read("src/feeding-editor.tsx");
const summary = editor.slice(editor.indexOf("export function FeedingPlanSummary"), editor.indexOf("export function FeedingEditor"));
const fullEditor = editor.slice(editor.indexOf("export function FeedingEditor"));

test("تكلفة التغذية: ملخص خطة التغذية في ملف الخيل (يراه المالك والوكيل) بلا أي رقم تكلفة", () => {
  assert.ok(summary.length > 200);
  for (const costly of ["planCost", "feedingUnitPrice", "pricePerUnit", "displayAmount", "\"currency\""]) assert.ok(!summary.includes(costly), costly);
});

test("تكلفة التغذية: معاينة تكلفة البرنامج في محرر التغذية لمن يرى أصناف المخزون (الإدارة والموظف)، والمحرر في نموذج الخيل لا يُفتح إلا لهما", () => {
  assert.match(fullEditor, /\{t\("planCost"\)\} \{displayAmount\(dates\.length \* Number\(plan\.quantity \|\| 0\) \* feedingUnitPrice\(meal\)\)\}/);
  assert.ok(ar.planCost.includes("تكلفة"));
  const app = read("src/App.tsx");
  // نموذج الخيل (وفيه المحرر) يُفتح من أزرار isStaff فقط؛ وأصناف المخزون لا تصل المالك والوكيل أصلًا.
  assert.match(app, /\{isStaff \? can\("horsesEdit"\) && <Button kind="gold" onClick=\{addHorse\}>/);
  assert.match(app, /const addHorse = \(\) => setupBeforeHorse\(s, can\("stableSetup"\)\) \? stableSetupWindow\(true\) : horseForm\(\);/); // العطل 38: «جهّز إسطبلك» قبل أول خيل
  assert.match(read("src/service.ts"), /"users", "owners", "mealTypes", "inventoryTransactions", "expenses",\s*"expensePayments", "financialReports", "financialPeriods",/);
});

test("تكلفة رعاية الخيل في بطاقته لمالك الإسطبل ونائبه فقط، والمالك يرى ما عليه (الرسوم والتحصيل والمتبقي)", () => {
  const f = { privateHorse: false, expected: 1500, total: 640, cash: 1000, outstanding: 500 };
  const owner = horseCardFigures(f, "2026-12", false).rows.map(([label]) => label);
  const admin = horseCardFigures(f, "2026-12", true).rows.map(([label]) => label);
  assert.ok(!owner.includes(FINANCE.care));
  assert.ok(admin.includes(FINANCE.care));
  for (const label of [FINANCE.collection]) assert.ok(owner.includes(label));
  // إسطبلي (D-143): من توقفت عنه الكشوف وتسجيل الدفعات لا يرى ما سُدّد وما بقي، والرسوم والتغذية تبقى.
  const off = horseCardFigures(f, "2026-12", false, false).rows;
  assert.ok(off.length > 0 && !off.some(([label, value]) => label === FINANCE.collection || value === 500 || value === 1000));
  assert.match(read("src/App.tsx"), /horseCardFigures\(f, month, seesNet, seesBalances\)/);
});
