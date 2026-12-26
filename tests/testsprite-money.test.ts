// إسطبلي (فحص TestSprite ٥ ديسمبر، D1–D3): إعادة حالات البلاغ بأرقامها، وتثبيت أن «القادم» في بطاقة الخيل من مصدر الكشف نفسه.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type State, type Actor } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { horseFinance } from "../functions/src/finance";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { horseStatement, ownerTotals } from "../src/owner-statement";
import { ownerMonthPaid } from "../src/owner-collection";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
const day = "2026-12-05";
const seed = () => { const s = emptyState(); s.horses = [{ id: "horse", name: "خيل", ownerId: "owner", ownerName: "مالك", status: "boarding",
  entryDate: "2026-10-01", dueDate: "2026-10-01", paymentTiming: "start", boardingFee: 1500 }]; return s; };
const pay = (s: State, amount: number, at: string, periods: string[]) => applyCommand(s, admin, { action: "income.pay", id: "horse", requestId: "r_" + at,
  data: { amount, paidAt: at, paymentType: "arrears", periods, method: "bank", expectedRevision: accountRevision(s, s.horses[0]) } }, at + "T12:00:00Z");
/** حالة D2/D3: سُدد أكتوبر ونوفمبر وديسمبر (4,500)، ثم مصروف 200 على المالك يوم 5 ديسمبر. */
function paidThenExpense() {
  const s = pay(seed(), 4500, "2026-12-03", ["2026-10", "2026-11", "2026-12"]);
  s.expenses.push({ id: "vet", name: "كشف بيطري فحص", frequency: "once", incurredAt: day, createdAt: day + "T10:00:00Z", allocations: { horse: 200 } } as any);
  return s;
}

test("D1: «متأخر» الكشف حتى اليوم 4,500؛ رقم نموذج الدفعة 3,000 هو الأشهر قبل شهر الاستلام (ديسمبر يُختار سطرًا مستقلًا)", () => {
  const s = seed(), account = horseAccount(s, s.horses[0], day);
  assert.equal(horseStatement(s, s.horses[0], day).late, 4500, "ديسمبر يستحق 01/12 فهو متأخر يوم 05/12 بلا مهلة");
  const formOverdue = account.items.filter((x) => x.remaining > 0 && x.dueDate.slice(0, 7) < day.slice(0, 7)).reduce((n, x) => n + x.remaining, 0);
  assert.equal(formOverdue, 3000);
  assert.equal(account.arrears, 3000);
});

test("D2: مصروف بعد سداد الشهر يستحق مع الدورة القادمة (01/01/2027)؛ الكشف 4,700 مسجل و4,500 مدفوع و0 حتى اليوم", () => {
  const s = paidThenExpense(), h = s.horses[0], account = horseAccount(s, h, day);
  assert.equal(account.items.find((x) => x.id === "expense_vet")!.dueDate, "2027-01-01");
  assert.deepEqual([account.charged, account.paid, horseStatement(s, h, day).due], [4700, 4500, 0]);
  assert.equal(ownerReceivablesToDate(s, day).outstanding, 0);
  // رقم بطاقة الخيل «المتبقي حتى نهاية الشهر» يشمل المصروف المسجل في ديسمبر ولو استحق 01/01 (انحسم في G-06: يظهر «مستحق ديسمبر»).
  assert.equal(horseFinance(s, h, "2026-12").outstanding, 200);
});

// إسطبلي (G-06، قرار أمجد ٢١ ديسمبر): المصروف الذي وقع فعلًا (200 يوم 5 ديسمبر) ليس «القادم» ولا يُعرض له تاريخ استحقاق؛ يظهر
// «مستحق ديسمبر 200». فصار «القادم» رسوم يناير وحدها 1,500 (كان 1,700 مع المصروف).
test("D3: «القادم» في 01/01/2027 رقم واحد (1,500) في الكشف ورئيسية المالك وبطاقتي الخيل، والمصروف «مستحق ديسمبر» 200", () => {
  const s = paidThenExpense(), h = s.horses[0];
  const statement = horseStatement(s, h, day);
  assert.deepEqual(statement.upcoming, [{ date: "2027-01-01", amount: 1500 }]);
  assert.equal(statement.incurred, 200);
  assert.deepEqual(ownerTotals([statement]).upcoming, statement.upcoming);
  // بطاقة القائمة وملف الخيل يقرآن «القادم» من horseStatement، لا من بنود أفق نهاية الشهر (كانت تعطي 200).
  const app = readFileSync("src/App.tsx", "utf8"), finance = readFileSync("src/finance-ui.tsx", "utf8");
  assert.match(app, /const \{ late, dueToday, upcoming: future, incurred \} = cached\?\.statement \?\? horseStatement\(s, h, today\(\)\);/);
  assert.match(finance, /const statement = account \? horseStatement\(reportState, horse, day, account\) : undefined;\n  const future = statement\?\.upcoming \|\| \[\];/);
  for (const [name, source] of [["App.tsx", app], ["finance-ui.tsx", finance]]) assert.doesNotMatch(source, /upcomingDues\(/, name);
});

test("D3: «تم السداد هذا الشهر» = ما غطّته الدفعات من مستحق ديسمبر (1,500)، و«الدفعات المستلمة خلال الشهر» = النقد المستلم في ديسمبر (4,500)", () => {
  const s = paidThenExpense();
  assert.equal(ownerMonthPaid(s, s.horses, "2026-12"), 1500);
  assert.equal(horseFinance(s, s.horses[0], "2026-12").cash, 4500);
});
