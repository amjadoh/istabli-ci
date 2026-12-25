// إسطبلي (D-134، البند 4): دفعة أُلغيت أو صُحّحت بعد إقفال شهرها: عنوان «الدفعات المستلمة» هو مجموع قائمته، عند الإدارة ومالك الخيل وفي الرسم والملف.
// كان مالك الخيل يرى ديسمبر −1,000 ونوفمبر 0، وعنوان نوفمبر 700 فوق قائمة مجموعها 500 بعد إلغاء دفعة زائر 200.
import { mock, test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import ExcelJS from "exceljs";
import { applyCommand, emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { accountRevision } from "../functions/src/accounts";
import { collectionHistory } from "../functions/src/collection-history";
import { financialSummary, monthMovement } from "../functions/src/finance";
import { monthReceipts } from "../functions/src/receipt-cash";
import { t } from "../src/i18n";

mock.timers.enable({ apis: ["Date"], now: new Date("2026-12-10T12:00:00Z") });
const NOV = "2026-11", DEC = "2026-12", H = "barq_horse";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" }, fahd = { uid: "u", role: "owner", displayName: "فهد", ownerRecordId: "fahd" } as Actor;
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "orc_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const revision = (s: State) => accountRevision(s, s.horses[0]);
/** نوفمبر: دفعة فهد 500 ودفعة الزائرة ليان 200، ثم أُقفل. */
function november() {
  let s = applyCommand({ ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }] } as State, admin, { action: "horse.save", requestId: H, data: { name: "برق", ownerId: "fahd", status: "boarding",
    entryDate: "2026-11-01", dueDate: "2026-11-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "start", feeding: [] } }, "2026-11-01T06:00:00Z");
  s.visitorAccounts = [{ id: "v", visitorId: "v", displayName: "ليان", charges: [{ id: "c", kind: "session", name: "ركوب", amount: 200, date: "2026-11-15", createdAt: "2026-11-15T10:00:00Z" }], payments: [] }] as any;
  s = run(s, "visitor.payment", { amount: 200, method: "cash", paidAt: "2026-11-20" }, "2026-11-20", "v");
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 500, paidAt: "2026-11-21", method: "cash", expectedRevision: revision(s) }, "2026-11-21", H);
  return run(s, "finance.rollover", {}, "2026-12-01");
}
const voided = (s: State) => run(run(s, "visitor.payment.void", { paymentId: s.visitorAccounts[0].payments[0].id, reason: "سُجّلت بالخطأ" }, "2026-12-05", "v"),
  "income.void", { reason: "خطأ", expectedRevision: revision(s) }, "2026-12-05", s.income[0].id);
const corrected = (s: State) => run(s, "income.correct", { reason: "خطأ", paymentType: "partial", periods: [], amount: 700, paidAt: "2026-11-21", method: "bank", expectedRevision: revision(s) }, "2026-12-05", s.income[0].id);
const page = (s: State, month: string, owner?: string) => { const x = monthReceipts(s, month, owner); return { title: x.total, owners: x.owners.map((r) => [r.collectedAt.slice(0, 10), r.amount]), visitors: x.visitors.map((r) => [r.day, r.cents / 100]) }; };

test("البند 4: إلغاء دفعتي نوفمبر بعد إقفاله: نوفمبر 700 وديسمبر −700، وكل عنوان مجموع سطوره", () => {
  const s = voided(november());
  assert.deepEqual(page(s, NOV), { title: 700, owners: [["2026-11-21", 500]], visitors: [["2026-11-20", 200]] });
  assert.deepEqual(page(s, DEC), { title: -700, owners: [["2026-12-05", -500]], visitors: [["2026-12-05", -200]] });
  for (const month of [NOV, DEC]) { const f = financialSummary(s, month, "2026-12-10"); assert.equal(monthReceipts(s, month).total, f.collected + monthMovement(s, month, f).visitorCash, "التقرير " + month); }
});
test("البند 4: مالك الخيل يرى دفعته 500 في نوفمبر وإلغاءها −500 في ديسمبر، ومجموعهما صفر، في صفحته ورسم رئيسيته", () => {
  const mine = visibleState(voided(november()), fahd);
  assert.deepEqual([page(mine, NOV, "fahd"), page(mine, DEC, "fahd")], [{ title: 500, owners: [["2026-11-21", 500]], visitors: [] }, { title: -500, owners: [["2026-12-05", -500]], visitors: [] }]);
  assert.deepEqual(collectionHistory(mine, "2026-12-10T09:00:00Z", "fahd").slice(-2), [{ m: NOV, v: 500 }, { m: DEC, v: -500 }]);
});
test("البند 4: التصحيح 500 ← 700: نوفمبر 500 (تم تصحيحها)، وديسمبر −500 و+700 = 200، والمجموع 700", () => {
  const s = corrected(november()), mine = visibleState(s, fahd);
  for (const state of [s, mine]) assert.deepEqual([NOV, DEC].map((m) => monthReceipts(state, m, "fahd").owners.map((r) => [r.status, r.amount])), [[["replaced", 500]], [["collected", -500], ["collected", 700]]]);
  assert.deepEqual(collectionHistory(s, "2026-12-10T09:00:00Z").slice(-2).map((x) => x.v), [700, 200]);
});
test("البند 4: سجل قديم بلا مبلغ لا يفسد مجموع الشهر", () => {
  const s = november();
  s.income.push({ id: "blank", horseId: H, ownerId: "fahd", status: "collected", collectedAt: "2026-12-03T09:00:00Z" } as any);
  assert.deepEqual([monthReceipts(s, DEC).total, financialSummary(s, DEC, "2026-12-10").collected, collectionHistory(s, "2026-12-10T09:00:00Z").at(-1)!.v], [0, 0, 0]);
});
test("البند 4: عنوان الصفحة وقائمتاها من الدالة نفسها", () => {
  const app = readFileSync("src/App.tsx", "utf8");
  for (const part of ["<Amount value={receipts.total} currency={false} />", "{receipts.visitors.map(", "const received = receipts.owners;"]) assert.ok(app.includes(part), part);
});
test("البند 4: ورقة «الدفعات المستلمة» في ملف كل شهر مجموعها كل دفعات ملخصه، الملاك والزوار: نوفمبر 500 + 200 وديسمبر −500 − 200", async () => {
  const kept = (["window", "localStorage", "document"] as const).map((key) => [key, Object.getOwnPropertyDescriptor(globalThis, key)] as const), makeUrl = URL.createObjectURL;
  const fake = (key: string, value: unknown) => Object.defineProperty(globalThis, key, { value, configurable: true, writable: true });
  let blob: Blob | undefined;
  try {
    fake("window", {}); fake("localStorage", { getItem: () => null }); fake("document", { documentElement: {}, createElement: () => ({ click() {} }) });
    URL.createObjectURL = (b: any) => { blob = b; return "blob:x"; };
    const { exportExcel } = await import("../src/export"), s = voided(november());
    const read = async (month: string) => {
      await exportExcel(s, month);
      const book = new ExcelJS.Workbook(); await book.xlsx.load(await blob!.arrayBuffer());
      const rows: unknown[][] = []; book.getWorksheet(t("paymentsReceived"))!.eachRow((r) => rows.push((r.values as unknown[]).slice(1)));
      const at = (name: string) => rows[0].indexOf(name);
      return rows.slice(1).map((r) => [r[at(t("amount2"))], r[at(t("status"))]]);
    };
    assert.deepEqual([await read(NOV), await read(DEC)], [[[500, t("cancelled")], [200, t("visitorPayments")]], [[-500, t("correctionAdjustment")], [-200, t("correctionAdjustment")]]]);
  } finally {
    URL.createObjectURL = makeUrl;
    for (const [key, prop] of kept) if (prop) Object.defineProperty(globalThis, key, prop); else Reflect.deleteProperty(globalThis, key);
  }
});
