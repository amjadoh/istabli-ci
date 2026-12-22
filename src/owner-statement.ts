import { countPhrase } from "./format";
import { t } from "./i18n";
import type { AccountItem } from "../functions/src/accounts";
import { endOfMonth, horseAccount, incurredExpense, ownerViews } from "../functions/src/accounts";
import { transferredAccounts } from "../functions/src/owner-transfer";
import { money, type Row, type State } from "../functions/src/domain";
import { countUnit, isPrivateHorse } from "../functions/src/services";
import { groupDues, upcomingDues } from "../functions/src/upcoming-dues";
import { openingItemName, savedName } from "./item-names";

/** `through`: آخر يوم تنحسب بنوده في المكوّنات و`monthDue` (D-025: بطاقة مالك الخيل لين نهاية الشهر). الافتراضي اليوم (الكشف ولوحة الإدارة). */
export function splitStatement(items: AccountItem[], horse: Row, day: string, through = day, monthCard = through !== day) {
  let late = 0, dueToday = 0, monthDue = 0, incurred = 0;
  type Part = {name: string; amount: number; count: number; quantity: string};
  const parts = {
    boarding: new Map<string, Part>(), service: new Map<string, Part>(),
    expense: new Map<string, Part>(), fee: new Map<string, Part>(),
    // إسطبلي (الجولة ٢٧): «رصيد سابق» مكوّن مستقل في المستحق (لا يُدمج بالإيواء).
    opening: new Map<string, Part>(),
  };
  const charges = new Map<string, Row>((horse.serviceCharges || []).map((c: Row) => ["service_charge_" + c.id, c]));
  for (const item of items) {
    if (!item.remaining) continue;
    const cents = Math.round(item.remaining * 100);
    // إسطبلي (G-06، قرار أمجد ٢١ ديسمبر): مصروف على المالك وقع فعلًا يدخل «مستحق {الشهر}» من يوم وقوعه ولو كان موعد دفع شهره بعد المدى
    // (خيل يدفع أول كل شهر: بيطري 15 نوفمبر موعده 1 ديسمبر). في الكشف «حتى اليوم» يُعرض رقمًا مستقلًا (`incurred`) خارج «المتبقي».
    if (item.dueDate > through) {
      if (!incurredExpense(item, through) || item.incurredAt! > day) continue;
      incurred += cents;
      // `monthCard`: بطاقة «حتى نهاية الشهر» تضمّه إلى «مستحق {الشهر}» حتى في آخر يوم من الشهر (المدى = اليوم)، والكشف «حتى اليوم» لا.
      if (!monthCard) continue;
    }
    if (item.dueDate < day) late += cents;
    else monthDue += cents;
    if (item.dueDate === day) dueToday += cents;
    const charge = charges.get(item.id);
    // إسطبلي (الجولة ٣٢، A-20): سطر المبلغ «رسوم الإيواء» (القاموس)، لا «إيواء» اسم نوع الخيل.
    const name = item.kind === "boarding" ? t("boardingFees") : item.kind === "opening" ? openingItemName(item) : charge ? savedName(charge.name) :
      (item.kind === "service" ? item.name.replace(/ \d{4}-\d{2}$/, "") : item.name);
    const fee = charge && /^booking_(no_show|late_cancel)_/.test(charge.id);
    const components = parts[fee ? "fee" : item.kind];
    const count = charge && !fee ? Number(charge.quantity || 1) : 0;
    const noun = countUnit(charge?.unit);
    const key = JSON.stringify([item.kind, item.serviceId, !!charge, name, !!count, noun]);
    const part = components.get(key) || {name, amount: 0, count: 0, quantity: ""};
    part.amount = money(part.amount + item.remaining);
    part.count += count;
    // إسطبلي (D-127): «3 جلسات»، «11 مرة»، «يومان».
    part.quantity = part.count > 1 ? countPhrase(part.count, noun) : "";
    components.set(key, part);
  }
  return {
    late: late / 100, dueToday: dueToday / 100, due: (late + dueToday) / 100,
    monthDue: monthDue / 100, incurred: incurred / 100,
    upcoming: upcomingDues(items, day), components: Object.values(parts).flatMap(group => [...group.values()]),
  };
}

