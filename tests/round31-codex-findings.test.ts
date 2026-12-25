// إسطبلي (الجولة ٣١، تحقق من مراجعة Codex للجولات ٢٧–٣٠، dl/r27-30-codex-review.md): كل ملاحظة اختبار بسيناريو المراجعة نفسه
// إسطبلي (D-021، ٢١ ديسمبر): تغيير مالك خيل عليه مبلغ أو حجز صار يطلب اختيار مالك الإسطبل؛ الاختبار يرسل «move» (المبلغ ينتقل)، وهو السلوك اللي يتأكد منه.
// وبأرقامها، عبر أوامر الخادم نفسها (applyCommand). كل اختبار يفرض السلوك الصحيح، فالاختبار الفاشل = ملاحظة مؤكدة حتى تُصلح.
// النتيجة والحكم في dl/r31-verify.md، وقرارات المدير في dl/r31-items.md (الجولة ٣١: الإصلاح).
// إسطبلي (الجولة ٣١، قرار المدير م١/م٢/م٥/م٨): «income.collect» متوقف على الخادم. السند القديم يبقى ممكنًا في بيانات محفوظة، فالمساعد
// collect صار يبني في الحالة السند كما كان الأمر القديم يكتبه بالضبط، لتُختبر الإصلاحات الدفاعية بالأرقام نفسها؛ والرفض في اختبار مستقل.
// وحيث صار الإصلاح «رفضًا» يُفحص الرفض ومفتاح رسالته (server-messages.ts) بدل الخروج المبكر من الاختبار.
import { test } from "node:test";
import assert from "node:assert/strict";
import { legacyServiceCommand } from "./legacy-service";
import { applyCommand, emptyState, bill, nextMonth, visibleState, INCOME_COLLECT_RETIRED, OPENING_BALANCE_ADMIN_ONLY, ENTRY_DATE_PAID_MONTH, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision, planPayment } from "../functions/src/accounts";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { accountingStart } from "../functions/src/accounting-boundary";
import { accountingStartShift, accountingStartDropsCharge, accountingStartProblem } from "../functions/src/accounting-start-shift";
import { closedMonthsCharge, closedMonthsLines, horseFormCheck, horseFormPayload } from "../src/billing-start";
import { horseFormRevision } from "../functions/src/horse-revision";
import { readFileSync } from "node:fs";
import { boardingTerms } from "../functions/src/boarding";
import { FEE_FROM_CURRENT_DUE, FEE_FROM_CURRENT_PAID } from "../functions/src/fee-change";
import { CLOSED_CLAIM_CHANGED, PRIOR_BOARDING_LOCKED, PRIVATE_CLOSED_REPORT, PRIVATE_OUTSTANDING, privateConversionProblem } from "../functions/src/prior-boarding";
import { PAUSE_RESUME_CLOSED } from "../functions/src/service-pause";
import { describeServerMessage, renderServerMessage, serverMessage, serverMessageKey } from "../functions/src/server-messages";
import { resumeEffect } from "../src/service-pause-ui";
import { translate } from "../src/i18n";
import { displayAmount, displayMonthName } from "../src/format";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const employee: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const owner: Actor = { uid: "u_fahad", role: "owner", displayName: "فهد", ownerRecordId: "fahad" };
const at = (day: string) => day + "T09:00:00Z";
const closedSummary = (month: string, horses: Record<string, unknown>[] = [], revenue = 0) =>
  ({ month, reportVersion: 2, revenue, expected: revenue, services: 0, other: 0, total: 0, collected: 0, paid: 0, cashBalance: 0,
    outstanding: 0, horses, consumption: { feed: 0, manual: 0, countDifference: 0, horseFeed: 0, horseSupply: 0, horseCents: {}, byHorse: {}, incomplete: false } });

/** إسطبل فارغ فيه «فهد»، ونوفمبر ٢٠٢٦ مقفل بلا خيل (اختياري). */
function stable(closedNov = false, extra: Partial<State> = {}): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }];
  if (closedNov) s.financialPeriods = [{ id: "2026-11", closed: true, summary: closedSummary("2026-11") }];
  return Object.assign(s, extra);
}
const H = "r31_horse";
const horseData = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-11-01",
  dueDate: "2026-11-01", boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown>, day: string, actor = admin) =>
  applyCommand(s, actor, { action: "horse.save", requestId: H, data: horseData(data) }, at(day));
const horse = (s: State) => s.horses.find((x) => x.id === H)!;
let seq = 0;
/** حفظ الخيل بقيمه المحفوظة وتعديلات (كما يرسل النموذج). */
const edit = (s: State, data: Record<string, unknown>, day: string, actor = admin) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, ...h } = horse(s) as Row;
  return applyCommand(s, actor, { action: "horse.save", id: H, requestId: "r31_edit_" + ++seq, data: { ...h, ...data } }, at(day));
};
/** سند قديم كما كتبه «income.collect» قبل إيقافه (domain.ts حتى e4ea66d): مفتاح الدورة، والرسم وحصص المصروفات، والموعد إلى الدورة التالية. */
const collect = (s: State, day: string) => {
  const next = structuredClone(s), h = next.horses.find((x) => x.id === H)!, b = bill(next, h);
  next.income.push({ id: H + "_" + h.dueDate, horseId: H, horseName: h.name, ownerId: h.ownerId, ownerName: h.ownerName, amount: b.amount,
    boardingFee: b.fee, expenseShares: b.extras.map((e) => ({ expenseId: e.id, name: e.name, amount: e.allocations[H] })), status: "collected",
    dueDate: h.dueDate, collectedAt: at(day), month: Number(day.slice(5, 7)), year: Number(day.slice(0, 4)), createdAt: at(day), performedBy: admin.uid });
  b.extras.forEach((e) => (e.collectedHorseIds = [...(e.collectedHorseIds ?? []), H]));
  h.dueDate = nextMonth(h.dueDate);
  return next;
};
/** رفض برسالة لها مفتاح في server-messages.ts (فتظهر بالعربية والإنجليزية). */
const rejects = (fn: () => unknown, message: string) => {
  assert.throws(fn, (e: Error) => e.message === message);
  assert.ok(serverMessageKey(message) || describeServerMessage(message), "للرسالة مفتاح: " + message);
};
const items = (s: State, day: string, horizon?: string) => horseAccount(s, horse(s), day, horizon).items;
const monthTotal = (list: Row[], month: string, kind?: string) => Math.round(list
  .filter((x) => (!kind || x.kind === kind) && String(x.cycleKey || x.id.slice(-7) || x.dueDate).slice(0, 7) === month)
  .reduce((n, x) => n + x.amount * 100, 0)) / 100;
/** للتقرير: يطبع الأرقام الفعلية قبل المقارنة. */
const seen = (label: string, value: unknown) => console.log(`[r31] ${label}: ${JSON.stringify(value)}`);

test("م١: ق-1 — سند قديم (income.collect) ثم إلغاؤه ثم حفظ الخيل: إيراد نوفمبر يبقى 600 في سطر «أشهر سابقة»", () => {
  let s = add(stable(true), {}, "2026-12-02");
  assert.equal(financialSummary(s, "2026-12", "2026-12-02").priorBoarding, 600, "قبل الدفعة");
  s = collect(s, "2026-12-03");
  // الفرع أ: السند القديم ثم تعديل الملاحظات وحده (بلا إلغاء)
  const noVoid = edit(s, { notes: "ملاحظة" }, "2026-12-03");
  seen("م١-أ priorBoarding بعد collect ثم تعديل", financialSummary(noVoid, "2026-12", "2026-12-03").priorBoarding);
  // الفرع ب: إلغاء السند ثم تعديل الملاحظات
  s = applyCommand(s, admin, { action: "income.void", id: H + "_2026-11-01", requestId: "r31_q1_void",
    data: { reason: "سُجّل خطأ", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-04"));
  s = edit(s, { notes: "ملاحظة" }, "2026-12-04");
  const arrears = horseAccount(s, horse(s), "2026-12-04").arrears, prior = financialSummary(s, "2026-12", "2026-12-04").priorBoarding;
  seen("م١-ب بعد void ثم تعديل: [متأخر الكشف، سطر أشهر سابقة]", [arrears, prior]);
  assert.equal(arrears, 600, "الكشف يطالب بنوفمبر بعد الإلغاء");
  assert.equal(prior, 600, "إيراد نوفمبر في ديسمبر بعد الإلغاء");
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية): صافي النقد بعد الإلغاء صفر، فالإيراد 600 مطالبة لا تحصيل.
  seen("م١-ب صافي النقد في ديسمبر بعد الإلغاء", financialSummary(s, "2026-12", "2026-12-04").collected);
  assert.equal(financialSummary(s, "2026-12", "2026-12-04").collected, 0, "لا نقد بعد إلغاء السند");
  // إقفال ديسمبر في يناير (أمر مالي على خيل آخر) يحفظ السطر.
  const jan = applyCommand(s, admin, { action: "horse.save", requestId: "r31_q1_jan", data: horseData({ name: "غيمة", entryDate: "2027-01-05",
    dueDate: "2027-01-05" }) }, at("2027-01-05"));
  seen("م١-ب تقرير ديسمبر المقفل priorBoarding", jan.financialPeriods.find((p) => p.id === "2026-12")!.summary.priorBoarding);
  assert.equal(jan.financialPeriods.find((p) => p.id === "2026-12")!.summary.priorBoarding, 600);
  assert.equal(financialSummary(noVoid, "2026-12", "2026-12-03").priorBoarding, 600, "إيراد نوفمبر بعد السند القديم وتعديل الخيل");
});

test("م٢: ق-1 — تغيير بداية الاحتساب إلى 15 نوفمبر بعد سند قديم بمفتاح 1 نوفمبر: مطالبة واحدة بنوفمبر", () => {
  let s = add(stable(), {}, "2026-11-01");
  s = collect(s, "2026-11-05");
  // إسطبلي (الجولة ٣١، قرار المدير م٢: الإصلاح الدفاعي بالرفض): بداية احتساب خيل عليه سند قائم (ولو قديمًا) لا تتغير، كخيل له كشف.
  // كان الاختبار يفرض بعد التعديل مطالبة واحدة بنوفمبر؛ صار التعديل نفسه مرفوضًا، والمطالبة الواحدة تُفحص بعد حفظ لا يغيّر البداية.
  rejects(() => edit(s, { dueDate: "2026-11-15" }, "2026-12-02"), "موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات");
  s = edit(s, { notes: "حفظ الخيل بعد إقفال نوفمبر" }, "2026-12-02"); // يقفل نوفمبر أولًا ثم يحفظ
  const nov = s.financialPeriods.find((p) => p.id === "2026-11")!;
  seen("م٢ تقرير نوفمبر المقفل للخيل", nov.summary.horses.find((r: Row) => r.id === H)?.expected);
  const list = items(s, "2026-12-02");
  const novRows = list.filter((x) => x.kind === "boarding" && String(x.cycleKey).slice(0, 7) === "2026-11");
  seen("م٢ بنود نوفمبر [المفتاح، المبلغ، المتبقي]", novRows.map((x) => [x.cycleKey, x.amount, x.remaining]));
  assert.equal(monthTotal(novRows, "2026-11"), 600, "مطالبة نوفمبر");
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية): بند واحد لنوفمبر، مسدَّد كله بالسند القديم.
  assert.equal(novRows.length, 1, "بند واحد لنوفمبر");
  assert.deepEqual([novRows[0].amount, novRows[0].paid, novRows[0].remaining], [600, 600, 0]);
  assert.equal(horseAccount(s, horse(s), "2026-12-02").arrears, 0, "لا متبقي وهمي");
});

test("م٣: تحويل خيل إلى «ملك الإسطبل» بعد إقفال شهر حسب رسومه: دين نوفمبر (1,000) لا يُمحى من الكشف", () => {
  const s = add(stable(), { boardingFee: 1000 }, "2026-11-02");
  // إسطبلي (الجولة ٣١، قرار المدير م٣): التحويل يُرفض برسالة توجّه إلى سداد المتبقي أو «إخراج الخيل» (كان الاختبار يخرج مبكرًا إن رُفض).
  rejects(() => edit(s, { status: "private" }, "2026-12-02"), PRIVATE_OUTSTANDING);
  const closedNov = edit(s, { notes: "إقفال نوفمبر" }, "2026-12-02");
  const row = closedNov.financialPeriods.find((p) => p.id === "2026-11")!.summary.horses.find((r: Row) => r.id === H);
  assert.equal(row?.expected, 1000);
  assert.equal(horseAccount(closedNov, horse(closedNov), "2026-12-02").arrears, 1000, "الكشف يحتفظ بدين نوفمبر");
  rejects(() => edit(closedNov, { status: "private" }, "2026-12-03"), PRIVATE_OUTSTANDING);
  assert.match(serverMessage(serverMessageKey(PRIVATE_OUTSTANDING), "en")!, /Check horse out/);
  // ولا بند في الكشف لكن رسومه في تقرير مقفل (حالة مصطنعة: التقرير المقفل يحسبه): يُرفض أيضًا.
  // إسطبلي (الجولة ٣١، حكم المدير على م٣): بدايته صارت يناير (كانت ديسمبر)، لأن بند ديسمبر وحده صار يمنع التحويل برسالته؛
  // فيبقى هذا الفرع يفحص رسالة التقرير المقفل وحدها.
  const t = add(stable(false, { financialPeriods: [{ id: "2026-11", closed: true, summary: closedSummary("2026-11", [{ id: H, expected: 600, revenue: 600 }], 600) }] } as Partial<State>),
    { entryDate: "2026-12-01", dueDate: "2027-01-01" }, "2026-12-02");
  assert.equal(privateConversionProblem(t, horse(t), "2026-12-02"), PRIVATE_CLOSED_REPORT);
  rejects(() => edit(t, { status: "private" }, "2026-12-02"), PRIVATE_CLOSED_REPORT);
  // إسطبلي (الجولة ٣١، حكم المدير على م٣): كان «خيل لم يحل عليه شيء» (بدايته اليوم، ورسوم ديسمبر لم يحل موعدها) يتحول. صار مرفوضًا:
  // بند ديسمبر في الكشف ولو لم يحل موعده. المسموح وحده خيل لم يُحسب عليه شيء (الاختبار «م٣ (حكم المدير)» أدناه).
  const fresh = add(stable(), { entryDate: "2026-12-02", dueDate: "2026-12-02" }, "2026-12-02");
  rejects(() => edit(fresh, { status: "private" }, "2026-12-02"), PRIVATE_OUTSTANDING);
});

test("م٤: إرجاع بداية الاحتساب إلى نوفمبر المقفل مع خدمة شهرية 200: إيراد الخدمة يُعترف به كما يطالب الكشف", () => {
  let s = stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>);
  s = add(s, { dueDate: "2026-12-01" }, "2026-11-02");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31_q4_services",
    data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-11-02"));
  s = edit(s, { dueDate: "2026-11-01" }, "2026-12-02");
  const nov = s.financialPeriods.find((p) => p.id === "2026-11")!;
  const novRow = nov.summary.horses.find((r: Row) => r.id === H);
  const list = items(s, "2026-12-02");
  const claimedNov = monthTotal(list.filter((x) => x.kind === "boarding"), "2026-11") +
    list.filter((x) => x.id === "service_pool_2026-11").reduce((n, x) => n + x.amount, 0);
  const f = horseFinance(s, horse(s), "2026-12");
  seen("م٤ [تقرير نوفمبر المقفل revenue، مطالبة نوفمبر في الكشف، دخل ديسمبر expected/service/prior/priorServices/revenue]",
    [novRow?.revenue ?? 0, claimedNov, f.expected, f.serviceExpected, f.priorBoarding, f.priorServices, f.revenue]);
  assert.equal(claimedNov, 800);
  // إسطبلي (الجولة ٣١، قرار المدير م٤): خدمات نوفمبر سطر مستقل «خدمات عن أشهر سابقة» (priorServices) بجانب «رسوم إيواء عن أشهر سابقة»،
  // فيُجمع مع المعادلة نفسها. وتُفحص الأسطر بأرقامها: 600 إيواء و200 خدمات، ودخل ديسمبر 1,600.
  assert.equal(Number(novRow?.revenue ?? 0) + f.priorBoarding + f.priorServices + (f.serviceExpected - 200), 800,
    "ما يطالب به الكشف عن نوفمبر = ما اعتُرف به عن نوفمبر (التقرير المقفل + أسطر ديسمبر)");
  assert.deepEqual([f.priorBoarding, f.priorServices, f.revenue], [600, 200, 1600]);
  const dec = financialSummary(s, "2026-12", "2026-12-02");
  assert.deepEqual([dec.priorBoarding, dec.priorServices, dec.revenue], [600, 200, 1600]);
  assert.equal(ar.priorMonthsServices, "خدمات عن أشهر سابقة");
  assert.equal(en.priorMonthsServices, "Services for earlier months");
  // إقفال ديسمبر في يناير يحفظ السطر في تقريره.
  const jan = applyCommand(s, admin, { action: "horse.save", requestId: "r31_q4_jan", data: horseData({ name: "غيمة", entryDate: "2027-01-05",
    dueDate: "2027-01-05" }) }, at("2027-01-05"));
  assert.equal(jan.financialPeriods.find((p) => p.id === "2026-12")!.summary.priorServices, 200);
});

