import { test } from "node:test";
import assert from "node:assert/strict";
import {
  sessionExpired, expiredSessionRefusal, biometricSettingOn, saveBiometricSetting, readDeviceAccount, saveDeviceAccount,
  forgetDeviceAccount, offerBiometricLogin, googleTokenIdentity, tokenMatchesAccount, sameAccount, maskEmail,
  biometricFailureText, DEVICE_ACCOUNT_KEY,
} from "../src/session-renewal";
import { SESSION_SECONDS } from "../functions/src/session-policy";

function memory(): Storage {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k), clear: () => data.clear(), key: () => null, get length() { return data.size; },
  } as Storage;
}
const broken = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };
const token = (claims: object) => `h.${Buffer.from(JSON.stringify(claims)).toString("base64url")}.s`;
const account = { uid: "u1", email: "Owner@Example.com", name: "صاحب الإسطبل" };

test("الجلسة تنتهي عند تمام سبعة أيام من وقت الدخول، ووقت دخول غير صالح يعد منتهياً", () => {
  const authTime = 1_800_000_000, end = (authTime + SESSION_SECONDS) * 1000;
  assert.equal(sessionExpired(authTime, end - 1), false);
  assert.equal(sessionExpired(authTime, end), true);
  assert.equal(sessionExpired(String(authTime), end + 5), true);
  for (const bad of [undefined, null, "", 0, -3, "x"]) assert.equal(sessionExpired(bad, 1), true);
});

test("رفض الخادم لجلسة منتهية يُميَّز عن الانقطاع ورفض الصلاحية", () => {
  assert.equal(expiredSessionRefusal({ code: "functions/unauthenticated", message: "انتهت مدة الدخول البالغة 7 أيام؛ سجل الدخول عبر Google مجددًا" }), true);
  assert.equal(expiredSessionRefusal({ code: "functions/unauthenticated", message: "سجل الدخول أولًا" }), false);
  assert.equal(expiredSessionRefusal({ code: "functions/permission-denied", message: "انتهت مدة الدخول" }), false);
  assert.equal(expiredSessionRefusal({ code: "functions/unavailable", message: "" }), false);
  assert.equal(expiredSessionRefusal(null), false);
});

test("الإعداد مفعّل افتراضياً، ويُحفظ إيقافه على الجهاز، وتخزين محجوب يعني لا بصمة", () => {
  const store = memory();
  assert.equal(biometricSettingOn(store), true);
  saveBiometricSetting(store, false);
  assert.equal(biometricSettingOn(store), false);
  saveBiometricSetting(store, true);
  assert.equal(biometricSettingOn(store), true);
  assert.equal(biometricSettingOn(broken), false);
  saveBiometricSetting(broken, false);
});

test("حساب الجهاز: المعرّف والبريد والاسم فقط، وأي قيمة تالفة تُهمل", () => {
  const store = memory();
  assert.equal(readDeviceAccount(store), null);
  saveDeviceAccount(store, { uid: "u1", email: "a@b.co", name: null });
  assert.deepEqual(readDeviceAccount(store), { uid: "u1", email: "a@b.co", name: "" });
  assert.deepEqual(Object.keys(JSON.parse(store.getItem(DEVICE_ACCOUNT_KEY)!)).sort(), ["email", "name", "uid"]);
  saveDeviceAccount(store, { uid: "", email: "x@y.z" });
  saveDeviceAccount(store, { uid: "u2", email: null });
  assert.equal(readDeviceAccount(store)?.uid, "u1");
  forgetDeviceAccount(store);
  assert.equal(readDeviceAccount(store), null);
  for (const bad of ["{", "[]", "7", JSON.stringify({ uid: 5, email: "a@b.co" }), JSON.stringify({ uid: "u", email: "no-at" })]) {
    store.setItem(DEVICE_ACCOUNT_KEY, bad);
    assert.equal(readDeviceAccount(store), null);
  }
  assert.equal(readDeviceAccount(broken), null);
  saveDeviceAccount(broken, account); forgetDeviceAccount(broken);
});

test("الدخول بالبصمة يُعرض فقط في التطبيق، والإعداد مفعّل، وبصمة مسجّلة، وحساب محفوظ", () => {
  const ok = { native: true, settingOn: true, biometricReady: true, account };
  assert.equal(offerBiometricLogin(ok), true);
  assert.equal(offerBiometricLogin({ ...ok, native: false }), false);
  assert.equal(offerBiometricLogin({ ...ok, settingOn: false }), false);
  assert.equal(offerBiometricLogin({ ...ok, biometricReady: false }), false);
  assert.equal(offerBiometricLogin({ ...ok, account: null }), false);
});

test("رمز Google يُقرأ بريده، ورمز تالف لا يطابق أي حساب", () => {
  assert.deepEqual(googleTokenIdentity(token({ email: "a@b.co", email_verified: true })), { email: "a@b.co", verified: true });
  assert.deepEqual(googleTokenIdentity(token({ email: "عربي@b.co", email_verified: "false" })), { email: "عربي@b.co", verified: false });
  for (const bad of ["", "abc", "a.b.c", token({ sub: "1" }), token({ email: 5 })]) assert.equal(googleTokenIdentity(bad), null);
  assert.equal(tokenMatchesAccount(account, token({ email: "owner@example.com" })), true);
  assert.equal(tokenMatchesAccount(account, token({ email: "other@example.com" })), false);
  assert.equal(tokenMatchesAccount(account, "garbage"), false);
});

test("الحساب نفسه: المعرّف والبريد معاً، والبريد بلا فرق بين الحروف الكبيرة والصغيرة", () => {
  assert.equal(sameAccount(account, { uid: "u1", email: "owner@example.com" }), true);
  assert.equal(sameAccount(account, { uid: "u2", email: "owner@example.com" }), false);
  assert.equal(sameAccount(account, { uid: "u1", email: "other@example.com" }), false);
  assert.equal(sameAccount(account, { uid: "u1", email: null }), false);
  assert.equal(sameAccount(account, null), false);
});

test("البريد يُعرض بإخفاء خفيف", () => {
  assert.equal(maskEmail("amjad@gmail.com"), "am•••@gmail.com");
  assert.equal(maskEmail("ab@x.sa"), "a•••@x.sa");
  assert.equal(maskEmail("a@x.sa"), "a•••@x.sa");
  assert.equal(maskEmail("bad"), "bad");
});

test("لكل تعذّر رسالة عربية تدل على الدخول العادي", () => {
  for (const reason of ["cancelled", "biometric-unavailable", "different-account", "failed"] as const)
    assert.match(biometricFailureText(reason), /Google/);
  assert.match(biometricFailureText("offline"), /الإنترنت/);
});
