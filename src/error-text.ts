import { en } from "./i18n/en";
const knownEnglish = new Set<string>(Object.values(en));
import { t } from "./i18n";
import { language } from "./i18n";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
// إسطبلي: نص الخطأ للمستخدم (منطق خالص بلا اتصال، يستخدمه التطبيق وفحوص الواجهة).
// إسطبلي: رموز الأخطاء التقنية (بالإنجليزية) تصل للمستخدم بنص عربي يقول ما العمل.
export const OFFLINE_TEXT = t("unableToConnectCheckYourInternetConnection");
const POPUP_BLOCKED_TEXT = t("yourBrowserBlockedTheSignInWindow");
/** إسطبلي: أخطاء الدخول بالبريد وكلمة المرور بنص عربي يقول ما العمل. البريد الخطأ وكلمة المرور الخطأ برسالة واحدة (لا يُعرف أيهما). */
const WRONG_LOGIN = t("incorrectEmailOrPassword");
export const AUTH_ERRORS: Record<string, string> = {
  "auth/invalid-credential": WRONG_LOGIN,
  "auth/invalid-login-credentials": WRONG_LOGIN,
  "auth/wrong-password": WRONG_LOGIN,
  "auth/user-not-found": WRONG_LOGIN,
  "auth/email-already-in-use": t("thisEmailIsAlreadyRegisteredSignIn"),
  "auth/weak-password": t("useAPasswordWithAtLeast8"),
  "auth/missing-password": t("enterYourPassword"),
  "auth/invalid-email": t("enterAValidEmailAddress"),
  "auth/missing-email": t("enterYourEmailAddress"),
  "auth/too-many-requests": t("tooManyAttemptsWaitAMomentAnd"),
  "auth/user-disabled": t("thisAccountIsDisabledContactSupport"),
  "auth/operation-not-allowed": t("emailSignInIsUnavailableSignIn"),
  "auth/account-exists-with-different-credential": t("thisEmailUsesADifferentSignIn"),
  "auth/requires-recent-login": t("yourSessionExpiredSignInAgain"),
  "auth/user-token-expired": t("yourSessionExpiredSignInAgain"),
};
/** إسطبلي (س-44، D-133): عملية لم يؤكدها الخادم: قد تكون وصلت وضاع ردها، فالنص لا يجزم بأنها لم تصل. رفض الخادم وغيره يبقى كما هو. */
export const commandFailure = (e: unknown) => errorText(e) === OFFLINE_TEXT ? new Error(t("saveNotConfirmedOffline")) : e;
export function errorText(e: unknown) {
  const localized = renderServerMessage((e as {details?:unknown})?.details,language);
  if (localized) return localized;
  const code = String((e as { code?: unknown })?.code || "");
  if (["functions/internal", "functions/unavailable", "functions/deadline-exceeded", "functions/unknown", "auth/network-request-failed", "unavailable", "deadline-exceeded"].includes(code))
    return OFFLINE_TEXT;
  // إغلاق نافذة Google: لا رسالة (اختار المستخدم ذلك).
  if (["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"].includes(code)) return "";
  if (code === "auth/popup-blocked") return POPUP_BLOCKED_TEXT;
  if (code in AUTH_ERRORS) return AUTH_ERRORS[code];
  if (!(e instanceof Error)) return t("unableToCompleteTheActionTryAgain");
  // إسطبلي (D-127): مكتبة Firebase تلحق رمز HTTP بنص الخادم («قيمة السعر غير صحيحة [400]»، «… [403]»)؛ لا يظهر للمستخدم، ولا يمنع ترجمة الرسالة.
  const text = e.message.replace(/^Firebase:\s*/, "").replace(/\s*\[\d{3}\]\s*$/, "");
  if (language==="en" && knownEnglish.has(text)) return text;
  // رسالة تقنية إنجليزية خالصة بلا رمز معروف (مثل internal أو INTERNAL): نص عام بدلها.
  if (/^[\x00-\x7f]*$/.test(text) && !/[\u0600-\u06ff]/.test(text)) return /network|fetch|offline|internal|unavailable|deadline/i.test(text) ? OFFLINE_TEXT : t("unableToCompleteTheActionTryAgain");
  return renderServerMessage(describeServerMessage(text), language) ?? text;
}
