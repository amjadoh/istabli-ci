// إسطبلي (مراجعة المحاسب المستقل، ٢٤ ديسمبر ٢٠٢٦): 12 حالة نادرة كان فيها رقم غلط، كل واحدة بخطواتها ورقمها محسوبًا باليد.
// الأدوات من الدفتر المستقل (tests/independent-ledger)، والتسلسل العشوائي الذي كشفها في tests/independent-ledger.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import { A, D as D_, FS, MS, SD, SV, Sim, XH } from "./independent-ledger/kit";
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

test("1د: سلسلة أطول وأشهرها مختلفة: كل طرف تسوية في شهر مفتوح يرجع لشهر الدفعة، وما في شهر مقفل يبقى والفرق في الشهر الحالي", () => {
  const FEB = "2027-02", k = new Sim("a1d"), h = k.horse("2026-11-01", "برق", "fahd"), one = k.pay("2026-11-20", h, 1000);
  k.roll("2026-12-01"); const two = k.correct("2026-12-05", one, 700, "2026-11-20"); k.roll("2027-01-01"); const three = k.correct("2027-01-05", two, 900, "2026-11-20"); k.roll("2027-02-01");
  assert.deepEqual(cash(k, [N, D, J, FEB]), [1000, -300, 200, 0]);
  // يناير مقفل: +200 فيه. وديسمبر ونوفمبر مفتوحان: −300 ديسمبر ترجع إلى نوفمبر (700). والتصحيح إلى 800 فرقه −100 في فبراير.
  k.reopen("2027-02-06", N); k.reopen("2027-02-06", D); k.correct("2027-02-07", three, 800, "2026-11-20");
  assert.deepEqual(cash(k, [N, D, J, FEB]), [700, 0, 200, -100]);
});
test("1هـ: دفعة ديسمبر صُحّح تاريخها إلى نوفمبر المقفل فاحتُسبت في ديسمبر، ثم أُقفل ديسمبر: تصحيحها ثانية فرقه في يناير، ونوفمبر لا يتغير", () => {
  const k = new Sim("a1e"), h = k.horse("2026-11-01", "برق", "fahd"); k.roll("2026-12-01");
  const first = k.pay("2026-12-03", h, 1000), second = k.correct("2026-12-05", first, 700, "2026-11-20"); k.roll("2027-01-01");
  k.reopen("2027-01-04", N); k.correct("2027-01-05", second, 900, "2026-11-20");
  assert.deepEqual(cash(k, [N, D, J]), [0, 700, 200]);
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

test("6ب: ورجع الخيل لسعد نفسه: حجزه المسدد له، وناصر عليه إيواء أيامه وحده", () => {
  const k = new Sim("a6b"), h = k.horse("2026-10-01", "ريح", "saad", { boardingFee: 3000 });
  k.do("2026-10-01", "service.save", { kind: "booking", name: "تدريب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: false, ownerPrice: 150, policy: { freeHours: 0, noShow: "full" } });
  const svc = k.s.services[0], b = k.do("2026-10-12", "booking.create", { who: "owner", horseId: h, serviceId: svc.id, date: "2026-10-13", time: "19:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: SV.bookingPolicy(svc, 150, "owner").text });
  k.do("2026-10-14", "booking.attendance", { attended: true }, b); k.pay("2026-10-20", h, 3150);
  k.do("2026-11-02", "horse.save", k.terms(h, { ownerId: "nasser", ownerTransfer: "move" }), h); k.do("2026-11-19", "horse.save", k.terms(h, { ownerId: "saad", ownerTransfer: "keep" }), h);
  assert.deepEqual(["saad", "nasser"].map((o) => { const x = statement(k, h, o); return [x.charged, x.outstanding, x.credit]; }), [[3150, 0, 0], [3000, 3000, 0]]);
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

test("7ب: خرج يوم 1 بـ«دفعة مقدّمة» ورجع آخر الشهر: يوم واحد = 100، ولو سُجّلت له دفعة وهو خارج", () => {
  for (const paidAway of [false, true]) {
    const k = new Sim("a7c" + paidAway), h = k.horse("2026-11-01", "برق", "fahd", { boardingFee: 3100 }); k.pay("2026-12-01", h, 6200);
    k.do("2026-12-05", "horse.checkout", { exitDate: "2026-12-01", exitReason: "customer_request", prepaidExit: "credit" }, h);
    if (paidAway) k.pay("2026-12-10", h, 50);
    k.do("2026-12-31", "horse.restore", { entryDate: "2026-12-31" }, h);
    assert.equal(k.row(D, h).expected, 100);
  }
});

test("7ج: ديسمبر مدفوع من نوفمبر: خروج يوم 1 يسأل مالك الإسطبل ولا يمر من الموظف، و«لا يُسترد شيء» يبقيه كاملًا", () => {
  const k = new Sim("a7d"), h = k.horse("2026-11-01", "برق", "fahd", perDay(3100, { paymentTiming: "start" })); k.pay("2026-11-20", h, 6200); k.roll("2026-12-01");
  assert.equal(prepaidExit(k.s, k.h(h), "2026-12-01", "2026-12-01")?.back, 3100);
  const leave = (extra: any, actor?: any) => k.do("2026-12-01", "horse.checkout", { exitDate: "2026-12-01", exitReason: "customer_request", ...extra }, h, "10:00:00", actor);
  assert.throws(() => leave({}, { uid: "st", role: "employee", displayName: "سالم" }), /يقرره مالك الإسطبل/); assert.throws(() => leave({}), /اختر/);
  const open = structuredClone(k.s); leave({ prepaidExit: "credit" });
  assert.deepEqual([k.row(D, h)?.expected ?? 0, statement(k, h).credit], [0, 3100]);
  k.s = open; leave({ prepaidExit: "keep" });
  assert.deepEqual([k.row(D, h).expected, statement(k, h).credit], [3100, 0]);
});
test("7د: خيل رجع لمالكه الأول في الشهر نفسه: السؤال والمبلغ من جزأيه معًا، ولا يَعِد بما لا يعود", () => {
  // ديسمبر 3,100 بعدد الأيام: فهد 1–10 (1,000) و21–31 (1,100)، وسعد 11–20 (1,000).
  const make = (tag: string, amount: number) => { const k = new Sim(tag), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100, { paymentTiming: "start" }));
    k.do("2026-12-11", "horse.save", k.terms(h, { ownerId: "saad", ownerTransfer: "keep" }), h); k.do("2026-12-21", "horse.save", k.terms(h, { ownerId: "fahd", ownerTransfer: "keep" }), h); k.pay("2026-12-22", h, amount); return { k, h }; };
  const all = make("a7e", 2100), some = make("a7f", 1000), leave = (x: typeof all, extra = {}) => x.k.do("2026-12-25", "horse.checkout", { exitDate: "2026-12-25", exitReason: "customer_request", ...extra }, x.h);
  assert.equal(prepaidExit(all.k.s, all.k.h(all.h), "2026-12-25", "2026-12-25")?.back, 700, "سدّد جزأيه، والثاني صار 4 أيام");
  assert.throws(() => leave(all), /اختر/); leave(all, { prepaidExit: "credit" });
  assert.equal(statement(all.k, all.h).credit, 700);
  assert.equal(prepaidExit(some.k.s, some.k.h(some.h), "2026-12-25", "2026-12-25"), null, "سدّد أيامه الأولى وحدها: لا يبقى له شيء"); leave(some);
  assert.deepEqual([statement(some.k, some.h).outstanding, statement(some.k, some.h).credit], [400, 0]);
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

/** برق من 1/12، وخدمة 50 مجدولة كل يوم الرابعة عصرًا من 8/12، ونحن في 15/12 قبل موعده: 8 إلى 14 = سبعة مواعيد. */
const swims = (tag: string) => {
  const k = new Sim(tag), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100));
  k.do("2026-12-01", "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "16:00" } });
  k.do("2026-12-08", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price: 50 }] }, h, "06:00:00"); k.roll("2026-12-15");
  return { k, h };
};
test("9: مواعيد مجدولة بعد يوم الخروج لا تُحتسب، والنموذج يذكرها قبل الحفظ، ورجوع يلغي الخروج يعيدها", () => {
  const { k, h } = swims("a9");
  assert.deepEqual(sessionsAfter(k.h(h), "2026-12-11"), { scheduled: { count: 3, amount: 150 }, recorded: { count: 0, amount: 0 } });
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  // 8 و9 و10 و11 ديسمبر (الخيل حاضر يوم خروجه) = 4 × 50، والإيواء 10 أيام.
  assert.deepEqual([k.row(D, h).serviceExpected, k.row(D, h).expected], [200, 1000]);
  k.do("2026-12-15", "horse.restore", { entryDate: "2026-12-11" }, h, "10:00:00");
  assert.equal(k.row(D, h).serviceExpected, 350);
});

test("9ب: خروج خاطئ ثم رجوع بعد خمسة أيام بتاريخه: مواعيد ما بينهما تُحتسب كلها، والنموذج يقول عددها ومبلغها قبل الحفظ", () => {
  const { k, h } = swims("a9b");
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  // 20/12 الواحدة ظهرًا: 12 إلى 19 ديسمبر ثمانية مواعيد = 400، فوق 200.
  assert.deepEqual(SD.sessionsOnReturn(k.s, k.h(h), "2026-12-11", "2026-12-20T10:00:00Z"), { count: 8, amount: 400, waiting: 0 });
  assert.deepEqual(SD.sessionsOnReturn(k.s, k.h(h), "2026-12-18", "2026-12-20T10:00:00Z"), { count: 2, amount: 100, waiting: 0 });
  k.do("2026-12-20", "horse.restore", { entryDate: "2026-12-11" }, h, "10:00:00");
  assert.equal(k.row(D, h).serviceExpected, 600);
});
test("9ج: موعد أكّد الفريق أنه تم لا يلغيه الخروج، والنموذج ينبّه إليه. وقرار الفريق بعد الخروج لا يغيّره الرجوع", () => {
  const { k, h } = swims("a9c"), mark = (day: string, date: string, decision: string) => { const c = k.h(h).serviceCharges.find((x: any) => x.scheduledFor === date); k.do(day, "service.performance", { chargeId: c.id, version: c.version, decision, quantity: 1, reason: "مراجعة" }, h, "10:30:00"); };
  mark("2026-12-15", "2026-12-13", "done");
  assert.deepEqual(sessionsAfter(k.h(h), "2026-12-11"), { scheduled: { count: 2, amount: 100 }, recorded: { count: 1, amount: 50 } });
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h, "11:00:00");
  assert.equal(k.row(D, h).serviceExpected, 250);
  mark("2026-12-15", "2026-12-14", "skip"); k.do("2026-12-15", "horse.restore", { entryDate: "2026-12-11" }, h, "12:00:00");
  assert.equal(k.row(D, h).serviceExpected, 300, "8 إلى 13 = 6 × 50، و14 لم تتم");
});

test("9د: موعد ألغاه الخروج: الموظف لا يعيد رسومه، ولا يُعرض له للتأكيد. وتسجيل يدوي أُلغي والخيل خارج: موعده ينتظر التأكيد بعد الرجوع ولا يضيع", () => {
  const { k, h } = swims("a9d"), staff = { uid: "st", role: "employee", displayName: "سالم" }, of = (date: string) => k.h(h).serviceCharges.find((x: any) => x.scheduledFor === date);
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  const done = { chargeId: of("2026-12-13").id, version: 0, decision: "done", quantity: 1, reason: "تمت" };
  assert.throws(() => k.do("2026-12-15", "service.performance", done, h, "10:00:00", staff), /تصحيح/); assert.equal(k.row(D, h).serviceExpected, 200);
  assert.deepEqual([SD.canCorrectService(k.h(h), of("2026-12-13"), "employee"), SD.executionLabel(of("2026-12-13"))], [false, "أُلغيت مع خروج الخيل"]);
  // جلسة سجّلها الفريق بيده قبل ربط الجدول تغطي موعد يومها.
  const m = new Sim("a9e"), x = m.horse("2026-12-01", "ريح", "fahd", perDay(3100));
  m.do("2026-12-01", "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "16:00" } });
  const id = m.s.services[0].id, hand = m.do("2026-12-12", "service.record", { serviceId: id, horseId: x, date: "2026-12-12", quantity: 1, expectedUnitPrice: 50 }, undefined, "07:00:00");
  m.do("2026-12-12", "horse.services.save", { services: [{ serviceId: id, price: 50 }] }, x, "08:00:00"); m.roll("2026-12-13");
  m.do("2026-12-13", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, x); m.do("2026-12-13", "service.record.cancel", { chargeId: hand, reason: "خطأ" }, x, "09:30:00");
  m.do("2026-12-13", "horse.restore", { entryDate: "2026-12-11" }, x, "10:00:00");
  const back = m.h(x).serviceCharges.find((c: any) => c.scheduledFor === "2026-12-12"); assert.deepEqual([!!back.pending, !!back.cancelled], [true, false]);
  m.do("2026-12-13", "service.performance", { chargeId: back.id, version: back.version, decision: "done", quantity: 1, reason: "" }, x, "10:30:00", staff);
  assert.equal(m.h(x).serviceCharges.find((c: any) => c.id === back.id).amount, 50);
});
test("9هـ: ما يقوله النموذجان = ما يُحفظ: موعد مضى ولم يُسجّل بعد يُعدّ، وشهر مقفل يظهر سببه بدل العدد", () => {
  const { k, h } = swims("a9f"), plain = (text: string) => text.replace(/[\u2066\u2069]/g, "");
  // 15/12 الخامسة عصرًا: موعد اليوم (الرابعة) مضى ولم يُسجّل. الخروج 11 يلغي 12 إلى 15 = 4.
  assert.equal(plain(SD.exitSessionsHint(k.s, k.h(h), "2026-12-11", "2026-12-15T14:00:00Z")), "تُلغى مواعيد الخدمات المجدولة بعد هذا التاريخ: 4، ومبلغها 200.00 ر.س.");
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h, "14:00:00"); assert.equal(k.row(D, h).serviceExpected, 200);
  assert.equal(plain(SD.returnSessionsHint(k.s, k.h(h), "2026-12-11", "2026-12-15T15:00:00Z")), "تُحتسب مواعيد الخدمات المجدولة من هذا التاريخ: 4، ومبلغها 200.00 ر.س.");
  k.roll("2027-01-01"); assert.match(SD.returnSessionsHint(k.s, k.h(h), "2026-12-11", "2027-01-03T10:00:00Z"), /محفوظ ومقفل/);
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

test("11ب: جردان في شهرين ثم تصحيح السعر: فرق كل جرد في شهره (أو الشهر الحالي إن أُقفل)، وتصحيح الكمية لا يغيّر ما جُرد", () => {
  const k = new Sim("a11c"); k.horse("2026-11-01", "برق", "fahd"); const m = k.meal("2026-11-02"), bill = k.buy("2026-11-03", m, 20, 200), count = (day: string, actualQuantity: number) => k.do(day, "stock.reconcile", { actualQuantity, reason: "جرد", activate: true }, m);
  const night = (to: string) => { for (let i = 0; i < 6; i++) k.s = FS.consumeScheduledFeeding(k.s, to, to + "T22:00:00Z"); };
  k.roll("2026-12-01"); count("2026-12-05", 18); night("2026-12-31"); k.roll("2027-01-01"); count("2027-01-05", 15);
  k.reopen("2027-01-06", N); k.reopen("2027-01-06", D);
  const at = (month: string) => { const f = k.sum(month); return [f.invoicePurchases, f.consumption.countDifference, f.stockValue]; };
  const before = structuredClone(k.s);
  k.fix("2027-01-07", bill, 20, 300); // الكيس 15: كيسان في ديسمبر = 30، وثلاثة في يناير = 45
  assert.deepEqual([at(N), at(D), at(J)], [[300, 0, 300], [0, 30, 270], [0, 45, 225]]);
  k.s = before; k.fix("2027-01-07", bill, 22, 220); // الكيس 10: كيسان لم يدخلا المتوفر = 20 في شهر الشراء (D-131)
  assert.deepEqual([at(N), at(D), at(J)], [[220, 20, 200], [0, 20, 180], [0, 30, 150]]);
});

test("11د: تصحيح الكمية والسعر بعد جرد: الناقص في الجرد بسعر الفاتورة نفسه، ولو كان الباقي من الفاتورة أقل من هللة", () => {
  const k = new Sim("a11e"); k.horse("2026-11-01", "برق", "fahd"); const m = k.meal("2026-11-02"), bill = k.buy("2026-11-03", m, 99.99, 999.9); k.roll("2026-12-01");
  k.do("2026-12-05", "stock.reconcile", { actualQuantity: 49.99, reason: "جرد", activate: true }, m); k.reopen("2026-12-06", N); k.fix("2026-12-07", bill, 50, 20); // الكيس 0.40
  const at = (month: string) => { const f = k.sum(month); return [f.invoicePurchases, f.consumption.countDifference, f.stockValue]; };
  assert.deepEqual([at(N), at(D)], [[20, -20, 40], [0, 20, 20]]);
});
test("صنف دخل بسعره بعد نهاية الشهر وقبل إقفاله: ملف الشهر المقفل بلا سعره. ودخل فيه: بسعره", () => {
  const price = (day: string) => { const k = new Sim("a14p" + day); k.horse("2026-11-01", "برق", "fahd"); const m = k.meal("2026-11-02"); k.do(day, "stock.move", { type: "add", amount: 3, reason: "وُجد", costMode: "price", unitPrice: 10 }, m);
    k.roll("2026-12-02"); return k.s.financialPeriods.find((p: any) => p.id === N).basis.mealTypes[0].pricePerUnit; };
  assert.deepEqual([price("2026-12-01"), price("2026-11-28")], [0, 10]);
});
test("خيل قديم بلا تاريخ دخول: خروجه ورجوعه يحسبان أيامه من أول الشهر", () => {
  const k = new Sim("a8c"), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100)); k.h(h).entryDate = "";
  k.do("2026-12-11", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h); assert.equal(k.row(D, h).expected, 1000);
  k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, h); assert.equal(k.row(D, h).expected, 2100);
});

test("11ج: تغذية أُعيدت بعد خروج بأثر سابق: تزول معها تسوية سعرها، فلا فرق موجب في شهر وسالب في الذي بعده", () => {
  const k = new Sim("a11d"), m = k.meal("2026-11-01"), bill = k.buy("2026-11-01", m, 100, 1000);
  const h = k.horse("2026-11-01", "برق", "fahd", { feeding: [{ mealTypeId: m, quantity: 1, frequency: "daily" }] }); k.do("2026-11-01", "stock.reconcile", { actualQuantity: 100, reason: "تفعيل", activate: true }, m);
  const nights = (to: string) => { for (let i = 0; i < 12; i++) k.s = FS.consumeScheduledFeeding(k.s, to, to + "T22:00:00Z"); };
  nights("2026-11-30"); k.roll("2026-12-01"); k.fix("2026-12-02", bill, 100, 1200); // نوفمبر المقفل 29 × 10 = 290، وتسوية ديسمبر 58
  k.reopen("2026-12-03", N); nights("2026-12-02");
  const fed = (month: string) => { const r = k.row(month, h); return [r.food, r.foodItems.reduce((n: number, x: any) => n + Math.round(x.amount * 100), 0) / 100]; };
  assert.deepEqual([fed(N), fed(D)], [[290, 290], [82, 82]], "ديسمبر: يومان × 12 = 24، وتسوية نوفمبر 58");
  k.do("2026-12-03", "horse.checkout", { exitDate: "2026-11-11", exitReason: "customer_request" }, h); // بقي 2 إلى 11 نوفمبر = 10 أيام: 100 في نوفمبر، وتسويتها 20 في ديسمبر
  assert.deepEqual([fed(N), fed(D)], [[100, 100], [20, 20]]);
});
test("المالك يرى المصروف الذي عليه في موعده كما تراه الإدارة، ولو سُجّل بتاريخ الشهر القادم ثم سُجّلت دفعة أو أُلغيت قبله", () => {
  const k = new Sim("a15"), h = k.horse("2026-11-01", "برق", "fahd"), paid = k.pay("2026-11-20", h, 1000);
  k.billed("2026-11-28", "علاج", 200, [h], "2026-12-01"); k.void("2026-11-29", paid); k.pay("2026-11-30", h, 1000);
  k.day = "2026-12-02";
  const mine = D_.visibleState(k.s, { uid: "u", role: "owner", displayName: "فهد", ownerRecordId: "fahd" });
  assert.deepEqual([statement(k, h).outstanding, A.horseAccount(mine, mine.horses[0], "2026-12-02").outstanding], [1200, 1200]);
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

// آخر مراجعة قبل الدمج (٢٥ ديسمبر ٢٠٢٦): الأرقام محسوبة باليد.
test("7هـ: على المالك مبلغ آخر يغطيه المتبقي من الشهر: السؤال يطلع لمالك الإسطبل ولا يمر من الموظف", () => {
  // برق 3,100 «الشهر كاملًا»: دُفع ديسمبر كله، ثم علاج 2,500 على المالك. خرج 11/12: أيامه 1,000، ويبقى من ديسمبر 2,100.
  const k = new Sim("a7g"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100 });
  k.pay("2026-12-02", h, 3100); k.billed("2026-12-05", "علاج", 2500, [h]);
  const leave = (extra: any, actor?: any) => k.do("2026-12-11", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request", ...extra }, h, "10:00:00", actor);
  const open = structuredClone(k.s);
  assert.ok(prepaidExit(k.s, k.h(h), "2026-12-11", "2026-12-11"), "النموذج يسأل");
  assert.throws(() => leave({}, { uid: "st", role: "employee", displayName: "سالم" }), /يقرره مالك الإسطبل/);
  assert.throws(() => leave({}), /اختر/);
  leave({ prepaidExit: "credit" });
  assert.deepEqual([k.row(D, h).expected, statement(k, h).outstanding, statement(k, h).credit], [1000, 400, 0]);
  k.s = open; leave({ prepaidExit: "keep" });
  assert.deepEqual([k.row(D, h).expected, statement(k, h).outstanding, statement(k, h).credit], [3100, 2500, 0]);
});
test("7و: مواعيد مجدولة يلغيها الخروج لا تُنقص المبلغ المعروض ولا تُخفي السؤال", () => {
  // برق 3,100 مدفوعة، وخدمة كل يوم من 8/12 غير مسددة (8 إلى 14 = 7). خرج 11/12 فيبقى منها أربعة.
  const make = (tag: string, price: number) => { const k = new Sim(tag), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100 }); k.pay("2026-12-02", h, 3100);
    k.do("2026-12-07", "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price, schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "16:00" } });
    k.do("2026-12-08", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price }] }, h, "06:00:00"); k.roll("2026-12-15"); return { k, h }; };
  const leave = (x: ReturnType<typeof make>, extra = {}) => x.k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request", ...extra }, x.h);
  const some = make("a7h", 50), shown = prepaidExit(some.k.s, some.k.h(some.h), "2026-12-11", "2026-12-15")?.back;
  leave(some, { prepaidExit: "credit" });
  assert.deepEqual([shown, statement(some.k, some.h).credit], [1900, 1900], "3,100 − 1,000 − 4 × 50");
  const all = make("a7i", 300);
  assert.equal(prepaidExit(all.k.s, all.k.h(all.h), "2026-12-11", "2026-12-15")?.back, 900, "3,100 − 1,000 − 4 × 300");
  assert.throws(() => leave(all), /اختر/);
});
test("استعادة: ما عاد إلى المخزون مع الخروج وحده، بلا وجبة تخطّاها الفريق قبله", () => {
  const k = new Sim("a16"), m = k.meal("2026-12-01"); k.buy("2026-12-01", m, 100, 1000);
  const h = k.horse("2026-12-01", "برق", "fahd", { feeding: [{ mealTypeId: m, quantity: 1, frequency: "daily" }] });
  k.do("2026-12-01", "stock.reconcile", { actualQuantity: 100, reason: "تفعيل", activate: true }, m);
  const nights = (to: string) => { for (let i = 0; i < 12; i++) k.s = FS.consumeScheduledFeeding(k.s, to, to + "T22:00:00Z"); };
  nights("2026-12-12"); k.do("2026-12-13", "feeding.skip", { date: "2026-12-12", mealTypeId: m, reason: "لم يأكل" }, h);
  nights("2026-12-14"); k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  assert.deepEqual(FS.returnedByExit(k.s, k.h(h)).map((x: any) => x.amount), [2], "13 و14 وحدهما");
});
test("9و: نموذج الإخراج بتاريخ في شهر مقفل يقول السبب بدل عدد المواعيد، كنموذج الاستعادة", () => {
  const { k, h } = swims("a9g"); k.roll("2027-01-01");
  assert.throws(() => k.do("2027-01-03", "horse.checkout", { exitDate: "2026-12-20", exitReason: "customer_request" }, h, "10:00:00"), /محفوظ ومقفل/);
  assert.match(SD.exitSessionsHint(k.s, k.h(h), "2026-12-20", "2027-01-03T10:00:00Z"), /محفوظ ومقفل/);
});
test("9ح: حجز حضره الخيل بعد تاريخ الخروج يبقى على المالك، ونموذج الإخراج ينبّه إليه", () => {
  const k = new Sim("a9i"), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100));
  k.do("2026-12-01", "service.save", { kind: "booking", name: "تدريب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: false, ownerPrice: 150, policy: { freeHours: 0, noShow: "full" } });
  const svc = k.s.services[0], b = k.do("2026-12-12", "booking.create", { who: "owner", horseId: h, serviceId: svc.id, date: "2026-12-13", time: "19:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: SV.bookingPolicy(svc, 150, "owner").text });
  k.do("2026-12-14", "booking.attendance", { attended: true }, b);
  assert.match(SD.exitSessionsHint(k.s, k.h(h), "2026-12-11", "2026-12-15T09:00:00Z").replace(/[\u2066\u2069]/g, ""), /1 .*150\.00/);
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  assert.equal(statement(k, h).charged, 1150);
});
test("9ط: استعادة خيل خدمته «بعد التأكيد»: النموذج يقول إن مواعيده تنتظر التأكيد، لا أنها تُحتسب بصفر", () => {
  const k = new Sim("a9j"), h = k.horse("2026-12-01", "برق", "fahd", perDay(3100));
  k.do("2026-12-01", "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode: "confirm", days: [0, 1, 2, 3, 4, 5, 6], time: "16:00" } });
  k.do("2026-12-08", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price: 50 }] }, h, "06:00:00"); k.roll("2026-12-15");
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  const hint = SD.returnSessionsHint(k.s, k.h(h), "2026-12-11", "2026-12-15T10:00:00Z").replace(/[\u2066\u2069]/g, "");
  k.do("2026-12-15", "horse.restore", { entryDate: "2026-12-11" }, h, "10:00:00");
  assert.deepEqual([k.row(D, h).serviceExpected, SD.pendingServicesThrough(k.s, "2026-12-15").length], [0, 7]);
  assert.doesNotMatch(hint, /تُحتسب مواعيد/); assert.match(hint, /تنتظر.*3/);
});
test("9ز: الموظف: نموذجا الإخراج والاستعادة لا يَعِدان بما يرفضه الخادم", () => {
  const { k, h } = swims("a9h"), staff = { uid: "st", role: "employee", displayName: "سالم" }, exit = { exitDate: "2026-12-11", exitReason: "customer_request" }, only = /مالك الإسطبل أو نائبه/;
  assert.throws(() => k.do("2026-12-15", "horse.checkout", exit, h, "09:00:00", staff), only);
  assert.match(SD.exitSessionsHint(k.s, k.h(h), "2026-12-11", "2026-12-15T09:00:00Z", "employee"), only);
  k.do("2026-12-15", "horse.checkout", exit, h);
  assert.throws(() => k.do("2026-12-15", "horse.restore", { entryDate: "2026-12-11" }, h, "10:00:00", staff), only);
  assert.match(SD.returnSessionsHint(k.s, k.h(h), "2026-12-11", "2026-12-15T10:00:00Z", "employee"), only);
});
test("سعر الصنف من آخر فاتورة بتاريخها ولو سُجّلت بعدها فاتورة أقدم: 12 مقفلًا ومفتوحًا وبعد إعادة الإقفال", () => {
  const k = new Sim("b1"), m = k.meal("2026-11-01"), price = () => MS.monthState(k.s, N).mealTypes.find((x: any) => x.id === m).pricePerUnit;
  k.buy("2026-11-20", m, 10, 120); k.buy("2026-11-25", m, 10, 100, "2026-11-10"); k.roll("2026-12-01");
  const closed = price(); k.reopen("2026-12-02", N); const open = price(); k.reclose("2026-12-02", N);
  assert.deepEqual([closed, open, price()], [12, 12, 12]);
});
test("إضافة «بآخر سعر شراء» بعد تسجيل فاتورة أقدم: 5 × 12 = 60 وقيمة المخزون 280", () => {
  const k = new Sim("b2"), m = k.meal("2026-11-01");
  k.buy("2026-11-20", m, 10, 120); k.buy("2026-11-25", m, 10, 100, "2026-11-10");
  k.do("2026-11-26", "stock.move", { type: "add", amount: 5, reason: "زيادة", costMode: "last" }, m);
  assert.equal(k.sum(N).stockValue, 280);
});
test("تصحيح آخر فاتورة بتاريخها يغيّر سعر الصنف ولو سُجّلت بعدها فاتورة أقدم", () => {
  const k = new Sim("b3"), m = k.meal("2026-11-01"), last = k.buy("2026-11-20", m, 10, 120);
  k.buy("2026-11-25", m, 10, 100, "2026-11-10"); k.fix("2026-11-27", last, 10, 150);
  assert.equal(k.s.mealTypes.find((x: any) => x.id === m).pricePerUnit, 15);
});
test("استعادة بعد خروجين: ما رجع مع الخروج الأخير وحده، وما جُرد بعد الأول لا يُطلب جرده ثانية", () => {
  const k = new Sim("b4"), m = k.meal("2026-12-01"); k.buy("2026-12-01", m, 100, 1000);
  const h = k.horse("2026-12-01", "برق", "fahd", { feeding: [{ mealTypeId: m, quantity: 1, frequency: "daily" }] });
  k.do("2026-12-01", "stock.reconcile", { actualQuantity: 100, reason: "تفعيل", activate: true }, m);
  const nights = (to: string) => { for (let i = 0; i < 12; i++) k.s = FS.consumeScheduledFeeding(k.s, to, to + "T22:00:00Z"); };
  const back = () => FS.returnedByExit(k.s, k.h(h)).map((x: any) => x.amount);
  nights("2026-12-14"); k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-13", exitReason: "customer_request" }, h);
  assert.deepEqual(back(), [1], "يوم 14 وحده");
  k.do("2026-12-15", "horse.restore", { entryDate: "2026-12-13" }, h, "10:00:00");
  k.do("2026-12-15", "stock.reconcile", { actualQuantity: 87, reason: "جرد" }, m, "11:00:00");
  nights("2026-12-15"); k.do("2026-12-16", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request" }, h);
  assert.deepEqual(back(), [], "الجرد غلب، فالخروج الثاني لم يُرجع شيئًا");
});
