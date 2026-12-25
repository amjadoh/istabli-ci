// إسطبلي (الجولة ٢٧، الإصلاحات بعد المراجعة المستقلة، الواجهة): البنود المفتوحة ٢ و٣ و٤ و٥ و٧ و٩ في dl/r27-review.md.
// «المتبقي على هذا الخيل» برقم واحد، و«رصيد سابق» صف باسمه، والموعد في العرض. كل رقم بالهللة، واليوم ١٥ نوفمبر ٢٠٢٦ (القادم آخر الشهر).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount, planPayment } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { horseMonthBalance, horseStatement, ownerOutstanding } from "../src/owner-statement";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const NOW = "2026-11-30T09:00:00Z";
let seq = 0;

function addHorse(s: State, entryDate: string, dueDate: string, extra: Record<string, unknown> = {}, now = NOW) {
  if (!s.owners.length) s.owners = [{ id: "o", displayName: "مالك" }];
  const id = "r27f_h" + ++seq;
  const next = applyCommand(s, admin, { action: "horse.save", requestId: id, data: {
    name: "خيل " + seq, ownerId: "o", status: "boarding", entryDate, dueDate, boardingFee: 1000,
    billingPolicy: "full_month", paymentTiming: "end", feeding: [], ...extra } }, now);
  return { s: next, h: next.horses.find((x) => x.id === id)! };
}

test("البند ٥: نموذج العرض يعرض الخيارين ويرسل الموعد، ورسالة القبول تذكر الموعد المثبت", () => {
  const ui = readFileSync("src/services-ui.tsx", "utf8");
  assert.ok(ui.includes('name="offerPaymentTiming"'));
  assert.ok(ui.includes("paymentTiming: chosenTiming"));
  assert.ok(ui.includes('message("chooseOfferDueTiming")'));
  assert.ok(readFileSync("src/accept-offer.tsx", "utf8").includes('value5: t(r.paymentTiming === "start" ? "acceptDueStart" : "acceptDueEnd")'));
  assert.equal(ar.chooseOfferDueTiming, "اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر");
  assert.ok(ar.offerDueTimingChoose.includes("موعد استحقاق رسوم الإيواء") && en.offerDueTimingChoose.includes("boarding fee due date"));
});

// ── البنود ٢ و٣ و٧: «المتبقي على هذا الخيل» برقم واحد ───────────────────────────────────

const MID = "2026-11-15", MID_NOW = "2026-11-15T09:00:00Z";
function juneHorse() {
  return addHorse(emptyState(), "2026-06-01", "2026-06-01", { boardingFee: 1000.5 }, MID_NOW);
}

test("البند ٣: «المتبقي على الخيل» في قائمة الملاك = المتأخر + المستحق اليوم، كالكشف و«المتبقي على الملاك»", () => {
  const { s, h } = juneHorse();
  const statement = horseStatement(s, h, MID);
  // قبل الإصلاح: account.outstanding = 6,003 (يشمل نوفمبر القادم آخر الشهر). بعده 5,002.50 كالكشف.
  assert.equal(horseAccount(s, h, MID).outstanding, 6003);
  assert.deepEqual(ownerOutstanding(s, "o", MID), { due: 5002.5, late: 5002.5 });
  assert.equal(ownerOutstanding(s, "o", MID).due, statement.due);
  assert.deepEqual(ownerOutstanding(s, "o", "2026-11-30"), { due: 6003, late: 5002.5 });
  const app = readFileSync("src/App.tsx", "utf8");
  assert.ok(app.includes("ownerOutstanding(s, o.id, today())"));
  assert.ok(!app.includes("accounts.reduce((sum, account) => sum + account.outstanding, 0)"));
});

test("البند ٢: الرقم بعد الدفعة يشمل القادم حتى نهاية الشهر، فيُسمّى بمداه", () => {
  const { s, h } = juneHorse();
  const plan = planPayment(s, h, { paymentType: "partial", paidAt: MID, amount: 1000, periods: [] }, MID);
  // 6,003 حتى نهاية نوفمبر − 1,000 = 5,003؛ ليس رقم «المتبقي على هذا الخيل» في الكشف (5,002.50).
  assert.equal(plan.remaining, 5003);
  const ui = readFileSync("src/account-ui.tsx", "utf8");
  assert.ok(ui.includes('{t("horseBalanceThroughMonth", { month: monthName(today.slice(0, 7)) })}: {money(remainingAfter)}'));
  assert.ok(!ui.includes("{FINANCE.horseBalance}: {money(plan.remaining)}"));
  assert.equal(ar.horseBalanceThroughMonth.replace("{month}", "نوفمبر 2026"), "المتبقي على هذا الخيل حتى نهاية نوفمبر 2026");
});

