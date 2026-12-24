// إسطبلي (D-012، T-088، قرار أمجد ٢١ ديسمبر): مالك الإسطبل يختار لكل خدمة: تنحسب لحالها حسب الجدول، أو ما تنحسب إلا لما الموظف يضغط
// «تمت». ومالك الخيل يشوف عند كل خدمة «تنحسب حسب الجدول» أو «بعد التأكيد».
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState } from "../functions/src/domain";
import { agreedSchedule, chargeMode, recordDueServices } from "../functions/src/service-schedule";
import { serviceRevenue } from "../functions/src/services";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const day = "2026-11-20", before = day + "T05:59:00Z", after = day + "T06:01:00Z";
function horse(mode: "auto" | "confirm") {
  const s = emptyState();
  s.horses = [{ id: "h", name: "نجمة", status: "boarding", ownerId: "o", entryDate: day, dueDate: day, boardingFee: 0, paymentTiming: "start",
    services: [{ serviceId: "walk", name: "تمشية", billing: "per_use", unit: "session", history: [{ month: "2026-11", price: 125.5 }],
      ...agreedSchedule({ mode, days: [5], time: "09:00" }, before) }] }];
  return s;
}

test("D-012: «حسب الجدول» تنحسب 125.50 بمرور الموعد، و«بعد التأكيد» صفر لين يضغط الموظف «تمت»", () => {
  const auto = horse("auto"), confirm = horse("confirm");
  recordDueServices(auto, after); recordDueServices(confirm, after);
  assert.equal(serviceRevenue(auto.horses[0], "2026-11"), 125.5);
  assert.equal(serviceRevenue(confirm.horses[0], "2026-11"), 0);
  assert.equal(confirm.horses[0].serviceCharges[0].pending, true);
});

test("D-012: مالك الخيل يشوف طريقة كل خدمة بالمرة بنص واضح، والشهرية ما لها طريقة", () => {
  assert.equal(chargeMode(horse("auto").horses[0].services[0]), "schedule");
  assert.equal(chargeMode(horse("confirm").horses[0].services[0]), "confirm");
  assert.equal(chargeMode({ billing: "per_use" }), "confirm", "بالمرة بلا موعد تنحسب لما يسجلها الفريق");
  assert.equal(chargeMode({ billing: "monthly" }), null);
  assert.equal(ar.chargedOnSchedule, "تُحتسب حسب الجدول");
  assert.equal(ar.chargedAfterConfirmation, "تُحتسب بعد التأكيد");
  assert.ok(en.chargedOnSchedule && en.chargedAfterConfirmation);
});
