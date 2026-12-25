// إسطبلي: ترتيب القوائم وصيغ الأعداد في النصوص (منطق خالص).
import { displayNumber } from "./format";
import { OPEN_REQUEST, type Row } from "../functions/src/domain";
import { OPEN_BOOKING, slotStart } from "../functions/src/services";

/** الأحدث أولاً بتاريخ الإنشاء (المعرّفات عشوائية فلا يصلح ترتيبها). */
export function newestFirst<T extends { [key: string]: any }>(rows: readonly T[]): T[] {
  return rows.slice().sort((x, y) => String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
}
/** عدد مع اسمه بصيغة المفرد والمثنى والجمع: «طلب ينتظر»، «طلبان ينتظران»، «3 طلبات تنتظر». */
export function countText(n: number, one: string, two: string, many: string, overTen = many) {
  return n === 1 ? one : n === 2 ? two : `${displayNumber(n)} ${n % 100 > 10 ? overTen : many}`;
}

/** حجز قادم: معلّق أو مؤكد، ولم يحن موعده. */
export const upcomingBooking = (b: Row, now = Date.now()) => OPEN_BOOKING.includes(b.status) && slotStart(b.date, b.time) > now;
/** إسطبلي (D-127): «حجوزاتي»: الملغي والمرفوض تحت بقية الحجوزات. وإسطبلي (C-27): البقية القادم من الأقرب، ثم ما مضى بالأحدث. كان أبعد موعد أولها. */
export function ownBookingsOrder(bookings: Row[], now = Date.now()): Row[] {
  const part = (b: Row) => ["cancelled", "late_cancelled", "rejected"].includes(String(b.status)) ? 2 : upcomingBooking(b, now) ? 0 : 1, when = (b: Row) => `${b.date}${b.time}`;
  return [...bookings].sort((a, b) => part(a) - part(b) || (part(a) ? when(b).localeCompare(when(a)) : when(a).localeCompare(when(b))));
}

/** الطلبات المفتوحة: تنتظر الإسطبل أو تنتظر صاحبها. إسطبلي (A-28): عدد «طلباتك» فوق «خيلي» منها وحدها؛ كان يعدّ المنتهي والمرفوض والمسحوب. */
export const openRequests = (requests: Row[]): Row[] => requests.filter((r) => OPEN_REQUEST.includes(String(r.status)));
/** إسطبلي (العطل 33، D-131): «الطلبات» و«طلباتي»: ما ينتظر قرارًا فوق المنتهي أيًّا كان نوعه (إيواء، خدمة، موعد دفع)، وكل قسم بالأحدث أولًا. */
export const requestsOrder = (requests: Row[]): Row[] => {
  const open = openRequests(requests);
  return [...newestFirst(open), ...newestFirst(requests.filter((r) => !open.includes(r)))];
};
/** إسطبلي (C-29): ما تعرضه الصفحة بهذا الترتيب: كل الطلبات إلا «تغيير موعد الدفع» الذي ألغاه صاحبه. والصفحة تُعدّ فارغة به نفسه؛ كان نصها يعدّ المخفي فتبقى بيضاء. */
export const listedRequests = (requests: Row[]): Row[] => requestsOrder(requests.filter((r) => !(r.requestType === "timing_change" && r.status === "cancelled")));
