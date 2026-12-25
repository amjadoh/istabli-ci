// إسطبلي (الجولة السادسة، الأعطال 26 و51 و59 والحكم 4، D-131): «حتى نهاية الشهر» رقم واحد في التوقع والرئيسية، وأسطر التوقع تجمع المجموع ومعها الزوار، و«القادم»
// كل الشهر التالي، و«تم السداد هذا الشهر» يحسب «مصروفات على المالك» كما يحسبها المستحق.
import { registerHooks } from "node:module";
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { emptyState, type Row, type State } from "../functions/src/domain";
import { operationalFollowUp } from "../functions/src/follow-up";
import { ownerReceivablesToDate } from "../functions/src/home-summary";
import { OwnerDueCard, ownerMonthPaid } from "../src/owner-collection";
import { collectionStatements, ownerMonthTotals } from "../src/owner-statement";
registerHooks({ load: (url, context, next) => url.endsWith(".css") ? { format: "module", source: "", shortCircuit: true } : next(url, context) });
const { CashForecast } = await import("../src/follow-up-ui");

const DAY = "2026-12-23", cents = (n: number) => Math.round(n * 100);
mock.timers.enable({ apis: ["Date"], now: new Date(DAY + "T12:00:00Z") });
const text = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/[⁦-⁩‎‏]/g, "").replace(/\s+/g, " ");
const horse = (id: string, name: string, fee: number, timing: "start" | "end", extra: Partial<Row> = {}): Row => ({ id, name, ownerId: "o", ownerName: "فهد", status: "boarding",
  entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: timing, boardingFee: fee, billingPolicy: "full_month", feeding: [], ...extra });
const charge = (id: string, amount: number, date = DAY) => ({ id, serviceId: "svc_" + id, name: "خدمة " + id, unit: "time", quantity: 1, unitPrice: amount, amount, date, createdAt: date + "T08:00:00Z" });
const receipt = (id: string, horseId: string, amount: number, allocations: Row[]) => ({ id, horseId, ownerId: "o", amount, accountVersion: 1, status: "collected", collectedAt: DAY + "T09:00:00Z", allocations });

/** برق 3,000 مقدّم (متأخر) وخدمة 500 موعدها 1/1، وريح 2,000 آخر الشهر (قادم 31/12) وخدمة أمس 200 موعدها 31/12، ولؤلؤة 1,000 مدفوعة وخدمة 95.50 موعدها 1/1،
 *  وفاتورة بيطري 616.90 على لؤلؤة (موعدها 1/1، ووقعت). زائر عليه 180.60، وآخر سدّد. مصروف غير مسدد 400. */
function stable(): State {
  const s = emptyState();
  s.horses = [horse("barq", "برق", 3000, "start", { serviceCharges: [charge("a", 500)] }), horse("rih", "ريح", 2000, "end", { serviceCharges: [charge("b", 200, "2026-12-22")] }),
    horse("lulu", "لؤلؤة", 1000, "start", { serviceCharges: [charge("c", 95.5)] })];
  s.income = [receipt("r1", "lulu", 1000, [{ id: "boarding_2026-12-01", kind: "boarding", dueDate: "2026-12-01", amount: 1000 } as any])] as any;
  s.expenses = [{ id: "vet", name: "علاج", cost: 616.9, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: ["lulu"], allocations: { lulu: 616.9 }, incurredAt: "2026-12-20", createdAt: "2026-12-20T08:00:00Z" },
    { id: "power", name: "كهرباء", cost: 400, frequency: "once", expenseKind: "operating", chargedTo: "stable", allocationScope: "all_active", horseIds: [], allocations: {}, incurredAt: "2026-12-10", createdAt: "2026-12-10T08:00:00Z" }] as any;
  s.expensePayments = [{ id: "p1", expenseId: "vet", amount: 616.9, status: "paid", paidAt: "2026-12-20", period: "2026-12" }] as any;
  s.visitorAccounts = [{ id: "v1", visitorId: "v1", displayName: "زائر", charges: [{ id: "x1", kind: "session", amount: 180.6, date: "2026-12-15" }], payments: [] },
    { id: "v2", visitorId: "v2", displayName: "زائر آخر", charges: [{ id: "x2", kind: "session", amount: 75, date: "2026-12-15" }], payments: [{ id: "y", amount: 75, paidAt: "2026-12-15" }] }] as any;
  return s;
}

