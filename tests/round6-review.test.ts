// إسطبلي (مراجعة الجولة السادسة، D-131): أعطال أكدتها المراجعة العدائية بالأرقام على الدوال الحقيقية، كل واحد باسمه ورقمه في القائمة.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, ALL_OWNERS, horseAccount } from "../functions/src/accounts";
import { dayServices, recordDueServices } from "../functions/src/service-schedule";
import { consumeScheduledFeeding } from "../functions/src/feeding-stock";
import { financialSummary, monthMovement } from "../functions/src/finance";
import { operationalFollowUp } from "../functions/src/follow-up";
import { unpricedUse } from "../functions/src/unpriced-use";
import { HorseAccount, statementExportOwner, statementHorses } from "../src/account-ui";
import { collectionStatements, horseStatement, ownerMonthTotals } from "../src/owner-statement";
import { termsDraftAfterSave } from "../src/app-rules";
import { deliverFile } from "../src/save-file";
import { statementRows } from "../src/statement-export";
import { holdsScreen, savesTo } from "../src/session-hold";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";

const DAY = "2026-12-23", H = "horse_one";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, id?: string, at = DAY) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "r6v_" + String(++seq).padStart(5, "0"), data },
  at.length > 10 ? at : `${at}T09:${String(Math.floor(seq / 60) % 60).padStart(2, "0")}:${String(seq % 60).padStart(2, "0")}Z`);
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
function stable(extra: any = {}): State {
  const day = extra.entryDate || "2026-12-01", s: State = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] as any };
  return applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: 3000,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [], ...extra } }, day + "T06:00:00Z");
}
const paying = (amount: number, day: string) => ({ paymentType: "partial", periods: [], amount, paidAt: day, method: "cash" });
const pay = (s: State, amount: number, day = DAY, extra: any = {}) => run(s, admin, "income.pay", { ...paying(amount, day), expectedRevision: accountRevision(s, horse(s)), ...extra }, H, day);
const correct = (s: State, amount: number, day: string, on = DAY) => run(s, admin, "income.correct", { ...paying(amount, day), method: "bank", reason: "طريقة الدفع", expectedRevision: accountRevision(s, horse(s)) }, s.income.at(-1)!.id, on);
const transfer = (s: State, choice: string | undefined, day: string) => { const h = horse(s); return run(s, admin, "horse.save", { name: h.name, ownerId: "saad", status: h.status, entryDate: h.entryDate, dueDate: h.dueDate,
  boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ...(choice ? { ownerTransfer: choice } : {}) }, H, day); };
const outstanding = (s: State, day = DAY, owner?: string) => horseAccount(s, horse(s), day, undefined, owner).outstanding;
const F = (s: State, month = "2026-12", day = DAY): any => financialSummary(s, month, day);
const net = (s: State, month = "2026-12", day = DAY) => monthMovement(s, month, F(s, month, day)).net;
const item = (s: State, day = "2026-12-05") => { const next = run(s, staff, "meal.save", { name: "شعير", unit: "كيس", minThreshold: 1 }, undefined, day); return [next, next.mealTypes.at(-1)!.id] as const; };
const count = (s: State, id: string, actualQuantity: number, day: string, extra: any = {}) => run(s, admin, "stock.reconcile", { actualQuantity, reason: "جرد", activate: true, ...extra }, id, day);
const use = (s: State, id: string, amount: number, day: string) => run(s, staff, "stock.move", { type: "remove", amount, reason: "صرف" }, id, day);
const buy = (s: State, id: string, amount: number, total: number, day: string) => run(s, admin, "stock.purchase", { amount, total, paidAt: day, costPeriod: day.slice(0, 7), method: "cash" }, id, day);
const price = (s: State, id: string, expectedQuantity: number, unitPrice: number, at: string) => run(s, admin, "stock.value", { consumed: true, expectedQuantity, unitPrice, reason: "فاتورة" }, id, at);
/** افتتاحي + مشتريات − مصروف ± فرق = باقي. */
const balanced = (f: any) => assert.equal(Math.round((f.openingStockValue + f.invoicePurchases + f.stockAdjustments.reduce((n: number, x: any) => n + x.value, 0)
  - f.consumption.feed - f.consumption.manual - f.consumption.countDifference) * 100), Math.round(f.stockValue * 100));

