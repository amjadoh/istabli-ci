// إسطبلي (D-106، T-107، قرار أمجد ٢١ ديسمبر): الحساب كله بالأيام، يوم الدخول ينحسب ويوم الخروج لا.
// مثال القرار: دخل 5 أكتوبر وطلع 20 أكتوبر = 15 يوم.
import { test } from "node:test";
import assert from "node:assert/strict";
import { applyCommand, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { stayDays, boardingAmount } from "../functions/src/boarding";
import { stayDates } from "../functions/src/service-pause";
import { horseAccount } from "../functions/src/accounts";
import { monthlyServiceLines } from "../functions/src/services";

const admin: Actor = { uid: "admin", role: "admin", displayName: "مالك الإسطبل" };

test("D-106: دخل 5 أكتوبر وطلع 20 أكتوبر = 15 يوم في الإيواء وفي الخدمات", () => {
  const h = { id: "h", entryDate: "2026-10-05", exitDate: "2026-10-20", status: "archived" } as Row;
  assert.equal(stayDays(h, "2026-10"), 15);
  assert.equal(stayDates(h, "2026-10").size, 15);
  assert.ok(!stayDates(h, "2026-10").has("2026-10-20"), "يوم الخروج ما ينحسب");
  assert.ok(stayDates(h, "2026-10").has("2026-10-05"), "يوم الدخول ينحسب");
  // إيواء 3,100 بالشهر بعدد أيام الإقامة: 100 باليوم × 15 = 1,500.
  assert.equal(boardingAmount(h, "2026-10", 3100, "per_day"), 1500);
});

test("D-106: فترات إقامة متعددة: يوم الخروج من كل فترة ما ينحسب", () => {
  const h = { id: "h", stayPeriods: [
    { entryDate: "2026-10-01", exitDate: "2026-10-11" },
    { entryDate: "2026-10-21", exitDate: null },
  ] } as Row;
  // 1–10 = 10 أيام، و21–31 = 11 يوم.
  assert.equal(stayDays(h, "2026-10"), 21);
  assert.equal(stayDates(h, "2026-10").size, 21);
});

test("D-106: خيل طلع أول يوم في الشهر ما عليه شي في ذاك الشهر", () => {
  const h = { id: "h", entryDate: "2026-10-05", exitDate: "2026-11-01", status: "archived" } as Row;
  assert.equal(stayDays(h, "2026-11"), 0);
  assert.equal(stayDays(h, "2026-10"), 27);
});

test("D-106 بالخادم: إخراج يوم 20 لخيل بعدد أيام الإقامة يطالب بـ15 يوم إيواء وخدمة شهرية", () => {
  let s: State = emptyState();
  s.owners = [{ id: "o", displayName: "مالك" }];
  s = applyCommand(s, admin, { action: "horse.save", requestId: "d106_h", data: {
    name: "نجمة", ownerId: "o", status: "boarding", entryDate: "2026-10-05", dueDate: "2026-10-05", boardingFee: 3100,
    billingPolicy: "per_day", paymentTiming: "end", feeding: [] } }, "2026-10-05T09:00:00Z");
  const id = s.horses[0].id;
  s.horses[0].services = [{ serviceId: "walk", name: "تمشية آلية", billing: "monthly", history: [{ month: "2026-10", price: 310 }] }];
  s = applyCommand(s, admin, { action: "horse.checkout", id, requestId: "d106_out", data: { exitDate: "2026-10-20", exitReason: "customer_request" } }, "2026-10-20T09:00:00Z");
  const h = s.horses.find((x) => x.id === id)!;
  const items = horseAccount(s, h, "2026-10-31").items;
  assert.equal(items.find((x) => x.kind === "boarding")!.amount, 1500);
  // تمشية 310 بالشهر (10 باليوم) × 15 يوم = 150.
  assert.deepEqual(monthlyServiceLines(h, "2026-10-31").map((x) => x.amount), [150]);
});
