// إسطبلي (الجولة ٣١، المراجعة المستقلة): التحقق بالاختبار من ملاحظات Codex على الإصلاح الخامس (dl/r31e-codex-review.md، f667c2a..39cb191).
// الفاشل = ملاحظة مؤكدة (هدف للمنفّذ)، والناجح = مرفوضة أو خارج الجولة. Cx٥-٤ مكرر (د٥-ع١) فلا اختبار له هنا.
// القسم في dl/r31-review.md: «تحقق ملاحظات Codex، الدورة الخامسة». الأرقام في سطور [r31-cx5].
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { agreedSchedule } from "../functions/src/service-schedule";
import { billingPreview, closedMonthsCharge } from "../src/billing-start";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const at = (day: string) => day + "T09:00:00Z";
const H = "cx5_horse";
const seen = (label: string, value: unknown) => console.log(`[r31-cx5] ${label}: ${JSON.stringify(value)}`);
const stable = (extra: Partial<State> = {}) => Object.assign(emptyState(), {
  owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] }, extra) as State;
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-12-01",
  dueDate: "2026-12-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin, requestId = H) =>
  applyCommand(s, actor, { action: "horse.save", requestId, data: horseData(data) }, at(day));
const horse = (s: State) => s.horses.find((x) => x.id === H)!;
let seq = 0;
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, openingBalance: _o, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "cx5_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
const rollover = (s: State, day: string) => applyCommand(s, admin, { action: "finance.rollover", requestId: "cx5_roll_" + ++seq }, at(day));
const tryRun = (fn: () => State) => { try { return { state: fn(), error: "" }; } catch (e) { return { state: undefined, error: (e as Error).message }; } };
/** كل ما يطالب به كشف مالك حتى نهاية الشهر (حلّ موعده أو لم يحل). */
const ownerClaim = (s: State, ownerId: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => n + horseAccount(s, h, day, day.slice(0, 7) + "-31").items.reduce((m, i) => m + i.remaining, 0), 0) * 100) / 100;

test("Cx٥-١ (خارج الجولة، فاشل عمدًا): إنشاء مصروف بمعرّف مصروف شراء قائم يستبدله", () => {
  let s = add(stable(), { boardingFee: 0 }, "2026-12-01");
  s = applyCommand(s, admin, { action: "meal.save", requestId: "cx5_feed", data: { name: "شعير", unit: "كيس", itemKind: "feed", minThreshold: 2,
    feedingUnit: "كجم", feedingUnitsPerPurchaseUnit: 40 } }, at("2026-12-01"));
  const r0 = tryRun(() => applyCommand(s, admin, { action: "stock.purchase", id: "cx5_feed", requestId: "cx5_buy", data: { amount: 10, total: 300,
    paidAt: "2026-12-02", method: "cash" } }, at("2026-12-02")));
  assert.ok(r0.state, "الشراء: " + r0.error);
  s = r0.state!;
  const before = s.expenses.find((e) => e.id === "cx5_buy_purchase");
  const r = tryRun(() => applyCommand(s, employee, { action: "expense.save", requestId: "cx5_buy_purchase", data: { name: "بيطري", cost: 300,
    frequency: "once", allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-03" } }, at("2026-12-03")));
  const after = r.state?.expenses.find((e) => e.id === "cx5_buy_purchase");
  seen("Cx٥-١ [قبل، مقبول؟، بعد، مطالبة فهد قبل/بعد]", [before?.name, r.error || "قُبل", after?.name, ownerClaim(s, "fahad", "2026-12-03"),
    r.state && ownerClaim(r.state, "fahad", "2026-12-03")]);
  assert.ok(r.error || after?.name === before?.name, "الإنشاء لا يستبدل مصروفًا قائمًا");
});

test("Cx٥-٢ (مؤكد، يحتاج حكمًا): الموظف يغيّر مالك الخيل فينقل مطالبات لم يحل موعدها: إيواء ديسمبر 600 ومصروف 300", () => {
  let s = add(stable(), {}, "2026-12-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "cx5_vet", data: { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected",
    horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-05" } }, at("2026-12-05"));
  const r = tryRun(() => edit(s, { ownerId: "saad" }, "2026-12-10", employee));
  seen("Cx٥-٢ [فهد قبل، سعد قبل، مقبول؟، فهد بعد، سعد بعد]", [ownerClaim(s, "fahad", "2026-12-10"), ownerClaim(s, "saad", "2026-12-10"),
    r.error || "قُبل", r.state && ownerClaim(r.state, "fahad", "2026-12-10"), r.state && ownerClaim(r.state, "saad", "2026-12-10")]);
  assert.ok(r.error, "الموظف لا ينقل مطالبات مسجلة من مالك إلى آخر («التصحيح للمدير ونائبه»)");
});

/** خيل بخدمة «تمشية» حسب عدد المرات 50 بتأكيد، يوم الجمعة 09:00، و«آخر كل شهر». */
function scheduled() {
  let s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0 }, "2026-12-01");
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية", billing: "per_use", unit: "session", history: [{ month: "2026-12", price: 50 }],
    ...agreedSchedule({ mode: "confirm", days: [5], time: "09:00" }, "2026-12-03T05:00:00Z") }];
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "cx5_touch", data: { ...horseData({ entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0 }), notes: "x" } }, "2026-12-04T08:00:00Z");
  const rec = () => ((horse(s).serviceCharges || []) as Row[]).find((r) => r.source === "scheduled")!;
  s = applyCommand(s, employee, { action: "service.performance", id: H, requestId: "cx5_done", data: { chargeId: rec().id, decision: "done", quantity: 1, version: rec().version } }, "2026-12-04T10:00:00Z");
  return { s, rec: () => ((horse(s).serviceCharges || []) as Row[]).find((r) => r.source === "scheduled")! };
}

