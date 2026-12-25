// إسطبلي (الجولة ٣٢، المسار S2): «نائب مالك الإسطبل» في «اختر الإسطبل» (D-06، الصف 50)، والتعريف بالإسطبل 300 حرف بعلامة الإلزام
// وعدّاد (B-18، الصف 159)، ومجموعات رسائل الإدارة مع وكيل المالك (C-05، الصف 178)، وزر «كشف الحساب والدفعات» في الدفعات المستلمة
// والتعليمات والجولة، ومصروف «المالك دفعها مباشرة» بتكلفة صفر في المتابعة (A-18).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { DESCRIPTION_MAX, DescriptionField, membershipRoleLabel } from "../src/stable-fields";
import { LAYER_LIMITS } from "../functions/src/layer-text";
import { operationalFollowUp } from "../functions/src/follow-up";
import { applyCommand, emptyState, type State } from "../functions/src/domain";

test("D-06 (الصف 50): الإدارة بلا primary «نائب مالك الإسطبل»، والمنشئ «مالك الإسطبل»؛ والفهرس يحمل primary إلى القائمة", () => {
  assert.equal(membershipRoleLabel({ role: "admin", primary: true }), "مالك الإسطبل");
  // إسطبلي (الجولة ٣٣، ج-01): إدارة بلا primary (فهرس قديم لم يُصلح) بلا تسمية؛ «نائب» لـprimary: false وحده.
  assert.equal(membershipRoleLabel({ role: "admin" }), "");
  assert.equal(membershipRoleLabel({ role: "admin", primary: false }), "نائب مالك الإسطبل");
  assert.equal(membershipRoleLabel({ role: "employee" }), "موظف");
  assert.equal(membershipRoleLabel({ role: "viewer" }), "وكيل المالك");
  assert.equal(membershipRoleLabel({ role: "unknown" }), "");
  const service = readFileSync("src/service.ts", "utf8");
  assert.match(service, /export type StableMembership = \{ id: string; name: string; role: string; primary\?: boolean \};/);
  // إسطبلي (الجولة ٣٣، ج-01): primary كما في الفهرس (true/false/بلا قيمة)، لا «=== true».
  assert.match(service, /primary: membershipPrimary\(d\.data\(\)\.primary\) \}\)\)/);
  const gate = readFileSync("src/stable-gate.tsx", "utf8");
  assert.match(gate, /<small>\{membershipRoleLabel\(stable\)\}<\/small>/);
  assert.doesNotMatch(gate, /ROLE_LABELS/);
});

test("B-18 (الصف 159): التعريف 300 حرف كالخادم، بعلامة «*» وعدّاد «{n}/300» في الموضعين", () => {
  assert.equal(DESCRIPTION_MAX, 300);
  assert.equal(LAYER_LIMITS.descriptionMax, DESCRIPTION_MAX);
  const html = renderToStaticMarkup(createElement(DescriptionField, { label: "التعريف بالإسطبل", value: "إيواء وركوب", onChange: () => {} }));
  assert.match(html, /<span>التعريف بالإسطبل <b aria-hidden="true">\*<\/b><\/span>/);
  assert.match(html, /<textarea required="" maxLength="300">/);
  assert.match(html, /<small class="muted field-counter" aria-live="polite">11\/300<\/small>/);
  assert.match(renderToStaticMarkup(createElement(DescriptionField, { label: "x", value: "", onChange: () => {} })), />0\/300</);
  for (const file of ["src/stable-gate.tsx", "src/stable-admin-ui.tsx"]) {
    const source = readFileSync(file, "utf8");
    assert.match(source, /<DescriptionField label=\{t\("(stableDescriptionAndServices|aboutTheStable)"\)\} value=\{description\}/, file);
    assert.doesNotMatch(source, /maxLength=\{400\}/, file);
  }
});

