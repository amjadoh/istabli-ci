import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type State, type Actor } from "../functions/src/domain";
import { accountRevision, isReceipt } from "../functions/src/accounts";
import { receiptCash } from "../functions/src/receipt-cash";
import { ownerMonthPaid } from "../src/owner-collection";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
function seed() {
  const s = emptyState();
  s.horses = [{ id: "horse", name: "خيل", ownerId: "owner", ownerName: "مالك", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", paymentTiming: "start", boardingFee: 1000 }];
  return s;
}
const pay = (s: State, amount: number, day: string, periods: string[]) => applyCommand(s, admin, { action: "income.pay", id: "horse", requestId: "receipt_" + day,
  data: { amount, paidAt: day, paymentType: "arrears", periods, method: "bank", expectedRevision: accountRevision(s, s.horses[0]) } }, day + "T12:00:00Z");
// إسطبلي: قرار أمجد ٢٩ نوفمبر: «تم السداد» لا يظهر بجانبه رقم سالب. إلغاء سند أكتوبر في نوفمبر يظهر في كشف الحساب، لا في بطاقة نوفمبر.
test("بطاقة «تم السداد هذا الشهر» لا تكون سالبة عند إلغاء سند شهر سابق", () => {
  let s = pay(seed(), 1000, "2026-10-05", ["2026-10"]);
  assert.equal(ownerMonthPaid(s, s.horses, "2026-10"), 1000);
  s = applyCommand(s, admin, { action: "income.void", id: s.income.find(isReceipt)!.id, requestId: "void_nov",
    data: { reason: "تصحيح تسجيل", expectedRevision: accountRevision(s, s.horses[0]) } }, "2026-11-10T12:00:00Z");
  const novemberCash = receiptCash(s).filter(r => r.ownerId === "owner" && r.collectedAt.startsWith("2026-11")).reduce((n, r) => n + Number(r.amount), 0);
  assert.equal(novemberCash, -1000);
  assert.equal(ownerMonthPaid(s, s.horses, "2026-11"), 0);
  assert.equal(ownerMonthPaid(s, s.horses, "2026-10"), 0);
  s = pay(s, 1000, "2026-11-12", ["2026-11"]);
  assert.equal(ownerMonthPaid(s, s.horses, "2026-11"), 1000);
});

// إسطبلي (الجولة ٣٢، C-31، الصف 150): رئيسية مالك الخيل بالترتيب المعتمد: «بانتظار موافقتك» ← «المستحق حتى اليوم» ← «خدمات اليوم»
// ← بطاقات «خيلي» ← واتساب. («خدمات اليوم» تلي «المستحق حتى اليوم» مباشرة بين بطاقات المالك.)
test("C-31: ترتيب رئيسية مالك الخيل", async () => {
  const { readFileSync } = await import("node:fs");
  const app = readFileSync("src/App.tsx", "utf8");
  const home = app.slice(app.indexOf('{a.dataReady !== false && tab === "dashboard" && ('), app.indexOf('{tab === "horses" && ('));
  const order = ['message("awaitingYourApproval")', "<OwnerDueCard ", "<OwnerToday ", "<OwnerHorseCards ", 'message("contactTheStableOnWhatsapp")']
    .map((marker) => { const at = home.indexOf(marker); assert.ok(at > 0, marker); return at; });
  assert.deepEqual([...order].sort((x, y) => x - y), order);
  const ownerBlocks = home.slice(order[1], order[3]).split("\n").filter((line) => /\{ownerId &&/.test(line));
  assert.equal(ownerBlocks.length, 2, "بين «المستحق حتى اليوم» وبطاقات «خيلي» بطاقة المالك «خدمات اليوم» وحدها");
});
