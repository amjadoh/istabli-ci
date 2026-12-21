export const SESSION_DAYS = 7;
export const SESSION_SECONDS = SESSION_DAYS * 24 * 60 * 60;
export function sessionExpiresAt(authTime: unknown) {
  const seconds = Number(authTime);
  if (!Number.isFinite(seconds) || seconds <= 0) throw new Error("تعذر التحقق من جلسة الدخول؛ سجل الدخول مجددًا");
  return (seconds + SESSION_SECONDS) * 1000;
}
export function assertSession(authTime: unknown, now = Date.now()) {
  if (now >= sessionExpiresAt(authTime)) throw new Error("انتهت مدة الدخول البالغة 7 أيام؛ سجّل الدخول مجددًا");
}
/**
 * إسطبلي: هل أُبطلت جلسات الحساب بعد صدور هذا الدخول؟ (tokensValidAfterTime في سجل الحساب: يتقدم عند إعادة تعيين
 * كلمة المرور، وعند استبدال Google لكلمة مرور غير مؤكَّدة). رمز صدر دخوله قبل ذلك الوقت لا يُقبل ولو لم تنتهِ ساعته.
 */
export function sessionRevoked(authTime: unknown, validAfter: unknown) {
  const after = typeof validAfter === "string" && validAfter ? Date.parse(validAfter) : NaN;
  if (!Number.isFinite(after)) return false;
  const seconds = Number(authTime);
  return !Number.isFinite(seconds) || seconds * 1000 < after;
}
