import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveAccess, requireVerifiedAccount, isPrimaryManager, validStableId, ACCEPTED_SIGN_IN_PROVIDERS } from "../functions/src/access";
import { sessionRevoked } from "../functions/src/session-policy";
const google = {
  email: "member@gmail.com",
  emailVerified: true,
  signInProvider: "google.com",
  linkedProviders: ["google.com"],
};
const password = { ...google, signInProvider: "password", linkedProviders: ["password"] };
test("Google login alone does not admit an unlisted email", () =>
  assert.throws(() => resolveAccess(google), /غير مسجل/));
test("administrator-added member retains the assigned role", () =>
  assert.equal(
    resolveAccess(google, {
      email: google.email,
      role: "owner",
      disabled: false,
      membershipApproved: true,
    }),
    "owner",
  ));
test("legacy self-created profiles do not bypass administrator approval", () =>
  assert.throws(
    () => resolveAccess(google, { email: google.email, role: "admin" }),
    /غير مسجل/,
  ));
test("a second approved administrator can log in", () =>
  assert.equal(
    resolveAccess(google, {
      email: google.email,
      role: "admin",
      membershipApproved: true,
    }),
    "admin",
  ));
// إسطبلي: لا بريد يمنح صفة من تلقاء نفسه. بريد حساب العرض السابق للمدير الأساسي يُرفض بلا عضوية كأي بريد آخر.
test("no email bootstraps admin: the former primary email without a membership is refused", () => {
  assert.throws(() => resolveAccess({ ...google, email: " Founder@Demo.Example " }), /غير مسجل/);
  assert.throws(() => resolveAccess({ ...google, email: "founder@demo.example" }, undefined), /غير مسجل/);
});
// إسطبلي: الدخول بالبريد وكلمة المرور صار مقبولاً بجانب Google بشرط تأكيد البريد (كان هذا الاختبار يرفض كلمة المرور أيضاً).
// كل طريقة دخول أخرى تبقى مرفوضة حتى لمن له عضوية مدير.
test("custom, anonymous, phone, other and missing providers are rejected even for admin", () => {
  const admin = { email: "founder@demo.example", role: "admin", membershipApproved: true };
  for (const signInProvider of ["custom", "anonymous", "phone", "apple.com", "facebook.com", "", undefined])
    assert.throws(
      () =>
        resolveAccess({
          ...google,
          email: "founder@demo.example",
          signInProvider,
          linkedProviders: ["google.com", "password", String(signInProvider)],
        }, admin),
      /بحساب بريده مؤكَّد/,
    );
});
test("the accepted sign-in methods are exactly Google and email with password", () =>
  assert.deepEqual([...ACCEPTED_SIGN_IN_PROVIDERS].sort(), ["google.com", "password"]));
test("a verified email-and-password account enters exactly like a Google account", () => {
  assert.doesNotThrow(() => requireVerifiedAccount(password));
  assert.equal(resolveAccess(password, { email: password.email, role: "owner", membershipApproved: true }), "owner");
  assert.throws(() => resolveAccess(password), /غير مسجل/);
  assert.throws(() => resolveAccess(password, { email: "other@gmail.com", role: "admin", membershipApproved: true }), /لا يطابق/);
});
test("an email-and-password account with an unverified email gets nothing, even with an approved admin membership", () => {
  const admin = { email: password.email, role: "admin", membershipApproved: true, primary: true };
  assert.throws(() => requireVerifiedAccount({ ...password, emailVerified: false }), /أكّد بريدك الإلكتروني أولًا/);
  assert.throws(() => resolveAccess({ ...password, emailVerified: false }, admin), /أكّد بريدك الإلكتروني أولًا/);
  assert.throws(() => resolveAccess({ ...password, email: "" }, admin), /بحساب بريده مؤكَّد/);
  assert.throws(() => resolveAccess({ ...password, email: undefined }, admin), /بحساب بريده مؤكَّد/);
});
// زاوية الاستيلاء (ب): كلمة مرور غير مؤكَّدة حذفها دخول صاحب البريد بـGoogle؛ الجلسة القديمة بكلمة المرور لا تُقبل.
test("a sign-in method that is no longer linked to the account is refused", () => {
  assert.throws(() => requireVerifiedAccount({ ...password, linkedProviders: ["google.com"] }), /بحساب بريده مؤكَّد/);
  assert.throws(() => requireVerifiedAccount({ ...google, linkedProviders: ["password"] }), /بحساب بريده مؤكَّد/);
  assert.throws(() => requireVerifiedAccount({ ...google, linkedProviders: [] }), /بحساب بريده مؤكَّد/);
  assert.throws(() => requireVerifiedAccount({ ...google, linkedProviders: undefined }), /بحساب بريده مؤكَّد/);
  assert.doesNotThrow(() => requireVerifiedAccount({ ...password, linkedProviders: ["google.com", "password"] }));
});
test("a session issued before the account's sessions were revoked is refused", () => {
  const at = Date.parse("2026-11-20T10:00:00Z") / 1000;
  assert.equal(sessionRevoked(at - 1, "Fri, 20 Nov 2026 10:00:00 GMT"), true);
  assert.equal(sessionRevoked(at, "Fri, 20 Nov 2026 10:00:00 GMT"), false);
  assert.equal(sessionRevoked(at + 5, "Fri, 20 Nov 2026 10:00:00 GMT"), false);
  assert.equal(sessionRevoked(undefined, "Fri, 20 Nov 2026 10:00:00 GMT"), true);
  for (const none of [undefined, null, "", "not a date", 5]) assert.equal(sessionRevoked(at, none), false);
});
test("unverified email cannot enter or bootstrap admin", () =>
  assert.throws(
    () =>
      resolveAccess({
        ...google,
        email: "founder@demo.example",
        emailVerified: false,
      }),
    // إسطبلي: نص الرفض صار «أكّد بريدك الإلكتروني أولًا» (كان يذكر Google وحده).
    /أكّد بريدك الإلكتروني أولًا/,
  ));
