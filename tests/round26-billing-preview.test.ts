// إسطبلي (الجولة ٢٦): سطر النتيجة الحي في نموذج الخيل بنصوص أمجد المعتمدة (dl/r26-items.md أ١)،
// ويُحسب من كشف الحساب نفسه فيطابق ما يُحفظ بالهللة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { emptyState, type State } from "../functions/src/domain";
import { billingPreview, billingStartDate, defaultBillingMonth, earliestBillingMonth, followArrival, choiceFor } from "../src/billing-start";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const TODAY = "2026-11-30";
const horse = (entryDate: string, month: string, billingPolicy = "full_month", paymentTiming = "end") =>
  ({ status: "boarding", entryDate, dueDate: billingStartDate(entryDate, month), boardingFee: "1000", billingPolicy, paymentTiming });

// إسطبلي (الجولة ٣٢، N-12): المعاينة تكتب «ر.س» كبقية التطبيق بدل «ريال».
// إسطبلي (E-16، T-035): والمبلغ بهللاته دائمًا كالكشف («1,000.00» لا «1,000»).
test("النصوص المعتمدة حرفيًا: من هذا الشهر، وعن ٢٥ شهرًا، وبعدد أيام الإقامة", () => {
  const s = emptyState();
  const now = billingPreview(s, horse("2026-11-03", "2026-11"), TODAY)!;
  assert.equal(now.lines[0], "ستُحتسب رسوم الإيواء من نوفمبر 2026: 1,000.00 ر.س شهريًا.");
  assert.equal(now.lines[1], "لا متأخرات.");
  assert.equal(now.lines[2], "رسوم نوفمبر تستحق في 30 نوفمبر 2026.");
  assert.equal(now.warning, "");
  const many = billingPreview(s, horse("2024-11-15", "2024-11"), TODAY)!;
  assert.equal(many.lines[0], "ستُحتسب رسوم الإيواء عن 25 شهرًا: 25,000.00 ر.س. منها 24,000.00 ر.س عن 24 شهرًا سابقًا، و1,000.00 ر.س عن الشهر الحالي.");
  assert.equal(many.warning, "يلزمك تسجيل الدفعات التي سدّدها المالك عن الأشهر السابقة من «تسجيل دفعة»، وإلا ظهر عليه متأخر بمبلغ 24,000.00 ر.س.");
  const days = billingPreview(s, horse("2026-11-14", "2026-11", "per_day"), TODAY)!;
  assert.equal(days.lines[0], "ستُحتسب رسوم الإيواء من 14 نوفمبر 2026: 566.67 ر.س عن 17 يومًا من نوفمبر، ثم 1,000.00 ر.س شهريًا.");
  assert.equal(days.warning, "");
});

test("سطر النتيجة يقرأ موعد الاستحقاق: «أول كل شهر» يجعل نوفمبر مستحقًا من أوله، فيدخل التنبيه", () => {
  const s = emptyState();
  const start = billingPreview(s, horse("2026-09-01", "2026-09", "full_month", "start"), TODAY)!;
  assert.equal(start.lines[0], "ستُحتسب رسوم الإيواء عن 3 أشهر: 3,000.00 ر.س. منها 2,000.00 ر.س عن شهرين سابقين، و1,000.00 ر.س عن الشهر الحالي.");
  assert.equal(start.lines[1], "رسوم نوفمبر استحقت في 1 نوفمبر 2026.");
  assert.match(start.warning, /بمبلغ 3,000.00 ر.س/);
  const end = billingPreview(s, horse("2026-09-01", "2026-09", "full_month", "end"), TODAY)!;
  assert.match(end.warning, /بمبلغ 2,000.00 ر.س/);
  const future = billingPreview(s, horse("2026-11-25", "2026-12"), TODAY)!;
  assert.deepEqual(future.lines, ["ستُحتسب رسوم الإيواء من ديسمبر 2026: 1,000.00 ر.س شهريًا، وأول استحقاق في 31 ديسمبر 2026."]);
  assert.equal(billingPreview(s, { ...horse("2026-11-25", "2026-12"), status: "private" }, TODAY), null);
});

