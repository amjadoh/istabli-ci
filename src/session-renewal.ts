// الدخول بالبصمة (تطبيق أندرويد فقط): منطق خالص بلا اتصال ولا واجهة، تفحصه tests/session-renewal.test.ts.
// البصمة لا تُصدر دخولاً من عندها: هي تأكيد على الجهاز يسبق دخول Google حقيقياً للحساب نفسه،
// فتصدر Firebase رمزاً جديداً بوقت دخول جديد. قاعدة الأيام السبعة في الخادم لا تتغير.
import { sessionExpiresAt } from "../functions/src/session-policy";

/** الحساب الذي دخل من هذا الجهاز آخر مرة. لا رموز ولا كلمات سر: المعرّف والبريد والاسم فقط. */
export type DeviceAccount = { uid: string; email: string; name: string };
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export const DEVICE_ACCOUNT_KEY = "stables.renew.account";
export const BIOMETRIC_SETTING_KEY = "stables.renew.biometric";

/** هل انتهت جلسة الأيام السبعة؟ وقت دخول غير صالح يُعد جلسة منتهية. */
export function sessionExpired(authTime: unknown, now = Date.now()) {
  try { return now >= sessionExpiresAt(authTime); } catch { return true; }
}

/** الخادم رفض طلباً لأن الجلسة انتهت (وليس انقطاعاً أو رفض صلاحية). */
export function expiredSessionRefusal(error: unknown) {
  const code = String((error as { code?: unknown })?.code || "");
  const message = String((error as { message?: unknown })?.message || "");
  return (code === "functions/unauthenticated" || code === "unauthenticated") && message.includes("انتهت مدة الدخول");
}

/** الإعداد «الدخول بالبصمة» لكل جهاز: مفعّل ما لم يوقفه صاحب الجهاز. */
export function biometricSettingOn(store: Store) {
  try { return store.getItem(BIOMETRIC_SETTING_KEY) !== "off"; } catch { return false; }
}
export function saveBiometricSetting(store: Store, on: boolean) {
  try { if (on) store.removeItem(BIOMETRIC_SETTING_KEY); else store.setItem(BIOMETRIC_SETTING_KEY, "off"); } catch {}
}

export function readDeviceAccount(store: Store): DeviceAccount | null {
  try {
    const value = JSON.parse(store.getItem(DEVICE_ACCOUNT_KEY) || "null") as Partial<DeviceAccount> | null;
    if (!value || typeof value.uid !== "string" || !value.uid || typeof value.email !== "string" || !value.email.includes("@")) return null;
    return { uid: value.uid, email: value.email, name: typeof value.name === "string" ? value.name : "" };
  } catch { return null; }
}
export function saveDeviceAccount(store: Store, account: { uid?: string | null; email?: string | null; name?: string | null }) {
  if (!account.uid || !account.email) return;
  try { store.setItem(DEVICE_ACCOUNT_KEY, JSON.stringify({ uid: account.uid, email: account.email, name: account.name || "" })); } catch {}
}
export function forgetDeviceAccount(store: Store) {
  try { store.removeItem(DEVICE_ACCOUNT_KEY); } catch {}
}

/**
 * هل نعرض «الدخول بالبصمة»؟ فقط في تطبيق أندرويد، والإعداد مفعّل، وفي الجهاز بصمة (أو وجه) مسجّلة،
 * وسبق أن دخل حساب من هذا الجهاز. غير ذلك: الدخول العادي بحساب Google.
 */
export function offerBiometricLogin(input: { native: boolean; settingOn: boolean; biometricReady: boolean; account: DeviceAccount | null }) {
  return input.native && input.settingOn && input.biometricReady && !!input.account;
}

const sameEmail = (a: string, b: string) => !!a && a.trim().toLowerCase() === b.trim().toLowerCase();

/** بيانات صاحب رمز هوية Google (للمقارنة قبل الدخول فقط؛ التحقق من صحة الرمز عند Firebase). */
export function googleTokenIdentity(idToken: string): { email: string; verified: boolean } | null {
  try {
    const part = idToken.split(".")[1];
    if (!part) return null;
    const base64 = part.replace(/-/g, "+").replace(/_/g, "/");
    const bytes = Uint8Array.from(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, "=")), c => c.charCodeAt(0));
    const claims = JSON.parse(new TextDecoder().decode(bytes)) as { email?: unknown; email_verified?: unknown };
    if (typeof claims.email !== "string" || !claims.email) return null;
    return { email: claims.email, verified: claims.email_verified === true || claims.email_verified === "true" };
  } catch { return null; }
}

/** قبل الدخول: هل رمز Google العائد للحساب المحفوظ نفسه؟ */
export function tokenMatchesAccount(expected: DeviceAccount, idToken: string) {
  const identity = googleTokenIdentity(idToken);
  return !!identity && sameEmail(identity.email, expected.email);
}

/** بعد الدخول: هل الحساب الذي فتحه Firebase هو الحساب المحفوظ نفسه (المعرّف والبريد معاً)؟ */
export function sameAccount(expected: DeviceAccount, actual: { uid?: string | null; email?: string | null } | null | undefined) {
  return !!actual && !!actual.uid && actual.uid === expected.uid && sameEmail(String(actual.email || ""), expected.email);
}

/** البريد مع إخفاء خفيف يكفي ليعرف صاحبه أي حساب هو: am•••@gmail.com */
export function maskEmail(email: string) {
  const at = email.lastIndexOf("@");
  if (at < 1) return email;
  const name = email.slice(0, at);
  return `${name.slice(0, name.length <= 2 ? 1 : 2)}•••${email.slice(at)}`;
}

export type BiometricLoginFailure = "cancelled" | "biometric-unavailable" | "different-account" | "offline" | "failed";
/** رسالة واضحة لكل تعذّر، ثم يبقى الدخول العادي بحساب Google متاحاً. */
export function biometricFailureText(reason: BiometricLoginFailure) {
  switch (reason) {
    case "cancelled": return "لم يكتمل التأكيد بالبصمة. حاول مرة أخرى، أو سجّل الدخول بحساب Google.";
    case "biometric-unavailable": return "البصمة غير متاحة على هذا الجهاز الآن. سجّل الدخول بحساب Google.";
    case "different-account": return "الحساب الذي اختير ليس الحساب المحفوظ على هذا الجهاز. سجّل الدخول بحساب Google.";
    case "offline": return "تعذر الاتصال. تحقق من الإنترنت ثم أعد المحاولة.";
    default: return "تعذر الدخول بالبصمة. سجّل الدخول بحساب Google.";
  }
}
