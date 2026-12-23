// إسطبلي (الجولة ٣٠، م٧-١، قرار أمجد ٢ ديسمبر، approved-decisions.md:132): إيقاف خدمة شهرية لخيل مؤقتًا.
// مالك الإسطبل يختار «تبقى الرسوم كاملة» (الافتراضي) أو «تُخصم أيام الإيقاف». الخصم بنسبة أيام الإيقاف من أيام الشهر،
// مقرّبًا إلى الهللة: 600 ر.س و10 أيام من 30 → 400.00. والاختيار يظهر لمالك الخيل في كشفه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { serviceRevenue } from "../functions/src/services";
import { recordDueServices } from "../functions/src/service-schedule";
import {
  PAUSE_DATES_INVALID, PAUSE_NOT_MONTHLY, PAUSE_OVERLAP, PAUSE_PAID_MONTH, PAUSE_PAST_MONTH, PAUSE_RULE_MISSING,
  monthlyServiceCents, pauseInMonth,
} from "../functions/src/service-pause";
import { needs } from "../functions/src/operate-needs";
import { serverMessageKey, serverMessage } from "../functions/src/server-messages";
import { servicePauseText } from "../src/account-labels";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const staffer: Actor = { uid: "st", role: "employee", displayName: "موظف" };
const at = (day: string) => day + "T09:00:00Z";
let seq = 0;

