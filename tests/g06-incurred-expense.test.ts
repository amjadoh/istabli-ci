// إسطبلي (G-06، تصحيح أمجد ٢١ ديسمبر): «انا ما افضل احط تاريخ متى يستحق… بس نظرها انو عليه مبلغ مستحق لكن مايطلع متأخر».
// مصروف وقع في نوفمبر يظهر من يوم وقوعه ضمن «مستحق نوفمبر» في متبقي مالك الخيل، بلا تاريخ استحقاق بجانبه، ولا يصير «متأخر»
// إلا مع مستحقات شهره (بعد موعد دفع الخيل). مثال: خيل يدفع أول كل شهر، رسوم نوفمبر 1,000 مسددة، وبيطري 400 يوم 15 نوفمبر.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount, incurredExpense } from "../functions/src/accounts";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { OwnerDueCard, CollectionCard } from "../src/owner-collection";
import { collectionStatements, horseStatement, ownerMonthTotals, ownerTotals } from "../src/owner-statement";
import { statementRows } from "../src/statement-export";
import { accountToDateText } from "../src/account-labels";

const plain = (html: string) => html.replace(/<span class="sj-dec">(.*?)<\/span>/g, "$1").replace(/<[^>]+>/g, " ").replace(/[⁦-⁩]/g, "").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const admin: Actor = { uid: "admin", role: "admin", displayName: "سعد" };
function stable(timing: "start" | "end" = "start"): State {
  let s = emptyState();
  s.owners = [{ id: "o", displayName: "فهد" }];
  s.horses = [{ id: "h", name: "نجمة", ownerId: "o", ownerName: "فهد", status: "boarding", entryDate: "2026-11-01", dueDate: "2026-11-01",
    paymentTiming: timing, boardingFee: 1000, billingPolicy: "full_month",
    accountExtras: [{ id: "vet", name: "علاج بيطري", amount: 400, incurredAt: "2026-11-15" }] }];
  if (timing === "start") s = applyCommand(s, admin, { action: "income.pay", id: "h", requestId: "g06pay_1",
    data: { amount: 1000, paidAt: "2026-11-01", paymentType: "partial", periods: [], method: "bank", expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-01T12:00:00Z");
  return s;
}

test("G-06: بيطري 15 نوفمبر يدخل «مستحق نوفمبر» من يومه في بطاقة مالك الخيل، ولا يظهر «القادم» بتاريخ", () => {
  const s = stable();
  // قبل وقوعه لا شيء.
  assert.deepEqual({ ...ownerMonthTotals(collectionStatements(s, "2026-11-14"), "2026-11-14"), upcoming: 0 }, { total: 0, late: 0, due: 0, upcoming: 0 });
  const rows = collectionStatements(s, "2026-11-20"), totals = ownerMonthTotals(rows, "2026-11-20");
  assert.deepEqual([totals.total, totals.late, totals.due], [400, 0, 400]);
  // «القادم» رسوم ديسمبر وحدها (1,000)، لا 1,400.
  assert.deepEqual(totals.upcoming, [{ date: "2026-12-01", amount: 1000 }]);
  const html = plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows, onStatement: () => {}, day: "2026-11-20" })));
  assert.match(html, /المتبقي حتى نهاية الشهر 400\.00 ر\.س/);
  assert.match(html, /مستحق نوفمبر 400\.00 ر\.س/);
  assert.match(html, /علاج بيطري 400\.00 ر\.س/);
  assert.match(html, /القادم 1,000\.00 ر\.س في 01\/12\/2026/);
  assert.doesNotMatch(html, /متأخر/);
});

test("G-06: لا يصير «متأخر» إلا بعد موعد دفع الخيل: 1 ديسمبر مستحق اليوم، و2 ديسمبر متأخر", () => {
  const s = stable();
  const at = (day: string) => { const r = horseStatement(s, s.horses[0], day); return [r.late, r.dueToday, r.incurred, r.due]; };
  assert.deepEqual(at("2026-11-20"), [0, 0, 400, 0]);
  assert.deepEqual(at("2026-11-30"), [0, 0, 400, 0]);
  assert.deepEqual(at("2026-12-01"), [0, 1400, 0, 1400]);
  assert.deepEqual(at("2026-12-02"), [1400, 0, 0, 1400]);
  const card = (day: string) => { const t = ownerMonthTotals(collectionStatements(s, day), day); return [t.total, t.late, t.due]; };
  assert.deepEqual(card("2026-12-01"), [1400, 0, 1400]);
  assert.deepEqual(card("2026-12-02"), [1400, 1400, 0]);
});

