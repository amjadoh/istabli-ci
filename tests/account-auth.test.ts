// إسطبلي: المنطق الخالص للدخول بالبريد وكلمة المرور (src/account-auth.ts) وتحويل أخطاء الدخول إلى نص عربي.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  googleSignInAvailable, PASSWORD_MIN, RESEND_SECONDS, RESET_SENT_TEXT, needsEmailVerification, tokenNeedsRefresh, passwordStrength, registerProblem, remembersDeviceAccount,
  resendWaitSeconds, resetProblem, signInProblem, validEmail,
} from "../src/account-auth";
import { AUTH_ERRORS, errorText, OFFLINE_TEXT } from "../src/error-text";
import { authFailureAction } from "../src/auth-recovery";

const failure = (code: string) => Object.assign(new Error(`Firebase: Error (${code}).`), { code });

test("an account opens only when its email is verified in both the account record and the sign-in token", () => {
  assert.equal(needsEmailVerification({ recordVerified: true, tokenVerified: true }), false);
  for (const [recordVerified, tokenVerified] of [[false, false], [true, false], [false, true], [undefined, undefined], [true, undefined], ["true", "true"], [1, 1], [true, "true"]])
    assert.equal(needsEmailVerification({ recordVerified, tokenVerified }), true, JSON.stringify([recordVerified, tokenVerified]));
  // بعد التأكيد يبقى الرمز القديم بلا العلامة: يُجدَّد. وبلا تأكيد في السجل لا فائدة من التجديد.
  assert.equal(tokenNeedsRefresh({ recordVerified: true, tokenVerified: false }), true);
  assert.equal(tokenNeedsRefresh({ recordVerified: true, tokenVerified: true }), false);
  assert.equal(tokenNeedsRefresh({ recordVerified: false, tokenVerified: false }), false);
});
test("only Google sign-ins are remembered on the device for fingerprint renewal", () => {
  assert.equal(remembersDeviceAccount("google.com"), true);
  for (const provider of ["password", "anonymous", "phone", "custom", "", undefined, null]) assert.equal(remembersDeviceAccount(provider), false, String(provider));
});
test("form checks answer in plain Arabic and name the first missing thing", () => {
  assert.equal(signInProblem("", ""), "اكتب بريدك الإلكتروني");
  assert.equal(signInProblem("a@b", "x"), "اكتب بريدًا إلكترونيًا صحيحًا");
  assert.equal(signInProblem("a@b.sa", ""), "اكتب كلمة المرور");
  assert.equal(signInProblem("  a@b.sa ", "x"), "");
  assert.equal(registerProblem(" ", "a@b.sa", "12345678"), "اكتب اسمك");
  assert.match(registerProblem("س".repeat(61), "a@b.sa", "12345678"), /الاسم طويل/);
  assert.equal(registerProblem("سارة", "", "12345678"), "اكتب بريدك الإلكتروني");
  assert.equal(registerProblem("سارة", "a b@c.sa", "12345678"), "اكتب بريدًا إلكترونيًا صحيحًا");
  assert.equal(registerProblem("سارة", "a@b.sa", "1234567"), "اكتب كلمة مرور من 8 أحرف على الأقل");
  assert.equal(registerProblem("سارة", "a@b.sa", "12345678"), "");
  assert.equal(resetProblem(""), "اكتب بريدك الإلكتروني");
  assert.equal(resetProblem("x"), "اكتب بريدًا إلكترونيًا صحيحًا");
  assert.equal(resetProblem("a@b.sa"), "");
  assert.equal(PASSWORD_MIN, 8);
  for (const good of ["a@b.sa", "first.last+tag@sub.example.com"]) assert.equal(validEmail(good), true, good);
  for (const bad of ["", "a", "a@b", "a @b.sa", "@b.sa", "a@", "x".repeat(250) + "@b.sa"]) assert.equal(validEmail(bad), false, bad);
});
test("the password hint grows with length and variety and never blocks beyond the minimum", () => {
  assert.deepEqual(passwordStrength(""), { level: 0, label: "" });
  assert.equal(passwordStrength("abc").level, 1);
  assert.match(passwordStrength("abc").label, /8 أحرف/);
  assert.equal(passwordStrength("abcdefgh").level, 2);
  assert.equal(passwordStrength("abcdefgh1!").level, 3);
  assert.equal(passwordStrength("abcdefghijkl9").level, 3);
});
test("the resend wait counts down from the last send and never goes negative", () => {
  const sent = 1_000_000;
  assert.equal(resendWaitSeconds(0, sent), 0);
  assert.equal(resendWaitSeconds(sent, sent), RESEND_SECONDS);
  assert.equal(resendWaitSeconds(sent, sent + 1), RESEND_SECONDS);
  assert.equal(resendWaitSeconds(sent, sent + 59_001), 1);
  assert.equal(resendWaitSeconds(sent, sent + 60_000), 0);
  assert.equal(resendWaitSeconds(sent, sent + 600_000), 0);
  assert.equal(resendWaitSeconds(sent, sent - 5), 0);
});
test("the reset confirmation never says whether the address has an account", () => {
  assert.match(RESET_SENT_TEXT, /^إن كان لهذا البريد حساب/);
});
test("sign-in errors become clear Arabic, and a wrong email reads exactly like a wrong password", () => {
  const wrong = errorText(failure("auth/invalid-credential"));
  assert.equal(wrong, "البريد الإلكتروني أو كلمة المرور غير صحيحة");
  for (const code of ["auth/wrong-password", "auth/user-not-found", "auth/invalid-login-credentials"]) assert.equal(errorText(failure(code)), wrong, code);
  assert.match(errorText(failure("auth/email-already-in-use")), /مسجَّل من قبل.*نسيت كلمة المرور/);
  assert.match(errorText(failure("auth/weak-password")), /8 أحرف/);
  assert.match(errorText(failure("auth/too-many-requests")), /محاولات كثيرة/);
  assert.match(errorText(failure("auth/user-disabled")), /موقوف/);
  assert.match(errorText(failure("auth/invalid-email")), /بريدًا إلكترونيًا صحيحًا/);
  assert.equal(errorText(failure("auth/network-request-failed")), OFFLINE_TEXT);
  // كل رسالة عربية خالصة تقول ما العمل، بلا كلمات ممنوعة في الواجهة.
  for (const [code, text] of Object.entries(AUTH_ERRORS)) {
    assert.match(text, /[\u0600-\u06ff]/, code);
    assert.doesNotMatch(text, /auth\/|Firebase|دور |صلاحية|قريب/, code);
    assert.equal(errorText(failure(code)), text);
  }
});
test("a disabled or revoked account signs out; a wrong password or a busy server never does", () => {
  for (const code of ["auth/user-disabled", "auth/user-token-expired", "auth/id-token-revoked", "auth/session-expired"]) assert.equal(authFailureAction(failure(code)), "sign-out", code);
  for (const code of ["auth/invalid-credential", "auth/too-many-requests", "auth/network-request-failed"]) assert.equal(authFailureAction(failure(code)), "retry", code);
});

test("يتاح دخول Google في المتصفح وفي التطبيق الذي يحمل الإضافة", () => {
  const platform = (native: boolean, available: boolean) => ({
    isNativePlatform: () => native,
    isPluginAvailable: (name: string) => { assert.equal(name, "FirebaseAuthentication"); return available; },
  });
  assert.equal(googleSignInAvailable(platform(false, false)), true);
  assert.equal(googleSignInAvailable(platform(true, true)), true);
  assert.equal(googleSignInAvailable(platform(true, false)), false);
});
