// إسطبلي (س6 من تجربة السامسونج، D-125، ٢٢ ديسمبر ٢٠٢٦): الزائر لا يغادر الإسطبل وعليه رسوم غير مسددة، أو له حجز معلّق أو مؤكد لم يحن موعده.
// دالة خالصة؛ الخادم (manageMember: leave) يقرأ حساب الزائر وحجوزاته في معاملة المغادرة نفسها.
import type { Row } from "./domain";
import { amountText } from "./amount-text";
import { OPEN_BOOKING, slotStart, visitorBalance } from "./services";

export const VISITOR_LEAVE_BOOKING = "لديك حجز قادم في هذا الإسطبل. ألغِه من «حجوزاتي» أولًا، ثم غادر الإسطبل.";
export const visitorLeaveFees = (amount: number) => `عليك رسوم غير مسددة في هذا الإسطبل (${amountText(amount)} ر.س). سدّدها أولًا، ثم غادر الإسطبل.`;
export const visitorLeaveBoth = (amount: number) => `عليك رسوم غير مسددة (${amountText(amount)} ر.س) ولديك حجز قادم في هذا الإسطبل. سدّد الرسوم وألغِ الحجز أولًا، ثم غادر الإسطبل.`;
/** سبب منع المغادرة، أو "". */
export function visitorLeaveProblem(account: Row | undefined, bookings: Row[], now: number) {
  const due = visitorBalance(account).balance;
  const booked = bookings.some((b) => OPEN_BOOKING.includes(b.status) && slotStart(b.date, b.time) > now);
  return due > 0 ? booked ? visitorLeaveBoth(due) : visitorLeaveFees(due) : booked ? VISITOR_LEAVE_BOOKING : "";
}
