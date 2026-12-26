// إسطبلي (T-123، D-124، ٢٢ ديسمبر ٢٠٢٦): «تحسب متى ما تقدم الخدمه». إيقاف خدمة شهرية في منتصف الشهر لا يُسقط رسوم الأيام التي قُدّمت فيها،
// ورجوعها في الشهر نفسه يضيف أيامها الجديدة إلى أيامها السابقة.
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, horseAccount, planPayment, wholeItems } from "../functions/src/accounts";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { balanceAfterPayment, horseMonthBalance, horseStatement } from "../src/owner-statement";
import { describeServerMessage } from "../functions/src/server-messages";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
let seq = 0;
const run = (s: State, action: string, data: Record<string, unknown>, day: string) =>
  applyCommand(s, admin, { action, id: "rih", data, requestId: "t123_" + String(++seq).padStart(4, "0") }, day + "T09:00:00.000Z");
function stable(extra: Partial<Row> = {}): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }, { id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "rih", name: "ريح", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-12-01",
    paymentTiming: "start", billingPolicy: "per_day", boardingFee: 0, feeding: [], ...extra }];
  s.services = [{ id: "walk", name: "تمشية آلية", kind: "horse", billing: "monthly", price: 620, active: true },
    { id: "swim", name: "مسبح", kind: "horse", billing: "monthly", price: 310, active: true }];
  return s;
}
const FULL = { billingPolicy: "full_month" };
const start = (s: State, day: string, startDate = day, price = 620) => run(s, "horse.services.save", { services: [{ serviceId: "walk", price, startDate }] }, day);
const stop = (s: State, day: string) => run(s, "horse.services.save", { services: [] }, day);
const line = (s: State, month: string, day: string, horizon?: string) => horseAccount(s, s.horses[0], day, horizon).items.find((x) => x.id === "service_walk_" + month);
/** الكشف وتقرير الإسطبل بالرقم نفسه. إسطبلي (D-129): خدمة رجعت في شهرها جزآن بموعدين في الكشف، فمبلغها مجموعهما. */
function amount(s: State, month = "2026-12", day = month + "-28") {
  const value = wholeItems(horseAccount(s, s.horses[0], day).items).find((x) => x.id === "service_walk_" + month)?.amount ?? 0;
  assert.equal(horseFinance(s, s.horses[0], month).serviceExpected, value, "تقرير الخيل");
  assert.equal(financialSummary(s, month).services, value, "تقرير الإسطبل");
  return value;
}

