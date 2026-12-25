// إسطبلي: الزائر الذي قُبل طلب إيوائه فصار مالكاً يبقى يرى زياراته التي حجزها كزائر وحساب الزائر الخاص به،
// ويلغيها ويغيّر موعدها، ورسومه غير المسددة تتبعه. حجوزات غيره لا تظهر له ولا يديرها. بلا قاعدة بيانات.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { bookingPolicy, visitorBalance } from "../functions/src/services";
import { needs } from "../functions/src/operate-needs";

const NOW = "2026-11-09T11:00:00Z"; // 14:00 بتوقيت الرياض
const TODAY = "2026-11-09", TOMORROW = "2026-11-10";
const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
const guest: Actor = { uid: "guest", role: "visitor", displayName: "سارة الزائرة" };
const guest2: Actor = { uid: "guest2", role: "visitor", displayName: "زائر آخر" };
const plain: Actor = { uid: "own", role: "owner", displayName: "مالك قديم", ownerRecordId: "o1" };
const member = (a: Actor) => ({ id: a.uid, uid: a.uid, displayName: a.displayName, role: a.role, disabled: false, membershipApproved: true,
  ...(a.ownerRecordId ? { ownerRecordId: a.ownerRecordId } : {}) });
let n = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any> = {}, id?: string, now = NOW) =>
  applyCommand(s, a, { action, id, data, requestId: `promoted_test_${++n}` }, now);
const ride = {
  kind: "booking", name: "زيارة الإسطبل", description: "", visitorPrice: 150, ownerPrice: 0, ownerFree: true,
  duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "19:00", capacity: 3,
  policy: { freeHours: 12, noShow: "full", percent: 0 },
};
function stable(): State {
  let s = emptyState();
  s.users = [member(admin), member(guest), member(guest2), member(plain)];
  s.owners = [{ id: "o1", displayName: "مالك قديم" }];
  s.horses = [{ id: "h_old", name: "نجمة", ownerId: "o1", ownerName: "مالك قديم", status: "boarding",
    entryDate: "2026-09-01", dueDate: "2026-09-01", paymentTiming: "start", boardingFee: 1500, feeding: [] }];
  s.settings = [{ id: "main", stableName: "إسطبل الفحص" }];
  s = run(s, admin, "service.save", ride, "ride");
  return s;
}
const book = (s: State, a: Actor, data: Record<string, any>) => {
  const who = a.role === "visitor" || data.who === "visitor" ? "visitor" : "owner";
  const price = who === "visitor" ? 150 : 0;
  const svc = s.services.find((x) => x.id === "ride")!;
  return run(s, a, "booking.create", { serviceId: "ride", date: TODAY, time: "17:00", acceptPolicy: true, expectedPrice: price,
    expectedPolicy: bookingPolicy(svc, price, who).text, ...data });
};
/** زائر حجز زيارتين (واحدة مؤكدة قريبة وواحدة بعيدة معلّقة)، ثم قُبل طلب إيوائه فصار مالكاً. */
function promoted() {
  let s = stable();
  s = book(s, guest, {});
  const near = s.bookings.at(-1)!.id;
  s = run(s, admin, "booking.review", { decision: "confirm" }, near);
  s = book(s, guest, { date: TOMORROW, time: "16:00" });
  const far = s.bookings.at(-1)!.id;
  s = book(s, guest2, { time: "18:00" });
  const others = s.bookings.at(-1)!.id;
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله. كان: plain.
  s = book(s, admin, { horseId: "h_old", time: "16:00" });
  const plainBooking = s.bookings.at(-1)!.id;
  s = run(s, guest, "request.create", { horseName: "مهرة الزائرة", age: "4", requestType: "boarding", notes: "" });
  const request = s.registrationRequests.at(-1)!.id;
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1400 }, request);
  s = run(s, guest, "request.accept", { expectedOffer: 1, expectedDay: TODAY }, request);
  assert.equal(s.users.find((u) => u.id === "guest")!.role, "owner");
  const owner: Actor = { ...guest, role: "owner" };
  return { s, owner, near, far, others, plainBooking, horse: s.horses.find((h) => h.ownerId === "guest")!.id };
}

