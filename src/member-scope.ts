// إسطبلي (M2، أمر أمجد ٥ ديسمبر): الموظف لا يقرأ من عضويات الإسطبل إلا مالكي الخيل والزوار (firestore.rules ← users)،
// وهم من تحتاجهم شاشاته: خيارات مالك الخيل، بريد صاحب طلب الإيواء، جوال صاحب الحجز لواتساب، وحالة ربط سجل المالك.
// عضويات مالك الإسطبل ونائبه والموظفين ووكلاء الملاك لا تصله؛ وثيقته هو تُقرأ مباشرة كما لكل عضو.
export const EMPLOYEE_MEMBER_ROLES = ["owner", "visitor"] as const;

/** قائمة الأعضاء عند الموظف: وثيقته أولًا ثم ما سمحت به القواعد، بلا تكرار. */
export function withOwnProfile<T extends { id: string }>(rows: T[], own?: T): T[] {
  return own ? [own, ...rows.filter((row) => row.id !== own.id)] : rows;
}

type Reader = { role: string; switches?: Readonly<Record<string, boolean>> };
/** كشف التشغيل بلا رواتب يصل من الخادم (ensureProfile): للموظف، ولمن توقفت عنه من الإدارة «الرواتب وصافي الشهر والتقارير» (D-130، D-143). */
export const readsStaffLedger = (a: Reader) => a.role === "employee" || (a.role === "admin" && a.switches?.financeReports === false);
/** المفاتيح التي تغيّر ما يشترك فيه الجهاز، لا أزراره وحدها. تغيّرها والجهاز مفتوح يعيد الدخول. */
export const readsOf = (role: string, on: Readonly<Record<string, boolean>>) =>
  [on.activityLog, role === "admin" && on.financeReports, role === "employee" && on.membersManage].join();
