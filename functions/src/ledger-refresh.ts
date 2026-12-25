type Marker = {revision?:string|number; incomeRevision?:string; costsRevision?:string};
export type LedgerPart = "income" | "costs" | "all";

// إسطبلي (T-132 ب): `currentMonth` الشهر الحالي: وثيقة شهر قبله (فتح، إقفال، تعديل مبلغه وحده) تغيّر ما يراه الموظف في المصروفات، ولو لم يتغير مصروف.
export function ledgerMarker(keys:string[],revision:string,currentMonth="") {
  const income = keys.some(key=>key.startsWith("income/"));
  const costs = keys.some(key=>key.startsWith("expenses/") || key.startsWith("expensePayments/") ||
    key.startsWith("financialPeriods/") && key.slice("financialPeriods/".length) < currentMonth);
  if (income || costs) return {revision,...(income && {incomeRevision:revision}),...(costs && {costsRevision:revision})};
}

// Sample resets set both group revisions. Old app versions only supplied the revision of the full ledger.
export function ledgerChanges(previous:Marker|undefined,current:Marker):LedgerPart|null {
  if (!previous) return "all";
  const grouped = (marker:Marker) => marker.incomeRevision !== undefined || marker.costsRevision !== undefined;
  if (!grouped(previous) || !grouped(current))
    return grouped(previous) === grouped(current) && previous.revision === current.revision ? null : "all";
  const income = previous.incomeRevision !== current.incomeRevision;
  const costs = previous.costsRevision !== current.costsRevision;
  if (income && costs) return "all";
  return income ? "income" : costs ? "costs" : null;
}
