// إسطبلي (الجولة ٢٧): «جهّز إسطبلك» (موعد استحقاق رسوم الإيواء، وأساس احتسابها، ومتى تبدأ الحسابات)، و«رصيد سابق».
// كل رقم بالهللة، واليوم ٣٠ نوفمبر ٢٠٢٦ والرسوم 1,000 ريال كما في dl/billing-rules-map.md.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { incomeStatement, ownerReceivablesToDate } from "../functions/src/home-summary";
import { accountingStart } from "../functions/src/accounting-boundary";
import { openingBalanceDate, openingBalanceAllowed, defaultHorseTiming, stableSetup } from "../functions/src/stable-setup";
import { serverMessageKey } from "../functions/src/server-messages";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner: Actor = { uid: "u_owner", role: "owner", displayName: "مالك", ownerRecordId: "o" };
const TODAY = "2026-11-30", NOW = "2026-11-30T09:00:00Z";
let seq = 0;
const rid = () => "r27_" + String(++seq).padStart(4, "0");
const run = (s: State, a: Actor, action: string, data: Record<string, any>, id?: string, now = NOW) =>
  applyCommand(s, a, { action, id, data, requestId: rid() }, now);

function addHorse(entryDate: string, startMonth: string, extra: Record<string, unknown> = {}, base?: State) {
  const s = base || emptyState();
  if (!s.owners.length) s.owners = [{ id: "o", displayName: "مالك" }];
  const dueDate = startMonth === entryDate.slice(0, 7) ? entryDate : startMonth + "-01";
  const id = "r27_h" + ++seq;
  const next = applyCommand(s, admin, { action: "horse.save", requestId: id, data: {
    name: "خيل " + seq, ownerId: "o", status: "boarding", entryDate, dueDate, boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...extra } }, NOW);
  return { s: next, h: next.horses.find((x) => x.id === id)! };
}
const billed = (s: State, h: Row, asOf = TODAY) => Math.round(horseAccount(s, h, asOf).items
  .filter((x) => x.kind === "boarding").reduce((n, x) => n + x.amount * 100, 0)) / 100;
const revenue = (s: State, to = "2026-11", from = "2024-01") => incomeStatement(s, from, to).revenue;
const pay = (s: State, h: Row, data: Record<string, any>) => run(s, admin, "income.pay", {
  paidAt: TODAY, method: "cash", periods: [], expectedRevision: accountRevision(s, h), ...data }, h.id);

// ── «رصيد سابق» ──────────────────────────────────────────────────────────────

test("رصيد سابق: تاريخه آخر يوم قبل بداية الاحتساب، ولا يجوز إلا لخيل تبدأ رسومه بعد شهر دخوله", () => {
  assert.equal(openingBalanceDate("2026-11-01"), "2026-10-31");
  assert.equal(openingBalanceDate("2026-03-01"), "2026-02-28");
  assert.equal(openingBalanceDate("2026-01-01"), "2025-12-31");
  assert.equal(openingBalanceAllowed("2024-11-15", "2026-11-01"), true);
  assert.equal(openingBalanceAllowed("2026-11-14", "2026-11-14"), false);
  assert.equal(openingBalanceAllowed("2026-11-25", "2026-12-01"), true);
});

test("رصيد سابق 2,500.75 على خيل منذ سنتين يبدأ حسابه هذا الشهر: سطر واحد متأخر، والإيراد 1,000 = ما حُسب من الإيواء", () => {
  const { s, h } = addHorse("2024-11-15", "2026-11", { openingAmount: "2500.75" });
  assert.deepEqual(h.openingBalance, { amount: 2500.75, dueDate: "2026-10-31" });
  const a = horseAccount(s, h, TODAY);
  const opening = a.items.filter((x) => x.kind === "opening");
  assert.equal(opening.length, 1);
  assert.deepEqual([opening[0].name, opening[0].dueDate, opening[0].amount, opening[0].remaining],
    ["رصيد سابق حتى 2026-10-31", "2026-10-31", 2500.75, 2500.75]);
  // المستحق على المالك: الإيواء 1,000 + الرصيد السابق 2,500.75 = 3,500.75؛ المتأخر هو الرصيد السابق وحده.
  assert.deepEqual([a.outstanding, a.arrears, a.dueNow], [3500.75, 2500.75, 1000]);
  const r = ownerReceivablesToDate(s, TODAY);
  assert.equal(r.due, 3500.75);
  assert.equal(r.priorArrears, 2500.75);
  // ق-1 ينتظر أمجد: الرصيد السابق لا يُعترف به إيرادًا في أي شهر. الإيراد = بنود الإيواء المحسوبة على المالك.
  assert.equal(revenue(s), 1000);
  assert.equal(billed(s, h), 1000);
  assert.equal(revenue(s, "2026-10", "2020-01"), 0);
});

