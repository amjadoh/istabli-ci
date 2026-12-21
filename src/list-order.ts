// إسطبلي: ترتيب القوائم وصيغ الأعداد في النصوص (منطق خالص).
import { displayNumber } from "./format";

/** الأحدث أولاً بتاريخ الإنشاء (المعرّفات عشوائية فلا يصلح ترتيبها). */
export function newestFirst<T extends { [key: string]: any }>(rows: readonly T[]): T[] {
  return rows.slice().sort((x, y) => String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
}
/** عدد مع اسمه بصيغة المفرد والمثنى والجمع: «طلب ينتظر»، «طلبان ينتظران»، «3 طلبات تنتظر». */
export function countText(n: number, one: string, two: string, many: string) {
  return n === 1 ? one : n === 2 ? two : `${displayNumber(n)} ${many}`;
}
