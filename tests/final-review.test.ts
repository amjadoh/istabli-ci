// إسطبلي (آخر مراجعة لدفعة الحسابات، ٢٥ ديسمبر ٢٠٢٦): خروج خيل شهره مدفوع (P-010، D-107)، ورسوم زائر موعده قبل بداية الحسابات. الأرقام محسوبة باليد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { A, SV, Sim } from "./independent-ledger/kit";
import { prepaidExit } from "../functions/src/prepaid-exit";
import { visibleState } from "../functions/src/domain";
import * as MS from "../functions/src/month-state";
import { exitSessionsHint } from "../src/service-day";
import { serviceStartPreview } from "../src/service-start-ui";

const staff = { uid: "st", role: "employee", displayName: "سالم" };
for (const billingPolicy of ["full_month", "per_day"])
  test(`P-010 (${billingPolicy}): شهر الخروج مدفوع كاملًا وعلى المالك فاتورة علاج غير مسددة: السؤال يطلع ولا يمر من الموظف`, () => {
    const k = new Sim("px" + billingPolicy), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100, billingPolicy });
    k.pay("2026-12-02", h, 3100);
    k.billed("2026-12-05", "علاج", 2500, [h]);
    const leave = (extra: any, actor?: any) => k.do("2026-12-11", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request", ...extra }, h, "10:00:00", actor);
    const owed = () => { const x = A.horseAccount(k.s, k.h(h), "2026-12-11"); return [x.outstanding, x.credit]; };
    assert.ok(prepaidExit(k.s, k.h(h), "2026-12-11", "2026-12-11"), "دفع 3,100 وأيامه 1,000: بقي له 2,100 من ديسمبر");
    assert.throws(() => leave({}, staff), /يقرره مالك الإسطبل/);
    assert.throws(() => leave({}), /اختر/);
    const open = structuredClone(k.s);
    leave({ prepaidExit: "credit" });
    assert.deepEqual(owed(), [400, 0]);
    k.s = open;
    leave({ prepaidExit: "keep" });
    assert.deepEqual(owed(), [2500, 0]);
  });

test("D-138، 7: المتبقي المعروض عند الخروج يشمل مواعيد الخدمات التي يلغيها الخروج: 2,250 = المقدّمة المحفوظة", () => {
  const k = new Sim("pxswim"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "end" });
  k.do("2026-12-01", "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 50, schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "16:00" } });
  k.do("2026-12-08", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price: 50 }] }, h, "06:00:00");
  k.roll("2026-12-15");
  k.pay("2026-12-15", h, 3450);
  const shown = prepaidExit(k.s, k.h(h), "2026-12-11", "2026-12-15")?.back;
  k.do("2026-12-15", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request", prepaidExit: "credit" }, h, "10:00:00");
  const x = A.horseAccount(k.s, k.h(h), "2026-12-15");
  assert.deepEqual([x.charged, x.credit], [1200, 2250]);
  assert.equal(shown, x.credit);
});

