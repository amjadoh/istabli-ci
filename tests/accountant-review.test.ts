// إسطبلي (مراجعة المحاسب المستقل، ٢٤ ديسمبر ٢٠٢٦): 12 حالة نادرة كان فيها رقم غلط، كل واحدة بخطواتها ورقمها محسوبًا باليد.
// الأدوات من الدفتر المستقل (tests/independent-ledger)، والتسلسل العشوائي الذي كشفها في tests/independent-ledger.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { A, FS, SV, Sim, XH } from "./independent-ledger/kit";
import { figureChanges } from "../src/monthly-dashboard";
import { netRows } from "../src/horse-net-report";
import { sessionsAfter } from "../functions/src/service-schedule";
import { prepaidExit } from "../functions/src/prepaid-exit";

const O = "2026-10", N = "2026-11", D = "2026-12", J = "2027-01", F = "2027-02";
const cash = (k: Sim, months = [N, D]) => months.map((m) => k.sum(m).collected);
const bed = (k: Sim, id: string, months = [N, D]) => months.map((m) => { const r = k.row(m, id); return [r?.expected || 0, r?.priorBoarding || 0]; });
const statement = (k: Sim, id: string, owner?: string) => A.horseAccount(k.s, k.h(id), k.day, undefined, owner);
const perDay = (fee: number, extra = {}) => ({ boardingFee: fee, billingPolicy: "per_day", paymentTiming: "end", ...extra });

test("1: دفعة 1,000 صُحّحت 700 بعد الإقفال، ثم 900 والشهر مفتوح للتعديل: 900 في شهرها ولا شيء بعده", () => {
  const k = new Sim("a1"), h = k.horse("2026-11-01", "برق", "fahd"), first = k.pay("2026-11-20", h, 1000);
  k.roll("2026-12-01");
  const second = k.correct("2026-12-05", first, 700, "2026-11-20");
  assert.deepEqual(cash(k), [1000, -300]);
  k.reopen("2026-12-06", N);
  assert.deepEqual(cash(k), [1000, -300], "الفتح بلا تعديل لا يغيّر رقمًا");
  k.correct("2026-12-07", second, 900, "2026-11-20"); k.reclose("2026-12-08", N);
  assert.deepEqual(cash(k), [900, 0]);
  assert.deepEqual([k.row(N, h).outstanding, k.row(N, h).advanceCredit], [100, 0]);
});
test("1ب: وتسوية التصحيح الأول في شهر مقفل: الشهران كما أُقفلا، والفرق في الشهر الحالي", () => {
  const k = new Sim("a1b"), h = k.horse("2026-11-01", "برق", "fahd"), first = k.pay("2026-11-20", h, 1000);
  k.roll("2026-12-01"); const second = k.correct("2026-12-05", first, 700, "2026-11-20"); k.roll("2027-01-01");
  k.reopen("2027-01-04", N); k.correct("2027-01-05", second, 900, "2026-11-20");
  assert.deepEqual(cash(k, [N, D, J]), [1000, -300, 200]);
});
test("1ج: دفعة صُحّحت بعد الإقفال ثم أُلغيت والشهران مفتوحان: لا أثر في أي شهر", () => {
  const k = new Sim("a1c"), h = k.horse("2026-11-01", "برق", "fahd"), first = k.pay("2026-11-20", h, 1000);
  k.roll("2026-12-01"); const second = k.correct("2026-12-05", first, 700, "2026-11-20");
  k.reopen("2026-12-06", N); k.void("2026-12-07", second);
  assert.deepEqual(cash(k), [0, 0]);
});

