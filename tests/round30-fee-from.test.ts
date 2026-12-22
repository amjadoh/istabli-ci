// إسطبلي (الجولة ٣٠، ق-3، قرار أمجد ٢ ديسمبر، approved-decisions.md:130): «تسري الرسوم الجديدة من شهر».
// تغيير رسوم إيواء خيل قائم يسري افتراضيًا من الشهر القادم. والشهر الحالي مسموح فقط إن لم يُسدَّد من رسوم إيوائه شيء
// ولم يحل موعدها، والخادم يفرض ذلك. وسجل الرسوم يبقي السعر القديم للأشهر السابقة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { boardingTerms } from "../functions/src/boarding";
import { horseFinance } from "../functions/src/finance";
import { FEE_FROM_CURRENT_DUE, FEE_FROM_CURRENT_PAID, FEE_FROM_INVALID, feeChangeWindow, nextBoardingHistory, scheduledFee } from "../functions/src/fee-change";
import { serverMessageKey, serverMessage } from "../functions/src/server-messages";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const DEC = "2026-12-02T09:00:00Z";
const TODAY = "2026-12-02";

/** «برق» رسومه 800 من أكتوبر، موعده آخر الشهر: أكتوبر ونوفمبر متأخران، وديسمبر لم يحل موعده (31 ديسمبر). */
function stable(timing = "end"): State {
  const s = emptyState();
  s.owners = [{ id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    boardingFee: 800, billingPolicy: "full_month", paymentTiming: timing, feeding: [], boardingHistory: [{ month: "0000-00", fee: 800, policy: "full_month" }] }];
  return s;
}
const barq = (s: State) => s.horses.find((x) => x.id === "barq")!;
const save = (s: State, data: Record<string, unknown>, requestId = "r30_q3_fee") => {
  const { boardingHistory: _h, accountCycles: _c, priorBoarding: _p, ...h } = barq(s) as Row;
  return applyCommand(s, admin, { action: "horse.save", id: "barq", requestId, data: { ...h, ...data } }, DEC);
};
const pay = (s: State, periods: string[], amount: number) => applyCommand(s, admin, { action: "income.pay", id: "barq", requestId: "r30_q3_pay_" + amount,
  data: { paymentType: "arrears", periods, amount, paidAt: TODAY, method: "cash", expectedRevision: accountRevision(s, barq(s)) } }, DEC);