/** «برق» من أكتوبر، رسوم الإيواء 1,000 آخر الشهر، ومشترك في «المسبح» الشهري بسعر 600 من أكتوبر. «تمشية» حسب عدد المرات. */
function stable(extra: Record<string, unknown> = {}): State {
  const s = emptyState();
  s.owners = [{ id: "saad", displayName: "سعد" }];
  (s as any).services = [
    { id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 600, unit: "" },
    { id: "walk", kind: "horse", name: "تمشية", billing: "per_use", price: 50, unit: "time" },
  ];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 1000, policy: "full_month" }],
    services: [
      { serviceId: "pool", name: "المسبح", billing: "monthly", unit: "", history: [{ month: "2026-10", price: 600 }] },
      { serviceId: "walk", name: "تمشية", billing: "per_use", unit: "time", history: [{ month: "2026-10", price: 50 }] },
    ], ...extra }];
  return s;
}
const barq = (s: State) => s.horses.find((x) => x.id === "barq")!;
const pause = (s: State, data: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.service.pause", id: "barq", requestId: "r30_m71_" + ++seq, data: { serviceId: "pool", reason: "إصابة", ...data } }, at(day));
const pool = (s: State, month: string, day: string) => horseAccount(s, barq(s), day, "2027-03-31").items
  .find((x) => x.id === `service_pool_${month}`)!;

test("م٧-١: «تُخصم أيام الإيقاف»: 600 ر.س و10 أيام من نوفمبر (30) → 400.00، و«تبقى الرسوم كاملة» → 600", () => {
  const deduct = pause(stable(), { from: "2026-11-11", to: "2026-11-20", feeRule: "deduct" }, "2026-11-05");
  assert.equal(pool(deduct, "2026-11", "2026-11-05").amount, 400);
  assert.deepEqual(pool(deduct, "2026-11", "2026-11-05").pause, { days: 10, deducted: 10, rule: "deduct" });
  assert.equal(serviceRevenue(barq(deduct), "2026-11"), 400);
  assert.equal(horseFinance(deduct, barq(deduct), "2026-11").serviceExpected, 400);
  assert.equal(pool(deduct, "2026-12", "2026-11-05").amount, 600, "ديسمبر بلا إيقاف");
  const full = pause(stable(), { from: "2026-11-11", to: "2026-11-20", feeRule: "full" }, "2026-11-05");
  assert.equal(pool(full, "2026-11", "2026-11-05").amount, 600);
  assert.deepEqual(pool(full, "2026-11", "2026-11-05").pause, { days: 10, deducted: 0, rule: "full" });
  // الافتراضي في النموذج «تبقى الرسوم كاملة»، والخادم لا يفترض: الاختيار مطلوب.
  assert.throws(() => pause(stable(), { from: "2026-11-11", to: "2026-11-20" }, "2026-11-05"), new RegExp(PAUSE_RULE_MISSING));
});

test("م٧-١: فبراير (28 يومًا) والتقريب إلى الهللة", () => {
  // 900 و7 أيام من فبراير 2027 → 900 × 21 ÷ 28 = 675.00
  const feb = pause(stable(), { from: "2027-02-01", to: "2027-02-07", feeRule: "deduct" }, "2026-11-05");
  assert.equal(monthlyServiceCents(90000, 28, 28, false, 7), 67500);
  assert.equal(pool(feb, "2027-02", "2026-11-05").amount, 450, "600 × 21 ÷ 28");
  // 1,000 و3 أيام من ديسمبر (31) → 1000 × 28 ÷ 31 = 903.2258… → 903.23
  assert.equal(monthlyServiceCents(100000, 31, 31, false, 3), 90323);
  // 600 و1 يوم من ديسمبر → 580.645… → 580.65
  const one = pause(stable(), { from: "2026-12-15", to: "2026-12-15", feeRule: "deduct" }, "2026-11-05");
  assert.equal(pool(one, "2026-12", "2026-11-05").amount, 580.65);
});

test("م٧-١: إيقاف يمتد على شهرين يُخصم من كل شهر بأيامه", () => {
  const s = pause(stable(), { from: "2026-11-21", to: "2026-12-10", feeRule: "deduct" }, "2026-11-05");
  assert.equal(pool(s, "2026-11", "2026-11-05").amount, 400, "10 أيام من 30");
  assert.equal(pool(s, "2026-12", "2026-11-05").amount, 406.45, "600 × 21 ÷ 31 = 406.4516…");
  assert.deepEqual(pool(s, "2026-12", "2026-11-05").pause, { days: 10, deducted: 10, rule: "deduct" });
  assert.equal(pool(s, "2027-01", "2026-11-05").pause, undefined);
});

test("م٧-١: تغيير سعر الخدمة والإيقاف في الشهر نفسه: الخصم من السعر الساري في ذلك الشهر", () => {
  let s = applyCommand(stable(), admin, { action: "horse.services.save", id: "barq", requestId: "r30_m71_price",
    data: { services: [{ serviceId: "pool", price: 900 }, { serviceId: "walk", price: 50 }] } }, at("2026-12-02"));
  s = pause(s, { from: "2026-12-01", to: "2026-12-10", feeRule: "deduct" }, "2026-12-02");
  assert.equal(pool(s, "2026-11", "2026-12-02").amount, 600, "نوفمبر بسعره");
  assert.equal(pool(s, "2026-12", "2026-12-02").amount, 609.68, "900 × 21 ÷ 31 = 609.677…");
});

test("م٧-١: «بعدد أيام الإقامة» مع دخول في منتصف الشهر: تُطرح أيام الإيقاف من أيام الإقامة", () => {
  const s = stable({ entryDate: "2026-11-11", dueDate: "2026-11-11", billingPolicy: "per_day",
    boardingHistory: [{ month: "0000-00", fee: 1000, policy: "per_day" }] });
  barq(s).services[0].history = [{ month: "2026-11", price: 600 }];
  const next = pause(s, { from: "2026-11-21", to: "2026-11-25", feeRule: "deduct" }, "2026-11-12");
  // إقامة 20 يومًا، منها 5 موقوفة → 600 × 15 ÷ 30 = 300
  assert.equal(pool(next, "2026-11", "2026-11-12").amount, 300);
  assert.deepEqual(pauseInMonth(barq(next).services[0], barq(next), "2026-11"), { days: 5, deducted: 5 });
});

test("م٧-١: القيود: شهر سابق، وتداخل، وخدمة حسب عدد المرات، وتاريخ غير صحيح، والموظف كذلك يوقف (D-128، P-022)", () => {
  const s = pause(stable(), { from: "2026-12-01", to: "2026-12-10", feeRule: "full" }, "2026-12-02");
  assert.throws(() => pause(stable(), { from: "2026-11-25", to: "2026-12-05", feeRule: "full" }, "2026-12-02"), new RegExp(PAUSE_PAST_MONTH));
  assert.throws(() => pause(s, { from: "2026-12-10", to: "2026-12-12", feeRule: "full" }, "2026-12-02"), new RegExp(PAUSE_OVERLAP));
  assert.throws(() => pause(stable(), { serviceId: "walk", from: "2026-12-10", to: "2026-12-12", feeRule: "full" }, "2026-12-02"), new RegExp(PAUSE_NOT_MONTHLY));
  for (const [from, to] of [["2026-12-10", "2026-12-09"], ["2026-12-10", "2028-01-01"], ["2026-02-30", "2026-03-01"]])
    assert.throws(() => pause(stable(), { from, to, feeRule: "full" }, "2026-12-02"), new RegExp(PAUSE_DATES_INVALID), from + " " + to);
  assert.throws(() => pause(stable(), { from: "2026-12-10", to: "2026-12-12", feeRule: "full" }, "2026-12-02", { ...staffer, role: "owner" }), /للإدارة والموظف فقط/);
  assert.equal(pause(stable(), { from: "2026-12-10", to: "2026-12-12", feeRule: "full" }, "2026-12-02", staffer).horses[0].services[0].pauses.length, 1);
  assert.throws(() => pause(stable(), { from: "2026-12-10", to: "2026-12-12", feeRule: "full", reason: "" }, "2026-12-02"), /سبب الإيقاف/);
});

test("م٧-١: «تُخصم أيام الإيقاف» مرفوض لشهر سُدّد من رسوم خدمته شيء (لا يتغير مبلغ مسدد)، و«تبقى كاملة» مقبول", () => {
  let s = stable();
  // سداد المتأخر حتى ديسمبر: الإيواء والمسبح لأكتوبر ونوفمبر وديسمبر (3 × 1,600).
  s = applyCommand(s, admin, { action: "income.pay", id: "barq", requestId: "r30_m71_pay", data: { paymentType: "arrears",
    periods: ["2026-10", "2026-11", "2026-12"], amount: 4800, paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, barq(s)) } }, at("2026-12-02"));
  assert.ok(pool(s, "2026-12", "2026-12-02").paid > 0);
  assert.throws(() => pause(s, { from: "2026-12-10", to: "2026-12-20", feeRule: "deduct" }, "2026-12-02"), new RegExp(PAUSE_PAID_MONTH));
  const full = pause(s, { from: "2026-12-10", to: "2026-12-20", feeRule: "full" }, "2026-12-02");
  assert.equal(pool(full, "2026-12", "2026-12-02").amount, 600);
  // يناير لم يُسدَّد منه شيء: الخصم فيه مقبول.
  assert.equal(pool(pause(s, { from: "2027-01-01", to: "2027-01-31", feeRule: "deduct" }, "2026-12-02"), "2027-01", "2026-12-02").amount, 0);
});

