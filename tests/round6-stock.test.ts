// إسطبلي (الجولة السادسة، الأعطال 27 و28 و50 و68، D-131): صافي الشهر لا يختفي بسبب صرف بلا سعر، ويعود بعد تحديد السعر ولو حُذف الصنف؛ وسطور المخزون تجمع
// المتوفر؛ ومعاينة تصحيح الشراء = المحفوظ؛ وتكلفة خيل لا يأكل الصنف مكتملة.
import { registerHooks } from "node:module";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, MEAL_USE_UNPRICED, STOCK_USE_PRICED, type Actor, type State } from "../functions/src/domain";
import { correctedPurchaseStock } from "../functions/src/purchase-correction";
import { consumeScheduledFeeding } from "../functions/src/feeding-stock";
import { financialSummary, horseFinance, monthMovement } from "../functions/src/finance";
import { operationalFollowUp } from "../functions/src/follow-up";
import { serverMessageKey } from "../functions/src/server-messages";
import { unpricedUse } from "../functions/src/unpriced-use";
import { canDeleteMealType } from "../functions/src/visibility-guards";
import { reportData } from "../src/report-data";
import { UnpricedUse } from "../src/unpriced-use-ui";
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { countStockText, MonthResult } = await import("../src/home-finance");

const DAY = "2026-12-23", MONTH = "2026-12", H = "horse_one";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, id?: string, day = DAY) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "r6t_" + String(++seq).padStart(5, "0"), data }, `${day}T09:00:${String(seq % 60).padStart(2, "0")}Z`);
function stable(): State {
  let s: State = { ...emptyState(), owners: [{ id: "o", displayName: "فهد" }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "o", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01",
    boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");
  return s;
}
const item = (s: State, name = "شعير", day = DAY) => { const next = run(s, staff, "meal.save", { name, unit: "كيس", minThreshold: 1 }, undefined, day); return [next, next.mealTypes.at(-1)!.id] as const; };
const count = (s: State, id: string, actualQuantity: number, extra: any = {}, a = admin, day = DAY) => run(s, a, "stock.reconcile", { actualQuantity, reason: "جرد", activate: true, ...extra }, id, day);
const use = (s: State, id: string, amount: number, day = DAY) => run(s, staff, "stock.move", { type: "remove", amount, reason: "صرف" }, id, day);
const buy = (s: State, id: string, amount: number, total: number, day = DAY) => run(s, admin, "stock.purchase", { amount, total, paidAt: day, costPeriod: day.slice(0, 7), method: "cash" }, id, day);
const net = (s: State, month = MONTH) => monthMovement(s, month, financialSummary(s, month, DAY)).net;
/** الحالة التي علقت في التجربة: تأكيد 2 بلا سعر، ثم صرفهما، ثم حذف الصنف (كما كان الخادم يقبله). */
function stuck() {
  let [s, id] = item(stable());
  s = use(count(s, id, 2), id, 2);
  return { s: { ...s, mealTypes: s.mealTypes.filter((m) => m.id !== id) } as State, id, before: s };
}

test("68: «تأكيد المتوفر» بسعر: ما يُصرف منه له قيمة، والصافي لا يختفي (3,100 − 2 × 15 = 3,070.00)", () => {
  for (const actor of [admin, staff]) {
    let [s, id] = item(stable());
    s = count(s, id, 2, { costMode: "price", unitPrice: 15 }, actor);
    assert.equal(s.mealTypes[0].pricePerUnit, 15);
    assert.equal(financialSummary(s, MONTH, DAY).stockValue, 30);
    s = use(s, id, 2);
    assert.equal(net(s), 3070);
    // شراء بعده: دفعة بسعرها، وما سُعّر يبقى مسعّرًا (كان يُستعاد من السجل بلا سعر).
    s = use(buy(s, id, 10, 200), id, 1);
    assert.equal(net(s), 3050);
    assert.deepEqual(unpricedUse(s), []);
    s = use(s, id, 9);
    assert.equal(run(s, staff, "meal.delete", {}, id).mealTypes[0].archived, true);
    assert.equal(net(run(s, staff, "meal.delete", {}, id)), 2870);
  }
  // «بدون تكلفة» (هدية): الصافي مكتمل بلا خصم.
  let [s, id] = item(stable());
  s = use(count(s, id, 2, { costMode: "none" }), id, 2);
  assert.equal(net(s), 3100);
});
test("68: الصرف التلقائي من كمية أُكدت بسعر له قيمة، وزيادة الكمية يدويًا لصنف لم يُشترَ تأخذ سعرها", () => {
  let [s, id] = item(stable());
  s = run(count(s, id, 5, { costMode: "price", unitPrice: 12.5 }), staff, "stock.move", { type: "add", amount: 1, reason: "زيادة", costMode: "last" }, id);
  s.horses[0].feeding = [{ mealTypeId: id, quantity: 1, frequency: "daily" }]; delete s.horses[0].feedingHistory;
  s = consumeScheduledFeeding(s, "2026-12-26", "2026-12-27T01:00:00Z");
  assert.deepEqual([financialSummary(s, MONTH, "2026-12-27").consumption.feed, net(s)], [37.5, 3062.5]);
  let [t, other] = item(stable(), "نشارة");
  t = use(run(t, staff, "stock.move", { type: "add", amount: 3, reason: "زيادة", costMode: "price", unitPrice: 7 }, other), other, 1);
  assert.equal(net(t), 3093);
});
test("68: صنف صُرف منه بلا سعر لا يُحذف: الخادم والزر، ثم يُسعَّر ويُحذف والصافي كامل", () => {
  const { before, id } = stuck();
  assert.equal(net(before), null);
  assert.throws(() => run(before, staff, "meal.delete", {}, id), new RegExp(MEAL_USE_UNPRICED.slice(0, 30)));
  assert.equal(canDeleteMealType(before, id), false);
  assert.ok(serverMessageKey(MEAL_USE_UNPRICED) && serverMessageKey(STOCK_USE_PRICED));
  const priced = run(before, admin, "stock.value", { consumed: true, expectedQuantity: 2, unitPrice: 15, reason: "فاتورة" }, id);
  assert.equal(net(priced), 3070);
  assert.equal(canDeleteMealType(priced, id), true);
  assert.equal(net(run(priced, staff, "meal.delete", {}, id)), 3070);
});
test("68: بيانات علقت من قبل: الصنف محذوف، والسعر يُحدَّد باسمه فيعود الصافي وقيمة المخزون؛ لمالك الإسطبل ونائبه وحدهما (P-055)", () => {
  const { s, id } = stuck();
  assert.deepEqual(unpricedUse(s).map((x) => [x.name, x.quantity, x.unit, x.deleted]), [["شعير", 2, "كيس", true]]);
  const data = { consumed: true, expectedQuantity: 2, unitPrice: 15, reason: "فاتورة" };
  assert.throws(() => run(s, staff, "stock.value", data, id), /لمالك الإسطبل فقط/);
  assert.throws(() => run(s, admin, "stock.value", { ...data, expectedQuantity: 3 }, id), /تغيرت الكمية/);
  assert.throws(() => run(s, admin, "stock.value", { ...data, unitPrice: 0 }, id), /سعر الوحدة/);
  assert.throws(() => run(s, admin, "stock.value", data, "missing_item"), new RegExp(STOCK_USE_PRICED.slice(0, 20)));
  const fixed = run(s, admin, "stock.value", data, id), f = financialSummary(fixed, MONTH, DAY);
  assert.deepEqual([net(fixed), f.consumption.manual, f.openingStockValue, f.stockValue], [3070, 30, 0, 0]);
  assert.throws(() => run(fixed, admin, "stock.value", data, id), new RegExp(STOCK_USE_PRICED.slice(0, 20)));
});
test("68: صرف من مخزون بلا سعر ومعه دفعة مسعّرة: يُسعَّر ما لا سعر له وحده، وإلغاء الوجبة بعده يعيد الكمية بقيمتها", () => {
  let [s, id] = item(stable());
  s = count(s, id, 2);                    // 2 بلا سعر
  s = buy(s, id, 4, 40);                  // 4 × 10
  s.horses[0].feeding = [{ mealTypeId: id, quantity: 3, frequency: "daily" }]; delete s.horses[0].feedingHistory;
  s = consumeScheduledFeeding(s, "2026-12-24", "2026-12-25T01:00:00Z");
  assert.equal(net(s), null);
  assert.equal(unpricedUse(s)[0].quantity, 2);
  s = run(s, admin, "stock.value", { consumed: true, expectedQuantity: 2, unitPrice: 8, reason: "فاتورة" }, id, "2026-12-25");
  // 2 × 8 + 1 × 10 = 26.00.
  assert.equal(net(s), 3074);
  s = run(s, admin, "feeding.skip", { date: "2026-12-24", mealTypeId: id, reason: "لم تُصرف" }, H, "2026-12-25");
  assert.deepEqual([net(s), s.mealTypes[0].currentStock], [3100, 6]);
});
test("68: الشهر المقفل لا يتغير، والمفتوح وحده يُسعَّر (مطابقة ثلاثة أشهر)", () => {
  let [s, id] = item(stable(), "شعير", "2026-12-05");
  s = count(s, id, 6, {}, admin, "2026-12-05");
  s = use(s, id, 1, "2026-12-06");
  const sync = (x: State, through: string) => { for (let i = 0; i < 20; i++) x = consumeScheduledFeeding(x, through, through + "T22:00:00Z"); return x; };
  s = use(sync(s, "2027-01-09"), id, 2, "2027-01-10");
  s = use(sync(s, "2027-02-09"), id, 3, "2027-02-10");
  s = run(s, admin, "finance.rollover", {}, undefined, "2027-02-10");   // ديسمبر ويناير مقفلان بصرف غير مسعّر
  const december = structuredClone(s.financialPeriods.find((p) => p.id === MONTH && p.closed)?.summary);
  const january = structuredClone(s.financialPeriods.find((p) => p.id === "2027-01")?.summary);
  assert.ok(december && january);
  assert.equal(unpricedUse(s)[0].quantity, 3);
  s = run(s, admin, "stock.value", { consumed: true, expectedQuantity: 3, unitPrice: 10, reason: "فاتورة" }, id, "2027-02-11");
  assert.deepEqual(s.financialPeriods.find((p) => p.id === MONTH)!.summary, december);
  assert.deepEqual(s.financialPeriods.find((p) => p.id === "2027-01")!.summary, january);
  assert.equal(monthMovement(s, "2027-02", financialSummary(s, "2027-02", "2027-02-11")).net, 3070);
});
test("68: الرسالة تذكر الصنف وتفتح مكان السعر، و«بيانات تحتاج مراجعة» تذكره لمالك الإسطبل لا للموظف", () => {
  const { s } = stuck();
  const home = text(renderToStaticMarkup(createElement(MonthResult, { state: s, month: MONTH, onReports: () => {}, onUnpriced: () => {} })));
  assert.match(home, /لا يُحسب صافي الشهر قبل تحديد سعر ما صُرف من: شعير\. تحديد السعر/);
  const codes = (role: string) => operationalFollowUp(s, DAY, role).observations.filter((o) => o.code === "stock_use_unpriced").map((o) => o.name);
  assert.deepEqual([codes("admin"), codes("employee")], [["شعير"], []]);
  const box = (onPrice?: () => void) => text(renderToStaticMarkup(createElement(UnpricedUse, { state: s, onPrice })));
  assert.match(box(() => {}), /شعير \( ?صنف محذوف ?\) · 2 كيس تحديد السعر/);
  assert.match(box(), /يحدد السعر مالك الإسطبل أو نائبه/); assert.doesNotMatch(box(), /تحديد السعر/);
});
test("27: نشارة: 970 − 177.50 + 32.50 = 825 والسطور تجمعه، و«تأكيد المتوفر» على رصيد موجود لا يتكرر", () => {
  let [s, id] = item(stable(), "نشارة");
  s = buy(s, id, 97, 970);                                  // 10 للوحدة
  s = use(s, id, 17.75);                                    // −177.50 ← 792.50
  s = count(s, id, 76.5);                                   // أول تأكيد: −2.75 = −27.50 ← 765.00
  s = count(s, id, 82.5, { costMode: "last" });             // +6 = +60.00 ← 825.00؛ صافي فرق الجرد +32.50
  const f = financialSummary(s, MONTH, DAY), c = f.consumption;
  assert.deepEqual([f.openingStockValue, f.invoicePurchases, c.manual, c.countDifference, f.stockValue], [0, 970, 177.5, -32.5, 825]);
  assert.deepEqual(f.stockAdjustments, []);
  assert.equal(f.openingStockValue! + f.invoicePurchases - c.manual - c.countDifference + (f.stockAdjustments as { value: number }[]).reduce((n, x) => n + x.value, 0), f.stockValue);
  assert.ok(!reportData(s, MONTH).lines.some(([label]) => /تأكيد المتوفر/.test(label)));
  // إدخال أول رصيد ليس فرق جرد: سطره يبقى لتجمع السطور المتوفر.
  let [t, other] = item(stable());
  t = count(t, other, 4, { costMode: "price", unitPrice: 5 });
  assert.deepEqual(financialSummary(t, MONTH, DAY).stockAdjustments, [{ key: "activateStock", value: 20 }]);
  assert.deepEqual([countStockText(25), countStockText(-32.5), countStockText(0)].map((x) => x.replace(/[⁦-⁩]/g, "")), ["−25.00", "+32.50", "0.00"]);
});
test("28: تصحيح شراء 20 إلى 18 والمتوفر 97: المعاينة 95 والمحفوظ 95؛ وبعد جرد فعلي لا يتغير المتوفر", () => {
  let [s, id] = item(stable());
  s = buy(buy(s, id, 77, 770), id, 20, 200);
  const purchase = s.inventoryTransactions.at(-1)!, correct = (x: State, amount: number, expectedCorrectionId = purchase.id) => run(x, admin, "stock.purchase.correct", { amount, total: 180, reason: "خطأ", expectedCorrectionId }, purchase.id);
  assert.equal(correctedPurchaseStock(s, purchase, 18).balance, 95);
  const fixed = correct(s, 18);
  assert.equal(fixed.mealTypes[0].currentStock, 95);
  // تصحيح التصحيح: من 18 إلى 19 = 96.
  const again = fixed.inventoryTransactions.find((t) => t.id === purchase.id)!;
  assert.equal(correctedPurchaseStock(fixed, again, 19).balance, 96);
  assert.equal(run(fixed, admin, "stock.purchase.correct", { amount: 19, total: 190, reason: "خطأ", expectedCorrectionId: again.latestCorrectionId }, purchase.id).mealTypes[0].currentStock, 96);
  const counted = count(s, id, 97);
  assert.equal(correctedPurchaseStock(counted, purchase, 18).balance, 97);
  assert.equal(correct(counted, 22).mealTypes[0].currentStock, 97);
});
test("50: الإسطبل اشترى برسيمًا لا يأكله برق: تكلفة برق مكتملة، ولا «راجع برسيم» في المتابعة", () => {
  let [s, id] = item(stable(), "برسيم");
  let feed: string; [s, feed] = item(s, "شعير");
  s = buy(buy(s, id, 10, 200, "2026-12-20"), feed, 10, 150, "2026-12-20");
  s = count(s, feed, 10, {}, admin, "2026-12-20");
  const plan = [{ mealTypeId: feed, quantity: 1, frequency: "daily" }];
  Object.assign(s.horses[0], { feeding: plan, feedingHistory: [{ from: "0000-00-00", feeding: [] }, { from: "2026-12-21", feeding: plan }] });
  s = consumeScheduledFeeding(s, "2026-12-22", DAY + "T01:00:00Z");
  assert.deepEqual(horseFinance(s, s.horses[0], MONTH).missing, []);
  assert.deepEqual(operationalFollowUp(s, DAY).observations.filter((o) => o.code === "horse_cost_incomplete"), []);
});
