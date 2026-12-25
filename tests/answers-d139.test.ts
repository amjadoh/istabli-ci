// إسطبلي (D-139، أجوبة أمجد 25 ديسمبر): إلغاء الحضور، وصورة الخيل من مالكه، وأسباب الخروج، وخانتا رئيسية المالك، والشراء الآجل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, EXIT_REASONS, type Actor, type State } from "../functions/src/domain";
import { financialSummary, expensePaid, supplierDues } from "../functions/src/finance";
import { bookingPolicy, visitorBalance } from "../functions/src/services";
import { attendanceUndoProblem, ATTENDANCE_PAID } from "../functions/src/service-commands";
import { bookingTransition } from "../functions/src/push-events";
import { monthlyOverview } from "../functions/src/monthly-overview";
import { operationalFollowUp } from "../functions/src/follow-up";
import { ownerMonthDue, ownerMonthPaid } from "../src/owner-collection";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const other: Actor = { uid: "u_saad", role: "owner", displayName: "سعد", ownerRecordId: "saad" };
const guest: Actor = { uid: "u_guest", role: "visitor", displayName: "ضيف" };
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = "2026-12-10T09:00:00Z") =>
  applyCommand(s, a, { action, requestId: `d139_${++n}`, id, data }, now);
const said = (fn: () => unknown) => { try { fn(); return "قُبل"; } catch (e) { return (e as Error).message; } };
const ride = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false, duration: 60, breakMinutes: 0,
  days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "20:00", capacity: 3, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
