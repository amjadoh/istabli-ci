// إسطبلي (الجولة ٣٠، إصلاحات المراجعة المستقلة dl/r30-review.md): كل اختبار بسيناريو المراجعة نفسه بأرقامه.
// ح-1 «رسوم إيواء عن أشهر سابقة» تقرأ بداية الاحتساب لا أول دورة غير مسددة · م-1 تغيير الرسوم «من هذا الشهر» لا يعيد تسعير الأشهر السابقة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { financialSummary } from "../functions/src/finance";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const DEC = "2026-12-02T09:00:00Z";
const plain = (text: string) => text.replace(/[⁦-⁩]/g, "");
const closedSummary = (month: string, horses: Record<string, unknown>[] = [], revenue = 0) =>
  ({ month, reportVersion: 2, revenue, expected: revenue, services: 0, other: 0, total: 0, collected: 0, paid: 0, cashBalance: 0,
    outstanding: 0, horses, consumption: { feed: 0, manual: 0, countDifference: 0, horseFeed: 0, horseSupply: 0, horseCents: {}, byHorse: {}, incomplete: false } });

/** أغسطس–نوفمبر ٢٠٢٦ مقفلة بلا خيل. */
function closedStable(): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }];
  s.financialPeriods = ["2026-08", "2026-09", "2026-10", "2026-11"].map((id) => ({ id, closed: true, summary: closedSummary(id) }));
  return s;
}
const najmah = (data: Record<string, unknown> = {}) => ({ name: "نجمة", ownerId: "fahad", status: "boarding", entryDate: "2026-08-01",
  dueDate: "2026-08-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...data });
const ID = "r30_review_najmah";
const add = (s: State, data: Record<string, unknown> = {}) =>
  applyCommand(s, admin, { action: "horse.save", requestId: ID, data: najmah(data) }, DEC);
const horse = (s: State, id = ID) => s.horses.find((x) => x.id === id)!;
/** حفظ الخيل بقيمه المحفوظة وتعديلات (كما يرسل النموذج). */
const edit = (s: State, data: Record<string, unknown>, now: string, requestId: string, id = ID) => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, ...h } = horse(s, id) as Row;
  return applyCommand(s, admin, { action: "horse.save", id, requestId, data: { ...h, ...data } }, now);
};
const pay = (s: State, periods: string[], amount: number, now = DEC, requestId = "r30_review_pay") =>
  applyCommand(s, admin, { action: "income.pay", id: ID, requestId, data: { paymentType: "arrears", periods, amount, paidAt: now.slice(0, 10),
    method: "cash", expectedRevision: accountRevision(s, horse(s)) } }, now);
const months = (s: State) => ((horse(s).priorBoarding || []) as Row[]).map((e) => e.month);
const cycle = (s: State, month: string, day = "2026-12-03") => horseAccount(s, horse(s), day, "2027-03-31").items
  .find((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month)!;


test("ح-1 (سيناريو أ): سداد أغسطس ثم تعديل الاسم في ديسمبر نفسه: «رسوم إيواء عن أشهر سابقة» يبقى 4,000", () => {
  let s = add(closedStable());
  assert.equal(financialSummary(s, "2026-12", "2026-12-02").priorBoarding, 4000);
  s = pay(s, ["2026-08"], 1000);
  assert.equal(horse(s).dueDate, "2026-09-01", "بعد الدفعة: dueDate أول دورة غير مسددة");
  s = edit(s, { name: "نجمة الشمال" }, DEC, "r30_review_rename");
  assert.deepEqual(months(s), ["2026-08", "2026-09", "2026-10", "2026-11"]);
  assert.equal(financialSummary(s, "2026-12", "2026-12-02").priorBoarding, 4000);
  // ولو سُدّدت الأشهر الأربعة ثم عُدّل الخيل، يبقى السطر كاملًا.
  let all = pay(add(closedStable()), ["2026-08", "2026-09", "2026-10", "2026-11"], 4000);
  all = edit(all, { notes: "تعديل" }, DEC, "r30_review_notes");
  assert.equal(financialSummary(all, "2026-12", "2026-12-02").priorBoarding, 4000);
});

test("ح-1 (سيناريو ب): سداد أغسطس–نوفمبر، ثم إقفال ديسمبر في يناير: تعديل الخيل يُقبل والأسطر باقية", () => {
  let s = pay(add(closedStable()), ["2026-08", "2026-09", "2026-10", "2026-11"], 4000);
  // أمر مالي في يناير يقفل ديسمبر.
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r30_review_jan", data: najmah({ name: "غيمة", entryDate: "2027-01-05",
    dueDate: "2027-01-05" }) }, "2027-01-05T09:00:00Z");
  const dec = s.financialPeriods.find((p) => p.id === "2026-12")!;
  assert.equal(dec.closed, true);
  assert.equal(dec.summary.priorBoarding, 4000);
  const renamed = edit(s, { name: "نجمة الشمال", notes: "تغذية جديدة" }, "2027-01-06T09:00:00Z", "r30_review_jan_edit");
  assert.equal(horse(renamed).name, "نجمة الشمال");
  assert.deepEqual(months(renamed), ["2026-08", "2026-09", "2026-10", "2026-11"]);
  assert.equal(renamed.financialPeriods.find((p) => p.id === "2026-12")!.summary.priorBoarding, 4000);
});

test("م-1: خيل ق-1 أُضيف اليوم برسوم 1,000 ثم غُيّرت إلى 1,500 «من هذا الشهر»: أغسطس–نوفمبر تبقى 1,000", () => {
  let s = add(closedStable());
  s = edit(s, { boardingFee: 1500, feeFromMonth: "2026-12" }, "2026-12-03T09:00:00Z", "r30_review_fee");
  for (const month of ["2026-08", "2026-09", "2026-10", "2026-11"]) assert.equal(cycle(s, month).amount, 1000, month);
  assert.equal(cycle(s, "2026-12").amount, 1500);
  assert.equal(financialSummary(s, "2026-12", "2026-12-03").priorBoarding, 4000, "لا 6,000");
  assert.equal(horseAccount(s, horse(s), "2026-12-03").arrears, 4000, "متأخر المالك كما كان");
  assert.deepEqual(horse(s).boardingHistory, [{ month: "0000-00", fee: 1000, policy: "full_month" }, { month: "2026-12", fee: 1500, policy: "full_month" }]);
});

test("م-1 (فرع أساس الاحتساب): دخول 14 أغسطس المقفل «الشهر كاملًا» ثم صار «بعدد أيام الإقامة»: أغسطس يبقى 1,000", () => {
  let s = add(closedStable(), { entryDate: "2026-08-14", dueDate: "2026-08-14" });
  assert.equal(cycle(s, "2026-08").amount, 1000);
  s = edit(s, { billingPolicy: "per_day" }, "2026-12-03T09:00:00Z", "r30_review_policy");
  assert.equal(cycle(s, "2026-08").amount, 1000, "لا 580.65");
  assert.equal(financialSummary(s, "2026-12", "2026-12-03").priorBoarding, 4000);
});
