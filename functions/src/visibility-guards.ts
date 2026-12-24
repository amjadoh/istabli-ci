// إسطبلي (الجولة ٣٢، B-12، الصف 161): «لا يُعرض زر أو أيقونة لا يستطيع العضو استعمالها (تُخفى، لا تُرفض)».
// شرطا الإخفاء هنا بنص شرط الخادم نفسه، فلا يظهر زر يرفضه الخادم ولا يُخفى زر يقبله:
// - «حذف» الصنف: `meal.delete` في `domain.ts` (لا تغذية خيل عليه، والمتوفر صفر، ولا صرف منه بلا سعر).
// - «إزالة العضو»: `manageMember` (delete) في `index.ts` (لا خيل غير مؤرشف باسمه، ووكيل المالك مستثنى).
import type { Row, State } from "./domain";
import { unpricedUse } from "./unpriced-use";

/** هل يقبل الخادم حذف الصنف الآن؟ */
export function canDeleteMealType(state: Pick<State, "horses" | "mealTypes" | "inventoryTransactions"> & Partial<State>, mealTypeId: string): boolean {
  const meal = state.mealTypes.find((m) => m.id === mealTypeId);
  if (!meal) return false;
  if (state.horses.some((h) => h.feeding?.some((f: Row) => f.mealTypeId === mealTypeId))) return false;
  return meal.currentStock === 0 && !unpricedUse(state).some((x) => x.id === mealTypeId);
}

/** إسطبلي (العطل 52، D-131): عضو «مالك خيل» له خيل نشطة لا يتغيّر نوع عضويته، مثل منع إزالته: كان يصير موظفًا بضغطة ويرى كل الملاك، وتبقى
 *  خيله بلا حساب يتابعها. الفحص نفسه في الخادم (`manageMember`) وفي النموذج. وعضو من نوع آخر مربوط بخيل يعود إلى «مالك خيل» كالمعتاد. */
export const MEMBER_TYPE_HAS_HORSES = "لهذا العضو خيل نشط في الإسطبل، فلا يتغيّر نوع عضويته. انقل ملكية الخيل أو أخرجه من الإسطبل أولًا";
export const memberTypeLocked = (horses: Row[], member: Row) =>
  member.role === "owner" && horses.some((h) => h.ownerId === (member.ownerRecordId || member.id) && h.status !== "archived");

/** هل يقبل الخادم إزالة العضو الآن؟ (وكيل المالك يُزال ولو كان لمالكه خيل نشطة.) */
export function canRemoveMember(state: Pick<State, "horses">, member: Row): boolean {
  if (member.role === "viewer") return true;
  const ownerId = member.ownerRecordId || member.id;
  return !state.horses.some((h) => h.ownerId === ownerId && h.status !== "archived");
}