/** `owner`: مالك سابق بقي عليه مبلغ من الخيل (D-021)، وبدونه المالك الحالي. */
export function horseStatement(state: State, horse: Row, day: string, account?: ReturnType<typeof horseAccount>, owner?: string) {
  account ??= horseAccount(state, horse, day, undefined, owner);
  const split = splitStatement(account.items, horse, day);
  let upcoming = split.upcoming;
  // حساب اليوم يبقى على أفق الكشف. نمد أفق القراءة فقط لمعرفة أول موعد قادم بكامل بنوده.
  if (!upcoming.length || upcoming[0].date > endOfMonth(day)) {
    const start = new Date(day.slice(0,7) + "-01T12:00:00Z");
    for (let months = 1; months <= 1200; months = Math.min(months * 2, 1200)) {
      const horizon = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0)).toISOString().slice(0,10);
      const projected = horseAccount(state, horse, day, horizon, owner);
      const projectedDues = upcomingDues(projected.items, day);
      const next = projectedDues[0];
      // نكمل بنود أول موعد فقط، ونحتفظ بباقي المواعيد المسجلة في الكشف الأصلي.
      upcoming = next ? [next, ...split.upcoming.filter(due => due.date > next.date)] : [];
      if ((next && next.date <= horizon) || horse.status === "archived" || months === 1200) break;
      if (!next && !projected.items.some(x => x.dueDate > day && x.amount > 0 && !incurredExpense(x, day)) && (!horse.dueDate || horse.dueDate <= horizon) &&
          !horse.services?.some((s: Row) => s.history?.some((p: Row) => p.month > horizon.slice(0,7)))) break;
    }
  }
  // إسطبلي (D-025، قرار أمجد ٢١ ديسمبر): بطاقة مالك الخيل «المتبقي حتى نهاية الشهر» = «متأخر» + «مستحق {الشهر}» (موعده من اليوم لين آخر
  // الشهر). مبلغ موعده الشهر الجاي ما يدخل (D2).
  const toMonthEnd = splitStatement(account.items, horse, day, endOfMonth(day), true);
  const monthCard = { late: toMonthEnd.late, due: toMonthEnd.monthDue, total: money(toMonthEnd.late + toMonthEnd.monthDue), components: toMonthEnd.components,
    upcoming: duesAfterMonth(state, horse, day, upcoming, owner) };
  return { horse, ownerName: String(horse.ownerName || ""), previous: false, ...split, upcoming, balance: account.outstanding, credit: account.credit, monthCard };
}

/**
 * إسطبلي (D-025): «القادم» في بطاقة مالك الخيل بعد نهاية الشهر (ما قبله داخل «مستحق {الشهر}»). كان يُقرأ من قادم الكشف وأفقه آخر الشهر،
 * فيختفي «القادم» كلما بقي على الشهر الحالي بند لم يحل موعده. هنا يُمد الأفق لأول موعد بعد نهاية الشهر بكامل بنوده، مثل قادم الكشف.
 */
function duesAfterMonth(state: State, horse: Row, day: string, known: ReturnType<typeof upcomingDues>, owner?: string) {
  const monthEnd = endOfMonth(day), after = known.filter(due => due.date > monthEnd);
  if (after.length || horse.status === "archived") return after;
  const start = new Date(day.slice(0,7) + "-01T12:00:00Z");
  for (let months = 1; ; months = Math.min(months * 2, 1200)) {
    const horizon = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0)).toISOString().slice(0,10);
    const projected = horseAccount(state, horse, day, horizon, owner);
    const next = upcomingDues(projected.items, monthEnd)[0];
    if ((next && next.date <= horizon) || months === 1200) return next ? [next] : [];
    if (!next && !projected.items.some(x => x.dueDate > monthEnd && x.amount > 0 && !incurredExpense(x, monthEnd)) && (!horse.dueDate || horse.dueDate <= horizon) &&
        !horse.services?.some((s: Row) => s.history?.some((p: Row) => p.month > horizon.slice(0,7)))) return [];
  }
}

