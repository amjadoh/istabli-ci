// إسطبلي (الجولة ٣٠، ق-1، قرار أمجد ٢ ديسمبر، approved-decisions.md:129): خيل تبدأ رسوم إيوائه من شهر مقفل.
// التقارير المقفلة تبقى كما هي، وكشف المالك يطالب برسوم تلك الأشهر، ورسومها تُعترف إيرادًا في الشهر الحالي سطرًا مستقلًا
// «رسوم إيواء عن أشهر سابقة». والرئيسية والتقرير وكشف المالك على رقم واحد، وإقفال الشهر الحالي لاحقًا يحفظ السطر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { financialSummary, horseFinance, monthMovement } from "../functions/src/finance";
import { incomeStatement } from "../functions/src/home-summary";
import { PRIOR_BOARDING_LOCKED } from "../functions/src/prior-boarding";
import { serverMessageKey, serverMessage } from "../functions/src/server-messages";
import { closedMonthsCharge, earliestBillingMonth, arrivalHiddenReason } from "../src/billing-start";
import { reportData } from "../src/report-data";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const DEC = "2026-12-02T09:00:00Z";
const plain = (text: string) => text.replace(/[⁦-⁩]/g, "");
const closedSummary = (month: string, horses: Record<string, unknown>[] = [], revenue = 0) =>
  ({ month, reportVersion: 2, revenue, expected: revenue, services: 0, other: 0, total: 0, collected: 0, paid: 0, cashBalance: 0,
    outstanding: 0, horses, consumption: { feed: 0, manual: 0, countDifference: 0, horseFeed: 0, horseSupply: 0, horseCents: {}, byHorse: {}, incomplete: false } });

/** أغسطس إلى نوفمبر ٢٠٢٦ مقفلة. «برق» خيل قديم رسومه 800 من أكتوبر، وحسبها تقرير أكتوبر ونوفمبر. */
function stable(): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 800, billingPolicy: "full_month", paymentTiming: "end", feeding: [], boardingHistory: [{ month: "0000-00", fee: 800, policy: "full_month" }] }];
  const barq = (month: string) => [{ id: "barq", name: "برق", expected: 800, revenue: 800, privateHorse: false }];
  s.financialPeriods = [
    { id: "2026-08", closed: true, summary: closedSummary("2026-08") },
    { id: "2026-09", closed: true, summary: closedSummary("2026-09") },
    { id: "2026-10", closed: true, summary: closedSummary("2026-10", barq("2026-10"), 800) },
    { id: "2026-11", closed: true, summary: closedSummary("2026-11", barq("2026-11"), 800) },
  ];
  return s;
}
const najmah = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-08-01",
  dueDate: "2026-08-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const add = (s: State, data: Record<string, unknown> = {}, now = DEC, id?: string, requestId = "r30_q1_najmah") =>
  applyCommand(s, admin, { action: "horse.save", id, requestId, data: najmah(data) }, now);

test("ق-1: خيل جديد من أغسطس المقفل: الكشف يطالب بأغسطس–نوفمبر، والتقارير المقفلة كما هي، ورسومها في دخل ديسمبر سطرًا مستقلًا", () => {
  const before = stable();
  const s = add(before);
  const h = s.horses.find((x) => x.id === "r30_q1_najmah")!;
  // إسطبلي (الجولة ٣١، ح-1، حكم المدير): سجل «أشهر سابقة» يحفظ ما اعتُرف به لكل نوع (الإيواء والخدمات الشهرية)، فيُفحص المبلغان أيضًا.
  assert.deepEqual(h.priorBoarding, ["2026-08", "2026-09", "2026-10", "2026-11"].map((month) => ({ month, recognizedIn: "2026-12", boarding: 1000, services: 0 })));
  // كشف المالك: أغسطس–نوفمبر متأخرة (4,000)، وديسمبر قادم.
  const account = horseAccount(s, h, "2026-12-02");
  assert.equal(account.arrears, 4000);
  assert.equal(account.upcoming, 1000);
  // الأشهر المقفلة كما حُفظت.
  for (const p of before.financialPeriods) {
    assert.deepEqual(s.financialPeriods.find((x) => x.id === p.id), p);
    assert.deepEqual(financialSummary(s, p.id), p.summary);
  }
  assert.equal(horseFinance(s, h, "2026-10").revenue ?? 0, 0, "أكتوبر المقفل لا يحسب «نجمة»");
  // ديسمبر: رسوم ديسمبر 1,000، وسطر «رسوم إيواء عن أشهر سابقة» 4,000، ودخل الخيل 5,000.
  const f = horseFinance(s, h, "2026-12");
  assert.deepEqual([f.expected, f.priorBoarding, f.revenue], [1000, 4000, 5000]);
  const dec = financialSummary(s, "2026-12", "2026-12-02");
  assert.deepEqual([dec.expected, dec.priorBoarding, dec.revenue], [1800, 4000, 5800]);
  assert.equal(monthMovement(s, "2026-12", dec).revenue, 5800);
  // «الإيرادات» من أغسطس إلى ديسمبر في الرئيسية = التقارير المحفوظة (1,600) + ديسمبر (5,800).
  assert.equal(incomeStatement(s, "2026-08", "2026-12").revenue, 7400);
  // التقرير الشهري يعرض السطر المستقل، للإسطبل ولكل خيل.
  const lines = reportData(s, "2026-12", undefined, "ar").lines.map(([label, value]) => [plain(label), value]);
  assert.deepEqual(lines.find(([label]) => label === "رسوم إيواء عن أشهر سابقة"), ["رسوم إيواء عن أشهر سابقة", 4000]);
  assert.deepEqual(lines.find(([label]) => label === "نجمة · رسوم إيواء عن أشهر سابقة"), ["نجمة · رسوم إيواء عن أشهر سابقة", 4000]);
  const english = reportData(s, "2026-12", undefined, "en").lines.map(([label]) => plain(label));
  assert.ok(english.includes("Boarding fees for earlier months"));
  // يناير: لا سطر لأشهر سابقة (اعتُرف بها مرة واحدة).
  assert.equal(horseFinance(s, h, "2027-01").priorBoarding, 0);
});

