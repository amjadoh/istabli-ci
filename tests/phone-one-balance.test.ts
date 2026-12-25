// إسطبلي (العطل 9 وT-121، تجربة السامسونج ٢٢ ديسمبر ٢٠٢٦، الجولة ٣): «المتبقي حتى نهاية الشهر» رقم واحد في رئيسية مالك الخيل والكشف وبطاقة الخيل.
// «برق»: إيواء 3,000 + تمشية 420 + حدوتان 500 (موعدهما 1 يناير) + علاج بيطري 300 على المالك، ودُفع 1,800.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount, planPayment } from "../functions/src/accounts";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { reportData } from "../src/report-data";
import * as statement from "../src/owner-statement";
import { OwnerDueCard } from "../src/owner-collection";
import { HorseFinancialPanel } from "../src/finance-ui";
import { HorseAccount } from "../src/account-ui";
import { horseCardFigures } from "../src/account-labels";
import { t } from "../src/i18n";
import { displayAmount, displayMonthName } from "../src/format";

const TODAY = "2026-12-22", MONTH = "2026-12";
const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" };
const plain = (html: string) => html.replace(/<span class="sj-dec">(.*?)<\/span>/g, "$1").replace(/<[^>]+>/g, " ").replace(/[⁦-⁩]/g, "").replace(/\s+/g, " ");
function barq(): State {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }];
  const shoe = (id: string, date: string) => ({ id, source: "record", serviceId: "shoe", name: "حدوة", unit: "time", quantity: 1, unitPrice: 250, amount: 250, date, createdAt: date + "T09:00:00Z" });
  s.horses = [{ id: "barq", name: "برق", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "start",
    billingPolicy: "per_day", boardingFee: 3000, feeding: [], services: [{ serviceId: "walk", name: "تمشية", billing: "monthly", history: [{ month: MONTH, price: 420 }] }],
    serviceCharges: [shoe("a", "2026-12-20"), shoe("b", TODAY)] }];
  const at = TODAY + "T09:00:00.000Z";
  const vet = applyCommand(s, admin, { action: "expense.save", requestId: "one_vet", data: { name: "علاج بيطري", cost: 300, frequency: "once", allocationScope: "selected", horseIds: ["barq"],
    expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-12-15" } }, at);
  return applyCommand(vet, admin, { action: "income.pay", id: "barq", requestId: "one_pay", data: { paymentType: "partial", periods: [], amount: 1800, paidAt: TODAY, method: "cash",
    expectedRevision: accountRevision(vet, vet.horses[0]) } }, at);
}
test("العطل 9: الرئيسية والكشف والبطاقة وقائمة الخيل 1,920 حتى نهاية الشهر، وحتى اليوم 1,620، والحدوتان 500 خارجهما", () => {
  const s = barq(), h = s.horses[0], row = statement.horseStatement(s, h, TODAY), card = statement.horseMonthBalance(s, h, MONTH, TODAY);
  assert.equal(row.due, 1620);
  assert.equal(statement.ownerMonthTotals([row], TODAY).total, 1920, "الرئيسية");
  assert.equal(card.total, 1920, "البطاقة");
  assert.deepEqual([card.late, card.due, card.boarding, card.services, card.expenses, card.later, card.laterDate], [1620, 300, 1200, 420, 300, 500, "2027-01-01"]);
  const f = statement.withMonthBalance(horseFinance(s, h, MONTH), s, h, MONTH, TODAY);
  assert.equal(horseCardFigures(f, MONTH, false).rows.at(-1)![1], 1920, "قائمة الخيل");
});
test("العطل 9: المتبقي بعد دفعة لم تُحفظ = رقم البطاقة بعد حفظها", () => {
  const s = barq(), h = s.horses[0];
  for (const amount of [100, 1620, 1700, 1920, 2500]) {
    const data = { paymentType: "partial", periods: [], amount, paidAt: TODAY, method: "cash" };
    const before = statement.balanceAfterPayment(s, h, { amount, allocations: planPayment(s, h, data, TODAY).allocations, paidAt: TODAY }, TODAY);
    const saved = applyCommand(s, admin, { action: "income.pay", id: "barq", requestId: "one_try_" + amount, data: { ...data, expectedRevision: accountRevision(s, h) } }, TODAY + "T10:00:00.000Z");
    assert.equal(before, statement.horseMonthBalance(saved, saved.horses[0], MONTH, TODAY).total, String(amount));
  }
});
test("العطل 9: الشاشات الثلاث تعرض الرقم نفسه، والبطاقة تذكر مصروفات المالك وما يُستحق بعد الشهر، والكشف يفرّق «حتى اليوم» و«حتى نهاية الشهر»", (t2) => {
  // الشاشات تقرأ تاريخ اليوم من الجهاز؛ يُثبَّت على يوم المثال.
  mock.timers.enable({ apis: ["Date"], now: Date.parse(TODAY + "T09:00:00.000Z") });
  t2.after(() => mock.timers.reset());
  const now = TODAY, month = MONTH, live = barq(), h = live.horses[0];
  const row = statement.horseStatement(live, h, now), total = displayAmount(row.monthCard.total).replace(/[⁦-⁩]/g, "");
  assert.ok(row.monthCard.total > row.due, "المصروف داخل رقم نهاية الشهر وحده");
  assert.ok(plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows: [row], onStatement: () => {}, day: now }))).includes(`${t("remainingThroughMonthEnd")} ${total}`));
  const card = plain(renderToStaticMarkup(createElement(HorseFinancialPanel, { state: live, horse: h, month, staff: false })));
  assert.ok(card.includes(`${t("horseBalanceThroughMonth", { month: displayMonthName(month) }).replace(/[⁦-⁩]/g, "")} ${total}`), card);
  assert.match(card, /مصروفات على المالك 300\.00/);
  assert.match(card, /لا يشمل خدمات هذا الشهر التي تُستحق في [\d/]+: 500\.00 ر\.س/);
  const account = plain(renderToStaticMarkup(createElement(HorseAccount, { state: live, horse: h, canPay: false, onPay: async () => {} })));
  assert.ok(account.includes(`${t("balanceThroughMonthLine", { month: displayMonthName(month) }).replace(/[⁦-⁩]/g, "")} ${total}`), account.slice(0, 600));
  assert.ok(account.includes("حتى " + now.split("-").reverse().join("/")));
  assert.equal(horseAccount(live, h, now).items.length, 5);
});
test("المراجعة: تقرير مالك الإسطبل الشهري بالرقم نفسه: كان يعرض لبرق 2,420 («حتى نهاية الشهر») وبطاقته 1,920", () => {
  const s = barq(), report = financialSummary(s, MONTH);
  assert.equal(report.outstanding, 1920);
  assert.equal(report.horses.find((h) => h.id === "barq")!.outstanding, 1920);
  assert.equal(reportData(s, MONTH).lines.find(([label]) => label === "برق" + t("outstanding5"))![1], 1920, "PDF وExcel المحفوظ");
  // الحدوتان لا تسقطان: تدخلان في الشهر الذي تُستحقان فيه.
  assert.equal(financialSummary(s, "2027-01").outstanding, statement.horseMonthBalance(s, s.horses[0], "2027-01", "2027-01-31").total);
  assert.equal(financialSummary(s, MONTH).services, 920, "والإيراد كما هو بتاريخ الخدمة");
});