test("T-123: المثال: 620 من 1 ديسمبر ووقفت 22 = 21 يومًا = 420.00، و«الشهر كاملًا» 620.00، والأشهر بعدها لا تُحتسب", () => {
  for (const [terms, expected] of [[{}, 420], [FULL, 620]] as const) {
    const s = stop(start(stable(terms), "2026-12-01"), "2026-12-22");
    assert.equal(amount(s), expected);
    assert.equal(line(s, "2027-01", "2026-12-22", "2027-01-31"), undefined);
    assert.deepEqual(line(s, "2026-12", "2026-12-22")!.served, [{ from: "2026-12-01", to: "2026-12-21" }]);
  }
});
test("T-123: إيقاف يوم البدء أو قبل أن تبدأ = 0، وإيقاف أول الشهر لا يحتسب شهره", () => {
  for (const terms of [{}, FULL]) {
    assert.equal(amount(stop(start(stable(terms), "2026-12-22"), "2026-12-22")), 0);
    assert.equal(amount(stop(start(stable(terms), "2026-12-20", "2026-12-25"), "2026-12-22")), 0);
    const s = stop(start(stable(terms), "2026-11-01"), "2026-12-01");
    assert.deepEqual([amount(s, "2026-11"), amount(s)], [620, 0]);
  }
});
test("T-123: شهور 28 و30 و31، وخدمة بدأت في شهر سابق", () => {
  assert.equal(amount(stop(start(stable(), "2026-11-10"), "2026-11-20"), "2026-11"), 206.67, "10 أيام من 30");
  assert.equal(amount(stop(start(stable(), "2026-12-10"), "2027-02-15"), "2027-02"), 310, "14 يومًا من 28");
  assert.equal(amount(stop(start(stable(), "2026-11-10"), "2026-12-31")), 600, "30 يومًا من 31");
});
test("T-123: وقفت 10 ورجعت 22 = 9 + 10 = 19 يومًا = 380.00، و«الشهر كاملًا» مرة واحدة 620.00", () => {
  for (const [terms, expected] of [[{}, 380], [FULL, 620]] as const) {
    const s = start(stop(start(stable(terms), "2026-12-01"), "2026-12-10"), "2026-12-22");
    assert.equal(amount(s), expected);
    assert.equal(line(s, "2027-01", "2026-12-22", "2027-01-31")!.amount, 620, "الشهر التالي كامل مرة واحدة");
    // إسطبلي (D-129، يحل محل موعد واحد للشهر): أيام الفترة الأولى بموعدها الأصلي، والثانية موعدها يوم رجوعها فلا تظهر متأخرة يومها.
    assert.deepEqual(horseAccount(s, s.horses[0], "2026-12-22").items.filter((x) => x.kind === "service").map((x) => [x.amount, x.dueDate]),
      terms === FULL ? [[620, "2026-12-01"]] : [[180, "2026-12-01"], [200, "2026-12-22"]]);
  }
  // إيقاف بالخطأ ورجوع في اليوم نفسه: لا يسقط يوم ولا تتغير الهللات.
  assert.equal(amount(start(stop(start(stable(), "2026-12-01", "2026-12-01", 100.01), "2026-12-10"), "2026-12-10", "2026-12-10", 100.01)), 100.01);
});
test("T-123: سعر مختلف في الفترة الثانية: كل فترة بسعرها، و«الشهر كاملًا» بآخر سعر، وتعديل السعر بعدها لا يمس الأولى", () => {
  const again = (terms = {}) => start(stop(start(stable(terms), "2026-12-01"), "2026-12-10"), "2026-12-22", "2026-12-22", 310);
  assert.equal(amount(again()), 280, "9 × 20 + 10 × 10");
  assert.equal(amount(again(FULL)), 310);
  assert.equal(amount(start(again(), "2026-12-23", undefined, 930)), 480, "9 × 20 + 10 × 30");
});
test("T-123: إيقاف ثانٍ في الشهر نفسه يبقي الفترتين، ورجوع ثالث يضيف", () => {
  const twice = (terms = {}) => stop(start(stop(start(stable(terms), "2026-12-01"), "2026-12-10"), "2026-12-15"), "2026-12-20");
  assert.equal(amount(twice()), 280, "9 + 5 أيام");
  assert.equal(amount(twice(FULL)), 620);
  assert.equal(amount(start(twice(), "2026-12-30")), 320, "9 + 5 + 2");
});
test("T-123: لا تتداخل فترتان، والخادم يرفض برسالة مترجمة", () => {
  const s = stop(start(stable(), "2026-12-01"), "2026-12-10");
  assert.throws(() => start(s, "2026-12-22", "2026-12-09"), (e: Error) => /أيام محتسبة قبل إيقافها/.test(e.message) && !!describeServerMessage(e.message));
  assert.equal(amount(start(s, "2026-12-22", "2026-12-10")), 620);
  // فترة في يناير لا يبتلعها بدء بتاريخ ديسمبر (شهر مفتوح للتعديل).
  let later = stop(start(s, "2027-01-02"), "2027-01-05");
  later = run(later, "finance.reopen", { month: "2026-12", reason: "تصحيح" }, "2027-01-06");
  assert.throws(() => start(later, "2027-01-08", "2026-12-20"), /أيام محتسبة قبل إيقافها/);
});
test("T-123 / D-010: الإيقاف المؤقت مع الإيقاف النهائي: لا يُخصم يوم مرتين، والإيقاف النهائي لا يزيد الرسوم", () => {
  const pause = (s: State, from: string, to: string, feeRule = "deduct") => run(s, "horse.service.pause", { serviceId: "walk", from, to, reason: "إصابة", feeRule }, "2026-12-05");
  // 1–21 منها 5 أيام إيقاف مخصومة (10–14) = 16 يومًا.
  assert.equal(amount(stop(pause(start(stable(), "2026-12-01"), "2026-12-10", "2026-12-14"), "2026-12-22")), 320);
  assert.equal(amount(stop(pause(start(stable(), "2026-12-01"), "2026-12-10", "2026-12-14", "full"), "2026-12-22")), 420);
  // إيقاف مؤقت مخصوم من 15 إلى آخر الشهر، ثم إيقاف نهائي 22: 14 يومًا في الحالين.
  for (const terms of [{}, FULL]) {
    const paused = pause(start(stable(terms), "2026-12-01"), "2026-12-15", "2026-12-31");
    assert.equal(amount(paused), 280);
    assert.equal(amount(stop(paused, "2026-12-22")), 280);
  }
});
test("T-123: الدفعة المسجلة لا تضيع: الزائد يصير دفعة مقدّمة، ومعاينة الدفعة برقم البطاقة بعد حفظها", () => {
  const pay = (s: State, value: number, day: string) => run(s, "income.pay", { paymentType: "partial", periods: [], amount: value, paidAt: day, method: "cash",
    expectedRevision: accountRevision(s, s.horses[0]) }, day);
  const paid = stop(pay(start(stable(), "2026-12-01"), 620, "2026-12-02"), "2026-12-22"), a = horseAccount(paid, paid.horses[0], "2026-12-22");
  assert.deepEqual([line(paid, "2026-12", "2026-12-22")!.paid, a.outstanding, a.credit, a.paid], [420, 0, 200, 620]);
  const s = start(stop(start(stable(), "2026-12-01"), "2026-12-10"), "2026-12-22"), h = s.horses[0], day = "2026-12-22";
  assert.equal(horseMonthBalance(s, h, "2026-12", day).total, 380);
  assert.equal(horseStatement(s, h, day).monthCard.total, 380);
  const { allocations } = planPayment(s, h, { paymentType: "partial", periods: [], amount: 100, paidAt: day }, day);
  assert.equal(balanceAfterPayment(s, h, { amount: 100, allocations, paidAt: day }, day), 280);
  const after = pay(s, 100, day);
  assert.equal(horseMonthBalance(after, after.horses[0], "2026-12", day).total, 280);
});
test("T-123: الشهر المقفل لا يتغير، والسجل القديم بلا فترات يبقى على حسابه", () => {
  let s = run(start(stable(), "2026-12-01"), "finance.rollover", {}, "2026-12-02");
  s = run(s, "finance.rollover", {}, "2027-01-03");
  const closed = structuredClone(s.financialPeriods.find((p) => p.id === "2026-12"));
  assert.equal(closed!.closed, true);
  s = stop(s, "2027-01-11");
  assert.deepEqual(s.financialPeriods.find((p) => p.id === "2026-12"), closed);
  assert.deepEqual([line(s, "2026-12", "2027-01-11")!.amount, amount(s, "2027-01")], [620, 200]);
  const old = stable();
  old.horses[0].services = [{ serviceId: "walk", name: "تمشية آلية", billing: "monthly", history: [{ month: "2026-11", price: 620 }, { month: "2026-12", price: null }] }];
  assert.equal(line(old, "2026-12", "2026-12-28"), undefined, "أُوقفت قبل القرار: كما كانت");
  // خدمة قديمة بلا تاريخ بدء أُوقفت بعد القرار: أيامها من أول الشهر.
  old.horses[0].services = [{ serviceId: "walk", name: "تمشية آلية", billing: "monthly", history: [{ month: "2026-11", price: 620 }] }];
  assert.equal(amount(stop(old, "2026-12-22")), 420);
});
test("T-123: خروج الخيل ورجوعه، ونقل الملكية: الأيام المقدّمة تبقى على من كانت له", () => {
  // خرج 5 ورجع 8 (3 أيام غياب)، ثم وقفت الخدمة 22: 21 − 3 = 18 يومًا.
  let s = run(start(stable(), "2026-12-01"), "horse.checkout", { exitDate: "2026-12-05", exitReason: "customer_request" }, "2026-12-05");
  s = stop(run(s, "horse.restore", { entryDate: "2026-12-08" }, "2026-12-08"), "2026-12-22");
  assert.equal(amount(s), 360);
  // وقفت 10، نُقل الخيل 15، ورجعت 22: الأولى على القديم والثانية على الجديد.
  s = stop(start(stable(), "2026-12-01"), "2026-12-10");
  s = start(run(s, "horse.save", { ...s.horses[0], ownerId: "saad", ownerTransfer: "keep" }, "2026-12-15"), "2026-12-22");
  const of = (owner: string) => horseAccount(s, s.horses[0], "2026-12-28", undefined, owner).items.find((x) => x.id === "service_walk_2026-12")?.amount;
  assert.deepEqual([of("fahad"), of("saad")], [180, 200]);
});
test("T-123: إيقاف خدمة لا يمس أخرى، وخدمة بالمرة كما كانت", () => {
  let s = stable();
  s.services.push({ id: "shoe", name: "حدوة", kind: "horse", billing: "per_use", unit: "time", price: 250, active: true });
  const both = [{ serviceId: "swim", price: 310, startDate: "2026-12-01" }, { serviceId: "shoe", price: 200 }];
  s = run(s, "horse.services.save", { services: [...both, { serviceId: "walk", price: 620, startDate: "2026-12-01" }] }, "2026-12-01");
  s = run(s, "horse.services.save", { services: [both[0]] }, "2026-12-22");
  assert.deepEqual([line(s, "2026-12", "2026-12-22")!.amount, horseFinance(s, s.horses[0], "2026-12").serviceExpected], [420, 730]);
  assert.deepEqual(s.horses[0].services.find((x: Row) => x.serviceId === "shoe").history, [{ month: "2026-12", price: null }]);
});
