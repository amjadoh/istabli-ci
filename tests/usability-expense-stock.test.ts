// إسطبلي (سهولة الاستخدام، المصروفات والمخزون): B-14 «صرف يدوي» بلا متوفر، وB-16 «مشتريات المخزون» في نوع المصروف، وB-30 حدود شهر المصروفات، وB-34 كمية معاينة الشراء، وB-38 التكرار
// والتوزيع بعد ترك «مصروفات على المالك».
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";

// ملفات العرض بلا CSS، و`import.meta.env` (من Vite) فارغ، كما في round6-screens.
registerHooks({ load: (url, context, next) => {
  if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
  const out = next(url, context);
  return /\/src\/[\w-]+\.tsx?$/.test(url.split("?")[0]) && !url.includes("/functions/") && out.source ? { ...out, source: "import.meta.env ??= {};\n" + String(out.source) } : out;
} });
const DAY = "2026-12-24";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T09:00:00Z") });
const { FormView } = await import("../src/App");
const { expenseKindPatch, formDirty, monthInRange, monthRange, stockPurchaseHint } = await import("../src/app-rules");
const { afterWindows, keepWindow, registerWindow } = await import("../src/open-windows");

const app = readFileSync("src/App.tsx", "utf8"), expenseForm = app.slice(app.indexOf("const expenseFormOf ="), app.indexOf("const payExpense ="));
const plain = (text: string) => text.replace(/[\u2066-\u2069]/g, "").replace(/\u00a0/g, " ");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const HORSES = [{ id: "a", name: "نجمة", status: "boarding" }, { id: "b", name: "برق", status: "private" }] as Row[];
/** قيم «＋ مصروف» كما يفتحه App.tsx. */
const FRESH = { name: "", cost: "", expenseCategory: "other", frequency: "monthly", startMonth: "2026-12", allocationScope: "all_active", expenseKind: "operating", chargedTo: "stable", incurredAt: DAY,
  horseIds: [] as string[], billedOwner: "previous" };
type Values = Record<string, any>;
/** اختيار نوع المصروف كما يفعله النموذج (update في FormView). */
const choose = (v: Values, kind: string): Values => ({ ...v, expenseKind: kind, ...expenseKindPatch(kind, v.horseIds, HORSES, v) });
const plan = (v: Values) => [v.chargedTo, v.frequency, v.allocationScope];

