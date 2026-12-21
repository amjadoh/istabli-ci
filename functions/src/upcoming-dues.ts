import { incurredExpense, type AccountItem } from "./accounts";

export type DatedDue = { date: string; amount: number };

export function groupDues(dues: DatedDue[]): DatedDue[] {
  const cents = new Map<string, number>();
  for (const { date, amount } of dues) {
    cents.set(date, (cents.get(date) || 0) + Math.round(amount * 100));
  }
  return [...cents.keys()].sort().map(date => ({ date, amount: cents.get(date)! / 100 }));
}

/** «القادم» بمواعيده. إسطبلي (G-06): مصروف وقع فعلًا ليس «القادم» ولا يُعرض له تاريخ استحقاق؛ مكانه «مستحق {الشهر}». */
export function upcomingDues(items: AccountItem[], day: string) {
  return groupDues(items.filter(item => item.remaining > 0 && item.dueDate > day && !incurredExpense(item, day))
    .map(item => ({ date: item.dueDate, amount: item.remaining })));
}