test("البند ٧: السطر تحت الرقم الكبير في الكشف يقول مداه «حتى <اليوم>»، لا «البنود المحمّلة حتى نهاية الشهر»", () => {
  const ui = readFileSync("src/account-ui.tsx", "utf8");
  assert.ok(ui.includes('<small>{t("throughDate", { date: displayDate(today) })}</small>'));
  assert.ok(!ui.includes("chargesThroughTheEndOf") && !ui.includes("ownerPaymentsThrough"));
  assert.equal("chargesThroughTheEndOf" in ar, false);
  assert.equal(ar.throughDate, "حتى {date}");
  assert.equal(en.throughDate, "Through {date}");
});

// ── البند ٤: «رصيد سابق» صف مستقل في تفاصيل بطاقة الخيل ─────────────────────────────────

test("البند ٤: «رصيد سابق» صف باسمه في بطاقة الخيل، لا ضمن «خدمات ومصروفات أخرى»، والمجموع كما هو", () => {
  const { s, h } = addHorse(emptyState(), "2024-11-15", "2026-11-01", { openingAmount: "2500.75" });
  const f = horseFinance(s, h, "2026-11");
  // قبل الإصلاح: extrasOutstanding = 2,500.75 (الرصيد داخل الخدمات والمصروفات).
  assert.deepEqual([f.boardingOutstanding, f.extrasOutstanding, f.openingOutstanding, f.outstanding], [1000, 0, 2500.75, 3500.75]);
  const ui = readFileSync("src/finance-ui.tsx", "utf8");
  // إسطبلي (العطل 9، ٢٢ ديسمبر): الصف باسمه كما كان، ومبلغه من «المتبقي حتى نهاية الشهر» الموحّد (وتقرير محفوظ بأرقامه).
  assert.ok(ui.includes('{(monthBalance?.opening ?? f.openingOutstanding) > 0 && <tr><td>{t("openingBalanceRow")}</td>'));
  const card = horseMonthBalance(s, h, "2026-11", "2026-11-20");
  assert.deepEqual([card.boarding, card.services + card.expenses, card.opening, card.total], [1000, 0, 2500.75, 3500.75]);
  assert.equal(ar.openingBalanceRow, "رصيد سابق");
  assert.equal(en.openingBalanceRow, "Opening balance");
});

test("البند ٤: خيل بلا رصيد سابق: لا تغيير في صفي الإيواء والخدمات", () => {
  const { s, h } = addHorse(emptyState(), "2026-11-01", "2026-11-01");
  const f = horseFinance(s, h, "2026-11");
  assert.deepEqual([f.boardingOutstanding, f.extrasOutstanding, f.openingOutstanding, f.outstanding], [1000, 0, 0, 1000]);
});

test("البند ٩: حقل «رصيد سابق» في نموذج الخيل أقصاه مليون ريال، كالخادم", () => {
  assert.ok(readFileSync("src/billing-start.tsx", "utf8").includes("max={1000000}"));
});

// ── من الفحص بالعين: سطر النتيجة في نموذج الخيل مع «رصيد سابق» ─────────────────────────────

test("سطر النتيجة لا يقول «لا متأخرات» وفي حقل «رصيد سابق» مبلغ، ويبقى كما هو بلا رصيد", async () => {
  const { billingPreview } = await import("../src/billing-start");
  const values = { status: "boarding", entryDate: "2024-11-15", dueDate: "2026-11-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end" };
  const s = emptyState();
  assert.ok(billingPreview(s, values, "2026-11-15")!.lines.includes(ar.boardingPreviewNoArrears));
  assert.ok(!billingPreview(s, { ...values, openingAmount: "2500.75" }, "2026-11-15")!.lines.includes(ar.boardingPreviewNoArrears));
  // رصيد لا يجوز (يبدأ الحساب من شهر الدخول) لا يغيّر السطر.
  assert.ok(billingPreview(s, { ...values, entryDate: "2026-11-01", openingAmount: "5" }, "2026-11-15")!.lines.includes(ar.boardingPreviewNoArrears));
});

test("جهّز إسطبلك: الخيار الثالث نصه في عنصر مستقل، والشرح المفتوح سطر كامل تحته (يقيسه mobile-design-check)", () => {
  const ui = readFileSync("src/stable-setup.tsx", "utf8"), css = readFileSync("src/style.css", "utf8");
  assert.ok(ui.includes('" check-field-info"') && ui.includes('<span className="check-field-text">'));
  assert.ok(css.includes(".check-field-info{flex-wrap:wrap}") && css.includes(".check-field-info .info-tip-text{flex:1 0 100%"));
  assert.ok(readFileSync("scripts/mobile-design-check.cjs", "utf8").includes("جهّز إسطبلك: الخيار الثالث وشرحه عند"));
});