export type HorseStatement = ReturnType<typeof horseStatement>;
/** إسطبلي (الجولة ٢٧، إصلاح البند ٣): «المتبقي على الخيل» في قائمة الملاك = المتأخر + المستحق اليوم على خيل المالك، كالكشف و«المتبقي على الملاك». القادم لا يدخل.
 *  إسطبلي (الجولة الخامسة، البند 14، D-021): ومعه ما بقي عليه من خيل انتقلت إلى غيره («يبقى على المالك القديم»). */
export function ownerOutstanding(state: State, ownerId: string, day: string) {
  let due = 0, late = 0;
  for (const h of state.horses) for (const view of ownerViews(state, h)) {
    if (!ownerId || view.id !== ownerId) continue;
    const split = splitStatement(horseAccount(state, h, day, undefined, view.key).items, h, day);
    due += Math.round(split.due * 100); late += Math.round(split.late * 100);
  }
  return { due: due / 100, late: late / 100 };
}
export function collectionStatements(state: State, day: string) {
  // إسطبلي (الجولة الخامسة، البند 14): وكشف كل مالك سابق بقي له أو عليه مبلغ من الخيل، سطر باسمه («ملاك متأخرون» في الدفعات المستلمة).
  return state.horses.filter(h => !isPrivateHorse(h)).flatMap(h => ownerViews(state, h).map((view): HorseStatement => view.key
    ? { ...horseStatement(state, h, day, undefined, view.key), ownerName: view.name, previous: true } : horseStatement(state, h, day)))
    .filter(row => (!row.previous && row.horse.status !== "archived") || row.balance > 0 || row.credit > 0);
}
/** إسطبلي (الجولة الخامسة، البند 14): ما بقي على المالك السابق من خيله المنتقلة، من كشفه المحفوظ في سجل نشاطه (لا يقرأ وثيقة الخيل)، لبطاقة رئيسيته
 *  و«المستحقات». خيل رجع إليه لا يدخل: كشفه في الخيل نفسه (transferredAccounts)، فلا يُحسب مرتين. */
export function transferredStatements(state: State, ownerId: string, day: string): HorseStatement[] {
  return transferredAccounts(state, ownerId).filter((x) => Number(x.outstanding) > 0 || Number(x.credit) > 0).map((x) => {
    const items = (x.items || []) as AccountItem[], horse = { id: String(x.id), name: x.horseName } as unknown as Row;
    const split = splitStatement(items, horse, day), month = splitStatement(items, horse, day, endOfMonth(day), true);
    return { horse, ownerName: "", previous: true, ...split, balance: Number(x.outstanding || 0), credit: Number(x.credit || 0),
      monthCard: { late: month.late, due: month.monthDue, total: money(month.late + month.monthDue), components: month.components, upcoming: split.upcoming.filter((due) => due.date > endOfMonth(day)) } };
  });
}
/** إسطبلي (D-025): مجموع بطاقة مالك الخيل لين نهاية الشهر، والقادم بعد نهاية الشهر بس. */
export function ownerMonthTotals(rows: HorseStatement[], day: string) {
  return { total: money(rows.reduce((n, r) => n + r.monthCard.total, 0)), late: money(rows.reduce((n, r) => n + r.monthCard.late, 0)),
    due: money(rows.reduce((n, r) => n + r.monthCard.due, 0)),
    upcoming: groupDues(rows.flatMap((row) => row.monthCard.upcoming)) };
}
export function ownerTotals(rows: HorseStatement[]) {
  // إسطبلي (الجولة ٢٩): «مستحق اليوم» في مجموع بطاقة مالك الخيل، كما في بطاقة كل خيل.
  return { due: money(rows.reduce((n,r) => n+r.due,0)), late: money(rows.reduce((n,r) => n+r.late,0)),
    dueToday: money(rows.reduce((n,r) => n+r.dueToday,0)), incurred: money(rows.reduce((n,r) => n+r.incurred,0)), upcoming: groupDues(rows.flatMap(row => row.upcoming)) };
}