test("1: كشف المالك السابق من صفه: مبلغه واسمه وسنداته وتصديره له، لا لمالك الخيل الحالي", () => {
  // فهد عليه 2,000.00 (20 يومًا) من خيل انتقل إلى سعد، وعلى سعد 1,100.00 (11 يومًا).
  const s = transfer(stable({ boardingFee: 3100, billingPolicy: "per_day" }), "keep", "2026-12-21");
  const row = collectionStatements(s, DAY).find((x) => x.previous)!;
  assert.deepEqual([row.ownerKey, row.due], ["fahd", 2000]);
  assert.equal(statementExportOwner(admin, horse(s), row.ownerKey), "fahd");
  assert.equal(statementExportOwner(staff, horse(s), row.ownerKey), "fahd");
  assert.equal(statementExportOwner({ role: "owner", uid: "saad" }, horse(s), row.ownerKey), "saad");
  assert.equal(statementExportOwner(admin, horse(s)), "saad");
  assert.deepEqual(statementHorses(s, horse(s), "fahd").map((h) => h.id), [H]);
  const html = (owner?: string) => text(renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: horse(s), owner, canPay: true, canModify: true, onPay: async () => {}, onExport: () => {} })));
  assert.match(html("fahd"), /برق · فهد · المالك السابق.*2,000\.00/);
  assert.doesNotMatch(html("fahd"), /1,100\.00|سعد/);
  assert.match(html(), /برق · سعد.*1,100\.00/);
  assert.equal(statementRows(s, "fahd", DAY, H).some((r) => r.includes(1100)), false);
  const app = readFileSync("src/App.tsx", "utf8");
  assert.match(app, /collect\(row\.horse, \{ owner: row\.ownerKey \}\)/);
  assert.match(app, /statementExportOwner\(a, accountHorse, accountViewed\)/);
});
test("2: «لا يُسترد شيء» على شهر الخروج يبقى بعد إلغاء السند وتصحيحه (أكتوبر ونوفمبر 6,000.00)", () => {
  let s = pay(stable({ entryDate: "2026-10-01" }), 6000, "2026-11-01");
  s = run(s, admin, "horse.checkout", { exitDate: "2026-11-01", exitReason: "customer_request", prepaidExit: "keep" }, H, "2026-11-01");
  const fixed = correct(s, 6000, "2026-11-01", "2026-11-02");
  assert.deepEqual([outstanding(fixed, "2026-11-02"), fixed.income.at(-1)!.advanceAmount], [0, 0]);
  for (const x of [s, fixed]) assert.equal(outstanding(run(x, admin, "income.void", { reason: "خطأ", expectedRevision: accountRevision(x, horse(x)) }, x.income.at(-1)!.id, "2026-11-02"), "2026-11-02"), 6000);
});
const scheduled = (mode: "auto" | "confirm", days = [0]) => run(stable({ boardingFee: 0 }), admin, "service.save", { kind: "horse", name: "سباحة", billing: "per_use", unit: "session", price: 100, schedule: { mode, days, time: "09:00" } }, undefined, "2026-12-01");
const subscribe = (s: State, at: string) => run(s, staff, "horse.services.save", { services: [{ serviceId: s.services[0].id, price: s.services[0].price }] }, H, at);
test("3: موعد 20/12 ينتظر التأكيد، والنقل 21/12، وتأكيده 22/12: الـ100.00 على المالك القديم. وموعد يوم النقل وما بعده على الجديد", () => {
  for (const choice of ["keep", undefined]) {
    let s = subscribe(scheduled("confirm", [0, 1]), "2026-12-19");   // الأحد 20/12 والاثنين 21/12
    recordDueServices(s, "2026-12-20T20:00:00Z");
    s = transfer(s, choice, "2026-12-21T05:00:00Z");
    recordDueServices(s, "2026-12-21T20:00:00Z");
    for (const c of [...horse(s).serviceCharges]) s = run(s, staff, "service.performance", { chargeId: c.id, version: 0, decision: "done" }, H, "2026-12-22");
    assert.deepEqual([outstanding(s, DAY, "fahd"), outstanding(s), outstanding(s, DAY, ALL_OWNERS)], [100, 100, 200], String(choice));
    assert.equal(JSON.stringify(horse(s)).includes("فهد"), false);
  }
  // «ينتقل»: اختيار صريح، فالمعلّق مع الخيل.
  let s = subscribe(scheduled("confirm"), "2026-12-19");
  recordDueServices(s, "2026-12-20T20:00:00Z");
  s = transfer(s, "move", "2026-12-21");
  s = run(s, staff, "service.performance", { chargeId: horse(s).serviceCharges[0].id, version: 0, decision: "done" }, H, "2026-12-22");
  assert.deepEqual([outstanding(s, DAY, "fahd"), outstanding(s)], [0, 100]);
});
test("4: جلسة سُجّلت يدويًا قبل ربط الجدول تغطي موعد اليوم نفسه: 100.00 مرة واحدة، والموعد منفّذ", () => {
  for (const mode of ["auto", "confirm"] as const) {
    let s = scheduled(mode, [3]);
    s = run(s, staff, "service.record", { horseId: H, serviceId: s.services[0].id, quantity: 1, date: DAY, expectedUnitPrice: 100 }, undefined, DAY + "T05:00:00Z");
    const manual = horse(s).serviceCharges[0].id;
    s = subscribe(s, DAY + "T05:30:00Z");
    recordDueServices(s, DAY + "T07:00:00Z");
    const slot = () => dayServices(s, DAY)[0].record;
    assert.deepEqual([slot().pending, slot().amount, slot().coveredBy, outstanding(s)], [false, 0, manual, 100], mode);
    assert.equal(horseAccount(s, horse(s), DAY).items.filter((x) => x.kind === "service").length, 1);
    // «تمت» مرة واحدة لا تضيف، ومرتان: الثانية وحدها.
    const done = (quantity: number) => run(s, admin, "service.performance", { chargeId: slot().id, version: slot().version, decision: "done", quantity, reason: "مراجعة" }, H);
    assert.equal(outstanding(done(1)), 100);
    assert.equal(outstanding(done(2)), 200);
    // إلغاء اليدوي: الموعد ينتظر التأكيد ولا يُحتسب وحده، ثم يُحتسب لما يتأكد.
    s = run(s, admin, "service.record.cancel", { chargeId: manual, reason: "تكرار" }, H);
    assert.deepEqual([slot().pending, outstanding(s)], [true, 0]);
    assert.equal(outstanding(done(1)), 100);
  }
});
test("5: كمية سُعّرت ثم أُعيدت ثم صُرفت مرة ثانية: 16.00 مرة واحدة ولا يُطلب سعرها من جديد", () => {
  let [s, id] = item(stable());
  s = buy(count(s, id, 2, "2026-12-22"), id, 5, 50, "2026-12-22");
  s.horses[0].feeding = [{ mealTypeId: id, quantity: 2, frequency: "daily" }]; delete s.horses[0].feedingHistory;
  s = consumeScheduledFeeding(s, DAY, "2026-12-24T01:00:00Z");
  s = price(s, id, 2, 8, "2026-12-24");
  assert.equal(net(s), 2984);
  s = run(s, admin, "feeding.skip", { date: DAY, mealTypeId: id, reason: "لم تُصرف" }, H, "2026-12-24");
  assert.deepEqual([net(s), F(s).stockValue, s.mealTypes[0].currentStock], [3000, 66, 7]);
  s = use(s, id, 2, "2026-12-24");
  assert.deepEqual([net(s), F(s).stockValue, unpricedUse(s)], [2984, 50, []]);
});
test("6: نقص جرد محفوظ بلا كميته غير المسعّرة: يُسعَّر ما لا سعر له وحده ويبقى المعروف (2 × 8 + 10 = 26.00)", () => {
  let [s, id] = item(stable());
  s = count(buy(count(s, id, 2, "2026-12-05"), id, 1, 10, "2026-12-06"), id, 0, "2026-12-07");
  delete s.inventoryTransactions.at(-1)!.countUnpricedQuantity;
  assert.equal(unpricedUse(s)[0].quantity, 2);
  s = price(s, id, 2, 8, "2026-12-08");
  assert.deepEqual([F(s).consumption.countDifference, net(s)], [26, 2974]);
});
test("7: تصحيح شراء بعد الجرد: ما امتصّه الجرد يطلع في فرق الجرد، والمعادلة تتوازن", () => {
  let [s, id] = item(stable());
  s = buy(s, id, 20, 200, "2026-12-06");
  const bill = s.inventoryTransactions.at(-1)!.id;
  const fix = (x: State, amount: number, total: number) => run(x, admin, "stock.purchase.correct", { amount, total, reason: "فاتورة", expectedCorrectionId: x.inventoryTransactions.find((t) => t.id === bill)!.latestCorrectionId || bill }, bill, "2026-12-08");
  // المجرود 20 والمشترى 22: كيسان ناقصان = 20.00.
  let after = fix(count(s, id, 20, "2026-12-07"), 22, 220);
  assert.deepEqual([F(after).consumption.countDifference, F(after).stockValue, net(after)], [20, 200, 2980]);
  balanced(F(after));
  after = fix(after, 20, 200);
  assert.deepEqual([F(after).consumption.countDifference, net(after)], [0, 3000]);
  // المجرود 17: الفرق كان 30.00، والمشترى الصحيح 18: صار كيسًا واحدًا = 10.00.
  after = fix(count(s, id, 17, "2026-12-07"), 18, 180);
  assert.deepEqual([F(after).consumption.countDifference, F(after).stockValue], [10, 170]);
  balanced(F(after));
});
test("8: السعر لما يُعرض وحده: صرف قبل بداية الحسابات لا يُسعَّر ولا يدخل المبلغ المعتمد (3 × 10 = 30.00)", () => {
  let [s, id] = item(stable());
  s = count(s, id, 10, "2026-12-05"); s.mealTypes[0].autoFeedingThrough = "2026-12-31";
  s = use(use(s, id, 2, "2026-12-10"), id, 3, "2026-12-20");
  s.settings = [{ id: "main", accountingStartDate: "2026-12-15" }] as any;
  assert.equal(unpricedUse(s)[0].quantity, 3);
  s = price(s, id, 3, 10, "2026-12-20T15:00:00Z");
  assert.deepEqual([s.inventoryTransactions.at(-1)!.quantity, s.inventoryTransactions.at(-1)!.total], [3, 30]);
  assert.deepEqual(s.inventoryTransactions.filter((t) => t.movementKind === "manual_issue").map((t) => [t.batchCostCents, t.uncostedQuantity]), [[0, 2], [3000, 0]]);
});
test("9: صنف محذوف صُرف باقيه بعد إقفال شهر: الافتتاحي 60.00 والمصروف 60.00 والباقي صفر", () => {
  let [s, id] = item(stable());
  s = use(count(s, id, 10, "2026-12-05"), id, 4, "2026-12-10");
  for (let i = 0; i < 20; i++) s = consumeScheduledFeeding(s, "2027-01-11", "2027-01-11T22:00:00Z");
  s = run(s, admin, "finance.rollover", {}, undefined, "2027-01-11");
  const december = structuredClone(s.financialPeriods.find((p) => p.id === "2026-12")!.summary);
  s = use(s, id, 6, "2027-01-12"); s.mealTypes = [];
  s = price(s, id, 6, 10, "2027-01-13");
  const f = F(s, "2027-01", "2027-01-13");
  assert.deepEqual([f.openingStockValue, f.consumption.manual, f.stockValue], [60, 60, 0]);
  balanced(f);
  assert.deepEqual(s.financialPeriods.find((p) => p.id === "2026-12")!.summary, december);
});
test("10: تصحيح طريقة الدفع لدفعة المالك السابق بالمبلغ نفسه يُقبل بمقدّمته القائمة 1,100.00، والزيادة مرفوضة", () => {
  let s = transfer(pay(stable({ boardingFee: 3100, billingPolicy: "per_day" }), 3100, "2026-12-02"), "keep", "2026-12-21");
  assert.equal(horseAccount(s, horse(s), DAY, undefined, "fahd").credit, 1100);
  assert.throws(() => correct(s, 3200, "2026-12-02"));
  s = correct(s, 3100, "2026-12-02");
  assert.deepEqual([s.income.at(-1)!.advanceAmount, horseAccount(s, horse(s), DAY, undefined, "fahd").credit, outstanding(s)], [1100, 1100, 1100]);
});
test("10: وخدمة أُلغيت بعد سدادها: تصحيح طريقة الدفع لا يُرفض، وتحويل شهر مسدد إلى مقدّمة ما زال مرفوضًا", () => {
  let s = run(stable({ boardingFee: 1000 }), admin, "service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 200 });
  s = run(s, staff, "service.record", { horseId: H, serviceId: s.services[0].id, quantity: 1, date: DAY, expectedUnitPrice: 200 });
  s = pay(s, 1200);
  assert.throws(() => correct(s, 1300, DAY), /دفعة مقدّمة/);
  s = run(s, admin, "service.record.cancel", { chargeId: horse(s).serviceCharges[0].id, reason: "خطأ" }, H);
  assert.equal(correct(s, 1200, DAY).income.at(-1)!.advanceAmount, 200);
  assert.throws(() => correct(s, 1300, DAY), /دفعة مقدّمة/);
});
test("11: تصحيح سند جزئي قديم: المقدّمة 2,584.50 في السند والكشف", () => {
  let s = stable({ boardingFee: 2100 });
  for (const [name, value] of [["حدوة", 200], ["قص الشعر", 115.5]] as const) s = run(s, admin, "service.save", { kind: "horse", name, billing: "per_use", unit: "time", price: value });
  for (const x of s.services) s = run(s, staff, "service.record", { horseId: H, serviceId: x.id, quantity: 1, date: DAY, expectedUnitPrice: x.price });
  s = pay(s, 5000);
  const r = s.income[0]; r.allocations = r.allocations.slice(0, 1); r.advanceAmount = 2900;   // كما حفظه الخادم قبل D-131
  s = correct(s, 5000, DAY);
  assert.deepEqual([s.income.at(-1)!.advanceAmount, horseAccount(s, horse(s), DAY).credit], [2584.5, 2584.5]);
});
test("12: فاتورة 28/12 مسجلة يوم 23/12 وموعدها 1/1: في «القادم» الآن، وفي «مستحق ديسمبر» من يوم وقوعها، ولا تختفي", () => {
  const s = run(stable({ boardingFee: 0 }), staff, "expense.save", { name: "بيطري", cost: 400, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-28", paidBy: "unpaid" });
  const card = (day: string) => { const x = ownerMonthTotals([horseStatement(s, horse(s), day)], day); return [x.total, x.upcoming]; };
  assert.deepEqual(card(DAY), [0, [{ date: "2027-01-01", amount: 400 }]]);
  assert.deepEqual(card("2026-12-28"), [400, []]);
});
test("13: توقع النقد بتاريخ 20/12 لا يقرأ دفعة زائر يوم 25/12", () => {
  const s = stable({ boardingFee: 0 });
  s.visitorAccounts = [{ id: "v", charges: [{ id: "c", kind: "session", amount: 200, date: "2026-12-10", createdAt: "2026-12-10T09:00:00Z" }], payments: [{ id: "p", amount: 200, paidAt: "2026-12-25" }] }] as any;
  const at = (day: string) => { const f = operationalFollowUp(s, day).forecast; return [f.visitorsDue, f.actual.net, f.projectedMovement]; };
  assert.deepEqual([at("2026-12-09"), at("2026-12-20"), at("2026-12-25")], [[0, 0, 0], [200, 0, 200], [0, 200, 200]]);
});
test("14: المشاركة تأخذ الاسم الذي حُفظ به الملف، وفي مسار لكل عملية فلا يُكتب كشف فوق كشف", async () => {
  const shared: string[] = [], disk = new Set<string>();
  for (let i = 0; i < 2; i++) await deliverFile("كشف.pdf", "Stably", { exists: async (p) => disk.has(p), keep: async (p) => { disk.add(p); }, share: async (name) => { shared.push(name); } }, () => "101500");
  assert.deepEqual(shared, ["كشف.pdf", "كشف-101500.pdf"]);
  assert.match(readFileSync("src/export.ts", "utf8"), /const name = crypto\.randomUUID\(\) \+ "\/" \+ kept;\s*const file = await Filesystem\.writeFile\(\{ recursive: true, \.\.\.sharedFile\(name\)/);
});
test("الشروط: حفظ شروط الإيواء لا يمسح مسودة شروط الزيارة، وإغلاق النافذة ما زال يسأل عنها", () => {
  const next = { boarding: { text: "إيواء", version: 2, updatedAt: "" }, visit: { text: "", version: 0, updatedAt: "" } };
  assert.deepEqual(termsDraftAfterSave({ boarding: "إيواء ", visit: "مسودة الزيارة" }, next, "boarding"), { boarding: "إيواء", visit: "مسودة الزيارة" });
  assert.match(readFileSync("src/terms-ui.tsx", "utf8"), /if \(written\.current\[other\]\.trim\(\) === next\[other\]\.text\) windowsSaved\(\)/);
});
test("رسالة منع الحجز للرسوم بالإنجليزية، لصاحب الحساب وللفريق", () => {
  let s = stable({ boardingFee: 0 });
  s = run(s, admin, "service.save", { kind: "booking", name: "ركوب", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00", capacity: 2, visitorPrice: 1500, ownerFree: true, policy: { freeHours: 0, noShow: "full" } });
  s.visitorAccounts = [{ id: "v", visitorId: "v", displayName: "ليان", charges: [{ id: "f", kind: "no_show", amount: 1500, date: "2026-12-10" }], payments: [] }] as any;
  const book = (a: Actor, extra: any = {}) => { try { run(s, a, "booking.create", { serviceId: s.services[0].id, date: "2026-12-24", time: "10:00", acceptPolicy: true, ...extra }); return ""; } catch (e: any) { return String(e.message); } };
  const mine = book({ uid: "v", role: "visitor", displayName: "ليان" } as any), staffSide = book(staff, { who: "visitor", visitorId: "v" });
  assert.match(mine, /^على حسابك رسوم.*1,500\.00/); assert.match(staffSide, /^على حساب الزائر رسوم/);
  assert.match(renderServerMessage(describeServerMessage(mine), "en")!, /^Your account has unpaid .* SAR 1,500\.00\. You can book/);
  assert.match(renderServerMessage(describeServerMessage(staffSide), "en")!, /^The visitor's account .* SAR 1,500\.00/);
  assert.equal(renderServerMessage(describeServerMessage(mine), "ar"), mine);
});
test("الانقطاع: إسطبل سُحبت عضويته وفُتح غيره وحده: شاشة الأول تُمسح فورًا، وحفظ كان ينتظر لا يُرسل للثاني", () => {
  const shown = { who: "u|a", actor: { role: "admin", dataReady: true } };
  assert.equal(holdsScreen(shown, { who: "u|b", actor: null, recovering: "" }), false);
  assert.deepEqual([savesTo("u|a", "u|a"), savesTo("u|a", "u|b"), savesTo("u|a", undefined), savesTo(undefined, undefined)], [true, false, false, false]);
  assert.match(readFileSync("src/service.ts", "utf8"), /if \(recovering && recovering !== current\.uid \+ "\|" \+ choice\.id\) readyOnce = recovering = "";\s*currentStable = choice\.id/);
  assert.match(readFileSync("src/App.tsx", "utf8"), /const who = shownReady\.current\?\.who;\s*await new Promise[^\n]*\n[^\n]*\n\s*if \(!savesTo\(who, shownReady\.current\?\.who\)\) throw/);
});
test("7: وشهر مقفل ومعاد فتحه: تصحيح الشراء في شهره، وصرف الشهر الذي بعده بسعره، والشهران متوازنان", () => {
  let [s, id] = item(stable({ entryDate: "2026-11-01" }), "2026-11-05");
  s = buy(s, id, 20, 200, "2026-11-06");
  const bill = s.inventoryTransactions.at(-1)!.id, fix = (x: State, amount: number, total: number) => run(x, admin, "stock.purchase.correct", { amount, total, reason: "فاتورة", expectedCorrectionId: x.inventoryTransactions.find((t) => t.id === bill)!.latestCorrectionId || bill }, bill, "2026-12-08");
  s = run(count(s, id, 20, "2026-11-30"), admin, "finance.rollover", {}, undefined, "2026-12-01");
  s = use(s, id, 2, "2026-12-02");
  // مقفل: التسوية كلها في ديسمبر، وتقرير نوفمبر كما حُفظ.
  const closed = fix(s, 22, 220);
  assert.deepEqual(F(closed, "2026-11").stockValue, 200);
  assert.deepEqual([F(closed).invoicePurchases, F(closed).consumption.countDifference, F(closed).stockValue], [20, 20, 180]);
  balanced(F(closed));
  // معاد فتحه: الشراء والفرق في نوفمبر، وديسمبر بلا فرق.
  const open = fix(run(s, admin, "finance.reopen", { month: "2026-11", reason: "فاتورة" }, undefined, "2026-12-07"), 22, 264);
  assert.deepEqual([F(open, "2026-11").consumption.countDifference, F(open, "2026-11").stockValue, F(open).openingStockValue, F(open).consumption.manual, F(open).consumption.countDifference, F(open).stockValue], [24, 240, 240, 24, 0, 216]);
  balanced(F(open, "2026-11")); balanced(F(open));
});
test("رصيد سالب: شراء بسعر آخر يسد العجز فرقه في فرق الجرد (5 × 2 = 10.00)، وجرد يرفعه يعيد الصرف بسعره المسجل بلا سؤال", () => {
  let [s, id] = item(stable());
  s = count(buy(s, id, 1, 10, "2026-12-06"), id, 1, "2026-12-06");
  s.horses[0].feeding = [{ mealTypeId: id, quantity: 1, frequency: "daily" }]; delete s.horses[0].feedingHistory;
  s = consumeScheduledFeeding(s, "2026-12-12", "2026-12-13T01:00:00Z");
  assert.deepEqual([s.mealTypes[0].currentStock, F(s).consumption.feed], [-5, 60]);
  const bought = buy(s, id, 20, 240, "2026-12-13");
  assert.deepEqual([F(bought).consumption.countDifference, F(bought).stockValue], [10, 180]);
  balanced(F(bought));
  const counted = count(s, id, 0, "2026-12-13");
  assert.deepEqual([F(counted).consumption.countDifference, net(counted), unpricedUse(counted)], [-50, 2990, []]);
  balanced(F(counted));
});
test("3 و4: موعد يغطيه تسجيل يدوي ثم نُقل الخيل: إلغاء التسجيل وتأكيد الموعد بعد النقل على المالك القديم", () => {
  let s = scheduled("auto", [0]);
  s = run(s, staff, "service.record", { horseId: H, serviceId: s.services[0].id, quantity: 1, date: "2026-12-20", expectedUnitPrice: 100 }, undefined, "2026-12-20T05:00:00Z");
  s = subscribe(s, "2026-12-20T05:30:00Z");
  recordDueServices(s, "2026-12-20T20:00:00Z");
  s = transfer(s, "keep", "2026-12-21");
  const who = (x: State) => [outstanding(x, DAY, "fahd"), outstanding(x)];
  assert.deepEqual(who(s), [100, 0]);
  const [manual, slot] = horse(s).serviceCharges;
  s = run(s, admin, "service.record.cancel", { chargeId: manual.id, reason: "خطأ" }, H, "2026-12-22");
  assert.deepEqual(who(s), [0, 0]);
  s = run(s, staff, "service.performance", { chargeId: slot.id, version: 0, decision: "done" }, H, "2026-12-22");
  assert.deepEqual(who(s), [100, 0]);
});