test("B-38: ترك «مصروفات على المالك» يعيد «شهري» و«على جميع الخيل»، فراتب شهري يُحفظ شهريًا لا مرة واحدة", () => {
  const owner = choose(FRESH, "owner_charge");
  assert.deepEqual(plan(owner), ["owner", "once", "selected"]);
  for (const kind of ["salary", "operating"]) assert.deepEqual(plan(choose(owner, kind)), ["stable", "monthly", "all_active"], kind);
  const { beforeOwnerCharge, ...salary } = choose({ ...owner, name: "راتب سالم", cost: "1800" }, "salary");
  assert.equal(beforeOwnerCharge, undefined);
  const saved = applyCommand(emptyState(), admin, { action: "expense.save", requestId: "salary_1", data: { ...salary, expenseKind: "operating", expenseCategory: "salary", billedOwner: "" } }, DAY + "T09:00:00Z").expenses[0];
  assert.deepEqual([saved.frequency, saved.allocationScope, saved.expenseCategory], ["monthly", "all_active", "salary"]);
  assert.equal(formDirty(choose(owner, "operating"), FRESH), false, "رجع كما فُتح: لا سؤال عند الإغلاق");
});
test("B-38: ما اختاره المستخدم بنفسه يبقى: قبلها يعود كما كان، وبعد تركها لا يُمس", () => {
  const weekly = { ...FRESH, frequency: "weekly", allocationScope: "selected", horseIds: ["a"] };
  assert.deepEqual(plan(choose(choose(weekly, "owner_charge"), "operating")), ["stable", "weekly", "selected"]);
  const left = { ...choose(choose(FRESH, "owner_charge"), "operating"), frequency: "daily", allocationScope: "selected" };
  assert.deepEqual(plan(choose(left, "salary")), ["stable", "daily", "selected"]);
  assert.deepEqual(plan(choose(choose(left, "owner_charge"), "operating")), ["stable", "daily", "selected"], "ومرة ثانية");
  // فاتورة محفوظة «على المالك» تُنقل إلى الإسطبل: تبقى لمرة واحدة على خيلها، لا شهرية على كل الخيل.
  const saved = { ...FRESH, expenseKind: "owner_charge", chargedTo: "owner", frequency: "once", allocationScope: "selected", horseIds: ["a"] };
  assert.deepEqual(plan(choose(saved, "operating")), ["stable", "once", "selected"]);
  // ما يُحفظ جانبًا للرجوع لا يُرسل إلى الخادم.
  assert.match(expenseForm, /submit: \(\{ beforeOwnerCharge: _before, countedAt, \.\.\.d \}, \{ requestId, ownership \}\) =>\s*execute\(\{\s*action: "expense\.save",/);
});

const KIND = { name: "expenseKind", label: "نوع المصروف", hintFor: stockPurchaseHint, options: [["operating", "التشغيل"], ["owner_charge", "مصروفات على المالك"], ["stock_purchase", "مشتريات المخزون"]] };
const expense = (values: Values) => plain(renderToStaticMarkup(createElement(FormView, { state: { ...emptyState(), horses: HORSES } as State, busy: false, onSubmit: () => {},
  form: { title: "", submit: async () => {}, openInventoryPurchases: () => {}, horses: true, note: "ملاحظة التكرار", values: { ...FRESH, ...values },
    fields: [KIND, { name: "name", label: "اسم المصروف", required: true }, { name: "cost", label: "التكلفة", type: "number", min: 0.01, required: true }] } } as unknown as Parameters<typeof FormView>[0])));

test("B-16: اختيار «مشتريات المخزون» يُبقي النافذة: سطر يقول السبب وزر يفتح تبويبها، بلا حقول ولا «حفظ»", () => {
  const stock = expense({ expenseKind: "stock_purchase", allocationScope: "selected" });
  assert.match(stock, /<small class="field-hint">شراء المخزون يسجل من مشتريات المخزون في المصروفات، لمنع تكرار الفاتورة<\/small>/);
  assert.match(stock, /<button class="button gold" type="button">مشتريات المخزون<\/button><\/form>/);
  assert.doesNotMatch(stock, /حفظ|اسم المصروف|التكلفة|ملاحظة التكرار|نجمة/);
  const operating = expense({});
  assert.match(operating, /اسم المصروف.*التكلفة.*<button class="button gold" type="submit">حفظ<\/button>/);
  assert.doesNotMatch(operating, /field-hint/);
  assert.match(expenseForm, /label: message\("expenseType"\),\s*hintFor: stockPurchaseHint,/);
  assert.match(app, /if \(photoBusy \|\| toStock \|\| stop\) return;/, "ولا يُحفظ شراء مصروفَ تشغيل");
  // لا انتقال مع اختيار النوع.
  assert.doesNotMatch(app, /value === "stock_purchase" && form\.openInventoryPurchases/);
});
test("B-16، D-131 (61): الانتقال إلى «مشتريات المخزون» يسأل عن المكتوب أولًا، واختيار النوع وحده ليس كتابة", () => {
  assert.match(expenseForm, /openInventoryPurchases: e \? undefined : \(\) => \{ afterWindows\(\(\) => setExpenseTab\("stock"\)\); \},/);
  assert.equal(formDirty(choose(FRESH, "stock_purchase"), FRESH), false);
  assert.equal(formDirty(choose({ ...FRESH, name: "شعير" }, "stock_purchase"), FRESH), true);
  // النافذة كما في App: تُغلق إن لم يُكتب فيها شيء (closeForm)، وإلا تبقى وتسأل؛ «تجاهل» يكمل الانتقال و«متابعة الكتابة» تلغيه.
  let tab = "other";
  const open = (values: Values) => { const win = { asked: false, leave: () => {} }; win.leave = registerWindow({ close: () => { if (formDirty(values, FRESH)) { win.asked = true; return false; } win.leave(); return true; } }); return win; };
  const toStock = () => { afterWindows(() => { tab = "stock"; }); };
  open(choose(FRESH, "stock_purchase")); toStock();
  assert.equal(tab, "stock", "بلا كتابة: ينتقل مباشرة");
  tab = "other";
  const typed = open(choose({ ...FRESH, name: "شعير" }, "stock_purchase")); toStock();
  assert.deepEqual([typed.asked, tab], [true, "other"], "يسأل أولًا");
  keepWindow(); typed.leave();
  return Promise.resolve().then(() => {
    assert.equal(tab, "other", "«متابعة الكتابة»: لا انتقال");
    const again = open(choose({ ...FRESH, cost: "50" }, "stock_purchase")); toStock(); again.leave();
    return Promise.resolve().then(() => assert.equal(tab, "stock", "«تجاهل»: ينتقل بعد الإغلاق"));
  });
});

test("B-30: شهر «المصروفات» و«الخيل» من بداية الحسابات إلى الشهر القادم، والدفعات والتقارير إلى الشهر الحالي", () => {
  const s = { ...emptyState(), settings: [{ id: "main", accountingStartDate: "2026-10-01" }] } as State;
  assert.deepEqual(["expenses", "horses", "income", "reports", "dashboard"].map((page) => monthRange(page, s, DAY)),
    [["2026-10", "2027-01"], ["2026-10", "2027-01"], ["2026-10", "2026-12"], ["2026-10", "2026-12"], ["2026-10", "2026-12"]].map(([min, max]) => ({ min, max })));
  assert.deepEqual(monthRange("expenses", s, "2026-01-31").max, "2026-02", "آخر يوم في الشهر");
  assert.equal(monthRange("expenses", emptyState(), DAY).min, "", "إسطبل بلا بداية حسابات: بلا حد أدنى كالتقارير");
  // الشهر القادم المختار في المصروفات لا ينتقل إلى الدفعات والتقارير، ويبقى في المصروفات.
  assert.deepEqual(["income", "expenses", "reports"].map((page) => monthInRange("2027-01", monthRange(page, s, DAY))), ["2026-12", "2027-01", "2026-12"]);
  assert.deepEqual([monthInRange("2031-05", monthRange("expenses", s, DAY)), monthInRange("2020-01", monthRange("reports", s, DAY)), monthInRange("2026-11", monthRange("reports", s, DAY))], ["2027-01", "2026-10", "2026-11"]);
  assert.match(app, /const months = monthRange\(tab, s, inventoryDay\), month = monthInRange\(chosenMonth, months\);/);
  assert.match(app, /label=\{message\("expenseMonth"\)\}\s*min=\{months\.min \|\| undefined\}\s*max=\{months\.max\}\s*value=\{month\}/);
  assert.match(app, /<MonthSelect label=\{message\("horseAccountMonth"\)\} min=\{months\.min \|\| undefined\} max=\{months\.max\} value=\{month\}/);
});
test("B-30: مصروف لمرة واحدة سُجّل بتاريخ خارج المدى يبقى شهره في منتقي المصروفات وحده، فيُوصل إليه ليُصحَّح", () => {
  const bill = (id: string, incurredAt: string, frequency = "once") => ({ id, name: id, cost: 10, frequency, incurredAt });
  const s = { ...emptyState(), settings: [{ id: "main", accountingStartDate: "2026-10-01" }], expenses: [bill("قديم", "2026-08-05"), bill("قادم", "2027-03-01"), bill("متكرر", "2029-01-01", "monthly")] } as State;
  assert.deepEqual([monthRange("expenses", s, DAY), monthRange("reports", s, DAY)], [{ min: "2026-08", max: "2027-03" }, { min: "2026-10", max: "2026-12" }]);
});

test("B-34: معاينة الشراء: «المتوفر بعد الإضافة: 21 كيس» كمية لا مبلغًا، والكسور كما هي", () => {
  const purchase = (currentStock: number, amount: number) => plain(renderToStaticMarkup(createElement(FormView, { busy: false, onSubmit: () => {},
    state: { ...emptyState(), mealTypes: [{ id: "m", name: "شعير", unit: "كيس", currentStock }] } as State,
    form: { title: "", submit: async () => {}, inventoryItem: "m", fields: [], values: { amount, total: 80 } } } as unknown as Parameters<typeof FormView>[0])));
  assert.match(purchase(20, 1), /المتوفر بعد الإضافة: 21 (?:<[^>]+>)*كيس/);
  assert.match(purchase(20.25, 0.5), /المتوفر بعد الإضافة: 20\.75 (?:<[^>]+>)*كيس/);
  assert.match(purchase(20, 1), /80\.00 ر\.س/, "والمبلغ بهللاته");
});

test("B-14: «صرف يدوي» لصنف له متوفر يُصرف، ولا يظهر لصنف نفد أو بالسالب", () => {
  assert.match(app, /\{m\.currentStock >= 0\.01 && <button onClick=\{\(\) => move\(m, "remove"\)\}>\{message\("exceptionalUse"\)\}<\/button>\}/);
  // أصغر كمية تُصرف 0.01، فالحد نفسه يفتح الزر.
  assert.match(app.slice(app.indexOf("const move ="), app.indexOf("const reconcileStock =")), /min: 0\.01,\s*\.\.\.\(type === "remove" \? \{ max: m\.currentStock \} : \{\}\),/);
});