test("2: خيل سُجّل بعد إقفال شهره («أشهر سابقة»)، ثم فُتح الشهران وصُحّح دخوله: 15 يومًا في شهرها ولا مكرر", () => {
  const k = new Sim("a2"); k.horse("2026-11-01", "برق", "fahd"); k.roll("2026-12-01");
  const h = k.horse("2026-12-02", "نجمة", "saad", { entryDate: "2026-11-01", dueDate: "2026-11-01", ...perDay(3000) });
  assert.deepEqual(bed(k, h), [[0, 0], [3000, 3000]]);
  k.roll("2027-01-01"); k.reopen("2027-01-05", N); k.reopen("2027-01-05", D);
  k.do("2027-01-06", "horse.save", k.terms(h, { entryDate: "2026-11-16" }), h);
  assert.deepEqual(bed(k, h, [N, D, J]), [[1500, 0], [3000, 0], [3000, 0]]);
});
test("2ب: وخروجه بتاريخ في الشهر المفتوح: 10 أيام = 1,000 ولا «أشهر سابقة». ورجوعه في الشهر نفسه يضيف أيامه", () => {
  const k = new Sim("a2b"); k.horse("2026-11-01", "برق", "fahd"); k.roll("2026-12-01");
  const h = k.horse("2026-12-02", "نجمة", "saad", { entryDate: "2026-11-01", dueDate: "2026-11-01", ...perDay(3000) });
  k.reopen("2026-12-05", N); k.do("2026-12-06", "horse.checkout", { exitDate: "2026-11-11", exitReason: "customer_request" }, h);
  assert.deepEqual(bed(k, h), [[1000, 0], [0, 0]]);
  k.do("2026-12-06", "horse.restore", { entryDate: "2026-11-21" }, h, "10:00:00");
  assert.deepEqual(bed(k, h), [[2000, 0], [3000, 0]]);
});

test("3: إرجاع بداية الحسابات آخر الشهر بلا أمر مالي بعده: التقرير المقفل والبطاقة وملف الخيل رقم واحد", () => {
  const k = new Sim("a3", undefined, "2026-11-01"), h = k.horse("2026-11-02", "برق", "fahd", { entryDate: "2026-10-01", dueDate: "2026-10-01", paymentTiming: "end" });
  k.do("2026-11-28", "stable.setup", { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: O }); k.roll("2026-12-01");
  assert.equal(k.sum(N).outstanding, 2000);
  assert.deepEqual([k.card(N, h).total, k.card(N, h).late], [2000, 1000]);
  assert.equal(XH.horseSheet(k.s, N)[1][0][9], 2000);
});

