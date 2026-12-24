// إسطبلي (سهولة الاستخدام، المبالغ ورسائلها): A-14 «مستحق الشهر» بلا متبقٍ، وA-31 (ومعه B-14) حد الرقم في رسالته، وB-21 صف واحد للمتبقي في ملف الكشف، وE-16 المبلغ بهللاته في معاينة الإيواء وواتساب.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount, incurredExpense, planPayment } from "../functions/src/accounts";
import { paymentBlockReason, type PaymentBlockInput } from "../src/account-labels";
import { billingPreview } from "../src/billing-start";
import { decimalMessage } from "../src/decimal-input";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import { statementRows } from "../src/statement-export";
import { arrearsMessage, bookingMessage } from "../src/whatsapp-messages";

const DAY = "2026-12-24";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
/** «نجمة» لفهد: إيواء 1,500 «أول كل شهر» من ديسمبر. */
const owned = () => applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: "horse_najma", data: { name: "نجمة", ownerId: "fahd", status: "boarding",
  entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee: 1500, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");
/** سدّد فهد إيواء ديسمبر كله. */
const settled = (s: State) => applyCommand(s, admin, { action: "income.pay", id: "horse_najma", requestId: "receipt_1", data: { paymentType: "monthly", periods: [], amount: 1500, paidAt: DAY, method: "cash",
  expectedRevision: accountRevision(s, s.horses[0]) } }, DAY + "T09:00:00Z");

test("A-14: «مستحق الشهر» والشهر مسدد: الرسالة تقول السبب وما العمل، ولا تطلب مبلغًا في خانة مقفلة", () => {
  const s = owned(), paid = settled(s);
  const chosen = (x: State) => planPayment(x, x.horses[0], { paymentType: "monthly", paidAt: DAY, amount: 0 }, DAY).selectedBalance;
  assert.deepEqual([chosen(s), chosen(paid)], [1500, 0]);
  const base: PaymentBlockInput = { validDate: true, paidAt: DAY, today: DAY, amount: chosen(paid), editing: false, reason: "", paymentType: "monthly", selectedMonths: 0, selectedBalance: 0 };
  assert.match(paymentBlockReason(base), /^لا متأخر ولا مستحق حتى شهر تاريخ استلام الدفعة\. اختر «سداد جزئي» لإدخال المبلغ المستلم؛.*دفعةً مقدّمة/);
  assert.equal(paymentBlockReason({ ...base, amount: 1500, selectedBalance: 1500 }), "");
  // الأنواع التي تُكتب فيها الخانة، والتصحيح، كما كانت.
  for (const other of [{ paymentType: "partial" }, { paymentType: "arrears", selectedMonths: 1 }, { editing: true, reason: "خطأ" }]) assert.equal(paymentBlockReason({ ...base, ...other }), "أدخل المبلغ المستلم.");
  // فاتورة بيطري 20 ديسمبر موعدها 1 يناير: «مستحق ديسمبر» في الكشف (D-117)، فلا يُقال «لا مستحق»؛ «سداد جزئي» يسددها.
  const vet = applyCommand(paid, admin, { action: "expense.save", requestId: "vet_bill", data: { name: "بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: ["horse_najma"], expenseKind: "operating", chargedTo: "owner",
    incurredAt: "2026-12-20" } }, DAY + "T09:00:00Z");
  const items = horseAccount(vet, vet.horses[0], DAY).items.filter((x) => x.remaining > 0);
  assert.deepEqual([chosen(vet), items.map((x) => [x.name, x.remaining, incurredExpense(x, DAY)])], [0, [["بيطري", 300, true]]]);
  assert.match(paymentBlockReason({ ...base, incurredDue: true }), /^اختر «سداد جزئي» لإدخال المبلغ المستلم؛ يُوزع على الأقدم أولًا من المستحقات المسجلة على الخيل/);
  assert.match(readFileSync("src/account-ui.tsx", "utf8"), /incurredDue: validDate && account\.items\.some\(\(x\) => x\.remaining > 0 && incurredExpense\(x, paidAt\)\) \}\) : "";/);
  // النصان قائمان من قبل، ويُقرآن معًا بالإنجليزية كذلك.
  assert.match(en.noUnpaidMonthsThroughTheMonthOf + " " + en.choosePartialPaymentAndEnterTheAmount, /receipt\. Choose Partial payment/);
});

