// إسطبلي (الجولة ٢٦، D27 وD14 وD29): «سداد المتأخر» لا يعرض «دفعة مقدّمة»، والزر المعطّل يقول السبب وما العمل،
// وحقل سبب الإلغاء إلزامي؛ وكل رقم في بطاقة الخيل وكشفه يقول مداه، و«تم السداد» بمعنى واحد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor } from "../functions/src/domain";
import { planPayment } from "../functions/src/accounts";
import { paymentBlockReason, previewShowsCredit, horseCardFigures, accountToDateText, statementTotalsLabels, type PaymentBlockInput } from "../src/account-labels";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const plain = (text: string) => text.replace(/[⁦-⁩]/g, "");

function lateHorse() {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "r26_d27_h", data: {
    name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-09-01", dueDate: "2026-09-01", boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [] } }, "2026-11-30T09:00:00Z");
  return { s, h: s.horses[0] };
}

// إسطبلي (الجولة ٣٢، E-06، الصف 66): «تكلفة الخيل» (القاموس) بدل «تكلفة رعايته».
test("D27: «سداد المتأخر» بمبلغ أكبر من الأشهر المحددة: قبل كانت المعاينة تعرض «دفعة مقدّمة»، وبعد لا تعرضها والزر يقول السبب", () => {
  const { s, h } = lateHorse();
  // سبتمبر وأكتوبر متأخران (1,000 لكل شهر). حُدد سبتمبر فقط ودُفع 1,500.
  const plan = planPayment(s, h, { paymentType: "arrears", paidAt: "2026-11-30", amount: 1500, periods: ["2026-09"] }, "2026-11-30");
  assert.equal(plan.selectedBalance, 1000);
  assert.ok(plan.advance > 0, "قبل: الحساب يقدّر زيادة كانت تظهر «دفعة مقدّمة» في المعاينة");
  assert.equal(previewShowsCredit("arrears", plan.advance), false);
  assert.equal(previewShowsCredit("partial", 500), true);
  const base: PaymentBlockInput = { validDate: true, paidAt: "2026-11-30", today: "2026-11-30", amount: 1500, editing: false,
    reason: "", paymentType: "arrears", selectedMonths: 1, selectedBalance: plan.selectedBalance };
  assert.equal(plain(paymentBlockReason(base)),
    "المبلغ أكبر من مجموع الأشهر المحددة (1,000.00 ر.س). حدد أشهرًا أخرى، أو أنقص المبلغ، أو اختر «سداد جزئي» ليُحفظ الزائد دفعة مقدّمة.");
  assert.equal(paymentBlockReason({ ...base, amount: 1000 }), "");
  assert.equal(paymentBlockReason({ ...base, selectedMonths: 0 }), "حدد شهرًا واحدًا على الأقل من القائمة أعلاه.");
  assert.equal(paymentBlockReason({ ...base, amount: 0 }), "أدخل المبلغ المستلم.");
  assert.equal(paymentBlockReason({ ...base, validDate: false }), "أدخل تاريخ استلام الدفعة ليُفعَّل الحفظ.");
  assert.equal(paymentBlockReason({ ...base, paidAt: "2026-12-01" }), "تاريخ استلام الدفعة بعد اليوم. اختر اليوم أو تاريخًا قبله.");
  assert.equal(paymentBlockReason({ ...base, editing: true, amount: 1000 }), "اكتب سبب التصحيح ليُفعَّل الحفظ.");
  // التصحيح لا يُقيَّد بمجموع الأشهر (كما في شرط التعطيل نفسه).
  assert.equal(paymentBlockReason({ ...base, editing: true, reason: "خطأ" }), "");
});

test("D27: النموذج يربط السبب بالزر، ويخفي «دفعة مقدّمة» في سداد المتأخر، ويعلّم سبب الإلغاء والتصحيح إلزاميين", () => {
  const ui = readFileSync("src/account-ui.tsx", "utf8");
  assert.match(ui, /aria-describedby=\{blockReason \? "payment-block-reason" : undefined\}/);
  // إسطبلي (الجولة ٢٩، البند ٨): المعاينة تعرف هل هي تصحيح، لأن تصحيح «سداد المتأخر» يقبل فيه الخادم دفعة مقدّمة.
  // إسطبلي (الجولة ٢٩، مراجعة ن-1): ومعها حدّ الخادم للدفعة المقدّمة في التصحيح (التحقق نفسه، والحدّ زيادة).
  assert.match(ui, /previewShowsCredit\(paymentType, plan\.advance, !!editing, advanceLimit\)/);
  assert.doesNotMatch(ui, /\{plan\.advance > 0 && \(/);
  assert.match(ui, /t\("reasonForCancellationRequired"\)\}<\/span><textarea required aria-required="true"/);
  assert.match(ui, /t\("reasonForCorrectionRequired"\)\}<\/span><textarea required aria-required="true"/);
  assert.equal(ar.reasonForCancellationRequired, "سبب الإلغاء (إلزامي)");
  assert.equal(en.reasonForCancellationRequired, "Reason for cancellation (required)");
});

// إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر، approved-decisions.md:128): أُعيد كتابة هذا الاختبار عمدًا. البطاقة صارت باسم الشهر مرة
// واحدة فوق الأرقام (عنوانًا لا داخل كل تسمية)، و«دخل الخيل» صار «رسوم الإيواء» و«الخدمات»، وسطر الحالة بلا بادئة «الحساب حتى اليوم».
// ما بقي من الاختبار القديم كما هو: كل رقم بمداه («المتبقي حتى نهاية الشهر»)، ولا «تم السداد» لخيل لم يُسجَّل له سداد، والمبلغ وعملته لا ينفصلان.
test("D14: بطاقة الخيل: الشهر عنوان واحد، والأرقام بتسميات قصيرة ومداها، وسطر الحالة بلا «تم السداد»", () => {
  const f = { privateHorse: false, expected: 1000, serviceExpected: 0, total: 400, cash: 1500, outstanding: 2000 };
  const card = horseCardFigures(f, "2026-11", true);
  assert.equal(plain(card.heading), "نوفمبر 2026");
  assert.deepEqual(card.rows.map(([label, value]) => [plain(label), value]), [["رسوم الإيواء", 1000], ["تكلفة الخيل", 400],
    ["الدفعات المستلمة", 1500], ["المتبقي حتى نهاية الشهر", 2000]]);
  assert.deepEqual(horseCardFigures({ ...f, privateHorse: true }, "2026-11", false), { heading: "", rows: [] });
  // إسطبلي (الجولة ٢٦، الفحص بالعين): المبلغ وعملته بمسافة لا تنكسر، حتى لا تبقى «ر.س» وحدها في سطر في بطاقة الخيل.
  assert.equal(plain(accountToDateText(2000, 0, "")), "متأخر 2,000.00 ر.س");
  assert.equal(plain(accountToDateText(0, 500, "")), "مستحق اليوم 500.00 ر.س");
  assert.match(plain(accountToDateText(0, 0, "700.00 ر.س في 30/11/2026")), /^القادم 700\.00 ر\.س في 30\/11\/2026$/);
  // قبل: خيل لا متبقي عليه كان يقول «تم السداد» ولو لم يُسجَّل له سداد. بعد: «لا متبقي».
  assert.equal(accountToDateText(0, 0, ""), "لا متبقي");
  const app = readFileSync("src/App.tsx", "utf8");
  assert.doesNotMatch(app, /: message\("paid3"\)\}/);
  assert.match(app, /horseCardFigures\(f, month, seesNet, seesBalances\)/);
  // إسطبلي (الجولة ٣١، قرار المدير بإعادة فحص شكل «التسمية: المبلغ»): لم يعد ينطبق على بطاقة الخيل، لأن قرار ٢ ديسمبر جعل التسمية
  // سطرًا صغيرًا فوق المبلغ (عنصران منفصلان) بلا نقطتين. فيُفحص الشكل الحالي بدله: التسمية والمبلغ في عنصرين، ولا «: » بينهما في النص.
  assert.match(app, /<span className="horse-figure-label">\{label\}<\/span>\s*<b className="horse-figure-amount">\{money\(value\)\}<\/b>/);
  assert.ok(card.rows.every(([label]) => !plain(label).includes(":")), "التسمية بلا نقطتين");
  // والسطر الجديد «خدمات عن أشهر سابقة» (م٤) بجانب «رسوم إيواء عن أشهر سابقة»، ومجموع الأجزاء = دخل الخيل.
  const prior = horseCardFigures({ ...f, priorBoarding: 300, priorServices: 200 }, "2026-11", false);
  assert.deepEqual(prior.rows.map(([label, value]) => [plain(label), value]), [["رسوم الإيواء", 1000], ["رسوم إيواء عن أشهر سابقة", 300],
    ["خدمات عن أشهر سابقة", 200], ["الدفعات المستلمة", 1500], ["المتبقي حتى نهاية الشهر", 2000]]);
});

test("D29: مجموعا كشف الحساب: «مستحق مسجل حتى نهاية الشهر» و«الدفعات المستلمة حتى اليوم» بدل «تم السداد»", () => {
  const labels = statementTotalsLabels("2026-11-30");
  assert.equal(plain(labels.charged), "مستحق مسجل حتى نهاية نوفمبر 2026");
  assert.match(plain(labels.paid), /^الدفعات المستلمة حتى \S*2026\S*$/);
  const ui = readFileSync("src/account-ui.tsx", "utf8");
  assert.match(ui, /\{totalsLabels\.paid\} <b>\{money\(account\.paid\)\}<\/b>/);
  assert.doesNotMatch(ui, /\{t\("paid3"\)\} <b>\{money\(account\.paid\)\}/);
});
