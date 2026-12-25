// إسطبلي (D-134، البند 10): معاينة إيقاف الخدمة الشهرية (المؤقت والنهائي) وإنهاء إيقافها بقاعدة الكشف: خدمة بلا تاريخ بدء لا تُحتسب قبل بداية احتساب الإيواء.
// كانت المعاينة تقول ديسمبر 620 (أو 480 بعد الخصم)، والكشف لا يطالب بشيء قبل يناير.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { registerHooks } from "node:module";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { billingStartDay } from "../functions/src/boarding";
import { monthlyServiceCharge } from "../functions/src/services";

registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const DAY = "2026-12-24", DEC = "2026-12", JAN = "2027-01";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const { pausePreview, resumeEffect } = await import("../src/service-pause-ui");
const { serviceStopPreview } = await import("../src/service-start-ui");
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, fahd = { uid: "own", role: "owner", displayName: "فهد", ownerRecordId: "fahd" } as Actor;
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, id?: string, day = DAY) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "osp_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
/** عرض إيواء قُبل 24 ديسمبر والاحتساب من يناير: 3,100 و«تمشية» 620 شهريًا. */
function offered(basis: string) {
  let s = run({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }], settings: [{ id: "main", stableName: "إسطبل", boardingDueTiming: "end", boardingBasis: basis }] } as State, admin, "service.save",
    { kind: "horse", name: "تمشية", billing: "monthly", price: 620, inRegistration: true });
  const service = s.services[0].id;
  s = run(s, fahd, "request.create", { requestType: "boarding", horseName: "برق", age: "5", services: [service] });
  const request = s.registrationRequests[0].id;
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 3100, services: [{ serviceId: service, price: 620 }], billingStartMonth: JAN }, request);
  return run(s, fahd, "request.accept", { expectedOffer: 1, expectedDay: DAY }, request);
}
const claimed = (s: State, month: string, day = DAY) => horseAccount(s, s.horses[0], day, "2027-01-31").items.filter((x) => x.kind === "service" && x.month === month).reduce((n, x) => n + x.amount, 0);

test("البند 10: احتساب من يناير: معاينة الإيقاف المؤقت والنهائي في ديسمبر 0 كالكشف، ويناير 620", () => {
  for (const basis of ["full_month", "per_day"]) {
    const s = offered(basis), h = s.horses[0], e = h.services[0];
    assert.equal(billingStartDay(h), "2027-01-01");
    for (const rule of ["full", "deduct"] as const) assert.deepEqual(pausePreview(h, e, "2026-12-25", "2026-12-31", rule).map((x) => [x.month, x.amount]), [[DEC, 0]], basis + rule);
    assert.deepEqual([serviceStopPreview(h, e, "2026-12-28"), claimed(run(s, admin, "horse.services.save", { services: [] }, h.id, "2026-12-28"), DEC, "2026-12-28")], [0, 0], basis);
    assert.deepEqual(pausePreview(h, e, "2027-01-05", "2027-01-05", "full").map((x) => [x.month, x.amount]), [[JAN, claimed(s, JAN)]], basis);
    assert.equal(claimed(s, JAN), 620);
    const paused = run(s, admin, "horse.service.pause", { serviceId: e.serviceId, reason: "إصابة", from: "2026-12-25", to: "2026-12-31", feeRule: "deduct" }, h.id), entry = paused.horses[0].services[0];
    assert.deepEqual(resumeEffect(paused.horses[0], entry, entry.pauses[0].id, "2026-12-26"), [], "إنهاء إيقاف في شهر بلا رسوم لا يزيد شيئًا");
  }
});
test("البند 10: خيل بسندات النظام القديم: دفع ديسمبر قبل كشف الحساب فموعده التالي يناير، ورسوم خدمته في ديسمبر 620 كالكشف", () => {
  const h = { id: "old", name: "قديم", ownerId: "fahd", status: "boarding", entryDate: "2026-11-01", dueDate: "2027-01-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start",
    services: [{ serviceId: "walk", name: "تمشية", billing: "monthly", history: [{ month: DEC, price: 620 }] }] } as Row;
  const s = { ...emptyState(), horses: [h], income: [{ id: "r", horseId: "old", ownerId: "fahd", status: "collected", amount: 1000, dueDate: "2026-12-01", collectedAt: "2026-12-01T09:00:00Z" }] } as State, from = billingStartDay(h, s.income);
  assert.deepEqual([from, claimed(s, DEC)], ["2026-12-01", 620]);
  assert.deepEqual([pausePreview(h, h.services[0], "2026-12-25", "2026-12-31", "full", from)[0].amount, monthlyServiceCharge(h, h.services[0], DEC, from).cents], [620, 62000]);
});
test("البند 10: شاشة الخدمات تمرّر بداية الاحتساب بسندات الخيل", () => {
  assert.match(readFileSync("src/service-pause-ui.tsx", "utf8"), /billingFrom = billingStartDay\(horse, state\.income\)/);
  assert.match(readFileSync("src/services-ui.tsx", "utf8"), /serviceStopPreview\(horse, e, undefined, billingStartDay\(horse, state\.income\)\)/);
});
