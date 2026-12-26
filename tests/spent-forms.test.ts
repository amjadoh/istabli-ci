// إسطبلي (T-157): معرّف محفوظ بمحتوى آخر لا يقبل غيره. كل نموذج رُفض كذا يُغلق ويُفتح بمعرّف جديد، فلا تُرفض كل ضغطة بعده. وبطاقة الحجز لا تعلق في حلقة رسم إن تغيّر الحجز وتأكيدها مفتوح.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { bookingPolicy } from "../functions/src/services";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T09:30:00Z") });
const { HorseServicesPanel, VisitorAccounts, BookingFlow, RequestReviewForm, StaffBookingRow } = await import("../src/services-ui") as any, { ServicePauses } = await import("../src/service-pause-ui") as any, { ServiceOccurrence } = await import("../src/service-day") as any, { ServiceRequestCard } = await import("../src/service-requests") as any;
const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "م" }; let n = 0;
const run = (s: State, action: string, data: any, id?: string, requestId = `spent_req_${++n}`, day = "2026-12-05T06:00:00.000Z") => applyCommand(s, admin, { action, id, requestId, data }, day);
const RIDE = { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "14:00", to: "20:00", capacity: 9, policy: { freeHours: 12, noShow: "full", percent: 0 } };
function stable() {
  let s = run({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as unknown as State, "horse.save", { name: "نجمة", ownerId: "fahd", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }, undefined, H, "2026-12-01T06:00:00.000Z");
  s = run(s, "service.save", RIDE, undefined, "ride_service"); s = run(s, "service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 85.75 }, undefined, "hoof_service"); s = run(s, "service.save", { kind: "horse", name: "تدريب", billing: "monthly", unit: "month", price: 620 }, undefined, "train_service");
  s = run(s, "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "time", price: 40, schedule: { days: [0, 1, 2, 3, 4, 5, 6], time: "07:00", mode: "confirm" } }, undefined, "swim_service");
  s = run(s, "horse.services.save", { services: [{ serviceId: "train_service", price: 620 }, { serviceId: "swim_service", price: 40 }] }, H);
  s = run(s, "service.record", { horseId: H, serviceId: "hoof_service", quantity: 1, date: "2026-12-05", expectedUnitPrice: 85.75 });
  const visit = (time: string) => run(s, "booking.create", { who: "visitor", visitorName: "سارة", visitorPhone: "0500000001", serviceId: "ride_service", date: "2026-12-05", time, acceptPolicy: true, expectedPrice: 150, expectedPolicy: bookingPolicy(RIDE as any, 150, "visitor").text });
  s = visit("15:00"); s = run(s, "booking.attendance", { attended: true }, s.bookings[0].id, undefined, "2026-12-05T13:00:00.000Z"); s = run(s, "visitor.payment", { amount: 30, method: "cash" }, s.visitorAccounts[0].id, undefined, "2026-12-05T14:00:00.000Z");
  return run(s, "finance.rollover", {}, undefined, undefined, "2026-12-10T06:00:00.000Z");
}
/** الشاشة وخادم يحفظ أول ما يصله ويضيع رده، ثم يرفض معرّفه بمحتوى آخر، كما في operate. `used`: معرّفات ما وصل. */
function broken(component: any, props: any) {
  const used: string[] = []; let spent = "";
  const act = async (_a: string, _i?: string, _d?: any, ticket?: any) => { const id = ticket?.requestId || `auto_${used.length}`; used.push(id); if (!spent) { spent = id; return false; } if (id !== spent) return true; ticket?.onSaved?.({ match: "different", action: _a }); ticket?.onSpent?.(); return false; };
  return Object.assign(screen(component, { ...props, act }) as any, { used });
}
const s = stable(), horse = s.horses[0], services: any[] = horse.services, slot = (horse.serviceCharges as any[]).find((c) => c.source === "scheduled" && c.pending);
type Case = { props: () => [any, any]; open: (v: any) => Promise<void>; send: (v: any) => Promise<void> };
const CASES: Record<string, Case> = {
  "دفعة زائر": { props: () => [VisitorAccounts, { state: s, admin: true }], open: async (v) => { if (!v.buttons().includes("تسجيل الدفعة")) await v.press(/سارة/); await v.fill(/^مبلغ الدفعة/, "20"); }, send: (v) => v.press("تسجيل الدفعة") },
  "إلغاء دفعة زائر": { props: () => [VisitorAccounts, { state: s, admin: true }], open: async (v) => { if (!v.buttons().includes("تسجيل الدفعة")) await v.press(/سارة/); await v.press("إلغاء الدفعة"); await v.fill(/سبب/, "خطأ"); }, send: (v) => v.press("إلغاء الدفعة") },
  "حجز": { props: () => [BookingFlow, { state: s, actor: admin, mode: "staff" }], open: async (v) => { await v.press("احجز موعدًا"); if (!v.buttons().some((b: string) => /^17:00/.test(b))) throw new Error("النموذج"); await v.press(/^17:00/); if (/اسم الزائر/.test(v.text())) await v.press("مالك خيل"); await v.press(/^17:00/); await v.check(/أُبلغ صاحب الحجز/); }, send: (v) => v.press(/^تأكيد الحجز/) },
  "أسعار خدمات الخيل": { props: () => [HorseServicesPanel, { state: s, horse, actor: admin }], open: (v) => v.press("تعديل الخدمات والأسعار"), send: (v) => v.press("حفظ") },
  "إلغاء خدمة": { props: () => [HorseServicesPanel, { state: s, horse, actor: admin }], open: async (v) => { await v.press("إلغاء التسجيل"); await v.fill(/سبب الإلغاء/, "خطأ"); }, send: (v) => v.press("إلغاء التسجيل") },
  "إيقاف خدمة": { props: () => [ServicePauses, { state: s, horse, entry: services.find((e) => e.serviceId === "train_service"), admin: true }], open: async (v) => { await v.press(/^إيقاف/); await v.fill(/سبب/, "راحة"); }, send: (v) => v.press(/^حفظ/) },
  "تأكيد موعد بعدده": { props: () => [ServiceOccurrence, { horse, record: slot, role: "admin", busy: false }], open: (v) => v.press(/عدد المرات/), send: (v) => v.press("تأكيد التنفيذ") },
  "عرض خدمة": { props: () => [ServiceRequestCard, { request: { id: "ask_1", requestType: "service_add", status: "pending", horseId: H, horseName: "نجمة", ownerId: "fahd", serviceId: "x", serviceName: "غسيل", billing: "per_use", unit: "time", requestedPrice: 30 }, actor: admin, ask: () => {}, horse }], open: (v) => v.press(/عرض/), send: (v) => v.press(/^إرسال العرض/) },
};
for (const [name, x] of Object.entries(CASES))
  test(`نموذج «${name}» بعد رفض معرّفه: يُغلق، وفتحه من جديد يُقبل`, async () => {
    const [component, props] = x.props(), view = broken(component, props); await x.open(view); await x.send(view); await x.send(view); await view.settle();
    assert.equal(view.used[0], view.used[1], "المعرّف ثابت ما دام مفتوحًا"); await x.open(view); await x.send(view); assert.notEqual(view.used[2], view.used[0], "الضغطة الثالثة بالمعرّف المرفوض نفسه: النموذج عالق");
  });
test("نموذج «عرض إيواء» بعد رفض معرّفه: يُغلق (onDone)", async () => {
  let closed = 0; const request = { id: "board_1", requestType: "boarding", status: "pending", horseName: "برق", ownerId: "fahd", ownerName: "فهد", paymentTiming: "end", services: [] }, view = broken(RequestReviewForm, { state: s, request, onDone: () => { closed++; } });
  await view.fill(/رسوم الإيواء/, "900"); const send = () => view.press(view.buttons().find((b: string) => /حفظ|إرسال/.test(b))!); await send(); await send(); assert.deepEqual([view.used[0] === view.used[1], closed], [true, 1]);
});
test("بطاقة الحجز: تغيّر الحجز من جهاز آخر والتأكيد مفتوح: لا حلقة رسم، ونصه يظهر", async () => {
  const base = run(s, "booking.create", { who: "owner", horseId: H, serviceId: "ride_service", date: "2026-12-20", time: "15:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(RIDE as any, 200, "owner").text, ownership: { [H]: 0 } }), b = base.bookings.at(-1)!, moved = run(base, "booking.move", { date: "2026-12-21", time: "16:00" }, b.id, undefined, "2026-12-10T08:00:00.000Z");
  const props: any = { b, state: base, role: "admin", stableName: "س", act: async () => true }, card: any = screen(StaffBookingRow, props); await card.press("إلغاء"); await card.fill(/سبب الإلغاء/, "طلب");
  Object.assign(props, { state: moved, b: moved.bookings.find((x) => x.id === b.id) }); await card.settle(); assert.match(card.text(), /تغيّر هذا الحجز بعد فتحه/); assert.match(card.html(), /طلب/);
});