test("a member who left by themselves is told to rejoin, not that they were removed", () => {
  assert.throws(
    () => resolveAccess(google, { email: google.email, role: "visitor", membershipApproved: true, disabled: true, deleted: true, leftBySelf: true }),
    /غادرت هذا الإسطبل/,
  );
});
test("disabled and deleted memberships cannot enter", () => {
  for (const profile of [{ disabled: true }, { deleted: true }])
    assert.throws(
      () =>
        resolveAccess(google, {
          email: google.email,
          role: "owner",
          ...profile,
        }),
      /معطل/,
    );
  assert.throws(() => requireVerifiedAccount({ ...google, disabled: true }), /معطل/);
});
test("a Google identity cannot take another email membership", () =>
  assert.throws(
    () => resolveAccess(google, { email: "other@gmail.com", role: "admin" }),
    /لا يطابق/,
  ));
// إسطبلي: الصفة هي المحفوظة في عضوية هذا الإسطبل فقط؛ لا يرفعها بريد، ولا حقل primary دون اعتماد العضوية.
test("the role always comes from the stable membership, never from the email or the primary flag", () => {
  assert.throws(
    () => resolveAccess(
      { ...google, email: "founder@demo.example" },
      { email: "founder@demo.example", role: "viewer" },
    ),
    /غير مسجل/,
  );
  assert.equal(
    resolveAccess(
      { ...google, email: "founder@demo.example" },
      { email: "founder@demo.example", role: "viewer", membershipApproved: true },
    ),
    "viewer",
  );
  assert.throws(
    () => resolveAccess(google, { email: google.email, role: "admin", primary: true }),
    /غير مسجل/,
  );
  assert.equal(
    resolveAccess(google, { email: google.email, role: "admin", primary: true, membershipApproved: true, disabled: false }),
    "admin",
  );
});
test("the primary manager is the approved admin membership carrying the primary flag", () => {
  assert.equal(isPrimaryManager({ role: "admin", primary: true }), true);
  assert.equal(isPrimaryManager({ role: "admin" }), false);
  assert.equal(isPrimaryManager({ role: "admin", primary: "true" }), false);
  assert.equal(isPrimaryManager({ role: "employee", primary: true }), false);
  assert.equal(isPrimaryManager({ role: "admin", email: "founder@demo.example" }), false);
  assert.equal(isPrimaryManager(undefined), false);
});
test("stable ids are bounded safe identifiers", () => {
  for (const id of ["abcdef", "st0123456789abcdef", "A_b-9".padEnd(64, "x")]) assert.equal(validStableId(id), true, id);
  for (const id of ["", "abc", "a/b/c/d/e/f", "../stables/x", "x".repeat(65), "اسطبل-عربي", 123456, null, undefined, { id: "abcdef" }])
    assert.equal(validStableId(id), false, String(id));
});
