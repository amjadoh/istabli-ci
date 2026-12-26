// إسطبلي (D-021، T-091 وT-036، قرار أمجد ٢١ ديسمبر): نقل ملكية الخيل لمالك جديد داخل الإسطبل.
// «عند نقل ملكية الخيل يطلع قرار لمالك الإسطبل أو نائبه: المبلغ اللي على الخيل ينتقل للمالك الجديد، أو يبقى على المالك القديم
// ويبدأ الجديد معه من صفر. والحجوزات الجاية اللي عليها فلوس تتبع نفس الاختيار.»
// مثال المهمة: خيل عليه 2,000 (أكتوبر 1,000 ونوفمبر 1,000)، انتقل 15 نوفمبر لمالك جديد.
//   «move»: الجديد عليه 2,000.  «keep»: القديم عليه 2,000 وما يتغير، والجديد يبدأ من 15 نوفمبر.
//   بالأيام: يوم النقل للجديد (مثل يوم الخروج D-106)، فالقديم لين 14 نوفمبر: نوفمبر 1,000 × 14 ÷ 30 = 466.67، والجديد 533.33.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, HORSE_OWNER_LOCKED_STAFF, assertActionAllowed, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { horseAccount, accountRevision, ALL_OWNERS } from "../functions/src/accounts";
import { OWNER_TRANSFER_REQUIRED, PREVIOUS_OWNER_UNKNOWN, TRANSFERRED_ACCOUNT, ownerTransferNeed, transferredAccountId } from "../functions/src/owner-transfer";
import { financialSummary } from "../functions/src/finance";
import { serverMessageKey } from "../functions/src/server-messages";
import { ownerChangeWarning } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم الموظف" };
const oldOwner: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
const newOwner: Actor = { uid: "u2", role: "owner", displayName: "سعد", ownerRecordId: "o2" };
const H = "d021_horse";
const DAY = "2026-11-15";
const at = (d: string) => d + "T09:00:00Z";
let seq = 0;

/** خيل دخل 1 أكتوبر، الإيواء 1,000 بالشهر آخر كل شهر. في 15 نوفمبر عليه أكتوبر 1,000 ونوفمبر 1,000 = 2,000. */
function stable(policy = "full_month"): State {
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "o1", status: "boarding",
    entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: policy, paymentTiming: "end", feeding: [] } }, at("2026-10-01"));
  return s;
}
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const form = (s: State, extra: Record<string, unknown>) => {
  const h = horse(s);
  return { name: h.name, ownerId: h.ownerId, status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee,
    billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ...extra };
};
const transfer = (s: State, choice?: string, a: Actor = admin, day = DAY) =>
  applyCommand(s, a, { action: "horse.save", id: H, requestId: "d021_t" + ++seq, data: form(s, { ownerId: "o2", ...(choice ? { ownerTransfer: choice } : {}) }) }, at(day));
const pay = (s: State, amount: number, day: string, extra: Record<string, unknown> = {}) =>
  applyCommand(s, admin, { action: "income.pay", id: H, requestId: "d021_p" + ++seq, data: { paymentType: "partial", amount, paidAt: day,
    method: "cash", periods: [], expectedRevision: accountRevision(s, horse(s)), ...extra } }, at(day));
const lines = (s: State, day: string, owner?: string) =>
  horseAccount(s, horse(s), day, undefined, owner).items.map((x) => [x.name, x.amount, x.remaining]);
const total = (s: State, day: string, owner?: string) => horseAccount(s, horse(s), day, undefined, owner).outstanding;

test("D-021: قبل النقل على الخيل 2,000 (أكتوبر 1,000 ونوفمبر 1,000)، والسؤال لازم", () => {
  const s = stable();
  assert.deepEqual(lines(s, DAY), [["إيواء 2026-10", 1000, 1000], ["إيواء 2026-11", 1000, 1000]]);
  assert.deepEqual(ownerTransferNeed(s, horse(s), DAY), { amount: 2000, bookings: 0, unsettled: 0, unsettledFor: [], items: 2, prepaid: false, needed: true });
});