/** إسطبلي (العطل 9 وT-121، ٢٢ ديسمبر): «المتبقي على هذا الخيل حتى نهاية {الشهر}»: رقم واحد لبطاقة الخيل وقائمة الخيل ومعاينة الدفعة وورقة Excel،
 *  من الدالة نفسها التي تحسب رئيسية مالك الخيل (splitStatement، D-025 وD-117): المتأخر + مستحق الشهر، ومنه «مصروفات على المالك» التي وقعت.
 *  كانت البطاقة تضيف خدمات الشهر التي موعدها أول الشهر التالي (2,420 لبرق والرئيسية 1,920). `later`: هذه الخدمات، تُذكر بجانب الرقم ولا تدخل فيه.
 *  شهر مقفل: من بياناته المحفوظة وقت إقفاله، كبقية أرقام البطاقة. */
export function horseMonthBalance(state: State, horse: Row, month: string, today: string, owner?: string) {
  const end = endOfMonth(month + "-01"), day = [today, end].sort()[0];
  const basis = state.financialPeriods.find((p) => p.closed && p.id === month)?.basis;
  const source = basis ? { ...state, ...basis } as State : state;
  const items = isPrivateHorse(horse) ? [] : horseAccount(source, horse, day, end, owner).items;
  return balanceOf(items, horse, day, end);
}
/** المتبقي حتى نهاية الشهر على كل مالك سابق للخيل، باسمه، من المصدر نفسه (شهر مقفل: من لقطته وصاحب الخيل وقتها، ولو حُفظ تقريره قبل حصص الملاك). */
export function previousMonthBalances(state: State, horse: Row, month: string, today: string) {
  const basis = state.financialPeriods.find((p) => p.closed && p.id === month)?.basis;
  const then = (basis?.horses as Row[] | undefined)?.find((h) => h.id === horse.id) || horse;
  return ownerViews(state, then).filter((view) => view.key !== undefined)
    .map((view) => ({ ownerName: view.name, outstanding: horseMonthBalance(state, then, month, today, view.key).total })).filter((x) => x.outstanding > 0);
}
function balanceOf(items: AccountItem[], horse: Row, day: string, end: string) {
  const split = splitStatement(items, horse, day, end, true), total = money(split.late + split.monthDue);
  const inside = items.filter((x) => x.remaining > 0 && (x.dueDate <= end || (incurredExpense(x, end) && x.incurredAt! <= day)));
  const sum = (kinds: AccountItem["kind"][]) => money(inside.filter((x) => kinds.includes(x.kind)).reduce((n, x) => n + x.remaining, 0));
  const after = items.filter((x) => x.remaining > 0 && !inside.includes(x));
  return { total, late: split.late, due: split.monthDue, boarding: sum(["boarding"]), services: sum(["service"]), expenses: sum(["expense"]), opening: sum(["opening"]),
    later: money(after.reduce((n, x) => n + x.remaining, 0)), laterDate: after.map((x) => x.dueDate).sort()[0] || "" };
}
/** أرقام البطاقة والورقة: `outstanding` منها هو «المتبقي حتى نهاية الشهر» أعلاه. */
export const withMonthBalance = <T extends { outstanding: number }>(f: T, state: State, horse: Row, month: string, today: string): T =>
  ({ ...f, outstanding: horseMonthBalance(state, horse, month, today).total });
/** «المتبقي حتى نهاية الشهر» بعد دفعة لم تُحفظ: الكشف نفسه ومعه السند كما سيُحفظ. `payer`: المالك السابق حين يكون هو الدافع. */
export function balanceAfterPayment(state: State, horse: Row, payment: { amount: number; allocations: Row[] | Record<string, unknown>[]; paidAt: string }, today: string, payer?: string) {
  const receipt = { id: "payment-preview", horseId: horse.id, ownerId: payer ?? horse.ownerId, accountVersion: 1, status: "collected", amount: payment.amount,
    allocations: payment.allocations, collectedAt: payment.paidAt } as unknown as Row;
  return horseMonthBalance({ ...state, income: [...state.income, receipt], financialPeriods: [] }, horse, today.slice(0, 7), today, payer).total;
}
