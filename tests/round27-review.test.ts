// إسطبلي (مراجعة الجولة ٢٧): ما وجدته المراجعة المستقلة وأصلحته.
// ١) «متى تبدأ الحسابات؟» كان يقبل تقديم البداية بعد شهر مقفل بلا دفعات، فيُسقط الحساب (accountingView) تقرير الشهر
//    المقفل ويعيده صفرًا: إيراد سبتمبر وأكتوبر المقفلين 1,000 لكل منهما صار 0، وقائمة الدخل سبتمبر–نوفمبر 3,000 صارت 1,000.
// ٢) بعد ح-13 صار «المتبقي على هذا الخيل» في الكشف حتى اليوم، وبقي اللفظ نفسه بلا مدى في تفاصيل بطاقة الخيل برقم نهاية الشهر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { financialSummary } from "../functions/src/finance";
import { incomeStatement } from "../functions/src/home-summary";
import { accountingStart } from "../functions/src/accounting-boundary";
import { needs } from "../functions/src/operate-needs";
import { serverMessageKey, serverMessage } from "../functions/src/server-messages";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
let seq = 0;
const run = (s: State, action: string, data: Record<string, any>, day = "2026-11-30") =>
  applyCommand(s, admin, { action, data, requestId: "r27rv_" + ++seq }, day + "T09:00:00Z");
const setup = { boardingDueTiming: "end", boardingBasis: "full_month" };
const CLOSED = /أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل/;

/** إسطبل بدأت حساباته في سبتمبر، وفيه خيل برسوم 1,000 منذ سبتمبر، وسبتمبر وأكتوبر مقفلان بلا أي دفعة. */
function closedStable() {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s.settings = [{ id: "main", accountingStartDate: "2026-09-01" }];
  s = run(s, "horse.save", { name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01",
    boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] }, "2026-09-05");
  for (const month of ["2026-09", "2026-10"])
    s.financialPeriods.push({ id: month, closed: true, summary: structuredClone(financialSummary(s, month, "2026-11-30")) } as State["financialPeriods"][number]);
  return s;
}

test("مراجعة ٢٧: لا تبدأ الحسابات بعد شهر مقفل، فيبقى تقريره المحفوظ كما هو", () => {
  const s = closedStable();
  assert.deepEqual([financialSummary(s, "2026-09").revenue, financialSummary(s, "2026-10").revenue], [1000, 1000]);
  assert.equal(incomeStatement(s, "2026-09", "2026-11").revenue, 3000);
  // قبل الإصلاح: يُقبل، فيصير إيراد سبتمبر وأكتوبر 0، وقائمة الدخل 1,000.
  assert.throws(() => run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-11" }), CLOSED);
  assert.throws(() => run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-10" }), CLOSED);
  // الشهر نفسه والإرجاع مسموحان، ولا يتغير شيء من الشهرين المقفلين.
  let next = run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-09" });
  assert.equal(accountingStart(next), "2026-09-01");
  next = run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-06" });
  assert.equal(accountingStart(next), "2026-06-01");
  assert.deepEqual([financialSummary(next, "2026-09").revenue, financialSummary(next, "2026-10").revenue], [1000, 1000]);
  assert.equal(incomeStatement(next, "2026-09", "2026-11").revenue, 3000);
});

test("مراجعة ٢٧: أول بداية للحسابات بعد أشهر مقفلة تُرفض، وقبلها تُقبل", () => {
  const s = closedStable();
  s.settings = [{ id: "main" }];
  assert.throws(() => run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-11" }), CLOSED);
  assert.equal(accountingStart(run(s, "stable.setup", { ...setup, accountingStartMonth: "2026-09" })), "2026-09-01");
});

test("مراجعة ٢٧: «جهّز إسطبلك» يقرأ الأشهر المقفلة في معاملته، ورسالة الرفض مترجمة", () => {
  assert.ok(needs["stable.setup"].includes("financialPeriods"));
  const key = serverMessageKey("أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل");
  assert.ok(key);
  assert.equal(serverMessage(key, "en"), "Months before this one are closed. Accounts cannot start after a closed month.");
});

test("مراجعة ٢٧ (ح-13): «المتبقي على هذا الخيل» في بطاقة الخيل يُسمّى بمداه (حتى نهاية الشهر) في كل مواضعه", () => {
  const source = readFileSync(new URL("../src/finance-ui.tsx", import.meta.url), "utf8");
  // اللفظ وحده (بلا مدى) في الكشف حتى اليوم؛ في البطاقة لا يظهر إلا ومعه «نهاية الشهر» أو «حتى نهاية <الشهر>».
  const bare = [...source.matchAll(/\{FINANCE\.horseBalance\}(.{0,40})/g)].filter((m) => !m[1].startsWith(' {t("monthEnd")}'));
  assert.deepEqual(bare.map((m) => m[0]), []);
  assert.equal(source.match(/t\("horseBalanceThroughMonth", \{ month: displayMonthName\(month\) \}\)/g)?.length, 2);
});
