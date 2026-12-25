import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tourSteps, tourAudience, needsTour, markTourSeen, TOUR_VERSION } from "../src/tour-steps";

const memory = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }; };

test("staff tour covers every section, opens with a welcome and ends with a finale", () => {
  const steps = tourSteps({ role: "admin" });
  assert.equal(steps[0].kind, "welcome");
  assert.equal(steps.at(-1)!.kind, "finale");
  for (const tab of ["dashboard", "horses", "inventory", "income", "expenses"]) assert.ok(steps.some(s => s.tab === tab), tab);
  assert.ok(steps.find(s => s.id === "horse")!.body.includes("تعديل"), "the tour shows where to edit a horse");
  assert.equal(new Set(steps.map(s => s.id)).size, steps.length);
  assert.deepEqual(tourSteps({ role: "employee" }).map(s => s.id), steps.map(s => s.id));
});

test("the manager tour shows how to edit each service after adding it", () => {
  const steps = tourSteps({ role: "admin" }), ids = steps.map(s => s.id);
  assert.ok(ids.indexOf("add-horse") < ids.indexOf("horse"), "add first, then edit");
  assert.equal(steps.find(s => s.id === "horse")!.action, "horse-detail");
  assert.ok(steps.find(s => s.id === "horse")!.targets!.includes("dialog[open] button|تعديل"));
  for (const [id, word] of [["stock", "تعديل الصنف"], ["statement", "تصحيح"], ["expenses", "تعديل"], ["owners", "تعديل البيانات"]])
    assert.ok(steps.find(s => s.id === id)!.body.includes(word), id);
});

test("العطل 70: خطوة المخزون تشير إلى صنف في القائمة، و«تعديل الصنف» داخله", () => {
  for (const role of ["admin", "employee"] as const) assert.equal(tourSteps({ role }).find(s => s.id === "stock")!.targets![0], "[data-tour=stock-item]");
  assert.match(readFileSync("src/stock-overview.tsx", "utf8"), /className="text-link" data-tour="stock-item"/);
});

test("visitors get their own tour before signing in", () => {
  const guest = tourSteps(null);
  assert.equal(tourAudience(null), "guest");
  assert.deepEqual(guest.map(s => s.id), ["welcome", "services", "request", "login", "finale"]);
  assert.ok(guest.every(s => !s.tab && !s.action), "a visitor never leaves the landing page");
  assert.ok(guest[0].body.includes("Google"));
});

test("owners and other members only visit their own pages", () => {
  const owner = tourSteps({ role: "owner" }).map(s => s.tab).filter(Boolean);
  assert.deepEqual(owner, ["horses", "requests", "services", "income"]);
  const viewer = tourSteps({ role: "viewer" }).map(s => s.tab).filter(Boolean);
  assert.deepEqual(viewer, ["horses", "requests", "services", "income"]);
});

test("the tour is offered once per member, including existing members, and the profile copy wins", () => {
  const store = memory();
  assert.equal(needsTour({ uid: "u1", tourVersion: 0 }, store), true);
  assert.equal(needsTour({ uid: "u1" }, store), true);
  markTourSeen("u1", store);
  assert.equal(needsTour({ uid: "u1", tourVersion: 0 }, store), false);
  assert.equal(needsTour({ uid: "u2", tourVersion: 0 }, store), true, "another member on the same phone still gets it");
  assert.equal(needsTour({ uid: "u3", tourVersion: TOUR_VERSION }, memory()), false, "a new phone does not repeat it");
});

test("إسطبلي: the tour is remembered per kind of user, so a new role gets its own tour", () => {
  const store = memory();
  markTourSeen("u1", store, "admin");
  assert.equal(needsTour({ uid: "u1", role: "admin", tourVersion: 0 }, store), false);
  assert.equal(needsTour({ uid: "u1", role: "employee", tourVersion: 0 }, store), false, "مدير وموظف: جولة الإدارة نفسها");
  assert.equal(needsTour({ uid: "u1", role: "visitor", tourVersion: 0 }, store), true, "المدير زائراً في إسطبل آخر يرى جولة الزائر");
  markTourSeen("u1", store, "visitor");
  assert.equal(needsTour({ uid: "u1", role: "owner", tourVersion: 0 }, store), true, "الزائر صار مالكاً: جولة المالك");
});

test("the manager tour covers services, bookings and switching to an owner or visitor view", () => {
  const ids = tourSteps({ role: "admin" }).map(s => s.id);
  for (const id of ["services", "bookings", "switch"]) assert.ok(ids.includes(id), id);
  const sw = tourSteps({ role: "admin" }).find(s => s.id === "switch")!;
  assert.equal(sw.action, "account-menu");
  assert.ok(sw.targets!.includes(".account-popover button|تبديل المستخدم (مؤقت)"));
});

test("a visitor account gets its own tour of booking, bookings and account", () => {
  assert.equal(tourAudience({ role: "visitor" }), "visitor");
  const steps = tourSteps({ role: "visitor" });
  assert.deepEqual(steps.map(s => s.tab).filter(Boolean), ["services", "bookings", "more"]);
  assert.equal(steps.at(-1)!.kind, "finale");
});

// إسطبلي (الجولة ٣٢، A-08، الصف 157): صار عنوان نافذة الكشف «كشف الحساب والدفعات»، فمحدد خطوة «كشف الحساب وتصحيح الدفعات»
// يتبعه؛ كان يبحث عن نافذة «كشف حساب الخيل» التي لم تعد موجودة، فلا يجد الجولة ما تضيئه.
test("the statement tour step targets the statement dialog by its current title", async () => {
  const { FINANCE, FINANCE_EN } = await import("../functions/src/finance-terms");
  const { en } = await import("../src/i18n/en");
  const step = tourSteps({ role: "admin" }).find(s => s.id === "statement")!;
  assert.ok(step.targets!.includes(`dialog[aria-label="${FINANCE.ownerStatement}"]`), step.targets!.join(" ; "));
  assert.ok(step.targets!.includes(`dialog[aria-label="${FINANCE.ownerStatement}"] button|تسجيل دفعة`));
  assert.equal((en as Record<string, string>).dialogAriaLabelHorseAccountStatement, `dialog[aria-label="${FINANCE_EN.ownerStatement}"]`);
});