test("ق-1: إقفال ديسمبر لاحقًا يحفظ السطر في تقريره، ويناير بلا سطر، والمبلغ لا يُحسب مرتين", () => {
  let s = add(stable());
  // أمر مالي في يناير يقفل ديسمبر من أساسه المحفوظ.
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r30_q1_january", data: najmah({ name: "غيمة", entryDate: "2027-01-05",
    dueDate: "2027-01-05" }) }, "2027-01-05T09:00:00Z");
  const dec = s.financialPeriods.find((p) => p.id === "2026-12")!;
  assert.equal(dec.closed, true);
  assert.equal(dec.summary.priorBoarding, 4000);
  assert.equal(dec.summary.horses.find((r: any) => r.id === "r30_q1_najmah").priorBoarding, 4000);
  assert.equal(financialSummary(s, "2027-01", "2027-01-05").priorBoarding, 0);
  // المعترف به في ديسمبر المقفل يبقى كما هو على الخيل.
  assert.deepEqual(s.horses.find((x) => x.id === "r30_q1_najmah")!.priorBoarding?.map((e: any) => e.recognizedIn), ["2026-12", "2026-12", "2026-12", "2026-12"]);
});

test("ق-1: تعديل البداية قبل الإقفال يعيد حساب السطر؛ ونقلها إلى ما بعد شهر حُسبت رسومه في تقرير محفوظ مرفوض", () => {
  let s = add(stable());
  // قبل أي دفعة، في ديسمبر نفسه: البداية من أكتوبر بدل أغسطس.
  s = add(s, { dueDate: "2026-10-01" }, DEC, "r30_q1_najmah", "r30_q1_move");
  assert.deepEqual(s.horses.find((x) => x.id === "r30_q1_najmah")!.priorBoarding?.map((e: any) => e.month), ["2026-10", "2026-11"]);
  assert.equal(horseFinance(s, s.horses.find((x) => x.id === "r30_q1_najmah")!, "2026-12").priorBoarding, 2000);
  // «برق»: أكتوبر ونوفمبر في تقريريهما المقفلين؛ نقل بدايته إلى ديسمبر يُسقط من كشفه مبلغًا محفوظًا.
  const barq = s.horses.find((x) => x.id === "barq")!;
  assert.throws(() => applyCommand(s, admin, { action: "horse.save", id: "barq", requestId: "r30_q1_barq_late", data: { ...barq, dueDate: "2026-12-01" } }, DEC),
    (e: Error) => e.message === PRIOR_BOARDING_LOCKED);
  // وإرجاع بداية «نجمة» إلى سبتمبر يضيف سبتمبر، وأكتوبر ونوفمبر باقيان (لم يُقفل ديسمبر بعد).
  const earlier = add(s, { dueDate: "2026-09-01" }, DEC, "r30_q1_najmah", "r30_q1_back");
  assert.deepEqual(earlier.horses.find((x) => x.id === "r30_q1_najmah")!.priorBoarding?.map((e: any) => e.month), ["2026-09", "2026-10", "2026-11"]);
  assert.equal(financialSummary(earlier, "2026-12", "2026-12-02").priorBoarding, 3000);
  // رسالة المنع لها مقابل إنجليزي.
  assert.equal(serverMessageKey(PRIOR_BOARDING_LOCKED), "boardingStartAfterClosedReport");
  assert.match(serverMessage("boardingStartAfterClosedReport", "en")!, /saved report/);
});