for (const attended of [false, true])
  test(`موعد زائر قبل بداية الحسابات سُجّل بعدها (${attended ? "حضر" : "لم يحضر"}): ما عليه = إيراد الزوار`, () => {
    const k = new Sim("vz" + attended);
    k.do("2026-11-02", "service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "full" } });
    const svc = k.s.services[0];
    const b = k.do("2026-11-29", "booking.create", { who: "visitor", visitorName: "ليان", visitorPhone: "0550000201", serviceId: svc.id, date: "2026-11-30", time: "19:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: SV.bookingPolicy(svc, 200, "visitor").text });
    k.do("2026-12-01", "stable.setup", { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-12" });
    k.do("2026-12-01", "booking.attendance", { attended }, b, "10:00:00");
    assert.equal(SV.visitorBalance(k.s.visitorAccounts[0]).balance, 200);
    assert.equal(k.move("2026-12").visitors, 200);
  });


test("D-107: «لا يُسترد شيء» لخيل له خدمة شهرية مدفوعة: الشهر كامل 3,720 ولا دفعة مقدّمة", () => {
  const k = new Sim("pxkeep"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100, billingPolicy: "per_day" });
  k.do("2026-12-01", "service.save", { kind: "horse", name: "تدريب", billing: "monthly", price: 620 }, undefined, "10:00:00");
  k.do("2026-12-01", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price: 620, startDate: "2026-12-01" }] }, h, "11:00:00");
  k.pay("2026-12-02", h, 3720);
  k.do("2026-12-11", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request", prepaidExit: "keep" }, h);
  const x = A.horseAccount(k.s, k.h(h), "2026-12-11");
  assert.deepEqual([x.charged, x.outstanding, x.credit], [3720, 0, 0]);
});

// مراجعة كودكس المستقلة (٢٥ ديسمبر ٢٠٢٦): حالات «لا يُسترد شيء» الأربع، ورسم الزائر، وسعر الصنف، ونموذج الموظف.
const trained = (tag: string, start: string | null, horse = "2026-11-01") => {
  const k = new Sim(tag), h = k.horse(horse, "برق", "fahd", { boardingFee: 3100, billingPolicy: "per_day" });
  k.do(horse, "service.save", { kind: "horse", name: "تدريب", billing: "monthly", price: 620 }, undefined, "09:00:00");
  const add = (day: string) => k.do(day, "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price: 620, startDate: day }] }, h, "11:00:00");
  if (start) add(start);
  const out = (day: string, choice: string) => k.do(day, "horse.checkout", { exitDate: day, exitReason: "customer_request", prepaidExit: choice }, h, "12:00:00");
  const service = (day: string) => A.horseAccount(k.s, k.h(h), day).items.filter((x: any) => x.kind === "service" && x.month === "2026-12").reduce((n: number, x: any) => n + x.amount, 0);
  return { k, h, add, out, service };
};
test("«لا يُسترد شيء» وخرج يوم 1: الإيواء 3,100 والتدريب 620 كاملين، ولا دفعة مقدّمة", () => {
  const { k, h, out, service } = trained("k1", "2026-11-01"); k.roll("2026-12-01");
  const due = A.horseAccount(k.s, k.h(h), "2026-12-01").outstanding; k.pay("2026-12-01", h, due);
  out("2026-12-01", "keep");
  const x = A.horseAccount(k.s, k.h(h), "2026-12-01");
  assert.deepEqual([service("2026-12-01"), x.outstanding, x.credit], [620, 0, 0]);
});
test("تدريب بدأ بعد الرجوع لا يشمله «لا يُسترد شيء» السابق: 22 إلى 31 = 10 × 20 = 200", () => {
  const { k, h, add, out, service } = trained("k2", null, "2026-12-01"); k.pay("2026-12-02", h, 3100);
  out("2026-12-11", "keep"); k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, h);
  add("2026-12-22"); assert.equal(service("2026-12-22"), 200);
});
test("تدريب أُوقف قبل الخروج يبقى بأيامه الخمسة: 100", () => {
  const { k, h, out, service } = trained("k3", "2026-12-01", "2026-12-01"); k.pay("2026-12-02", h, 3720);
  k.do("2026-12-06", "horse.services.save", { services: [] }, h); assert.equal(service("2026-12-06"), 100);
  out("2026-12-11", "keep"); assert.equal(service("2026-12-11"), 100);
});
test("«لا يُسترد شيء» يُبقي خصم إيقاف مؤقت سُجّل قبل الخروج: 620 − 200 = 420، ولا مطالبة جديدة", () => {
  const { k, h, out, service } = trained("k4", "2026-12-01", "2026-12-01");
  k.do("2026-12-02", "horse.service.pause", { serviceId: k.s.services[0].id, from: "2026-12-11", to: "2026-12-20", reason: "إصابة", feeRule: "deduct" }, h);
  assert.equal(service("2026-12-02"), 420); k.pay("2026-12-03", h, 3520);
  out("2026-12-11", "keep");
  const x = A.horseAccount(k.s, k.h(h), "2026-12-11"); assert.deepEqual([service("2026-12-11"), x.outstanding, x.credit], [420, 0, 0]);
  // دفعة أو تصحيح بعد الخروج يعيد بناء الدورات: يبقى المبلغ.
  k.billed("2026-12-12", "علاج", 100, [h]); k.pay("2026-12-13", h, 100); assert.equal(service("2026-12-13"), 420);
});
test("خروج ثانٍ في الشهر نفسه واختيار «دفعة مقدّمة»: يُلغى المبلغ المحفوظ وتُحتسب الأيام: 13 × 20 = 260", () => {
  const { k, h, out, service } = trained("k5", "2026-12-01", "2026-12-01"); k.pay("2026-12-02", h, 3720);
  out("2026-12-11", "keep"); k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, h); assert.equal(service("2026-12-21"), 620);
  out("2026-12-24", "credit"); assert.equal(service("2026-12-24"), 260);
});
test("خروج بتاريخ شهر سابق: دفعة علاج يناير وحده لا تجعل إيواء ديسمبر مدفوعًا، فلا سؤال", () => {
  const k = new Sim("k6"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100, billingPolicy: "per_day" });
  k.billed("2026-12-05", "حدوة", 2000, [h]); k.roll("2027-01-01");
  const e = k.billed("2027-01-02", "علاج", 2500, [h]);
  const item = A.horseAccount(k.s, k.h(h), "2027-01-02").items.find((x: any) => x.amount === 2500)!; assert.ok(item, String(e));
  // دفعة مخصصة لبند العلاج، كما تحفظها «سداد».
  k.s.income.push({ id: "r_only", horseId: h, ownerId: "fahd", accountVersion: 1, amount: 2500, paidAt: "2027-01-02", allocations: [{ id: item.id, amount: 2500 }] } as any);
  Object.assign(k.h(h), { accountVersion: 1, accountAnchor: k.h(h).accountAnchor || k.h(h).dueDate });
  assert.equal(prepaidExit(k.s, k.h(h), "2026-12-11", "2027-01-02"), null);
});
test("رسم زائر لموعد قبل بداية الحسابات، وشهر البداية مقفل: يُسجّل في الشهر المفتوح لا في المقفل", () => {
  const k = new Sim("k7");
  k.do("2026-11-02", "service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "07:00", to: "21:00", capacity: 9, visitorPrice: 200, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "full" } });
  const svc = k.s.services[0];
  const b = k.do("2026-11-29", "booking.create", { who: "visitor", visitorName: "ليان", visitorPhone: "0550000201", serviceId: svc.id, date: "2026-11-30", time: "19:00", acceptPolicy: true, expectedPrice: 200, expectedPolicy: SV.bookingPolicy(svc, 200, "visitor").text });
  k.do("2026-12-01", "stable.setup", { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-12" });
  k.roll("2026-12-05"); k.roll("2027-01-01"); k.do("2027-01-02", "booking.attendance", { attended: true }, b, "10:00:00");
  assert.deepEqual(["2026-12", "2027-01"].map((m) => k.move(m).visitors), [0, 200]);
});
test("سعر الصنف بعد تسوية فاتورة شهر مقفل يبقى 15 بعد فتح ديسمبر وإقفاله، ونوفمبر 12", () => {
  const k = new Sim("k8"), m = k.meal("2026-11-01"), bill = k.buy("2026-11-20", m, 10, 120);
  k.buy("2026-11-25", m, 10, 120, "2026-11-10"); k.roll("2026-12-01"); k.fix("2026-12-05", bill, 10, 150); k.roll("2027-01-01");
  const price = (x: string) => MS.monthState(k.s, x).mealTypes.find((y: any) => y.id === m)!.pricePerUnit;
  const before = ["2026-11", "2026-12"].map(price); k.reopen("2027-01-02", "2026-12"); k.reclose("2027-01-02", "2026-12");
  assert.deepEqual([before, ["2026-11", "2026-12"].map(price)], [[12, 15], [12, 15]]);
});
test("نموذج الموظف: شهر مقفل بمعرّفه وحده يقول السبب، ومبلغ المنع هو مبلغ الخادم (2,100)", () => {
  const { k, h } = trained("k9", null, "2026-12-01"), exit = { exitDate: "2026-12-11", exitReason: "customer_request" };
  const said = (f: () => unknown) => { try { f(); return ""; } catch (e) { return (e as Error).message; } };
  const plain = (x: string) => x.replace(/[\u2066\u2069]/g, "");
  const server = said(() => k.do("2026-12-15", "horse.checkout", exit, h, "09:00:00", staff));
  assert.match(plain(server), /2,100/);
  const seen = visibleState(k.s, staff as any);
  assert.equal(plain(exitSessionsHint(seen, k.h(h), "2026-12-11", "2026-12-15T09:00:00Z", "employee")), plain(server));
  k.roll("2027-01-01"); const later = visibleState(k.s, staff as any); assert.equal(later.financialPeriods.length, 0);
  assert.match(exitSessionsHint(later, k.h(h), "2026-12-20", "2027-01-03T10:00:00Z", "employee"), /محفوظ ومقفل/);
});
test("خروجان مع «لا يُسترد شيء»، وبينهما إيقاف التدريب: يبقى 620 ولا يعود شيء", () => {
  const { k, h, out, service } = trained("m1", "2026-12-01", "2026-12-01"); k.pay("2026-12-02", h, 3720);
  out("2026-12-11", "keep"); k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, h);
  k.do("2026-12-22", "horse.services.save", { services: [] }, h); assert.equal(service("2026-12-22"), 620);
  if (prepaidExit(k.s, k.h(h), "2026-12-24", "2026-12-24")) out("2026-12-24", "keep"); else k.do("2026-12-24", "horse.checkout", { exitDate: "2026-12-24", exitReason: "customer_request" }, h);
  const x = A.horseAccount(k.s, k.h(h), "2026-12-24"); assert.deepEqual([service("2026-12-24"), x.credit], [620, 0]);
});
test("تدريب محفوظ 620 أُوقف بعد الرجوع ثم رجع بالسعر نفسه: لا يُحتسب مرتين؛ وبسعر 930 يزيد الفرق وحده 10 × 10 = 100", () => {
  for (const [price, want] of [[620, 620], [930, 720]]) {
    const { k, h, out, service } = trained("m2" + price, "2026-12-01", "2026-12-01"); k.pay("2026-12-02", h, 3720);
    out("2026-12-11", "keep"); k.do("2026-12-20", "horse.restore", { entryDate: "2026-12-20" }, h);
    k.do("2026-12-21", "horse.services.save", { services: [] }, h);
    k.do("2026-12-22", "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price, startDate: "2026-12-22" }] }, h, "11:00:00");
    assert.equal(service("2026-12-22"), want);
  }
});
test("تدريب مجاني محفوظ، ثم مالك جديد يشترك فيه بـ620 من 22: عليه 10 × 20 = 200", () => {
  const { k, h, out } = trained("m3", null, "2026-12-01"), sub = (day: string, price: number) => k.do(day, "horse.services.save", { services: [{ serviceId: k.s.services[0].id, price, startDate: day }] }, h, "11:00:00");
  sub("2026-12-01", 0); k.pay("2026-12-02", h, 3100); out("2026-12-11", "keep");
  k.do("2026-12-20", "horse.restore", { entryDate: "2026-12-20" }, h); k.do("2026-12-21", "horse.services.save", { services: [] }, h);
  k.do("2026-12-22", "horse.save", k.terms(h, { ownerId: "saad", ownerTransfer: "keep" }), h); sub("2026-12-22", 620);
  const mine = A.horseAccount(k.s, k.h(h), "2026-12-22").items.filter((x: any) => x.kind === "service").reduce((n: number, x: any) => n + x.amount, 0);
  assert.equal(mine, 200);
});
test("إيقاف بخصم 11 إلى 31 انتهى مبكرًا يوم 21 بعد الرجوع: التدريب 21 × 20 = 420 لا 200", () => {
  const { k, h, out, service } = trained("m4", "2026-12-01", "2026-12-01"), id = k.s.services[0].id;
  k.do("2026-12-02", "horse.service.pause", { serviceId: id, from: "2026-12-11", to: "2026-12-31", reason: "إصابة", feeRule: "deduct" }, h);
  k.pay("2026-12-03", h, 3300); out("2026-12-11", "keep"); assert.equal(service("2026-12-11"), 200);
  k.do("2026-12-11", "horse.restore", { entryDate: "2026-12-11" }, h, "13:00:00");
  k.do("2026-12-21", "horse.service.resume", { serviceId: id, pauseId: k.h(h).services[0].pauses[0].id }, h); assert.equal(service("2026-12-21"), 420);
});
test("المعروض عند الخروج مع دفعة مقدّمة وعلاج في يناير: 2,100 = زيادة المقدّمة في الكشف", () => {
  const k = new Sim("m5"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100, billingPolicy: "per_day" });
  k.pay("2026-12-02", h, 4100); k.billed("2026-12-03", "علاج", 500, [h], "2027-01-05");
  const credit = () => A.horseAccount(k.s, k.h(h), "2026-12-11").credit, before = credit(), shown = prepaidExit(k.s, k.h(h), "2026-12-11", "2026-12-11")?.back;
  k.do("2026-12-11", "horse.checkout", { exitDate: "2026-12-11", exitReason: "customer_request", prepaidExit: "credit" }, h);
  assert.deepEqual([shown, credit() - before], [2100, 2100]);
});
test("نموذج الموظف في شهر فُتح لمالك الإسطبل: يقول ما يقوله الخادم", () => {
  const { k, h } = trained("m6", null, "2026-12-01"), plain = (x: string) => x.replace(/[\u2066\u2069]/g, "");
  k.roll("2027-01-01"); k.reopen("2027-01-02", "2026-12"); let server = "";
  try { k.do("2027-01-03", "horse.checkout", { exitDate: "2026-12-20", exitReason: "customer_request" }, h, "10:00:00", staff); } catch (e) { server = (e as Error).message; }
  assert.ok(server);
  assert.equal(plain(exitSessionsHint(visibleState(k.s, staff as any), k.h(h), "2026-12-20", "2027-01-03T10:00:00Z", "employee")), plain(server));
});
test("إنهاء إيقاف مبكر بعد الرجوع ثم إيقاف الخدمة: يبقى 520 ولا تعود 100", () => {
  const { k, h, out, service } = trained("n1", "2026-12-01", "2026-12-01"), id = k.s.services[0].id;
  k.do("2026-12-02", "horse.service.pause", { serviceId: id, from: "2026-12-11", to: "2026-12-20", reason: "إصابة", feeRule: "deduct" }, h);
  k.pay("2026-12-03", h, 3520); out("2026-12-11", "keep"); k.do("2026-12-16", "horse.restore", { entryDate: "2026-12-16" }, h);
  k.do("2026-12-16", "horse.service.resume", { serviceId: id, pauseId: k.h(h).services[0].pauses[0].id }, h, "13:00:00"); assert.equal(service("2026-12-16"), 520);
  k.pay("2026-12-17", h, 100); k.do("2026-12-22", "horse.services.save", { services: [] }, h);
  assert.deepEqual([service("2026-12-22"), A.horseAccount(k.s, k.h(h), "2026-12-22").credit], [520, 0]);
});
test("إعادة اشتراك بسعر أعلى بعد الاحتفاظ: المعاينة 690، والمستحق الآن 620، والقادم 70", () => {
  const { k, h, out } = trained("n2", "2026-12-01", "2026-12-01"), id = k.s.services[0].id;
  k.pay("2026-12-02", h, 3100); out("2026-12-11", "keep"); k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, h);
  k.do("2026-12-22", "horse.services.save", { services: [] }, h);
  assert.equal(serviceStartPreview(k.h(h), 930, "2026-12-25", "2026-12-23", id), 690);
  k.do("2026-12-23", "horse.services.save", { services: [{ serviceId: id, price: 930, startDate: "2026-12-25" }] }, h, "11:00:00");
  const items = A.horseAccount(k.s, k.h(h), "2026-12-23").items.filter((x: any) => x.kind === "service"), sum = (f: (x: any) => boolean) => items.filter(f).reduce((n: number, x: any) => n + x.amount, 0);
  assert.deepEqual([sum((x) => x.dueDate <= "2026-12-23"), sum((x) => x.dueDate > "2026-12-23")], [620, 70]);
});
test("«الشهر كاملًا» وإيقاف بخصم وخروجان مع الاحتفاظ: التدريب يبقى 420", () => {
  const k = new Sim("n3"), h = k.horse("2026-12-01", "برق", "fahd", { boardingFee: 3100, billingPolicy: "full_month" });
  k.do("2026-12-01", "service.save", { kind: "horse", name: "تدريب", billing: "monthly", price: 620 }, undefined, "09:00:00"); const id = k.s.services[0].id;
  k.do("2026-12-01", "horse.services.save", { services: [{ serviceId: id, price: 620, startDate: "2026-12-01" }] }, h, "11:00:00");
  k.do("2026-12-02", "horse.service.pause", { serviceId: id, from: "2026-12-11", to: "2026-12-20", reason: "إصابة", feeRule: "deduct" }, h); k.pay("2026-12-03", h, 3520);
  const out = (day: string) => k.do(day, "horse.checkout", { exitDate: day, exitReason: "customer_request", prepaidExit: "keep" }, h);
  const due = (day: string) => { const x = A.horseAccount(k.s, k.h(h), day); return [x.charged, x.outstanding]; };
  out("2026-12-11"); assert.deepEqual(due("2026-12-11"), [3520, 0]); k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, h); assert.deepEqual(due("2026-12-21"), [3520, 0]);
  out("2026-12-24"); assert.deepEqual(due("2026-12-24"), [3520, 0]);
});
// بعد التدريب 620 المحفوظ من 11، أُوقف 22 ويعود 25 بسعر 930: على الفترة الجديدة 7 × 10 = 70.
const again = (tag: string) => {
  const x = trained(tag, "2026-12-01", "2026-12-01"), id = x.k.s.services[0].id; x.k.pay("2026-12-02", x.h, 3720); x.out("2026-12-11", "keep");
  x.k.do("2026-12-21", "horse.restore", { entryDate: "2026-12-21" }, x.h); x.k.do("2026-12-22", "horse.services.save", { services: [] }, x.h);
  x.k.do("2026-12-23", "horse.services.save", { services: [{ serviceId: id, price: 930, startDate: "2026-12-25" }] }, x.h, "11:00:00");
  return { ...x, id };
};
test("خروج ثانٍ قبل أن تبدأ الفترة الجديدة: يبقى 620 بلا فرقها", () => {
  const { k, h, out, service } = again("p1"); assert.equal(service("2026-12-23"), 690);
  if (prepaidExit(k.s, k.h(h), "2026-12-24", "2026-12-24")) out("2026-12-24", "keep"); else k.do("2026-12-24", "horse.checkout", { exitDate: "2026-12-24", exitReason: "customer_request" }, h);
  assert.equal(service("2026-12-24"), 620);
});
test("إنهاء إيقاف «تبقى الرسوم كاملة» لا يثبّت فرق الفترة الجديدة: 620 + 3 × 10 = 650", () => {
  const { k, h, id, service } = again("p2");
  k.do("2026-12-25", "horse.service.pause", { serviceId: id, from: "2026-12-26", to: "2026-12-29", reason: "إصابة", feeRule: "full" }, h);
  k.do("2026-12-27", "horse.service.resume", { serviceId: id, pauseId: k.h(h).services[0].pauses[0].id }, h); k.do("2026-12-28", "horse.services.save", { services: [] }, h);
  assert.equal(service("2026-12-28"), 650);
});
test("إعادة اشتراك بعد إنهاء إيقاف مبكر: 520 + 70 = 590", () => {
  const { k, h, out, service } = trained("p3", "2026-12-01", "2026-12-01"), id = k.s.services[0].id;
  k.do("2026-12-02", "horse.service.pause", { serviceId: id, from: "2026-12-11", to: "2026-12-20", reason: "إصابة", feeRule: "deduct" }, h);
  k.pay("2026-12-03", h, 3520); out("2026-12-11", "keep"); k.do("2026-12-16", "horse.restore", { entryDate: "2026-12-16" }, h);
  k.do("2026-12-16", "horse.service.resume", { serviceId: id, pauseId: k.h(h).services[0].pauses[0].id }, h, "13:00:00");
  k.do("2026-12-22", "horse.services.save", { services: [] }, h); assert.equal(service("2026-12-22"), 520);
  k.do("2026-12-23", "horse.services.save", { services: [{ serviceId: id, price: 930, startDate: "2026-12-25" }] }, h, "11:00:00"); assert.equal(service("2026-12-23"), 590);
});