test("4: سجل تعديل الشهر يكتب أرقام التقرير: حضور زائرة، ودفعتها، ومصروف على المالك", () => {
  const visit = (k: Sim) => {
    k.do("2026-11-02", "service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "full" } });
    const svc = k.s.services[0];
    return k.do("2026-11-20", "booking.create", { who: "visitor", visitorName: "ليان", visitorPhone: "0550000201", serviceId: svc.id, date: "2026-11-21", time: "19:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: SV.bookingPolicy(svc, 200, "visitor").text });
  };
  const log = (k: Sim) => { const x = k.s.financialPeriods.find((p: any) => p.id === N).edits.at(-1); return figureChanges(x.before, x.after).replace(/[\u2066\u2069]/g, ""); };
  const k = new Sim("a4"); k.horse("2026-11-01", "برق", "fahd"); const booking = visit(k); k.roll("2026-12-01");
  k.reopen("2026-12-05", N); k.do("2026-12-05", "booking.attendance", { attended: true }, booking, "10:00:00"); k.reclose("2026-12-06", N);
  assert.match(log(k), /الإيرادات.*1,000\.00.*1,200\.00/);
  k.reopen("2026-12-07", N); k.do("2026-12-07", "visitor.payment", { amount: 200, method: "cash", paidAt: "2026-11-22" }, k.s.visitorAccounts[0].id, "10:00:00"); k.reclose("2026-12-08", N);
  assert.match(log(k), /الدفعات المستلمة.*0\.00.*200\.00/); assert.doesNotMatch(log(k), /الإيرادات/);
  k.reopen("2026-12-09", N); k.billed("2026-12-09", "زيارة بيطرية", 300, [k.s.horses[0].id], "2026-11-25"); k.reclose("2026-12-10", N);
  assert.match(log(k), /الإيرادات.*1,500\.00/); assert.match(log(k), /التكاليف.*0\.00.*300\.00/);
});

test("5: خيل خرج 20/12 ورجع 21/2: لا يُطالب بيناير الذي غابه كله، ولو حفظت دفعة دورته", () => {
  const k = new Sim("a5"), h = k.horse("2026-12-01", "برق", "fahd"); k.roll("2027-01-01"); k.pay("2027-01-05", h, 1000);
  k.reopen("2027-01-29", D); k.do("2027-01-29", "horse.checkout", { exitDate: "2026-12-20", exitReason: "customer_request", prepaidExit: "keep" }, h, "10:00:00");
  k.roll("2027-02-01"); k.do("2027-02-21", "horse.restore", { entryDate: "2027-02-21" }, h);
  assert.equal(statement(k, h).outstanding, 1000);
  assert.deepEqual([D, J, F].map((m) => k.row(m, h)?.expected ?? 0), [1000, 0, 1000]);
});

test("6: حجز سدده سعد لا يُطالب به ناصر بعد نقلين، ومجموع الملاك = كشف الخيل", () => {
  const k = new Sim("a6"), h = k.horse("2026-10-01", "ريح", "saad", { boardingFee: 3000 });
  k.do("2026-10-01", "service.save", { kind: "booking", name: "تدريب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: false, ownerPrice: 150, policy: { freeHours: 0, noShow: "full" } });
  const svc = k.s.services[0], b = k.do("2026-10-12", "booking.create", { who: "owner", horseId: h, serviceId: svc.id, date: "2026-10-13", time: "19:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: SV.bookingPolicy(svc, 150, "owner").text });
  k.do("2026-10-14", "booking.attendance", { attended: true }, b); k.pay("2026-10-20", h, 3150);
  k.do("2026-11-02", "horse.save", k.terms(h, { ownerId: "nasser", ownerTransfer: "move" }), h); k.do("2026-11-19", "horse.save", k.terms(h, { ownerId: "fahd", ownerTransfer: "keep" }), h);
  assert.deepEqual(["saad", "nasser", undefined].map((o) => { const x = statement(k, h, o); return [x.charged, x.outstanding]; }), [[3150, 0], [3000, 3000], [0, 0]]);
  assert.equal(statement(k, h, A.ALL_OWNERS).charged, 6150);
  assert.equal(k.sum(N).outstanding, 3000);
});

test("7: «لا يُسترد شيء» بعد نقل الملكية: إيواء الشهر كامل ولا مقدّمة، والسؤال يُعرض، والمبلغ المعروض هو ما يعود", () => {
  const k = new Sim("a7"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3000 }); k.pay("2026-12-02", h, 1000);
  k.do("2026-12-10", "horse.save", k.terms(h, { ownerId: "saad", ownerTransfer: "move" }), h); k.pay("2026-12-11", h, 2000);
  // 19 يومًا من 31 = 1,838.71، ومنها 1,000 لفهد: يعود لسعد 2,000 − 838.71.
  assert.equal(prepaidExit(k.s, k.h(h), "2026-12-20", "2026-12-20")?.back, 1161.29);
  const kept = structuredClone(k.s);
  k.do("2026-12-20", "horse.checkout", { exitDate: "2026-12-20", exitReason: "customer_request", prepaidExit: "keep" }, h);
  assert.deepEqual([k.row(D, h).expected, statement(k, h).credit], [3000, 0]);
  k.s = kept; k.do("2026-12-20", "horse.checkout", { exitDate: "2026-12-20", exitReason: "customer_request", prepaidExit: "credit" }, h);
  assert.deepEqual([k.row(D, h).expected, statement(k, h).credit], [1838.71, 1161.29]);
  const b = new Sim("a7b"), x = b.horse("2026-12-01", "برق", "fahd", perDay(3100, { paymentTiming: "start" })); b.pay("2026-12-02", x, 3100);
  b.do("2026-12-11", "horse.save", b.terms(x, { ownerId: "saad", ownerTransfer: "keep" }), x); b.pay("2026-12-12", x, 2100);
  assert.throws(() => b.do("2026-12-25", "horse.checkout", { exitDate: "2026-12-25", exitReason: "customer_request" }, x), /رسوم إيواء شهر الخروج مدفوعة/);
  b.do("2026-12-25", "horse.checkout", { exitDate: "2026-12-25", exitReason: "customer_request", prepaidExit: "keep" }, x);
  assert.equal(b.row(D, x).expected, 3100);
});

test("8: خروج بتاريخ أسبق بعد استعادة خروج خاطئ: 10 أيام = 1,000. ورجوع بعد غياب: لا خروج قبل يوم رجوعه", () => {
  const k = new Sim("a8"), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100)), leave = (day: string, exitDate: string) => k.do(day, "horse.checkout", { exitDate, exitReason: "customer_request" }, h);
  leave("2026-12-20", "2026-12-20"); k.do("2026-12-20", "horse.restore", { entryDate: "2026-12-20" }, h, "10:00:00"); leave("2026-12-22", "2026-12-11");
  assert.deepEqual([statement(k, h).charged, k.row(D, h).expected, k.h(h).exitDate], [1000, 1000, "2026-12-11"]);
  assert.deepEqual(k.h(h).stayPeriods, [{ entryDate: "2026-12-01", exitDate: "2026-12-11" }]);
  const b = new Sim("a8b"), x = b.horse("2026-12-01", "ريح", "fahd", perDay(3100));
  b.do("2026-12-10", "horse.checkout", { exitDate: "2026-12-10", exitReason: "customer_request" }, x); b.do("2026-12-20", "horse.restore", { entryDate: "2026-12-20" }, x);
  assert.throws(() => b.do("2026-12-22", "horse.checkout", { exitDate: "2026-12-05", exitReason: "customer_request" }, x), /رجع الخيل إلى الإسطبل بعد هذا التاريخ/);
  b.do("2026-12-22", "horse.checkout", { exitDate: "2026-12-20", exitReason: "customer_request" }, x);
  assert.equal(statement(b, x).charged, 900);
});

test("9: مواعيد مجدولة بعد يوم الخروج لا تُحتسب، والنموذج يذكرها قبل الحفظ، ورجوع يلغي الخروج يعيدها", () => {
  const k = new Sim("a9"), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100));
  k.do("2026-12-01", "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "16:00" } });
  k.do("2026-12-08", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price: 50 }] }, h, "06:00:00"); k.roll("2026-12-15");
  assert.deepEqual(sessionsAfter(k.h(h), "2026-12-11"), { scheduled: { count: 3, amount: 150 }, recorded: { count: 0, amount: 0 } });
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  // 8 و9 و10 و11 ديسمبر (الخيل حاضر يوم خروجه) = 4 × 50، والإيواء 10 أيام.
  assert.deepEqual([k.row(D, h).serviceExpected, k.row(D, h).expected], [200, 1000]);
  k.do("2026-12-15", "horse.restore", { entryDate: "2026-12-11" }, h, "10:00:00");
  assert.equal(k.row(D, h).serviceExpected, 350);
});

