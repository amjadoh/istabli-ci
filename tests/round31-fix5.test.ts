// إسطبلي (الجولة ٣١، الإصلاح الخامس): أحكام المدير ١–٩ على مراجعة الدورة الرابعة (round31-review-pass4) وملاحظات Codex الرابعة
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// (round31-codex-pass4). كل اختبار بأوامر الخادم نفسها (applyCommand) وبفحص النموذج نفسه (src/billing-start).
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, HORSE_CHANGED_SINCE_OPENED, EXPENSE_AMOUNT_STAFF, EXPENSE_OWNER_BILLED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { agreedSchedule } from "../functions/src/service-schedule";
import { horseFormRevision } from "../functions/src/horse-revision";
import { describeServerMessage, renderServerMessage, serverMessageKey } from "../functions/src/server-messages";
import { billingStartDate, closedMonthsCharge, defaultBillingMonth, horseFormCheck, horseFormPayload } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const at = (day: string) => day + "T09:00:00Z";
const H = "f5_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-f5] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State, id = H) => s.horses.find((x) => x.id === id)!;
let seq = 0;
const rid = (p: string) => `f5_${p}_${++seq}`;
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
// إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): نص قاعدة الموظف صار «مبلغًا مسجّلًا في كشف الحساب» (المقياس كل البنود)؛ المبلغ كما هو.
const changesDue = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
const ownerDue = (s: State, ownerId: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => { const a = horseAccount(s, h, day); return n + a.arrears + a.dueNow; }, 0) * 100) / 100;
/** قيم النموذج كما يفتحها App.tsx لخيل محفوظ: الخيل، و«رصيد سابق» المحفوظ، وبصمة الحقول لحظة الفتح. */
const formOf = (h: Row) => ({ ...h, openingAmount: Number(h.openingBalance?.amount) > 0 ? String(h.openingBalance.amount) : "", formRevision: horseFormRevision(h) });
const saveForm = (s: State, values: Row, day: string, actor = admin, instant = at(day)) =>
  applyCommand(s, actor, { action: "horse.save", id: H, requestId: rid("form"), data: horseFormPayload(s, horse(s), values, day, actor.role) }, instant);

test("الحكم ١ (E): البصمة من حقول النموذج: تسجيل الخدمة المجدولة لا يمنع الحفظ، والنموذج القديم يُرفض، وإعادة الفتح تفك المنع", () => {
  // «تمشية» مجدولة الجمعة 09:00؛ النموذج فُتح الجمعة 20 نوفمبر 08:00 قبل تسجيل الموعد، والحفظ بعده (10:00) يسجّله الخادم أولًا.
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 0 }, "2026-11-01");
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية", billing: "per_use", unit: "session", history: [{ month: "2026-11", price: 50 }],
    ...agreedSchedule({ mode: "auto", days: [5], time: "09:00" }, "2026-11-19T05:00:00Z") }];
  const opened = formOf(horse(s));
  const noted = saveForm(s, { ...opened, notes: "ملاحظة" }, "2026-11-20", admin, "2026-11-20T10:00:00Z");
  assert.equal(horse(noted).notes, "ملاحظة");
  assert.ok(horse(noted).updatedAt !== horse(s).updatedAt && ((horse(noted).serviceCharges || []) as Row[]).length > 0, "الموعد سُجّل والحفظ قُبل");
  // النموذج القديم بعد أن صفّر النائب «رصيد سابق» 450: يُرفض، والرصيد يبقى 0؛ وفحص النموذج يعرض الرفض نفسه قبل الحفظ.
  const o = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const stale = formOf(horse(o));
  const cleared = saveForm(o, { ...formOf(horse(o)), openingAmount: "0" }, "2026-11-03", deputy);
  assert.equal(horse(cleared).openingBalance, undefined);
  const r = tryRun(() => saveForm(cleared, { ...stale, notes: "ملاحظة" }, "2026-11-04"));
  assert.equal(r.error, HORSE_CHANGED_SINCE_OPENED);
  assert.equal(horseFormCheck(cleared, { ...stale, notes: "ملاحظة" }, "2026-11-04").problem, HORSE_CHANGED_SINCE_OPENED);
  // إعادة الفتح تُقبل.
  assert.equal(horse(saveForm(cleared, { ...formOf(horse(cleared)), notes: "ملاحظة" }, "2026-11-04")).notes, "ملاحظة");
  // أمر يغيّر حقلًا من النموذج (تغيير المالك) يُفشل النموذج القديم كذلك.
  const moved = saveForm(cleared, { ...formOf(horse(cleared)), ownerId: "saad", ownerTransfer: "move" }, "2026-11-04");
  assert.equal(tryRun(() => saveForm(moved, { ...formOf(horse(cleared)), notes: "ب" }, "2026-11-05")).error, HORSE_CHANGED_SINCE_OPENED);
});

