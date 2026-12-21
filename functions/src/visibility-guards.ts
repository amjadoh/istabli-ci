// إسطبلي (الجولة ٣٢، B-12، الصف 161): «لا يُعرض زر أو أيقونة لا يستطيع العضو استعمالها (تُخفى، لا تُرفض)».
// شرطا الإخفاء هنا بنص شرط الخادم نفسه، فلا يظهر زر يرفضه الخادم ولا يُخفى زر يقبله:
// - «حذف» الصنف: `meal.delete` في `domain.ts` (لا تغذية خيل عليه، والمتوفر صفر).
// - «إزالة العضو»: `manageMember` (delete) في `index.ts` (لا خيل غير مؤرشف باسمه، ووكيل المالك مستثنى).
import type { Row, State } from "./domain";

/** هل يقبل الخادم حذف الصنف الآن؟ */
export function canDeleteMealType(state: Pick<State, "horses" | "mealTypes">, mealTypeId: string): boolean {
  const meal = state.mealTypes.find((m) => m.id === mealTypeId);
  if (!meal) return false;
  if (state.horses.some((h) => h.feeding?.some((f: Row) => f.mealTypeId === mealTypeId))) return false;
  return meal.currentStock === 0;
}

/** هل يقبل الخادم إزالة العضو الآن؟ (وكيل المالك يُزال ولو كان لمالكه خيل نشطة.) */
export function canRemoveMember(state: Pick<State, "horses">, member: Row): boolean {
  if (member.role === "viewer") return true;
  const ownerId = member.ownerRecordId || member.id;
  return !state.horses.some((h) => h.ownerId === ownerId && h.status !== "archived");
}