test("م٥: سند قديم بعد تغيير الأساس إلى «الشهر كاملًا»: لا يستلم 600 عن نوفمبر المحسوب 320 بالأيام", () => {
  let s = add(stable(), { entryDate: "2026-11-15", dueDate: "2026-11-15", billingPolicy: "per_day" }, "2026-11-15");
  s = edit(s, { billingPolicy: "full_month" }, "2026-12-02");
  const novBefore = items(s, "2026-12-02").find((x) => x.cycleKey === "2026-11-15")!;
  seen("م٥ بند نوفمبر قبل السند", novBefore.amount);
  assert.equal(novBefore.amount, 320);
  // إسطبلي (الجولة ٣١، قرار المدير م٥): «income.collect» متوقف، فلا يُقبل سند بالرسم الكامل أصلًا (كان الاختبار يخرج مبكرًا إن رُفض).
  rejects(() => applyCommand(s, admin, { action: "income.collect", id: H, requestId: "r31_q5_collect",
    data: { expectedDueDate: horse(s).dueDate, expectedAmount: bill(s, horse(s)).amount } }, at("2026-12-02")), INCOME_COLLECT_RETIRED);
  // والطريق الحي (income.pay) يستلم بند الدورة بمبلغه: 320.
  const plan = planPayment(s, horse(s), { paymentType: "arrears", periods: ["2026-11"], amount: 320, paidAt: "2026-12-02" }, "2026-12-02");
  assert.equal(plan.selectedBalance, 320);
  const paid = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r31_q5_pay", data: { paymentType: "arrears", periods: ["2026-11"],
    amount: 320, paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02"));
  assert.deepEqual(paid.income.find((r) => r.id === "r31_q5_pay")!.allocations.map((x: Row) => [x.id, x.amount]), [["boarding_2026-11-15", 320]]);
});

test("م١/م٢/م٥/م٨: «income.collect» متوقف على الخادم لكل الصفات، برسالة لها مفتاح، والسجل الغائب يبقى «غير موجود»", () => {
  const s = add(stable(), {}, "2026-11-01");
  const data = { expectedDueDate: "2026-11-01", expectedAmount: 600 };
  for (const actor of [admin, employee])
    rejects(() => applyCommand(s, actor, { action: "income.collect", id: H, requestId: "r31_retired_" + actor.uid, data }, at("2026-11-02")), INCOME_COLLECT_RETIRED);
  assert.match(serverMessage("incomeCollectRetired", "en")!, /Account statement and payments/);
  assert.throws(() => applyCommand(s, owner, { action: "income.collect", id: H, requestId: "r31_retired_owner", data }, at("2026-11-02")), /للإدارة والموظف فقط/);
  assert.throws(() => applyCommand(s, admin, { action: "income.collect", id: "horse_elsewhere", requestId: "r31_retired_missing", data }, at("2026-11-02")), /السجل غير موجود/);
});