test("D-021: بدون اختيار يُرفض الحفظ، والاختيار لازم يكون move أو keep", () => {
  const s = stable();
  assert.throws(() => transfer(s), new RegExp(OWNER_TRANSFER_REQUIRED.slice(0, 30)));
  assert.throws(() => transfer(s, "half"), new RegExp(OWNER_TRANSFER_REQUIRED.slice(0, 30)));
  assert.ok(serverMessageKey(OWNER_TRANSFER_REQUIRED));
  assert.ok(serverMessageKey(PREVIOUS_OWNER_UNKNOWN));
});

test("D-021 صلاحيات: الموظف ما ينقل خيل عليه مبلغ، ومالك الخيل ما يقدر يحفظ الخيل أصلًا", () => {
  const s = stable();
  assert.throws(() => transfer(s, "move", staff), new RegExp(HORSE_OWNER_LOCKED_STAFF.slice(0, 30)));
  assert.throws(() => transfer(s, "keep", staff), new RegExp(HORSE_OWNER_LOCKED_STAFF.slice(0, 30)));
  // مالك الخيل يُرفض قبل قراءة أي مجموعة (الخادم: assertActionAllowed).
  assert.throws(() => assertActionAllowed(oldOwner, "horse.save"), /للإدارة والموظف فقط/);
  assert.throws(() => assertActionAllowed(newOwner, "horse.save"), /للإدارة والموظف فقط/);
});

test("D-021 «move»: المالك الجديد عليه 2,000، والقديم ما عليه شي", () => {
  const s = transfer(stable(), "move");
  assert.equal(horse(s).ownerId, "o2");
  assert.deepEqual(lines(s, DAY), [["إيواء 2026-10", 1000, 1000], ["إيواء 2026-11", 1000, 1000]]);
  assert.equal(total(s, DAY), 2000);
  assert.equal(total(s, DAY, "o1"), 0);
  // ديسمبر على الجديد.
  assert.equal(total(s, "2026-12-15"), 3000);
});

test("D-021 «keep» بالشهر كامل: القديم عليه 2,000 وما يتغير، والجديد يبدأ من صفر (ديسمبر أول شهر عليه)", () => {
  const s = transfer(stable(), "keep");
  assert.equal(horse(s).ownerId, "o2");
  assert.deepEqual(lines(s, DAY, "o1"), [["إيواء 2026-10", 1000, 1000], ["إيواء 2026-11", 1000, 1000]]);
  assert.equal(total(s, DAY, "o1"), 2000);
  assert.deepEqual(lines(s, DAY), []);
  assert.equal(total(s, DAY), 0);
  assert.deepEqual(lines(s, "2026-12-15"), [["إيواء 2026-12", 1000, 1000]]);
  assert.equal(total(s, "2026-12-15", "o1"), 2000, "القديم ما يتغير بعد النقل");
  // الخيل كله (الإيراد): نفس الأشهر بنفس المبالغ، ما تغيّر شي بالنقل.
  assert.equal(horseAccount(s, horse(s), "2026-12-15", undefined, ALL_OWNERS).outstanding, 3000);
  assert.equal(financialSummary(s, "2026-11", "2026-11-30").revenue, financialSummary(stable(), "2026-11", "2026-11-30").revenue);
});

test("D-021 «keep» بالأيام: القديم لين 14 نوفمبر (1,466.67)، والجديد من 15 نوفمبر (533.33)، والمجموع 2,000", () => {
  const s = transfer(stable("per_day"), "keep");
  assert.deepEqual(lines(s, DAY, "o1"), [["إيواء 2026-10", 1000, 1000], ["إيواء 2026-11", 466.67, 466.67]]);
  assert.deepEqual(lines(s, DAY), [["إيواء 2026-11", 533.33, 533.33]]);
  assert.equal(Math.round((total(s, DAY, "o1") + total(s, DAY)) * 100), 200000);
});

test("D-021: نقل أول يوم في الشهر بالأيام: الشهر كله للجديد (يوم النقل ما ينحسب على القديم)", () => {
  const s = transfer(stable("per_day"), "keep", admin, "2026-11-01");
  assert.deepEqual(lines(s, "2026-11-01", "o1"), [["إيواء 2026-10", 1000, 1000]]);
  assert.deepEqual(lines(s, "2026-11-01"), [["إيواء 2026-11", 1000, 1000]]);
});