test("a visitor promoted to owner still sees their own visits and visitor account, never anyone else's", () => {
  const { s, owner, near, far, others, plainBooking } = promoted();
  const mine = visibleState(s, owner);
  assert.deepEqual(mine.bookings.map((b) => b.id).sort(), [near, far].sort(), "زياراته السابقة ظاهرة له بعد الترقية");
  assert.deepEqual(mine.visitorAccounts.map((x) => x.id), ["guest"], "حساب الزائر الخاص به ظاهر له");
  assert.deepEqual(mine.horses.map((h) => h.name), ["مهرة الزائرة"]);
  // ما يحجزه بعدها بخيله يظهر مع زياراته السابقة في قائمة واحدة.
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله (كان: owner).
  const withHorse = book(s, admin, { horseId: mine.horses[0].id, date: TOMORROW, time: "18:00" });
  assert.deepEqual(visibleState(withHorse, owner).bookings.map((b) => b.who).sort(), ["owner", "visitor", "visitor"]);
  // غيره: المالك القديم لا يرى زيارات أحد ولا حساب زائر، والزائر الآخر يرى حجزه هو فقط.
  const old = visibleState(s, plain);
  assert.deepEqual(old.bookings.map((b) => b.id), [plainBooking]);
  assert.deepEqual(old.visitorAccounts, []);
  assert.deepEqual(visibleState(s, guest2).bookings.map((b) => b.id), [others]);
  assert.deepEqual(visibleState(s, guest2).visitorAccounts.map((x) => x.id), ["guest2"]);
  // الصفة «مشاهد» كذلك: حجوزات الزائر تتبع الحساب لا الصفة.
  assert.deepEqual(visibleState(s, { ...owner, role: "viewer" }).bookings.map((b) => b.id).sort(), [near, far].sort());
  // حساب زائر هاتفي (يسجله الموظف) لا يظهر لأي عضو غير الإدارة.
  const withGuest = run(s, admin, "booking.create", { serviceId: "ride", date: TOMORROW, time: "17:00", acceptPolicy: true, expectedPrice: 150, who: "visitor",
    visitorName: "ضيف", visitorPhone: "0551234567", expectedPolicy: bookingPolicy(s.services.find((x) => x.id === "ride")!, 150, "visitor").text });
  for (const a of [owner, plain, guest2]) {
    const seen = visibleState(withGuest, a);
    assert.ok(!seen.bookings.some((b) => String(b.visitorId).startsWith("guest_")), "حجز الزائر الهاتفي للإدارة فقط");
    assert.ok(!seen.visitorAccounts.some((x) => String(x.id).startsWith("guest_")));
  }
});

test("the promoted owner cancels and moves their own visits; nobody else manages them", () => {
  const { s, owner, near, far, others, plainBooking } = promoted();
  // تغيير موعد الزيارة البعيدة ثم إلغاؤها بلا رسوم.
  let t = run(s, owner, "booking.move", { date: TOMORROW, time: "18:00" }, far);
  assert.deepEqual([t.bookings.find((b) => b.id === far)!.time, t.bookings.find((b) => b.id === far)!.status], ["18:00", "pending"]);
  t = run(t, owner, "booking.cancel", { expectedFee: 0 }, far);
  const cancelled = t.bookings.find((b) => b.id === far)!;
  assert.deepEqual([cancelled.status, cancelled.who, cancelled.visitorId], ["cancelled", "visitor", "guest"]);
  assert.equal(t.bookingSlots.find((x) => x.id === `ride_${TOMORROW}`)!.counts["18:00"], 0, "المكان رجع متاحاً");
  // لا يدير زيارة زائر آخر ولا حجز خيل مالك آخر، ولا يدير غيرُه زياراته.
  assert.throws(() => run(s, owner, "booking.cancel", { expectedFee: 0 }, others), /حجوزاتك فقط/);
  assert.throws(() => run(s, owner, "booking.move", { date: TOMORROW, time: "17:00" }, others), /حجوزاتك فقط/);
  assert.throws(() => run(s, owner, "booking.cancel", { expectedFee: 0 }, plainBooking), /حجوزاتك فقط/);
  for (const a of [plain, guest2]) {
    assert.throws(() => run(s, a, "booking.cancel", { expectedFee: 0 }, far), /حجوزاتك فقط/);
    assert.throws(() => run(s, a, "booking.move", { date: TOMORROW, time: "17:00" }, far), /حجوزاتك فقط/);
  }
  // الزائر (غير المرقّى) ما زال لا يدير حجز خيل ولو طابق معرّفه.
  const forged = structuredClone(s);
  forged.bookings.find((b) => b.id === plainBooking)!.ownerId = "guest2";
  assert.throws(() => run(forged, guest2, "booking.cancel", { expectedFee: 0 }, plainBooking), /حجوزاتك فقط/);
  assert.ok(needs["booking.cancel"].includes("visitorAccounts"), "رسوم الإلغاء المتأخر تُكتب في حساب الزائر في نفس المعاملة");
});