function base(): State {
  let s = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }) as State;
  s = applyCommand(s, admin, { action: "horse.save", requestId: "horse_1", data: { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-12-01T09:00:00Z");
  s = applyCommand(s, admin, { action: "service.save", requestId: "svc_ride", data: ride }, "2026-12-01T09:00:00Z");
  return applyCommand(s, admin, { action: "meal.save", requestId: "meal_hay", data: { name: "برسيم", unit: "ربطة", minThreshold: 1 } }, "2026-12-01T09:00:00Z");
}
const visit = (s: State) => {
  const svc = s.services.find((x) => x.id === "svc_ride")!, day = "2026-12-11";
  s = run(s, guest, "booking.create", { serviceId: "svc_ride", date: day, time: "17:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(svc, 150, "visitor").text });
  const id = String(s.bookings.at(-1)!.id);
  return { s: run(s, admin, "booking.review", { decision: "confirm" }, id), id };
};
const LATE = "2026-12-11T18:00:00Z", balance = (s: State) => visitorBalance(s.visitorAccounts.find((x) => x.visitorId === "u_guest")).balance;

test("س3: «حضر» بالغلط يُلغى بسبب، ويرجع الحجز مؤكدًا بلا مبلغ، ويُسجَّل من جديد", () => {
  const v = visit(base());
  let s = run(v.s, employee, "booking.attendance", { attended: true }, v.id, LATE);
  assert.equal(balance(s), 150);
  assert.equal(said(() => run(s, employee, "booking.fee.waive", { reason: " " }, v.id, LATE)), "أكمل سبب الإلغاء");
  const before = s.bookings.find((b) => b.id === v.id)!;
  s = run(s, employee, "booking.fee.waive", { reason: "ما جاء" }, v.id, LATE);
  const b = s.bookings.find((x) => x.id === v.id)!;
  assert.deepEqual([b.status, b.charged, b.attendanceUndone.reason, b.attendanceUndone.amount, balance(s)], ["confirmed", 0, "ما جاء", 150, 0]);
  assert.equal(bookingTransition(before, b), "attendance_undone", "ليس «تأكيد حجز» جديدًا");
  // يُسجَّل «لم يحضر» برسومه، ثم «حضر» من جديد بعد إلغائه: بند جديد لا يصطدم بالملغى.
  assert.equal(balance(run(s, employee, "booking.attendance", { attended: false }, v.id, LATE)), 75);
  const again = run(s, employee, "booking.attendance", { attended: true }, v.id, LATE);
  assert.equal(balance(again), 150);
  assert.equal(balance(run(again, admin, "booking.fee.waive", { reason: "مرة ثانية" }, v.id, LATE)), 0);
});
test("س3: عليه دفعة لا يُلغى، ومالك الخيل والزائر لا يلغيان", () => {
  const v = visit(base());
  let s = run(v.s, employee, "booking.attendance", { attended: true }, v.id, LATE);
  for (const who of [owner, guest]) assert.notEqual(said(() => run(s, who, "booking.fee.waive", { reason: "عذر" }, v.id, LATE)), "قُبل");
  s = run(s, admin, "visitor.payment", { amount: 10, method: "cash", paidAt: "2026-12-11" }, s.visitorAccounts[0].id, LATE);
  assert.equal(attendanceUndoProblem(s, s.bookings.find((x) => x.id === v.id)!, "2026-12-11"), ATTENDANCE_PAID);
});
test("س4: مالك الخيل يضع صورة خيله وحدها، وغيره لا", () => {
  const photo = "data:image/jpeg;base64," + "A".repeat(400), s = base(), h = (x: State) => x.horses.find((y) => y.id === "horse_1")!;
  const after = run(s, owner, "horse.photo", { photoURL: photo, name: "اسم ثاني", boardingFee: 1 }, "horse_1");
  assert.deepEqual([h(after).photoURL, h(after).name, h(after).boardingFee], [photo, "نجمة", 1000]);
  assert.equal(h(run(after, owner, "horse.photo", { photoURL: "" }, "horse_1")).photoURL, "");
  for (const who of [other, guest, employee]) assert.notEqual(said(() => run(s, who, "horse.photo", { photoURL: photo }, "horse_1")), "قُبل");
  assert.equal(said(() => run(s, owner, "horse.photo", { photoURL: "https://example.test/x.jpg" }, "horse_1")), "صورة الخيل غير صالحة أو حجمها كبير");
  assert.equal(said(() => run(s, owner, "horse.photo", { photoURL: "data:image/jpeg;base64," + "A".repeat(260001) }, "horse_1")), "صورة الخيل غير صالحة أو حجمها كبير");
});
test("س5: كل سبب خروج يُحفظ، و«سبب آخر» يحتاج نصه", () => {
  for (const exitReason of EXIT_REASONS) {
    const s = run(base(), admin, "horse.checkout", { exitDate: "2026-12-10", exitReason, exitNote: exitReason === "other" ? "سفر" : "نص قديم" }, "horse_1");
    assert.deepEqual([s.horses[0].exitReason, s.horses[0].exitNote], [exitReason, exitReason === "other" ? "سفر" : ""]);
  }
  assert.equal(said(() => run(base(), admin, "horse.checkout", { exitDate: "2026-12-10", exitReason: "other" }, "horse_1")), "أكمل سبب الخروج");
  assert.equal(said(() => run(base(), admin, "horse.checkout", { exitDate: "2026-12-10", exitReason: "gift" }, "horse_1")), "حدد سبب الخروج");
});
test("س6: مستحق الشهر كله (إيواء ومصروف على المالك) لا يقل عن المسدد منه", () => {
  const s = run(base(), admin, "expense.save", { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: ["horse_1"], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05" });
  const due = ownerMonthDue(s, s.horses, "2026-12", "fahad"), paid = ownerMonthPaid(s, s.horses, "2026-12", "fahad");
  assert.deepEqual([due, paid], [1300, 0]);
});
const buy = { amount: 10, total: 1000, paidAt: "2026-12-05", payment: "later", supplier: "مزرعة النخيل" };
test("س1: شراء آجل: المخزون والتكلفة كالمدفوع، والمدفوع صفر حتى السداد", () => {
  const paid = run(base(), admin, "stock.purchase", { ...buy, payment: "now", method: "cash" }, "meal_hay"), later = run(base(), employee, "stock.purchase", buy, "meal_hay");
  const [p, l] = [financialSummary(paid, "2026-12", "2026-12-10"), financialSummary(later, "2026-12", "2026-12-10")];
  for (const k of ["invoicePurchases", "stockValue", "total", "purchases"] as const) assert.equal(l[k], p[k], k);
  assert.deepEqual([p.paid, l.paid, supplierDues(later)[0].remaining, monthlyOverview(later, "2026-12", "2026-12-10").unpaid], [1000, 0, 1000, 1000]);
  const bill = supplierDues(later)[0], part = run(later, employee, "expense.pay", { period: bill.period, amount: 600, expectedRemaining: 1000, paidAt: "2026-12-09" }, bill.bill.id);
  assert.deepEqual([supplierDues(part)[0].remaining, financialSummary(part, "2026-12", "2026-12-10").inventoryPaid], [400, 600]);
  assert.equal(said(() => run(later, admin, "stock.purchase", { ...buy, supplier: "" }, "meal_hay")), "اكتب اسم المورد؛ المبلغ مستحق له حتى تسجّل سداده");
  assert.match(said(() => run(later, admin, "expense.delete", {}, bill.bill.id)), /شراء مخزون/);
});
test("س1: تصحيح شراء آجل: شهر مفتوح يغيّر المستحق، وأقل من المسدد يُرفض، وشهر مقفل بلا نقد", () => {
  let s = run(base(), admin, "stock.purchase", buy, "meal_hay");
  const t = () => s.inventoryTransactions.find((x) => x.movementKind === "purchase")!;
  const fix = (total: number, now: string) => run(s, admin, "stock.purchase.correct", { amount: 10, total, reason: "فاتورة", expectedCorrectionId: t().latestCorrectionId || t().id }, t().id, now);
  assert.equal(supplierDues(fix(900, "2026-12-10T09:00:00Z"))[0].remaining, 900);
  const paidPart = run(s, admin, "expense.pay", { period: "2026-12", amount: 950, expectedRemaining: 1000, paidAt: "2026-12-09" }, t().expenseId);
  const keep = s; s = paidPart;
  assert.match(said(() => fix(900, "2026-12-10T09:00:00Z")), /أقل من المسدد/);
  s = run(keep, admin, "finance.rollover", {}, undefined, "2027-01-05T09:00:00Z");
  assert.equal(s.financialPeriods.find((p) => p.id === "2026-12")?.closed, true);
  // القاعدة نفسها وشهره مقفل: سُدّد 950 في يناير، فلا يُصحَّح إلى 900 ولا يُسجَّل استرداد.
  const open = s;
  s = run(s, admin, "expense.pay", { period: "2026-12", amount: 950, expectedRemaining: 1000, paidAt: "2027-01-05" }, t().expenseId, "2027-01-05T10:00:00Z");
  assert.match(said(() => fix(900, "2027-01-06T09:00:00Z")), /أقل من المسدد/);
  s = open;
  s = fix(900, "2027-01-06T09:00:00Z");
  assert.deepEqual([supplierDues(s)[0].remaining, financialSummary(s, "2027-01", "2027-01-06").paid, financialSummary(s, "2027-01", "2027-01-06").invoicePurchases, financialSummary(s, "2026-12", "2027-01-06").invoicePurchases], [900, 0, -100, 1000]);
  assert.equal(expensePaid(s, t().expenseId, "2026-12"), 100, "الطرف المقابل بلا نقد");
});
test("س1: مثال الخطة بأرقامه: سداد جزئي، وتصحيح والشهر مفتوح ثم مقفل، ثم فتحه", () => {
  let s = run(base(), admin, "stock.purchase", buy, "meal_hay", "2026-12-05T09:00:00Z");
  const t = () => s.inventoryTransactions.find((x) => x.movementKind === "purchase")!;
  const fix = (total: number, now: string) => run(s, admin, "stock.purchase.correct", { amount: 10, total, reason: "فاتورة", expectedCorrectionId: t().latestCorrectionId || t().id }, t().id, now);
  const pay = (amount: number, left: number, day: string) => run(s, admin, "expense.pay", { period: "2026-12", amount, expectedRemaining: left, paidAt: day }, t().expenseId, day + "T10:00:00Z");
  /** مشتريات ديسمبر، مشتريات يناير، المدفوع ديسمبر، المدفوع يناير، مستحق للمورد، قيمة المخزون الحين، «مصروفات غير مسددة» في توقع النقد. */
  const row = (day: string) => {
    const dec = financialSummary(s, "2026-12", day), jan = day > "2027" ? financialSummary(s, "2027-01", day) : undefined;
    return [dec.invoicePurchases, jan?.invoicePurchases ?? 0, dec.paid, jan?.paid ?? 0, supplierDues(s)[0]?.remaining ?? 0, (jan || dec).stockValue, operationalFollowUp(s, day).forecast.payables.total];
  };
  const steps: [string, () => State, number[]][] = [
    ["2026-12-05", () => s, [1000, 0, 0, 0, 1000, 1000, 1000]],
    ["2026-12-09", () => pay(600, 1000, "2026-12-09"), [1000, 0, 600, 0, 400, 1000, 400]],
    ["2026-12-10", () => fix(900, "2026-12-10T11:00:00Z"), [900, 0, 600, 0, 300, 900, 300]],
    ["2027-01-01", () => run(s, admin, "finance.rollover", {}, undefined, "2027-01-01T09:00:00Z"), [900, 0, 600, 0, 300, 900, 300]],
    ["2027-01-05", () => pay(100, 300, "2027-01-05"), [900, 0, 600, 100, 200, 900, 200]],
    ["2027-01-06", () => fix(850, "2027-01-06T11:00:00Z"), [900, -50, 600, 100, 150, 850, 150]],
  ];
  for (const [day, next, want] of steps) { s = next(); assert.deepEqual(row(day), want, day); }
  assert.match(said(() => fix(650, "2027-01-06T12:00:00Z")), /أقل من المسدد/, "المسدد 700");
  s = run(s, admin, "finance.reopen", { month: "2026-12", reason: "فاتورة" }, undefined, "2027-01-07T09:00:00Z");
  s = fix(800, "2027-01-07T10:00:00Z");
  assert.deepEqual(row("2027-01-07"), [800, 0, 600, 100, 100, 800, 100]);
});
