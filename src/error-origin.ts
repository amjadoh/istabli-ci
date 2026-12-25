/**
 * إسطبلي (العطل 40، D-131): خطأ العملية يروح مع نموذجه. إصلاح البند 16 كان يتبع نوافذ App وحدها (النموذج والتفاصيل والكشف والصنف والصفحة)، ونماذج
 * داخل الصفحة (الخدمة، رفض الحجز، دفعة الزائر) حالتها داخل شاشاتها، فيبقى خطؤها فوق نموذج آخر. هنا يُحفظ العنصر الذي خرج منه الخطأ: يزول الخطأ
 * حين يختفي العنصر، أو حين يبدأ المستخدم العمل في نموذج آخر.
 */
export const ERROR_SCOPE = "form, .svc-form, .svc-confirm, .svc-record, .svc-row, .svc-bk, .svc-charge, section, dialog";
type Node = { isConnected: boolean; contains(other: any): boolean; closest(selector: string): Node | null };
export const errorOrigin = (active: Pick<Node, "closest"> | null | undefined) => active?.closest(ERROR_SCOPE) || null;
export const originGone = (origin: Node | null) => !!origin && !origin.isConnected;
/** لمس عنصر خارج نموذج الخطأ (ولا يحتويه): بدأ شيء آخر. رسالة الخطأ نفسها (`inMessage`) ليست منه. */
export function leftOrigin(origin: Node | null, target: Pick<Node, "closest"> | null, inMessage: boolean) {
  if (!origin || !target || inMessage) return false;
  const scope = target.closest(ERROR_SCOPE);
  return !!scope && scope !== origin && !origin.contains(scope) && !scope.contains(origin);
}
