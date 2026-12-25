import type { Row } from "./domain";
export const itemKey = (name: unknown) =>
  String(name || "")
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآ]/g, "ا")
    .replace(/\s+/g, " ")
    .trim();
export function similarItems(items: Row[], name: unknown, except?: string) {
  const target = itemKey(name);
  if (target.length < 3) return [];
  const near = (a: string, b: string) => {
    if (a === b) return true;
    if (Math.abs(a.length - b.length) > 1 || Math.min(a.length, b.length) < 4)
      return false;
    let i = 0,
      j = 0,
      errors = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) {
        i++;
        j++;
        continue;
      }
      if (++errors > 1) return false;
      if (a.length >= b.length) i++;
      if (b.length >= a.length) j++;
    }
    return errors + (i < a.length || j < b.length ? 1 : 0) <= 1;
  };
  return items.filter((m) => m.id !== except && near(itemKey(m.name), target));
}
/** صنف يظهر في القوائم (T-132 ب، P-051): غير مؤرشف. ومؤرشف صُحّح شراؤه فصار له متوفر يرجع يظهر، فلا تختفي كمية ولا قيمة. */
export const listedItem = (m: Row) => !m.archived || Number(m.currentStock || 0) !== 0;
/** صنف مؤرشف بالاسم والوحدة نفسيهما: تسجيله من جديد يعيده هو بمعرّفه وحركاته، فلا يصير صنفان باسم واحد (D-141، الحكم 3). */
export const archivedTwin = (items: Row[], name: unknown, unit: unknown) => items.find((m) => !listedItem(m) && itemKey(m.name) === itemKey(name) && itemKey(m.unit) === itemKey(unit));
/** شراء جديد للصنف أو إضافته لبرنامج تغذية: يرجع صنفًا عاديًا. */
export function relist(m: Row) {
  delete m.archived; delete m.archivedAt; delete m.archivedBy;
}
