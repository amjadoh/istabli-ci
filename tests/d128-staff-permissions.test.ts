// إسطبلي (T-126، D-128): تفاصيل صلاحيات الموظف الجديدة: حدود المبلغ الذي حلّ موعده، و«ما سجّله هو في يومه»، والدعوات، وبيانات الإسطبل، والإشعارات،
// ومحاولات الالتفاف (أمر بديل، حقل زائد، تزوير الهوية). جدول السماح والمنع لكل فئة في tests/permissions-matrix.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, employeeLedger, visibleState, EXPENSE_OWNER_BILLED_STAFF, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { bookingPolicy } from "../functions/src/services";
import { recordedByMeToday, staffPurchaseProblem, staffServiceCancelProblem, STAFF_CORRECTED_BY_MANAGER, STAFF_ITEM_PAID, STAFF_ITEM_TRANSFERRED, STAFF_MONTH_LOCKED, STAFF_OWN_TODAY, STAFF_RECORD_ONLY, SETTINGS_STAFF_FIELDS } from "../functions/src/staff-rules";
import { canInvite, canManageMembership } from "../functions/src/access";
import { costs } from "../functions/src/estimates";
import { visitorCash } from "../functions/src/receipt-cash";
import { feedCostRows, statementRows } from "../src/statement-export";
import { guidesForRole } from "../src/help-content";
import { permissionServer, SID } from "./permission-server";

const admin: Actor = { uid: "primary", role: "admin", displayName: "أمجد المالك" }, staff: Actor = { uid: "employee", role: "employee", displayName: "سالم الموظف" },
  other: Actor = { uid: "employee2", role: "employee", displayName: "موظف ثانٍ" }, guest: Actor = { uid: "visitor", role: "visitor", displayName: "زائر" };
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, at = "2026-12-10T09:00:00.000Z", requestId = `d128_${++n}_req`) => applyCommand(s, a, { action, data, id, requestId }, at);
const fails = (fn: () => unknown, message: string | RegExp) => assert.throws(fn, typeof message === "string" ? { message } : message);
const horse = (extra = {}) => ({ name: "صقر", ownerId: "o1", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...extra });
function stable(timing: "start" | "end" = "end"): State {
  let s = Object.assign(emptyState(), { owners: [{ id: "o1", displayName: "فهد", linkedUserId: "owner" }, { id: "o2", displayName: "سعد" }], settings: [{ id: "main", stableName: "إسطبل ألفا" }] }) as State;
  s = run(s, admin, "horse.save", horse({ paymentTiming: timing }), undefined, "2026-12-01T06:00:00.000Z", "horse_main");
  s = run(s, admin, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 }, undefined, "2026-12-01T06:00:00.000Z", "svc_walk");
  s = run(s, admin, "service.save", { kind: "horse", name: "حذوة", billing: "per_use", unit: "time", price: 100 }, undefined, "2026-12-01T06:00:00.000Z", "svc_shoe");
  return run(s, admin, "meal.save", { name: "برسيم", unit: "كيس", minThreshold: 1 }, undefined, "2026-12-01T06:00:00.000Z", "meal_feed");
}
const walking = (timing: "start" | "end") => run(stable(timing), admin, "horse.services.save", { services: [{ serviceId: "svc_walk", price: 620 }] }, "horse_main", "2026-12-01T07:00:00.000Z");
const items = (s: State, day = "2026-12-10") => horseAccount(s, s.horses[0], day).items.map((x) => [x.name, x.amount, x.dueDate, x.paid]);
const prices = (s: State, services: Row[] | object[], a = staff, at?: string) => run(s, a, "horse.services.save", { services }, "horse_main", at);
const pay = (s: State, amount: number, at = "2026-12-10") => run(s, admin, "income.pay", { paymentType: "partial", amount, paidAt: at, method: "cash", periods: [], expectedRevision: accountRevision(s, s.horses[0]) }, "horse_main", at + "T09:30:00.000Z");
const reopened = (s: State, month = "2026-11"): State => ({ ...s, financialPeriods: [...s.financialPeriods.filter((p) => p.id !== month), { id: month, closed: false, reopened: true, reopenedAt: "2026-12-05T09:00:00.000Z", basis: {}, summary: { horses: [] } }] });
const closed = (s: State, month = "2026-11"): State => ({ ...s, financialPeriods: [...s.financialPeriods.filter((p) => p.id !== month), { id: month, closed: true, basis: {}, summary: { horses: [] } }] });