test("26: التوقع حتى نهاية الشهر = مجموع بطاقات الملاك، وخدمات موعدها يناير (595.50) خارجه", () => {
  const s = stable(), f = operationalFollowUp(s, DAY).forecast;
  // باليد: 3,000 + (2,000 + 200) + 616.90 = 5,816.90.
  assert.equal(f.receivables.total, 5816.9);
  assert.equal(f.receivables.total, ownerMonthTotals(collectionStatements(s, DAY), DAY).total);
  const home = ownerReceivablesToDate(s, DAY);
  assert.equal(cents(f.receivables.total), cents(home.outstanding) + cents(home.upcoming) + cents(f.receivables.incurred), "الرئيسية: المتبقي + القادم حتى نهاية الشهر + مصروف وقع");
});
test("51: كل مبلغ له سطر، والأسطر تجمع المجموع بالهللة، والمستحق على الزوار (180.60) داخل التوقع", () => {
  const f = operationalFollowUp(stable(), DAY).forecast, r = f.receivables;
  assert.deepEqual([r.priorMonthArrears, r.overdueThisMonth, r.dueToday, r.upcoming, r.incurred], [0, 3000, 0, 2200, 616.9]);
  assert.equal([r.priorMonthArrears, r.overdueThisMonth, r.dueToday, r.upcoming, r.incurred].reduce((n, x) => n + cents(x), 0), cents(r.total));
  assert.equal(f.upcomingDates.reduce((n, x) => n + cents(x.amount), 0), cents(r.upcoming));
  assert.equal(f.visitorsDue, 180.6);
  // استُلم 1,000 + 75، ودُفع 616.90، وغير مسدد 400: 458.10 + 5,816.90 + 180.60 − 400 = 6,055.60.
  assert.equal(f.projectedMovement, 6055.6);
  const html = text(renderToStaticMarkup(createElement(CashForecast, { forecast: f })));
  assert.match(html, /يضاف: المتبقي على الملاك حتى نهاية الشهر 5,816\.90/); assert.match(html, /يضاف: المستحق على الزوار 180\.60/); assert.match(html, /مستحق ديسمبر 616\.90/);
});
test("51: مطابقة ثلاثة أشهر: التوقع آخر كل شهر = بطاقات الملاك، والأسطر تجمعه", () => {
  for (const day of ["2026-12-31", "2027-01-31", "2027-02-28"]) {
    const s = stable(), r = operationalFollowUp(s, day).forecast.receivables;
    assert.equal(r.total, ownerMonthTotals(collectionStatements(s, day), day).total, day);
    assert.equal([r.priorMonthArrears, r.overdueThisMonth, r.dueToday, r.upcoming, r.incurred].reduce((n, x) => n + cents(x), 0), cents(r.total), day);
  }
  // باليد في 31/1: ديسمبر 5,816.90 + 595.50 + يناير (3,000 + 2,000 + 1,000) = 12,412.40.
  assert.equal(operationalFollowUp(stable(), "2027-01-31").forecast.receivables.total, 12412.4);
});
/** خيول خالد: يناير 8,329.00 موعدها 1/1، وأدهم 4,304.00 يدفع آخر الشهر من يناير (ديسمبر مقدّم ومدفوع). */
function khalid(fee = false): State {
  const s = emptyState();
  s.horses = [horse("kahila", "كحيلة", 8329, "start"), horse("adham", "أدهم", 4304, "end", { timingHistory: [{ month: "2026-12", timing: "start" }, { month: "2027-01", timing: "end" }],
    ...(fee ? { serviceCharges: [charge("no_show", 22.58)] } : {}) })];
  return s;
}
test("59: «القادم» كل يناير: 12,633.00، ومع رسوم 22.58 على أدهم 12,655.58 لا 8,351.58", () => {
  const upcoming = (s: State) => ownerMonthTotals(collectionStatements(s, DAY), DAY).upcoming;
  assert.deepEqual(upcoming(khalid()), [{ date: "2027-01-01", amount: 8329 }, { date: "2027-01-31", amount: 4304 }]);
  assert.deepEqual(upcoming(khalid(true)), [{ date: "2027-01-01", amount: 8351.58 }, { date: "2027-01-31", amount: 4304 }]);
  const card = text(renderToStaticMarkup(createElement(OwnerDueCard, { rows: collectionStatements(khalid(true), DAY), onStatement: () => {}, day: DAY })));
  assert.match(card, /القادم 12,655\.58 ر\.س/);
  // آخر الشهر وأوله: دائمًا الشهر التالي كاملًا، لا شهران.
  for (const [day, month] of [["2026-12-31", "2027-01"], ["2027-01-01", "2027-02"], ["2027-01-31", "2027-02"]]) {
    const dues = ownerMonthTotals(collectionStatements(khalid(), day), day).upcoming;
    assert.ok(dues.every((x) => x.date.startsWith(month)), day);
    assert.equal(dues.reduce((n, x) => n + cents(x.amount), 0), 1263300, day);
  }
});
test("الحكم 4: «تم السداد هذا الشهر» يضم فاتورة ديسمبر المسددة (7,390 + 20 = 7,410) ولا يعيدها في يناير", () => {
  const s = emptyState();
  s.horses = [horse("rih", "ريح", 7390, "start")];
  s.expenses = [{ id: "bill", name: "حداد", cost: 20, frequency: "once", expenseKind: "operating", chargedTo: "owner", allocationScope: "selected", horseIds: ["rih"], allocations: { rih: 20 }, incurredAt: DAY, createdAt: DAY + "T07:00:00Z" }] as any;
  s.income = [receipt("r", "rih", 7410, [{ id: "boarding_2026-12-01", kind: "boarding", dueDate: "2026-12-01", amount: 7390 }, { id: "expense_bill", kind: "expense", dueDate: "2027-01-01", amount: 20 }] as any)] as any;
  assert.equal(ownerMonthPaid(s, s.horses, "2026-12"), 7410);
  assert.equal(ownerMonthPaid(s, s.horses, "2027-01"), 0);
});
