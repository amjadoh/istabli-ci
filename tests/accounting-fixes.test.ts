// (منقول من جلسة الأثيل) اختبارات إصلاحات المحاسبة والمنطق: التاريخ المستحيل، التحصيل القديم خارج الكشف، وتقريب المبالغ للهللة.
// (منقول من جلسة الأثيل) بيانات مصطنعة فقط.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, date, emptyState, type Actor, type State } from "../functions/src/domain";
import { horseAccount } from "../functions/src/accounts";

const now = "2026-10-16T10:00:00Z", today = "2026-10-16";
const admin: Actor = { uid: "admin", role: "admin", displayName: "مدير" };
let seq = 0;
const run = (s: State, a: Actor, action: string, data: Record<string, any>, id?: string) =>
  applyCommand(s, a, { action, id, data, requestId: "acct_fix_" + String(++seq).padStart(4, "0") }, now);
const horse = {
  name: "خيل", ownerId: "o", status: "boarding", entryDate: "2026-06-01", dueDate: "2026-06-01",
  paymentTiming: "start", boardingFee: 700, feeding: [],
};
function seed(): State {
  const s = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s.horses = [{ id: "h", ...horse }];
  return s;
}

test("an impossible date is refused with the Arabic message, not an internal RangeError", () => {
  for (const bad of ["2026-13-01", "2026-00-10", "2026-02-30", "2026-10-32", "10/16/2026", ""])
    assert.throws(() => date(bad), (e: any) => !(e instanceof RangeError) && e.message === "التاريخ غير صحيح", bad);
  assert.equal(date("2028-02-29"), "2028-02-29");
  assert.throws(() => run(seed(), admin, "horse.save", { ...horse, entryDate: "2026-13-01", dueDate: "2026-13-01" }),
    (e: any) => !(e instanceof RangeError) && e.message === "التاريخ غير صحيح");
});

test("a legacy receipt for a month outside the statement counts as credit instead of vanishing", () => {
  // تحصيل قديم (بلا accountVersion) لشهر قادم بعد أفق الكشف.
  const s = seed();
  s.horses[0].dueDate = "2026-11-01";
  s.income = [{
    id: "r_dec", horseId: "h", ownerId: "o", amount: 750, boardingFee: 700, dueDate: "2026-12-01",
    expenseShares: [{ expenseId: "gone", amount: 50 }], collectedAt: "2026-10-10T09:00:00Z", status: "collected",
  }];
  const a = horseAccount(s, s.horses[0], today);
  assert.equal(a.items.some((x) => x.id === "boarding_2026-12-01"), false, "الشهر خارج أفق الكشف");
  assert.equal(a.credit, 750, "المدفوع يظهر رصيداً دائناً");
  assert.equal(a.outstanding, 0);

  // وبعد خروج الخيل: تحصيل قديم لشهر بعد تاريخ الخروج.
  const out = seed();
  Object.assign(out.horses[0], { status: "archived", previousStatus: "boarding", exitDate: "2026-09-10", dueDate: "2026-10-01" });
  out.income = [{ id: "r_oct", horseId: "h", ownerId: "o", amount: 700, boardingFee: 700, dueDate: "2026-10-01", collectedAt: "2026-09-05T09:00:00Z", status: "collected" }];
  assert.equal(horseAccount(out, out.horses[0], today).credit, 700);

  // التحصيل القديم لشهر ظاهر في الكشف يبقى سداداً لذلك الشهر كما كان.
  const paid = seed();
  paid.horses[0].dueDate = "2026-10-01";
  paid.income = [{ id: "r_oct", horseId: "h", ownerId: "o", amount: 700, boardingFee: 700, dueDate: "2026-10-01", collectedAt: "2026-10-02T09:00:00Z", status: "collected" }];
  const b = horseAccount(paid, paid.horses[0], today);
  assert.deepEqual([b.credit, b.outstanding, b.items.find((x) => x.id === "boarding_2026-10-01")?.paid], [0, 0, 700]);
});

test("boarding fee and expense cost are stored rounded to the halala", () => {
  let s = seed();
  s = run(s, admin, "horse.save", { ...horse, boardingFee: 700.129 }, "h");
  assert.equal(s.horses[0].boardingFee, 700.13);
  assert.equal(s.horses[0].boardingHistory.at(-1).fee, 700.13);
  s = run(s, admin, "expense.save", { name: "بيطري", cost: 10.129, frequency: "once", allocationScope: "selected", horseIds: ["h"] });
  assert.equal(s.expenses[0].cost, 10.13);

  const owner: Actor = { uid: "u", role: "owner", displayName: "مالك", ownerRecordId: "o" };
  s = run(s, owner, "request.create", { horseName: "جديد", age: "4", requestType: "boarding" });
  s = run(s, admin, "request.review", { status: "awaiting_owner_approval", boardingFee: 2500.129 }, s.registrationRequests[0].id);
  assert.equal(s.registrationRequests[0].boardingFee, 2500.13);
});

test("a horse that became private keeps its legacy receipts out of the account, as before", () => {
  // خيل كان في الإيواء ثم صار ملكاً خاصاً: تحصيله القديم لا يتحول رصيداً دائناً يُخصم منه رسوم خدماته.
  const s = seed();
  Object.assign(s.horses[0], { status: "private", dueDate: "2026-10-01",
    serviceCharges: [{ id: "c1", serviceId: "shoe", serviceName: "الحذوة", date: "2026-10-05", quantity: 1, unitPrice: 150, amount: 150 }] });
  s.income = [{ id: "r_old", horseId: "h", ownerId: "o", amount: 700, boardingFee: 700, dueDate: "2026-09-01",
    expenseShares: [{ expenseId: "e", amount: 40 }], collectedAt: "2026-09-02T09:00:00Z", status: "collected" }];
  const a = horseAccount(s, s.horses[0], today);
  assert.equal(a.credit, 0);
  assert.equal(a.items.filter((x) => x.kind === "boarding").length, 0);
});
