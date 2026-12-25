// إسطبلي (T-148): شرائح فلتر الخيل للإدارة والموظف. الأرقام من نفس حسبة بطاقة الخيل، فلا يخالف العدد ما في البطاقات.
import type { Row, State } from "../functions/src/domain";
import { horseFinance } from "../functions/src/finance";
import { isPrivateHorse } from "../functions/src/services";
import { horseStatement, withMonthBalance } from "./owner-statement";
export type HorseFilter = "all" | "debt" | "late" | "settled" | "loss" | "incomplete";
/** `outstanding`: «المتبقي حتى نهاية الشهر» المعروض. `late`: «متأخر» اليوم كما على البطاقة. `stableOwned`: ملك الإسطبل اليوم، للمتأخر والسداد. `privateHorse`: ملك الإسطبل في الشهر
 *  المعروض، لعجزه وتكلفته (D-148، أحكام المراجعة، 17): خيل صار إيواءً بعد الشهر المعروض وعليه متأخر كان يغيب عن «متأخر». */
export type HorseFigures = { privateHorse: boolean; stableOwned: boolean; outstanding: number; late: number; margin: number; complete: boolean };
/** أرقام بطاقة خيل وشرائحها. `s` الحالة الحية، و`ms` ومعها أشهر الموظف المحفوظة. */
export function horseListFigures(s: State, ms: State, h: Row, month: string, today: string) {
  const finance = withMonthBalance(horseFinance(ms, h, month), ms, h, month, today), stableOwned = isPrivateHorse(h);
  const statement = stableOwned ? null : horseStatement(s, h, today);
  return { finance, statement, privateHorse: !!finance.privateHorse, stableOwned, outstanding: finance.outstanding, late: statement?.late || 0, margin: finance.margin, complete: finance.complete };
}
const ALL: readonly HorseFilter[] = ["all", "debt", "late", "settled"], MANAGER: readonly HorseFilter[] = ["loss", "incomplete"];
/** المتأخر عليه مبلغ دائمًا، ولو كان المتبقي حتى نهاية شهر سابق معروض صفرًا: فلا يُعدّ خيل عليه متأخر في «تم السداد». */
const owes = (f: HorseFigures) => f.outstanding > 0 || (!f.stableOwned && f.late > 0);

export function matchesHorseFilter(f: HorseFigures, filter: string, manager: boolean): boolean {
  switch (filter) {
    case "debt": return owes(f);
    case "late": return !f.stableOwned && f.late > 0;
    case "settled": return !f.stableOwned && !owes(f);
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
