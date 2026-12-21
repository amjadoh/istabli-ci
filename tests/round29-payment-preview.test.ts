// إسطبلي (الجولة ٢٩، البند ٨): معاينة الدفعة تطابق الخادم في تصحيح دفعة بنوع «سداد المتأخر».
// قبل: previewShowsCredit يخفي «دفعة مقدّمة» في «سداد المتأخر» دائمًا، مع أن الخادم يقبل في التصحيح دفعة مقدّمة
// حتى مقدار مقدّمة الدفعة الأصلية، فيحفظ سندًا فيه «دفعة مقدّمة» لم تعرضه المعاينة.
import { test } from "node:test";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor } from "../functions/src/domain";
import { accountRevision, correctionAdvanceLimit, isReceipt, planPayment } from "../functions/src/accounts";
import { paymentBlockReason, previewShowsCredit } from "../src/account-labels";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };

function paidWithCredit() {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r29_credit_h", data: {
    name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-11-30T09:00:00Z");
  // سبتمبر وأكتوبر ونوفمبر (1,000 لكل شهر) ودفعة 3,500 بنوع «سداد جزئي»: الزائد 500 دفعة مقدّمة.
  s = applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "r29_credit_pay", data: {
    amount: 3500, paidAt: "2026-11-30", paymentType: "partial", periods: [], method: "cash",
    expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-30T10:00:00Z");
  return s;
}

test("تصحيح دفعة إلى «سداد المتأخر» بزيادة: الخادم يحفظ «دفعة مقدّمة» والمعاينة تعرضها", () => {
  const s = paidWithCredit(), original = s.income.find(isReceipt)!;
  assert.equal(original.advanceAmount, 500);
  const data = { amount: 3500, paidAt: "2026-11-30", paymentType: "arrears", periods: ["2026-09", "2026-10", "2026-11"], method: "cash" };
  // المعاينة تحسب على الكشف بعد استبدال الدفعة الأصلية، كما في نموذج الدفعة (account-ui.tsx).
  const previewState = structuredClone(s);
  previewState.income.find(r => r.id === original.id)!.status = "replaced";
  const plan = planPayment(previewState, previewState.horses[0], data, "2026-11-30");
  assert.equal(plan.advance, 500);
  const corrected = applyCommand(s, admin, { action: "income.correct", id: original.id, requestId: "r29_credit_fix", data: {
    ...data, reason: "تصحيح نوع الدفعة", expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-30T11:00:00Z");
  const saved = corrected.income.find(r => r.id === "r29_credit_fix")!;
  assert.equal(saved.paymentType, "arrears");
  assert.equal(saved.advanceAmount, 500, "الخادم يقبل الدفعة المقدّمة في التصحيح");
  // بعد: المعاينة في التصحيح تعرض ما سيحفظه الخادم.
  assert.equal(previewShowsCredit("arrears", plan.advance, true), true);
  // ودفعة «سداد المتأخر» الجديدة لا تقبل زيادة في الخادم، فلا تعرضها المعاينة (D27 كما هو).
  assert.equal(previewShowsCredit("arrears", plan.advance, false), false);
  assert.equal(previewShowsCredit("arrears", plan.advance), false);
  assert.throws(() => applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "r29_credit_new", data: {
    ...data, periods: ["2026-09"], amount: 1500, expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-30T12:00:00Z"),
  /المبلغ يتجاوز متبقي الأشهر المحددة/);
  assert.equal(previewShowsCredit("partial", 500, false), true);
  assert.equal(previewShowsCredit("arrears", 0, true), false);
});

// إسطبلي (الجولة ٢٩، مراجعة ن-1): الاتجاه المعاكس. دفعة «سداد جزئي» بلا مقدّمة تُصحَّح إلى «سداد المتأخر» بمبلغ أكبر من
// الأشهر المختارة: كانت المعاينة تعرض «دفعة مقدّمة 500» والحفظ متاح، ثم يرفضه الخادم. الآن حدّ المعاينة هو حدّ الخادم نفسه
// (correctionAdvanceLimit)، والزر معطّل بسبب يقول ما العمل.
test("ن-1: التصحيح لا يعرض «دفعة مقدّمة» أكبر مما يقبله الخادم، ويقول سبب المنع", () => {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r29_n1_h", data: {
    name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-11-30T09:00:00Z");
  s = applyCommand(s, admin, { action: "income.pay", id: s.horses[0].id, requestId: "r29_n1_pay", data: {
    amount: 1000, paidAt: "2026-11-30", paymentType: "partial", periods: [], method: "cash",
    expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-30T10:00:00Z");
  const original = s.income.find(isReceipt)!;
  assert.equal(correctionAdvanceLimit(original), 0);
  const data = { amount: 1500, paidAt: "2026-11-30", paymentType: "arrears", periods: ["2026-09"], method: "cash" };
  const previewState = structuredClone(s);
  previewState.income.find(r => r.id === original.id)!.status = "replaced";
  const plan = planPayment(previewState, previewState.horses[0], data, "2026-11-30");
  assert.equal(plan.advance, 500);
  assert.throws(() => applyCommand(s, admin, { action: "income.correct", id: original.id, requestId: "r29_n1_fix", data: {
    ...data, reason: "تصحيح", expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-30T11:00:00Z"), /سيحوّل التصحيح المبلغ إلى دفعة مقدّمة/);
  assert.equal(previewShowsCredit("arrears", plan.advance, true, correctionAdvanceLimit(original)), false);
  const block = { validDate: true, paidAt: "2026-11-30", today: "2026-11-30", amount: 1500, editing: true, reason: "تصحيح",
    paymentType: "arrears", selectedMonths: 1, selectedBalance: 1000, advance: plan.advance, advanceLimit: correctionAdvanceLimit(original) };
  assert.equal(paymentBlockReason(block).replace(/[⁦-⁩]/g, "").replace(/ /g, " "),
    "سيصير 500.00 ر.س من المبلغ دفعة مقدّمة، ولا يقبل التصحيح دفعة مقدّمة أكبر من مقدّمة الدفعة الأصلية (0.00 ر.س). أنقص المبلغ، أو اختر «سداد المتأخر» وحدد الأشهر التي تخصها الدفعة.");
  assert.match(en.paymentBlockCorrectionAdvance, /^This correction would turn \{amount\} SAR into an advance payment/);
  // في حدود مقدّمة الدفعة الأصلية: تُعرض والحفظ متاح (البند ٨ كما هو).
  assert.equal(previewShowsCredit("arrears", 500, true, 500), true);
  assert.equal(paymentBlockReason({ ...block, advanceLimit: 500 }), "");
  // والنموذج يعطّل الحفظ بالشرط نفسه ويمرّر الحدّ للمعاينة.
  const ui = readFileSync("src/account-ui.tsx", "utf8");
  assert.match(ui, /advanceOverLimit/);
  assert.match(ui, /previewShowsCredit\(paymentType, plan\.advance, !!editing, advanceLimit\)/);
});
