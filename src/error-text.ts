// إسطبلي: نص الخطأ للمستخدم (منطق خالص بلا اتصال، يستخدمه التطبيق وفحوص الواجهة).
// إسطبلي: رموز الأخطاء التقنية (بالإنجليزية) تصل للمستخدم بنص عربي يقول ما العمل.
export const OFFLINE_TEXT = "تعذر الاتصال. تحقق من الإنترنت ثم أعد المحاولة";
const POPUP_BLOCKED_TEXT = "المتصفح منع نافذة الدخول. اسمح بالنوافذ المنبثقة، أو افتح الرابط في Safari أو Chrome ثم سجّل الدخول";
/** إسطبلي: أخطاء الدخول بالبريد وكلمة المرور بنص عربي يقول ما العمل. البريد الخطأ وكلمة المرور الخطأ برسالة واحدة (لا يُعرف أيهما). */
const WRONG_LOGIN = "البريد الإلكتروني أو كلمة المرور غير صحيحة";
export const AUTH_ERRORS: Record<string, string> = {
  "auth/invalid-credential": WRONG_LOGIN,
  "auth/invalid-login-credentials": WRONG_LOGIN,
  "auth/wrong-password": WRONG_LOGIN,
  "auth/user-not-found": WRONG_LOGIN,
  "auth/email-already-in-use": "هذا البريد مسجَّل من قبل. سجّل الدخول به، أو اضغط «نسيت كلمة المرور؟» لتعيين كلمة مرور له",
  "auth/weak-password": "كلمة المرور ضعيفة. اكتب 8 أحرف على الأقل",
  "auth/missing-password": "اكتب كلمة المرور",
  "auth/invalid-email": "اكتب بريدًا إلكترونيًا صحيحًا",
  "auth/missing-email": "اكتب بريدك الإلكتروني",
  "auth/too-many-requests": "محاولات كثيرة. انتظر قليلًا ثم أعد المحاولة",
  "auth/user-disabled": "هذا الحساب موقوف. تواصل مع الدعم",
  "auth/operation-not-allowed": "الدخول بالبريد وكلمة المرور غير متاح الآن. ادخل بحساب Google",
  "auth/account-exists-with-different-credential": "هذا البريد مسجَّل بطريقة دخول أخرى. ادخل بها",
  "auth/requires-recent-login": "انتهت جلسة الدخول. سجّل الدخول مجددًا",
  "auth/user-token-expired": "انتهت جلسة الدخول. سجّل الدخول مجددًا",
};
export function errorText(e: unknown) {
  const code = String((e as { code?: unknown })?.code || "");
  if (["functions/internal", "functions/unavailable", "functions/deadline-exceeded", "functions/unknown", "auth/network-request-failed", "unavailable", "deadline-exceeded"].includes(code))
    return OFFLINE_TEXT;
  // إغلاق نافذة Google: لا رسالة (اختار المستخدم ذلك).
  if (["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes(code)) return "";
  if (code === "auth/popup-blocked") return POPUP_BLOCKED_TEXT;
  if (code in AUTH_ERRORS) return AUTH_ERRORS[code];
  if (!(e instanceof Error)) return "تعذر تنفيذ العملية، أعد المحاولة";
  const text = e.message.replace(/^Firebase:\s*/, "");
  // رسالة تقنية إنجليزية خالصة بلا رمز معروف (مثل internal أو INTERNAL): نص عام بدلها.
  if (/^[\x00-\x7f]*$/.test(text) && !/[\u0600-\u06ff]/.test(text)) return /network|fetch|offline|internal|unavailable|deadline/i.test(text) ? OFFLINE_TEXT : "تعذر تنفيذ العملية، أعد المحاولة";
  return text;
}
