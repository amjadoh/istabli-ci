// إسطبلي (D-134، الحكم 8، البند 9): «المتبقي حتى نهاية الشهر» رقم واحد في التقرير والبطاقة وورقة «الخيل» ورئيسية مالك الخيل وتوقع النقد: مصروف على المالك بتاريخ لاحق
// يدخل من يومه. كانت فاتورة 400 بتاريخ 28/12 مسجلة 24/12 تجعل التقرير 3,400 والبطاقة 3,000.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseFinance, financialSummary } from "../functions/src/finance";
import { operationalFollowUp } from "../functions/src/follow-up";
import { horseSheet } from "../src/export-horses";
import { collectionStatements, horseMonthBalance, ownerMonthTotals } from "../src/owner-statement";
import { reportData } from "../src/report-data";
import { t } from "../src/i18n";

const DEC = "2026-12", H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const at = (day: string) => { mock.timers.reset(); mock.timers.enable({ apis: ["Date"], now: new Date(day + "T12:00:00Z") }); };
/** «برق» 3,000 يدفع أول الشهر، وفاتورة «على المالك» 400 بتاريخ 28/12 سُجّلت 24/12: موعدها 1 يناير. */
function barq(): State {
  const s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "fahd", status: "boarding", entryDate: "2026-12-01",
    dueDate: "2026-12-01", boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-12-01T06:00:00Z");
  return applyCommand(s, admin, { action: "expense.save", requestId: "one_vet", data: { name: "علاج", cost: 400, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: [H], incurredAt: "2026-12-28" } }, "2026-12-24T09:00:00Z");
}
/** الرقم في كل مكان يعرضه. */
const everywhere = (s: State, day: string) => {
  const h = s.horses[0], [headers, rows] = horseSheet(s, DEC), report = reportData(s, DEC).lines;
  return { "الملخص": financialSummary(s, DEC, day).outstanding, "صف الخيل": horseFinance(s, h, DEC).outstanding, "التقرير": report.find(([label]) => label === "برق" + t("outstanding5"))![1],
    "ورقة الخيل": rows[0][headers.findIndex((x) => /متبقي/.test(x))], "البطاقة": horseMonthBalance(s, h, DEC, day).total, "رئيسية المالك": ownerMonthTotals(collectionStatements(s, day), day).total,
    "توقع النقد": operationalFollowUp(s, day).forecast.receivables.total };
};
const same = (n: number) => ({ "الملخص": n, "صف الخيل": n, "التقرير": n, "ورقة الخيل": n, "البطاقة": n, "رئيسية المالك": n, "توقع النقد": n });

test("البند 9: 3,000 في كل مكان حتى 27/12، و3,400 من 28/12", (tc) => {
  tc.after(() => mock.timers.reset());
  const s = barq();
  for (const [day, total] of [["2026-12-24", 3000], ["2026-12-27", 3000], ["2026-12-28", 3400], ["2026-12-31", 3400]] as const) { at(day); assert.deepEqual(everywhere(s, day), same(total), day); }
});
test("البند 9: وإيراد ديسمبر واسترداد الفاتورة كما هما بتاريخها، والتقرير المقفل 3,400", (tc) => {
  tc.after(() => mock.timers.reset());
  at("2026-12-24");
  const s = barq();
  assert.deepEqual([financialSummary(s, DEC).revenue, financialSummary(s, DEC).recoveries], [3000, 400]);
  at("2027-01-02");
  const closed = applyCommand(s, admin, { action: "finance.rollover", requestId: "one_rollover", data: {} }, "2027-01-02T09:00:00Z");
  assert.deepEqual([financialSummary(closed, DEC).outstanding, horseMonthBalance(closed, closed.horses[0], DEC, "2027-01-02").total], [3400, 3400]);
});
test("البند 9: خيل سُجّل بعد إقفال نوفمبر، وأكتوبر مفتوح للتعديل: لا متبقي له في بطاقة نوفمبر كتقريره المقفل (كانت 6,000)", (tc) => {
  tc.after(() => mock.timers.reset());
  at("2026-12-17");
  const run = (s: State, action: string, requestId: string, data: any, day: string) => applyCommand(s, admin, { action, requestId, data }, day + "T09:00:00Z");
  const terms = (name: string, day: string) => ({ name, ownerId: "fahd", status: "boarding", entryDate: day, dueDate: day, boardingFee: 3000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] });
  let s = run({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, "horse.save", H, terms("برق", "2026-10-01"), "2026-10-01");
  s = run(run(s, "finance.rollover", "one_close", {}, "2026-12-02"), "finance.reopen", "one_reopen", { month: "2026-10", reason: "تصحيح" }, "2026-12-03");
  s = run(s, "horse.save", "star_horse", terms("نجمة", "2026-10-05"), "2026-12-17");
  const star = s.horses.find((h) => h.id === "star_horse")!, left = (m: string) => [horseFinance(s, star, m).outstanding, horseMonthBalance(s, star, m, "2026-12-17").total];
  assert.deepEqual([left("2026-10"), left("2026-11"), left(DEC)], [[3000, 3000], [0, 0], [9000, 9000]]);
});