test("G-06: الكشف «حتى اليوم» يعرضه «مستحق نوفمبر» بلا تاريخ، خارج «المتبقي» وخارج «القادم»، ولوحة مالك الإسطبل كما هي", () => {
  const s = stable(), h = s.horses[0], day = "2026-11-20";
  const statement = horseStatement(s, h, day);
  assert.deepEqual(statement.upcoming, [{ date: "2026-12-01", amount: 1000 }]);
  assert.equal(statement.incurred, 400);
  assert.equal(ownerTotals([statement]).incurred, 400);
  const item = horseAccount(s, h, day).items.find((x) => x.id === "vet")!;
  assert.equal(item.dueDate, "2026-12-01", "موعد التأخر يبقى موعد دفع الخيل");
  assert.equal(incurredExpense(item, day), true);
  assert.equal(incurredExpense(item, "2026-11-14"), false);
  assert.equal(incurredExpense(item, "2026-12-01"), false);
  const card = plain(renderToStaticMarkup(createElement(CollectionCard, { row: statement, owner: true, open: () => {}, day })));
  assert.match(card, /مستحق نوفمبر 400\.00 ر\.س/);
  assert.match(card, /القادم 1,000\.00 ر\.س في 01\/12\/2026/);
  assert.equal(plain(accountToDateText(0, 0, "1,000.00 ر.س في 01/12/2026", 400, "2026-11")), "مستحق نوفمبر 400.00 ر.س");
  // التصدير: سطر «مستحق نوفمبر» بتاريخ الكشف، والبند بتاريخ المصروف (15 نوفمبر) لا بتاريخ استحقاق.
  const rows = statementRows(s, "o", day);
  assert.deepEqual(rows.find((r) => r[1] === "مستحق نوفمبر"), ["نجمة", "مستحق نوفمبر", day, 400]);
  assert.deepEqual(rows.find((r) => r[1] === "علاج بيطري")!.slice(2, 4), ["2026-11-15", 400]);
  assert.ok(!rows.some((r) => r[1] === "القادم" && r[3] === 1400));
  // لوحة «مستحقات ملاك الخيل» عند مالك الإسطبل «حتى اليوم» (D-109): لم تتغير.
  const panel = ownerReceivablesToDate(s, day);
  assert.deepEqual([panel.due, panel.collected, panel.outstanding], [1000, 1000, 0]);
});

test("G-06: خيل يدفع آخر الشهر: البيطري مع «مستحق نوفمبر» في البطاقة، وخارج «القادم» في الكشف، ومتأخر من 1 ديسمبر", () => {
  const s = stable("end"), h = s.horses[0];
  const totals = ownerMonthTotals(collectionStatements(s, "2026-11-20"), "2026-11-20");
  assert.deepEqual([totals.total, totals.late, totals.due], [1400, 0, 1400]);
  const statement = horseStatement(s, h, "2026-11-20");
  assert.equal(statement.incurred, 400);
  assert.deepEqual(statement.upcoming, [{ date: "2026-11-30", amount: 1000 }]);
  assert.deepEqual([horseStatement(s, h, "2026-11-30").dueToday, horseStatement(s, h, "2026-12-01").late], [1400, 1400]);
});

test("G-06 (مراجعة): آخر يوم في الشهر يبقى البيطري ضمن «مستحق نوفمبر» في بطاقة مالك الخيل (كان يسقط منها يوم 30 نوفمبر فقط)", () => {
  const s = stable();
  const card = (day: string) => { const t = ownerMonthTotals(collectionStatements(s, day), day); return [t.total, t.late, t.due]; };
  assert.deepEqual(card("2026-11-29"), [400, 0, 400]);
  assert.deepEqual(card("2026-11-30"), [400, 0, 400]);
  const html = plain(renderToStaticMarkup(createElement(OwnerDueCard, { rows: collectionStatements(s, "2026-11-30"), onStatement: () => {}, day: "2026-11-30" })));
  assert.match(html, /المتبقي حتى نهاية الشهر 400\.00 ر\.س/);
  assert.match(html, /علاج بيطري 400\.00 ر\.س/);
  // والكشف «حتى اليوم» في اليوم نفسه كما هو: خارج «المتبقي»، رقمًا مستقلًا.
  const statement = horseStatement(s, s.horses[0], "2026-11-30");
  assert.deepEqual([statement.due, statement.incurred, statement.components.length], [0, 400, 0]);
});