test("D-021: الدفعات بعد «keep»: دفعة القديم تروح لبنوده (الأقدم أول)، ودفعة الجديد لبنوده", () => {
  let s = transfer(stable(), "keep");
  s = pay(s, 1500, DAY, { payerId: "o1" });
  const receipt = s.income.at(-1)!;
  assert.equal(receipt.ownerId, "o1");
  assert.deepEqual(receipt.allocations.map((x: any) => [x.id, x.amount]), [["boarding_2026-10-01", 1000], ["boarding_2026-11-01", 500]]);
  assert.deepEqual(lines(s, DAY, "o1"), [["إيواء 2026-10", 1000, 0], ["إيواء 2026-11", 1000, 500]]);
  s = pay(s, 400, "2026-12-15");
  assert.equal(s.income.at(-1)!.ownerId, "o2");
  assert.deepEqual(lines(s, "2026-12-15"), [["إيواء 2026-12", 1000, 600]]);
  assert.equal(total(s, "2026-12-15", "o1"), 500, "دفعة الجديد ما تمس بنود القديم");
  assert.throws(() => pay(s, 100, "2026-12-15", { payerId: "o3" }), new RegExp(PREVIOUS_OWNER_UNKNOWN));
});

test("D-021: خيل عليه دفعات: القديم دفع أكتوبر قبل النقل. «move» الجديد عليه نوفمبر بس، والقديم يبقى له أكتوبر مسدد", () => {
  let s = pay(stable(), 1000, "2026-11-10");
  s = transfer(s, "move");
  assert.deepEqual(lines(s, DAY), [["إيواء 2026-11", 1000, 1000]]);
  assert.deepEqual(lines(s, DAY, "o1"), [["إيواء 2026-10", 1000, 0]]);
});

test("D-021 عزل الملاك: كل مالك يشوف في التطبيق بنوده ودفعاته بس، والقديم يشوف «خيل منتقل» بدون بيانات الجديد", () => {
  let s = pay(stable(), 1000, "2026-11-10");
  s = transfer(s, "keep");
  s = pay(s, 300, "2026-12-10");
  // المالك الجديد (نفس ما تقرأه واجهته بقيود القواعد): الخيل ودفعاته هو بس، والكشف نفسه اللي يحسبه الخادم.
  const mine = visibleState(s, newOwner);
  assert.deepEqual(mine.horses.map((h) => h.id), [H]);
  assert.deepEqual(mine.income.map((r) => r.ownerId), ["o2"]);
  assert.deepEqual(horseAccount(mine, mine.horses[0], "2026-12-15").items.map((x) => [x.name, x.amount, x.remaining]),
    [["إيواء 2026-12", 1000, 700]]);
  // المالك القديم: ما يشوف الخيل ولا دفعات الجديد، ويشوف سطر خيله المنتقل بالمبلغ اللي عليه (نوفمبر 1,000).
  const theirs = visibleState(s, oldOwner);
  assert.deepEqual(theirs.horses, []);
  assert.ok(theirs.income.every((r) => r.ownerId === "o1"));
  const record = theirs.activities.find((x) => x.action === TRANSFERRED_ACCOUNT)!;
  assert.equal(record.id, transferredAccountId(H, "o1"));
  assert.equal(record.outstanding, 1000);
  assert.deepEqual(record.items.map((x: any) => [x.name, x.amount, x.remaining]), [["إيواء 2026-10", 1000, 0], ["إيواء 2026-11", 1000, 1000]]);
  assert.ok(!JSON.stringify(record).includes("سعد") && !JSON.stringify(record).includes("o2"), "ما فيه أي بيانات للمالك الجديد");
  // ودفعة القديم بعدها تحدّث سطره.
  s = pay(s, 1000, "2026-12-12", { payerId: "o1" });
  assert.equal(visibleState(s, oldOwner).activities.find((x) => x.action === TRANSFERRED_ACCOUNT)!.outstanding, 0);
  assert.ok(!visibleState(s, newOwner).activities.some((x) => x.action === TRANSFERRED_ACCOUNT));
});

