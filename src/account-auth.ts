// إسطبلي: الدخول بالبريد وكلمة المرور بجانب حساب Google: منطق خالص بلا اتصال ولا واجهة (tests/account-auth.test.ts).
// القاعدة: العضوية في الإسطبل تُطابَق ببريد الحساب، فلا يُفتح شيء ولا يُطلب من الخادم شيء قبل تأكيد البريد.
// الخادم (functions/src/access.ts) والقواعد (firestore.rules) يفرضان الشرط نفسه؛ ما هنا لتجربة واضحة فقط.

export const PASSWORD_MIN = 8;
export const NAME_MAX = 60;
/** المدة بين إرسال رابط تأكيد وآخر من الجهاز نفسه. */
export const RESEND_SECONDS = 60;

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const cleanEmail = (value: string) => value.trim();
export const validEmail = (value: string) => EMAIL.test(cleanEmail(value)) && cleanEmail(value).length <= 254;

/** تلميح بسيط لقوة كلمة المرور: الطول أولاً، ثم تنوّع الأحرف. لا يمنع شيئاً غير الحد الأدنى. */
export function passwordStrength(password: string): { level: 0 | 1 | 2 | 3; label: string } {
  if (!password) return { level: 0, label: "" };
  if (password.length < PASSWORD_MIN) return { level: 1, label: `قصيرة: اكتب ${PASSWORD_MIN} أحرف على الأقل` };
  const kinds = [/[a-z؀-ۿ]/, /[A-Z]/, /\d/, /[^\p{L}\d]/u].filter(kind => kind.test(password)).length;
  if (password.length >= 12 && kinds >= 2 || kinds >= 3) return { level: 3, label: "قوية" };
  return { level: 2, label: "مقبولة. أضف أرقامًا أو رموزًا لتصير أقوى" };
}

/** أول ما ينقص نموذج الدخول، أو نص فارغ إن اكتمل. */
export function signInProblem(email: string, password: string) {
  if (!cleanEmail(email)) return "اكتب بريدك الإلكتروني";
  if (!validEmail(email)) return "اكتب بريدًا إلكترونيًا صحيحًا";
  if (!password) return "اكتب كلمة المرور";
  return "";
}
/** أول ما ينقص نموذج إنشاء الحساب، أو نص فارغ إن اكتمل. */
export function registerProblem(name: string, email: string, password: string) {
  const clean = name.trim();
  if (!clean) return "اكتب اسمك";
  if (clean.length > NAME_MAX) return `الاسم طويل. اكتب ${NAME_MAX} حرفًا على الأكثر`;
  if (!cleanEmail(email)) return "اكتب بريدك الإلكتروني";
  if (!validEmail(email)) return "اكتب بريدًا إلكترونيًا صحيحًا";
  if (password.length < PASSWORD_MIN) return `اكتب كلمة مرور من ${PASSWORD_MIN} أحرف على الأقل`;
  return "";
}
/** ما ينقص نموذج «نسيت كلمة المرور». */
export function resetProblem(email: string) {
  if (!cleanEmail(email)) return "اكتب بريدك الإلكتروني";
  if (!validEmail(email)) return "اكتب بريدًا إلكترونيًا صحيحًا";
  return "";
}
/** رسالة واحدة سواء كان البريد مسجَّلاً أم لا: لا يُعرف من الرد هل للبريد حساب. */
export const RESET_SENT_TEXT = "إن كان لهذا البريد حساب، فقد أرسلنا إليه رابطًا لتعيين كلمة مرور جديدة. افتح بريدك ثم ارجع وسجّل الدخول.";
export const NOT_VERIFIED_YET_TEXT = "لم يتأكد بريدك بعد. افتح رابط التأكيد الذي وصلك في البريد، ثم اضغط «تحققت من بريدي».";

/**
 * هل يقف الحساب عند شاشة «أكّد بريدك الإلكتروني»؟ نعم ما لم يكن البريد مؤكَّداً في سجل الحساب وفي رمز الدخول معاً
 * (الخادم والقواعد يشترطان الاثنين). لا استثناء لأي طريقة دخول.
 */
export function needsEmailVerification(input: { recordVerified: unknown; tokenVerified: unknown }) {
  return !(input.recordVerified === true && input.tokenVerified === true);
}
/** بعد التأكيد يبقى الرمز القديم بلا علامة التأكيد حتى يُجدَّد: هل يلزم تجديده الآن؟ */
export function tokenNeedsRefresh(input: { recordVerified: unknown; tokenVerified: unknown }) {
  return input.recordVerified === true && input.tokenVerified !== true;
}
/**
 * الدخول بالبصمة وتجديده لحسابات Google فقط (البصمة تسبق دخول Google حقيقياً للحساب نفسه). حساب البريد وكلمة المرور
 * لا يُحفظ على الجهاز، وبعد انتهاء مدته يرى شاشة الدخول العادية.
 */
export const remembersDeviceAccount = (provider: unknown) => provider === "google.com";

/** كم ثانية بقيت قبل السماح بإرسال رابط تأكيد جديد. */
export function resendWaitSeconds(lastSentAt: number, now: number) {
  if (!lastSentAt || now < lastSentAt) return 0;
  return Math.max(0, Math.ceil((lastSentAt + RESEND_SECONDS * 1000 - now) / 1000));
}

export function googleSignInAvailable(platform: { isNativePlatform(): boolean; isPluginAvailable(name: string): boolean }) {
  return !platform.isNativePlatform() || platform.isPluginAvailable("FirebaseAuthentication");
}
