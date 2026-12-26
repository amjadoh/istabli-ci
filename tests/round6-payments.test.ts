// إسطبلي (الجولة السادسة، الأعطال 24 و42 و47 والحكم 3، D-131): الدفعة: المقدّمة رقم واحد في المعاينة والسند والكشف، ودفعة فاتورة «على المالك»
// تبقى عليها، والسند باسم دافعه، والمالك السابق لا يدفع أكثر من دينه.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { accountRevision, horseAccount, planPayment } from "../functions/src/accounts";
import { serverMessageKey } from "../functions/src/server-messages";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { HorseAccount, ReceiptDetails } from "../src/account-ui";
import { paymentBlockReason } from "../src/account-labels";

const DAY = "2026-12-23", H = "horse_one";
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, staff: Actor = { uid: "emp", role: "employee", displayName: "موظف" };
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
let seq = 0;
const run = (s: State, a: Actor, action: string, data: any, id?: string, day = DAY) => applyCommand(s, a, { action, ...(id ? { id } : {}), requestId: "r6p_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const pay = (s: State, a: Actor, amount: number, extra: any = {}) => run(s, a, "income.pay", { paymentType: "partial", periods: [], amount, paidAt: DAY, method: "cash", expectedRevision: accountRevision(s, horse(s)), ...extra }, H);
/** وضحى: إيواء ديسمبر 2,100 مقدّمًا، وخدمتان مسجلتان في ديسمبر موعدهما 1/1: 200.00 و115.50 = 315.50. */
function wadha(fee = 2100): State {
  let s: State = { ...emptyState(), owners: [{ id: "noura", displayName: "نورة" }, { id: "saad", displayName: "سعد" }] as any };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { name: "وضحى", ownerId: "noura", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01",
    boardingFee: fee, billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");
  return s;
}
const services = (s: State) => {
  s = run(s, admin, "service.save", { kind: "horse", name: "حدوة", billing: "per_use", unit: "time", price: 200 });
  s = run(s, admin, "service.save", { kind: "horse", name: "قص الشعر", billing: "per_use", unit: "time", price: 115.5 });
  for (const x of s.services) s = run(s, staff, "service.record", { horseId: H, serviceId: x.id, quantity: 1, date: DAY, expectedUnitPrice: x.price });
  return s;
};

test("42: وضحى دفعت 5,000: المعاينة والسند والكشف «دفعة مقدّمة 2,584.50» (5,000 − 2,100 − 315.50)", () => {
  const s = services(wadha()), plan = planPayment(s, horse(s), { paymentType: "partial", periods: [], amount: 5000, paidAt: DAY }, DAY);
  assert.equal(plan.advance, 2584.5);
  assert.deepEqual(plan.allocations.map((x) => x.amount), [2100, 200, 115.5]);
  const paid = pay(s, staff, 5000), receipt = paid.income.at(-1)!;
  assert.equal(receipt.advanceAmount, 2584.5);
  assert.equal(horseAccount(paid, horse(paid), DAY).credit, 2584.5);
  // المبلغ كله موزّع: البنود + المقدّمة = 5,000.00 بالهللة.
  assert.equal(receipt.allocations.reduce((n: number, x: any) => n + Math.round(x.amount * 100), 0) + Math.round(receipt.advanceAmount * 100), 500000);
  // لا خدمات مسجلة: المقدّمة كما كانت 2,900.00.
  assert.equal(pay(wadha(), staff, 5000).income.at(-1)!.advanceAmount, 2900);
});
test("42: مطابقة ثلاثة أشهر: المستحق = تم السداد + المتبقي، والمقدّمة تُخصم من يناير وفبراير بالهللة", () => {
  const s = pay(services(wadha()), staff, 5000);
  // باليد: حتى 31/12 استحق 2,100 (الخدمتان 1/1). وحتى 31/1: 2,100 + 315.50 + 2,100 = 4,515.50. وحتى 28/2: 6,615.50.
  for (const [day, due, paidTo, credit] of [["2026-12-31", 2100, 2100, 2584.5], ["2027-01-31", 4515.5, 4515.5, 484.5], ["2027-02-28", 6615.5, 5000, 0]] as const) {
    const r = ownerReceivablesToDate(s, day);
    assert.deepEqual([r.due, r.collected, r.outstanding, r.credit], [due, paidTo, Math.round((due - paidTo) * 100) / 100, credit], day);
  }
});
test("47: دفعة فاتورة البيطري وهي البند الوحيد المفتوح: لها زر «تغيير التوزيع»، وتبقى عليها بعد خدمة سُجّلت بعدها", () => {
  let s = pay(wadha(), staff, 2100);
  s = run(s, staff, "expense.save", { name: "علاج بيطري", cost: 133.33, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: DAY, paidBy: "stable" });
  const bill = s.expenses.at(-1)!, item = () => horseAccount(s, horse(s), DAY).items.find((x) => x.expenseId === bill.id)!;
  assert.deepEqual([item().remaining, item().dueDate], [133.33, "2027-01-01"]);
  const form = text(renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: horse(s), canPay: true, initialView: "pay", onPay: async () => {} })));
  assert.match(form, /تغيير التوزيع/);
  s = pay(s, staff, 133.33);
  assert.deepEqual([s.income.at(-1)!.advanceAmount, s.income.at(-1)!.allocations.map((x: any) => [x.expenseId, x.amount])], [0, [[bill.id, 133.33]]]);
  // خدمة شهرية تبدأ اليوم: 434 × 9 ÷ 31 = 126.00، موعدها 23/12 (قبل موعد الفاتورة 1/1)، وكانت تأخذ مال الفاتورة ويبقى لها 7.33.
  s = run(s, admin, "service.save", { kind: "horse", name: "مسبح", billing: "monthly", price: 434 });
  s = run(s, admin, "horse.services.save", { services: [{ serviceId: s.services[0].id, price: 434, startDate: DAY }] }, H);
  assert.deepEqual([item().paid, item().remaining], [133.33, 0]);
  assert.equal(horseAccount(s, horse(s), DAY).outstanding, 126);
});
const moved = () => { const s = wadha(3100), h = horse(s); return run(s, admin, "horse.save", { name: h.name, ownerId: "saad", status: h.status, entryDate: h.entryDate, dueDate: h.dueDate, boardingFee: h.boardingFee,
  billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: "keep" }, H, "2026-12-21"); };
