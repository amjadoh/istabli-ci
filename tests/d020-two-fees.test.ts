// إسطبلي (D-020، T-090، قرار أمجد ٢١ ديسمبر): «حسب ما يحدد المالك الاسطبل»: رسم واحد للإلغاء المتأخر وعدم الحضور (المبني)، أو رسمين.
// مثال الخطة القديمة (D48): الجلسة 150، الإلغاء المتأخر 50% = 75، وعدم الحضور كاملة = 150.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { bookingFee, bookingPolicy } from "../functions/src/services";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const fahad: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const H = "d020_horse";
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any>, id: string | undefined, now: string, requestId = `d020_${++n}`) =>
  applyCommand(s, a, { action, requestId, id, data }, now);
function stable(policy: Record<string, unknown>) {
  let s = Object.assign(emptyState(), { owners: [{ id: "fahad", displayName: "فهد" }] }) as State;
  s = run(s, admin, "horse.save", { name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01", dueDate: "2027-01-01",
    boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }, undefined, "2026-12-01T09:00:00Z", H);
  return run(s, admin, "service.save", { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
    duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 3, policy }, undefined, "2026-12-01T09:00:00Z", "ride_" + ++n);
}
function book(s: State, date: string) {
  const svc = s.services.find((x) => x.kind === "booking")!;
  const next = run(s, employee, "booking.create", { serviceId: svc.id, horseId: H, date, time: "09:00", acceptPolicy: true, expectedPrice: 150,
    expectedPolicy: bookingPolicy(svc, 150, "owner").text }, undefined, "2026-12-05T09:00:00Z");
  return { s: next, id: next.bookings.at(-1)!.id as string };
}
const fees = (s: State) => horseAccount(s, s.horses[0], "2026-12-31").items.filter((x) => x.kind === "service").map((x) => [x.id, x.amount]);

test("D-020: رسمين: الإلغاء المتأخر 75 وعدم الحضور 150 على كشف المالك", () => {
  let s = stable({ freeHours: 12, noShow: "full", percent: 0, late: { noShow: "percent", percent: 50 } });
  const policy = s.services[0].policy;
  assert.deepEqual(policy.late, { noShow: "percent", percent: 50 });
  assert.equal(bookingPolicy(s.services[0], 150).text,
    "الإلغاء مجاني قبل الموعد بـ 12 ساعة. يمكنك تعديل الحجز المؤكد إذا بقي على الموعد 12 ساعة أو أكثر. الإلغاء المتأخر: 50% من رسوم الجلسة. عدم الحضور: رسوم الجلسة كاملة.");
  const late = book(s, "2026-12-14"); s = late.s;
  const absent = book(s, "2026-12-15"); s = absent.s;
  assert.equal(bookingFee(s.bookings.find((b) => b.id === late.id)!, "late_cancel"), 75);
  s = run(s, fahad, "booking.cancel", { expectedFee: 75 }, late.id, "2026-12-13T22:00:00Z");
  s = run(s, employee, "booking.attendance", { attended: false }, absent.id, "2026-12-15T10:00:00Z");
  assert.deepEqual(fees(s).map((x) => x[1]), [75, 150]);
});

test("D-020: رسم واحد (بدون رسم مستقل) يبقى مثل ما هو: 50% للحالتين", () => {
  let s = stable({ freeHours: 12, noShow: "percent", percent: 50 });
  assert.equal(s.services[0].policy.late, undefined);
  const late = book(s, "2026-12-14"); s = late.s;
  const absent = book(s, "2026-12-15"); s = absent.s;
  s = run(s, fahad, "booking.cancel", { expectedFee: 75 }, late.id, "2026-12-13T22:00:00Z");
  s = run(s, employee, "booking.attendance", { attended: false }, absent.id, "2026-12-15T10:00:00Z");
  assert.deepEqual(fees(s).map((x) => x[1]), [75, 75]);
  assert.throws(() => stable({ freeHours: 12, noShow: "full", late: { noShow: "half" } }), /حدد رسوم الإلغاء المتأخر/);
});
