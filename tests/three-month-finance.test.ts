import assert from "node:assert/strict";
import test from "node:test";
import { FinanceBook } from "./sim/finance-book";
import { Reconciliation } from "./sim/finance-reconcile";
import { journal } from "./sim/finance-events";
import { localTrial, command, operator } from "./sim/finance-reconcile";
import { applyCommand } from "../functions/src/domain";
import { collectionStatements, ownerTotals } from "../src/owner-statement";
import { horseAccount } from "../functions/src/accounts";
for (const [seed, first] of [[71, "2026-01"], [79, "2024-02"], [83, "2025-12"]] as const) {
  test("إسطبلي: مطابقة يومية لثلاثة أشهر بالبذرة " + seed, () => {
    const events = journal(first, seed);
    const { audit, s, book } = localTrial(first, events, undefined, "إسطبل " + seed);
    assert.deepEqual([...audit.failures.values()], []);
    assert.equal(s.financialReports.length, 3);
    assert.equal(book.monthsSaved.size, 3);
    assert.ok(s.financialPeriods.find(p => p.id === first)?.closed);
    const late = s.income.find(r => r.id === "audit-late-payment")!;
    assert.equal(late.allocations[0].dueDate.slice(0, 7), first);
    assert.equal(s.financialReports[0].summary.collected, book.monthsSaved.get(first)!.collected / 100);
  });
}
test("إسطبلي: كشف واحد لموظفين وإعادة طلب بعد ضياع الرد", () => {
  const first = "2026-01", events = journal(first, 1);
  const { s } = localTrial(first, events, "2026-01-01");
  const entry = events.find(e => e.requestId === "audit-full")!, c = command(s, entry);
  const after = applyCommand(s, operator, c, entry.at);
  assert.deepEqual(applyCommand(after, operator, c, entry.at), after);
  const copy = structuredClone(after);
  assert.throws(() => applyCommand(after, { ...operator, uid: "موظف-ثان" }, { ...c, requestId: "another-payment" }, entry.at), /تغير كشف الحساب/);
  assert.deepEqual(after, copy);
  assert.equal(after.income.length, 1);
  assert.equal(horseAccount(after, after.horses.find(h => h.id === c.id)!, entry.day).outstanding, 0);
});
test("إسطبلي: مطابقة أرقام نسخة العرض السابقة للريان والصافنات", () => {
  for (const [seed, rayyan] of [[71, true], [79, false]] as const) {
    const first = "2026-08", through = "2026-11-27", uid = "fixture-boarder";
    const { audit, s } = localTrial(first, journal(first, seed, uid, rayyan, 4), through, rayyan ? "الريان" : "الصافنات", uid);
    assert.deepEqual([...audit.failures.values()], []);
    assert.equal(s.financialReports.length, 3);
    if (rayyan) {
      // إسطبلي (D-106، قرار أمجد ٢١ ديسمبر): يوم الخروج ما ينحسب، فأكتوبر ينقص يوم إيواء بالأيام (15.83؛ كانت 1013.65).
      assert.deepEqual(s.financialReports.map(r => r.summary.fundingBalance), [-1615.79, 637.09, 997.82]);
      // إسطبلي: المبالغ المرجعية في صور السامسونج لبيانات الأشهر الثلاثة يوم ٢٧ نوفمبر.
      const rows = collectionStatements(s, through).filter(row => row.horse.ownerId === uid);
      const byHorse = Object.fromEntries(rows.map(row => [row.horse.name, [row.due, row.late, row.upcoming]]));
      assert.deepEqual(byHorse, {
        "نجمة الصحراء": [0, 0, [{date:"2026-11-30", amount:212.46}]],
        // إسطبلي (G-06، D-117، قرار أمجد ٢١ ديسمبر): زيارة بيطرية 33.33 على المالك وقعت 6 نوفمبر وموعدها 30 نوفمبر: تظهر «مستحق نوفمبر»
        // لا «القادم»، فالقادم 1,600 − 33.33 = 1,566.67.
        "ريح الشمال": [3316.66, 3316.66, [{date:"2026-11-30", amount:1566.67}]],
      });
      assert.deepEqual(Object.fromEntries(rows.map(row => [row.horse.name, row.incurred])), { "نجمة الصحراء": 0, "ريح الشمال": 33.33 });
      // إسطبلي (الجولة ٢٩): المجموع يحمل «مستحق اليوم» أيضًا لسطر بطاقة مالك الخيل؛ لا شيء موعده يوم ٢٧ نوفمبر هنا.
      assert.deepEqual(ownerTotals(rows), {due:3316.66, late:3316.66, dueToday:0, incurred:33.33, upcoming:[{date:"2026-11-30", amount:1779.13}]});
    }
    assert.ok(s.financialReports.every(r => r.summary.collected > 0 && r.summary.purchases > 0 && r.summary.salaryPaid > 0 && r.summary.feeding > 0));
    assert.ok(s.income.some(r => r.ownerId === uid && r.paidAt.startsWith("2026-11")));
  }
});
test("إسطبلي: قيم مرجعية للمقدم على شهرين وسداد الأول بعد إقفاله", () => {
  const first = "2026-01", book = new FinanceBook(first), credits: number[] = [];
  for (const e of journal(first, 71)) {
    book.post(e);
    if (e.action === "finance.snapshot")
      credits.push(book.account("seed-horse-fares", e.day).credit);
    if (e.requestId === "audit-late-payment") {
      assert.equal(book.receipts.get(e.requestId)?.old, 150000);
      assert.equal(book.monthsSaved.get(first)!.collected, 538054);
    }
  }
  assert.deepEqual(credits, [210000, 60000, 0]);
  // إسطبلي (D-106، قرار أمجد ٢١ ديسمبر): خرج «صقر» يوم ١٠ مارس، فيوم الخروج ما ينحسب: ٩ أيام (كانت ١٠ أيام 15831).
  assert.equal(book.horseFigures("seed-horse-saqr", "2026-03-31").expected, 14248);
});
test("إسطبلي: يحدد التدقيق أول حركة غيّرت الرقم ولا يستبدلها بحركة لاحقة", () => {
  const first = "2026-01", day = first + "-01";
  const { s, book } = localTrial(first, journal(first, 71), day);
  const audit = new Reconciliation("إسطبل الفحص", book);
  s.mealTypes.find(m => m.id === "seed-feed-barley")!.currentStock += 2;
  audit.verify(s, day, "حركة خاطئة");
  audit.verify(s, day, "حركة لاحقة");
  assert.match([...audit.failures.values()][0], /إسطبل الفحص.*المتوقع.*المسجل.*حركة خاطئة/);
});