test("الافتراضي الأحدث من بداية الحسابات وشهر الدخول، ولا يسبق آخر شهر مقفل؛ ويتبع تاريخ الدخول ما لم يُغيَّر باليد", () => {
  const s = emptyState() as State;
  assert.equal(defaultBillingMonth(s, "2026-06-10"), "2026-06");
  s.settings = [{ id: "general", accountingStartDate: "2026-09-01" }];
  assert.equal(defaultBillingMonth(s, "2026-06-10"), "2026-09");
  assert.equal(defaultBillingMonth(s, "2026-10-10"), "2026-10");
  s.financialPeriods = [{ id: "2026-10", closed: true }];
  // إسطبلي (الجولة ٣٠، ق-1، approved-decisions.md:129): بداية الاحتساب تجوز في شهر مقفل (رسومه تظهر في دخل الشهر الحالي
  // سطرًا مستقلًا)، فلا يرفع الشهر المقفل أبكر شهر متاح: يبقى الأحدث من بداية الحسابات وشهر الدخول. كان: "2026-11".
  // والافتراضي وحده يبقى بعد آخر شهر مقفل، فلا يصير على المالك متأخر عن أشهر مقفلة ما لم يختره مالك الإسطبل.
  assert.equal(earliestBillingMonth(s, "2026-06-10"), "2026-09");
  assert.equal(defaultBillingMonth(s, "2026-06-10"), "2026-11");
  const empty = emptyState();
  assert.deepEqual(followArrival(empty, { billingMonth: "2026-11" }, "2026-08-14"), { billingMonth: "2026-08", dueDate: "2026-08-14" });
  // عدّلها المستخدم بيده إلى «من هذا الشهر»: تبقى كما وضعها.
  assert.deepEqual(followArrival(empty, { billingManual: true, billingChoice: "current", billingMonth: "2026-11" }, "2026-08-14"),
    { billingMonth: "2026-11", dueDate: "2026-11-01" });
  // «منذ تاريخ الدخول» يتبع الدخول دائمًا.
  assert.deepEqual(followArrival(empty, { billingManual: true, billingChoice: "arrival", billingMonth: "2026-08" }, "2026-07-02"),
    { billingMonth: "2026-07", dueDate: "2026-07-02" });
  assert.equal(choiceFor("2026-11", "2026-11-14", TODAY), "arrival");
  assert.equal(choiceFor("2026-11", "2026-06-14", TODAY), "current");
  assert.equal(choiceFor("2026-09", "2026-06-14", TODAY), "other");
});

test("نموذج الخيل يسأل السؤال المعتمد ولا يحمل الأسماء القديمة في أي لغة", () => {
  assert.equal(ar.boardingStartQuestion, "من أي تاريخ تريد احتساب رسوم الإيواء عليه في «{brand}»؟");
  assert.equal(ar.arrivalDate, "تاريخ دخول الخيل إلى الإسطبل");
  assert.equal(ar.arrivalDateRecordOnly, "يُحفظ في سجل الخيل، ولا يغيّر الحساب.");
  assert.deepEqual([ar.boardingFeeBasis, ar.boardingFeeBasisFullMonth, ar.boardingFeeBasisByDays], ["أساس احتساب رسوم الإيواء", "الشهر كاملًا", "بعدد أيام الإقامة"]);
  assert.deepEqual([ar.boardingFeeDueDate, ar.boardingFeeDueStart, ar.boardingFeeDueEnd], ["موعد استحقاق رسوم الإيواء", "أول كل شهر (مقدّمًا)", "آخر كل شهر"]);
  assert.deepEqual([en.boardingFeeBasis, en.boardingFeeBasisFullMonth, en.boardingFeeBasisByDays], ["Boarding fee basis", "Full month", "By days stayed"]);
  assert.deepEqual([en.boardingFeeDueDate, en.boardingFeeDueStart, en.boardingFeeDueEnd], ["Boarding fee due date", "Start of each month (in advance)", "End of each month"]);
  const old = /احتساب الإيواء في شهر الدخول والخروج|احتساب شهر الدخول والخروج|^شهر كامل$|"شهر كامل"|بالأيام الفعلية|متى يدفع المالك|المالك يدفع|^(?:بداية|نهاية) الفترة|(?:بداية|نهاية) الفترة \(|الفترة أو نهايتها|أول شهر يُحتسب|يبدأ الاستحقاق بعد شهر/;
  const oldEn = /when the owner pays|start of the period|^Owner pays|[Ss]tart of period|[Ee]nd of period|arrival and departure months|[Aa]ctual days|[Ff]irst month billed|one month after registration/;
  for (const value of Object.values(ar)) assert.doesNotMatch(value, old);
  for (const value of Object.values(en)) assert.doesNotMatch(value, oldEn);
  for (const file of ["functions/src/server-messages.ts", "functions/src/domain.ts", "src/App.tsx", "src/help-content.ts", "src/tour-steps.ts", "src/export.ts", "src/statement-export.ts"])
    assert.doesNotMatch(readFileSync(file, "utf8"), old, file);
});
