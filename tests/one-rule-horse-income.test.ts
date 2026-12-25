// إسطبلي (D-134، الحكم 4، البند 2): إيراد الخيل = بنود كشفه لشهرها (إيواء، خدمات، رسوم حجز، مصروفات على المالك)، بلا شرط أيام إقامته، وصفه في «صافي كل خيل» لو له مبلغ.
// كان الكشف يطالب بـ3,000 مدفوعة وإيراد ديسمبر 0، وحجز 150 سُجّل حضوره بعد الخروج لا يدخل أي شهر.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { accountingStartProblem, withAccountingStart } from "../functions/src/accounting-start-shift";
import { financialSummary, monthMovement } from "../functions/src/finance";
import { bookingPolicy } from "../functions/src/services";
import { incomeParts } from "../src/account-labels";
import { t } from "../src/i18n";

registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const { netRows } = await import("../src/horse-net-report");
const NOV = "2026-11", DEC = "2026-12", H = "barq_horse", TODAY = "2026-12-10";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string, at = "09:00") => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "ohi_" + String(++seq).padStart(5, "0"), data }, `${day}T${at}:00Z`);
/** «برق» 3,000 «الشهر كاملًا» من 1 نوفمبر. */
const stable = (paymentTiming = "end") => applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: H,
  data: { name: "برق", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming, feeding: [] } }, "2026-11-01T06:00:00Z");
const horse = (s: State) => s.horses[0], F = (s: State, m: string) => financialSummary(s, m, TODAY);
const checkout = (s: State, exitDate: string, extra = {}) => run(s, "horse.checkout", { exitDate, exitReason: "customer_request", ...extra }, exitDate, H, "15:00");
const claimed = (s: State, month: string) => horseAccount(s, horse(s), "2027-01-31", "2027-01-31", ALL_OWNERS).items.filter((x) => x.month === month).reduce((n, x) => n + x.amount, 0);
const net = (s: State, m: string) => netRows(s, m).map((r) => [r.name, r.income, r.net, r.exit]);

