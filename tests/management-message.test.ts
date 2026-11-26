import { test } from "node:test";
import assert from "node:assert/strict";
import { messageRecipient, validateManagementMessage } from "../functions/src/management-message";

// إسطبلي: المرسل هو المدير الأساسي للإسطبل (عضويته تحمل primary)، لا بريد ثابت.
const primary = { role: "admin", primary: true, disabled: false, membershipApproved: true, email: "manager@example.test" };

// إسطبلي: شاشة الإرسال والخادم يستخدمان الشرط نفسه، فلا تعرض الشاشة عضواً يرفضه الخادم.
test("the message composer offers exactly the members the server accepts", () => {
  const member = (role: string, extra: Record<string, unknown> = {}) =>
    ({ id: role, role, disabled: false, membershipApproved: true, ...extra });
  for (const role of ["admin", "employee", "owner", "viewer"]) assert.equal(messageRecipient(member(role)), true, role);
  assert.equal(messageRecipient(member("visitor")), false, "visitors do not receive management messages");
  assert.equal(messageRecipient(member("owner", { disabled: true })), false);
  assert.equal(messageRecipient(member("owner", { deleted: true })), false);
  assert.equal(messageRecipient(member("owner", { membershipApproved: false })), false);
});

test("primary manager messages trim text and deduplicate selected recipients", () => {
  assert.deepEqual(
    validateManagementMessage(
      { body: "  تنبيه تجريبي  ", requestId: "request_123", recipientIds: ["user_1", "user_1", "user_2"] },
      primary,
    ),
    { body: "تنبيه تجريبي", requestId: "request_123", recipientIds: ["user_1", "user_2"] },
  );
});

test("management message authorization and input limits are enforced", () => {
  const valid = { body: "تنبيه", requestId: "request_123", recipientIds: ["user_1"] };
  // مدير آخر بلا primary، وبريد حساب العرض السابق بلا primary، وموظف يحمل primary، وعضوية معطلة: كلهم يُرفضون.
  assert.throws(() => validateManagementMessage(valid, { ...primary, primary: false }), /متاح/);
  assert.throws(() => validateManagementMessage(valid, { ...primary, primary: undefined, email: "founder@demo.example" }), /متاح/);
  assert.throws(() => validateManagementMessage(valid, { ...primary, role: "employee" }), /متاح/);
  assert.throws(() => validateManagementMessage(valid, { ...primary, disabled: true }), /متاح/);
  assert.throws(() => validateManagementMessage(valid, undefined), /متاح/);
  assert.throws(() => validateManagementMessage({ ...valid, body: " " }, primary), /1 إلى 500/);
  assert.throws(() => validateManagementMessage({ ...valid, body: "x".repeat(501) }, primary), /1 إلى 500/);
  assert.throws(() => validateManagementMessage({ ...valid, requestId: "bad" }, primary), /معرف الإرسال/);
  assert.throws(() => validateManagementMessage({ ...valid, recipientIds: [] }, primary), /مستلم/);
  assert.throws(() => validateManagementMessage({ ...valid, recipientIds: ["../other"] }, primary), /مستلم/);
});
