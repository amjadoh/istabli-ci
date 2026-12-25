// إسطبلي (الجولة ٢٥): «الدفعات المستلمة» بدل «تحصيل» في رسائل الخادم.
// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  applyCommand,
  emptyState,
  Actor,
  nextMonth,
  shares,
  bill,
  INCOME_COLLECT_RETIRED,
} from "../functions/src/domain";
import { accountRevision, horseAccount, planPayment } from "../functions/src/accounts";
const admin: Actor = { uid: "admin", role: "admin", displayName: "Admin" },
  owner: Actor = { uid: "owner", role: "owner", displayName: "Owner" };
function seed() {
  const s = emptyState();
  s.users = [{ id: "owner", displayName: "Owner" }];
  s.mealTypes = [{ id: "feed", currentStock: 10 }];
  s.horses = ["h1", "h2"].map((id) => ({
    id,
    name: id,
    ownerId: "owner",
    ownerName: "Owner",
    status: "boarding",
    boardingFee: 2500,
    dueDate: "2026-01-31",
  }));
  return s;
}
let counter = 0;
const cmd = (action: string, id?: string, data?: any) => ({
  action,
  id,
  data,
  requestId: "testop_" + ++counter,
});
test("members cannot perform staff actions or approve other owners requests", () => {
  assert.throws(
    () =>
      applyCommand(
        seed(),
        owner,
        cmd("stock.move", "feed", { type: "add", amount: 4 }),
      ),
    /للإدارة/,
  );
  const s = seed();
  s.registrationRequests = [
    { id: "r", ownerId: "another", status: "awaiting_owner_approval" },
  ];
  assert.throws(
    () => applyCommand(s, owner, cmd("request.accept", "r")),
    /طلبك فقط/,
  );
});
test("disabled accounts cannot mutate", () =>
  assert.throws(
    () =>
      applyCommand(
        seed(),
        { ...admin, disabled: true },
        cmd("meal.delete", "feed"),
      ),
    /معطل/,
  ));
