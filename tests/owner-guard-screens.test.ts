// إسطبلي (T-153، D-021 حكم 26 ديسمبر، 9): نموذج مفتوح ثم نُقل الخيل وتحدّثت الشاشة: يُغلق ويُمسح ما كُتب ويظهر التنبيه، ومن فتحه من جديد يرسل الرقم الجديد.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { fresh, ownershipNow } from "./ownership";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { bookingPolicy } from "../functions/src/services";
mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const { StaffBookingRow, HorseServicesPanel } = await import("../src/services-ui") as any, { HorseAccount } = await import("../src/account-ui"), { openedOwnership } = await import("../src/ownership-pin");

const H = "najma_horse", admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, NOTICE = /انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة/;
let n = 0;
const run = (s: State, action: string, data: Record<string, any>, now: string, id?: string) => applyCommand(s, admin, { action, id, requestId: `screen_req_${++n}`, data: fresh(s, data) }, now + "T09:00:00Z");
const form = (ownerId: string) => ({ name: "نجمة", ownerId, status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [] });
function stable() {
  let s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] as any } as State, admin, { action: "horse.save", requestId: H, data: form("fahd") }, "2026-12-01T06:00:00Z");
  s = run(s, "service.save", { kind: "booking", name: "ركوب", description: "", visitorPrice: 150, ownerPrice: 200, ownerFree: false, duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "19:00", capacity: 3, policy: { freeHours: 12, noShow: "full", percent: 0 } }, "2026-12-02", "ride_service");
  s = run(s, "service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 85.75 }, "2026-12-02", "hoof_service");
  const book = (x: State, date: string) => run(x, "booking.create", { who: "owner", horseId: H, serviceId: "ride_service", date, time: "17:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: bookingPolicy(x.services[0], 200, "owner").text }, "2026-12-03");
  s = book(book(s, "2026-12-05"), "2026-12-20");
  return run(s, "booking.attendance", { attended: true }, "2026-12-06", s.bookings[0].id);
}
const sell = (s: State) => run(s, "horse.save", { ...form("saad"), dueDate: s.horses[0].dueDate, ownerTransfer: "move" }, "2026-12-09", H);
/** الشاشة، وما ترسله. `show`: وصلت حالة جديدة والنموذج مفتوح. */
function opened(component: any, props: Record<string, any>) {
  const sent: any[] = [], act = async (action: string, id?: string, data?: any) => { sent.push([action, id, data]); return true; };
  const live: Record<string, any> = { ...props, act }, view: any = screen(component, live);
  return { ...view, sent, show: async (next: Record<string, any>) => { Object.assign(live, next); await view.settle(); await view.settle(); } };
}
test("تأكيد إلغاء الحضور في بطاقة الموظف: يُغلق بعد البيع ويُمسح السبب، ومن فتحه من جديد يذكر سعدًا ويرسل رقمه", async () => {
  const s = stable(), after = sell(s), row = opened(StaffBookingRow, { b: s.bookings[0], state: s, role: "admin", stableName: "س" });
  await row.press("إلغاء الحضور"); await row.fill(/سبب الإلغاء/, "اتفاق مع فهد");
  await row.show({ state: after, b: after.bookings[0] });
  assert.match(row.text(), NOTICE); assert.doesNotMatch(row.html(), /اتفاق مع فهد/); assert.equal(row.buttons().includes("تراجع"), false);
  await row.press("إلغاء الحضور");
  assert.doesNotMatch(row.text(), NOTICE); assert.match(row.text(), /سعد/);
  await row.fill(/سبب الإلغاء/, "خطأ"); await row.press("إلغاء الحضور");
  assert.deepEqual([row.sent.length, row.sent[0][2].ownership, row.sent[0][2].reason], [1, { [H]: 1 }, "خطأ"]);
});
test("إلغاء حجز قادم: يُغلق بعد البيع ويُمسح السبب", async () => {
  const s = stable(), after = sell(s), row = opened(StaffBookingRow, { b: s.bookings[1], state: s, role: "admin", stableName: "س" });
  await row.press("إلغاء"); await row.fill(/سبب الإلغاء/, "اتفاق مع فهد");
  await row.show({ state: after, b: after.bookings[1] });
  assert.match(row.text(), NOTICE); assert.doesNotMatch(row.html(), /اتفاق مع فهد/); assert.equal(row.sent.length, 0);
});
test("تسجيل خدمة: المكتوب يبقى (D-148، 5) والضغطة الأولى تُرسل رقم وقت الفتح فتُرفض، وبعدها رقم الشاشة", async () => {
  const s = stable(), after = sell(s), sent: any[] = [], panel = opened(HorseServicesPanel, { horse: s.horses[0], state: s, actor: admin });
  await panel.show({ act: async (_a: string, _i: string, data: any) => { sent.push(data.ownership); return sent.length > 1; } });
  await panel.press(/تسجيل خدمة/); await panel.fill(/^الكمية/, "3");
  await panel.show({ state: after, horse: after.horses[0] });
  assert.match(panel.text(), NOTICE); assert.equal(panel.field(/^الكمية/).value, "3");
  await panel.press("تسجيل"); await panel.press("تسجيل");
  assert.deepEqual(sent, [{ [H]: 0 }, { [H]: 1 }]);
});
test("دفعة: يُغلق نموذجها بعد البيع ولا يُرسل شيء", async () => {
  const s = stable(), after = sell(s), paid: any[] = [], account = opened(HorseAccount, { horse: s.horses[0], state: s, canPay: true, initialView: "pay", onPay: async (data: any) => { paid.push(data); } });
  await account.show({ state: after, horse: after.horses[0] });
  assert.match(account.text(), NOTICE); assert.match(account.html(), /data-view="statement"/); assert.equal(paid.length, 0);
});
test("نموذج المصروف: رقم وقت الفتح حتى يُرفض للنقل، وبعده رقم الشاشة؛ ورفض لسبب آخر لا يغيّره", async () => {
  const s = stable(), after = sell(s), form = openedOwnership(s, () => after);
  await assert.rejects(form.sent(Promise.reject(new Error("أكمل اسم المصروف")))); assert.deepEqual(form.of([H]), { [H]: 0 });
  await assert.rejects(form.sent(Promise.reject(new Error("انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة. راجع صاحب المبلغ قبل الحفظ.")))); assert.deepEqual(form.of([H]), { [H]: 1 });
});
test("ضغطة واحدة بلا نموذج ترسل ما على الشاشة", () => { assert.deepEqual(ownershipNow(sell(stable())), { [H]: 1 }); });