test("A-31 وB-14: رسالة الرقم المرفوض تقول الحد نفسه", () => {
  const none = { valueMissing: false, typeMismatch: false, patternMismatch: false, tooShort: false, tooLong: false, rangeUnderflow: false, rangeOverflow: false, stepMismatch: false, badInput: false };
  const limits = { min: 0.01, max: 1000000, step: 0.01 };
  assert.equal(decimalMessage({ ...none, rangeUnderflow: true }, limits), "أدخل قيمة لا تقل عن 0.01");
  assert.equal(decimalMessage({ ...none, rangeUnderflow: true, stepMismatch: true }, limits), "أدخل قيمة لا تقل عن 0.01", "0.001: الحد قبل المنازل");
  assert.equal(decimalMessage({ ...none, rangeOverflow: true }, { min: "0.01", step: "0.01", max: "1000000" }), "أدخل قيمة لا تزيد على 1,000,000");
  assert.equal(decimalMessage({ ...none, rangeOverflow: true }, { min: 0.01, max: 4.75, step: 0.01 }), "أدخل قيمة لا تزيد على 4.75", "«صرف يدوي» والمتوفر 4.75");
  assert.equal(decimalMessage({ ...none, stepMismatch: true }, limits), ar.valueTwoDecimals);
  assert.equal(decimalMessage({ ...none, stepMismatch: true }, { step: 1e-8 }), "تحقق من القيمة المدخلة", "كمية بثماني منازل");
  assert.equal(decimalMessage(none, limits), "تحقق من القيمة المدخلة", "حروف في خانة الرقم");
  const source = readFileSync("src/decimal-input.tsx", "utf8");
  assert.match(source, /field\.setCustomValidity\(invalid \? decimalMessage\(check\.validity, \{ min, max, step \}\) : ""\);/);
  assert.deepEqual([ar.valueTwoDecimals, en.valueTwoDecimals], ["أدخل قيمة بمنزلتين عشريتين على الأكثر، مثل 12.50", "Enter a value with up to two decimal places, such as 12.50."]);
});

test("B-21: ملف كشف المالك: المتبقي صف واحد باسمه في الكشف «المتبقي على هذا الخيل»، أول صفوف الخيل", () => {
  const s = owned(), rows = statementRows(s, "fahd", DAY), due = horseAccount(s, s.horses[0], DAY).outstanding;
  assert.equal(due, 1500);
  assert.deepEqual(rows.slice(0, 2), [["نجمة", "المتبقي على هذا الخيل", DAY, 1500], ["نجمة", "متأخر", DAY, 1500]]);
  assert.equal(rows.some((r) => r[1] === "المستحق حتى اليوم"), false);
  // خيل مسدد: يبقى صفه بصفر، فلا يظن قارئ الملف أن الخيل ناقص منه.
  const paid = settled(s);
  assert.deepEqual(statementRows(paid, "fahd", DAY)[0], ["نجمة", "المتبقي على هذا الخيل", DAY, 0]);
});

test("E-16: معاينة رسوم الإيواء في نموذج الخيل بهللاتها كالكشف", () => {
  const preview = (boardingFee: number) => billingPreview(emptyState(), { status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", boardingFee, billingPolicy: "full_month", paymentTiming: "end" }, DAY)!.lines[0];
  assert.equal(preview(1500), "ستُحتسب رسوم الإيواء من ديسمبر 2026: 1,500.00 ر.س شهريًا.");
  assert.equal(preview(1500.5), "ستُحتسب رسوم الإيواء من ديسمبر 2026: 1,500.50 ر.س شهريًا.");
});
test("E-16: رسالتا واتساب (تأكيد الحجز والمتأخر) بهللاتها وفاصل الآلاف", () => {
  const booking = { id: "b", who: "visitor", visitorName: "سالم", serviceName: "ركوب الخيل", date: "2026-12-30", time: "17:30", policy: { freeHours: 0, noShow: "none" } };
  for (const [price, text] of [[150, "150.00"], [75.5, "75.50"], [1500, "1,500.00"]] as const) assert.ok(bookingMessage("confirmed", "الواحة", { ...booking, price }).includes(`المبلغ ${text} ر.س.`), text);
  assert.doesNotMatch(bookingMessage("confirmed", "الواحة", { ...booking, price: 0 }), /المبلغ/, "خدمة مجانية بلا مبلغ");
  assert.match(arrearsMessage("الواحة", { id: "o", displayName: "فهد" }, 4500), / يبلغ 4,500\.00 ر\.س\./);
});