test("الحكم 3: المالك السابق يدفع حتى دينه (2,000.00) لا أكثر: الخادم والنموذج، والتصحيح لا يزيده", () => {
  // 3,100 × 20 ÷ 31 = 2,000.00 على نورة.
  const s = moved();
  assert.equal(horseAccount(s, horse(s), DAY, undefined, "noura").outstanding, 2000);
  let message = "";
  try { pay(s, staff, 2100, { payerId: "noura" }); } catch (e) { message = (e as Error).message; }
  assert.equal(message, "المبلغ يتجاوز متبقي المالك السابق من هذا الخيل (2,000.00 ر.س)");
  assert.match(renderServerMessage(describeServerMessage(message), "en")!, /previous owner's outstanding balance on this horse \(SAR 2,000\.00\)/);
  const paid = pay(s, staff, 2000, { payerId: "noura" });
  assert.equal(horseAccount(paid, horse(paid), DAY, undefined, "noura").outstanding, 0);
  assert.throws(() => pay(paid, staff, 0.01, { payerId: "noura" }), /يتجاوز متبقي المالك السابق/);
  const correct = (amount: number, method = "cash") => run(paid, admin, "income.correct", { paymentType: "partial", periods: [], amount, paidAt: DAY, method, reason: "تصحيح", expectedRevision: accountRevision(paid, horse(paid)) }, paid.income.at(-1)!.id);
  assert.throws(() => correct(2000.01), /يتجاوز متبقي المالك السابق/);
  assert.equal(correct(2000, "bank").income.at(-1)!.method, "bank");
  // المالك الحالي كما كان: ما زاد دفعة مقدّمة له.
  assert.equal(pay(s, staff, 1500).income.at(-1)!.advanceAmount, 400);
  assert.match(paymentBlockReason({ validDate: true, paidAt: DAY, today: DAY, amount: 2100, editing: false, reason: "", paymentType: "partial", selectedMonths: 0, selectedBalance: 0, payerLimit: 2000 }), /متبقي المالك السابق/);
  assert.equal(serverMessageKey(message) ?? describeServerMessage(message)?.messageKey, "previousOwnerOverpaid");
});
test("24: السند وسجل الدفعات باسم الدافع، عند مالك الإسطبل والموظف", () => {
  const s = pay(moved(), staff, 500.5, { payerId: "noura" }), receipt = s.income.at(-1)!;
  assert.match(text(renderToStaticMarkup(createElement(ReceiptDetails, { receipt }))), /الدافع: نورة/);
  assert.match(text(renderToStaticMarkup(createElement(ReceiptDetails, { receipt, showHorse: true }))), /^ ?وضحى · نورة · 500\.50/);
  for (const canModify of [true, false]) {
    const html = text(renderToStaticMarkup(createElement(HorseAccount, { state: s, horse: horse(s), canPay: true, canModify, openReceiptId: receipt.id, onPay: async () => {}, onChange: async () => {} })));
    assert.match(html, /نورة · 500\.50 ر\.س/, String(canModify));
  }
  // دفعة المالك الحالي: اسمه داخل السند لا في السطر المطوي.
  const own = pay(moved(), staff, 100), html = renderToStaticMarkup(createElement(HorseAccount, { state: own, horse: horse(own), canPay: true, onPay: async () => {} }));
  assert.doesNotMatch(html.slice(html.indexOf("<summary>"), html.indexOf("</summary>")), /سعد/);
});
