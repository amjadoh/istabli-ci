// إسطبلي (T-109، D-112): مصروف أو خدمة منسية تاريخها في شهر مقفل: المبلغ في الشهر المفتوح، ومعه تاريخه الأصلي، ومالك الإسطبل يقدر يفتح الشهر بدلها. المتوقع محسوب باليد.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, employeeLedger, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { horseAccount } from "../functions/src/accounts";
import { financialSummary } from "../functions/src/finance";
import { expensePreviousOwners } from "../src/app-rules";
import { lateEntryMonth } from "../functions/src/staff-rules";
import { countTimes } from "../functions/src/service-times";

const TODAY = "2026-12-24", NOW = TODAY + "T09:00:00.000Z";
mock.timers.enable({ apis: ["Date"], now: new Date(NOW) });
const { HorseServicesPanel } = await import("../src/services-ui");
const { LateEntryNotice, lateEntry } = await import("../src/late-entry");
const { statementRows } = await import("../src/statement-export");
const { datedName } = await import("../src/item-names");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "groom", role: "employee", displayName: "موظف" };
const H = "najma_horse", CLOSED = /هذا الشهر محفوظ ومقفل/, HOOF = { id: "hoof", kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 100, active: true };
let seq = 0;
const run = (s: State, action: string, data: Record<string, any> = {}, id?: string, actor = admin, day = TODAY) =>
  applyCommand(s, actor, { action, ...(id ? { id } : {}), requestId: "t109_" + ++seq, data } as any, day + "T09:00:00.000Z");
const horse = (extra: object = {}) => ({ name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: "2026-10-05", dueDate: "2026-10-05", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start", feeding: [], ...extra });
/** أكتوبر ونوفمبر مقفلان، واليوم 24 ديسمبر. */
function base(start = "2026-10-01"): State {
  let s: State = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] as any, services: [HOOF] as any,
    settings: [{ id: "main", accountingStartDate: start, inventoryPurchasesFromExpenses: true }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: horse() } as any, "2026-10-05T09:00:00.000Z");
  s = run(s, "finance.rollover", {}, undefined, admin, "2026-11-01");
  s = run(s, "finance.rollover", {}, undefined, admin, "2026-12-01");
  assert.deepEqual(s.financialPeriods.filter((p) => p.closed).map((p) => p.id).sort(), ["2026-10", "2026-11"]);
  return s;
}
const cost = (extra: object = {}) => ({ name: "سباكة", cost: 300, frequency: "once", expenseKind: "operating", expenseCategory: "other", chargedTo: "stable", allocationScope: "all_active", horseIds: [], incurredAt: "2026-11-10", ...extra });
const vet = (extra: object = {}) => cost({ name: "بيطري", cost: 400, chargedTo: "owner", allocationScope: "selected", horseIds: [H], ...extra });
const shoe = (extra: object = {}) => ({ serviceId: "hoof", horseId: H, date: "2026-11-10", quantity: 2, expectedUnitPrice: 100, ...extra });
const DEC = { countedMonth: "2026-12" };
const figures = (s: State, m: string) => { const f = financialSummary(s, m, TODAY); return { other: f.other, billed: f.recoveries, services: f.services }; };