test("م٧-١: إنهاء الإيقاف: لم يبدأ → يُحذف، بدأ → ينتهي أمس", () => {
  let s = pause(stable(), { from: "2026-12-01", to: "2026-12-20", feeRule: "deduct" }, "2026-12-02");
  const id = barq(s).services[0].pauses[0].id;
  s = applyCommand(s, admin, { action: "horse.service.resume", id: "barq", requestId: "r30_m71_end", data: { serviceId: "pool", pauseId: id } }, at("2026-12-05"));
  assert.deepEqual(barq(s).services[0].pauses.map((p: Row) => [p.from, p.to]), [["2026-12-01", "2026-12-04"]]);
  assert.equal(pool(s, "2026-12", "2026-12-05").amount, 522.58, "4 أيام: 600 × 27 ÷ 31 = 522.58");
  let f = pause(stable(), { from: "2027-01-05", to: "2027-01-10", feeRule: "full" }, "2026-12-02");
  f = applyCommand(f, admin, { action: "horse.service.resume", id: "barq", requestId: "r30_m71_end2",
    data: { serviceId: "pool", pauseId: barq(f).services[0].pauses[0].id } }, at("2026-12-02"));
  assert.deepEqual(barq(f).services[0].pauses, []);
  assert.throws(() => applyCommand(f, admin, { action: "horse.service.resume", id: "barq", requestId: "r30_m71_end3",
    data: { serviceId: "pool", pauseId: "x" } }, at("2026-12-02")), /الإيقاف غير موجود/);
});

test("م٧-١: لا تُسجَّل مواعيد الخدمة المجدولة في أيام الإيقاف", () => {
  let s = stable();
  Object.assign(barq(s).services[0], { schedule: { mode: "auto", days: [0, 1, 2, 3, 4, 5, 6], time: "08:00" }, nextServiceDay: "2026-12-01" });
  s = pause(s, { from: "2026-12-03", to: "2026-12-05", feeRule: "full" }, "2026-12-01");
  recordDueServices(s, "2026-12-07T12:00:00+03:00");
  const days = (barq(s).serviceCharges || []).filter((c: Row) => c.serviceId === "pool").map((c: Row) => c.scheduledFor);
  assert.deepEqual(days, ["2026-12-01", "2026-12-02", "2026-12-06", "2026-12-07"]);
});

test("م٧-١: الكشف يعرض الإيقاف لمالك الخيل بالعربية والإنجليزية، والأمر مسجّل في القوائم المغلقة ورسائله مترجمة", () => {
  assert.equal(servicePauseText({ days: 10, deducted: 10, rule: "deduct" }, "ar"), "أيام الإيقاف: 10 · تُخصم أيام الإيقاف");
  assert.equal(servicePauseText({ days: 10, deducted: 0, rule: "full" }, "ar"), "أيام الإيقاف: 10 · تبقى الرسوم كاملة");
  assert.equal(servicePauseText({ days: 10, deducted: 4, rule: "mixed" }, "ar"), "أيام الإيقاف: 10 · خُصم منها 4");
  assert.equal(servicePauseText({ days: 10, deducted: 10, rule: "deduct" }, "en"), "Paused days: 10 · Paused days deducted");
  assert.equal(servicePauseText({ days: 1, deducted: 0, rule: "full" }, "en"), "Paused days: 1 · Full fee stays");
  for (const action of ["horse.service.pause", "horse.service.resume"]) {
    // في قائمة الأوامر المالية: تقرأ الأساس كاملًا (الأشهر المقفلة والدفعات) داخل المعاملة.
    for (const name of ["horses", "income", "financialPeriods", "settings"] as const) assert.ok(needs[action]?.includes(name), action + " " + name);
  }
  for (const msg of [PAUSE_DATES_INVALID, PAUSE_PAST_MONTH, PAUSE_OVERLAP, PAUSE_NOT_MONTHLY, PAUSE_RULE_MISSING, PAUSE_PAID_MONTH]) {
    const key = serverMessageKey(msg);
    assert.ok(key, msg);
    assert.ok(!/[؀-ۿ]/.test(serverMessage(key!, "en")!), msg);
  }
});