test("الحكم ٢ (A): إخراج الخيل بتاريخ سابق من الموظف يمر بالحارس A؛ بتاريخ اليوم تسجيل؛ ومالك الإسطبل كما هو", () => {
  const s = add(stable(), { paymentTiming: "start", billingPolicy: "per_day" }, "2026-12-01"); // 600 حلّت 1 ديسمبر
  const checkout = (actor: Actor, exitDate: string, x = s) => tryRun(() => applyCommand(x, actor, { action: "horse.checkout", id: H, requestId: rid("out"),
    data: { exitReason: "customer_request", exitDate } }, at("2026-12-20")));
  const past = checkout(employee, "2026-12-02");
  const todayExit = checkout(employee, "2026-12-20");
  const owner = checkout(admin, "2026-12-02");
  seen("الحكم ٢ [الموظف 2 ديسمبر، الموظف اليوم، مالك الإسطبل 2 ديسمبر]", [past.error || "قُبل", todayExit.error || ownerDue(todayExit.state!, "fahad", "2026-12-20"),
    owner.error || ownerDue(owner.state!, "fahad", "2026-12-20")]);
  assert.equal(past.error, changesDue("580.65"));
  assert.equal(todayExit.error, "");
  assert.equal(owner.error, "");
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): المقياس صار كل بنود الكشف، فإخراج بتاريخ سابق يغيّر إيواء ديسمبر الذي لم يحل («آخر كل
  // شهر») يُرفض أيضًا (كان يُقبل لأن المقياس ما حلّ موعده وحده)؛ ومن مالك الإسطبل يُقبل.
  const end = add(stable(), { billingPolicy: "per_day" }, "2026-12-01");
  const quiet = checkout(employee, "2026-12-02", end);
  seen("الحكم ٢ [آخر كل شهر، إخراج 2 ديسمبر]", [quiet.error || "قُبل", ownerDue(end, "fahad", "2026-12-20")]);
  assert.equal(quiet.error, changesDue("580.65"));
  assert.equal(checkout(admin, "2026-12-02", end).error, "");
});

test("الحكم ٢ (فجوة من الصنف نفسه): الموظف لا يصحح قرار خدمة مجدولة سابقًا فيغيّر مستحقًا حلّ موعده؛ القرار الأول تسجيل", () => {
  // «أول كل شهر»: خدمة يوم 1 يناير (جمعة) تستحق يومها؛ ما قبل ذلك من الشهر يستحق أول الشهر التالي فلا يحل في شهره المفتوح.
  let s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, paymentTiming: "start" }, "2026-12-01");
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية", billing: "per_use", unit: "session", history: [{ month: "2026-12", price: 50 }],
    ...agreedSchedule({ mode: "auto", days: [5], time: "09:00" }, "2026-12-31T05:00:00Z") }];
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: rid("touch"), data: horseFormPayload(s, horse(s), formOf(horse(s)), "2027-01-01", "admin") }, "2027-01-01T10:00:00Z");
  const record = ((horse(s).serviceCharges || []) as Row[]).find((r) => r.source === "scheduled")!;
  const perform = (x: State, actor: Actor, decision: string, version: number, day: string) => tryRun(() => applyCommand(x, actor, { action: "service.performance", id: H,
    requestId: rid("perf"), data: { chargeId: record.id, decision, version, reason: "تصحيح", quantity: 1 } }, at(day)));
  const first = perform(s, employee, "done", record.version, "2027-01-01");
  assert.equal(first.error, "", "القرار الأول تسجيل");
  const doneRecord = ((horse(first.state!).serviceCharges || []) as Row[]).find((r) => r.id === record.id)!;
  const correction = perform(first.state!, employee, "skip", doneRecord.version, "2027-01-05");
  const byOwner = perform(first.state!, admin, "skip", doneRecord.version, "2027-01-05");
  seen("الحكم ٢ [تصحيح الموظف، تصحيح مالك الإسطبل]", [correction.error || "قُبل", byOwner.error || "قُبل"]);
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٢): صار حارس التصحيح «يغيّر مبلغًا مسجّلًا» (حلّ موعده أو لم يحل أو سُدّد) برسالته، بدل حارس
  // «ما حلّ موعده» (A) في الإصلاح الخامس. المبلغ نفسه 50.
  assert.equal(correction.error, "تصحيح هذه الخدمة يغيّر مبلغًا مسجّلًا (50.00 ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.");
  assert.equal(byOwner.error, "");
});