test("10: مصروف شهري على خيل خرج يبقى في صافيه، فمجموع «صافي كل خيل» = صافي الشهر", () => {
  const k = new Sim("a10"), h = k.horse("2026-11-01", "برق", "fahd"); k.horse("2026-11-01", "ريح", "saad");
  k.expense("2026-11-02", "علف خاص لبرق", 400, { frequency: "monthly", startMonth: N, incurredAt: "", allocationScope: "selected", horseIds: [h] });
  k.do("2026-11-30", "horse.checkout", { exitDate: "2026-11-30", exitReason: "customer_request" }, h); k.roll("2026-12-01");
  const rows = Object.fromEntries(netRows(k.s, D).map((r: any) => [r.name, r.net]));
  assert.deepEqual(rows, { "برق": -400, "ريح": 1000 });
  assert.equal(k.move(D).net, 600);
});

test("11: تصحيح سعر شراء نوفمبر بعد جرد ديسمبر: نوفمبر كميته × سعره، وفرق سعر الناقص في شهر الجرد", () => {
  const k = new Sim("a11"); k.horse("2026-11-01", "برق", "fahd"); const m = k.meal("2026-11-02"), bill = k.buy("2026-11-03", m, 20, 200); k.roll("2026-12-01");
  k.do("2026-12-05", "stock.reconcile", { actualQuantity: 18, reason: "جرد", activate: true }, m); k.reopen("2026-12-06", N); k.fix("2026-12-07", bill, 20, 300);
  const of = (month: string) => { const f = k.sum(month); return [f.invoicePurchases, f.consumption.countDifference, f.openingStockValue, f.stockValue]; };
  assert.deepEqual([of(N), of(D)], [[300, 0, 0, 300], [0, 30, 300, 270]]);
  k.reclose("2026-12-08", N); assert.deepEqual([of(N), of(D)], [[300, 0, 0, 300], [0, 30, 300, 270]]);
  // وشهر الجرد مقفل: فرق السعر في الشهر الحالي، والمعادلة قائمة في الثلاثة.
  const b = new Sim("a11b"); b.horse("2026-11-01", "برق", "fahd"); const x = b.meal("2026-11-02"), first = b.buy("2026-11-03", x, 20, 200); b.roll("2026-12-01");
  b.do("2026-12-05", "stock.reconcile", { actualQuantity: 18, reason: "جرد", activate: true }, x);
  for (let i = 0; i < 6; i++) b.s = FS.consumeScheduledFeeding(b.s, "2026-12-31", "2027-01-01T01:00:00Z");
  b.roll("2027-01-01"); b.reopen("2027-01-06", N); b.fix("2027-01-07", first, 20, 300);
  const at = (month: string) => { const f = b.sum(month); return [f.invoicePurchases, f.consumption.countDifference, f.stockValue]; };
  assert.deepEqual([at(N), at(D), at(J)], [[300, 0, 300], [0, 20, 180], [0, 10, 270]]);
});

