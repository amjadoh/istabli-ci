// إسطبلي (آخر مراجعة لدفعة الحسابات، ٢٥ ديسمبر ٢٠٢٦): خروج خيل شهره مدفوع (P-010، D-107)، ورسوم زائر موعده قبل بداية الحسابات. الأرقام محسوبة باليد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { A, SV, Sim } from "./independent-ledger/kit";
import { prepaidExit } from "../functions/src/prepaid-exit";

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