test("الحكم ٣ (B): أول أمر من الشهر الجديد والشهر السابق مفتوح: معاينة الموظف 600 = الحفظ 600", () => {
  const s = add(stable(), { entryDate: "2026-10-01", dueDate: "2026-10-01" }, "2026-11-20", admin, "f5_other");
  const view = visibleState(s, employee);
  assert.deepEqual([view.closedMonths, view.openMonths], [[], ["2026-11"]]);
  const values = horseData({ entryDate: "2026-11-05", dueDate: "2026-11-05" });
  const preview = closedMonthsCharge(view, values, "2026-12-02");
  const saved = add(s, { entryDate: "2026-11-05", dueDate: "2026-11-05" }, "2026-12-02", employee);
  const boarding = ((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  assert.deepEqual([preview?.amount, boarding], [600, 600]);
  // في الشهر نفسه (نوفمبر لم ينقضِ) لا يُعدّ مقفلًا.
  assert.equal(closedMonthsCharge(view, values, "2026-11-25"), null);
});

test("الحكم ٤ (Cx٤-٣): الشهر الافتراضي في نموذج الموظف ديسمبر كمالك الإسطبل، وحفظه الافتراضي لا يضع على المالك متأخرًا", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01", admin, "f5_other");
  s = applyCommand(s, admin, { action: "finance.rollover", requestId: rid("roll") }, at("2026-12-02"));
  const view = visibleState(s, employee);
  const month = defaultBillingMonth(view, "2026-11-05");
  assert.equal(month, "2026-12");
  const saved = add(s, { entryDate: "2026-11-05", dueDate: billingStartDate("2026-11-05", month) }, "2026-12-03", employee);
  const a = horseAccount(saved, horse(saved), "2026-12-03");
  assert.deepEqual([a.arrears, a.dueNow, (horse(saved).priorBoarding || []).length], [0, 0, 0]);
});

test("الحكم ٥ (Cx٤-٥): الموظف يعدّل خيلًا محفوظًا بلا تغيير في حقول الاحتساب: لا سطر «أشهر سابقة»؛ ومع التغيير يرى رفض الحارس", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", paymentTiming: "start" }, "2026-11-01");
  s = applyCommand(s, admin, { action: "finance.rollover", requestId: rid("roll") }, at("2026-12-02"));
  const view = visibleState(s, employee);
  assert.equal(closedMonthsCharge(view, { ...horse(view), name: "نجمة الشمال" }, "2026-12-03"), null);
  const moved = { ...formOf(horse(view)), dueDate: "2026-12-01" };
  assert.equal(horseFormCheck(view, moved, "2026-12-03", "employee").problem, changesDue("600.00"));
});

test("الحكم ٦ (Cx٤-٧): محو «رصيد سابق» مع إرجاع البداية: السطران معًا (حذف 450، وارتفاع 450 ← 1,200)", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const check = horseFormCheck(s, { ...horse(s), dueDate: "2026-09-05", openingAmount: "" }, "2026-11-10");
  assert.deepEqual(check.warning.split("\n"), ["سيُزال من الكشف مبلغ حلّ موعده: 450.00 ر.س عن أكتوبر 2026.",
    "بهذا التعديل يرتفع ما حلّ موعده على هذا الخيل من 450.00 إلى 1,200.00 ر.س."]);
  assert.equal(check.amount, 450);
});