test("stock cannot become negative and rejects invalid amounts", () => {
  const s = seed();
  assert.throws(
    () =>
      applyCommand(
        s,
        admin,
        cmd("stock.move", "feed", { type: "remove", amount: 11 }),
      ),
    /تتجاوز/,
  );
  for (const amount of [-1, "", NaN, Infinity])
    assert.throws(() =>
      applyCommand(
        s,
        admin,
        cmd("stock.move", "feed", { type: "add", amount }),
      ),
    );
  assert.equal(s.mealTypes[0].currentStock, 10);
});
test("stock movement has an atomic balance, history and idempotency receipt", () => {
  const c = cmd("stock.move", "feed", { type: "remove", amount: 3 });
  const s = applyCommand(seed(), admin, c);
  assert.equal(s.mealTypes[0].currentStock, 7);
  assert.equal(s.inventoryTransactions.length, 1);
  assert.deepEqual(applyCommand(s, admin, c), s);
});
test("request approval creates exactly one horse with next due date", () => {
  let s = applyCommand(
    seed(),
    owner,
    cmd("request.create", undefined, {
      horseName: "أصيل",
      age: "4",
      requestType: "boarding_breeding",
    }),
    "2026-01-31T12:00:00Z",
  );
  const id = s.registrationRequests[0].id;
  s = applyCommand(
    s,
    admin,
    cmd("request.review", id, {
      status: "awaiting_owner_approval",
      boardingFee: 2000,
    }),
  );
  const c = cmd("request.accept", id, { expectedOffer: 1, expectedDay: "2026-01-31" });
  s = applyCommand(s, owner, c, "2026-01-31T12:00:00Z");
  assert.equal(s.horses.at(-1)?.status, "boarding_breeding");
  // إسطبلي (الجولة ٢٦): الإيواء من يوم الدخول (قرار ٢٧ نوفمبر) ما لم يحدد العرض شهرًا لاحقًا، لا «بعد شهر من التسجيل».
  assert.equal(s.horses.at(-1)?.dueDate, "2026-01-31");
  assert.deepEqual(applyCommand(s, owner, c), s);
  assert.throws(
    () => applyCommand(s, owner, cmd("request.accept", id)),
    /بانتظار/,
  );
});
// إسطبلي (الجولة ٣١، قرار المدير م١/م٢/م٥/م٨): «income.collect» متوقف، فالدفعتان المتتاليتان بـ«income.pay» (سداد المتأخر لشهر يناير)
// بالتحققات نفسها: كل خيل 2,700 (الرسم 2,500 + حصته 200 من المصروف)، والمجموع 5,400، والموعد إلى فبراير، ولا حذف لمصروف عليه دفعة.
// المصروف بتاريخ يناير صراحة، لأن الكشف (لا bill) يضع المصروف في شهر تاريخه؛ والدفعتان يوم 31 يناير (موعد دورة يناير) فلا يُقفل يناير قبل فحص الحذف.
test("shared expense total remains fixed after sequential collections", () => {
  let s = applyCommand(
    seed(),
    admin,
    cmd("expense.save", undefined, {
      name: "Vet",
      cost: 400,
      frequency: "once",
      horseIds: ["h1", "h2"],
      incurredAt: "2026-01-20",
    }),
    "2026-01-20T12:00:00Z",
  );
  for (const id of ["h1", "h2"]) {
    const h = s.horses.find((h) => h.id === id)!;
    assert.equal(bill(s, h).amount, 2700);
    const data = { paymentType: "arrears", periods: ["2026-01"], paidAt: "2026-01-31", method: "cash" };
    assert.equal(planPayment(s, h, { ...data, amount: 0 }, "2026-01-31").selectedBalance, 2700);
    s = applyCommand(
      s,
      admin,
      cmd("income.pay", id, { ...data, amount: 2700, expectedRevision: accountRevision(s, h) }),
      "2026-01-31T12:00:00Z",
    );
  }
  assert.equal(
    s.income.reduce((n, i) => n + i.amount, 0),
    5400,
  );
  assert.equal(bill(s, s.horses[0]).amount, 2500);
  assert.equal(s.horses[0].dueDate, "2026-02-28");
  assert.throws(
    () => applyCommand(s, admin, cmd("expense.delete", s.expenses[0].id), "2026-01-31T12:00:00Z"),
    /بدفعة مستلمة/,
  );
});
// إسطبلي (الجولة ٣١، الإصلاح الثاني، تقوية من المراجعة): الفرع الذي فقده الاختبار السابق بنقل الدفعتين إلى 31 يناير؛ دفعة دورة يناير بعد
// انقضاء شهرها (10 فبراير): المبلغ نفسه 2,700 لكل خيل، والمجموع 5,400، والموعد إلى دورة فبراير.
test("shared expense: collecting the January cycle in February keeps the same amounts", () => {
  let s = applyCommand(seed(), admin, cmd("expense.save", undefined, { name: "Vet", cost: 400, frequency: "once", horseIds: ["h1", "h2"],
    incurredAt: "2026-01-20" }), "2026-01-20T12:00:00Z");
  for (const id of ["h1", "h2"]) {
    const h = s.horses.find((h) => h.id === id)!;
    const data = { paymentType: "arrears", periods: ["2026-01"], paidAt: "2026-02-10", method: "cash" };
    assert.equal(planPayment(s, h, { ...data, amount: 0 }, "2026-02-10").selectedBalance, 2700);
    s = applyCommand(s, admin, cmd("income.pay", id, { ...data, amount: 2700, expectedRevision: accountRevision(s, h) }), "2026-02-10T12:00:00Z");
  }
  assert.equal(s.income.reduce((n, i) => n + i.amount, 0), 5400);
  assert.deepEqual(s.horses.map((h) => h.dueDate), ["2026-02-28", "2026-02-28"]);
  for (const h of s.horses) assert.equal(horseAccount(s, h, "2026-02-10").arrears, 0, "يناير مسدد كله");
});
// إسطبلي (الجولة ٣١، قرار المدير): «income.collect» متوقف ويُرفض برسالته. والتحققات نفسها على «income.pay»: إعادة الطلب نفسه لا تكرر
// الدفعة، وطلب جديد بنسخة الكشف القديمة يُرفض (بدل «تغير موعد»)، والمبلغ الزائد على المطلوب يُرفض (بدل «تغير المبلغ»).
test("stale collection cannot charge a second period or wrong price", () => {
  assert.throws(
    () => applyCommand(seed(), admin, cmd("income.collect", "h1", { expectedDueDate: "2026-01-31", expectedAmount: 2500 }), "2026-02-05T12:00:00Z"),
    (e: Error) => e.message === INCOME_COLLECT_RETIRED,
  );
  let s = seed();
  const data = { paymentType: "arrears", periods: ["2026-01"], paidAt: "2026-02-05", method: "cash", amount: 2500 };
  const c = cmd("income.pay", "h1", { ...data, expectedRevision: accountRevision(s, s.horses[0]) });
  s = applyCommand(s, admin, c, "2026-02-05T12:00:00Z");
  assert.deepEqual(applyCommand(s, admin, c, "2026-02-05T12:00:00Z"), s);
  assert.equal(s.income.length, 1);
  assert.throws(
    () => applyCommand(s, admin, cmd("income.pay", "h1", c.data), "2026-02-05T12:00:00Z"),
    /تغير كشف الحساب/,
  );
  assert.throws(
    () =>
      applyCommand(
        seed(),
        admin,
        cmd("income.pay", "h1", { ...data, amount: 3000, expectedRevision: accountRevision(seed(), seed().horses[0]) }),
        "2026-02-05T12:00:00Z",
      ),
    /يتجاوز/,
  );
});
test("currency shares round without losing a cent", () => {
  const values = Object.values(shares(100, ["a", "b", "c"]));
  assert.equal(
    values.reduce((a, b) => Math.round((a + b) * 100) / 100, 0),
    100,
  );
  assert.deepEqual(values, [33.34, 33.33, 33.33]);
});
test("billing date clamps month ends including leap year", () => {
  assert.equal(nextMonth("2024-01-31"), "2024-02-29");
  assert.equal(nextMonth("2026-12-31"), "2027-01-31");
  assert.throws(() => nextMonth("2026-02-31"));
});
test("employee may save but cannot delete expenses; stable details are theirs, accounting settings are not (D-128, P-064)", () => {
  const employee = { ...admin, role: "employee" } as Actor;
  const s = seed();
  s.expenses = [{ id: "e", cost: 10 }];
  assert.throws(
    () => applyCommand(s, employee, cmd("expense.delete", "e")),
    /لمالك الإسطبل/,
  );
  assert.throws(
    () =>
      applyCommand(
        s,
        employee,
        cmd("settings.save", undefined, { stableName: "test", accountingStartDate: "2020-01-01" }),
      ),
    /لمالك الإسطبل/,
  );
  const saved = applyCommand(s, employee, cmd("settings.save", undefined, { stableName: "test" }));
  assert.equal(saved.settings.find((x) => x.id === "main")!.stableName, "test");
  assert.throws(() => applyCommand(s, employee, cmd("stable.setup", undefined, { boardingDueTiming: "end", boardingBasis: "full_month" })), /لمالك الإسطبل/);
});
test("meal deletion cannot orphan feeding programs or stock", () => {
  const s = seed();
  assert.throws(
    () => applyCommand(s, admin, cmd("meal.delete", "feed")),
    /تصفير/,
  );
  s.mealTypes[0].currentStock = 0;
  s.horses[0].feeding = [{ mealTypeId: "feed", quantity: 1 }];
  assert.throws(
    () => applyCommand(s, admin, cmd("meal.delete", "feed")),
    /مرتبط/,
  );
});