test("م٦: ق-4 — قبول «طلب تغيير موعد الدفع» بعد سند قديم: مصروف 150 بتاريخ 1 ديسمبر يبقى مستحقًا في 1 ديسمبر", () => {
  let s = stable(false, { settings: [{ id: "main", boardingDueTiming: "owner_choice", boardingBasis: "full_month" }] } as Partial<State>);
  s = add(s, { entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "start" }, "2026-12-01");
  s = collect(s, "2026-12-01");
  assert.equal(horse(s).dueDate, "2027-01-01");
  s = applyCommand(s, admin, { action: "expense.save", requestId: "r31_q6_expense", data: { name: "علاج", cost: 150, frequency: "once",
    allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-01" } }, at("2026-12-01"));
  const before = horseAccount(s, horse(s), "2026-12-10");
  s = applyCommand(s, owner, { action: "timing.change.request", id: H, requestId: "r31_q6_ask", data: { timing: "end" } }, at("2026-12-10"));
  s = applyCommand(s, admin, { action: "timing.change.review", id: "r31_q6_ask", requestId: "r31_q6_ok", data: { decision: "approve" } }, at("2026-12-10"));
  const afterAcc = horseAccount(s, horse(s), "2026-12-10");
  const exp = (a: ReturnType<typeof horseAccount>) => a.items.find((x) => x.kind === "expense")!;
  seen("م٦ [موعد المصروف قبل/بعد، المستحق حتى اليوم قبل/بعد]", [exp(before).dueDate, exp(afterAcc).dueDate,
    before.arrears + before.dueNow, afterAcc.arrears + afterAcc.dueNow]);
  // الفرع ب (بلا سند قديم، من الواجهة): خيل دخل 1 ديسمبر وبداية احتسابه يناير، ومصروف 1 ديسمبر، ثم يُقبل الطلب نفسه.
  let u = stable(false, { settings: [{ id: "main", boardingDueTiming: "owner_choice", boardingBasis: "full_month" }] } as Partial<State>);
  u = add(u, { entryDate: "2026-12-01", dueDate: "2027-01-01", paymentTiming: "start" }, "2026-12-01");
  u = applyCommand(u, admin, { action: "expense.save", requestId: "r31_q6b_expense", data: { name: "علاج", cost: 150, frequency: "once",
    allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-01" } }, at("2026-12-01"));
  const beforeB = horseAccount(u, horse(u), "2026-12-10");
  const viaForm = u;
  u = applyCommand(u, owner, { action: "timing.change.request", id: H, requestId: "r31_q6b_ask", data: { timing: "end" } }, at("2026-12-10"));
  u = applyCommand(u, admin, { action: "timing.change.review", id: "r31_q6b_ask", requestId: "r31_q6b_ok", data: { decision: "approve" } }, at("2026-12-10"));
  const afterB = horseAccount(u, horse(u), "2026-12-10");
  seen("م٦-ب بلا سند قديم [موعد المصروف قبل/بعد، المستحق حتى اليوم قبل/بعد]", [exp(beforeB).dueDate, exp(afterB).dueDate,
    beforeB.arrears + beforeB.dueNow, afterB.arrears + afterB.dueNow]);
  assert.equal(exp(before).dueDate, "2026-12-01");
  assert.equal(exp(afterAcc).dueDate, "2026-12-01", "لا أثر رجعي لتغيير الموعد");
  assert.equal(afterAcc.arrears + afterAcc.dueNow, 150);
  assert.equal(exp(afterB).dueDate, "2026-12-01", "الفرع ب: لا أثر رجعي لتغيير الموعد");
  // إسطبلي (الجولة ٣١، قرار المدير م٦: «ويُختبر مسار نموذج الخيل أيضًا»): الفرع ج، تغيير الموعد من نموذج الخيل (horse.save) نفسه.
  const form = edit(viaForm, { paymentTiming: "end" }, "2026-12-10");
  const afterC = horseAccount(form, horse(form), "2026-12-10");
  assert.equal(exp(afterC).dueDate, "2026-12-01", "الفرع ج: نموذج الخيل بلا أثر رجعي");
  assert.equal(afterC.arrears + afterC.dueNow, 150);
  // والموعد الجديد يسري على يناير (أول شهر بلا بند ثابت): «آخر كل شهر».
  assert.equal(horseAccount(form, horse(form), "2027-01-02", "2027-01-31").items.find((x) => x.kind === "boarding")!.dueDate, "2027-01-31");
});

test("م٧: ق-3 — تغيير أساس الاحتساب وحده بعد حلول موعد ديسمبر: مطالبة ديسمبر تبقى 620", () => {
  let s = add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 620, paymentTiming: "start" }, "2026-12-16");
  const dec = (x: State) => items(x, "2026-12-20").find((i) => i.kind === "boarding" && String(i.cycleKey).startsWith("2026-12"))!;
  assert.equal(dec(s).amount, 620);
  assert.equal(dec(s).dueDate, "2026-12-16");
  // إسطبلي (الجولة ٣١، قرار المدير م٧): الأساس الجديد يسري من الشهر القادم افتراضيًا (ق-3)، وطلب الشهر الحالي يُرفض بالرسالة نفسها.
  const after = edit(s, { billingPolicy: "per_day" }, "2026-12-20");
  seen("م٧ مطالبة ديسمبر بعد تغيير الأساس", dec(after).amount);
  assert.equal(dec(after).amount, 620, "حلّ موعد ديسمبر قبل التعديل");
  assert.deepEqual([boardingTerms(horse(after), "2026-12").policy, boardingTerms(horse(after), "2027-01").policy], ["full_month", "per_day"]);
  rejects(() => edit(s, { billingPolicy: "per_day", feeFromMonth: "2026-12" }, "2026-12-20"), FEE_FROM_CURRENT_DUE);
  // تغيير الأساس مع رسوم مجدولة: 800 من فبراير، ثم الأساس وحده من يناير: يناير بالرسوم السارية 620، وفبراير 800، وكلاهما بالأيام.
  s = edit(s, { boardingFee: 800, feeFromMonth: "2027-02" }, "2026-12-20");
  const both = edit(s, { billingPolicy: "per_day" }, "2026-12-21");
  const terms = (m: string) => [boardingTerms(horse(both), m).fee, boardingTerms(horse(both), m).policy];
  assert.deepEqual([terms("2026-12"), terms("2027-01"), terms("2027-02")], [[620, "full_month"], [620, "per_day"], [800, "per_day"]]);
  // والرسوم والأساس معًا بشهر سريان واحد: يناير يبقى بالرسوم والأساس السابقين.
  const together = edit(add(stable(), { entryDate: "2026-12-16", dueDate: "2026-12-16", boardingFee: 620, paymentTiming: "start" }, "2026-12-16"),
    { boardingFee: 900, billingPolicy: "per_day", feeFromMonth: "2027-02" }, "2026-12-20");
  const t2 = (m: string) => [boardingTerms(horse(together), m).fee, boardingTerms(horse(together), m).policy];
  assert.deepEqual([t2("2026-12"), t2("2027-01"), t2("2027-02")], [[620, "full_month"], [620, "full_month"], [900, "per_day"]]);
});

test("م٨: «رصيد سابق» 450 بتاريخ 31 أكتوبر يثبت بعد أول سند قديم، وحفظ الاسم لا يغيّر تاريخه ولا يمحوه", () => {
  let s = add(stable(), { entryDate: "2026-10-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  assert.deepEqual(horse(s).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  s = collect(s, "2026-11-05");
  assert.equal(horse(s).dueDate, "2026-12-01");
  const renamed = edit(s, { name: "نجمة الشمال", openingAmount: "450" }, "2026-11-06");
  seen("م٨ الرصيد بعد حفظ الاسم", horse(renamed).openingBalance);
  // إسطبلي (الجولة ٣١، قرار المدير م٨): تشديد؛ الحقل الفارغ بعد السند القديم يُرفض برسالة القفل (كان يقبل الرفض أو بقاء 450).
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١): الحقل الفارغ «لم يُرسل» فيبقى 450 بتاريخه (كان يُرفض بالقفل). المحو صفر
  // صريح، وبعد السند يُرفض برسالة القفل كما كان.
  assert.deepEqual(horse(edit(s, { name: "نجمة الشمال", openingAmount: "" }, "2026-11-06")).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  rejects(() => edit(s, { name: "نجمة الشمال", openingAmount: "0" }, "2026-11-06"), "الرصيد السابق مرتبط بكشف الحساب بعد تسجيل الدفعات ولا يتغير");
  assert.deepEqual(horse(renamed).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  // والنموذج بعد السند لا يرسل الحقل (openingAmountData مقفل): يبقى الرصيد كما هو.
  assert.deepEqual(horse(edit(s, { notes: "بلا حقل الرصيد" }, "2026-11-06")).openingBalance, { amount: 450, dueDate: "2026-10-31" });
});

test("م٩: الموظف لا ينشئ «رصيدًا سابقًا» (دينًا افتتاحيًا) عبر حفظ الخيل", () => {
  const s = add(stable(), { entryDate: "2026-10-05", dueDate: "2026-11-01" }, "2026-11-02");
  // إسطبلي (الجولة ٣١، قرار المدير م٩): تشديد؛ الرفض برسالته ومفتاحها، وتُختبر مسارات الموظف الأخرى.
  rejects(() => edit(s, { openingAmount: "900" }, "2026-11-03", employee), OPENING_BALANCE_ADMIN_ONLY);
  assert.match(serverMessage("openingBalanceAdminOnly", "en")!, /deputy stable owner/);
  // ولا يعدّل رصيدًا قائمًا ولا يمحوه، ويحفظ بقية حقول الخيل والرصيد كما هو (النموذج لا يرسل الحقل للموظف).
  const withOpening = edit(s, { openingAmount: "450" }, "2026-11-03");
  assert.deepEqual(horse(withOpening).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  rejects(() => edit(withOpening, { openingAmount: "500" }, "2026-11-04", employee), OPENING_BALANCE_ADMIN_ONLY);
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١): الفارغ «لم يُرسل» فيبقى الرصيد؛ والمحو بصفر صريح من الموظف مرفوض.
  assert.deepEqual(horse(edit(withOpening, { openingAmount: "" }, "2026-11-04", employee)).openingBalance, { amount: 450, dueDate: "2026-10-31" });
  rejects(() => edit(withOpening, { openingAmount: "0" }, "2026-11-04", employee), OPENING_BALANCE_ADMIN_ONLY);
  const { openingBalance: _ob, ...noOpening } = horse(withOpening) as Row;
  const kept = applyCommand(withOpening, employee, { action: "horse.save", id: H, requestId: "r31_q9_emp_name",
    data: { ...noOpening, name: "نجمة الشمال", notes: "عدّلها الموظف" } }, at("2026-11-04"));
  assert.deepEqual([horse(kept).name, horse(kept).openingBalance], ["نجمة الشمال", { amount: 450, dueDate: "2026-10-31" }]);
  assert.deepEqual(horse(edit(withOpening, { notes: "بالقيمة نفسها", openingAmount: "450" }, "2026-11-04", employee)).openingBalance,
    { amount: 450, dueDate: "2026-10-31" });
  // وخيل جديد بـ«رصيد سابق» من الموظف يُرفض، وبلا رصيد يُقبل.
  rejects(() => applyCommand(stable(), employee, { action: "horse.save", requestId: "r31_q9_emp_new",
    data: horseData({ entryDate: "2026-10-05", dueDate: "2026-11-01", openingAmount: "300" }) }, at("2026-11-02")), OPENING_BALANCE_ADMIN_ONLY);
  assert.equal(horse(add(stable(), { entryDate: "2026-10-05", dueDate: "2026-11-01" }, "2026-11-02", employee)).openingBalance, undefined);
});

test("م١٠: تقرير الخيل المفرد لنوفمبر المقفل (لا صف له في الملخص) لا يُظهر متبقي إيواء", () => {
  const s = add(stable(true), {}, "2026-12-02");
  const f = horseFinance(s, horse(s), "2026-11");
  seen("م١٠ horseFinance(نوفمبر) [revenue، boardingOutstanding، outstanding]", [f.revenue, f.boardingOutstanding, f.outstanding]);
  assert.equal(f.revenue, 0);
  assert.equal(f.boardingOutstanding, 0, "الملخص المقفل لا يحوي الخيل");
  assert.equal(f.outstanding, 0);
});

test("م١١: ق-5 — تقديم بداية الحسابات لا يُسقط خدمة مسجلة غير مسددة (250)", () => {
  const s = stable(false, { settings: [{ id: "main", accountingStartDate: "2026-11-01", boardingDueTiming: "end", boardingBasis: "full_month" }] } as Partial<State>);
  s.horses = [{ id: H, name: "نجمة", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01",
    boardingFee: 0, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 0, policy: "full_month" }],
    serviceCharges: [{ id: "c1", serviceId: "vet", name: "بيطار", billing: "per_use", date: "2026-11-20", quantity: 1, unitPrice: 250, amount: 250 }] }];
  assert.equal(horseAccount(s, horse(s), "2026-12-01").outstanding, 250);
  // إسطبلي (الجولة ٣١، قرار المدير م١١): التقديم يُرفض والرسالة تذكر الخيل والمبلغ (كان الاختبار يخرج مبكرًا إن رُفض).
  const message = accountingStartDropsCharge("نجمة", 250);
  rejects(() => applyCommand(s, admin, { action: "stable.setup", requestId: "r31_q11_setup",
    data: { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-12" } }, at("2026-12-01")), message);
  const described = describeServerMessage(message)!;
  assert.deepEqual(described, { messageKey: "droppedCharge", horse: "نجمة", amount: "250.00" });
  assert.equal(renderServerMessage(described, "ar"), message);
  assert.match(renderServerMessage(described, "en")!, /250\.00 SAR.*“نجمة”/);
  assert.equal(horseAccount(s, horse(s), "2026-12-01").outstanding, 250);
});

test("م١٢: ق-5 — إرجاع بداية الحسابات بين المعاينة والحفظ: الدفعة بالبصمة القديمة تُرفض", () => {
  let s = stable(false, { settings: [{ id: "main", accountingStartDate: "2026-11-01", boardingDueTiming: "end", boardingBasis: "full_month" }] } as Partial<State>);
  s.horses = [{ id: H, name: "نجمة", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 600, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 600, policy: "full_month" }] }];
  const data = { paymentType: "partial", periods: [], amount: 600, paidAt: "2026-12-02", method: "cash" };
  const preview = planPayment(s, horse(s), data, "2026-12-02").allocations.map((x) => x.id);
  const revision = accountRevision(s, horse(s));
  s = applyCommand(s, admin, { action: "stable.setup", requestId: "r31_q12_setup",
    data: { boardingDueTiming: "end", boardingBasis: "full_month", accountingStartMonth: "2026-10" } }, at("2026-12-02"));
  seen("م١٢ [المعاينة]", preview);
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية): المعاينة بالبداية القديمة (نوفمبر) تخصص الدفعة لنوفمبر، والحفظ بعد الإرجاع لأكتوبر.
  assert.deepEqual(preview, ["boarding_2026-11-01"]);
  // إسطبلي (الجولة ٣١): تشديد؛ الرفض برسالته ومفتاحها، والبصمة الجديدة تقبل الدفعة.
  rejects(() => applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r31_q12_pay", data: { ...data, expectedRevision: revision } }, at("2026-12-02")),
    "تغير كشف الحساب؛ حدّث الشاشة قبل تسجيل الدفعة");
  assert.notEqual(accountRevision(s, horse(s)), revision);
  const ok = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r31_q12_pay2", data: { ...data, expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02"));
  assert.deepEqual(ok.income.find((r) => r.id === "r31_q12_pay2")!.allocations.map((x: Row) => x.id), ["boarding_2026-10-01"]);
});

test("م١٣: ح-15/ن-2 — قاعدة واحدة لتاريخ الدخول في شهر مقفل عند الإضافة والتصحيح", () => {
  // أ: يُضاف خيل بدخول 20 نوفمبر المقفل (والاحتساب من ديسمبر)، فتصحيحه إلى 21 نوفمبر بالأثر نفسه يجب أن يُقبل.
  const a = add(stable(true), { entryDate: "2026-11-20", dueDate: "2026-12-01" }, "2026-12-02");
  let fixed: State | undefined;
  try { fixed = edit(a, { entryDate: "2026-11-21" }, "2026-12-02"); } catch (e) { seen("م١٣-أ رُفض التصحيح", (e as Error).message); }
  // ب: خيل دخل 2 ديسمبر «بعدد أيام الإقامة» 620، يُنقل دخوله إلى 20 نوفمبر المقفل: الفحص على التاريخ القديم وحده.
  const b = add(stable(true), { entryDate: "2026-12-02", dueDate: "2026-12-02", boardingFee: 620, billingPolicy: "per_day" }, "2026-12-02");
  const decBefore = items(b, "2026-12-02").find((x) => x.kind === "boarding")!.amount;
  let moved: State | undefined;
  try { moved = edit(b, { entryDate: "2026-11-20" }, "2026-12-03"); } catch (e) { seen("م١٣-ب رُفض النقل", (e as Error).message); }
  seen("م١٣ [تصحيح أ مقبول؟، نقل ب مقبول؟، ديسمبر قبل/بعد]", [!!fixed, !!moved, decBefore,
    moved && items(moved, "2026-12-03").find((x) => x.kind === "boarding")!.amount]);
  assert.equal(!!fixed, !!moved, "الاتجاهان بقاعدة واحدة");
  // إسطبلي (الجولة ٣١، قرار المدير م١٣): القاعدة الواحدة «يُصحَّح في أي اتجاه»: كلاهما مقبول، ولا تقرير مقفل يتغير.
  assert.equal(!!fixed, true);
  assert.equal(horse(fixed!).entryDate, "2026-11-21");
  // ج: بداية الاحتساب تتبع تاريخ الدخول إلى نوفمبر المقفل: إيراده سطر ق-1 في ديسمبر.
  const c = edit(b, { entryDate: "2026-11-20", dueDate: "2026-11-20" }, "2026-12-03");
  assert.deepEqual((horse(c).priorBoarding as Row[]).map((e) => [e.month, e.recognizedIn]), [["2026-11", "2026-12"]]);
  assert.equal(financialSummary(c, "2026-12", "2026-12-03").priorBoarding, 227.33);
  // د: تصحيح يغيّر رسوم شهر مقفل يحسبها تقرير محفوظ يُرفض بسببه: دخول 10 نوفمبر «بعدد أيام الإقامة» وحُسب في تقرير نوفمبر.
  const d = add(stable(), { entryDate: "2026-11-10", dueDate: "2026-11-10", billingPolicy: "per_day" }, "2026-11-10");
  const closed = edit(d, { notes: "إقفال نوفمبر" }, "2026-12-02");
  assert.equal(closed.financialPeriods.find((p) => p.id === "2026-11")!.summary.horses.find((r: Row) => r.id === H)?.expected, 420);
  rejects(() => edit(closed, { entryDate: "2026-11-12", dueDate: "2026-11-12" }, "2026-12-02"), CLOSED_CLAIM_CHANGED);
  rejects(() => edit(closed, { entryDate: "2026-11-05" }, "2026-12-02"), CLOSED_CLAIM_CHANGED);
});

test("م١٤: م٧-١ — إنهاء إيقاف «تُخصم أيام الإيقاف» مبكرًا بعد سداد الشهر: التنبيه يذكر 135.48 على المالك، والشهر المقفل يرفض الإنهاء", () => {
  let s = stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 600, unit: "" }] } as Partial<State>);
  s.horses = [{ id: H, name: "برق", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 1000, policy: "full_month" }],
    services: [{ serviceId: "pool", name: "المسبح", billing: "monthly", unit: "", history: [{ month: "2026-10", price: 600 }] }] }];
  s = applyCommand(s, admin, { action: "horse.service.pause", id: H, requestId: "r31_q14_pause",
    data: { serviceId: "pool", reason: "إصابة", from: "2026-12-21", to: "2026-12-31", feeRule: "deduct" } }, at("2026-12-02"));
  const pool = (x: State, day: string) => items(x, day, "2027-01-31").find((i) => i.id === "service_pool_2026-12")!;
  assert.equal(pool(s, "2026-12-02").amount, 387.1);
  const periods = ["2026-10", "2026-11", "2026-12"];
  const amount = planPayment(s, horse(s), { paymentType: "arrears", periods, amount: 0, paidAt: "2026-12-02" }, "2026-12-02").selectedBalance;
  s = applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r31_q14_pay", data: { paymentType: "arrears", periods, amount,
    paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02"));
  assert.equal(horseAccount(s, horse(s), "2026-12-02").outstanding, 0);
  // إسطبلي (الجولة ٣١، قرار المدير م١٤، يعدّل هذا الاختبار): لا تغيير في الحساب. الإنهاء المبكر يعيد احتساب الأيام المستأنفة فيصير على
  // المالك 135.48 (قرار الجولة ٣٠)، والتنبيه قبل الإنهاء يذكر هذا المبلغ نفسه. كان الاختبار يفرض «لا متبقٍ بعد الإنهاء» (0).
  const entry = (horse(s).services as Row[]).find((e) => e.serviceId === "pool")!;
  const effect = resumeEffect(horse(s), entry, "r31_q14_pause", "2026-12-25");
  assert.deepEqual(effect, [{ month: "2026-12", before: 387.1, after: 522.58, diff: 135.48 }]);
  for (const dict of [ar, en] as Record<string, string>[]) assert.match(dict.endPauseRaises, /\{diff\}/);
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية): نص التنبيه كما يبنيه ServicePauses (المعاملات نفسها) يذكر 135.48 بالعربية والإنجليزية.
  const params = { month: displayMonthName(effect[0].month), amount: displayAmount(effect[0].after), before: displayAmount(effect[0].before), diff: displayAmount(effect[0].diff) };
  for (const locale of ["ar", "en"] as const) assert.match(translate(locale, "endPauseRaises", params), /135\.48/);
  const after = applyCommand(s, admin, { action: "horse.service.resume", id: H, requestId: "r31_q14_resume",
    data: { serviceId: "pool", pauseId: "r31_q14_pause" } }, at("2026-12-25"));
  const row = pool(after, "2026-12-25");
  seen("م١٤ [المدفوع، المسبح بعد الإنهاء، المتبقي]", [amount, row.amount, row.remaining]);
  assert.deepEqual([row.amount, row.remaining], [522.58, effect[0].diff], "المتبقي على المالك = المبلغ الذي ذكره التنبيه");
  // والشهر المقفل يرفض الإنهاء بأثر عليه (حالة مصطنعة: ديسمبر محفوظ مقفلًا).
  const closedDec = { ...s, financialPeriods: [{ id: "2026-12", closed: true, summary: closedSummary("2026-12") }] } as State;
  rejects(() => applyCommand(closedDec, admin, { action: "horse.service.resume", id: H, requestId: "r31_q14_resume_closed",
    data: { serviceId: "pool", pauseId: "r31_q14_pause" } }, at("2026-12-25")), PAUSE_RESUME_CLOSED);
});