test("C-05 (الصف 178): «كل الملاك» و«الملاك المتأخرون» تشملان وكيل المالك، و«المتأخرون» بسجل المالك", async () => {
  const { recipientGroup } = await import("../src/recipient-groups");
  const members = [
    { id: "admin", role: "admin" },
    { id: "emp", role: "employee" },
    { id: "u_fahad", role: "owner", ownerRecordId: "fahad" },
    { id: "u_agent", role: "viewer", ownerRecordId: "fahad" },
    { id: "u_saad", role: "owner", ownerRecordId: "saad" },
    { id: "u_saad_agent", role: "viewer", ownerRecordId: "saad" },
    { id: "u_viewer", role: "viewer" },
    { id: "owner_self", role: "owner" },
    { id: "guest", role: "visitor" },
  ];
  assert.deepEqual(recipientGroup(members, "owners", []), ["u_fahad", "u_agent", "u_saad", "u_saad_agent", "owner_self"]);
  assert.deepEqual(recipientGroup(members, "late", ["fahad"]), ["u_fahad", "u_agent"], "وكيل مالك غير متأخر خارجها");
  assert.deepEqual(recipientGroup(members, "late", ["owner_self", undefined]), ["owner_self"], "مالك بلا سجل مستقل: معرّفه");
  assert.deepEqual(recipientGroup(members, "staff", ["fahad"]), ["emp"]);
  assert.equal(recipientGroup(members, "all", []).length, members.length);
  const source = readFileSync("src/notifications.tsx", "utf8");
  assert.match(source, /setSelected\(recipientGroup\(recipients,\(\["all","owners","late","staff"\] as const\)\[i\],lateOwners\)\);/);
  assert.doesNotMatch(source, /i===1 && u\.role==="owner"/);
});

test("«كشف الحساب والدفعات» اسم الزر في الدفعات المستلمة والتعليمات والجولة (FINANCE.ownerStatement)", () => {
  for (const file of ["src/owner-collection.tsx", "src/help-content.ts", "src/tour-steps.ts"]) {
    const source = readFileSync(file, "utf8");
    assert.doesNotMatch(source, /FINANCE\.statement\b/, file);
    assert.match(source, /FINANCE\.ownerStatement/, file);
  }
});

test("A-18: مصروف «المالك دفعها مباشرة» بتكلفة صفر لا يُعدّ «مبلغ المصروف غير مكتمل» في المتابعة، وغيره بلا تكلفة يُعدّ", () => {
  const today = "2026-10-31", now = today + "T12:00:00Z";
  const admin = { uid: "admin", role: "admin" as const, displayName: "مدير" };
  let s: State = emptyState();
  s.owners = [{ id: "owner", displayName: "مالك" }];
  s.horses = [{ id: "h", name: "نجمة", ownerId: "owner", status: "boarding", entryDate: "2026-10-01", boardingFee: 1000, dueDate: "2026-10-20", feeding: [] }];
  s = applyCommand(s, admin, { action: "expense.save", requestId: "r32s2_owner_direct", data: { name: "طبيب", cost: 0, frequency: "once", incurredAt: today,
    expenseKind: "operating", expenseCategory: "other", allocationScope: "selected", chargedTo: "stable", horseIds: ["h"], paidBy: "owner_direct" } }, now);
  assert.equal(s.expenses[0].paidBy, "owner_direct");
  const codes = (state: State) => operationalFollowUp(state, today).observations.filter((o) => o.code === "expense_cost_missing").map((o) => o.id);
  assert.deepEqual(codes(s), []);
  // سجل قديم بلا تكلفة مكتوبة لمصروف دفعه المالك مباشرة: مكتمل أيضًا (لا مبلغ على أحد).
  const blank = structuredClone(s);
  blank.expenses[0].cost = "";
  assert.deepEqual(codes(blank), []);
  assert.equal(operationalFollowUp(blank, today).forecast.costEstimatesComplete, operationalFollowUp(s, today).forecast.costEstimatesComplete);
  // مصروف عادي بلا تكلفة ما زال يحتاج مراجعة.
  const plainExpense = structuredClone(blank);
  delete plainExpense.expenses[0].paidBy;
  assert.ok(codes(plainExpense).includes(s.expenses[0].id));
});

// إسطبلي (الجولة ٣٢، B-18، إصلاح البناء): حقل التعريف الإلزامي (required) داخل نموذج «أنشئ إسطبلك» كان يجعل المتصفح يوقف الإرسال
// بفقاعته قبل رسائل التطبيق المرتبة؛ النموذج noValidate فيبقى التحقق ورسائله للتطبيق.
test("B-18: نموذج إنشاء الإسطبل يترك التحقق للتطبيق (noValidate) مع بقاء حقل التعريف إلزاميًا", () => {
  const field = renderToStaticMarkup(createElement(DescriptionField, { label: "التعريف", value: "", onChange: () => {} }));
  assert.match(field, /<textarea[^>]* required=""/);
  const gate = readFileSync("src/stable-gate.tsx", "utf8");
  assert.match(gate, /<form\s+noValidate\s+onSubmit=\{\(event\) => \{\s+event\.preventDefault\(\);\s+void create\(\);/);
  assert.match(gate, /<DescriptionField label=\{t\("stableDescriptionAndServices"\)\}/);
});
