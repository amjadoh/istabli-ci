import type { AccountItem } from "../functions/src/accounts";
import { endOfMonth, horseAccount } from "../functions/src/accounts";
import { money, type Row, type State } from "../functions/src/domain";
import { isPrivateHorse } from "../functions/src/services";

type Due = { date: string; amount: number };
export function nearestDue(dues: Due[]): Due | undefined {
  const date = dues.reduce((first, due) => !first || due.date < first ? due.date : first, "");
  if (date) return { date, amount: money(dues.filter(x => x.date === date).reduce((n,x) => n + x.amount, 0)) };
}

export function splitStatement(items: AccountItem[], horse: Row, day: string) {
  let late = 0, dueToday = 0, later = 0;
  const components = new Map<string, {name: string; amount: number; count: number; unit: string}>();
  const charges = new Map<string, Row>((horse.serviceCharges || []).map((c: Row) => ["service_charge_" + c.id, c]));
  for (const item of items) {
    if (!item.remaining) continue;
    const cents = Math.round(item.remaining * 100);
    if (item.dueDate > day) { later += cents; continue; }
    if (item.dueDate < day) late += cents;
    else dueToday += cents;
    const charge = charges.get(item.id);
    const name = item.kind === "boarding" ? "إيواء" : charge?.name ||
      (item.kind === "service" ? item.name.replace(/ \d{4}-\d{2}$/, "") : item.name);
    const count = charge && !/^booking_(no_show|late_cancel)_/.test(charge.id) ? Number(charge.quantity || 1) : 0;
    const unit = charge?.unit === "day" ? "أيام" : "مرات";
    const key = JSON.stringify([item.kind, item.serviceId, !!charge, name, !!count, unit]);
    const part = components.get(key) || {name, amount: 0, count: 0, unit};
    part.amount = money(part.amount + item.remaining);
    part.count += count;
    components.set(key, part);
  }
  return { late: late / 100, dueToday: dueToday / 100, due: (late + dueToday) / 100, later: later / 100, components: [...components.values()] };
}

export function horseStatement(state: State, horse: Row, day: string, account = horseAccount(state, horse, day)) {
  const split = splitStatement(account.items, horse, day);
  const future = (items: AccountItem[]) => nearestDue(items.filter(x => x.remaining && x.dueDate > day)
    .map(x => ({date: x.dueDate, amount: x.remaining})));
  let next = future(account.items);
  // حساب اليوم يبقى على أفق الكشف. نمد أفق القراءة فقط لمعرفة أول موعد قادم بكامل بنوده.
  if (!next || next.date > endOfMonth(day)) {
    const start = new Date(day.slice(0,7) + "-01T12:00:00Z");
    for (let months = 1; months <= 1200; months = Math.min(months * 2, 1200)) {
      const horizon = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months + 1, 0)).toISOString().slice(0,10);
      const projected = horseAccount(state, horse, day, horizon);
      next = future(projected.items);
      if ((next && next.date <= horizon) || horse.status === "archived" || months === 1200) break;
      if (!next && !projected.items.some(x => x.dueDate > day && x.amount > 0) && (!horse.dueDate || horse.dueDate <= horizon) &&
          !horse.services?.some((s: Row) => s.history?.some((p: Row) => p.month > horizon.slice(0,7)))) break;
    }
  }
  return { horse, ...split, next, balance: account.outstanding, credit: account.credit };
}

export type HorseStatement = ReturnType<typeof horseStatement>;
export function collectionStatements(state: State, day: string) {
  return state.horses.filter(h => !isPrivateHorse(h)).map(h => horseStatement(state,h,day))
    .filter(row => row.horse.status !== "archived" || row.balance > 0 || row.credit > 0);
}
export function ownerTotals(rows: HorseStatement[]) {
  return { due: money(rows.reduce((n,r) => n+r.due,0)), late: money(rows.reduce((n,r) => n+r.late,0)),
    next: nearestDue(rows.flatMap(r => r.next ? [r.next] : [])) };
}