test("م١٥: ق-5 — اختيار شهر البداية نفسه (نوفمبر، والمحفوظ 15 نوفمبر): المعاينة لا تعرض تغييرًا لا يطبّقه الحفظ", () => {
  const s = stable(false, { settings: [{ id: "main", accountingStartDate: "2026-11-15", boardingDueTiming: "end", boardingBasis: "per_day" }] } as Partial<State>);
  s.horses = [{ id: H, name: "نجمة", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01",
    boardingFee: 600, billingPolicy: "per_day", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 600, policy: "per_day" }] }];
  const shift = accountingStartShift(s, "2026-11", "2026-12-02");
  const saved = applyCommand(s, admin, { action: "stable.setup", requestId: "r31_q15_setup",
    data: { boardingDueTiming: "end", boardingBasis: "per_day", accountingStartMonth: "2026-11" } }, at("2026-12-02"));
  seen("م١٥ [المعاينة: total، reports؛ البداية بعد الحفظ]", [shift.total, shift.reports, accountingStart(saved)]);
  assert.equal(accountingStart(saved), "2026-11-15", "الحفظ يُبقي البداية");
  assert.deepEqual([shift.total, shift.reports], [0, null], "المعاينة تتفق مع الحفظ");
});

// ── أحكام المدير على «يحتاج المدير» (الجولة ٣١) ──

/** دفعة جزئية بالبصمة الحالية (كما يرسلها كشف الحساب). */
const pay = (s: State, amount: number, day: string, requestId: string) => applyCommand(s, admin, { action: "income.pay", id: H, requestId,
  data: { paymentType: "partial", periods: [], amount, paidAt: day, method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at(day));
const statement = (s: State, day: string) => JSON.stringify(horseAccount(s, horse(s), day).items);

test("م٣ (حكم المدير): لا تحويل إلى «ملك الإسطبل» وفي الكشف أي بند موجب، ولو لم يحل موعده", () => {
  // استحقاق آخر الشهر، والتحويل يوم 10 ديسمبر: رسوم ديسمبر لم يحل موعدها ولا متبقي، لكنها بند في الكشف.
  const s = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01" }, "2026-12-01");
  const account = horseAccount(s, horse(s), "2026-12-10");
  assert.equal(money2(account.arrears + account.dueNow), 0, "لا متبقي حتى اليوم");
  assert.ok(account.items.some((x) => x.amount > 0 && x.dueDate > "2026-12-10"), "بند ديسمبر لم يحل موعده");
  rejects(() => edit(s, { status: "private" }, "2026-12-10"), PRIVATE_OUTSTANDING);
  assert.match(PRIVATE_OUTSTANDING, /«إخراج الخيل»/);
  assert.match(serverMessage(serverMessageKey(PRIVATE_OUTSTANDING), "en")!, /Check horse out/);
  // المسموح وحده: خيل أُدخل إيواءً خطأً ولم يُحسب عليه شيء (بدايته الشهر القادم، ولا بند ولا تقرير).
  const mistake = add(stable(), { entryDate: "2026-12-01", dueDate: "2027-01-01" }, "2026-12-01");
  assert.deepEqual(horseAccount(mistake, horse(mistake), "2026-12-10").items.filter((x) => x.amount > 0), []);
  assert.equal(horse(edit(mistake, { status: "private" }, "2026-12-10")).status, "private");
});
const money2 = (n: number) => Math.round(n * 100) / 100;

test("م١٣ (حكم المدير) أ: بعد دفعة، تصحيح الدخول 20 ← 21 نوفمبر المقفل والاحتساب من ديسمبر: مقبول والكشف مطابق حرفيًا", () => {
  let s = add(stable(true), { entryDate: "2026-11-20", dueDate: "2026-12-01" }, "2026-12-02");
  s = pay(s, 100, "2026-12-02", "r31_q13a_pay");
  assert.ok(s.income.some((r) => r.horseId === H), "دفعة مسجلة");
  const before = statement(s, "2026-12-03"), nov = structuredClone(s.financialPeriods.find((p) => p.id === "2026-11"));
  const fixed = edit(s, { entryDate: "2026-11-21" }, "2026-12-03");
  assert.equal(horse(fixed).entryDate, "2026-11-21");
  assert.equal(statement(fixed, "2026-12-03"), before, "بنود الكشف كما هي");
  assert.deepEqual(fixed.financialPeriods.find((p) => p.id === "2026-11"), nov, "تقرير نوفمبر المقفل كما هو");
  // والعكس (21 ← 20) مقبول بالقاعدة نفسها.
  assert.equal(horse(edit(fixed, { entryDate: "2026-11-20" }, "2026-12-03")).entryDate, "2026-11-20");
});

test("م١٣ (حكم المدير) ب: «بعدد أيام الإقامة» بعد دفعة، تصحيح يغيّر مبلغ شهر مدفوع يُرفض برسالته", () => {
  let s = add(stable(), { entryDate: "2026-12-02", dueDate: "2026-12-02", boardingFee: 620, billingPolicy: "per_day" }, "2026-12-02");
  s = pay(s, 100, "2026-12-03", "r31_q13b_pay");
  const before = statement(s, "2026-12-04");
  const moved = { ...horse(s), entryDate: "2026-12-05", accountCycles: undefined };
  seen("م١٣-ب ديسمبر [قبل، لو صُحّح الدخول إلى 5 ديسمبر]", [horseAccount(s, horse(s), "2026-12-04").items[0]?.amount,
    horseAccount({ ...s, horses: [moved] }, moved, "2026-12-04").items[0]?.amount]);
  // إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية من المراجعة): الأرقام صريحة؛ مطالبة ديسمبر 600 ومدفوعها 100، والتصحيح يجعلها 540.
  const dec = horseAccount(s, horse(s), "2026-12-04").items.find((x) => x.kind === "boarding")!;
  assert.deepEqual([String(dec.cycleKey || dec.dueDate).slice(0, 7), dec.amount, dec.paid], ["2026-12", 600, 100]);
  assert.equal(horseAccount({ ...s, horses: [moved] }, moved, "2026-12-04").items.find((x) => x.kind === "boarding")!.amount, 540);
  rejects(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-04"), ENTRY_DATE_PAID_MONTH);
  assert.equal(statement(s, "2026-12-04"), before);
});

test("م٤ (حكم المدير): خيل رسوم إيوائه صفر وخدمة شهرية 200، تُرجع بدايته إلى نوفمبر المقفل: سطر «خدمات عن أشهر سابقة» 200", () => {
  let s = stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>);
  s = add(s, { boardingFee: 0, entryDate: "2026-11-01", dueDate: "2026-12-01" }, "2026-11-02");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31_q4b_services",
    data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-11-02"));
  s = edit(s, { dueDate: "2026-11-01" }, "2026-12-02");
  const list = items(s, "2026-12-02");
  const claimedNov = list.filter((x) => x.id === "service_pool_2026-11").reduce((n, x) => n + x.amount, 0);
  assert.equal(claimedNov, 200, "الكشف يطالب بخدمة نوفمبر");
  assert.equal(monthTotal(list.filter((x) => x.kind === "boarding"), "2026-11"), 0);
  const f = horseFinance(s, horse(s), "2026-12"), dec = financialSummary(s, "2026-12", "2026-12-02");
  seen("م٤-صفر [priorBoarding، priorServices، serviceExpected، revenue]", [f.priorBoarding, f.priorServices, f.serviceExpected, f.revenue]);
  assert.equal(f.priorServices, 200);
  assert.equal(dec.priorServices, 200);
  // جانب المالك = جانب التقرير: كل ما يطالب به الكشف حتى نهاية ديسمبر = تقرير نوفمبر المقفل + دخل ديسمبر.
  const owed = money2(list.reduce((n, x) => n + x.amount, 0));
  const novRevenue = Number(s.financialPeriods.find((p) => p.id === "2026-11")!.summary.horses?.find((r: Row) => r.id === H)?.revenue || 0);
  assert.equal(owed, money2(novRevenue + f.revenue));
  assert.equal(owed, 400);
});

// ── المراجعة المستقلة، الإصلاح الثاني (dl/r31-review.md) ──

// إسطبلي (الجولة ٣١، الإصلاح الثالث، Cx٢-٧ / د-ن٢): تقوية اختبار الخاصية كما وصفه المراجعان: تُعدّ الخطوات الناجحة وحدها، والخطأ غير
// المتوقع يُفشل الاختبار (كان catch يبتلع كل شيء، ومنه إلغاء بلا سند)، والدفعة والإلغاء من الخطوة الأولى، ويُفحص سطرا الإيواء والخدمات
// كلٌّ على حدة (انتقال 200 بينهما كان يمر من مقارنة الإجمالي)، مع تسلسل إلزامي محدد، وتسلسل البذرة 23 القديم حالة رجوع مستقلة.
const P_MONTHS = ["2026-10", "2026-11", "2026-12", "2027-01", "2027-02"];
const pStable = () => stable(false, { services: [
  { id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" },
  { id: "vet", kind: "horse", name: "بيطار", billing: "per_use", price: 50, unit: "session" }] } as Partial<State>);
/** السطران من الجانبين: المالك (بنود الكشف حتى نهاية الشهر الحالي) والتقرير (التقارير المقفلة + دخل الشهر الحالي). */
function moneyLines(s: State, today: string, current: string) {
  const items = horseAccount(s, horse(s), today, `${current}-31`).items;
  const owner = (kind: string) => items.filter((x) => x.kind === kind).reduce((n, x) => n + Math.round(x.amount * 100), 0) / 100;
  const rows = s.financialPeriods.filter((p) => p.closed && p.id < current).map((p) => (((p.summary.horses || []) as Row[]).find((x) => x.id === H) || {}) as Row);
  const f = horseFinance(s, horse(s), current) as Row;
  const report = (a: string, b: string) => ([...rows, f].reduce((n, r) => n + Math.round((Number(r[a] || 0) + Number(r[b] || 0)) * 100), 0)) / 100;
  return { ownerBoarding: owner("boarding"), ownerServices: owner("service"), reportBoarding: report("expected", "priorBoarding"),
    reportServices: report("serviceExpected", "priorServices") };
}
const EXPECTED_REJECTIONS = new Set(["موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات", CLOSED_CLAIM_CHANGED, PRIOR_BOARDING_LOCKED]);
type PStep = { op: "start" | "name" | "notes" | "pay" | "void" | "vet" | "close"; due?: string };
/** خطوة واحدة على الحالة؛ الخطأ المتوقع يُرجع null، وغيره يُرمى. */
function pRun(s: State, step: PStep, day: string, tag: string): State | null {
  const run = (): State => {
    switch (step.op) {
      case "start": return edit(s, { dueDate: step.due }, day);
      case "name": return edit(s, { name: "نجمة " + tag }, day);
      case "notes": return edit(s, { notes: "ملاحظة " + tag }, day);
      case "pay": return applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r31p_pay_" + tag, data: { paymentType: "partial", periods: [],
        amount: 100, paidAt: day, method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at(day));
      case "void": {
        const receipt = [...s.income].reverse().find((x) => x.horseId === H && x.accountVersion && !["void", "replaced"].includes(x.status))!;
        return applyCommand(s, admin, { action: "income.void", id: receipt.id, requestId: "r31p_void_" + tag,
          data: { reason: "خطأ إدخال", expectedRevision: accountRevision(s, horse(s)) } }, at(day));
      }
      case "vet": return applyCommand(s, admin, { action: "service.record", requestId: "r31p_vet_" + tag, data: { serviceId: "vet", horseId: H, date: day,
        quantity: 1, expectedUnitPrice: 50 } }, at(day));
      case "close": return applyCommand(s, admin, { action: "finance.rollover", requestId: "r31p_roll_" + tag }, at(day));
    }
  };
  try { return run(); } catch (e) {
    const message = (e as Error).message;
    assert.ok(EXPECTED_REJECTIONS.has(message), `خطأ غير متوقع في ${step.op} (${tag}): ${message}`);
    return null;
  }
}
/** يفحص بعد كل خطوة: السطران كلٌّ على حدة (والإجمالي تبعًا)، واللقطات المقفلة لا تتغير. */
function pCheck(s: State, today: string, current: string, frozen: Map<string, string>, label: string) {
  for (const p of s.financialPeriods.filter((x) => x.closed)) {
    const json = JSON.stringify(p.summary);
    if (!frozen.has(p.id)) frozen.set(p.id, json);
    else assert.equal(json, frozen.get(p.id), `لقطة ${p.id} تغيرت (${label})`);
  }
  const l = moneyLines(s, today, current);
  assert.equal(l.reportBoarding, l.ownerBoarding, `سطر الإيواء (${label}): ${JSON.stringify(l)}`);
  assert.equal(l.reportServices, l.ownerServices, `سطر الخدمات (${label}): ${JSON.stringify(l)}`);
  return l;
}
/** تسلسل محدد: [اليوم، الخطوة]؛ «close» يقفل ما قبل شهر يومه. يُرجع عدد الخطوات الناجحة. */
function pSequence(init: { due: string; fee: number }, steps: [string, PStep][], tag: string, onStep?: (s: State, i: number, ok: boolean) => void) {
  let s = add(pStable(), { entryDate: "2026-10-01", dueDate: init.due, boardingFee: init.fee }, "2026-10-01");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31p_svc", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-10-02"));
  const frozen = new Map<string, string>();
  let ok = 0;
  steps.forEach(([day, step], i) => {
    const next = pRun(s, step, day, `${tag}_${i}`);
    if (next) { s = next; ok++; }
    pCheck(s, day, day.slice(0, 7), frozen, `${tag} خطوة ${i} ${step.op}${next ? "" : " (رُفضت)"}`);
    onStep?.(s, i, !!next);
  });
  return { state: s, ok };
}