/* ---------- P-022 وP-017: لا يتغير مبلغ حلّ موعده ---------- */
test("P-022: الموظف يغيّر سعر خدمة لم يحل موعدها، ويُرفض بعد حلوله؛ ومالك الإسطبل يقدر في الحالين", () => {
  const later = prices(walking("end"), [{ serviceId: "svc_walk", price: 500 }]);
  assert.equal(items(later).find((x) => String(x[0]).startsWith("تمشية"))![1], 500, "موعدها 31/12 واليوم 10/12");
  const due = walking("start");
  assert.deepEqual(items(due).find((x) => String(x[0]).startsWith("تمشية")), ["تمشية 2026-12", 620, "2026-12-01", 0]);
  fails(() => prices(due, [{ serviceId: "svc_walk", price: 500 }]), "هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (120.00 ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.");
  fails(() => prices(due, [{ serviceId: "svc_walk", price: 700 }]), /80\.00/);
  // الإيقاف النهائي ينقص بندًا حلّ موعده: مرفوض للموظف كذلك.
  const perDay = { ...due, horses: due.horses.map((h) => ({ ...h, billingPolicy: "per_day", boardingHistory: h.boardingHistory.map((x: Row) => ({ ...x, policy: "per_day" })) })) } as State;
  fails(() => prices(perDay, []), /كشف الحساب/);
  assert.equal(prices(due, [{ serviceId: "svc_walk", price: 500 }], admin).horses[0].services[0].history.at(-1).price, 500);
});
test("P-022: خدمة جديدة تبدأ اليوم مسموحة للموظف ولو صارت مستحقة اليوم؛ وسعر بند سُدّد منه شيء لا يتغير", () => {
  const s = prices(stable("start"), [{ serviceId: "svc_walk", price: 620 }]);
  assert.ok(items(s).some((x) => String(x[0]).startsWith("تمشية")));
  const paid = pay(pay(walking("end"), 1000), 100);
  assert.ok(horseAccount(paid, paid.horses[0], "2026-12-10").items.some((x) => x.kind === "service" && x.paid > 0));
  fails(() => prices(paid, [{ serviceId: "svc_walk", price: 500 }]), /كشف الحساب/);
});
test("P-022: الإيقاف المؤقت: «تبقى الرسوم كاملة» مسموح، والخصم من بند حلّ موعده وإنهاء إيقافه مرفوضان للموظف", () => {
  const due = walking("start"), pause = (s: State, feeRule: string, a = staff, requestId?: string) => run(s, a, "horse.service.pause", { serviceId: "svc_walk", from: "2026-12-12", to: "2026-12-20", reason: "علاج", feeRule }, "horse_main", undefined, requestId);
  const full = pause(due, "full", staff, "pause_full");
  assert.deepEqual(items(full), items(due));
  assert.deepEqual(run(full, staff, "horse.service.resume", { serviceId: "svc_walk", pauseId: "pause_full" }, "horse_main").horses[0].services[0].pauses, []);
  fails(() => pause(due, "deduct"), /كشف الحساب/);
  const cut = pause(due, "deduct", admin, "pause_cut");
  assert.equal(items(cut).find((x) => String(x[0]).startsWith("تمشية"))![1], 440);
  fails(() => run(cut, staff, "horse.service.resume", { serviceId: "svc_walk", pauseId: "pause_cut" }, "horse_main"), /كشف الحساب/);
  // لم يحل موعده: الخصم والإنهاء للموظف.
  const open = pause(walking("end"), "deduct", staff, "pause_open");
  assert.equal(items(open).find((x) => String(x[0]).startsWith("تمشية"))![1], 440);
  assert.equal(items(run(open, staff, "horse.service.resume", { serviceId: "svc_walk", pauseId: "pause_open" }, "horse_main")).find((x) => String(x[0]).startsWith("تمشية"))![1], 620);
});
test("P-022 وP-017: لا يبدأ الموظف خدمة في شهر مقفل ولا في شهر فتحه مالك الإسطبل للتعديل؛ ومالك الإسطبل يقدر في المفتوح", () => {
  const s0 = { ...stable(), horses: stable().horses.map((h) => ({ ...h, entryDate: "2026-11-01" })) } as State;
  const start = [{ serviceId: "svc_walk", price: 300, startDate: "2026-11-10" }];
  fails(() => prices(closed(s0), start), /شهر مقفل/);
  fails(() => prices(reopened(s0), start), /شهر مقفل/);
  assert.equal(prices(reopened(s0), start, admin).horses[0].services[0].history[0].startDate, "2026-11-10");
  const asked = run(reopened(s0), { uid: "owner", role: "owner", displayName: "فهد", ownerRecordId: "o1" }, "service.add.request", { serviceId: "svc_walk", expectedPrice: 620 }, "horse_main", undefined, "ask_walk");
  fails(() => run(asked, staff, "service.add.review", { decision: "approve", price: 620, startDate: "2026-11-10" }, "ask_walk"), /شهر مقفل/);
  // «يغيّر سعره» يحتاج موافقة المالك كما عند مالك الإسطبل؛ والسعر الجديد لا يُفعَّل بموافقة الموظف وحده.
  fails(() => run(asked, staff, "service.add.review", { decision: "approve", price: 900 }, "ask_walk"), /موافقة المالك/);
  const offer = run(asked, staff, "service.add.review", { decision: "offer", price: 900 }, "ask_walk");
  assert.deepEqual([offer.registrationRequests[0].status, (offer.horses[0].services || []).length], ["awaiting_owner_approval", 0]);
});
test("P-020: موافقة الموظف على موعد الدفع لا تغيّر بندًا حلّ موعده", () => {
  const s0 = { ...walking("end"), settings: [{ id: "main", stableName: "إسطبل", boardingDueTiming: "owner_choice" }] } as State;
  const asked = run(s0, { uid: "owner", role: "owner", displayName: "فهد", ownerRecordId: "o1" }, "timing.change.request", { timing: "start" }, "horse_main", undefined, "ask_time");
  const done = run(asked, staff, "timing.change.review", { decision: "approve" }, "ask_time");
  assert.deepEqual(items(done), items(s0));
  assert.deepEqual([done.horses[0].paymentTiming, done.registrationRequests[0].decisionBy], ["start", "employee"]);
});

