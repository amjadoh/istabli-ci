// اختيار الفعل التالي في «الخروج قبل البدء» لتجربة الشاشات (بلا متصفح). التشغيل: node --test scripts/trial/phone/session.test.cjs
const test = require("node:test");
const assert = require("node:assert/strict");
const { pickAction } = require("./session.cjs");

const s = (over) => ({ phase: "unknown", path: "/", popover: false, dialog: null, tour: false, logout: false, ...over });

test("الرئيسية بلا نوافذ: انتهى", () => assert.equal(pickAction(s({ phase: "landing" })), "done"));
test("النافذة والجولة تُغلقان قبل أي شيء، حتى فوق الرئيسية (نافذة البصمة)", () => {
  assert.equal(pickAction(s({ phase: "landing", dialog: "جدّد دخولك ببصمتك" })), "dismiss");
  assert.equal(pickAction(s({ phase: "app", dialog: "ما الجديد في إسطبلي 0.3.2؟", popover: true })), "dismiss");
  assert.equal(pickAction(s({ phase: "app", tour: true })), "dismiss");
});
test("قائمة الحساب المفتوحة: الخروج منها مباشرة بلا ضغط زر الحساب المغطّى", () =>
  assert.equal(pickAction(s({ phase: "app", popover: true })), "menu-logout"));
test("داخل التطبيق: يفتح القائمة", () => assert.equal(pickAction(s({ phase: "app" })), "open-menu"));
test("البوابة وتأكيد البريد وتعذر الفتح: زر الخروج الظاهر، لا زر الحساب", () => {
  assert.equal(pickAction(s({ phase: "gate", logout: true })), "button-logout");
  assert.equal(pickAction(s({ phase: "loading", logout: true })), "button-logout");
});
test("شاشة الفتح أو البوابة بلا زر خروج بعد: ينتظر", () => {
  assert.equal(pickAction(s({ phase: "loading" })), "wait");
  assert.equal(pickAction(s({ phase: "gate" })), "wait");
  assert.equal(pickAction(s({ phase: "unknown", path: "/" })), "wait");
});
test("صفحة أخرى (لوحة المنصة، الدليل): يرجع للرئيسية", () => {
  assert.equal(pickAction(s({ phase: "unknown", path: "/platform" })), "home");
  assert.equal(pickAction(s({ phase: "unknown", path: "/stables" })), "home");
});

// مسارات flows.cjs لكل صفة: المسار اللي ما ينطبق على الصفة في التطبيق SKIP مو FAIL.
const { flowPlan } = require("./session.cjs");
test("الزائر: طلب الإيواء من «طلباتي»، الحجز من تبويب «الخدمات» والإلغاء من «حجوزاتي»، والبلاغ", () => {
  const p = flowPlan("visitor");
  assert.deepEqual(p.request, { tab: "طلباتي" });
  assert.deepEqual(p.booking, { tab: "الخدمات", list: "حجوزاتي" });
  assert.ok(p.report.menu);
});
test("المالك: الحجز من قائمة الحساب «الخدمات والحجز»", () => {
  const p = flowPlan("owner");
  assert.deepEqual(p.request, { tab: "طلباتي" });
  assert.deepEqual(p.booking, { menu: "الخدمات والحجز" });
});
test("المدير والموظف: طلب الإيواء والحجز SKIP، والبلاغ يُجرَّب", () => {
  for (const role of ["manager", "staff"]) {
    const p = flowPlan(role);
    assert.ok(p.request.skip && p.booking.skip, role);
    assert.equal(p.report.skip, undefined, role);
  }
});