test("ح-1 (خاصية، الإصلاح الثالث): تسلسل إلزامي: إقفال ← إرجاع البداية ← الاسم ← دفعة ← إلغاؤها ← إقفال شهر الاعتراف، بفحص بعد كل خطوة", () => {
  const recognized = (s: State) => ((horse(s).priorBoarding || []) as Row[]).map((e) => [e.month, e.recognizedIn, e.boarding, e.services]);
  const after: unknown[] = [];
  const { state, ok } = pSequence({ due: "2026-12-01", fee: 600 }, [
    ["2026-11-02", { op: "close" }], // أكتوبر يُقفل بصفر (البداية ديسمبر)
    ["2026-11-03", { op: "start", due: "2026-10-01" }], // إرجاع البداية إلى أكتوبر المقفل: 600 إيواء + 200 خدمة في نوفمبر
    ["2026-11-04", { op: "name" }],
    ["2026-11-05", { op: "pay" }],
    ["2026-11-06", { op: "void" }],
    ["2026-12-02", { op: "close" }], // إقفال نوفمبر (شهر الاعتراف)
  ], "det", (s) => after.push(recognized(s)));
  seen("ح-1 تسلسل إلزامي [الخطوات الناجحة، الاعتراف بعد كل خطوة]", [ok, after]);
  assert.equal(ok, 6, "كل الخطوات الست تنجح");
  const entry = [["2026-10", "2026-11", 600, 200]];
  assert.deepEqual(after, [[], entry, entry, entry, entry, entry]);
  const nov = ((state.financialPeriods.find((p) => p.id === "2026-11")!.summary.horses || []) as Row[]).find((r) => r.id === H)!;
  assert.deepEqual([nov.priorBoarding, nov.priorServices], [600, 200], "تقرير نوفمبر المقفل يحفظ السطرين كلًّا باسمه");
});

test("ح-1 (خاصية، حالة رجوع): تسلسل البذرة 23 من المولّد السابق (رسوم 0، والبداية ديسمبر، وخدمة بالمرة في أكتوبر)", () => {
  const { ok } = pSequence({ due: "2026-12-01", fee: 0 }, [
    ["2026-10-03", { op: "notes" }], ["2026-10-04", { op: "notes" }], ["2026-10-05", { op: "name" }], ["2026-10-06", { op: "vet" }],
    ["2026-10-07", { op: "name" }], ["2026-11-02", { op: "close" }], ["2026-11-03", { op: "name" }],
    ["2026-11-04", { op: "start", due: "2026-10-01" }], ["2026-11-06", { op: "pay" }], ["2026-11-07", { op: "start", due: "2026-11-01" }],
    ["2026-11-08", { op: "pay" }], ["2026-11-09", { op: "name" }], ["2026-12-02", { op: "close" }], ["2026-12-03", { op: "pay" }], ["2026-12-04", { op: "pay" }],
  ], "s23");
  assert.equal(ok, 14, "كلها ناجحة عدا نقل البداية بعد الدفعة (مرفوض برسالته)");
});

// إسطبلي (مراجعة الدفعة أ): بالحسابين: خدمة قديمة بلا تاريخ، وخدمة بتاريخ بدء كما تُحفظ الآن.
for (const dated of [false, true]) test("ح-1 (حكم المدير، خاصية): أي تسلسل من [إرجاع البداية، الاسم، الملاحظات، دفعة، إلغاء دفعة، خدمة بالمرة، إقفال شهر]: كل سطر من جانب المالك = جانب التقرير، واللقطات المقفلة لا تتغير" + (dated ? " (خدمة بتاريخ بدء، D-124)" : ""), () => {
  let steps = 0, okSteps = 0, namesAfterRecognition = 0, paid = 0, voided = 0, firstPay = 99;
  for (let seed = 1; seed <= 100; seed++) {
    let r = seed * 7919;
    const rand = (n: number) => { r = (r * 48271) % 2147483647; return r % n; };
    let s = add(pStable(), { entryDate: "2026-10-01", dueDate: P_MONTHS[1 + rand(2)] + "-01", boardingFee: [600, 0][rand(2)] }, "2026-10-01");
    s = (dated ? applyCommand : legacyServiceCommand)(s, admin, { action: "horse.services.save", id: H, requestId: "r31p_svc", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-10-02"));
    let mi = 0, dayOfMonth = 3;
    const frozen = new Map<string, string>();
    for (let step = 0; step < 16; step++) {
      const hasReceipt = s.income.some((x) => x.horseId === H && x.accountVersion && !["void", "replaced"].includes(x.status));
      // كل العمليات ممكنة من الخطوة الأولى (ومنها الدفعة والإلغاء)؛ الإلغاء حين يوجد سند، والإقفال قبل آخر شهر (وإلا تُختار دفعة).
      // الأوزان تُكثر «إقفال ثم إرجاع ثم حفظ» (الدفعة تقفل بداية الاحتساب).
      let op = (["start", "start", "start", "name", "name", "name", "notes", "pay", "void", "vet", "vet", "close", "close", "close"] as const)[rand(14)] as PStep["op"];
      if (op === "void" && !hasReceipt) op = "pay";
      if (op === "close" && mi + 1 >= P_MONTHS.length) op = "pay";
      let day = `${P_MONTHS[mi]}-${String(dayOfMonth).padStart(2, "0")}`;
      if (op === "close") { mi += 1; dayOfMonth = 2; day = `${P_MONTHS[mi]}-02`; }
      const stepData: PStep = op === "start" ? { op, due: P_MONTHS[rand(mi + 1)] + "-01" } : { op };
      const next = pRun(s, stepData, day, `${seed}_${step}`);
      steps++;
      if (next) {
        okSteps++;
        if (op === "name" && ((horse(s).priorBoarding || []) as Row[]).length) namesAfterRecognition++;
        if (op === "pay") { paid++; firstPay = Math.min(firstPay, step); }
        if (op === "void") voided++;
        s = next;
      }
      pCheck(s, day, P_MONTHS[mi], frozen, `بذرة ${seed} خطوة ${step} ${op}${next ? "" : " (رُفضت)"}`);
      dayOfMonth = Math.min(27, dayOfMonth + 1);
    }
  }
  seen("ح-1 خاصية [الخطوات، الناجحة، اسم ناجح بعد اعتراف، دفعات، إلغاءات، أول دفعة عند الخطوة]", [steps, okSteps, namesAfterRecognition, paid, voided, firstPay]);
  assert.ok(okSteps >= steps * 0.8, "أغلب الخطوات تنجح فعلًا");
  assert.ok(namesAfterRecognition >= 20, "حفظ اسم ناجح بعد اعتراف بأشهر سابقة 20 مرة على الأقل");
  assert.ok(paid >= 100 && voided >= 30, "دفعات وإلغاءات كثيرة");
  assert.equal(firstPay, 0, "الدفعة تقع من الخطوة الأولى");
});

const changesDueAt = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
test("م-1 (حكم المدير): «رصيد سابق» يبقى بمبلغه وتاريخه ما لم يتغير مبلغه صراحةً، أيًّا كان من يحفظ وما تغيّر معه", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const saved = { amount: 450, dueDate: "2026-10-31" };
  assert.deepEqual(horse(s).openingBalance, saved);
  // مالك الإسطبل يغيّر بداية الاحتساب دون أن يرسل الحقل، ثم يرسله بالمبلغ نفسه: الرصيد كما هو.
  const admin1 = edit(s, { dueDate: "2026-12-01" }, "2026-11-10");
  assert.deepEqual(horse(admin1).openingBalance, saved);
  assert.deepEqual(horse(edit(s, { dueDate: "2026-12-01", openingAmount: "450" }, "2026-11-10")).openingBalance, saved);
  assert.equal(horseAccount(admin1, horse(admin1), "2026-11-10").arrears, 450, "المتأخر لا ينقص بلا دفعة");
  // الموظف: تغيير البداية يُقبل والرصيد كما هو؛ ولا يغيّر المبلغ ولا يمحوه.
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): تغيير البداية من الموظف يحذف إيواء نوفمبر من الكشف (لم يحل) فيُرفض بقاعدة الموظف؛ والرصيد
  // يبقى بمبلغه وتاريخه في تعديل يقبله (الاسم).
  rejects(() => edit(s, { dueDate: "2026-12-01" }, "2026-11-10", employee), changesDueAt("600.00"));
  const emp = edit(s, { name: "نجمة الشمال" }, "2026-11-10", employee);
  assert.deepEqual(horse(emp).openingBalance, saved);
  rejects(() => edit(s, { dueDate: "2026-12-01", openingAmount: "500" }, "2026-11-10", employee), OPENING_BALANCE_ADMIN_ONLY);
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١): الفارغ «لم يُرسل» فيبقى الرصيد بمبلغه وتاريخه؛ والصفر الصريح من الموظف مرفوض.
  assert.deepEqual(horse(edit(s, { openingAmount: "" }, "2026-11-10", employee)).openingBalance, saved);
  rejects(() => edit(s, { openingAmount: 0 }, "2026-11-10", employee), OPENING_BALANCE_ADMIN_ONLY);
  // ومالك الإسطبل يصفّره صراحةً: يُمحى.
  assert.equal(horse(edit(s, { openingAmount: 0 }, "2026-11-10")).openingBalance, undefined);
  // ومالك الإسطبل يغيّر المبلغ صراحةً: يُحسب بتاريخ «آخر يوم قبل بداية الاحتساب».
  assert.deepEqual(horse(edit(s, { dueDate: "2026-12-01", openingAmount: "500" }, "2026-11-10")).openingBalance, { amount: 500, dueDate: "2026-11-30" });
});

// إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١ / د-م١): أُعيد بناء هذا الاختبار. سيناريوه الأول («رصيد سابق» 100 مدفوع، والتصحيح
// يجعل الدخول في شهر بداية الاحتساب) صار مرفوضًا بقاعدة «رصيد سابق والاحتساب من شهر الدخول لا يجتمعان»، برسالتها لا برسالة الشهر
// المدفوع. وحكم م-3 نفسه يُختبر على خيل بلا رصيد: الشهر المدفوع ديسمبر، والتصحيح يغيّر نوفمبر غير المدفوع.
test("م-3 (حكم المدير): بعد دفعات، تصحيح الدخول يُرفض فقط إن غيّر مطالبة شهر عليه تخصيص دفعة", () => {
  // (أ) السيناريو الأول: «رصيد سابق» 100 مسدد، والتصحيح إلى 5 ديسمبر يجعل الاحتساب من شهر الدخول: يُرفض برسالة الرصيد.
  let s = add(stable(), { entryDate: "2026-11-20", dueDate: "2026-12-01", boardingFee: 620, billingPolicy: "per_day", openingAmount: "100" }, "2026-12-01");
  s = pay(s, 100, "2026-12-02", "r31_m3_pay");
  // إسطبلي (الجولة ٣١، متابعة أحكام المدير): الرصيد هنا مقفل بالدفعة، فالرسالة لا تطلب تصفيره (كانت «صفّر الرصيد السابق أولًا»).
  rejects(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-03"), OPENING_LOCKED_100);
  // (ب) بلا رصيد: دخول 20 نوفمبر «بعدد أيام الإقامة»، و«أول كل شهر»، ودفعة ديسمبر وحده (620)، ونوفمبر مفتوح. التصحيح إلى 25 نوفمبر يغيّر نوفمبر غير
  // المدفوع وحده فيُقبل، وديسمبر المدفوع كما هو.
  let b = add(stable(), { entryDate: "2026-11-20", dueDate: "2026-11-20", boardingFee: 620, billingPolicy: "per_day", paymentTiming: "start" }, "2026-12-02"); // يُسجَّل في ديسمبر: لا تقرير مقفل لنوفمبر
  b = applyCommand(b, admin, { action: "income.pay", id: H, requestId: "r31_m3_dec", data: { paymentType: "arrears", periods: ["2026-12"], amount: 620,
    paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(b, horse(b)) } }, at("2026-12-02"));
  const month = (x: State, m: string, day = "2026-12-03") => horseAccount(x, horse(x), day).items.find((i) => i.kind === "boarding" && String(i.cycleKey).slice(0, 7) === m)!;
  assert.deepEqual([month(b, "2026-11").amount, month(b, "2026-11").paid, month(b, "2026-12").amount, month(b, "2026-12").paid], [227.33, 0, 620, 620]);
  const fixed = edit(b, { entryDate: "2026-11-25" }, "2026-12-03");
  assert.deepEqual([month(fixed, "2026-11").amount, month(fixed, "2026-12").amount, month(fixed, "2026-12").paid], [124, 620, 620]);
  // (ج) دفعة على نوفمبر نفسه: التصحيح الذي يغيّر نوفمبر يُرفض برسالة الشهر المدفوع (صادقة هنا).
  const paidNov = pay(fixed, 50, "2026-12-06", "r31_m3_pay2");
  assert.equal(month(paidNov, "2026-11", "2026-12-07").paid, 50);
  rejects(() => edit(paidNov, { entryDate: "2026-11-26" }, "2026-12-07"), ENTRY_DATE_PAID_MONTH);
  assert.equal(serverMessage(serverMessageKey(ENTRY_DATE_PAID_MONTH), "en"), "Correcting the arrival date would change the fees of a month with a recorded payment. Fees for paid months don't change.");
});

test("م-4 (حكم المدير): تاريخ دخول بعد بداية الاحتساب الفعلية يُرفض بدفعات أو بدونها؛ والخيل الجديد بدخول قادم كما كان", () => {
  const BEFORE = "بداية احتساب رسوم الإيواء لا تسبق شهر دخول الخيل";
  let s = add(stable(), { entryDate: "2026-11-01", dueDate: "2026-11-01", paymentTiming: "start" }, "2026-11-01");
  rejects(() => edit(s, { entryDate: "2026-12-05" }, "2026-11-03"), BEFORE); // بلا دفعة
  s = pay(s, 1200, "2026-12-02", "r31_m4_pay");
  assert.equal(horse(s).dueDate, "2027-01-01", "dueDate المخزن أول دورة لم تُسدَّد");
  rejects(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-03"), BEFORE);
  rejects(() => edit(s, { entryDate: "2027-01-10" }, "2026-12-03"), BEFORE);
  assert.equal(horse(edit(s, { entryDate: "2026-11-02" }, "2026-12-03")).entryDate, "2026-11-02", "تصحيح داخل شهر البداية بلا أثر مقبول");
  // خيل جديد يصل بعد أيام: يُقبل ببداية في شهر وصوله، ويُرفض ببداية قبله (القاعدة القائمة قبل الجولة).
  const fresh = add(stable(), { entryDate: "2027-01-10", dueDate: "2027-01-10" }, "2026-12-03");
  assert.equal(horse(fresh).entryDate, "2027-01-10");
  rejects(() => add(stable(), { entryDate: "2027-01-10", dueDate: "2026-12-01" }, "2026-12-03"), BEFORE);
});

test("م-2 (حكم المدير): تعديل الرسوم وحدها لا يقدّم أساسًا مجدولًا، وتعديل الأساس وحده لا يقدّم رسومًا مجدولة (بمبالغ يناير وفبراير)", () => {
  // خيل يصل 16 يناير (شهر جزئي: 16 يومًا من 31)، فأساس يناير يظهر في مبلغه.
  const base = () => add(stable(), { entryDate: "2027-01-16", dueDate: "2027-01-16", boardingFee: 620, paymentTiming: "end" }, "2026-12-10");
  const amounts = (x: State) => ["2027-01", "2027-02"].map((m) => monthTotal(items(x, "2026-12-11", "2027-02-28").filter((i) => i.kind === "boarding"), m, "boarding"));
  const terms = (x: State) => ["2027-01", "2027-02"].map((m) => [boardingTerms(horse(x), m).fee, boardingTerms(horse(x), m).policy]);
  // (أ) الأساس «بالأيام» مجدول من فبراير، ثم الرسوم 930 من يناير: يناير 930 للشهر كاملًا، وفبراير 930 بالأيام.
  let a = edit(base(), { billingPolicy: "per_day", feeFromMonth: "2027-02" }, "2026-12-11");
  a = edit(a, { boardingFee: 930, feeFromMonth: "2027-01" }, "2026-12-11");
  assert.deepEqual(terms(a), [[930, "full_month"], [930, "per_day"]]);
  assert.deepEqual(amounts(a), [930, 930]);
  // (ب) الرسوم 930 مجدولة من فبراير، ثم الأساس «بالأيام» من يناير: يناير 620 بالأيام (16 يومًا = 320)، وفبراير 930 بالأيام.
  let b = edit(base(), { boardingFee: 930, feeFromMonth: "2027-02" }, "2026-12-11");
  b = edit(b, { billingPolicy: "per_day", feeFromMonth: "2027-01" }, "2026-12-11");
  assert.deepEqual(terms(b), [[620, "per_day"], [930, "per_day"]]);
  assert.deepEqual(amounts(b), [320, 930]);
});

test("ن-4: خيل رسومه صفر وخدمته الشهرية مدفوع منها هذا الشهر: تغيير الأساس لا يسري من الشهر الحالي", () => {
  let s = stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>);
  s = add(s, { entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 0, billingPolicy: "per_day" }, "2026-12-01");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31_n4_svc", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-12-01"));
  s = pay(s, 50, "2026-12-03", "r31_n4_pay");
  rejects(() => edit(s, { billingPolicy: "full_month", feeFromMonth: "2026-12" }, "2026-12-04"), FEE_FROM_CURRENT_PAID);
  assert.equal(boardingTerms(horse(edit(s, { billingPolicy: "full_month", feeFromMonth: "2027-01" }, "2026-12-04")), "2027-01").policy, "full_month");
});

// ── الإصلاح الثالث (dl/r31-review.md «الدورة الثانية»، وdl/r31b-codex-review.md، وأحكام المدير) ──
const OPENING_ADMIN_450 = "على هذا الخيل «رصيد سابق» 450.00 ر.س. صفّر الرصيد السابق أولًا، ثم غيّر بداية الاحتساب.";
const OPENING_LOCKED_100 = "على هذا الخيل «رصيد سابق» 100.00 ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو ألغِ الدفعات أولًا ثم صفّر الرصيد السابق.";
const OPENING_BEFORE_DATE_450 = "على هذا الخيل «رصيد سابق حتى 2026-10-31» 450.00 ر.س. اختر بداية احتساب بعد هذا التاريخ، أو صفّر الرصيد السابق أولًا.";
const OPENING_STAFF_450 = "على هذا الخيل «رصيد سابق» 450.00 ر.س. اطلب من مالك الإسطبل أو نائبه تصفيره أولًا، ثم غيّر بداية الاحتساب.";

test("د-ح١ / د-م١ (حكم المدير): «رصيد سابق» والاحتساب من شهر الدخول لا يجتمعان، والحقل المخفي لا يغيّر مالًا", () => {
  // دخول 5 سبتمبر، وبداية الاحتساب 1 نوفمبر، و«رصيد سابق» 450 بتاريخ 31 أكتوبر، بلا دفعات.
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const saved = { amount: 450, dueDate: "2026-10-31" };
  // الحقل الغائب أو الفارغ «لم يُرسل»: يبقى المبلغ والتاريخ، أيًّا كان من يحفظ.
  for (const [value, actor] of [[undefined, admin], ["", admin], [null, admin], [undefined, employee], ["", employee]] as const)
    assert.deepEqual(horse(edit(s, { notes: "حفظ", ...(value === undefined ? {} : { openingAmount: value }) }, "2026-11-03", actor)).openingBalance, saved);
  // تصحيح الدخول إلى 1 نوفمبر (فتصير البداية في شهر الدخول) وحده: يُرفض برسالة تطلب تصفيره أولًا.
  rejects(() => edit(s, { entryDate: "2026-11-01" }, "2026-11-10"), OPENING_ADMIN_450);
  rejects(() => edit(s, { entryDate: "2026-11-01", openingAmount: "" }, "2026-11-10"), OPENING_ADMIN_450);
  // إرجاع البداية إلى شهر الدخول: مالك الإسطبل برسالته، والموظف برسالة تطلب مالك الإسطبل أو نائبه (لا يصفّره أبدًا).
  rejects(() => edit(s, { dueDate: "2026-09-05" }, "2026-11-10"), OPENING_ADMIN_450);
  rejects(() => edit(s, { dueDate: "2026-09-05" }, "2026-11-10", employee), OPENING_STAFF_450);
  rejects(() => edit(s, { dueDate: "2026-09-05", openingAmount: "0" }, "2026-11-10", employee), OPENING_BALANCE_ADMIN_ONLY);
  // إرجاعها إلى أكتوبر (بعد شهر الدخول لكن قبل تاريخ الرصيد): الرصيد يغطي أكتوبر المحسوب، فيُرفض كذلك.
  // إسطبلي (الجولة ٣١، متابعة أحكام المدير): القيد معتمد برسالة مستقلة تذكر تاريخ الرصيد (كانت رسالة شهر الدخول نفسها).
  rejects(() => edit(s, { dueDate: "2026-10-01" }, "2026-11-10"), OPENING_BEFORE_DATE_450);
  // والحفظ نفسه بتصفير صريح من مالك الإسطبل: يُقبل، والرصيد يُمحى، والكشف من سبتمبر.
  const cleared = edit(s, { dueDate: "2026-09-05", openingAmount: "0" }, "2026-11-10");
  assert.equal(horse(cleared).openingBalance, undefined);
  assert.equal(horseAccount(cleared, horse(cleared), "2026-11-10").items.some((x) => x.kind === "opening"), false);
  // والرسالتان بالعربية والإنجليزية (مصطلح القاموس «Opening balance»).
  assert.equal(renderServerMessage(describeServerMessage(OPENING_ADMIN_450), "en"),
    "This horse has an opening balance of SAR 450.00. Clear the opening balance first, then change the billing start.");
  assert.equal(renderServerMessage(describeServerMessage(OPENING_STAFF_450), "en"),
    "This horse has an opening balance of SAR 450.00. Ask the stable owner or deputy stable owner to clear it first, then change the billing start.");
  // تقديم البداية بعد تاريخ الرصيد (ديسمبر) لا يمسه الحكم: يُقبل والرصيد كما هو.
  assert.deepEqual(horse(edit(s, { dueDate: "2026-12-01" }, "2026-11-10")).openingBalance, saved);
});

