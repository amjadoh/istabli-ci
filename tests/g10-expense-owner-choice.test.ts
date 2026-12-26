// إسطبلي (G-10، قرار أمجد ٢١ ديسمبر): مصروف بتاريخ قبل نقل الملكية أُدخل بعده:
// «يبقى الخيار للموظف او مالك الاسطبل يختار يحطها على مين».
// مثال: «نجمة» 1,000 بالشهر، انتقلت 15 نوفمبر من فهد إلى سعد («يبقى على المالك القديم»). في 28 نوفمبر يُدخل علاج بيطري 400.55 بتاريخ 10 نوفمبر (شهر نوفمبر ما زال مفتوحًا).
import { test } from "node:test";
import assert from "node:assert/strict";
import { emptyState, visibleState, type Actor, type State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";
import { horseAccount, ALL_OWNERS } from "../functions/src/accounts";
import { EXPENSE_OWNER_INVALID, EXPENSE_OWNER_NO_PREVIOUS, EXPENSE_OWNER_TRANSFER_FIXED, OWNER_CHOICE_NEEDED, TRANSFERRED_ACCOUNT, expenseHasTransferShare, ownerOnDate } from "../functions/src/owner-transfer";
import { serverMessageKey } from "../functions/src/server-messages";
import { expensePreviousOwners, horseExpenseFields, horseExpensePayload, horseExpenseValues } from "../src/app-rules";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };
const staff: Actor = { uid: "st", role: "employee", displayName: "سالم" };
const newOwner: Actor = { uid: "u2", role: "owner", displayName: "سعد", ownerRecordId: "o2" };
const oldOwner: Actor = { uid: "u1", role: "owner", displayName: "فهد", ownerRecordId: "o1" };
const H = "g10_horse";
const at = (d: string) => d + "T09:00:00Z";
let seq = 0;
function transferred(choice = "keep"): State {
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  const data = { name: "نجمة", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { ...data, ownerId: "o1" } }, at("2026-10-01"));
  return applyCommand(s, admin, { action: "horse.save", id: H, requestId: "g10_transfer" + ++seq, data: { ...data, ownerId: "o2", ownerTransfer: choice } }, at("2026-11-15"));
}
const horse = (s: State) => s.horses.find((h) => h.id === H)!;
const vet = (s: State, extra: Record<string, unknown>, a: Actor = admin, id?: string) =>
  applyCommand(s, a, { action: "expense.save", id, requestId: id ? "g10_edit" + ++seq : "g10_vet" + ++seq, data: { name: "علاج بيطري", cost: 400.55, frequency: "once",
    allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-11-10", ...extra } }, at("2026-11-28"));
const expenseOn = (s: State, owner?: string) => horseAccount(s, horse(s), "2026-12-15", undefined, owner).items.filter((x) => x.kind === "expense").map((x) => [x.name, x.amount, x.remaining]);
const outstanding = (s: State, owner?: string) => horseAccount(s, horse(s), "2026-12-15", undefined, owner).outstanding;

test("G-10: مصروف بتاريخ قبل النقل: بالاختيار «المالك وقت المصروف» يقع على فهد، و«المالك الحالي» يقع على سعد، وبلا اختيار يُرفض", () => {
  const base = transferred();
  assert.deepEqual(ownerOnDate(base, horse(base), "2026-11-10"), { id: "o1", name: "فهد" });
  assert.equal(ownerOnDate(base, horse(base), "2026-11-15"), null, "يوم النقل للمالك الجديد");
  const before = [outstanding(base, "o1"), outstanding(base), outstanding(base, ALL_OWNERS)];
  assert.deepEqual(before, [2000, 1000, 3000]);

  const onOld = vet(base, { billedOwner: "previous" });
  assert.deepEqual([expenseOn(onOld, "o1"), expenseOn(onOld)], [[["علاج بيطري", 400.55, 400.55]], []]);
  assert.deepEqual([outstanding(onOld, "o1"), outstanding(onOld), outstanding(onOld, ALL_OWNERS)], [2400.55, 1000, 3400.55]);
  assert.equal(onOld.expenses.at(-1)!.billedOwner, "previous");

  // بلا اختيار: يُطلب (D-148، أحكام المراجعة، 7).
  assert.throws(() => vet(base, {}), new RegExp(OWNER_CHOICE_NEEDED));
  {
    const s = vet(base, { billedOwner: "current" });
    assert.deepEqual([expenseOn(s, "o1"), expenseOn(s)], [[], [["علاج بيطري", 400.55, 400.55]]]);
    assert.deepEqual([outstanding(s, "o1"), outstanding(s), outstanding(s, ALL_OWNERS)], [2000, 1400.55, 3400.55]);
    assert.equal(s.expenses.at(-1)!.billedOwner, undefined);
  }
});

test("G-10: الخادم يتحقق: اختيار غير معروف يُرفض، و«المالك وقت المصروف» لمصروف بعد النقل أو على الإسطبل يُرفض، والموظف يختار كذلك", () => {
  const base = transferred();
  assert.throws(() => vet(base, { billedOwner: "o1" }), new RegExp(EXPENSE_OWNER_INVALID));
  assert.throws(() => vet(base, { billedOwner: "previous", incurredAt: "2026-11-20" }), new RegExp(EXPENSE_OWNER_NO_PREVIOUS));
  assert.throws(() => vet(base, { billedOwner: "previous", chargedTo: "stable" }), new RegExp(EXPENSE_OWNER_NO_PREVIOUS));
  assert.ok(serverMessageKey(EXPENSE_OWNER_INVALID) && serverMessageKey(EXPENSE_OWNER_NO_PREVIOUS));
  const byStaff = vet(base, { billedOwner: "previous" }, staff);
  assert.equal(outstanding(byStaff, "o1"), 2400.55);
});

test("G-10: المالك الجديد لا يرى المصروف ولا اسم القديم، والقديم يراه في «خيل منتقل»؛ وتعديل المبلغ وحذف المصروف يتبعان", () => {
  let s = vet(transferred(), { billedOwner: "previous" });
  const id = s.expenses.at(-1)!.id;
  const mine = visibleState(s, newOwner);
  assert.deepEqual(horseAccount(mine, mine.horses[0], "2026-12-15").items.map((x) => [x.name, x.remaining]), [["إيواء 2026-12", 1000]]);
  assert.ok(!JSON.stringify(mine.horses).includes("فهد") && !JSON.stringify(mine.horses).includes("o1"));
  const record = () => visibleState(s, oldOwner).activities.find((x) => x.action === TRANSFERRED_ACCOUNT)!;
  assert.equal(record().outstanding, 2400.55);
  assert.ok(record().items.some((x: any) => x.name === "علاج بيطري" && x.amount === 400.55));
  // مالك الإسطبل يعدّل المبلغ: يبقى على فهد بالمبلغ الجديد.
  s = vet(s, { billedOwner: "previous", cost: 250.25 }, admin, id);
  assert.deepEqual([expenseOn(s, "o1"), expenseOn(s)], [[["علاج بيطري", 250.25, 250.25]], []]);
  assert.equal(record().outstanding, 2250.25);
  // ثم ينقله للمالك الحالي.
  const moved = vet(s, { billedOwner: "current", cost: 250.25 }, admin, id);
  assert.deepEqual([expenseOn(moved, "o1"), expenseOn(moved)], [[], [["علاج بيطري", 250.25, 250.25]]]);
  // والحذف يزيله عن فهد.
  s = applyCommand(s, admin, { action: "expense.delete", id, requestId: "g10_delete" }, at("2026-11-29"));
  assert.deepEqual([expenseOn(s, "o1"), outstanding(s, "o1"), outstanding(s, ALL_OWNERS)], [[], 2000, 3000]);
  assert.equal(record().outstanding, 2000);
  assert.ok(!JSON.stringify(s.ownerPeriods).includes("علاج بيطري"));
});

test("G-10 النموذج: السؤال يظهر فقط لمصروف على المالك بتاريخ قبل النقل، والافتراضي المالك وقت المصروف", () => {
  const s = transferred(), h = horse(s);
  const previous = (day: string) => ownerOnDate(s, h, day)?.name || "";
  const field = horseExpenseFields(h, previous).find((f) => f.name === "billedOwner")!;
  const values = { ...horseExpenseValues("2026-12-01"), name: "علاج", cost: 400.55 };
  assert.equal(values.billedOwner, "previous");
  assert.equal(field.hidden!({ ...values, chargedTo: "owner", incurredAt: "2026-11-10" }), false);
  assert.match(field.hintFor!({ ...values, chargedTo: "owner", incurredAt: "2026-11-10" }), /كان المالك فهد، والمالك الحالي سعد/);
  assert.equal(field.hidden!({ ...values, chargedTo: "owner", incurredAt: "2026-11-20" }), true, "بعد النقل");
  assert.equal(field.hidden!({ ...values, chargedTo: "stable", incurredAt: "2026-11-10" }), true, "على الإسطبل");
  assert.equal(horseExpensePayload(H, { ...values, chargedTo: "owner", incurredAt: "2026-11-10" }, previous).billedOwner, "previous");
  assert.equal(horseExpensePayload(H, { ...values, chargedTo: "owner", incurredAt: "2026-11-10", billedOwner: "current" }, previous).billedOwner, "current");
  assert.equal(horseExpensePayload(H, { ...values, chargedTo: "owner", incurredAt: "2026-11-20" }, previous).billedOwner, undefined);
  assert.equal(horseExpensePayload(H, { ...values, chargedTo: "stable", incurredAt: "2026-11-10" }, previous).billedOwner, undefined);
});

// إسطبلي (G-10، مراجعة ٢١ ديسمبر): مصروف كان مسجلًا قبل النقل وله حصة نقل محفوظة (غير معلَّمة assigned): تعديله لا يسأل «على أي مالك؟»،
// والخادم يرفض أي اختيار عليه، فلا تضيع حصة النقل ولا تنتقل.
function withOldExpense(choice = "keep"): { s: State; id: string } {
  let s: State = emptyState();
  s.owners = [{ id: "o1", displayName: "فهد" }, { id: "o2", displayName: "سعد" }];
  const data = { name: "نجمة", status: "boarding", entryDate: "2026-10-01", dueDate: "2026-10-01", boardingFee: 1000, billingPolicy: "full_month", paymentTiming: "end", feeding: [] };
  s = applyCommand(s, admin, { action: "horse.save", requestId: H, data: { ...data, ownerId: "o1" } }, at("2026-10-01"));
  s = applyCommand(s, admin, { action: "expense.save", requestId: "g10_old" + ++seq, data: { name: "علاج بيطري", cost: 400.55, frequency: "once",
    allocationScope: "selected", horseIds: [H], expenseKind: "operating", chargedTo: "owner", incurredAt: "2026-11-10" } }, at("2026-11-12"));
  const id = s.expenses.at(-1)!.id;
  s = applyCommand(s, admin, { action: "horse.save", id: H, requestId: "g10_oldt" + ++seq, data: { ...data, ownerId: "o2", ownerTransfer: choice } }, at("2026-11-15"));
  return { s, id };
}

test("G-10 (مراجعة): مصروف له حصة نقل محفوظة: الخادم يرفض اختيار المالك عليه، وتعديله بلا اختيار يُبقي الحصة على المالك القديم", () => {
  const { s, id } = withOldExpense();
  assert.equal(expenseHasTransferShare(s, id), true);
  assert.deepEqual([expenseOn(s, "o1"), expenseOn(s)], [[["علاج بيطري", 400.55, 400.55]], []]);
  for (const billedOwner of ["previous", "current"])
    assert.throws(() => vet(s, { billedOwner }, admin, id), new RegExp(EXPENSE_OWNER_TRANSFER_FIXED), billedOwner);
  assert.ok(serverMessageKey(EXPENSE_OWNER_TRANSFER_FIXED));
  // تعديل المبلغ بلا اختيار: يبقى على فهد بالمبلغ الجديد، ولا شيء على سعد.
  const edited = vet(s, { cost: 300 }, admin, id);
  assert.deepEqual([expenseOn(edited, "o1"), expenseOn(edited)], [[["علاج بيطري", 300, 300]], []]);
  assert.equal(edited.expenses.find((e) => e.id === id)!.billedOwner, undefined);
  // مصروف بلا حصة نقل (أُدخل بعد النقل): الاختيار يبقى متاحًا كما كان.
  const fresh = vet(s, { billedOwner: "previous", name: "تطعيم" });
  assert.equal(expenseHasTransferShare(fresh, fresh.expenses.at(-1)!.id), false);
});

test("G-10 (مراجعة) النموذج: تعديل مصروف له حصة نقل محفوظة لا يعرض السؤال ولا يرسل اختيارًا، والمصروف الجديد بتاريخ قبل النقل يعرضه", () => {
  const { s, id } = withOldExpense();
  const values = { expenseKind: "owner_charge", horseIds: [H], incurredAt: "2026-11-10" };
  assert.deepEqual(expensePreviousOwners(s, { ...values, id }), []);
  assert.deepEqual(expensePreviousOwners(s, values), [{ previous: "فهد", current: "سعد" }]);
  assert.deepEqual(expensePreviousOwners(s, { ...values, expenseKind: "operating" }), []);
});
