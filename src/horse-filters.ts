// إسطبلي (T-148): شرائح فلتر الخيل للإدارة والموظف. الأرقام من نفس حسبة بطاقة الخيل، فلا يخالف العدد ما في البطاقات.
export type HorseFilter = "all" | "debt" | "late" | "settled" | "loss" | "incomplete";
/** `outstanding`: «المتبقي حتى نهاية الشهر» المعروض. `late`: «متأخر» اليوم كما على البطاقة. */
export type HorseFigures = { privateHorse: boolean; outstanding: number; late: number; margin: number; complete: boolean };
const ALL: readonly HorseFilter[] = ["all", "debt", "late", "settled"], MANAGER: readonly HorseFilter[] = ["loss", "incomplete"];
/** المتأخر عليه مبلغ دائمًا، ولو كان المتبقي حتى نهاية شهر سابق معروض صفرًا: فلا يُعدّ خيل عليه متأخر في «تم السداد». */
const owes = (f: HorseFigures) => f.outstanding > 0 || (!f.privateHorse && f.late > 0);

export function matchesHorseFilter(f: HorseFigures, filter: string, manager: boolean): boolean {
  switch (filter) {
    case "debt": return owes(f);
    case "late": return !f.privateHorse && f.late > 0;
    case "settled": return !f.privateHorse && !owes(f);
    // إسطبلي (D-032): الموظف لا يرى الصافي، فلا يعمل عنده هذان الفلتران.
    case "loss": return manager && !f.privateHorse && f.margin < 0;
    case "incomplete": return manager && !f.complete;
    default: return true;
  }
}
/** الفلتر المطبَّق: «الكل» حتى تصل أرقام الشهر (شهر محفوظ عند الموظف)، ولفلتر ليس لهذه العضوية. */
export const activeHorseFilter = (selected: string, manager: boolean, ready: boolean) =>
  ready && (manager || !(MANAGER as readonly string[]).includes(selected)) ? selected : "all";
/** الشرائح المعروضة بعدد كل واحدة. شريحتا الإدارة تظهران إن كان فيهما خيل، أو كانت إحداهما مختارة. وقبل وصول الأرقام: «الكل» وحدها. */
export function horseFilterChips(figures: HorseFigures[], manager: boolean, selected: string, ready = true) {
  if (!ready) return [{ id: "all" as HorseFilter, count: figures.length }];
  return [...ALL, ...(manager ? MANAGER : [])]
    .map((id) => ({ id, count: figures.filter((f) => matchesHorseFilter(f, id, manager)).length }))
    .filter((x) => ALL.includes(x.id) || x.count > 0 || x.id === selected);
}