test("د-ح١ (النموذج): الحقل يبقى ظاهرًا لرصيد محفوظ، وسبب الرفض يظهر قبل الحفظ من فحص الخادم نفسه", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const values = { ...horse(s), openingAmount: "450" };
  const before = horseFormCheck(s, { ...values, entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-10");
  const staff = horseFormCheck(s, { ...values, dueDate: "2026-09-05" }, "2026-11-10", "employee");
  seen("د-ح١ النموذج [مالك الإسطبل، الموظف]", [before, staff]);
  assert.equal(before.problem, OPENING_ADMIN_450);
  assert.equal(staff.problem, OPENING_STAFF_450);
  // والطلب الذي يرسله النموذج لا يحمل فارغًا يمحو؛ والحفظ بالطلب نفسه يُرفض بالسبب المعروض.
  const payload = horseFormPayload(s, horse(s), { ...values, entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-10", "admin");
  assert.equal(payload.openingAmount, "450");
  rejects(() => applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r31_f3_form", data: payload }, at("2026-11-10")), OPENING_ADMIN_450);
  // الحقل في المكوّن: ظاهر لرصيد محفوظ ولو كانت البداية في شهر الدخول.
  const source = readFileSync(new URL("../src/billing-start.tsx", import.meta.url), "utf8");
  assert.ok(source.includes("(openingBalanceAllowed(entry, start) || storedOpening)") && source.includes("check.problem"));
});

test("د-م٢ (حكم المدير): أول أمر في ديسمبر ونوفمبر مفتوح في حالة النموذج: المعاينة 600 و200، والحفظ يعترف بهما بالضبط", () => {
  let s = add(stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>),
    { entryDate: "2026-11-10", dueDate: "2026-12-01" }, "2026-11-10");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31_f3_pool", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-11-10"));
  assert.equal(s.financialPeriods.find((p) => p.id === "2026-11")?.closed, false, "نوفمبر مفتوح في حالة النموذج");
  const preview = closedMonthsCharge(s, { ...horse(s), dueDate: "2026-11-10" }, "2026-12-02");
  const saved = edit(s, { dueDate: "2026-11-10" }, "2026-12-02");
  const entries = ((horse(saved).priorBoarding || []) as Row[]).map((e) => [e.month, e.recognizedIn, e.boarding, e.services]);
  seen("د-م٢ [المعاينة، المثبت]", [preview, entries]);
  assert.deepEqual([preview!.months, preview!.amount, preview!.services], [["2026-11"], 600, 200]);
  assert.deepEqual(entries, [["2026-11", "2026-12", 600, 200]]);
  assert.deepEqual(closedMonthsLines(preview!, "2026-12").length, 2, "كل مبلغ في سطره باسمه");
  // ونسخة المعاينة لا تغيّر حالة النموذج نفسها.
  assert.equal(s.financialPeriods.find((p) => p.id === "2026-11")?.closed, false);
});

test("د-م٣ (حكم المدير): التحذير = النقص الكلي في المستحق الذي حلّ موعده (المحذوف والمنقوص)، من الطلب كاملًا", () => {
  // خدمة شهرية 310 «بعدد أيام الإقامة»، و«أول كل شهر»، ورسوم إيواء 0، في 20 يناير: تصحيح الدخول والبداية إلى 16 يناير.
  let s = add(stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 310, unit: "" }] } as Partial<State>),
    { entryDate: "2027-01-01", dueDate: "2027-01-01", boardingFee: 0, billingPolicy: "per_day", paymentTiming: "start" }, "2027-01-01");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31_f3_pool310", data: { services: [{ serviceId: "pool", price: 310 }] } }, at("2027-01-01"));
  const owedOn = (x: State) => { const a = horseAccount(x, horse(x), "2027-01-20"); return Math.round((a.arrears + a.dueNow) * 100) / 100; };
  // الطلب كاملًا: التاريخان ومعهما الاسم والملاحظات (كل الحقول المعدلة).
  const values = { ...horse(s), entryDate: "2027-01-16", dueDate: "2027-01-16", name: "نجمة الشمال", notes: "تصحيح" };
  const check = horseFormCheck(s, values, "2027-01-20");
  const saved = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "r31_f3_save310",
    data: horseFormPayload(s, horse(s), values, "2027-01-20", "admin") }, at("2027-01-20"));
  seen("د-م٣ [المستحق قبل، التحذير، المستحق بعد]", [owedOn(s), check, owedOn(saved)]);
  assert.deepEqual([owedOn(s), check.amount, owedOn(saved)], [310, 150, 160]);
  assert.equal(check.warning, "سيُزال من الكشف مبلغ حلّ موعده: 150.00 ر.س عن يناير 2027.");
  // تعديل لا يمس المستحق (الاسم وحده): لا تحذير.
  assert.deepEqual(horseFormCheck(s, { ...horse(s), name: "اسم آخر" }, "2027-01-20"), { warning: "", problem: "", amount: 0 });
});

test("د-م٤ (حكم المدير): الموظف لا يحفظ تعديلًا يُزيل مستحقًا حلّ موعده أو يُنقصه؛ مالك الإسطبل يحفظه مع التحذير", () => {
  let s = add(stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 200, unit: "" }] } as Partial<State>),
    { boardingFee: 0, paymentTiming: "start", entryDate: "2026-12-01", dueDate: "2026-12-01" }, "2026-12-01");
  s = legacyServiceCommand(s, admin, { action: "horse.services.save", id: H, requestId: "r31_f3_pool200", data: { services: [{ serviceId: "pool", price: 200 }] } }, at("2026-12-01"));
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير A): الرسالة صارت «يغيّر» (التغيير في الاتجاهين وبين المالكين) بدل «يُزيل»؛ المبلغ 200 كما هو.
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): نص قاعدة الموظف صار «مبلغًا مسجّلًا في كشف الحساب» (المقياس كل البنود)؛ المبلغ كما هو.
  const MESSAGE = "هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (200.00 ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.";
  rejects(() => edit(s, { dueDate: "2027-01-01" }, "2026-12-20", employee), MESSAGE);
  assert.equal(renderServerMessage(describeServerMessage(MESSAGE), "en"),
    "This change alters an amount recorded in the statement (SAR 200.00). Ask the stable owner or deputy stable owner to make it.");
  // النموذج يعرض الرسالة للموظف قبل الحفظ، ولمالك الإسطبل التحذير بالمبلغ نفسه، وحفظه مقبول.
  const values = { ...horse(s), dueDate: "2027-01-01" };
  assert.equal(horseFormCheck(s, values, "2026-12-20", "employee").problem, MESSAGE);
  assert.equal(horseFormCheck(s, values, "2026-12-20").amount, 200);
  assert.equal(horse(edit(s, { dueDate: "2027-01-01" }, "2026-12-20")).dueDate, "2027-01-01");
  // وتعديل الموظف الذي لا يمس مبلغًا في الكشف يُقبل: الاسم.
  assert.equal(horse(edit(s, { name: "نجمة الشمال" }, "2026-12-20", employee)).name, "نجمة الشمال");
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): تقديم البداية قبل حلول الموعد (10 ديسمبر و«آخر كل شهر») يحذف إيواء ديسمبر 600 من الكشف فيُرفض
  // (كان يُقبل لأن المقياس ما حلّ موعده وحده).
  const end = add(stable(), { entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "end" }, "2026-12-01");
  rejects(() => edit(end, { dueDate: "2027-01-01" }, "2026-12-10", employee), changesDueAt("600.00"));
});

