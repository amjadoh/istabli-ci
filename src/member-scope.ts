// إسطبلي (M2، أمر أمجد ٥ ديسمبر): الموظف لا يقرأ من عضويات الإسطبل إلا مالكي الخيل والزوار (firestore.rules ← users)،
// وهم من تحتاجهم شاشاته: خيارات مالك الخيل، بريد صاحب طلب الإيواء، جوال صاحب الحجز لواتساب، وحالة ربط سجل المالك.
// عضويات مالك الإسطبل ونائبه والموظفين ووكلاء الملاك لا تصله؛ وثيقته هو تُقرأ مباشرة كما لكل عضو.
export const EMPLOYEE_MEMBER_ROLES = ["owner", "visitor"] as const;

/** قائمة الأعضاء عند الموظف: وثيقته أولًا ثم ما سمحت به القواعد، بلا تكرار. */
export function withOwnProfile<T extends { id: string }>(rows: T[], own?: T): T[] {
  return own ? [own, ...rows.filter((row) => row.id !== own.id)] : rows;
}