test("البند 2: خرج 1 ديسمبر و«لا يُسترد شيء»: إيراد ديسمبر 3,000 كما في الكشف؛ ومقدّمة مُعادة: 0", () => {
  const s0 = stable("start"), paid = run(s0, "income.pay", { paymentType: "partial", periods: [], amount: 6000, paidAt: "2026-12-01", method: "cash", expectedRevision: accountRevision(s0, horse(s0)) }, "2026-12-01", H, "07:00");
  for (const [prepaidExit, amount] of [["keep", 3000], ["credit", 0]] as const) {
    const s = checkout(paid, "2026-12-01", { prepaidExit });
    assert.deepEqual([claimed(s, DEC), F(s, DEC).expected, monthMovement(s, DEC, F(s, DEC)).revenue], [amount, amount, amount], prepaidExit);
    assert.deepEqual(net(s, DEC), amount ? [["برق", 3000, 3000, "2026-12-01"]] : []);
  }
});
test("خيل طلع 1 نوفمبر بعد دفعة أُلغيت، ثم رجع 8 ديسمبر: لا يُطالب بنوفمبر بعد رجوعه (كان 3,000 ليست في أي تقرير)", () => {
  let s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: H,
    data: { name: "برق", ownerId: "fahd", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-10-01T06:00:00Z");
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 3500, paidAt: "2026-11-08", method: "cash", expectedRevision: accountRevision(s, horse(s)) }, "2026-11-13", H);
  s = run(s, "income.void", { reason: "خطأ", expectedRevision: accountRevision(s, horse(s)) }, "2026-11-13", s.income[0].id, "10:00");
  s = run(s, "horse.checkout", { exitDate: "2026-11-01", exitReason: "customer_request" }, "2026-11-14", H);
  const months = (x: State) => ["2026-10", NOV, DEC].map((m) => [claimed(x, m), F(x, m).expected]);
  assert.deepEqual(months(s), [[3000, 3000], [0, 0], [0, 0]]);
  s = run(s, "horse.restore", { entryDate: "2026-12-08" }, "2026-12-08", H);
  assert.deepEqual(months(s), [[3000, 3000], [0, 0], [3000, 3000]]);
  assert.equal(horseAccount(s, horse(s), "2026-12-31").outstanding, 6000, "أكتوبر وديسمبر");
});
test("البند 2: خدمة 100 سُجّلت يوم الخروج (1 ديسمبر) تدخل ديسمبر", () => {
  let s = run(stable(), "service.save", { kind: "horse", name: "قص حوافر", billing: "per_use", unit: "time", price: 100 }, "2026-11-02");
  s = checkout(run(s, "service.record", { serviceId: s.services[0].id, horseId: H, date: "2026-12-01", quantity: 1, expectedUnitPrice: 100 }, "2026-12-01"), "2026-12-01");
  assert.deepEqual([claimed(s, DEC), F(s, DEC).services, net(s, DEC)], [100, 100, [["برق", 100, 100, "2026-12-01"]]]);
});
/** حجز 150 يوم 29/11، والخيل خرج 30/11. */
function booked() {
  let s = run(stable(), "service.save", { kind: "booking", name: "تدريب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 2, visitorPrice: 150, ownerFree: false, ownerPrice: 150,
    policy: { freeHours: 0, noShow: "full" } }, "2026-11-02");
  s = run(s, "booking.create", { who: "owner", horseId: H, serviceId: s.services[0].id, date: "2026-11-29", time: "10:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(s.services[0], 150, "owner").text }, "2026-11-28");
  return checkout(s, "2026-11-30");
}
test("البند 2: حجز 29/11 سُجّل حضوره 2 ديسمبر بعد خروج الخيل: 150 في ديسمبر، والمجموع 3,150 كالكشف", () => {
  let s = run(booked(), "finance.rollover", {}, "2026-12-01");
  s = run(s, "booking.attendance", { attended: true }, "2026-12-02", s.bookings[0].id);
  assert.deepEqual([NOV, DEC].map((m) => [claimed(s, m), monthMovement(s, m, F(s, m)).revenue]), [[3000, 3000], [150, 150]]);
  assert.deepEqual(net(s, DEC), [["برق", 150, 150, "2026-11-30"]]);
});
test("البند 2: رسوم عدم حضور أُلغيت بعد إقفال شهرها وخروج الخيل: −150 في ديسمبر بصفها واسمها", () => {
  let s = booked();
  s = run(run(s, "booking.attendance", { attended: false }, "2026-11-30", s.bookings[0].id, "16:00"), "finance.rollover", {}, "2026-12-01");
  s = run(s, "booking.fee.waive", { reason: "عذر" }, "2026-12-05", s.bookings[0].id);
  assert.deepEqual([F(s, NOV).services, F(s, DEC).services, net(s, DEC)], [150, -150, [["برق", -150, -150, "2026-11-30"]]]);
  assert.deepEqual(incomeParts(F(s, DEC).horses[0]), [[t("boardingFees"), 0], [t("services"), -150]], "أجزاء الدخل مجموعها الدخل");
  assert.equal(F(s, DEC).lossCount, 1);
});
test("البند 2: مصروف على المالك قبل بداية الحسابات ليس في كشف لا يحسبه تقرير، ونقل البداية بعده يُرفض بمبلغه", () => {
  let s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: H,
    data: { name: "برق", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-12-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-11-01T06:00:00Z");
  s = run(s, "expense.save", { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-11-05" }, "2026-11-05");
  assert.deepEqual([claimed(s, NOV), F(s, NOV).recoveries], [300, 300]);
  assert.match(accountingStartProblem(s, DEC, TODAY).problem, /مبلغًا متبقيًا 300\.00/);
  const moved = withAccountingStart(s, DEC), mine = visibleState(moved, { uid: "u", role: "owner", displayName: "فهد", ownerRecordId: "fahd" } as Actor);
  for (const x of [moved, mine]) assert.ok(!horseAccount(x, x.horses[0], TODAY).items.some((i) => i.kind === "expense"));
});