test("12: مقدّمة ناصر في أكتوبر تبقى باسمه بعد نقل ديسمبر، لخيل سُجّل بعد إقفال أكتوبر", () => {
  const k = new Sim("a12"); k.horse("2026-10-01", "برق", "fahd"); k.roll("2026-11-01");
  const h = k.horse("2026-11-10", "ريح", "nasser", { entryDate: "2026-10-20", dueDate: "2026-10-20" });
  k.reopen("2026-11-12", O);
  const november = statement(k, h).items.find((x: any) => x.kind === "boarding" && x.month === N);
  k.pay("2026-11-13", h, 1000, "2026-10-25", { itemIds: [november.id] });
  // رسوم أكتوبر نفسها في نوفمبر («أشهر سابقة»)، فلا متبقٍ في أكتوبر؛ والدفعة على نوفمبر مقدّمة فيه.
  const october = () => { const r = k.row(O, h); return [r.ownerName, r.outstanding, r.advanceCredit]; };
  assert.deepEqual(october(), ["ناصر", 0, 1000]);
  k.do("2026-12-10", "horse.save", k.terms(h, { ownerId: "saad", ownerTransfer: "move" }), h);
  assert.deepEqual(october(), ["ناصر", 0, 1000]);
});

test("D-110: رسوم عدم حضور الزائر في شهر الموعد كرسوم مالك الخيل، لا بيوم تسجيلها", () => {
  const k = new Sim("a13"); k.horse("2026-10-01", "برق", "fahd");
  k.do("2026-11-02", "service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "full" } });
  const svc = k.s.services[0], b = k.do("2026-11-29", "booking.create", { who: "visitor", visitorName: "ليان", visitorPhone: "0550000201", serviceId: svc.id, date: "2026-11-30", time: "19:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: SV.bookingPolicy(svc, 200, "visitor").text });
  k.roll("2026-12-01"); const closed = structuredClone(k.s);
  k.reopen("2026-12-02", N); k.do("2026-12-02", "booking.attendance", { attended: false }, b, "10:00:00");
  assert.deepEqual([N, D].map((m) => k.move(m).visitors), [200, 0], "شهر الموعد مفتوح");
  k.s = closed; k.do("2026-12-02", "booking.attendance", { attended: false }, b, "10:00:00");
  assert.deepEqual([N, D].map((m) => k.move(m).visitors), [0, 200], "وشهر الموعد مقفل: في الشهر الحالي");
});
