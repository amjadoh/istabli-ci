// إسطبلي (٢٢ ديسمبر ٢٠٢٦، تجربة السامسونج، الجولة ١): العطل 1 (خيل «ملك الإسطبل»)، والعطل 2 (بداية الحسابات)، والعطل 3 (نص يوم الخروج)،
// وD-125 (الاستعادة بتاريخ رجوع).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { ar } from "../src/i18n/ar";
import * as setup from "../src/stable-setup";
import { billingStartDate, defaultBillingMonth, horseFormPayload } from "../src/billing-start";
import * as rules from "../src/app-rules";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" }, staff: Actor = { ...admin, uid: "staff", role: "employee" };
const TODAY = "2026-12-22";
let seq = 0;
const run = (s: State, action: string, data: Record<string, unknown>, id?: string, day = TODAY, a = admin) =>
  applyCommand(s, a, { action, id, data, requestId: "phone_" + String(++seq).padStart(4, "0") }, day + "T09:00:00.000Z");
const stable = () => ({ ...emptyState(), owners: [{ id: "saad", displayName: "سعد" }] }) as State;
const form = (extra: Row | Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "", status: "private", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: "3000",
  billingPolicy: "per_day", paymentTiming: "start", feeding: [], ...extra });

test("العطل 1: خيل «ملك الإسطبل» يُحفظ بلا مالك ولا رسوم، والنموذج يخفي حقولهما", () => {
  const s = run(stable(), "horse.save", horseFormPayload(stable(), undefined, form(), TODAY, "admin"));
  assert.deepEqual([s.horses[0].status, s.horses[0].ownerId, s.horses[0].ownerName, s.horses[0].boardingFee], ["private", "", "", 0]);
  assert.deepEqual(horseAccount(s, s.horses[0], TODAY).items, []);
  assert.equal(rules.stableOwnedHorse({ status: "private" }), true);
  assert.equal(rules.stableOwnedHorse({ status: "boarding" }), false);
  const app = readFileSync("src/App.tsx", "utf8"), horseForm = app.slice(app.indexOf("const horseForm ="), app.indexOf("const mealForm ="));
  assert.equal(horseForm.split("hidden: stableOwnedHorse").length - 1, 5, "المالك، والرسوم، وشهر السريان، والأساس، والموعد");
});
test("العطل 1: التحويل بين «ملك الإسطبل» و«إيواء»، والخيل القديم بسجل مالك يبقى كما هو", () => {
  let s = run(stable(), "horse.save", horseFormPayload(stable(), undefined, form(), TODAY, "admin"));
  const id = s.horses[0].id;
  assert.throws(() => run(s, "horse.save", form({ status: "boarding" }), id), /السجل غير موجود/, "الإيواء يحتاج مالك خيل");
  s = run(s, "horse.save", form({ status: "boarding", ownerId: "saad", dueDate: "2027-01-01" }), id);
  assert.deepEqual([s.horses[0].ownerId, s.horses[0].ownerName], ["saad", "سعد"]);
  const back = horseFormPayload(s, s.horses[0], { ...s.horses[0], status: "private" }, TODAY, "admin");
  assert.equal(run(s, "horse.save", back, id).horses[0].ownerId, "");
  const old = { ...s, horses: [{ ...s.horses[0], status: "private", dueDate: "", ownerId: "saad", ownerName: "سعد" }] } as State;
  const kept = run(old, "horse.save", horseFormPayload(old, old.horses[0], { ...old.horses[0], name: "نجمة ٢" }, TODAY, "admin"), id);
  assert.deepEqual([kept.horses[0].ownerId, kept.horses[0].name], ["saad", "نجمة ٢"]);
});

test("العطل 2: شهر بداية الحسابات المعروض هو المرسل، فخيل دخل قبله يبدأ حسابه منه (0 متأخر بدل 9,000)", () => {
  const month = setup.initialAccountingMonth(stable(), TODAY);
  assert.equal(month, "2026-12");
  const data = setup.stableSetupData({ dueTiming: "start", basis: "per_day", month }, { dueTiming: "", basis: "", month: "" });
  assert.deepEqual(data, { boardingDueTiming: "start", boardingBasis: "per_day", accountingStartMonth: "2026-12" });
  const s = run(stable(), "stable.setup", data);
  const start = defaultBillingMonth(s, "2026-10-01", TODAY);
  assert.equal(start, "2026-12");
  const h = run(s, "horse.save", form({ name: "سهم", status: "boarding", ownerId: "saad", entryDate: "2026-10-01", dueDate: billingStartDate("2026-10-01", start) }));
  assert.equal(horseAccount(h, h.horses[0], TODAY).charged, 3000);
});
test("العطل 2: إسطبل عليه حسابات سابقة بلا بداية محفوظة: لا يُسقط حفظ التجهيز شيئًا منها، والبداية المحفوظة كما هي", () => {
  const s = run(stable(), "horse.save", form({ status: "boarding", ownerId: "saad", entryDate: "2026-10-05", dueDate: "2026-10-05" }));
  assert.equal(setup.initialAccountingMonth(s, TODAY), "2026-10");
  const before = horseAccount(s, s.horses[0], TODAY).outstanding;
  const after = run(s, "stable.setup", setup.stableSetupData({ dueTiming: "start", basis: "per_day", month: "2026-10" }, { dueTiming: "", basis: "", month: "" }));
  assert.equal(horseAccount(after, after.horses[0], TODAY).outstanding, before);
  assert.equal(setup.initialAccountingMonth({ ...s, settings: [{ id: "main", accountingStartDate: "2026-09-10" }] } as State, TODAY), "2026-09");
});