test("رصيد سابق يُرفض لخيل يبدأ حسابه من شهر دخوله، وقيمة غير صحيحة تُرفض", () => {
  assert.throws(() => addHorse("2026-11-14", "2026-11", { openingAmount: 100 }),
    /الرصيد السابق لخيل تبدأ رسوم إيوائه بعد شهر دخوله فقط/);
  assert.throws(() => addHorse("2024-11-15", "2026-11", { openingAmount: -5 }), /قيمة الرصيد السابق غير صحيحة/);
  assert.throws(() => addHorse("2024-11-15", "2026-11", { openingAmount: "abc" }), /قيمة الرصيد السابق غير صحيحة/);
  // صفر أو حقل فارغ: لا سطر.
  const { s, h } = addHorse("2024-11-15", "2026-11", { openingAmount: "" });
  assert.equal(h.openingBalance, undefined);
  assert.equal(horseAccount(s, h, TODAY).items.some((x) => x.kind === "opening"), false);
});

test("رصيد سابق قبل أول دفعة: يتعدل ويُحذف، وحقل غائب لا يمسحه، وتغيّر بداية الاحتساب ينقل تاريخه", () => {
  let { s, h } = addHorse("2024-11-15", "2026-11", { openingAmount: 300 });
  const base = { name: h.name, ownerId: "o", status: "boarding", entryDate: h.entryDate, dueDate: "2026-11-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
  s = run(s, admin, "horse.save", base, h.id);
  assert.deepEqual(s.horses[0].openingBalance, { amount: 300, dueDate: "2026-10-31" });
  s = run(s, admin, "horse.save", { ...base, dueDate: "2026-09-01", openingAmount: 450.5 }, h.id);
  assert.deepEqual(s.horses[0].openingBalance, { amount: 450.5, dueDate: "2026-08-31" });
  // من سبتمبر: 3 أشهر إيواء 3,000 + 450.50.
  assert.equal(horseAccount(s, s.horses[0], TODAY).outstanding, 3450.5);
  assert.equal(revenue(s), 3000);
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١): الحقل الفارغ «لم يُرسل» فيبقى الرصيد (كان يمحوه). المحو صفر صريح.
  s = run(s, admin, "horse.save", { ...base, dueDate: "2026-09-01", openingAmount: "" }, h.id);
  assert.deepEqual(s.horses[0].openingBalance, { amount: 450.5, dueDate: "2026-08-31" });
  s = run(s, admin, "horse.save", { ...base, dueDate: "2026-09-01", openingAmount: 0 }, h.id);
  assert.equal(s.horses[0].openingBalance, undefined);
});