test("مصروف نوفمبر المنسي: 300 في ديسمبر ومعه 10/11/2026، وتقرير نوفمبر كما هو", () => {
  const s = base(), november = JSON.stringify(s.financialPeriods.find((p) => p.id === "2026-11"));
  const after = run(s, "expense.save", cost(DEC)), e = after.expenses[0];
  assert.deepEqual([e.incurredAt, e.originalDate, e.cost], [TODAY, "2026-11-10", 300]);
  assert.deepEqual([figures(after, "2026-11"), figures(after, "2026-12")], [{ other: 0, billed: 0, services: 0 }, { other: 300, billed: 0, services: 0 }]);
  assert.equal(JSON.stringify(after.financialPeriods.find((p) => p.id === "2026-11")), november);
  // «دفعها الإسطبل»: السداد يوم تسجيله، لا في شهر مقفل.
  const paid = run(s, "expense.save", vet({ ...DEC, chargedTo: "stable", paidBy: "stable" }));
  assert.deepEqual([paid.expensePayments[0].paidAt, paid.expensePayments[0].period, paid.expensePayments[0].amount], [TODAY, "2026-12", 400]);
});
test("بلا عرض التنبيه (نسخة أقدم)، أو تغيّر الشهر والنموذج مفتوح، أو قبل بداية الحسابات: يُرفض", () => {
  const s = base("2026-11-01");
  for (const [action, data] of [["expense.save", cost()], ["service.record", shoe()]] as const) {
    assert.throws(() => run(s, action, data), CLOSED);
    assert.throws(() => run(s, action, { ...data, countedMonth: "2026-11" }), CLOSED);
    // عُرض «ديسمبر» وحُفظ بعد منتصف ليل 31 ديسمبر.
    assert.throws(() => run(s, action, { ...data, ...DEC }, undefined, admin, "2027-01-01"), CLOSED);
  }
  const early = { ...base("2026-11-01") };
  assert.throws(() => run(early, "expense.save", cost({ ...DEC, incurredAt: "2026-10-20" })), /التاريخ قبل بداية الحسابات/);
  assert.throws(() => run(early, "service.record", shoe({ ...DEC, date: "2026-10-20" })), /التاريخ قبل بداية الحسابات/);
  // تاريخ في الشهر المفتوح لا يتأثر، ولا يُكتب له تاريخ أصلي.
  const open = run(s, "expense.save", cost({ ...DEC, incurredAt: "2026-12-03" })).expenses[0];
  assert.deepEqual([open.incurredAt, "originalDate" in open], ["2026-12-03", false]);
});
test("التعديل: الاسم وحده يُبقي التاريخين، وتاريخ مفتوح يزيل الأصلي، ومن فتح الشهر ينقله إليه", () => {
  let s = run(base(), "expense.save", cost(DEC)); const id = s.expenses[0].id, dates = () => { const e = s.expenses[0]; return [e.name, e.incurredAt, e.originalDate]; };
  s = run(s, "expense.save", cost({ name: "سباكة الحمام", incurredAt: TODAY }), id); assert.deepEqual(dates(), ["سباكة الحمام", TODAY, "2026-11-10"]);
  s = run(s, "expense.save", cost({ ...DEC, incurredAt: "2026-11-12" }), id); assert.deepEqual(dates(), ["سباكة", TODAY, "2026-11-12"]);
  s = run(s, "expense.save", cost({ incurredAt: "2026-12-02" }), id); assert.deepEqual(dates(), ["سباكة", "2026-12-02", undefined]);
  s = run(s, "expense.save", cost({ ...DEC }), id);
  s = run(s, "finance.reopen", { month: "2026-11", reason: "مصروف منسي" });
  s = run(s, "expense.save", cost(), id); assert.deepEqual(dates(), ["سباكة", "2026-11-10", undefined]);
  assert.deepEqual([figures(s, "2026-11").other, figures(s, "2026-12").other], [300, 0]);
});
test("على المالك: 400 مطالبة ديسمبر على كشفه وملفه بتاريخها الأصلي، والمالك والموظف يريانه كذلك", () => {
  const s = run(base(), "expense.save", vet(DEC)), h = s.horses[0];
  assert.deepEqual([figures(s, "2026-11").billed, figures(s, "2026-12").billed], [0, 400]);
  const item = (state: State) => horseAccount(state, state.horses[0], TODAY).items.find((x) => x.kind === "expense")!;
  for (const state of [s, visibleState(s, { uid: "u", role: "owner", displayName: "فهد", ownerRecordId: "fahd" }), { ...s, ...employeeLedger(s) } as State])
    assert.deepEqual([item(state).amount, item(state).month, item(state).incurredAt, item(state).originalDate], [400, "2026-12", TODAY, "2026-11-10"]);
  assert.ok(statementRows(s, "fahd", TODAY).some((r) => r[1] === "بيطري (تاريخه الأصلي 10/11/2026)" && r[3] === 400));
  assert.deepEqual(h.careLog, [{ id: s.expenses[0].id, date: "2026-11-10", name: "بيطري", by: "owner" }], "سجل العلاج بتاريخ الزيارة");
  // راتب محمّل على الخيل منسي: التاريخ يصل الموظف، والاسم لا (P-047).
  const wage = { ...s, ...employeeLedger(run(base(), "expense.save", vet({ ...DEC, name: "راتب السائس", expenseCategory: "salary" }))) } as State;
  assert.deepEqual([item(wage).originalDate, /راتب/.test(JSON.stringify(wage.expenses))], ["2026-11-10", false]);
});
test("خدمة بيد: 200 في ديسمبر، وسعرها وعددها ووجود الخيل بتاريخها الأصلي، وإلغاؤها في شهر تسجيلها", () => {
  let s = base();
  s.horses[0].services = [{ serviceId: "hoof", name: "حدوة", billing: "per_use", unit: "time", history: [{ month: "2026-11", price: 90 }, { month: "2026-12", price: 100 }], timesHistory: [{ month: "2026-11", times: 2 }] }] as any;
  assert.throws(() => run(s, "service.record", shoe(DEC)), /تغيّر سعر الخدمة/, "سعر نوفمبر 90 لا 100");
  assert.throws(() => run(s, "service.record", shoe({ ...DEC, quantity: 3, expectedUnitPrice: 90 })), /اكتمل عدد مرات الخدمة/, "اتفق على مرتين في نوفمبر");
  assert.throws(() => run(base("2026-09-01"), "service.record", shoe({ ...DEC, date: "2026-10-04" })), /لم يكن في الإسطبل/, "دخل 5 أكتوبر");
  s = run(s, "service.record", shoe({ ...DEC, expectedUnitPrice: 90 })); const c = s.horses[0].serviceCharges[0];
  assert.deepEqual([c.amount, c.date, c.originalDate], [180, TODAY, "2026-11-10"]);
  assert.deepEqual([figures(s, "2026-11").services, figures(s, "2026-12").services], [0, 180]);
  assert.deepEqual([countTimes(s.horses[0], "hoof", "2026-11").done, countTimes(s.horses[0], "hoof", "2026-12").done], [2, 0]);
  assert.throws(() => run(s, "service.record", shoe({ ...DEC, date: "2026-11-20", quantity: 1, expectedUnitPrice: 90 })), /اكتمل عدد مرات الخدمة/, "وعدد نوفمبر اكتمل بها");
  s = run(s, "service.record.cancel", { chargeId: c.id, reason: "خطأ" }, H); assert.equal(figures(s, "2026-12").services, 0);
});
test("شهر مفتوح للتعديل وبعده شهر مقفل: الخدمة تُحتسب اليوم، والمصروف في شهره المفتوح كما كان", () => {
  const s = run(base(), "finance.reopen", { month: "2026-10", reason: "تصحيح" });
  assert.throws(() => run(s, "service.record", shoe({ date: "2026-10-20" })), /يلزم فتحه للتعديل/);
  const c = run(s, "service.record", shoe({ ...DEC, date: "2026-10-20" })).horses[0].serviceCharges[0];
  assert.deepEqual([c.date, c.originalDate], [TODAY, "2026-10-20"]);
  const e = run(s, "expense.save", cost({ incurredAt: "2026-10-20" })).expenses[0]; assert.deepEqual([e.incurredAt, e.originalDate], ["2026-10-20", undefined]);
  // وعلى الموظف: ما فتحه مالك الإسطبل مقفل، فيُحتسب مصروفه اليوم.
  assert.throws(() => run(s, "expense.save", cost({ incurredAt: "2026-10-20" }), undefined, staff), CLOSED);
  assert.equal(run(s, "expense.save", cost({ ...DEC, incurredAt: "2026-10-20" }), undefined, staff).expenses[0].originalDate, "2026-10-20");
});
/** نقل «يبقى» يوم 10 ديسمبر من فهد إلى سعد. */
const moved = () => run(base(), "horse.save", horse({ ownerId: "saad", ownerTransfer: "keep" }), H, admin, "2026-12-10");
const owed = (s: State, owner: string) => horseAccount(s, s.horses[0], TODAY, "2026-12-31", owner).items.filter((x) => x.kind === "expense" || x.id.startsWith("service_charge_")).reduce((n, x) => n + x.amount, 0);
test("خيل كان يومها على مالك آخر: الاختيار نفسه (D-121) للمصروف وللخدمة، وكل واحد يرى ما عليه وحده", () => {
  for (const [action, data, sum] of [["expense.save", vet(DEC), 400], ["service.record", shoe(DEC), 200]] as const) {
    for (const [billedOwner, fahd, saad] of [["previous", sum, 0], ["current", 0, sum]] as const) {
      const s = run(moved(), action, { ...data, billedOwner });
      assert.deepEqual([owed(s, "fahd"), owed(s, "saad")], [fahd, saad], action + " " + billedOwner);
      // المالك الحالي يقرأ وثيقة خيله وحدها، بلا فترات الملاك.
      const mine = visibleState(s, { uid: "u", role: "owner", displayName: "سعد", ownerRecordId: "saad" });
      assert.equal(owed(mine, "saad"), saad, "شاشة سعد");
      assert.doesNotMatch(JSON.stringify(mine.horses), /فهد|"fahd"/);
      const f = figures(s, "2026-12"); assert.equal(f.billed + f.services, sum, "إيراد ديسمبر مرة واحدة");
    }
    assert.throws(() => run(base(), action, { ...data, billedOwner: "previous" }), /لا يوجد مالك سابق لهذا الخيل/);
  }
  // تعديل الاسم وحده لا ينقله إلى المالك الحالي: النموذج يقرأ المالك من التاريخ الأصلي، ويرسل الاختيار نفسه.
  let edited = run(moved(), "expense.save", { ...vet(DEC), billedOwner: "previous" }); const saved = edited.expenses[0], form = { ...saved, expenseKind: "owner_charge", countedAt: saved.incurredAt };
  assert.deepEqual(expensePreviousOwners(edited, form), [], "لم يتغيّر تاريخه ولا خيله: لا سؤال (T-157)"); assert.deepEqual(expensePreviousOwners(edited, { ...form, incurredAt: "2026-11-12" }).map((x) => x.previous), ["فهد"]); assert.deepEqual(expensePreviousOwners(edited, { ...form, incurredAt: "2026-12-15" }), []);
  edited = run(edited, "expense.save", { ...vet({ name: "كشف", incurredAt: saved.incurredAt }), billedOwner: "previous" }, saved.id);
  assert.deepEqual([owed(edited, "fahd"), owed(edited, "saad"), edited.expenses[0].originalDate], [400, 0, "2026-11-10"]);
  assert.match(readFileSync("src/App.tsx", "utf8"), /expensePreviousOwners\(\{ \.\.\.d, countedAt \}\)/);
  // بلا اختيار: يُطلب، ولا يقع على المالك الحالي (D-148، أحكام المراجعة، 7).
  assert.throws(() => run(moved(), "service.record", shoe(DEC)), /اختر المالك/);
  // سُجّل ثم نُقل الخيل في اليوم نفسه: ما وقع في نوفمبر على من كان الخيل باسمه.
  let s = run(run(base(), "expense.save", vet(DEC)), "service.record", shoe(DEC));
  s = run(s, "horse.save", horse({ ownerId: "saad", ownerTransfer: "keep" }), H); assert.deepEqual([owed(s, "fahd"), owed(s, "saad")], [600, 0]);
});
test("ما يعرضه النموذج هو ما يفعله الخادم، للإدارة وللموظف وللمصروف وللخدمة", () => {
  const plain = base(), reopened = run(plain, "finance.reopen", { month: "2026-10", reason: "تصحيح" });
  for (const [name, s] of [["مقفلان", plain], ["أكتوبر مفتوح", reopened]] as const) for (const actor of [admin, staff]) for (const day of ["2026-10-20", "2026-11-10", "2026-12-03", TODAY]) for (const service of [false, true]) {
    const seen = visibleState(s, actor), shown = lateEntryMonth(seen, actor.role, day, NOW, service);
    let refused = false;
    try { if (service) run(s, "service.record", shoe({ date: day }), undefined, actor); else run(s, "expense.save", cost({ incurredAt: day }), undefined, actor); } catch { refused = true; }
    assert.equal(!!shown, refused, `${name} ${actor.role} ${day} ${service ? "خدمة" : "مصروف"}`);
  }
  assert.equal(lateEntryMonth(plain, "admin", "2026-09-20", NOW), "", "قبل بداية الحسابات: رسالة الخادم");
  assert.equal(lateEntryMonth(plain, "admin", "", NOW), "");
  // أول ديسمبر قبل أن يُقفل نوفمبر: الأمر التالي يقفله، فيُقال ذلك قبل الحفظ.
  const pending = run(run({ ...base(), financialPeriods: [] } as State, "finance.rollover", {}, undefined, admin, "2026-11-20"), "expense.save", cost({ incurredAt: "2026-11-20" }), undefined, admin, "2026-11-20");
  assert.equal(lateEntryMonth(pending, "admin", "2026-11-10", "2026-12-01T09:00:00.000Z"), "2026-11");
});
test("التنبيه بنصه، وزر فتح الشهر لمالك الإسطبل ونائبه وحدهما وبسبب مكتوب", async () => {
  const calls: any[] = [], late = lateEntry(base(), "admin", "2026-11-10")!, act = async (...x: any[]) => { calls.push(x); return true; };
  const page = screen(LateEntryNotice, { late, onReopen: act });
  assert.match(page.text(), /^هذا التاريخ في شهر مقفل\. يُحتسب المبلغ في ديسمبر 2026 ويظهر معه تاريخه الأصلي\./);
  await page.press("فتح نوفمبر 2026 للتعديل");
  assert.equal(page.button("فتح نوفمبر 2026 للتعديل").disabled, true, "السبب مطلوب");
  await page.fill("سبب التعديل (مطلوب)", "فاتورة منسية"); await page.press("فتح نوفمبر 2026 للتعديل");
  assert.deepEqual(calls, [["finance.reopen", undefined, { month: "2026-11", reason: "فاتورة منسية" }]]);
  assert.deepEqual(screen(LateEntryNotice, { late }).buttons(), [], "الموظف يقرأ التنبيه بلا زر");
  assert.doesNotMatch(screen(LateEntryNotice, { late, free: true }).text(), /المبلغ/);
  const after = lateEntry(run(base(), "finance.reopen", { month: "2026-10", reason: "تصحيح" }), "admin", "2026-10-20", true)!;
  assert.match(screen(LateEntryNotice, { late: after }).text(), /بعد هذا التاريخ شهر مقفل \(نوفمبر 2026\)/);
});
test("تسجيل الخدمة من بطاقة الخيل: التنبيه، وسؤال المالك، والمرسل يقبله الخادم، والسطر بتاريخه الأصلي", async () => {
  let s = moved(); const props: any = { state: s, horse: s.horses[0], actor: admin, act: async (action: string, id: string | undefined, data: any) => { s = run(s, action, data, id); props.state = s; props.horse = s.horses[0]; return true; } };
  const page = screen(HorseServicesPanel, props);
  await page.press("تسجيل خدمة حسب عدد المرات"); assert.doesNotMatch(page.text(), /شهر مقفل|على أي مالك/);
  await page.fill(/^التاريخ/, "2026-11-10");
  assert.match(page.text(), /هذا التاريخ في شهر مقفل\. يُحتسب المبلغ في ديسمبر 2026/); assert.match(page.text(), /على أي مالك تُسجَّل الخدمة؟.*كان المالك فهد، والمالك الحالي سعد/);
  await page.press("تسجيل");
  assert.deepEqual([owed(s, "fahd"), owed(s, "saad")], [100, 0]);
  assert.match(page.text(), /حدوة · .*24\/12 · تاريخه الأصلي 10\/11\/2026/);
});
test("النماذج والملفات: كل نموذج مصروف يعرض التنبيه، والقوائم والملفات تكتب التاريخ الأصلي", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  assert.equal(app.match(/lateEntry: \{ role: staffLedger \? "employee" : a\?\.role, day: \(v\) =>/g)?.length, 2, "مصروف جديد، ومصروف على الخيل");
  assert.equal(app.match(/reopen: can\("monthReopen"\) \? act : undefined/g)?.length, 2);
  assert.match(app, /onSubmit\(\{ \.\.\.v, \.\.\.lockedValues, \.\.\.\(late \? \{ countedMonth: late\.counted \} : \{\}\) \}, owner\?\.ownership \|\| \{\}\)/);
  assert.match(app, /\{e\.originalDate && <p className="muted small original-date">\{originalDateText\(e\)\}<\/p>\}/);
  assert.equal(readFileSync("src/export.ts", "utf8").match(/datedName\(savedName\(e\.name, e\), e\)/g)?.length, 2);
  assert.match(readFileSync("src/account-ui.tsx", "utf8"), /\{x\.originalDate && <p className="muted small original-date">\{originalDateText\(x\)\}<\/p>\}/);
  assert.deepEqual([datedName("بيطري", { originalDate: "2026-11-10" }), datedName("بيطري", {}), datedName("بيطري")], ["بيطري (تاريخه الأصلي 10/11/2026)", "بيطري", "بيطري"]);
});
