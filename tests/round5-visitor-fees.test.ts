// إسطبلي (الجولة الخامسة، البند 15، D-020): رسوم عدم الحضور لا تأخذ دفعة جلسة سُددت قبلها في اليوم نفسه.
// المثال باليد: جلسة 151.30 مسددة، ثم موعد ثانٍ «لم يحضر» برسوم 50% = 75.65. الجلسة مسددة، والرسوم عليها 75.65، والزائر ممنوع من الحجز.
import { test } from "node:test";
import assert from "node:assert/strict";
import * as fc from "fast-check";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { bookingPolicy, visitorBalance } from "../functions/src/services";
import { visitorCash, visitorRevenue } from "../functions/src/receipt-cash";
import { noShowFeeWaiveProblem } from "../functions/src/service-commands";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, visitor: Actor = { uid: "visitor_1", role: "visitor", displayName: "سارة" };
const at = (t: string, day = "2026-12-22") => `${day}T${t}:00+03:00`;
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, now: string, id?: string) =>
  applyCommand(s, a, { action, data, ...(id ? { id } : {}), requestId: "r5v_" + String(++seq).padStart(4, "0") }, new Date(now).toISOString());
const policy = (s: State) => bookingPolicy(s.services.find((x) => x.id === "tour")!, 151.3, "visitor").text;
const book = (s: State, a: Actor, time: string, now: string, date = "2026-12-22") => run(s, a, "booking.create", { serviceId: "tour", date, time, acceptPolicy: true,
  expectedPrice: 151.3, expectedPolicy: policy(s), ...(a.role === "visitor" ? {} : { who: "visitor", visitorId: visitor.uid }) }, now);
const balance = (s: State) => visitorBalance(s.visitorAccounts.find((x) => x.visitorId === visitor.uid));
const lines = (s: State) => Object.fromEntries(balance(s).lines.map((x) => [x.kind, [x.amount, x.paid, x.remaining]]));
/** جلسة 09:00 حضرها وسددها، ثم موعد 11:00 لم يحضره. */
function example() {
  let s = run(emptyState(), admin, "service.save", { kind: "booking", name: "جولة في الإسطبل", description: "", visitorPrice: 151.3, ownerPrice: 0, ownerFree: true, duration: 60,
    breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "09:00", to: "20:00", capacity: 3, policy: { freeHours: 2, noShow: "percent", percent: 50 } }, at("07:00"), "tour");
  s = book(s, visitor, "09:00", at("07:00"));
  s = run(s, admin, "booking.review", { decision: "confirm" }, at("07:05"), s.bookings[0].id);
  s = book(s, visitor, "11:00", at("07:10"));
  s = run(s, admin, "booking.review", { decision: "confirm" }, at("07:15"), s.bookings[1].id);
  s = run(s, admin, "booking.attendance", { attended: true }, at("09:30"), s.bookings[0].id);
  s = run(s, admin, "visitor.payment", { amount: 151.3, method: "cash" }, at("10:00"), visitor.uid);
  return run(s, admin, "booking.attendance", { attended: false }, at("11:30"), s.bookings[1].id);
}
test("15: جلسة 151.30 مسددة ثم رسوم 75.65 في اليوم نفسه: الجلسة مسددة والرسوم عليها، والخادم يمنع الحجز حتى السداد", () => {
  let s = example();
  assert.deepEqual(lines(s), { session: [151.3, 151.3, 0], no_show: [75.65, 0, 75.65] });
  assert.deepEqual([balance(s).balance, balance(s).unpaidFees, balance(s).blocked], [75.65, 75.65, true]);
  assert.throws(() => book(s, visitor, "10:00", at("12:00"), "2026-12-23"), /غير مسددة/);
  assert.throws(() => book(s, admin, "10:00", at("12:00"), "2026-12-23"), /غير مسددة/);
  assert.equal(noShowFeeWaiveProblem(s, s.bookings[1], "2026-12-22"), "", "رسوم لم يُسدد منها شيء تُلغى");
  assert.deepEqual([visitorRevenue(s, "2026-12"), visitorCash(s, "2026-12")], [226.95, 151.3], "المجاميع كما هي");
  s = run(s, admin, "visitor.payment", { amount: 75.65, method: "cash" }, at("12:10"), visitor.uid);
  assert.deepEqual([balance(s).balance, balance(s).blocked], [0, false]);
  assert.equal(book(s, visitor, "10:00", at("12:20"), "2026-12-23").bookings.length, 3);
});
test("15: رسوم بتاريخ أقدم من الجلسة المسددة وسُجّلت بعدها لا تأخذ دفعتها", () => {
  const b = visitorBalance({ charges: [
    { id: "session_b", kind: "session", amount: 151.3, date: "2026-12-22", createdAt: "2026-12-22T07:00:00.000Z" },
    { id: "late_cancel_a", kind: "late_cancel", amount: 75.65, date: "2026-12-21", createdAt: "2026-12-23T07:00:00.000Z" },
  ], payments: [{ id: "p", amount: 151.3 }] } as any);
  assert.deepEqual(b.lines.map((x) => [x.id, x.remaining]), [["session_b", 0], ["late_cancel_a", 75.65]]);
  assert.equal(b.blocked, true);
});
test("15: بيانات قديمة بلا وقت تسجيل: بالتاريخ ثم الجلسة قبل الرسوم، بترتيب ثابت", () => {
  const charges = [{ id: "no_show_a", kind: "no_show", amount: 30, date: "2026-12-05" }, { id: "session_z", kind: "session", amount: 100, date: "2026-12-05" }, { id: "session_m", kind: "session", amount: 40, date: "2026-12-04" }];
  for (const list of [charges, [...charges].reverse()]) {
    const b = visitorBalance({ charges: list, payments: [{ id: "p", amount: 140 }] } as any);
    assert.deepEqual(b.lines.map((x) => [x.id, x.remaining]), [["session_m", 0], ["session_z", 0], ["no_show_a", 30]]);
  }
});
test("خاصية 15: المجموع = المستحق − المدفوع بالهللة، وأي بند جديد لا يغيّر المسدد من بند سابق", async () => {
  const charge = fc.record({ kind: fc.constantFrom("session", "no_show", "late_cancel"), amount: fc.integer({ min: 1, max: 50000 }), day: fc.integer({ min: 1, max: 28 }), id: fc.string({ minLength: 1, maxLength: 4 }) });
  await fc.assert(fc.property(fc.uniqueArray(charge, { minLength: 2, maxLength: 9, selector: (x) => x.id }), fc.double({ min: 0, max: 1, noNaN: true }), (rows, share) => {
    const charges = rows.map((x, i) => ({ id: x.id, kind: x.kind, amount: x.amount / 100, date: `2026-12-${String(x.day).padStart(2, "0")}`, createdAt: new Date(Date.UTC(2026, 11, 1, 0, i)).toISOString() }));
    const before = charges.slice(0, -1), due = rows.slice(0, -1).reduce((n, x) => n + x.amount, 0), paid = Math.floor(due * share);
    const payments = [{ id: "p", amount: paid / 100 }];
    const a = visitorBalance({ charges: before, payments } as any), b = visitorBalance({ charges, payments } as any);
    for (const x of a.lines) assert.equal(b.lines.find((y) => y.id === x.id)!.paid, x.paid);
    assert.equal(Math.round(b.balance * 100), due + rows.at(-1)!.amount - paid);
  }), { numRuns: 200 });
});
