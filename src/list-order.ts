// إسطبلي: ترتيب القوائم وصيغ الأعداد في النصوص (منطق خالص).
import { displayNumber } from "./format";
import type { Row } from "../functions/src/domain";

/** الأحدث أولاً بتاريخ الإنشاء (المعرّفات عشوائية فلا يصلح ترتيبها). */
export function newestFirst<T extends { [key: string]: any }>(rows: readonly T[]): T[] {
  return rows.slice().sort((x, y) => String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
}
/** عدد مع اسمه بصيغة المفرد والمثنى والجمع: «طلب ينتظر»، «طلبان ينتظران»، «3 طلبات تنتظر». */
export function countText(n: number, one: string, two: string, many: string, overTen = many) {
  return n === 1 ? one : n === 2 ? two : `${displayNumber(n)} ${n % 100 > 10 ? overTen : many}`;
}

/** إسطبلي (D-127): «حجوزاتي»: الملغي والمرفوض تحت بقية الحجوزات، وكل قسم بالأحدث موعدًا أولًا. */
export function ownBookingsOrder(bookings: Row[]): Row[] {
  const ended = (b: Row) => Number(["cancelled", "late_cancelled", "rejected"].includes(String(b.status)));
  return [...bookings].sort((a, b) => ended(a) - ended(b) || `${b.date}${b.time}`.localeCompare(`${a.date}${a.time}`));
}

const OPEN_REQUEST = ["pending", "reviewing", "awaiting_owner_approval"];
/** إسطبلي (العطل 33، D-131): «الطلبات» و«طلباتي»: ما ينتظر قرارًا فوق المنتهي أيًّا كان نوعه (إيواء، خدمة، موعد دفع)، وكل قسم بالأحدث أولًا. */
export const requestsOrder = (requests: Row[]): Row[] => {
  const waiting = (r: Row) => OPEN_REQUEST.includes(String(r.status));
  return [...newestFirst(requests.filter(waiting)), ...newestFirst(requests.filter((r) => !waiting(r)))];
};
