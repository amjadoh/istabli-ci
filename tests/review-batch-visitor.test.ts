// إسطبلي (مراجعة دفعة 21 ديسمبر، D-110): جلسة زائر موعدها آخر يوم في الشهر وسُجّل حضورها بعد ما انقفل الشهر لحاله (D-011).
// قبل الإصلاح: الرسوم تنكتب بتاريخ الموعد في شهر مقفل، فما تدخل تقريره المحفوظ ولا الشهر اللي بعده = إيراد 150 ضايع.
// بعد الإصلاح: مثل رسوم مالك الخيل (chargeDay): شهر الموعد مقفل ← تنحسب في الشهر المفتوح يوم التسجيل.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { visitorRevenue } from "../functions/src/receipt-cash";
import { bookingPolicy } from "../functions/src/services";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let n = 0;
const run = (s: State, action: string, data: Record<string, any>, id: string | undefined, now: string) =>
  applyCommand(s, admin, { action, requestId: `rbv_req_${++n}`, id, data }, now);

test("D-110: جلسة زائر 30 نوفمبر حضورها انسجل 1 ديسمبر بعد إقفال نوفمبر = إيراد 150 في ديسمبر، ما يضيع", () => {
  let s = emptyState();
  s = run(s, "service.save", { kind: "booking", name: "ركوب الخيل", description: "", visitorPrice: 150, ownerPrice: 150, ownerFree: false,
    duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 3,
    policy: { freeHours: 12, noShow: "none", percent: 0 } }, undefined, "2026-11-20T09:00:00Z");
  s = run(s, "finance.rollover", {}, undefined, "2026-11-20T09:00:00Z");
  const svc = s.services.find((x) => x.kind === "booking")!;
  s = run(s, "booking.create", { serviceId: svc.id, who: "visitor", visitorName: "زائر", visitorPhone: "0500000001", date: "2026-11-30",
    time: "19:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(svc, 150, "visitor").text }, undefined, "2026-11-25T09:00:00Z");
  const id = s.bookings.at(-1)!.id;
  if (s.bookings.at(-1)!.status !== "confirmed") s = run(s, "booking.review", { decision: "accept" }, id, "2026-11-25T10:00:00Z");
  // 1 ديسمبر 8 الصبح بالرياض: نوفمبر ينقفل لحاله قبل تسجيل الحضور.
  s = run(s, "booking.attendance", { attended: true }, id, "2026-12-01T05:00:00Z");
  const nov = s.financialPeriods.find((p) => p.id === "2026-11")!;
  assert.ok(nov.closed, "نوفمبر مقفل");
  const savedNov = Number(nov.summary.visitors || 0);
  assert.equal(savedNov + visitorRevenue(s, "2026-12"), 150, "الإيراد ينحسب مرة وحدة في شهر من الشهرين");
  assert.equal(visitorRevenue(s, "2026-12"), 150);
});
