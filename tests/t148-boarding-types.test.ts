// إسطبلي (D-142، D-043): سعر لكل نوع إيواء، يعبّي نموذج الخيل وطلب الإيواء وعرضه.
import { screen } from "./screen";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { boardingPrice } from "../functions/src/services";
import { visitorService } from "../functions/src/visitor-services";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-24T09:00:00Z") });
const { RegistrationRequestForm, RequestReviewForm, ServicesPage, boardingTypePatch } = await import("../src/services-ui");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
let seq = 0;
const save = (s: State, data: Record<string, any>) => applyCommand(s, admin, { action: "service.save", id: "boarding", requestId: "types_" + ++seq, data: { kind: "horse", ...data } }, "2026-12-24T09:00:00Z");
const priced = () => save(emptyState(), { price: 1500, breedingPrice: 2000 });

test("سعر لكل نوع، وفارغ = سعر الإيواء، ونسخة قديمة لا ترسله تُبقيه", () => {
  const s = priced();
  assert.deepEqual([boardingPrice(s.services), boardingPrice(s.services, "boarding_breeding")], [1500, 2000]);
  assert.equal(boardingPrice(save(s, { price: 1600 }).services, "boarding_breeding"), 2000);
  assert.equal(boardingPrice(save(s, { price: 1600, breedingPrice: "" }).services, "boarding_breeding"), 1600);
  assert.equal(boardingPrice(save(emptyState(), { price: 1500 }).services, "boarding_breeding"), 1500);
  assert.throws(() => save(s, { price: 1500, breedingPrice: -5 }), /سعر الإيواء والتشبيه غير صحيحة/);
  assert.equal((visitorService({ ...s.services[0], visitorVisible: true } as Row) as any).breedingPrice, 2000, "الزائر يحتاجه في طلب الإيواء");
});
test("خيل جديد: النوع يغيّر الرسوم الافتراضية، والمكتوبة بيد تبقى", () => {
  const s = priced();
  assert.deepEqual(boardingTypePatch(s, { status: "boarding", boardingFee: 1500 } as any, "boarding_breeding"), { boardingFee: 2000 });
  assert.deepEqual(boardingTypePatch(s, { status: "boarding_breeding", boardingFee: 2000 } as any, "boarding"), { boardingFee: 1500 });
  assert.deepEqual(boardingTypePatch(s, { status: "boarding", boardingFee: 1700 } as any, "boarding_breeding"), {});
  // «ملك الإسطبل» بينهما لا يُبقي سعر النوع السابق.
  assert.deepEqual(boardingTypePatch(s, { status: "private", boardingFee: 2000 } as any, "boarding"), { boardingFee: 1500 });
  assert.deepEqual(boardingTypePatch(s, { status: "boarding", boardingFee: 1500 } as any, "private"), {});
});
test("طلب الإيواء: «التقدير الشهري» بسعر النوع المختار، والمراجعة تبدأ به", async () => {
  const s = priced(); s.services.push({ id: "run", kind: "horse", name: "جري", billing: "monthly", price: 300, active: true, inRegistration: true } as any);
  const form = screen(RegistrationRequestForm, { state: s, act: async () => true, onDone: () => {}, dueTiming: "end" });
  assert.match(form.text(), /التقدير الشهري 1,500\.00/);
  await form.fill("نوع الإيواء", "boarding_breeding");
  assert.match(form.text(), /التقدير الشهري 2,000\.00/);
  const review = screen(RequestReviewForm, { state: s, request: { id: "r1", requestType: "boarding_breeding", horseName: "مهرة", status: "pending", services: [] }, act: async () => true, onDone: () => {} });
  await form.check(/^جري/);
  assert.match(form.text(), /التقدير الشهري 2,300\.00/); // 2,000 + 300
  assert.equal(String(review.field("رسوم الإيواء الشهرية").value), "2000");
});
test("نموذج سعر الإيواء: الخانتان، وفارغة الثانية تُرسل فارغة", async () => {
  const sent: any[] = [], page = screen(ServicesPage, { state: priced(), actor: admin, stableName: "الواحة", initialTab: "catalogue", act: async (_a: string, _id?: string, data?: any) => { sent.push(data); return true; } } as any);
  assert.match(page.text(), /إيواء وتشبيه: 2,000\.00/);
  await page.press(/^تعديل/);
  await page.fill(/^سعر «إيواء وتشبيه» بالشهر/, ""); await page.press("حفظ الخدمة");
  assert.deepEqual([sent[0].price, sent[0].breedingPrice], [1500, ""]);
});
test("العرض = الكشف: 1,500 بالأيام ودخول 24 ديسمبر: أول مبلغ 387.10 موعده 31 ديسمبر، وهو أول بند بعد الموافقة", async () => {
  const { boardingOfferFirst, boardingOfferMonth } = await import("../src/offer-month");
  const { horseAccount } = await import("../functions/src/accounts");
  const offer = (extra: Record<string, any> = {}) => ({ id: "ask", requestType: "boarding", horseName: "نسيم", age: "3", ownerId: "o1", ownerName: "فهد", boardingFee: 1500, billingPolicy: "per_day", paymentTiming: "end", status: "awaiting_owner_approval", reviewedBy: "admin", reviewedAt: "2026-12-24", services: [], ...extra }) as unknown as Row;
  for (const extra of [{}, { paymentTiming: "start" }, { billingPolicy: "full_month" }, { billingStartMonth: "2027-01" }]) {
    const r = offer(extra), x = boardingOfferFirst(r, "2026-12-24"), s = { ...emptyState(), registrationRequests: [r] } as State;
    const accepted = applyCommand(s, { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" }, { action: "request.accept", id: "ask", requestId: "accept_" + JSON.stringify(extra).length, data: {} }, "2026-12-24T09:00:00Z");
    const first = horseAccount(accepted, accepted.horses[0], "2026-12-24", x.date).items.filter((i) => i.kind === "boarding")[0];
    assert.deepEqual([x.boarding, x.date], [first.amount, first.dueDate], JSON.stringify(extra));
  }
  // الخدمة الشهرية في السطر نفسه بالتاريخ نفسه: 310 ÷ 31 × 8 أيام = 80.00، وتستحق مع إيواء شهرها.
  for (const paymentTiming of ["end", "start"]) {
    const r = offer({ paymentTiming, services: [{ serviceId: "w", name: "جري", billing: "monthly", price: 310 }] }), x = boardingOfferFirst(r, "2026-12-24");
    const accepted = applyCommand({ ...emptyState(), registrationRequests: [r] } as State, { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" }, { action: "request.accept", id: "ask", requestId: "accept_svc_" + paymentTiming, data: {} }, "2026-12-24T09:00:00Z");
    const item = horseAccount(accepted, accepted.horses[0], "2026-12-24", "2027-01-31").items.filter((i) => i.kind === "service" && i.month === "2026-12")[0];
    assert.deepEqual([x.services, x.date], [item.amount, item.dueDate], "خدمة شهرية: " + paymentTiming);
    assert.equal(x.services, 80);
  }
  // عرض يبدأ من يناير: الإيواء والخدمة من يناير كاملين، ولا شيء عن ديسمبر.
  for (const [paymentTiming, date] of [["end", "2027-01-31"], ["start", "2027-01-01"]]) {
    const r = offer({ paymentTiming, billingStartMonth: "2027-01", services: [{ serviceId: "w", name: "جري", billing: "monthly", price: 310 }] }), x = boardingOfferFirst(r, "2026-12-24");
    assert.deepEqual([x.boarding, x.services, x.date], [1500, 310, date]);
    const accepted = applyCommand({ ...emptyState(), registrationRequests: [r] } as State, { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" }, { action: "request.accept", id: "ask", requestId: "accept_jan_" + paymentTiming, data: {} }, "2026-12-24T09:00:00Z");
    const items = horseAccount(accepted, accepted.horses[0], "2026-12-24", "2027-01-31").items;
    assert.deepEqual(items.map((i) => [i.kind, i.amount, i.dueDate]).sort(), [["boarding", 1500, date], ["service", 310, date]]);
  }
  assert.match(boardingOfferMonth(offer(), "2026-12-24").replace(/[\u2066-\u2069]/g, ""), /^أول مبلغ إن وافقت اليوم: 387\.10 ر\.س عن 8 أيام من ديسمبر 2026، وموعد استحقاقه 31\/12\/2026\.$/);
});