test("العطل 3 (D-106): نص إخراج الخيل يقول إن يوم الخروج لا يُحتسب", () => {
  assert.match(ar.theHorseSFinancialHistoryIsRetained, /لا يُحتسب يوم الخروج/);
  assert.doesNotMatch(ar.theHorseSFinancialHistoryIsRetained, /ويشمل/);
});

/** «غيمة» 3,100 بالأيام، دخلت 1/12 وخرجت 21/12. */
function away() {
  const s = run(stable(), "horse.save", form({ name: "غيمة", status: "boarding", ownerId: "saad", boardingFee: 3100 }), undefined, "2026-12-01");
  return run(s, "horse.checkout", { exitDate: "2026-12-21", exitReason: "customer_request" }, s.horses[0].id, "2026-12-21");
}
test("D-125: الاستعادة تحتاج تاريخ رجوع بين الخروج واليوم وفي شهر مفتوح", () => {
  const s = away(), id = s.horses[0].id;
  assert.throws(() => run(s, "horse.restore", {}, id), /حدد تاريخ رجوع الخيل/);
  assert.throws(() => run(s, "horse.restore", { entryDate: "2026-12-20" }, id), /بين تاريخ الخروج واليوم/);
  assert.throws(() => run(s, "horse.restore", { entryDate: "2026-12-23" }, id), /بين تاريخ الخروج واليوم/);
  const closed = { ...s, financialPeriods: [{ id: "2026-12", closed: true, summary: { horses: [] } }] } as State;
  assert.throws(() => run(closed, "horse.restore", { entryDate: "2026-12-22" }, id, "2027-01-03"), /مقفل/);
});
test("المراجعة: رجوع في شهر فُتح للتعديل وبعده شهر مقفل يُرفض: كان يحتسب 3,100 عن ديسمبر المقفل في الكشف وتقريره 0", () => {
  const day = "2027-01-05";
  let s = run(stable(), "horse.save", form({ name: "غيمة", status: "boarding", ownerId: "saad", boardingFee: 3100, entryDate: "2026-11-01", dueDate: "2026-11-01" }), undefined, "2026-11-01");
  const id = s.horses[0].id;
  s = run(s, "horse.checkout", { exitDate: "2026-11-20", exitReason: "customer_request" }, id, "2026-11-20");
  s = run(s, "finance.rollover", {}, undefined, day);
  s = run(s, "finance.reopen", { month: "2026-11", reason: "تصحيح" }, undefined, day);
  assert.deepEqual(s.financialPeriods.filter((p) => p.closed).map((p) => p.id), ["2026-12"]);
  assert.throws(() => run(s, "horse.restore", { entryDate: "2026-11-25" }, id, day), /مقفل/);
  // بتاريخ في الشهر الحالي يُقبل، وبعد فتح ديسمبر يُقبل تاريخ نوفمبر.
  assert.equal(run(s, "horse.restore", { entryDate: day }, id, day).horses[0].status, "boarding");
  s = run(s, "finance.reopen", { month: "2026-12", reason: "تصحيح" }, undefined, day);
  assert.equal(run(s, "horse.restore", { entryDate: "2026-11-25" }, id, day).horses[0].status, "boarding");
});
test("D-125: رجوع 22/12 = 30 يومًا (3,000)، وتراجع عن إخراج بالخطأ بتاريخ الخروج نفسه = 31 يومًا (3,100)", () => {
  const s = away(), id = s.horses[0].id;
  const total = (x: State) => horseAccount(x, x.horses[0], TODAY).charged;
  assert.equal(total(run(s, "horse.restore", { entryDate: "2026-12-22" }, id)), 3000);
  assert.equal(total(run(s, "horse.restore", { entryDate: "2026-12-21" }, id)), 3100);
});
test("D-125 / D-032: الموظف يستعيد بتاريخ اليوم، ولا يغيّر بتاريخ سابق مبلغًا في الكشف", () => {
  const s = away(), id = s.horses[0].id;
  assert.equal(run(s, "horse.restore", { entryDate: TODAY }, id, TODAY, staff).horses[0].status, "boarding");
  assert.throws(() => run(s, "horse.restore", { entryDate: "2026-12-21" }, id, TODAY, staff), /اطلب من مالك الإسطبل أو نائبه/);
});
