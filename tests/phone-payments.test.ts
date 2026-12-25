// إسطبلي (٢٢ ديسمبر ٢٠٢٦، تجربة السامسونج، الجولة ٢): العطل 7 («سداد المتأخر» لا يعبّئ المبلغ)، والعطل 8 (الموظف يغيّر مبلغ مصروف مسجّل).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount } from "../functions/src/accounts";
import * as labels from "../src/account-labels";

const admin: Actor = { uid: "boss", role: "admin", displayName: "المدير" }, staff: Actor = { uid: "staff", role: "employee", displayName: "موظف" };
const TODAY = "2026-12-22";
let seq = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, unknown>, id?: string) =>
  applyCommand(s, a, { action, id, data, requestId: "pay_" + String(++seq).padStart(4, "0") }, TODAY + "T09:00:00.000Z");
/** «برق»: إيواء 3,000 مقدّم أول الشهر وتمشية 420، ودُفع منه 1,800. */
function barq() {
  const s = emptyState();
  s.owners = [{ id: "fahad", displayName: "فهد" }];
  s.horses = [{ id: "barq", name: "برق", ownerId: "fahad", ownerName: "فهد", status: "boarding", entryDate: "2026-12-01", dueDate: "2026-12-01", paymentTiming: "start",
    billingPolicy: "per_day", boardingFee: 3000, feeding: [], services: [{ serviceId: "walk", name: "تمشية", billing: "monthly", history: [{ month: "2026-12", price: 420 }] }] }];
  return run(s, admin, "income.pay", { paymentType: "partial", periods: [], amount: 1800, paidAt: TODAY, method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, "barq");
}
test("العطل 7: «سداد المتأخر» يضع أشهر المتأخر ومبلغه 1,620 لخيل عليه دفعة جزئية، ويقبله الخادم فيصير المتأخر صفرًا", () => {
  const s = barq(), items = horseAccount(s, s.horses[0], TODAY).items;
  const preset = labels.overduePreset(items, TODAY, "2026-12");
  assert.deepEqual(preset, { periods: ["2026-12"], amount: 1620 });
  const paid = run(s, staff, "income.pay", { paymentType: "arrears", periods: preset.periods, amount: preset.amount, paidAt: TODAY, method: "cash", expectedRevision: accountRevision(s, s.horses[0]) }, "barq");
  assert.deepEqual(labels.overduePreset(horseAccount(paid, paid.horses[0], TODAY).items, TODAY, "2026-12"), { periods: [], amount: 0 });
});
test("العطل 7: ما لم يحل موعده أو بعد شهر الاستلام لا يدخل، والمجموع بالهللة، والزر يستعملها ولا يمس فتح النموذج", () => {
  const item = (dueDate: string, remaining: number) => ({ dueDate, remaining });
  assert.deepEqual(labels.overduePreset([item("2026-11-01", 0.1), item("2026-12-01", 0.2), item("2026-12-31", 50), item("2026-10-01", 0)], TODAY, "2026-12"), { periods: ["2026-11", "2026-12"], amount: 0.3 });
  assert.deepEqual(labels.overduePreset([item("2026-11-01", 100), item("2026-12-01", 200)], TODAY, "2026-11"), { periods: ["2026-11"], amount: 100 });
  assert.match(readFileSync("src/account-ui.tsx", "utf8"), /if \(key === "arrears" && !editing\) \{\s*const preset = overduePreset\(account\.items, today, periodLimit\);/);
});
test("العطل 8 (D-032): الموظف لا يغيّر مبلغ مصروف مسجّل ولا شهره ولا تكراره، ومالك الإسطبل يغيّره", () => {
  const once = { name: "صيانة", cost: 100, frequency: "once", allocationScope: "all_active", horseIds: [], expenseKind: "operating", chargedTo: "stable", incurredAt: "2026-12-05" };
  const monthly = { ...once, name: "كهرباء", frequency: "monthly", startMonth: "2026-12", incurredAt: "" };
  let s = run(emptyState(), staff, "expense.save", once);
  s = run(s, staff, "expense.save", monthly);
  const [a, b] = s.expenses.map((x) => x.id);
  for (const [id, data] of [[a, { ...once, cost: 100.01 }], [a, { ...once, cost: 0 }], [a, { ...once, incurredAt: "2027-01-05" }], [a, monthly],
    [b, { ...monthly, cost: 90 }], [b, { ...monthly, frequency: "weekly" }], [b, { ...monthly, startMonth: "2027-01" }]] as const)
    assert.throws(() => run(s, staff, "expense.save", data, id), /لمالك الإسطبل أو نائبه/, JSON.stringify(data));
  assert.equal(run(s, staff, "expense.save", { ...once, name: "صيانة السور", incurredAt: "2026-12-06" }, a).expenses.find((x) => x.id === a)!.name, "صيانة السور");
  assert.equal(run(s, admin, "expense.save", { ...once, cost: 120 }, a).expenses.find((x) => x.id === a)!.cost, 120);
  const app = readFileSync("src/App.tsx", "utf8"), form = app.slice(app.indexOf("const expenseForm ="), app.indexOf("const expenseForm =") + 5000);
  assert.equal(form.split("...recorded(e)").length - 1, 3, "المبلغ والتكرار وشهر البداية للقراءة عند الموظف");
});
