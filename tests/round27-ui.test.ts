// إسطبلي (الجولة ٢٧): منطق الواجهة الخالص: ما يرسله «جهّز إسطبلك» ونموذج الخيل، وسبب اختفاء «منذ تاريخ الدخول»،
// و«رصيد سابق» في المستحق والكشف، والنصوص المعتمدة حرفيًا. المبالغ بالهللة، واليوم ٣٠ نوفمبر ٢٠٢٦.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";
import { arrivalHiddenReason, openingAmountData } from "../src/billing-start";
import { stableSetupData } from "../src/stable-setup";
import { splitStatement, horseStatement } from "../src/owner-statement";
import { statementRows } from "../src/statement-export";
import { FINANCE } from "../functions/src/finance-terms";
import { openingItemName } from "../src/item-names";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const TODAY = "2026-11-30", NOW = "2026-11-30T09:00:00Z";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };

test("النصوص المعتمدة حرفيًا: الخيار الثالث وتوضيحه، وسطر الإرشاد إلى «رصيد سابق»، والإنجليزية", () => {
  assert.equal(ar.boardingFeeDueOwnerChoice, "يختاره مالك الخيل (أول الشهر أو آخره)");
  assert.equal(ar.boardingFeeDueOwnerChoiceInfo,
    "يختار مالك الخيل عند طلب الإيواء أحد موعدين فقط: أول كل شهر أو آخر كل شهر. الموعد الذي يختاره يثبت على خيله، ويُحتسب المتأخر على أساسه.");
  assert.equal(ar.requestDueTimingFixed.replace("{timing}", ar.boardingFeeDueStart),
    "موعد استحقاق رسوم الإيواء في هذا الإسطبل: أول كل شهر (مقدّمًا)");
  assert.equal(ar.openingBalanceGuidance, "وإن كان على المالك مبلغ قديم لا تعرف تفصيله، فاختر «من هذا الشهر» وسجّله «رصيدًا سابقًا» سطرًا واحدًا.");
  assert.equal(ar.openingBalanceField, "رصيد سابق على هذا الخيل حتى {date} (اختياري)");
  assert.equal(ar.stableSetupTitle, "جهّز إسطبلك");
  assert.equal(ar.accountingStartQuestion, "متى تبدأ الحسابات؟");
  assert.equal(ar.saveStableSetup, "حفظ التجهيز");
  assert.equal(en.boardingFeeDueDate, "Boarding fee due date");
  assert.equal(en.boardingFeeDueStart, "Start of each month (in advance)");
  assert.equal(en.boardingFeeDueEnd, "End of each month");
  assert.equal(en.boardingFeeDueOwnerChoice, "Chosen by the horse owner (start or end of month)");
  // العنوان بلا نقطة في آخره.
  for (const key of ["stableSetupTitle", "accountingStartQuestion", "saveStableSetup", "boardingFeeDueOwnerChoice"] as const)
    assert.ok(!ar[key].endsWith(".") && !en[key].endsWith("."), key);
  // العرض يذكر الموعد المثبت بدل «آخر كل شهر» الثابت.
  assert.ok(ar.AppText37.includes("وموعد استحقاقها {value5}.") && !ar.AppText37.includes("آخر كل شهر"));
  assert.ok(en.AppText37.includes("are due {value5}."));
});

test("جهّز إسطبلك يرسل شهر البداية فقط إذا تغيّر (فتبقى البداية المحفوظة بيومها)", () => {
  assert.deepEqual(stableSetupData({ dueTiming: "owner_choice", basis: "per_day", month: "2026-09" }, { dueTiming: "", basis: "", month: "2026-09" }),
    { boardingDueTiming: "owner_choice", boardingBasis: "per_day" });
  assert.deepEqual(stableSetupData({ dueTiming: "start", basis: "full_month", month: "2026-06" }, { dueTiming: "", basis: "", month: "2026-09" }),
    { boardingDueTiming: "start", boardingBasis: "full_month", accountingStartMonth: "2026-06" });
  assert.deepEqual(stableSetupData({ dueTiming: "end", basis: "full_month", month: "" }, { dueTiming: "", basis: "", month: "" }),
    { boardingDueTiming: "end", boardingBasis: "full_month" });
});

test("نموذج الخيل: «رصيد سابق» يُرسل فارغًا حين لا يجوز، ولا يُرسل بعد أول دفعة", () => {
  const old = { status: "boarding", entryDate: "2024-11-15", dueDate: "2026-11-01", openingAmount: " 2500.75 " };
  assert.equal(openingAmountData(old, false).openingAmount, "2500.75");
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، حكم المدير على د-ح١): الحقل المخفي لا يُرسل أبدًا (كان يُرسل فارغًا، والفارغ كان يمحو الرصيد).
  assert.equal("openingAmount" in openingAmountData({ ...old, dueDate: "2024-11-15" }, false), false);
  assert.equal("openingAmount" in openingAmountData({ ...old, status: "private" }, false), false);
  // ورصيد محفوظ يُبقي حقله ظاهرًا ويُرسل كما هو ولو صارت البداية في شهر الدخول (فيرفض الخادم برسالة)، وتفريغه عمدًا صفر صريح.
  const stored = { ...old, openingAmount: "450", openingBalance: { amount: 450, dueDate: "2026-10-31" } };
  assert.equal(openingAmountData({ ...stored, dueDate: "2024-11-15" }, false).openingAmount, "450");
  assert.equal(openingAmountData({ ...stored, openingAmount: " " }, false).openingAmount, "0");
  assert.equal("openingAmount" in openingAmountData({ ...old, openingAmount: "" }, false), false, "خيل بلا رصيد وحقل فارغ: لا يُرسل");
  assert.equal("openingAmount" in openingAmountData(old, true), false);
  // والخادم يقبل ما يرسله النموذج: من سنتين، والبداية نوفمبر، والرصيد 2,500.75.
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  const next = applyCommand(s, admin, { action: "horse.save", requestId: "r27ui_1", data: openingAmountData({
    ...old, name: "خيل", ownerId: "o", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }, false) }, NOW);
  assert.equal(horseAccount(next, next.horses[0], TODAY).outstanding, 3500.75);
});

