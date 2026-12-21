import { countForm } from "./i18n";
import { t } from "./i18n";
import type { AccountItem } from "../functions/src/accounts";
import { endOfMonth, horseAccount } from "../functions/src/accounts";
import { money, type Row, type State } from "../functions/src/domain";
import { isPrivateHorse } from "../functions/src/services";
import { groupDues, upcomingDues } from "../functions/src/upcoming-dues";
import { openingItemName } from "./item-names";

export function splitStatement(items: AccountItem[], horse: Row, day: string) {
  let late = 0, dueToday = 0;
  type Part = {name: string; amount: number; count: number; unit: string};
  const parts = {
    boarding: new Map<string, Part>(), service: new Map<string, Part>(),
    expense: new Map<string, Part>(), fee: new Map<string, Part>(),
    // إسطبلي (الجولة ٢٧): «رصيد سابق» مكوّن مستقل في المستحق (لا يُدمج بالإيواء).
    opening: new Map<string, Part>(),
  };
  const charges = new Map<string, Row>((horse.serviceCharges || []).map((c: Row) => ["service_charge_" + c.id, c]));
  for (const item of items) {
    if (!item.remaining || item.dueDate > day) continue;
    const cents = Math.round(item.remaining * 100);
    if (item.dueDate < day) late += cents;
    else dueToday += cents;
    const charge = charges.get(item.id);
    // إسطبلي (الجولة ٣٢، A-20): سطر المبلغ «رسوم الإيواء» (القاموس)، لا «إيواء» اسم نوع الخيل.
    const name = item.kind === "boarding" ? t("boardingFees") : item.kind === "opening" ? openingItemName(item) : charge?.name ||
      (item.kind === "service" ? item.name.replace(/ \d{4}-\d{2}$/, "") : item.name);
    const fee = charge && /^booking_(no_show|late_cancel)_/.test(charge.id);
    const components = parts[fee ? "fee" : item.kind];
    const count = charge && !fee ? Number(charge.quantity || 1) : 0;
    const unitKey = charge?.unit === "day" ? "days" : "times2";
    const unit = t(unitKey);
    const key = JSON.stringify([item.kind, item.serviceId, !!charge, name, !!count, unit]);
    const part = components.get(key) || {name, amount: 0, count: 0, unit};
    part.amount = money(part.amount + item.remaining);
    part.count += count;
    part.unit = countForm(unitKey, part.count);
    components.set(key, part);
  }
  return {
    late: late / 100, dueToday: dueToday / 100, due: (late + dueToday) / 100,
    upcoming: upcomingDues(items, day), components: Object.values(parts).flatMap(group => [...group.values()]),
  };
}

export function horseStatement(state: State, horse: Row, day: string, account = horseAccount(state, horse, day)) {
  const split = splitStatement(account.items, horse, day);
  let upcoming = split.upcoming;
  // حساب اليوم يبقى على أفق الكشف. نمد أفق القراءة فقط لمعرفة أول موعد قادم بكامل بنوده.
  if (!upcoming.length || upcoming[0].date > endOfMonth(day)) {
    const start = new Date(day.slice(0,7) + "-01T12:00:00Z");
    for (let months = 1; months <= 1200; months = Math.min(months * 2, 1200)) {
      const horizon = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0)).toISOString().slice(0,10);
      const projected = horseAccount(state, horse, day, horizon);
      const projectedDues = upcomingDues(projected.items, day);
      const next = projectedDues[0];
      // نكمل بنود أول موعد فقط، ونحتفظ بباقي المواعيد المسجلة في الكشف الأصلي.
      upcoming = next ? [next, ...split.upcoming.filter(due => due.date > next.date)] : [];
      if ((next && next.date <= horizon) || horse.status === "archived" || months === 1200) break;
      if (!next && !projected.items.some(x => x.dueDate > day && x.amount > 0) && (!horse.dueDate || horse.dueDate <= horizon) &&
          !horse.services?.some((s: Row) => s.history?.some((p: Row) => p.month > horizon.slice(0,7)))) break;
    }
  }
  return { horse, ...split, upcoming, balance: account.outstanding, credit: account.credit };
}

export type HorseStatement = ReturnType<typeof horseStatement>;
/** إسطبلي (الجولة ٢٧، إصلاح البند ٣): «المتبقي على الخيل» في قائمة الملاك = المتأخر + المستحق اليوم على خيل المالك، كالكشف و«المتبقي على الملاك». القادم لا يدخل. */
export function ownerOutstanding(state: State, ownerId: string, day: string) {
  let due = 0, late = 0;
  for (const h of state.horses.filter(h => h.ownerId === ownerId)) {
    const split = splitStatement(horseAccount(state, h, day).items, h, day);
    due += Math.round(split.due * 100); late += Math.round(split.late * 100);
  }
  return { due: due / 100, late: late / 100 };
}
export function collectionStatements(state: State, day: string) {
  return state.horses.filter(h => !isPrivateHorse(h)).map(h => horseStatement(state,h,day))
    .filter(row => row.horse.status !== "archived" || row.balance > 0 || row.credit > 0);
}
export function ownerTotals(rows: HorseStatement[]) {
  // إسطبلي (الجولة ٢٩): «مستحق اليوم» في مجموع بطاقة مالك الخيل، كما في بطاقة كل خيل.
  return { due: money(rows.reduce((n,r) => n+r.due,0)), late: money(rows.reduce((n,r) => n+r.late,0)),
    dueToday: money(rows.reduce((n,r) => n+r.dueToday,0)), upcoming: groupDues(rows.flatMap(row => row.upcoming)) };
}