test("ق-1: بعد إقفال شهر الاعتراف، نقل البداية إلى ما بعد شهر معترف به مرفوض", () => {
  let s = add(stable());
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r30_q1_jan_other", data: najmah({ name: "غيمة", entryDate: "2027-01-05",
    dueDate: "2027-01-05" }) }, "2027-01-05T09:00:00Z");
  const h = s.horses.find((x) => x.id === "r30_q1_najmah")!;
  assert.throws(() => applyCommand(s, admin, { action: "horse.save", id: h.id, requestId: "r30_q1_locked", data: { ...h, dueDate: "2026-09-01" } },
    "2027-01-06T09:00:00Z"), (e: Error) => e.message === PRIOR_BOARDING_LOCKED);
  // تعديل لا يمس البداية (الاسم) يُقبل، والأسطر المعترف بها في ديسمبر المقفل باقية.
  const renamed = applyCommand(s, admin, { action: "horse.save", id: h.id, requestId: "r30_q1_rename", data: { ...h, name: "نجمة الشمال" } }, "2027-01-06T09:00:00Z");
  assert.equal(renamed.horses.find((x) => x.id === h.id)!.priorBoarding.length, 4);
});

test("ق-1: «بعدد أيام الإقامة»: دخول 14 أغسطس المقفل يُحسب بأيامه (18 من 31) في السطر المستقل، بالهللة كالكشف", () => {
  const s = add(stable(), { entryDate: "2026-08-14", dueDate: "2026-08-14", billingPolicy: "per_day" });
  const h = s.horses.find((x) => x.id === "r30_q1_najmah")!;
  const aug = horseAccount(s, h, "2026-12-02").items.find((x) => x.cycleKey === "2026-08-14")!;
  assert.equal(aug.amount, 580.65);
  assert.equal(horseFinance(s, h, "2026-12").priorBoarding, 3580.65);
});

test("ق-1: دفعة المتأخر في ديسمبر تسدد الكشف، ولا تغيّر الإيراد (الإيراد عند الاستحقاق، والدفعة عند الاستلام)", () => {
  let s = add(stable());
  const before = financialSummary(s, "2026-12", "2026-12-02");
  s = applyCommand(s, admin, { action: "income.pay", id: "r30_q1_najmah", requestId: "r30_q1_pay", data: { paymentType: "arrears",
    periods: ["2026-08", "2026-09", "2026-10", "2026-11"], amount: 4000, paidAt: "2026-12-02", method: "cash",
    expectedRevision: accountRevision(s, s.horses.find((x) => x.id === "r30_q1_najmah")!) } }, DEC);
  const h = s.horses.find((x) => x.id === "r30_q1_najmah")!;
  assert.equal(horseAccount(s, h, "2026-12-02").arrears, 0);
  const after = financialSummary(s, "2026-12", "2026-12-02");
  assert.equal(after.revenue, before.revenue);
  assert.equal(after.collected, 4000);
});

test("ق-1: النموذج: «منذ تاريخ الدخول» لا يختفي بسبب شهر مقفل، والمعاينة تقول المبلغ والشهر من دالة الخادم نفسها", () => {
  const s = stable();
  assert.equal(earliestBillingMonth(s, "2026-08-01"), "2026-08");
  assert.equal(arrivalHiddenReason(s, "2026-08-01"), "");
  const values = { ...najmah(), billingMonth: "2026-08" };
  const charge = closedMonthsCharge(s, values, "2026-12-02")!;
  // إسطبلي (الجولة ٣١، م-5): المعاينة تعيد مبلغ الخدمات الشهرية أيضًا (صفر هنا: لا خدمة شهرية)، فيُفحص الحقل الجديد معها.
  assert.deepEqual(charge, { months: ["2026-08", "2026-09", "2026-10", "2026-11"], amount: 4000, services: 0, problem: "" });
  assert.equal(ar.boardingPreviewClosedMonths.includes("رسوم إيواء عن أشهر سابقة"), true);
  assert.match(en.boardingPreviewClosedMonths, /Boarding fees for earlier months/);
  // خيل قائم: نقل «برق» إلى ديسمبر يعرض سبب المنع قبل الحفظ.
  const barq = s.horses[0];
  assert.equal(closedMonthsCharge(s, { ...barq, dueDate: "2026-12-01" }, "2026-12-02")!.problem, PRIOR_BOARDING_LOCKED);
});