test("a late cancellation after promotion charges the visitor account, and unpaid visitor fees block new bookings until paid", () => {
  const { s, owner, near, horse } = promoted();
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله، ونقل موعد حجز خيله بنفسه يتبع رسوم زياراته (N-10).
  // كان: «قبل أي رسوم: يحجز بخيله عادي»، و«المنع يتبعه بعد الترقية: لا يحجز بخيله حتى يسدد».
  assert.throws(() => book(s, owner, { horseId: horse, date: TOMORROW, time: "18:00" }), /ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب/);
  const horseBooking = book(s, admin, { horseId: horse, date: TOMORROW, time: "18:00" });
  const hb = horseBooking.bookings.at(-1)!.id;
  assert.equal(horseBooking.bookings.at(-1)!.who, "owner");
  // الزيارة المؤكدة بعد ٣ ساعات: الإلغاء متأخر، ورسومه على حساب الزائر لا على حساب الخيل.
  assert.throws(() => run(s, owner, "booking.cancel", { expectedFee: 0 }, near), /تغيّرت رسوم الإلغاء/);
  const t = run(s, owner, "booking.cancel", { expectedFee: 150 }, near);
  assert.equal(t.bookings.find((b) => b.id === near)!.status, "late_cancelled");
  const account = t.visitorAccounts.find((x) => x.id === "guest")!;
  assert.deepEqual(account.charges.map((c: any) => [c.kind, c.amount]), [["late_cancel", 150]]);
  assert.deepEqual(t.horses.find((h) => h.id === horse)!.serviceCharges || [], [], "لا شيء على حساب الخيل");
  assert.equal(visitorBalance(visibleState(t, owner).visitorAccounts[0]).blocked, true, "يرى رصيده والمنع");
  // المنع يتبعه بعد الترقية: لا ينقل موعد حجز خيله بنفسه حتى يسدد (N-10)، والإدارة تنقله وتحجز له بقرارها.
  const blocked = run(horseBooking, owner, "booking.cancel", { expectedFee: 150 }, near);
  assert.throws(() => run(blocked, owner, "booking.move", { date: TOMORROW, time: "16:00" }, hb), /بعد سدادها في الإسطبل/);
  assert.equal(run(blocked, admin, "booking.move", { date: TOMORROW, time: "16:00" }, hb).bookings.find((b) => b.id === hb)!.time, "16:00");
  assert.equal(book(t, admin, { horseId: "h_old", date: TOMORROW, time: "18:00" }).bookings.at(-1)!.ownerId, "o1");
  assert.equal(book(t, admin, { who: "owner", horseId: horse, date: TOMORROW, time: "18:00" }).bookings.at(-1)!.status, "confirmed");
  // لا يسجل الدفعة بنفسه؛ الموظف يسجلها فيُفتح الحجز.
  assert.throws(() => run(t, owner, "visitor.payment", { amount: 150, method: "cash" }, "guest"), /للإدارة/);
  const paid = run(t, admin, "visitor.payment", { amount: 150, method: "cash" }, "guest");
  assert.equal(visitorBalance(visibleState(paid, owner).visitorAccounts[0]).blocked, false);
  const paidMove = run(blocked, admin, "visitor.payment", { amount: 150, method: "cash" }, "guest");
  assert.equal(run(paidMove, owner, "booking.move", { date: TOMORROW, time: "16:00" }, hb).bookings.find((b) => b.id === hb)!.status, "pending");
});