// إسطبلي (الجولة ٣٠، ق-1، approved-decisions.md:129): كان «… أو آخر شهر مقفل». الشهر المقفل لم يعد يخفي «منذ تاريخ الدخول»
// (البداية فيه مقبولة ورسومه تظهر في دخل الشهر الحالي)، فيبقى سبب بداية الحسابات وحده.
test("البند و: سبب اختفاء «منذ تاريخ الدخول»: بداية الحسابات وحدها، ولا سطر حين يظهر الخيار", () => {
  const s = emptyState();
  assert.equal(arrivalHiddenReason(s, "2024-11-15"), "");
  s.settings = [{ id: "main", accountingStartDate: "2026-09-01" }];
  assert.equal(arrivalHiddenReason(s, "2024-11-15"),
    "لا يظهر خيار «منذ تاريخ الدخول» لأن الحسابات في هذا الإسطبل تبدأ من سبتمبر 2026، فلا تُحتسب رسوم إيواء قبله.");
  assert.equal(arrivalHiddenReason(s, "2026-10-03"), "");
  s.financialPeriods = [{ id: "2026-09", closed: true }, { id: "2026-10", closed: true }] as State["financialPeriods"];
  // دخول سبتمبر المقفل: الخيار ظاهر، فلا سطر.
  assert.equal(arrivalHiddenReason(s, "2026-09-03"), "");
  // السطر في نموذج الخيل، تحت الخيارات، ومعه سطر الإرشاد إلى «رصيد سابق».
  const source = readFileSync(new URL("../src/billing-start.tsx", import.meta.url), "utf8");
  assert.ok(source.includes('t("openingBalanceGuidance")') && source.includes("arrivalHiddenReason(state, entry)"));
});

test("ح-13 (D29): يوم ١٥ نوفمبر وموعد «آخر كل شهر»: المتبقي في الكشف والتصدير 0، والقادم 1,000.50", () => {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  const next = applyCommand(s, admin, { action: "horse.save", requestId: "r27ui_3", data: {
    name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 1000.5,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-11-15T09:00:00Z");
  const h = next.horses[0], day = "2026-11-15";
  const statement = horseStatement(next, h, day);
  assert.equal(statement.due, 0);
  assert.deepEqual(statement.upcoming, [{ date: "2026-11-30", amount: 1000.5 }]);
  // قبل: كان الكشف يعرض «المتبقي على هذا الخيل» 1,000.50 (حتى نهاية الشهر) والرئيسية 0.
  assert.equal(horseAccount(next, h, day).outstanding, 1000.5);
  const rows = statementRows(next, "o", day);
  assert.ok(rows.some((r) => r[1] === FINANCE.horseBalance && r[3] === 0));
  assert.ok(rows.some((r) => r[1] === FINANCE.next && r[2] === "2026-11-30" && r[3] === 1000.5));
  const source = readFileSync(new URL("../src/account-ui.tsx", import.meta.url), "utf8");
  assert.ok(source.includes("<Amount value={schedule.due} currency={false} />"));
  // يوم ٣٠ نوفمبر يحل الموعد فيدخل المتبقي.
  assert.equal(horseStatement(next, h, "2026-11-30").due, 1000.5);
});

test("المستحق يفصل «رصيد سابق» مكوّنًا مستقلًا باسمه، والمجموع بالهللة", () => {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  const next = applyCommand(s, admin, { action: "horse.save", requestId: "r27ui_2", data: {
    name: "خيل", ownerId: "o", status: "boarding", entryDate: "2024-11-15", dueDate: "2026-11-01", boardingFee: 1000.5,
    billingPolicy: "full_month", paymentTiming: "start", feeding: [], openingAmount: 2500.75 } }, NOW);
  const h = next.horses[0];
  const split = splitStatement(horseAccount(next, h, TODAY).items, h, TODAY);
  assert.equal(split.late, 3501.25);
  // إسطبلي (الجولة ٣٢، A-20، الدفعة ١): سطر المبلغ «رسوم الإيواء» (القاموس)، لا «إيواء» اسم نوع الخيل (owner-statement.ts).
  assert.deepEqual(split.components.map((x) => [x.name, x.amount]),
    [[ar.boardingFees, 1000.5], ["رصيد سابق حتى 31 أكتوبر 2026", 2500.75]]);
  assert.equal(openingItemName({ dueDate: "2026-10-31" }), "رصيد سابق حتى 31 أكتوبر 2026");
});