test("الحكم ٨ (Cx٤-١): الموظف لا يغيّر من يتحمل مصروفًا مسجلًا ولا يعدّل بند «مصروفات على المالك»؛ ومصروف الإسطبل كما هو", () => {
  let s = add(stable(), { boardingFee: 0 }, "2026-12-01");
  s = add(s, { name: "مهرة", ownerId: "saad", boardingFee: 0 }, "2026-12-01", admin, "f5_horse2");
  const vet = { name: "زيارة بيطرية", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05" };
  const fuel = { name: "وقود", cost: 100, frequency: "once", allocationScope: "all_active", horseIds: [], expenseKind: "operating", chargedTo: "stable", incurredAt: "2026-12-05" };
  s = applyCommand(s, admin, { action: "expense.save", requestId: "f5_vet", data: vet }, at("2026-12-05"));
  s = applyCommand(s, employee, { action: "expense.save", requestId: "f5_fuel", data: fuel }, at("2026-12-05"));
  const save = (actor: Actor, id: string, data: Record<string, unknown>) => tryRun(() => applyCommand(s, actor, { action: "expense.save", id, requestId: rid("exp"), data }, at("2026-12-10")));
  const cases = {
    "على المالك ← الإسطبل": save(employee, "f5_vet", { ...vet, chargedTo: "stable" }),
    "مبلغ بند على المالك": save(employee, "f5_vet", { ...vet, cost: 200 }),
    "خيل آخر": save(employee, "f5_vet", { ...vet, horseIds: ["f5_horse2"] }),
    "الإسطبل ← على المالك": save(employee, "f5_fuel", { ...fuel, chargedTo: "owner", allocationScope: "selected", horseIds: [H] }),
  };
  seen("الحكم ٨", Object.fromEntries(Object.entries(cases).map(([k, r]) => [k, r.error || "قُبل"])));
  for (const r of Object.values(cases)) assert.equal(r.error, EXPENSE_OWNER_BILLED_STAFF);
  // إسطبلي (العطل 8، ٢٢ ديسمبر): كان الموظف يغيّر المبلغ هنا (100 ← 120)، ويخالف D-032 بنص أمجد «وما يقدر يغيّر مبلغ مسجّل» (٢١ ديسمبر، الأحدث).
  assert.equal(save(employee, "f5_fuel", { ...fuel, name: "وقود المولد", cost: 120 }).error, EXPENSE_AMOUNT_STAFF);
  assert.equal(save(employee, "f5_fuel", { ...fuel, name: "وقود المولد" }).error, "", "اسم مصروف الإسطبل يعدّله الموظف كما كان");
  assert.equal(save(admin, "f5_vet", { ...vet, chargedTo: "stable" }).error, "", "مالك الإسطبل ونائبه كما هما");
  assert.equal(save(deputy, "f5_vet", { ...vet, cost: 200 }).error, "");
  assert.match(tryRun(() => applyCommand(s, employee, { action: "expense.delete", id: "f5_vet", requestId: rid("del") }, at("2026-12-10"))).error, /لمالك الإسطبل فقط/);
  assert.equal(serverMessageKey(EXPENSE_OWNER_BILLED_STAFF), "expenseOwnerBilledStaff");
  assert.equal(renderServerMessage(describeServerMessage(EXPENSE_OWNER_BILLED_STAFF), "en"),
    "After an expense is recorded, only the stable owner or deputy stable owner can edit an owner-billed expense or change who pays for it.");
});

test("الحكم ٨ والحكم ١ في الواجهة: زر التعديل على بند «مصروفات على المالك» للموظف الذي سجّله في يومه وحده (D-128، P-044)، والنموذج يحمل بصمة حقوله لحظة فتحه", async () => {
  const { readFileSync } = await import("node:fs");
  const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
  assert.ok(app.includes("{!expenseProblem(e) && <Button kind=\"outline\" onClick={() => editExpense(e)}>") && app.includes("staffOwnerBilledProblem(s, a, "), "زر التعديل مشروط");
  assert.ok(app.includes("...(!e || can(\"expensesAmend\") ? [[\"owner_charge\", message(\"ownerBilledExpenses\")]"), "لا تحويل إلى «مصروفات على المالك» عند تعديل الموظف");
  assert.ok(app.includes("formRevision: horseFormRevision(h) }"), "بصمة النموذج لحظة فتحه");
});

test("الإصلاح السادس، الحكم ١ (د٥-١١): 1 ديسمبر ونوفمبر لم يُقفل: الافتراضي ديسمبر لكل عضو، ونوفمبر يُختار باليد ويظهر سطره قبل الحفظ", () => {
  const s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-20", admin, "f5_nov");
  assert.equal(s.financialPeriods.find((p) => p.id === "2026-11")?.closed, false, "نوفمبر مفتوح");
  const view = visibleState(s, employee);
  const months = [defaultBillingMonth(s, "2026-11-05", "2026-12-01"), defaultBillingMonth(view, "2026-11-05", "2026-12-01")];
  assert.deepEqual(months, ["2026-12", "2026-12"]);
  // في نوفمبر نفسه لا يتغير الافتراضي (شهر الدخول).
  assert.equal(defaultBillingMonth(s, "2026-11-05", "2026-11-25"), "2026-11");
  // الحفظ بالافتراضي (من الموظف ومن مالك الإسطبل) لا يضع على المالك متأخرًا.
  for (const actor of [admin, employee]) {
    const saved = add(s, { entryDate: "2026-11-05", dueDate: billingStartDate("2026-11-05", months[0]) }, "2026-12-01", actor);
    const a = horseAccount(saved, horse(saved), "2026-12-01");
    assert.deepEqual([a.arrears, a.dueNow, (horse(saved).priorBoarding || []).length], [0, 0, 0], actor.role);
  }
  // نوفمبر باليد لمالك الإسطبل: السطر 600 قبل الحفظ، والحفظ يثبت 600.
  const nov = horseData({ entryDate: "2026-11-05", dueDate: "2026-11-05" });
  assert.equal(closedMonthsCharge(s, nov, "2026-12-01")?.amount, 600);
  const saved = add(s, { entryDate: "2026-11-05", dueDate: "2026-11-05" }, "2026-12-01");
  assert.equal(((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0), 600);
});