const cycle = (s: State, month: string) => horseAccount(s, barq(s), TODAY, "2027-03-31").items
  .find((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === month)!;

test("ق-3: بلا شهر محدد تسري الرسوم الجديدة من الشهر القادم، ويبقى ديسمبر والأشهر السابقة بالسعر القديم", () => {
  const s = save(stable(), { boardingFee: 900 });
  const h = barq(s);
  assert.equal(h.boardingFee, 900, "الرسوم المتفق عليها الجديدة");
  for (const month of ["2026-10", "2026-11", "2026-12"]) {
    assert.equal(boardingTerms(h, month).fee, 800, month);
    assert.equal(cycle(s, month).amount, 800, month);
  }
  assert.equal(boardingTerms(h, "2027-01").fee, 900);
  assert.equal(cycle(s, "2027-01").amount, 900);
  assert.equal(horseFinance(s, h, "2026-12").expected, 800);
  assert.deepEqual(scheduledFee(h, TODAY), { fee: 900, month: "2027-01", current: 800 });
});

test("ق-3: الشهر الحالي مسموح حين لم يُسدَّد منه شيء ولم يحل موعده، ولا يمس الأشهر السابقة", () => {
  assert.equal(feeChangeWindow(stable(), barq(stable()), TODAY).currentAllowed, true);
  const s = save(stable(), { boardingFee: 900, feeFromMonth: "2026-12" });
  assert.equal(cycle(s, "2026-12").amount, 900);
  assert.equal(cycle(s, "2026-11").amount, 800);
  assert.equal(horseFinance(s, barq(s), "2026-12").expected, 900);
  assert.equal(scheduledFee(barq(s), TODAY), null, "لا رسوم مجدولة: الجديدة سارية");
});

test("ق-3: الشهر الحالي مرفوض إن حلّ موعد رسومه (موعد أول الشهر)", () => {
  const s = stable("start");
  const w = feeChangeWindow(s, barq(s), TODAY);
  assert.equal(w.currentAllowed, false);
  assert.equal(w.reason, "due");
  assert.throws(() => save(s, { boardingFee: 900, feeFromMonth: "2026-12" }), new RegExp(FEE_FROM_CURRENT_DUE));
  // الشهر القادم مقبول.
  assert.equal(cycle(save(s, { boardingFee: 900, feeFromMonth: "2027-01" }), "2027-01").amount, 900);
});

test("ق-3: الشهر الحالي مرفوض إن سُدّد من رسومه شيء، ولو جزءًا", () => {
  // 1,700 تسدد أكتوبر ونوفمبر و100 من ديسمبر.
  const s = pay(stable(), ["2026-10", "2026-11", "2026-12"], 1700);
  assert.equal(cycle(s, "2026-12").paid, 100);
  assert.equal(feeChangeWindow(s, barq(s), TODAY).reason, "paid");
  assert.throws(() => save(s, { boardingFee: 900, feeFromMonth: "2026-12" }), new RegExp(FEE_FROM_CURRENT_PAID));
  const next = save(s, { boardingFee: 900 });
  assert.equal(cycle(next, "2026-12").amount, 800, "ديسمبر المسدد جزئيًا بسعره");
  assert.equal(cycle(next, "2027-01").amount, 900);
});

test("ق-3: خيل له كشف (بعد دفعة) وديسمبر لم يُسدَّد ولم يحل: تسري الرسوم من ديسمبر، والأشهر المسددة مجمّدة بسعرها", () => {
  const paid = pay(stable(), ["2026-10"], 800);
  assert.ok(barq(paid).accountVersion);
  const s = save(paid, { boardingFee: 900, feeFromMonth: "2026-12" });
  assert.equal(cycle(s, "2026-10").amount, 800);
  assert.equal(cycle(s, "2026-11").amount, 800);
  assert.equal(cycle(s, "2026-12").amount, 900);
  assert.equal(horseAccount(s, barq(s), TODAY).arrears, 800, "نوفمبر وحده متأخر");
  // وبلا شهر محدد: ديسمبر يبقى 800.
  const later = save(paid, { boardingFee: 900 });
  assert.equal(cycle(later, "2026-12").amount, 800);
  assert.equal(cycle(later, "2027-01").amount, 900);
});

test("ق-3: شهر سريان غير صحيح مرفوض: شهر سابق، أو أبعد من سنة، أو صيغة خاطئة", () => {
  for (const feeFromMonth of ["2026-11", "2028-01", "2027-13", "ديسمبر"])
    assert.throws(() => save(stable(), { boardingFee: 900, feeFromMonth }), new RegExp(FEE_FROM_INVALID), String(feeFromMonth));
  assert.doesNotThrow(() => save(stable(), { boardingFee: 900, feeFromMonth: "2027-12" }));
});

test("ق-3: بلا تغيير في الرسوم لا يُنظر في شهر السريان ولا يتغير السجل", () => {
  const s = save(stable("start"), { feeFromMonth: "2026-12", notes: "ملاحظة" });
  assert.deepEqual(barq(s).boardingHistory, [{ month: "0000-00", fee: 800, policy: "full_month" }]);
});

test("ق-3: رسوم جديدة أخرى بعد رسوم مجدولة: كل سعر يبقى لأشهره، والأحدث يسري من شهره", () => {
  let s = save(stable(), { boardingFee: 900 });
  s = save(s, { boardingFee: 950, feeFromMonth: "2027-02" }, "r30_q3_fee2");
  const h = barq(s);
  assert.deepEqual(h.boardingHistory, [{ month: "0000-00", fee: 800, policy: "full_month" }, { month: "2027-01", fee: 900, policy: "full_month" },
    { month: "2027-02", fee: 950, policy: "full_month" }]);
  assert.equal(cycle(s, "2026-12").amount, 800);
  assert.equal(cycle(s, "2027-01").amount, 900);
  assert.equal(cycle(s, "2027-02").amount, 950);
  assert.deepEqual(scheduledFee(h, TODAY), { fee: 900, month: "2027-01", current: 800 });
  // وإعادة جدولة الشهر نفسه تستبدل سعره.
  s = save(s, { boardingFee: 1000, feeFromMonth: "2027-01" }, "r30_q3_fee3");
  assert.deepEqual(barq(s).boardingHistory, [{ month: "0000-00", fee: 800, policy: "full_month" }, { month: "2027-01", fee: 1000, policy: "full_month" }]);
});

// إسطبلي (الجولة ٣١، م٧، قرار المدير): أُعيد كتابة هذا الاختبار عمدًا. كان تغيير أساس الاحتساب وحده يسري من الشهر الحالي دائمًا، ولو
// حلّ موعده أو سُدّد منه شيء. الآن يخضع لقيد ق-3 نفسه: يسري من شهر السريان المختار، والأشهر قبله تبقى بأساسها السابق. ما بقي كما هو:
// الرسوم المجدولة تبقى بأسعارها، والأساس الجديد يسري على كل سجل من شهر السريان فما بعده، وإن اختير الشهر الحالي فالنتيجة القديمة نفسها.
test("ق-3: تغيير أساس الاحتساب وحده يسري من شهر السريان برسوم ذلك الشهر، ويُبقي الرسوم المجدولة", () => {
  const old = { id: "x", boardingFee: 900, billingPolicy: "full_month", boardingHistory: [{ month: "0000-00", fee: 800, policy: "full_month" }, { month: "2027-01", fee: 900, policy: "full_month" }] };
  assert.deepEqual(nextBoardingHistory(old, 900, "per_day", "2027-01", TODAY), [
    { month: "0000-00", fee: 800, policy: "full_month" },
    { month: "2027-01", fee: 900, policy: "per_day" },
  ]);
  assert.deepEqual(nextBoardingHistory(old, 900, "per_day", "2026-12", TODAY), [
    { month: "0000-00", fee: 800, policy: "full_month" },
    { month: "2026-12", fee: 800, policy: "per_day" },
    { month: "2027-01", fee: 900, policy: "per_day" },
  ]);
  // خيل بلا سجل يأخذ رسومه الحالية سجلًا أول.
  assert.deepEqual(nextBoardingHistory({ id: "y", boardingFee: 500 }, 600, "full_month", "2027-01", TODAY), [
    { month: "0000-00", fee: 500, policy: "full_month" },
    { month: "2027-01", fee: 600, policy: "full_month" },
  ]);
});

test("ق-3: خيل جديد يأخذ رسومه من الشهر الحالي كما كان (لا شهر سريان)", () => {
  const s = applyCommand(stable(), admin, { action: "horse.save", requestId: "r30_q3_new", data: { name: "نجمة", ownerId: "saad", status: "boarding",
    entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1200, billingPolicy: "full_month", paymentTiming: "end", feeding: [], feeFromMonth: "2027-05" } }, DEC);
  const h = s.horses.find((x) => x.id === "r30_q3_new")!;
  assert.equal(boardingTerms(h, "2026-12").fee, 1200);
});

test("ق-3: رسائل الرفض الثلاث لها نص عربي وإنجليزي، ونصوص النموذج في القاموسين", () => {
  for (const msg of [FEE_FROM_INVALID, FEE_FROM_CURRENT_PAID, FEE_FROM_CURRENT_DUE]) {
    const key = serverMessageKey(msg);
    assert.ok(key, msg);
    assert.equal(serverMessage(key!, "ar"), msg);
    assert.ok(serverMessage(key!, "en") && !/[؀-ۿ]/.test(serverMessage(key!, "en")!));
  }
  for (const key of ["feeFromMonth", "feeFromKeepsOld", "feeFromCurrentPaid", "feeFromCurrentDue", "scheduledFeeLine"] as const) {
    assert.ok(ar[key], key);
    assert.ok(en[key], key);
  }
  assert.equal(ar.feeFromMonth, "تسري الرسوم الجديدة من شهر");
});