test("Cx٥-٣ (مؤكد، يحتاج حكمًا): الموظف يصحح «تمت» إلى «لم تتم» على خدمة لم يحل موعدها فيسقط 50", () => {
  const { s, rec } = scheduled();
  const r = tryRun(() => applyCommand(s, employee, { action: "service.performance", id: H, requestId: "cx5_skip",
    data: { chargeId: rec().id, decision: "skip", reason: "لم تتم", version: rec().version } }, "2026-12-10T09:00:00Z"));
  seen("Cx٥-٣ [المسجل قبل، مقبول؟، بعد]", [rec().amount, r.error || "قُبل", r.state && ((r.state.horses[0].serviceCharges || []) as Row[]).find((x) => x.source === "scheduled")?.amount]);
  assert.ok(r.error, "تصحيح قرار مسجل من الموظف لمالك الإسطبل ونائبه، ولو لم يحل موعد البند");
});

test("Cx٥-٥ (مؤكد): الموظف يغيّر رسوم يناير لخيل في تقرير نوفمبر المقفل: المعاينة 600 «أشهر سابقة» والحفظ صفر", () => {
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
  s = rollover(s, "2026-12-02");
  const view = visibleState(s, employee);
  const preview = closedMonthsCharge(view, { ...horse(view), boardingFee: 650, feeFromMonth: "2027-01" }, "2026-12-03");
  const saved = edit(s, { boardingFee: 650, feeFromMonth: "2027-01" }, "2026-12-03", employee);
  const recognized = ((horse(saved).priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  seen("Cx٥-٥ [المعاينة، المثبت]", [preview, recognized]);
  assert.equal(preview?.amount ?? 0, recognized, "المعاينة = الحفظ");
});

test("Cx٥-٦ (مؤكد): معاينة الشهر الواحد تذكر رسم يناير 900 لديسمبر، والكشف 600", () => {
  const s = add(stable(), {}, "2026-12-01");
  const lines = billingPreview(s, { ...horse(s), boardingFee: 900, feeFromMonth: "2027-01" }, "2026-12-10")!.lines.join(" ");
  const saved = edit(s, { boardingFee: 900, feeFromMonth: "2027-01" }, "2026-12-10");
  const dec = horseAccount(saved, horse(saved), "2026-12-10", "2026-12-31").items.find((x) => x.kind === "boarding")!.amount;
  seen("Cx٥-٦ [المعاينة، إيواء ديسمبر]", [lines, dec]);
  assert.equal(dec, 600);
  assert.ok(!lines.includes("900"), "المعاينة لا تذكر رسمًا لم يسرِ بعد لشهر ديسمبر");
});
