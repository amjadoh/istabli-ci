// إسطبلي (الجولة ٣٠، إصلاحات المراجعة المستقلة dl/r30-review.md): كل اختبار بسيناريو المراجعة نفسه بأرقامه.
// م-2 عمود «رسوم الإيواء» في التصدير برسوم الشهر الفعلية · ن-1 لا «دخل الخيل» بجانب «رسوم الإيواء» و«الخدمات».
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { horseAccount, accountRevision } from "../functions/src/accounts";
import { FINANCE, FINANCE_EN } from "../functions/src/finance-terms";
import { reportData } from "../src/report-data";
import { netRows } from "../src/horse-net-report";
import { horseSheet } from "../src/export-horses";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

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


/** «برق» رسومه 600 من أكتوبر، موعده أول الشهر، وغُيّرت رسومه إلى 800 من يناير. */
function barqStable(): State {
  const s = emptyState();
  s.owners = [{ id: "saad", displayName: "سعد" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "saad", ownerName: "سعد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-12-01",
    boardingFee: 600, billingPolicy: "full_month", paymentTiming: "start", feeding: [], boardingHistory: [{ month: "0000-00", fee: 600, policy: "full_month" }] }];
  return edit(s, { boardingFee: 800 }, DEC, "r30_review_barq_fee", "barq");
}


test("م-2: عمود «رسوم الإيواء» في تصدير ديسمبر = رسوم ديسمبر الفعلية (600) لا المجدولة (800)، و«الخدمات» و«رسوم إيواء عن أشهر سابقة» عمودان", () => {
  const s = barqStable();
  assert.equal(horse(s, "barq").boardingFee, 800);
  // إسطبلي (تنظيف ما قبل الإطلاق، البند ٤): حُذف مسار الورقة بلا الأرقام المالية (لم يكن يصل إليه أحد)، فتُفحص الورقة الكاملة وحدها.
  {
    const [headers, rows] = horseSheet(s, "2026-12");
    const col = (label: string) => headers.indexOf(label);
    assert.ok(col(ar.boardingFees) > 0);
    assert.equal(rows[0][col(ar.boardingFees)], 600);
    assert.equal(rows[0][col(ar.services)], 0);
    assert.equal(rows[0][col(ar.priorMonthsBoarding)], 0);
    assert.equal(headers.filter((h) => h === ar.boardingFees).length, 1, "اسم واحد لعمود واحد");
    assert.ok(!headers.some((h) => /دخل الخيل/.test(h)), "لا «دخل الخيل»");
  }
  const [headers, rows] = horseSheet(add(closedStable()), "2026-12");
  assert.equal(rows[0][headers.indexOf(ar.boardingFees)], 1000);
  assert.equal(rows[0][headers.indexOf(ar.priorMonthsBoarding)], 4000);
});

test("ن-1: لا «دخل الخيل» في التقرير الشهري ولا في «صافي كل خيل»؛ السطران «رسوم الإيواء» و«الخدمات» كالبطاقة", () => {
  const s = add(closedStable());
  const lines = reportData(s, "2026-12", undefined, "ar").lines.map(([label, value]) => [plain(label), value]);
  assert.ok(!lines.some(([label]) => /دخل الخيل/.test(String(label))));
  assert.deepEqual(lines.find(([label]) => label === "نجمة · رسوم الإيواء"), ["نجمة · رسوم الإيواء", 1000]);
  assert.deepEqual(lines.find(([label]) => label === "نجمة · رسوم إيواء عن أشهر سابقة"), ["نجمة · رسوم إيواء عن أشهر سابقة", 4000]);
  const english = reportData(s, "2026-12", undefined, "en").lines.map(([label]) => plain(String(label)));
  assert.ok(!english.some((label) => /Horse income/.test(label)));
  const row = netRows(s, "2026-12").find((r) => r.id === ID)!;
  assert.deepEqual(row.parts, [[ar.boardingFees, 1000], [ar.priorMonthsBoarding, 4000]]);
  assert.equal(row.income, 5000);
  // القاموس: لا مفتاح «دخل الخيل» ولا نص فيه.
  assert.equal((FINANCE as Record<string, string>).horseDue, undefined);
  assert.equal((FINANCE_EN as Record<string, string>).horseDue, undefined);
  for (const dict of [ar, en] as Record<string, string>[]) assert.ok(!Object.values(dict).some((v) => /دخل الخيل|Horse income/.test(v)));
});
