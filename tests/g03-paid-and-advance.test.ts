// إسطبلي (G-03، قرار أمجد ٢١ ديسمبر): «تم السداد 1,000، والدفعة المقدّمة لحالها 500». المستحق = تم السداد + المتبقي.
// «تم السداد» ما غطّته الدفعات من المستحق فقط، والزائد يظهر سطرًا مستقلًا «دفعة مقدّمة»، ولا يرفع «تم السداد» ولا نسبة السداد.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { ownerMonthPaid } from "../src/owner-collection";
import { collectionStatements, ownerTotals } from "../src/owner-statement";

const admin: Actor = { uid: "admin", role: "admin", displayName: "سعد" };
let seq = 0;
function stable(): State {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  s.horses = [{ id: "h", name: "نجمة", ownerId: "o", ownerName: "فهد", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01",
    paymentTiming: "start", boardingFee: 1000, billingPolicy: "full_month" }];
  return s;
}
const pay = (s: State, amount: number, day: string) => applyCommand(s, admin, { action: "income.pay", id: "h", requestId: "g03pay_" + ++seq,
  data: { amount, paidAt: day, paymentType: "partial", periods: [], method: "bank", expectedRevision: accountRevision(s, s.horses[0]) } }, day + "T12:00:00Z");

test("G-03: عليه 1,000 ودفع 1,500 = تم السداد 1,000، ودفعة مقدّمة 500 لحالها", () => {
  const s = pay(stable(), 1500, "2026-10-10");
  const panel = ownerReceivablesToDate(s, "2026-10-10");
  assert.deepEqual([panel.due, panel.collected, panel.outstanding, panel.credit, panel.rate], [1000, 1000, 0, 500, 100]);
  const account = horseAccount(s, s.horses[0], "2026-10-10");
  assert.equal(account.credit, 500);
  assert.deepEqual(account.items.map((x) => [x.amount, x.paid, x.remaining]), [[1000, 1000, 0]]);
  // بطاقة مالك الخيل: «تم السداد هذا الشهر» 1,000 لا 1,500.
  assert.equal(ownerMonthPaid(s, s.horses, "2026-10"), 1000);
  assert.equal(ownerTotals(collectionStatements(s, "2026-10-10")).due, 0);
});

test("G-03: المستحق = تم السداد + المتبقي بالهللة، قبل الدفعة المقدّمة وبعد خصمها من الشهر التالي", () => {
  let s = pay(stable(), 400.25, "2026-10-05");
  let panel = ownerReceivablesToDate(s, "2026-10-10");
  assert.deepEqual([panel.due, panel.collected, panel.outstanding, panel.credit], [1000, 400.25, 599.75, 0]);
  s = pay(s, 1099.75, "2026-10-12"); // المجموع 1,500
  panel = ownerReceivablesToDate(s, "2026-10-31");
  assert.deepEqual([panel.due, panel.collected, panel.outstanding, panel.credit], [1000, 1000, 0, 500]);
  // أول نوفمبر: الدفعة المقدّمة تُخصم من رسوم نوفمبر، فتصير جزءًا من «تم السداد» وتنتهي كدفعة مقدّمة.
  panel = ownerReceivablesToDate(s, "2026-11-01");
  assert.deepEqual([panel.due, panel.collected, panel.outstanding, panel.credit], [2000, 1500, 500, 0]);
  assert.equal(Math.round((panel.collected + panel.outstanding) * 100), Math.round(panel.due * 100));
});

test("G-03: لوحة «مستحقات ملاك الخيل» تعرض «تم السداد» مما غطّى المستحق، و«دفعة مقدّمة» سطرًا مستقلًا", () => {
  const source = readFileSync("src/home-finance.tsx", "utf8");
  assert.match(source, /<dt>\{FINANCE\.settled\}<\/dt><dd className="pos"><bdi>\{amount\(r\.collected\)\}<\/bdi><\/dd>/);
  assert.match(source, /\{r\.credit > 0 && <><dt>\{FINANCE\.credit\}<\/dt><dd><bdi>\{amount\(r\.credit\)\}<\/bdi><\/dd><\/>\}/);
});