test("D-021: الحجوزات الجاية برسوم تتبع نفس الاختيار", () => {
  const withBooking = () => {
    const s = stable();
    s.bookings.push({ id: "d021_b1", who: "owner", horseId: H, ownerId: "o1", ownerName: "فهد", status: "confirmed", price: 200, date: "2026-11-20", time: "17:00", serviceId: "ride" });
    s.bookings.push({ id: "d021_b2", who: "owner", horseId: H, ownerId: "o1", ownerName: "فهد", status: "confirmed", price: 0, date: "2026-11-21", time: "17:00", serviceId: "ride" });
    return s;
  };
  assert.equal(ownerTransferNeed(withBooking(), horse(withBooking()), DAY).bookings, 1, "الحجز بدون رسوم ما ينعد");
  const moved = transfer(withBooking(), "move");
  assert.equal(moved.bookings.find((b) => b.id === "d021_b1")!.ownerId, "o2");
  const kept = transfer(withBooking(), "keep");
  assert.equal(kept.bookings.find((b) => b.id === "d021_b1")!.ownerId, "o1");
  assert.deepEqual(kept.ownerPeriods[0].periods.at(-1).bookingIds.sort(), ["d021_b1", "d021_b2"]);
  // القديم يشوف حجزه اللي بقي باسمه، والجديد ما يشوفه.
  assert.ok(visibleState(kept, oldOwner).bookings.some((b) => b.id === "d021_b1"));
  assert.ok(!visibleState(kept, newOwner).bookings.some((b) => b.id === "d021_b1"));
  // ورسوم الحجز لما تنسجل على الخيل تروح للقديم.
  const h = horse(kept);
  h.serviceCharges = [{ id: "booking_session_d021_b1", bookingId: "d021_b1", source: "booking", name: "ركوب", amount: 200, date: "2026-11-20", createdAt: at("2026-11-20") }];
  assert.ok(horseAccount(kept, h, "2026-11-30", undefined, "o1").items.some((x) => x.id === "service_charge_booking_session_d021_b1" && x.amount === 200));
  assert.ok(!horseAccount(kept, h, "2026-11-30").items.some((x) => x.id === "service_charge_booking_session_d021_b1"));
});

test("D-021: خيل ما عليه شي: يتغيّر المالك بدون سؤال (والموظف يقدر مثل قبل)", () => {
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "نجمة", ownerId: "o1", status: "boarding",
    entryDate: "2026-12-01", dueDate: "2027-01-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, at("2026-11-20"));
  assert.equal(ownerTransferNeed(s, horse(s), "2026-11-20").needed, false);
  const after = applyCommand(s, staff, { action: "horse.save", id: H, requestId: "d021_free", data: form(s, { ownerId: "o2" }) }, at("2026-11-20"));
  assert.equal(horse(after).ownerId, "o2");
  assert.equal(horse(after).ownerPeriods, undefined);
  // لا فترة مالية، ويوم النقل محفوظ وحده (D-148، أحكام المراجعة، 2).
  assert.deepEqual(after.ownerPeriods.map((x) => [x.periods, x.owners.map((o: any) => [o.ownerId, o.from, o.to])]), [[[], [["o1", "", "2026-11-19"]]]]);
});

test("T-036: تنبيه تغيير المالك ينحسب من نفس الاختيار", () => {
  const s = stable();
  const values = { ...horse(s), ownerId: "o2" };
  assert.match(ownerChangeWarning(s, values, DAY, "admin"), /اختر ما يحدث للمبلغ/);
  assert.match(ownerChangeWarning(s, { ...values, ownerTransfer: "move" }, DAY, "admin"), /ينتقل إلى سعد: المتبقي على هذا الخيل 2,000\.00 ر\.س/);
  assert.match(ownerChangeWarning(s, { ...values, ownerTransfer: "keep" }, DAY, "admin"), /يبقى على فهد: المتبقي 2,000\.00 ر\.س\. ويبدأ حساب سعد من صفر/);
  assert.equal(ownerChangeWarning(s, values, DAY, "employee"), "", "للإدارة وحدها");
  assert.equal(ownerChangeWarning(s, { ...horse(s) }, DAY, "admin"), "", "المالك ما تغيّر");
});

test("D-021: لوحة مستحقات الملاك بعد «keep» تجمع الاثنين: القديم باسمه والجديد باسمه، والمجموع ما تغيّر", async () => {
  const { ownerReceivablesToDate } = await import("../functions/src/home-summary");
  const before = ownerReceivablesToDate(stable(), "2026-12-15");
  const s = transfer(stable(), "keep");
  const after = ownerReceivablesToDate(s, "2026-12-15");
  assert.equal(after.due, before.due);
  assert.equal(after.outstanding, before.outstanding);
  assert.deepEqual(after.lateOwners.map((x) => [x.name, x.amount]), [["فهد", 2000]]);
});