test("Cx٢-٨: منع بداية الحسابات بعد شهر مقفل يذكر الخيل والمبلغ حين يجتمع السببان، ومع نوفمبر مفتوح رسالة المتبقي كما هي", () => {
  // «نجمة» عليها إيواء نوفمبر 600 وخدمة 250 بلا دفعة.
  const make = (close: boolean) => {
    let s = add(stable(false, { services: [{ id: "vet", kind: "horse", name: "بيطار", billing: "per_use", price: 250, unit: "session" }] } as Partial<State>),
      { entryDate: "2026-11-01", dueDate: "2026-11-01" }, "2026-11-01");
    s = applyCommand(s, admin, { action: "service.record", requestId: "r31_f3_vet", data: { serviceId: "vet", horseId: H, date: "2026-11-05", quantity: 1, expectedUnitPrice: 250 } }, at("2026-11-05"));
    return close ? applyCommand(s, admin, { action: "finance.rollover", requestId: "r31_f3_roll" }, at("2026-12-02")) : s;
  };
  const open = accountingStartProblem(make(false), "2026-12", "2026-11-30").problem;
  const closed = accountingStartProblem(make(true), "2026-12", "2026-12-02").problem;
  seen("Cx٢-٨ [نوفمبر مفتوح، نوفمبر مقفل]", [open, closed]);
  assert.equal(open, accountingStartDropsCharge("نجمة", 850));
  assert.equal(closed, "أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل، ويُسقط التقديم من كشف «نجمة» مبلغًا متبقيًا 850.00 ر.س");
  assert.equal(renderServerMessage(describeServerMessage(closed), "en"),
    "Months before this one are closed. Accounts cannot start after a closed month, and this would drop an outstanding 850.00 SAR from the account statement of “نجمة”.");
  // بلا متبقٍ يُسقطه التقديم: رسالة الإقفال وحدها كما كانت.
  const paidUp = (() => { const s = make(true); return applyCommand(s, admin, { action: "income.pay", id: H, requestId: "r31_f3_payall", data: { paymentType: "partial",
    periods: [], amount: 850, paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, at("2026-12-02")); })();
  assert.notEqual(accountingStartProblem(paidUp, "2026-12", "2026-12-02").problem.includes("نجمة"), true);
});

// ── متابعة أحكام المدير على ملاحظات الإصلاح الثالث ──
test("القيد المعتمد: بداية احتساب بعد شهر الدخول لكن لا بعد تاريخ «رصيد سابق»: رسالة مستقلة تذكر تاريخ الرصيد", () => {
  // دخول 5 سبتمبر، والبداية 1 نوفمبر، و«رصيد سابق» 450 حتى 31 أكتوبر. إرجاع البداية إلى 1 أكتوبر أو 15 أكتوبر يُرفض.
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  rejects(() => edit(s, { dueDate: "2026-10-01" }, "2026-11-10"), OPENING_BEFORE_DATE_450);
  rejects(() => edit(s, { dueDate: "2026-10-15" }, "2026-11-10"), OPENING_BEFORE_DATE_450);
  rejects(() => edit(s, { dueDate: "2026-10-01" }, "2026-11-10", employee),
    "على هذا الخيل «رصيد سابق حتى 2026-10-31» 450.00 ر.س. اختر بداية احتساب بعد هذا التاريخ، أو اطلب من مالك الإسطبل أو نائبه تصفيره أولًا.");
  assert.equal(renderServerMessage(describeServerMessage(OPENING_BEFORE_DATE_450), "en"),
    "This horse has an opening balance through 2026-10-31 of SAR 450.00. Choose a billing start after that date, or clear the opening balance first.");
  // النموذج يعرض النص نفسه قبل الحفظ.
  assert.equal(horseFormCheck(s, { ...horse(s), openingAmount: "450", dueDate: "2026-10-01" }, "2026-11-10").problem, OPENING_BEFORE_DATE_450);
  // البداية بعد تاريخ الرصيد مقبولة، وتصفيره الصريح في الحفظ نفسه يقبل أكتوبر.
  assert.equal(horse(edit(s, { dueDate: "2026-12-01" }, "2026-11-10")).openingBalance.dueDate, "2026-10-31");
  assert.equal(horse(edit(s, { dueDate: "2026-10-01", openingAmount: 0 }, "2026-11-10")).openingBalance, undefined);
});

test("رصيد مقفل بدفعات: الرفض باقٍ، والرسالة لا تطلب ما لا يمكن (غير المقفل: الرسالة القديمة)، والنموذج يعرض النص نفسه", () => {
  // دخول 20 نوفمبر، والبداية 1 ديسمبر، و«رصيد سابق» 100 حتى 30 نوفمبر.
  const base = add(stable(), { entryDate: "2026-11-20", dueDate: "2026-12-01", openingAmount: "100" }, "2026-12-01");
  // غير مقفل (بلا دفعات): تصحيح الدخول إلى 5 ديسمبر يُرفض برسالة «صفّر الرصيد السابق أولًا».
  rejects(() => edit(base, { entryDate: "2026-12-05" }, "2026-12-03"),
    "على هذا الخيل «رصيد سابق» 100.00 ر.س. صفّر الرصيد السابق أولًا، ثم غيّر بداية الاحتساب.");
  // مقفل (دفعة مسجلة): رسالة الرصيد المقفل، لمالك الإسطبل وللموظف.
  const s = pay(base, 100, "2026-12-02", "r31_lock_pay");
  rejects(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-03"), OPENING_LOCKED_100);
  const staff = "على هذا الخيل «رصيد سابق» 100.00 ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو اطلب من مالك الإسطبل أو نائبه إلغاء الدفعات ثم تصفيره.";
  rejects(() => edit(s, { entryDate: "2026-12-05" }, "2026-12-03", employee), staff);
  assert.equal(renderServerMessage(describeServerMessage(OPENING_LOCKED_100), "en"),
    "This horse has an opening balance of SAR 100.00 with recorded payments, so it cannot be cleared now. Keep the billing start as it is, or cancel the payments first and then clear the opening balance.");
  assert.equal(renderServerMessage(describeServerMessage(staff), "en"),
    "This horse has an opening balance of SAR 100.00 with recorded payments, so it cannot be cleared now. Keep the billing start as it is, or ask the stable owner or deputy stable owner to cancel the payments and then clear it.");
  // مسار بداية الاحتساب على خيل مقفل: يُرفض قبله بقفل البداية بعد الدفعات، ولا يطلب تصفير الرصيد.
  assert.throws(() => edit(s, { dueDate: "2026-11-20" }, "2026-12-03"), (e: Error) =>
    e.message === "موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات" && !e.message.includes("صفّر"));
  // النموذج يعرض النص نفسه قبل الحفظ (مسار الخيل المقفل: بداية الاحتساب للقراءة، ويُفحص التصحيح نفسه).
  const values = { ...horse(s), entryDate: "2026-12-05" };
  assert.equal(horseFormCheck(s, values, "2026-12-03").problem, OPENING_LOCKED_100);
  assert.equal(horseFormCheck(s, values, "2026-12-03", "employee").problem, staff);
});

test("الموظف وشهر مقفل: فحص النموذج على حالته (بلا تقارير مقفلة) قد يختلف، ورسالة الخادم هي التي تصله", () => {
  // «بعدد أيام الإقامة» من 10 نوفمبر، ونوفمبر مقفل بـ420 في تقريره. الموظف يصحح الدخول إلى 12 نوفمبر.
  const d = add(stable(), { entryDate: "2026-11-10", dueDate: "2026-11-10", billingPolicy: "per_day" }, "2026-11-10");
  const closed = edit(d, { notes: "إقفال نوفمبر" }, "2026-12-02");
  assert.equal(closed.financialPeriods.find((p) => p.id === "2026-11")?.closed, true);
  const view = visibleState(closed, employee);
  assert.equal(view.financialPeriods.length, 0, "حالة الموظف بلا تقارير مقفلة");
  const preview = horseFormCheck(view, { ...horse(view), entryDate: "2026-11-12" }, "2026-12-02", "employee");
  // الخادم هو المرجع: يرفض بحارس التقرير المقفل، وهذه الرسالة (بالعربية والإنجليزية) هي ما يُعرض للموظف عند الحفظ.
  let message = "";
  try { edit(closed, { entryDate: "2026-11-12" }, "2026-12-02", employee); } catch (e) { message = (e as Error).message; }
  seen("الموظف وشهر مقفل [فحص النموذج، رسالة الخادم]", [preview.problem, message]);
  assert.equal(message, CLOSED_CLAIM_CHANGED);
  assert.notEqual(preview.problem, CLOSED_CLAIM_CHANGED, "الفحص المسبق على حالة الموظف لا يرى التقرير المقفل");
  assert.equal(renderServerMessage(describeServerMessage(message), "ar"), CLOSED_CLAIM_CHANGED);
  assert.ok(renderServerMessage(describeServerMessage(message), "en"));
});

// ── الإصلاح الرابع: أحكام المدير A–E على ملاحظات Codex للإصلاح الثالث (tests/round31-codex-pass3.test.ts) ──
const deputy: Actor = { uid: "deputy", role: "admin", displayName: "نائب مالك الإسطبل" };
// إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): نص قاعدة الموظف صار «مبلغًا مسجّلًا في كشف الحساب» (المقياس كل البنود)؛ المبلغ كما هو.
const changesDue = (amount: string) => `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amount} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
const twoOwners = (extra: Partial<State> = {}) => stable(false, { owners: [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }], ...extra });
const dueOf = (s: State, ownerId: string, day: string) => Math.round(s.horses.filter((h) => h.ownerId === ownerId)
  .reduce((n, h) => { const x = horseAccount(s, h, day); return n + x.arrears + x.dueNow; }, 0) * 100) / 100;

test("الإصلاح الرابع A: الموظف لا يغيّر لأي مالك مجموع ما حلّ موعده: نقل 600 بين مالكين، وارتفاع 160 ← 310", () => {
  // نقل المالك: 600 حلّ موعدها على فهد (مقدمًا) ← سعد. الموظف يُرفض بأكبر فرق لمالك (600)، والنموذج يعرض الرسالة قبل الحفظ.
  const s = add(twoOwners(), { entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "start" }, "2026-12-01");
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١): تغيير مالك خيل له بنود في كشفه صار يُرفض للموظف قبل الحارس A، برسالة قفل المالك
  // (ولو لم يحل موعد شيء)؛ كان يُرفض هنا بالحارس A (600). والنموذج يعرض الرسالة نفسها قبل الحفظ.
  // إسطبلي (الجولة ٣٢، N-04، الصف 3): نص الرسالة المعتمد يذكر الحجز برسوم أيضًا (كان: «…بنود في كشف الحساب لمالك الإسطبل أو نائبه.»).
  const OWNER_LOCKED = "تغيير مالك خيل له بنود في كشف الحساب أو حجز برسوم لمالك الإسطبل أو نائبه.";
  rejects(() => edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-20", employee), OWNER_LOCKED);
  assert.equal(horseFormCheck(s, { ...horse(s), ownerId: "saad", ownerTransfer: "move" }, "2026-12-20", "employee").problem, OWNER_LOCKED);
  assert.equal(renderServerMessage(describeServerMessage(changesDue("600.00")), "en"),
    "This change alters an amount recorded in the statement (SAR 600.00). Ask the stable owner or deputy stable owner to make it.");
  // مالك الإسطبل يحفظه: فهد 600 ← 0، وسعد 0 ← 600.
  const moved = edit(s, { ownerId: "saad", ownerTransfer: "move" }, "2026-12-20");
  assert.deepEqual([dueOf(moved, "fahad", "2026-12-20"), dueOf(moved, "saad", "2026-12-20")], [0, 600]);
  // ارتفاع: «بعدد أيام الإقامة» من 16 يناير مع المسبح 310 شهريًا (160 حلّت)، وتصحيح الدخول إلى 1 يناير يرفعه إلى 310 (الفرق 150).
  let p = add(stable(false, { services: [{ id: "pool", kind: "horse", name: "المسبح", billing: "monthly", price: 310, unit: "" }] } as Partial<State>),
    { entryDate: "2027-01-16", dueDate: "2027-01-16", boardingFee: 0, billingPolicy: "per_day", paymentTiming: "start" }, "2027-01-16");
  p = legacyServiceCommand(p, admin, { action: "horse.services.save", id: H, requestId: "r31_f4_pool310", data: { services: [{ serviceId: "pool", price: 310 }] } }, at("2027-01-16"));
  const rise = { entryDate: "2027-01-01", dueDate: "2027-01-01" };
  rejects(() => edit(p, rise, "2027-01-20", employee), changesDue("150.00"));
  assert.equal(horseFormCheck(p, { ...horse(p), ...rise }, "2027-01-20", "employee").problem, changesDue("150.00"));
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير على العلم ١): كان يثبت صمت النموذج. صار لمالك الإسطبل ونائبه سطر تنبيه قبل الحفظ
  // بالرقمين (160 ← 310)، في مكان تحذير النقص، والحفظ مقبول بالرقم نفسه.
  assert.equal(dueOf(edit(p, rise, "2027-01-20", deputy), "fahad", "2027-01-20"), 310);
  assert.deepEqual(horseFormCheck(p, { ...horse(p), ...rise }, "2027-01-20"),
    { warning: "بهذا التعديل يرتفع ما حلّ موعده على هذا الخيل من 160.00 إلى 310.00 ر.س.", problem: "", amount: 0 });
  assert.equal(translate("en", "billingStartRaisesDue", { before: "160", after: "310" }),
    "With this change, the amount already due on this horse rises from SAR 160 to SAR 310.");
  // تعديل لا يغيّر المستحق (الاسم وحده): لا سطر.
  assert.deepEqual(horseFormCheck(p, { ...horse(p), name: "اسم آخر" }, "2027-01-20"), { warning: "", problem: "", amount: 0 });
  // تعديل الموظف الذي لا يغيّر مستحقًا حلّ موعده يُقبل (الاسم والملاحظات).
  assert.equal(horse(edit(s, { name: "نجمة الشمال", notes: "تعديل" }, "2026-12-20", employee)).name, "نجمة الشمال");
});

test("الإصلاح الرابع B: الموظف يعرف أي الأشهر مقفلة (المعرّفات وحدها)، فمعاينة خيل جديد في نوفمبر المقفل = الحفظ (600)", () => {
  let s = add(stable(), { entryDate: "2026-10-01", dueDate: "2026-10-01" }, "2026-10-01");
  s = applyCommand(s, admin, { action: "finance.rollover", requestId: "r31_f4_roll1" }, at("2026-11-02"));
  s = applyCommand(s, admin, { action: "finance.rollover", requestId: "r31_f4_roll2" }, at("2026-12-02"));
  const view = visibleState(s, employee);
  // العزل: لا تقارير ولا أرقام منها؛ فقط قائمة نصوص معرّفات الأشهر المقفلة.
  assert.deepEqual([view.financialPeriods, view.financialReports], [[], []]);
  assert.ok(Array.isArray(view.closedMonths) && view.closedMonths.includes("2026-11"));
  assert.ok(view.closedMonths!.every((m) => typeof m === "string" && /^\d{4}-\d{2}$/.test(m)));
  assert.equal(visibleState(s, admin).closedMonths, undefined, "مالك الإسطبل يقرأ الفترات نفسها");
  // معاينة الموظف على حالته = ما يثبته الخادم.
  const values = horseData({ name: "مهرة", entryDate: "2026-11-05", dueDate: "2026-11-05" });
  const preview = closedMonthsCharge(view, values, "2026-12-03");
  const saved = applyCommand(s, employee, { action: "horse.save", requestId: "r31_f4_new", data: values }, at("2026-12-03"));
  const boarding = ((saved.horses.find((h) => h.id === "r31_f4_new")!.priorBoarding || []) as Row[]).reduce((n, e) => n + Number(e.boarding || 0), 0);
  assert.deepEqual([preview?.amount, boarding], [600, 600]);
  // حالة التطبيق: closedMonths تصل من كشف التشغيل (ensureProfile) فوق حالة بلا فترات، والمعاينة نفسها.
  const client = { ...view, closedMonths: ["2026-10", "2026-11"] } as State;
  assert.equal(closedMonthsCharge(client, values, "2026-12-03")?.amount, 600);
});

test("الإصلاح الرابع D: الإنشاء لا يستبدل خيلًا قائمًا لأي فاعل؛ والمستحق يبقى 600", () => {
  // خيل من طلب إيواء مقبول (المعرّف request_<id>)، ثم طلب إنشاء مصطنع معرّف عمليته يساوي معرّف الخيل.
  let s = applyCommand(stable(), owner, { action: "request.create", requestId: "r31f4req", data: { horseName: "مهرة", age: "3", requestType: "boarding", paymentTiming: "start" } }, at("2026-12-01"));
  s = applyCommand(s, admin, { action: "request.review", id: "r31f4req", requestId: "r31f4req_rev", data: { status: "awaiting_owner_approval", boardingFee: 600 } }, at("2026-12-01"));
  s = applyCommand(s, owner, { action: "request.accept", id: "r31f4req", requestId: "r31f4req_acc", data: { expectedOffer: 1, expectedDay: "2026-12-01" } }, at("2026-12-01"));
  const hid = "request_r31f4req", existing = () => s.horses.find((h) => h.id === hid)!;
  const before = dueOf(s, "fahad", "2026-12-31");
  const crafted = horseData({ name: "بديل", boardingFee: 0, entryDate: "2026-12-01", dueDate: "2026-12-01" });
  const EXISTS = "يوجد خيل بهذا المعرّف؛ افتح الخيل وعدّله بدل إضافته من جديد";
  for (const actor of [employee, admin, deputy])
    rejects(() => applyCommand(s, actor, { action: "horse.save", requestId: hid, data: crafted }, at("2026-12-02")), EXISTS);
  assert.deepEqual([existing().name, before], ["مهرة", 600]);
  assert.equal(serverMessageKey(EXISTS), "horseIdExists");
  assert.equal(serverMessage("horseIdExists", "en"), "A horse with this ID already exists. Open the horse and edit it instead of adding it again.");
});

test("الإصلاح الرابع E: النموذج يحمل بصمة الخيل حين فُتح؛ تصفير النائب ثم حفظ نموذج مالك الإسطبل القديم يُرفض والرصيد يبقى 0", () => {
  const s = add(stable(), { entryDate: "2026-09-05", dueDate: "2026-11-01", openingAmount: "450" }, "2026-11-02");
  const opened = horse(s);
  const cleared = edit(s, { openingAmount: "0" }, "2026-11-03", deputy);
  assert.equal(horse(cleared).openingBalance, undefined);
  const STALE = "تغيّرت بيانات هذا الخيل بعد فتح النموذج. أغلق النموذج وافتحه من جديد ثم عدّل.";
  const payload = horseFormPayload(s, opened, { ...opened, openingAmount: "450", notes: "ملاحظة" }, "2026-11-04", "admin");
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ١): البصمة تجزئة حقول النموذج المحفوظة، لا updatedAt.
  assert.equal(payload.expectedRevision, horseFormRevision(opened));
  rejects(() => applyCommand(cleared, admin, { action: "horse.save", id: H, requestId: "r31_f4_stale", data: payload }, at("2026-11-04")), STALE);
  assert.equal(horse(cleared).openingBalance, undefined, "الرصيد يبقى 0");
  assert.equal(serverMessage("horseChangedSinceOpened", "en"), "This horse's details changed after the form was opened. Close the form, open it again, then make your change.");
  // نموذج فُتح بعد التصفير يحفظ، وفحص النموذج قبل الحفظ لا يعرض رفضًا (البصمة من الحالة نفسها).
  const fresh = horse(cleared);
  const ok = applyCommand(cleared, admin, { action: "horse.save", id: H, requestId: "r31_f4_fresh",
    data: horseFormPayload(cleared, fresh, { ...fresh, notes: "ملاحظة" }, "2026-11-04", "admin") }, at("2026-11-04"));
  assert.equal(horse(ok).notes, "ملاحظة");
  assert.equal(horseFormCheck(cleared, { ...fresh, notes: "ملاحظة" }, "2026-11-04").problem, "");
});