test("سداد المتأخر يسدد الرصيد السابق: 2,500.75 دفعة لا تغير الإيراد، ثم يثبت الرصيد ولا يتغير", () => {
  let { s, h } = addHorse("2024-11-15", "2026-11", { openingAmount: 2500.75 });
  s = pay(s, h, { paymentType: "arrears", periods: ["2026-10"], amount: 2500.75 });
  h = s.horses[0];
  const a = horseAccount(s, h, TODAY);
  const opening = a.items.find((x) => x.kind === "opening")!;
  assert.deepEqual([opening.paid, opening.remaining, a.arrears, a.outstanding], [2500.75, 0, 0, 1000]);
  assert.equal(revenue(s), 1000);
  // الدفعة نفسها كاملة في الدفعات المستلمة.
  assert.equal(a.paid, 2500.75);
  assert.equal(s.income.at(-1)!.allocations[0].kind, "opening");
  const base = { name: h.name, ownerId: "o", status: "boarding", entryDate: h.entryDate, dueDate: h.dueDate,
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
  assert.throws(() => run(s, admin, "horse.save", { ...base, openingAmount: 100 }, h.id),
    /الرصيد السابق مرتبط بكشف الحساب بعد تسجيل الدفعات ولا يتغير/);
  // الحفظ بالقيمة نفسها أو بلا الحقل مسموح ويُبقيه.
  s = run(s, admin, "horse.save", { ...base, openingAmount: 2500.75 }, h.id);
  s = run(s, admin, "horse.save", base, h.id);
  assert.deepEqual(s.horses[0].openingBalance, { amount: 2500.75, dueDate: "2026-10-31" });
});

test("دفعة جزئية 3,000.25 تسدد الأقدم أولًا: الرصيد السابق كاملًا ثم 499.50 من نوفمبر", () => {
  let { s, h } = addHorse("2024-11-15", "2026-11", { openingAmount: 2500.75 });
  s = pay(s, h, { paymentType: "partial", amount: 3000.25 });
  const a = horseAccount(s, s.horses[0], TODAY);
  assert.equal(a.items.find((x) => x.kind === "opening")!.remaining, 0);
  assert.equal(a.items.find((x) => x.kind === "boarding")!.paid, 499.5);
  assert.equal(a.outstanding, 500.5);
  assert.equal(revenue(s), 1000);
});

test("خيل خاص لا رصيد سابق له", () => {
  const { h } = addHorse("2024-11-15", "2026-11", { status: "private", openingAmount: 500 });
  assert.equal(h.openingBalance, undefined);
});

// ── «جهّز إسطبلك» ─────────────────────────────────────────────────────────────

test("جهّز إسطبلك: لمالك الإسطبل فقط، ويرفض موعدًا أو أساسًا غير معروف", () => {
  const s = emptyState();
  const ok = { boardingDueTiming: "start", boardingBasis: "full_month" };
  assert.throws(() => run(s, employee, "stable.setup", ok), /لمالك الإسطبل فقط/);
  assert.throws(() => run(s, owner, "stable.setup", ok));
  assert.throws(() => run(s, admin, "stable.setup", { ...ok, boardingDueTiming: "mid" }), /حدد موعد استحقاق رسوم الإيواء/);
  assert.throws(() => run(s, admin, "stable.setup", { ...ok, boardingBasis: "weekly" }), /حدد أساس احتساب رسوم الإيواء/);
  const next = run(s, admin, "stable.setup", ok);
  assert.deepEqual(stableSetup(next), { dueTiming: "start", basis: "full_month" });
  assert.equal(defaultHorseTiming(next), "start");
  assert.equal(accountingStart(next), "", "بلا شهر: لا تتغير بداية الحسابات");
  // «يختاره مالك الخيل»: الخيل المضاف يدويًا يبدأ بـ«آخر كل شهر» حتى يغيّره مالك الإسطبل.
  assert.equal(defaultHorseTiming(run(s, admin, "stable.setup", { ...ok, boardingDueTiming: "owner_choice" })), "end");
});

test("متى تبدأ الحسابات؟ شهر قادم يُرفض، والإرجاع حر، وتقديمها بعد دفعة مسجلة يُرفض (ق-5)", () => {
  let { s, h } = addHorse("2024-11-15", "2026-09");
  const ok = { boardingDueTiming: "end", boardingBasis: "per_day" };
  assert.throws(() => run(s, admin, "stable.setup", { ...ok, accountingStartMonth: "2026-12" }), /لا تبدأ الحسابات من شهر قادم/);
  assert.throws(() => run(s, admin, "stable.setup", { ...ok, accountingStartMonth: "2026-9" }), /حدد الشهر الذي تبدأ منه الحسابات/);
  s = run(s, admin, "stable.setup", { ...ok, accountingStartMonth: "2026-09" });
  assert.equal(accountingStart(s), "2026-09-01");
  s = pay(s, s.horses[0], { paymentType: "partial", paidAt: "2026-09-20", amount: 1000 });
  // تقديم البداية إلى أكتوبر يُخفي دفعة 20 سبتمبر: يُرفض.
  assert.throws(() => run(s, admin, "stable.setup", { ...ok, accountingStartMonth: "2026-10" }),
    /سُجّلت دفعات قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول دفعة مسجلة/);
  // الإرجاع إلى يونيو مسموح، وصف إعدادات واحد فقط يحمل البداية.
  s = run(s, admin, "stable.setup", { ...ok, accountingStartMonth: "2026-06" });
  assert.equal(accountingStart(s), "2026-06-01");
  assert.equal(s.settings.filter((x) => x.accountingStartDate).length, 1);
  // الإيراد لا يتأثر بتغيير بداية الحسابات: بداية الاحتساب سبتمبر، 3 أشهر = 3,000.
  assert.equal(revenue(s), 3000);
  assert.equal(billed(s, h), 3000);
});

test("متى تبدأ الحسابات؟ الشهر نفسه يُبقي اليوم المحفوظ من التهيئة القديمة", () => {
  const s = emptyState();
  s.settings = [{ id: "general", accountingStartDate: "2026-09-15" }];
  const next = run(s, admin, "stable.setup", { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-09" });
  assert.equal(accountingStart(next), "2026-09-15");
  assert.equal(next.settings.length, 1);
  assert.equal(next.settings[0].boardingDueTiming, "end");
});

// ── موعد الاستحقاق في طلب الإيواء والعرض والخيل ──────────────────────────────

function withSetup(timing: string, basis = "full_month") {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  return run(s, admin, "stable.setup", { boardingDueTiming: timing, boardingBasis: basis });
}
function requestFlow(s: State, timing?: string) {
  s = run(s, owner, "request.create", { horseName: "جديد", age: "4", requestType: "boarding", ...(timing ? { paymentTiming: timing } : {}) });
  const id = s.registrationRequests.at(-1)!.id;
  const created = s.registrationRequests.at(-1)!;
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 1500.25 }, id);
  const offer = s.registrationRequests.at(-1)!;
  s = run(s, owner, "request.accept", { expectedOffer: 1, expectedDay: TODAY }, id);
  return { s, created, offer, horse: s.horses.at(-1)! };
}

test("موعد الإسطبل الثابت «أول كل شهر (مقدّمًا)» يُحفظ في الطلب والعرض والخيل، والأساس «بعدد أيام الإقامة»", () => {
  const { created, offer, horse, s } = requestFlow(withSetup("start", "per_day"), "end");
  // ما يرسله الطالب لا يغيّر الموعد الثابت.
  assert.equal(created.paymentTiming, "start");
  assert.equal(created.paymentTimingByOwner, undefined);
  assert.deepEqual([offer.paymentTiming, offer.billingPolicy], ["start", "per_day"]);
  assert.deepEqual([horse.paymentTiming, horse.billingPolicy, horse.boardingFee, horse.dueDate], ["start", "per_day", 1500.25, TODAY]);
  // دخول ٣٠ نوفمبر بعدد أيام الإقامة: يوم واحد من 30 = 50.01 (1,500.25 ÷ 30)، والإيراد يساويه.
  assert.equal(billed(s, horse), 50.01);
  assert.equal(revenue(s), 50.01);
});

test("«يختاره مالك الخيل»: الطلب بلا اختيار يُرفض، واختياره «آخر كل شهر» يثبت على الخيل", () => {
  const s = withSetup("owner_choice");
  assert.throws(() => run(s, owner, "request.create", { horseName: "جديد", age: "4", requestType: "boarding" }),
    /اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر/);
  assert.throws(() => run(s, owner, "request.create", { horseName: "جديد", age: "4", requestType: "boarding", paymentTiming: "mid" }));
  const { created, offer, horse } = requestFlow(s, "end");
  assert.deepEqual([created.paymentTiming, created.paymentTimingByOwner], ["end", true]);
  assert.equal(offer.paymentTiming, "end");
  assert.equal(horse.paymentTiming, "end");
  const start = requestFlow(withSetup("owner_choice"), "start");
  assert.equal(start.horse.paymentTiming, "start");
});

test("إسطبل لم يُجهَّز بعد: الطلب والعرض والخيل كما قبل هذه الجولة (بلا موعد محفوظ)", () => {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  const { created, offer, horse } = requestFlow(s, "start");
  assert.equal(created.paymentTiming, undefined);
  assert.equal(offer.paymentTiming, undefined);
  assert.equal(offer.billingPolicy, undefined);
  assert.equal(horse.paymentTiming, undefined);
});

// إسطبلي (الجولة ٣٠، ق-5): رسالة «بعد أول دفعة مسجلة» صارت تقول السبب («وإلا خرجت الدفعة من الحساب كأنها لم تُستلم»)،
// فيُفحص نصها الجديد هنا بدل القديم.
test("رسائل الخادم الجديدة لها ترجمة إنجليزية", () => {
  for (const message of [
    "تجهيز الإسطبل لمالك الإسطبل فقط", "حدد موعد استحقاق رسوم الإيواء", "حدد الشهر الذي تبدأ منه الحسابات",
    "لا تبدأ الحسابات من شهر قادم", "سُجّلت دفعات قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول دفعة مسجلة، وإلا خرجت الدفعة من الحساب كأنها لم تُستلم",
    "اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر", "قيمة الرصيد السابق غير صحيحة",
    "الرصيد السابق مرتبط بكشف الحساب بعد تسجيل الدفعات ولا يتغير", "الرصيد السابق لخيل تبدأ رسوم إيوائه بعد شهر دخوله فقط",
  ]) assert.ok(serverMessageKey(message), message);
});