/* ---------- الشرط الواحد: هو، وفي يومه بتوقيت الرياض ---------- */
test("«سجّله هو في نفس اليوم»: منتصف الليل بالرياض (21:00 بتوقيت غرينتش)، والسجل القديم بلا هوية أو تاريخ مرفوض", () => {
  const at = "2026-12-10T20:58:00.000Z"; // 23:58 بالرياض
  assert.equal(recordedByMeToday(staff, "employee", at, "2026-12-10T20:59:59.999Z"), true);
  assert.equal(recordedByMeToday(staff, "employee", at, "2026-12-10T21:00:00.000Z"), false, "صار 11/12 بالرياض");
  assert.equal(recordedByMeToday(staff, "employee", "2026-12-10T21:00:00.000Z", "2026-12-11T20:59:00.000Z"), true, "يوم الرياض كله");
  for (const [by, when] of [[undefined, at], ["", at], ["employee2", at], ["employee", undefined], ["employee", "غير تاريخ"], [["employee"], at]] as const) assert.equal(recordedByMeToday(staff, by, when, at), false);
  assert.equal(recordedByMeToday({ uid: "" }, "", at, at), false);
});
const record = (s: State, a = staff, at = "2026-12-10T20:58:00.000Z", date = "2026-12-10") => run(s, a, "service.record", { horseId: "horse_main", serviceId: "svc_shoe", quantity: 1, date, expectedUnitPrice: 100, createdBy: "employee", createdAt: "2027-01-01" }, undefined, at, "charge_1");
const cancel = (s: State, a = staff, at = "2026-12-10T20:59:00.000Z", chargeId = "charge_1") => run(s, a, "service.record.cancel", { chargeId, reason: "خطأ" }, "horse_main", at);
test("P-025: الموظف يلغي خدمته في يومها فقط: بعد منتصف الليل، ولغيره، وبند عليه دفعة، كلها مرفوضة", () => {
  const s = record(stable());
  assert.equal(cancel(s).horses[0].serviceCharges[0].cancelled, true);
  fails(() => cancel(s, staff, "2026-12-10T21:00:00.000Z"), STAFF_OWN_TODAY);
  assert.equal(cancel(s, admin, "2026-12-11T09:00:00.000Z").horses[0].serviceCharges[0].cancelledBy, "primary");
  // تزوير الهوية في الطلب لا يفيد: createdBy من الحساب.
  const theirs = record(stable(), other);
  assert.equal(theirs.horses[0].serviceCharges[0].createdBy, "employee2");
  fails(() => cancel(theirs), STAFF_OWN_TODAY);
  const legacy = { ...s, horses: s.horses.map((h) => ({ ...h, serviceCharges: h.serviceCharges.map(({ createdBy: _, ...c }: Row) => c) })) } as State;
  fails(() => cancel(legacy), STAFF_OWN_TODAY);
  // 100 خدمة و1000 إيواء: 1,050 تغطي الإيواء و50 من الخدمة.
  const paid = pay(s, 1050);
  assert.ok(horseAccount(paid, paid.horses[0], "2026-12-10").items.some((x) => x.id === "service_charge_charge_1" && x.paid > 0));
  fails(() => cancel(paid), STAFF_ITEM_PAID);
  assert.ok(cancel(paid, admin));
});
test("P-025: ليست طريقًا لإلغاء رسوم حجز ولا خدمة مجدولة؛ ولا بند انتقل مع ملكية الخيل؛ ولا في شهر مقفل أو مفتوح للتعديل", () => {
  const s = record(stable());
  for (const source of ["booking", "scheduled", undefined]) {
    const x = { ...s, horses: s.horses.map((h) => ({ ...h, serviceCharges: h.serviceCharges.map((c: Row) => ({ ...c, source })) })) } as State;
    fails(() => cancel(x), source === "scheduled" ? /جدول التنفيذ/ : STAFF_RECORD_ONLY);
  }
  const moved = run(s, admin, "horse.save", { ...horse(), ownerId: "o2", ownerTransfer: "keep" }, "horse_main", "2026-12-10T20:58:30.000Z");
  fails(() => cancel(moved), STAFF_ITEM_TRANSFERRED);
  const billed = run(bill(stable()), admin, "horse.save", { ...horse(), ownerId: "o2", ownerTransfer: "keep" }, "horse_main", "2026-12-10T13:00:00.000Z");
  fails(() => edit(billed, vet({ cost: 200 })), STAFF_ITEM_TRANSFERRED);
  const late = { ...s, horses: s.horses.map((h) => ({ ...h, serviceCharges: h.serviceCharges.map((c: Row) => ({ ...c, date: "2026-11-20" })) })) } as State;
  for (const state of [closed(late), reopened(late)]) fails(() => cancel(state), STAFF_MONTH_LOCKED);
  assert.ok(cancel(reopened(late), admin), "مالك الإسطبل يصحّح في الشهر المفتوح للتعديل");
});

