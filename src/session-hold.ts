/**
 * إسطبلي (العطل 30، D-131): قطعة نت قصيرة لا تقلب التطبيق إلى شاشة الفتح ولا تمسح نموذجًا مفتوحًا. ما دام الحساب نفسه في الإسطبل نفسه وبنوع
 * العضوية نفسه، تبقى آخر بيانات مكتملة معروضة حتى تكتمل الجديدة (لا تُعرض عملية وصل نصفها)، والحفظ ينتظر اكتمالها.
 * خروج الحساب أو تبديله أو سحب العضوية أو تغيّر نوعها يمسح الشاشة فورًا كما كان. منطق خالص.
 */
export type HeldActor = { role?: string; ownerRecordId?: string; dataReady?: boolean };
export function holdsScreen(
  shown: { who: string; actor: HeldActor } | null,
  next: { who: string | null; actor: HeldActor | null; /** الخدمة تعيد التحقق وحدها بعد انقطاع، لهذا الحساب والإسطبل. */ recovering?: string },
): boolean {
  if (!shown) return false;
  if (!next.actor) return !!next.recovering && next.recovering === shown.who;
  return next.actor.dataReady === false && next.who === shown.who && next.actor.role === shown.actor.role && next.actor.ownerRecordId === shown.actor.ownerRecordId;
}
/** حفظ انتظر عودة البيانات يُرسل لما كُتب له وحده: «حساب|إسطبل» نفسه قبل الانتظار وبعده. */
export const savesTo = (before: string | undefined, after: string | undefined) => !!before && before === after;
