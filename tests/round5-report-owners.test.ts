// إسطبلي (الجولة الخامسة، البند 18، D-021): ملخص تقرير الشهر (Excel وPDF من الأسطر نفسها) لخيل انتقل: رقم المالك الحالي كبطاقته وورقة «الخيل»،
// وحصة المالك السابق باسمه، والمجموع يضمهما. باليد: وسام 22/12 «يبقى» = فهد 2,520 وسعد 1,200. وبرهان مسدد 3,720 ثم «ينتقل» = سعد 1,200 ومقدّمة فهد 1,200.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type State } from "../functions/src/domain";
import { accountRevision, horseAccount, ownerViews } from "../functions/src/accounts";
import { financialSummary, horseFinance } from "../functions/src/finance";
import { horseMonthBalance } from "../src/owner-statement";
import { horseSheet } from "../src/export-horses";
import { reportCredits, reportData } from "../src/report-data";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const cents = (n: number) => Math.round(n * 100);
let seq = 0;
const run = (s: State, action: string, data: any, day: string, id?: string) => applyCommand(s, admin, { action, ...(id ? { id } : {}), requestId: "r5r_" + String(++seq).padStart(5, "0"), data }, day + "T09:00:00Z");
const horse = (s: State, id: string) => s.horses.find((h) => h.id === id)!;
function stable(from = "2026-12-01"): State {
  let s: State = { ...emptyState(), owners: [{ id: "fahd", displayName: "فهد" }, { id: "saad", displayName: "سعد" }] as any };
  s = run(s, "service.save", { kind: "horse", name: "تمشية", billing: "monthly", price: 620 }, from);
  for (const [id, name] of [["wisam_horse", "وسام"], ["burhan_horse", "برهان"]]) {
    s = applyCommand(s, admin, { action: "horse.save", requestId: id, data: { name, ownerId: "fahd", status: "boarding", entryDate: from, dueDate: from, boardingFee: 3100, billingPolicy: "per_day", paymentTiming: "start", feeding: [] } }, from + "T06:00:00Z");
    s = run(s, "horse.services.save", { services: [{ serviceId: s.services[0].id, price: 620, startDate: from }] }, from, id);
  }
  return s;
}
const move = (s: State, id: string, choice: string, day = "2026-12-22") => { const h = horse(s, id); return run(s, "horse.save", { name: h.name, ownerId: "saad", status: h.status, entryDate: h.entryDate, dueDate: h.dueDate,
  boardingFee: h.boardingFee, billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, feeding: [], ownerTransfer: choice }, day, id); };
function example() {
  let s = stable();
  s = run(s, "income.pay", { paymentType: "partial", periods: [], amount: 3720, paidAt: "2026-12-02", method: "cash", expectedRevision: accountRevision(s, horse(s, "burhan_horse")) }, "2026-12-02", "burhan_horse");
  return move(move(s, "wisam_horse", "keep"), "burhan_horse", "move");
}
test("18: وسام 1,200 على سعد و2,520 على فهد باسمه، وبرهان 1,200 على سعد ومقدّمة فهد 1,200، كالبطاقة وورقة الخيل", () => {
  const s = example(), lines = new Map(reportData(s, "2026-12").lines);
  assert.equal(lines.get("وسام · المتبقي"), 1200);
  assert.equal(lines.get("وسام · المتبقي · المالك السابق فهد"), 2520);
  assert.equal(lines.get("برهان · المتبقي"), 1200);
  assert.equal(lines.get("برهان · دفعة مقدّمة للمالك السابق فهد"), 1200);
  assert.equal(lines.has("برهان · المتبقي · المالك السابق فهد"), false);
  const [headers, rows] = horseSheet(s, "2026-12"), at = headers.findIndex((x) => x.startsWith("المتبقي"));
  assert.deepEqual(rows.map((r) => [r[0], r[1], r[at]]), [["وسام", "سعد", 1200], ["وسام", "فهد", 2520], ["برهان", "سعد", 1200]]);
  for (const id of ["wisam_horse", "burhan_horse"]) assert.equal(horseFinance(s, horse(s, id), "2026-12").outstanding, horseMonthBalance(s, horse(s, id), "2026-12", "2026-12-22").total, id);
  const f = financialSummary(s, "2026-12");
  assert.deepEqual([f.outstanding, f.debtCount, f.expected, f.services], [4920, 2, 6200, 1240], "2,520 + 1,200 + 1,200، والإيراد كما هو");
  assert.deepEqual(reportCredits(f.horses), [["برهان · دفعة مقدّمة للمالك السابق فهد", 1200]]);
});
test("18: خيل بلا نقل ملكية: التقرير كما كان بلا أي سطر جديد، والتقرير المحفوظ قبلها يُقرأ كما حُفظ", () => {
  const s = stable(), f = financialSummary(s, "2026-12");
  assert.ok(f.horses.every((h) => !("previousOwners" in h)));
  assert.deepEqual([f.outstanding, f.horses.map((h) => h.outstanding)], [7440, [3720, 3720]]);
  assert.equal(reportData(s, "2026-12").lines.some(([label]) => label.includes("السابق")), false);
  const saved = { summary: { ...f, movement: { revenue: 1, cost: 1, net: 0 } }, createdAt: "2026-12-31T09:00:00Z" } as any;
  assert.equal(new Map(reportData(s, "2026-12", saved).lines).get("وسام · المتبقي"), 3720);
});
test("18: مطابقة ثلاثة أشهر (نوفمبر–يناير): متبقي التقرير = مجموع كشوف الملاك بالهللة", () => {
  const s = move(stable("2026-11-10"), "wisam_horse", "keep", "2026-12-22");
  // نوفمبر أُقفل والخيل باسم فهد، فتقريره المحفوظ لا يتغير بنقل ديسمبر.
  for (const [month, end, current, previous] of [["2026-11", "2026-11-30", 2604, 0], ["2026-12", "2026-12-31", 1200, 5124], ["2027-01", "2027-01-31", 4920, 5124]] as const) {
    const f = financialSummary(s, month, end), row = f.horses.find((h) => h.name === "وسام")!;
    assert.deepEqual([row.outstanding, row.previousOwners], [current, previous ? [{ ownerId: "fahd", ownerName: "فهد", outstanding: previous, credit: 0 }] : undefined], month);
    const all = s.horses.flatMap((h) => ownerViews(s, h).map((v) => horseAccount(s, h, end, end, v.key).items.filter((x) => x.dueDate <= end).reduce((n, x) => n + cents(x.remaining), 0)));
    assert.equal(cents(f.outstanding), all.reduce((n, x) => n + x, 0), month);
  }
});