const vet = (extra = {}) => ({ name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: ["horse_main"], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-10", ...extra });
const bill = (s: State, a = staff, extra = {}) => run(s, a, "expense.save", vet(extra), undefined, "2026-12-10T12:00:00.000Z", "vet_0001");
const edit = (s: State, data: object, a = staff, at = "2026-12-10T15:00:00.000Z") => run(s, a, "expense.save", data, "vet_0001", at);
test("P-044: الموظف يعدّل فاتورته في يومها أكثر من مرة، والهوية والتاريخ ثابتان ولو عدّلها غيره أو أرسلها الطلب", () => {
  let s = bill(stable(), staff, { createdBy: "primary", createdAt: "2030-01-01" });
  assert.deepEqual([s.expenses[0].createdBy, s.expenses[0].createdAt], ["employee", "2026-12-10T12:00:00.000Z"]);
  s = edit(s, vet({ cost: 250, createdBy: "x", createdAt: "2026-12-12T00:00:00Z" }));
  s = edit(s, vet({ cost: 260 }));
  assert.deepEqual([s.expenses[0].cost, s.expenses[0].createdBy, s.expenses[0].createdAt], [260, "employee", "2026-12-10T12:00:00.000Z"]);
  assert.equal(items(s, "2026-12-31").filter((x) => x[0] === "بيطري").length, 1);
  assert.equal(items(s, "2026-12-31").find((x) => x[0] === "بيطري")![1], 260);
  fails(() => edit(s, vet({ cost: 240 }), staff, "2026-12-10T21:00:00.000Z"), EXPENSE_OWNER_BILLED_STAFF);
  fails(() => edit(s, vet({ cost: 240 }), other), EXPENSE_OWNER_BILLED_STAFF);
  assert.equal(edit(s, vet({ cost: 240 }), admin, "2026-12-15T09:00:00.000Z").expenses[0].createdBy, "employee");
  // المالك عدّلها 500: الموظف لا يرجّعها، ولو حفظها المالك مرة ثانية أو أُرسل العلم فارغًا.
  const fixed = edit(s, vet({ cost: 500 }), admin);
  for (const state of [fixed, edit(fixed, vet({ cost: 510 }), admin)]) fails(() => edit(state, vet({ cost: 200, editedByOther: "" })), STAFF_CORRECTED_BY_MANAGER);
});
test("P-044: لا تتحول الفاتورة لمصروف إسطبل ولا العكس، بأي حقل؛ ولا تعديل على بند عليه دفعة أو سداد أو بلا هوية", () => {
  const s = bill(stable());
  for (const data of [vet({ chargedTo: "stable" }), vet({ chargedTo: "stable", cost: 0, paidBy: "owner_direct" }), vet({ cost: 0, paidBy: "owner_direct" })]) fails(() => edit(s, data), EXPENSE_OWNER_BILLED_STAFF);
  fails(() => edit(s, vet({ chargedTo: undefined, allocationScope: "all_active", horseIds: [] })), EXPENSE_OWNER_BILLED_STAFF);
  fails(() => edit(s, vet({ expenseCategory: "salary" })), /الرواتب/);
  const own = run(stable(), staff, "expense.save", vet({ chargedTo: "stable" }), undefined, "2026-12-10T12:00:00.000Z", "vet_0001");
  fails(() => edit(own, vet({ cost: 300 })), EXPENSE_OWNER_BILLED_STAFF);
  fails(() => edit(own, vet({ chargedTo: "stable", cost: 200 })), /تعديل مبلغ مصروف مسجّل/);
  // دفعة جزئية على البند: 1,000 إيواء + 1 من الفاتورة. وكذلك رصيد مقدّم سبق الفاتورة وغطّاها.
  fails(() => edit(pay(s, 1001), vet({ cost: 250 })), /استُلم جزء منه/);
  const advance = bill(pay(stable(), 1100));
  assert.ok(horseAccount(advance, advance.horses[0], "2026-12-10").items.some((x) => x.kind === "expense" && x.paid > 0));
  fails(() => edit(advance, vet({ cost: 250 })), STAFF_ITEM_PAID);
  const { createdBy: _, ...legacy } = s.expenses[0];
  const old = { ...s, expenses: [legacy as Row] } as State;
  fails(() => edit(old, vet({ cost: 250 })), EXPENSE_OWNER_BILLED_STAFF);
  assert.equal(edit(old, vet({ cost: 250 }), admin).expenses[0].createdBy, undefined, "القديم يبقى بلا هوية");
  fails(() => edit({ ...old, expenses: [{ ...legacy, createdBy: "employee", createdAt: undefined } as Row] } as State, vet({ cost: 250 })), /./);
  fails(() => edit(s, vet({ cost: 0 })), "حذف المصروف لمالك الإسطبل فقط");
  fails(() => run(s, staff, "expense.delete", {}, "vet_0001", "2026-12-10T15:00:00.000Z"), /لمالك الإسطبل/);
});
test("P-044: الفاتورة في شهر مقفل أو مفتوح للتعديل: لا تعديل للموظف، ولا نقلها إليه", () => {
  const s = bill(stable()), november = { ...s, horses: s.horses.map((h) => ({ ...h, entryDate: "2026-11-01" })) } as State;
  for (const state of [closed(november), reopened(november)]) fails(() => edit(state, vet({ incurredAt: "2026-11-20" })), /مقفل/);
  const inside = { ...november, expenses: [{ ...november.expenses[0], incurredAt: "2026-11-20" }] } as State;
  for (const state of [closed(inside), reopened(inside)]) fails(() => edit(state, vet({ incurredAt: "2026-11-20", cost: 1 })), /مقفل/);
  assert.equal(edit(reopened(inside), vet({ incurredAt: "2026-11-20", cost: 200 }), admin).expenses[0].cost, 200);
});

const buy = (s: State, a = staff, extra = {}) => run(s, a, "stock.purchase", { amount: 10, total: 100, paidAt: "2026-12-10", method: "cash", ...extra }, "meal_feed", "2026-12-10T12:00:00.000Z", "buy_0001");
const fix = (s: State, total: number, expectedCorrectionId: string, requestId: string, a = staff, at = "2026-12-10T15:00:00.000Z", extra = {}) =>
  run(s, a, "stock.purchase.correct", { amount: 10, total, reason: "خطأ في الفاتورة", expectedCorrectionId, ...extra }, "buy_0001", at, requestId);
test("P-053: 100 ← 120 ← 90: الفرق من آخر تصحيح، والمصروف والسداد مرة واحدة، والهوية من الشراء الأصلي", () => {
  let s = buy(stable());
  s = fix(s, 120, "buy_0001", "fix_00001");
  assert.deepEqual([s.expenses[0].cost, s.expensePayments[0].amount, s.inventoryTransactions.at(-1)!.cashDelta], [120, 120, 20]);
  fails(() => fix(s, 90, "buy_0001", "fix_00002"), /تغيرت عملية الشراء/);
  s = fix(s, 90, "fix_00001", "fix_00002");
  assert.deepEqual([s.expenses.length, s.expensePayments.length, s.expenses[0].cost, s.expensePayments[0].amount, s.inventoryTransactions.at(-1)!.cashDelta], [1, 1, 90, 90, -30]);
  assert.equal(s.mealTypes[0].currentStock, 10);
  const root = s.inventoryTransactions.find((x) => x.id === "buy_0001")!;
  assert.deepEqual([root.performedBy, root.createdAt, root.total], ["employee", "2026-12-10T12:00:00.000Z", 100]);
  // نفس الطلب مرة ثانية لا يغيّر شيئًا.
  assert.deepEqual(fix(s, 90, "fix_00001", "fix_00002"), s);
});
test("P-053: شراء صحّحه مالك الإسطبل أو نائبه لا يصحّحه الموظف بعده ولو في يومه؛ ومالك الإسطبل يقدر", () => {
  const mine = fix(buy(stable()), 110, "buy_0001", "fix_00001"), s = fix(mine, 120, "fix_00001", "fix_00002", admin);
  fails(() => fix(s, 90, "fix_00002", "fix_00003"), STAFF_CORRECTED_BY_MANAGER);
  assert.equal(s.expenses[0].cost, 120);
  assert.equal(fix(s, 90, "fix_00002", "fix_00003", admin).expenses[0].cost, 90);
  const root = s.inventoryTransactions.find((x) => x.id === "buy_0001")!;
  assert.equal(staffPurchaseProblem(visibleState(s, staff), staff, root, "2026-12-10T15:00:00.000Z"), STAFF_CORRECTED_BY_MANAGER, "ولا يظهر له الزر");
});
test("P-053: تصحيح الموظف لا يمد يومه ولا يعطيه شراء غيره، ولا تسوية في شهر مقفل أو مفتوح للتعديل", () => {
  const s = buy(stable());
  const later = fix(s, 120, "buy_0001", "fix_00001", staff, "2026-12-10T20:59:00.000Z");
  fails(() => fix(later, 90, "fix_00001", "fix_00002", staff, "2026-12-10T21:00:00.000Z"), STAFF_OWN_TODAY);
  // شراء غيره صحّحه هو؟ الهوية من الأصل لا من آخر تصحيح.
  const theirs = { ...later, inventoryTransactions: later.inventoryTransactions.map((x) => x.id === "buy_0001" ? { ...x, performedBy: "employee2" } : x) } as State;
  fails(() => fix(theirs, 90, "fix_00001", "fix_00002"), STAFF_OWN_TODAY);
  fails(() => fix(s, 90, "buy_0001", "fix_00002", staff, undefined, { performedBy: "employee", createdAt: "2026-12-10" }) && fix(buy(stable(), other), 90, "buy_0001", "fix_00003"), STAFF_OWN_TODAY);
  const legacy = { ...s, inventoryTransactions: s.inventoryTransactions.map(({ performedBy: _, ...x }) => x as Row) } as State;
  fails(() => fix(legacy, 90, "buy_0001", "fix_00002"), STAFF_OWN_TODAY);
  const past = { ...s, inventoryTransactions: s.inventoryTransactions.map((x) => ({ ...x, paidAt: "2026-11-20", costPeriod: "2026-11" })), expenses: s.expenses.map((x) => ({ ...x, incurredAt: "2026-11-20", costPeriod: "2026-11" })),
    expensePayments: s.expensePayments.map((x) => ({ ...x, paidAt: "2026-11-20", period: "2026-11" })) } as State;
  for (const state of [closed(past), reopened(past)]) fails(() => fix(state, 90, "buy_0001", "fix_00002"), STAFF_MONTH_LOCKED);
  // مالك الإسطبل: شهر مقفل = تسوية في الشهر الحالي؛ وفُتح بعدها للتعديل ثم صُحّح: الفرق من آخر تصحيح لا من الأصل.
  const settled = fix(closed(past), 120, "buy_0001", "fix_00001", admin);
  assert.equal(settled.expenses.find((x) => x.id === "fix_00001_adjustment")!.cost, 20);
});
test("الواجهة تعرف القفل من معرّفات الأشهر وحدها (الموظف لا يستلم الفترات)", () => {
  const s = buy(stable()), view = visibleState({ ...s, inventoryTransactions: s.inventoryTransactions.map((x) => ({ ...x, paidAt: "2026-11-20", costPeriod: "2026-11" })) } as State, staff);
  const root = view.inventoryTransactions[0], now = "2026-12-10T15:00:00.000Z";
  assert.equal(staffPurchaseProblem({ ...view, closedMonths: ["2026-11"], openMonths: [] }, staff, root, now), STAFF_MONTH_LOCKED);
  assert.equal(staffPurchaseProblem({ ...view, closedMonths: [], openMonths: ["2026-11", "2026-12"] }, staff, root, now), STAFF_MONTH_LOCKED);
  const charged = record(stable()), seen = visibleState(charged, staff);
  assert.equal(staffServiceCancelProblem(seen, staff, seen.horses[0], seen.horses[0].serviceCharges[0], "2026-12-10T20:59:00.000Z"), "");
});

/* ---------- P-038 وP-039 ---------- */
test("P-038 وP-039: كشف الموظف ومجموع دفعاته يطابقان مالك الإسطبل، وراتب محمّل على خيل يظهر باسم عام بلا اسم الراتب", () => {
  let s = bill(walking("start"));
  s = run(s, admin, "expense.save", vet({ name: "راتب السائس", expenseCategory: "salary", cost: 90 }), undefined, "2026-12-10T12:00:00.000Z", "salary_01");
  s = run(s, admin, "expense.save", { name: "راتب سري", cost: 7777, frequency: "monthly", allocationScope: "all_active", horseIds: [], expenseKind: "operating", expenseCategory: "salary", chargedTo: "stable", startMonth: "2026-12" });
  s = pay(s, 1200);
  s.visitorAccounts = [{ id: "v", visitorId: "v", displayName: "زائر", charges: [], payments: [{ id: "p", amount: 80, paidAt: "2026-12-09", method: "cash" }] }];
  const view = visibleState(s, staff);
  // إسطبلي (D-131): كشف المالك وملف الإسطبل بتكلفة التغذية (P-050) ملفان.
  const files = (x: State) => [...statementRows(x, "o1", "2026-12-10"), ...feedCostRows(x, "o1", "2026-12-10")], mine = files(view), theirs = files(s);
  assert.deepEqual(mine.map((r) => r.slice(2)), theirs.map((r) => r.slice(2)), "نفس التواريخ والمبالغ سطرًا بسطر");
  assert.doesNotMatch(JSON.stringify([mine, view.expenses, view.expensePayments, view.financialPeriods, view.financialReports]), /راتب|7777/);
  const total = (x: State) => costs(x, "2026-12").collected + visitorCash(x, "2026-12");
  assert.deepEqual([total(view), total(s)], [1280, 1280]);
  assert.deepEqual(Object.keys(employeeLedger(s)).sort(), ["expensePayments", "expenses", "income"]);
  const rules = readFileSync("firestore.rules", "utf8");
  for (const name of ["expenses/{expenseId}", "expensePayments/{paymentId}", "financialPeriods/{periodId}", "financialReports/{reportId}"])
    assert.match(rules.slice(rules.indexOf("match /" + name)).split("allow write")[0], /allow read: if isAdmin\(sid\) && memberSwitch\(sid, 'financeReports', true\);/, name);
  assert.match(rules.slice(rules.indexOf("match /incomes/")).split("allow write")[0], /if \(isAdmin\(sid\) && memberSwitch\(sid, 'financeReports', true\)\) \|\| \(\(isOwner/);
});

/* ---------- P-058: الدعوات ---------- */
test("P-058: canInvite مستقلة، وإدارة العضويات لم تتوسع", () => {
  for (const role of ["owner", "viewer"]) assert.equal(canInvite({ role: "employee" }, role), true);
  for (const role of ["employee", "admin", "visitor", "", "__proto__"]) assert.equal(canInvite({ role: "employee" }, role), false, role);
  for (const caller of ["employee", "owner", "viewer", "visitor"]) for (const role of ["owner", "viewer", "employee", "admin"]) {
    assert.equal(canManageMembership({ role: caller }, undefined, role), false);
    if (caller !== "employee") assert.equal(canInvite({ role: caller }, role), false);
  }
  assert.deepEqual([canInvite({ role: "admin" }, "admin"), canInvite({ role: "admin", primary: true }, "admin"), canInvite({ role: "admin" }, "employee")], [false, true, true]);
});
test("P-058: دعوة الموظف: إشعار واحد لكل من مالك الإسطبل ونائبه بلا رابط ولا بريد؛ ودعوة مالك الإسطبل بلا إشعار", async (t) => {
  const s = await permissionServer(t as any);
  s.load(stable());
  s.rows.get(`stables/${SID}/users/deputy`)!.language = "en";
  s.rows.set(`stables/${SID}/users/off`, { ...s.rows.get(`stables/${SID}/users/deputy`)!, disabled: true });
  const made = await s.call("employee", "stableInvites", { action: "create", role: "owner", ownerRecordId: "o2", recipientEmail: "saad@example.test" });
  const [boss] = s.alerts("primary"), [deputy] = s.alerts("deputy");
  assert.deepEqual([s.alerts("primary").length, s.alerts("deputy").length, s.alerts("employee").length, s.alerts("off").length], [1, 1, 0, 0]);
  assert.deepEqual([boss.kind, boss.userId, boss.read], ["employee_invite", "primary", false]);
  assert.equal(boss.body, "الموظف: سالم الموظف. المدعو: سعد. نوع العضوية: مالك خيل. يمكنك إلغاء الدعوة من «الأعضاء».");
  assert.equal(deputy.body, "Staff member: سالم الموظف. Invitee: سعد. Membership type: Horse owner. You can cancel the invitation from Members.");
  assert.ok(!JSON.stringify([boss, deputy]).includes(made.token) && !/@|example/.test(JSON.stringify([boss, deputy])));
  await s.call("employee", "stableInvites", { action: "create", role: "owner", label: "sneaky@example.test" });
  assert.ok(s.alerts("primary").every((x) => !/@/.test(JSON.stringify(x))), "بريد مكتوب مكان الاسم لا يصل الإشعار");
  const count = s.alerts("primary").length;
  await s.call("deputy", "stableInvites", { action: "create", role: "owner", label: "من النائب" });
  assert.equal(s.alerts("primary").length, count);
});
test("P-058: الموظف لا يرى دعوات الموظفين والنواب ولا يلغيها، ويلغي دعوات المالك والوكيل ولو أنشأها غيره", async (t) => {
  const s = await permissionServer(t as any);
  s.load(stable());
  const staffInvite = await s.call("primary", "stableInvites", { action: "create", role: "employee", label: "عامل جديد" }), deputyInvite = await s.call("primary", "stableInvites", { action: "create", role: "admin", recipientEmail: "d@example.test" });
  const agent = await s.call("primary", "stableInvites", { action: "create", role: "viewer", ownerRecordId: "o1" });
  const list = await s.call("employee", "stableInvites", { action: "list" });
  assert.deepEqual(list.open.map((x: Row) => [x.id, x.role]), [[agent.id, "viewer"]]);
  assert.equal((await s.call("primary", "stableInvites", { action: "list" })).open.length, 3);
  for (const invite of [staffInvite, deputyInvite]) await assert.rejects(s.call("employee", "stableInvites", { action: "revoke", inviteId: invite.id }), /الدعوة غير موجودة/);
  await s.call("employee", "stableInvites", { action: "revoke", inviteId: agent.id });
  assert.equal(s.rows.get("invites/" + agent.id)!.status, "revoked");
  for (const role of ["employee", "admin", "visitor", "Admin", ["owner"], undefined]) await assert.rejects(s.call("employee", "stableInvites", { action: "create", role, recipientEmail: "x@example.test" }), JSON.stringify(role));
});
test("P-058: دعوة موظف أُوقف أو أُزيل أو تغيّرت عضويته أو غادر لا تُقبل، ولا بعد إرجاعه؛ ودعوة الفعّال تُقبل", async (t) => {
  const s = await permissionServer(t as any);
  const invite = async () => { s.load(stable()); return (await s.call("employee", "stableInvites", { action: "create", role: "owner", ownerRecordId: "o2" })); };
  const accept = (token: string) => s.call("newcomer", "inviteAccept", { token });
  let made = await invite();
  assert.equal((await accept(made.token)).joined, true);
  assert.deepEqual([s.rows.get(`stables/${SID}/users/newcomer`)!.role, s.rows.get(`stables/${SID}/owners/o2`)!.linkedUserId], ["owner", "newcomer"]);
  for (const [name, data] of [["disable", { action: "disable" }], ["delete", { action: "delete" }], ["update", { action: "update", data: { role: "visitor", displayName: "سابق" } }]] as const) {
    made = await invite();
    await s.call("primary", "manageMember", { id: "employee", ...data });
    assert.equal(s.rows.get("invites/" + made.id)!.status, "revoked", name);
    await assert.rejects(accept(made.token), /لم يعد صالح/, name);
    if (name === "disable") { await s.call("primary", "manageMember", { id: "employee", action: "enable" }); await assert.rejects(accept(made.token), /لم يعد صالح/); }
  }
  made = await invite();
  await s.call("employee", "manageMember", { action: "leave" });
  await assert.rejects(accept(made.token), /لم يعد صالح/);
  // إيقاف مباشر في الوثيقة (بلا إلغاء الدعوات): الفحص عند القبول يكفي وحده.
  made = await invite();
  s.rows.get(`stables/${SID}/users/employee`)!.disabled = true;
  await assert.rejects(accept(made.token), /لم يعد صالح/);
  // وثيقة دعوة عُدّل نوعها لموظف: منشئها موظف فلا تُقبل.
  made = await invite();
  Object.assign(s.rows.get("invites/" + made.id)!, { role: "employee", ownerRecordId: "" });
  await assert.rejects(accept(made.token), /لم يعد صالح/);
  // الموظف لا يدير عضوية من دعاه.
  for (const action of ["disable", "delete", "update"]) await assert.rejects(s.call("employee", "manageMember", { action, id: "owner", data: { role: "owner", displayName: "x" } }));
});

/* ---------- P-064 ---------- */
test("P-064: حقل زائد من الموظف يُرفض كله؛ ومالك الإسطبل كما كان (يُتجاهل)؛ والمحاسبة لا تتغير", async (t) => {
  const s = await permissionServer(t as any);
  s.load({ ...stable(), settings: [{ id: "main", stableName: "إسطبل ألفا", accountingStartDate: "2026-12-01", boardingDueTiming: "end", boardingBasis: "full_month" }] } as State);
  const before = s.dump();
  for (const extra of [{ accountingStartDate: "2020-01-01" }, { boardingDueTiming: "start" }, { boardingBasis: "per_day" }, { sampleData: true }, { id: "main" }, { page: {} }, { publishWhatsapp: true }])
    await assert.rejects(s.operate("employee", "settings.save", { stableName: "جديد", ...extra }), { message: SETTINGS_STAFF_FIELDS });
  assert.equal(s.dump(), before);
  await s.operate("employee", "settings.save", { stableName: "إسطبل النخبة", city: "جدة", phone: "0500000000" });
  const main = s.rows.get(`stables/${SID}/settings/main`)!;
  assert.deepEqual([main.stableName, main.city, main.accountingStartDate, main.boardingDueTiming, main.boardingBasis], ["إسطبل النخبة", "جدة", "2026-12-01", "end", "full_month"]);
  assert.deepEqual([s.rows.get(`stables/${SID}`)!.name, s.rows.get(`stables/${SID}`)!.city], ["إسطبل النخبة", "جدة"]);
  await s.operate("primary", "settings.save", { stableName: "إسطبل ألفا", accountingStartDate: "2020-01-01" });
  assert.equal(s.rows.get(`stables/${SID}/settings/main`)!.accountingStartDate, "2026-12-01");
  assert.match(readFileSync("src/App.tsx", "utf8"), /action: "settings\.save", data: Object\.fromEntries\(STABLE_DETAIL_FIELDS\.map/);
});

/* ---------- P-031 ---------- */
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "22:00", capacity: 5, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
function noShow() {
  let s = run(stable(), admin, "service.save", RIDE, undefined, undefined, "svc_ride");
  s = run(s, guest, "booking.create", { serviceId: "svc_ride", date: "2026-12-12", time: "17:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(s.services.at(-1)!, 150, "visitor").text }, undefined, undefined, "book_visit");
  s = run(s, admin, "booking.review", { decision: "confirm" }, "book_visit");
  return run(s, staff, "booking.attendance", { attended: false }, "book_visit", "2026-12-12T18:00:00.000Z");
}
test("P-031: إلغاء الموظف يصل مالك الإسطبل ونائبه مرة واحدة بالاسم والمبلغ والسبب ومن ألغى؛ وإلغاء مالك الإسطبل بلا إشعار", async (t) => {
  const s = await permissionServer(t as any), at = "2026-12-13T09:00:00.000Z";
  s.load(noShow());
  await assert.rejects(s.operate("employee", "booking.fee.waive", { reason: " " }, "book_visit", at), /سبب الإلغاء/);
  assert.equal(s.alerts("primary").length, 0);
  await s.operate("employee", "booking.fee.waive", { reason: "ظرف صحي." }, "book_visit", at, "waive_0001");
  await s.operate("employee", "booking.fee.waive", { reason: "ظرف صحي." }, "book_visit", at, "waive_0001");
  await assert.rejects(s.operate("employee", "booking.fee.waive", { reason: "مرة ثانية" }, "book_visit", at, "waive_0002"), /أُلغيت رسوم عدم الحضور سابقًا/);
  for (const who of ["primary", "deputy"]) {
    const rows = s.alerts(who);
    assert.equal(rows.length, 1, who);
    assert.equal(rows[0].body.replace(/[\u2066\u2069]/g, ""), "صاحب الحجز: زائر. المبلغ: 75.00 ر.س. السبب: ظرف صحي. ألغاها: سالم الموظف.");
    assert.match(rows[0].texts.en.body, /Waived by: سالم الموظف/);
    assert.equal(rows[0].subjectId, "visitor", "حذف حساب الزائر يزيل التنبيه");
  }
  assert.deepEqual(s.alerts("employee"), []);
  s.load(noShow());
  await s.operate("deputy", "booking.fee.waive", { reason: "ظرف" }, "book_visit", at);
  assert.deepEqual([s.alerts("primary"), s.alerts("deputy")], [[], []]);
});
test("الإشعاران الجديدان لمالك الإسطبل ونائبه وحدهما في القواعد وفي إشعار الجوال", async () => {
  const { pushRecipients, STORED_ALERTS, pushMessage } = await import("../functions/src/push-events");
  const members = ["admin", "employee", "owner"].map((role) => ({ id: "me", role, disabled: false, membershipApproved: true }));
  for (const kind of ["employee_invite", "employee_waiver"] as const) {
    assert.ok(STORED_ALERTS.has(kind));
    assert.deepEqual(members.map((m) => pushRecipients({ kind, stableId: "s", recipientId: "me" }, [m]).length), [1, 0, 0]);
    assert.ok(!/\d/.test(pushMessage({ kind, stableId: "s" }, "me", "t").notification.body), "إشعار الجوال بلا مبلغ ولا اسم");
    assert.match(readFileSync("firestore.rules", "utf8"), new RegExp(`function managerOnlyAlert\\(kind\\) \\{ return kind in \\[[^\\]]*'${kind}'`));
  }
});

/* ---------- الشاشات ---------- */
test("دليل الموظف وشاشاته تطابق صلاحياته", () => {
  const titles = guidesForRole("employee").flatMap((x) => x.topics.map((y) => y.title));
  for (const title of ["كيف أضيف", "سجّلت شيئًا بالخطأ"]) assert.ok(titles.some((x) => x.includes(title)), title + " " + titles.join("|"));
  assert.ok(!guidesForRole("employee").some((x) => ["members", "feedback"].includes(x.id)));
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /\{!isAdmin && !previewing && can\("invites"\) && <InvitesPanel staff /);
  assert.match(app, /tab === "members" && seesMembers/);
  assert.match(app, /\{isStaff && can\("stableDetails"\) && \(\s*<MenuLink\s*icon=\{<SlidersHorizontal \/>\}\s*label=\{message\("stableDetails"\)\}/);
  for (const [label, key] of [["stableSetupTitle", "stableSetup"], ["termsAndConditions", "stableSetup"], ["publicPage", "publicPage"]]) {
    const i = app.indexOf(`label={message("${label}")}`);
    assert.match(app.slice(i - 200, i), new RegExp(`\\{can\\("${key}"\\) && !previewing(?![^]*\\{can\\()`), label);
  }
});
