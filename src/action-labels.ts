import { t } from "./i18n";
// إسطبلي: اسم كل عملية في «سجل العمليات» (منطق خالص، ومختبَر أن لكل أمر اسماً).
import { TERMS } from "./terms";
import type { Row } from "../functions/src/domain";
import { displayAmount, displayDate } from "./format";
/** إسطبلي (D-127): الخيل أو الزائر، والخدمة، والمبلغ في سطر السجل. سجل قبل القرار بلا تفاصيل: سطر فاضي. */
export const activityDetailText = (l: Row) => [l.horseName, l.personName, l.serviceName, l.itemName, l.day ? displayDate(l.day) : "", l.amount === undefined ? "" : displayAmount(l.amount) + " " + t("currency")].filter(Boolean).join(" · ");
/** إسطبلي (العطل 48): المراجعة والرد بنتيجتهما («قبول طلب الحجز»، «رفض طلب الإيواء»)، لا «مراجعة» وحدها. سجل قبله بلا نتيجة يبقى باسمه. */
const OUTCOME_LABELS: Record<string, string> = {
  // إسطبلي (العطل 86): «لم يحضر» كان يُكتب «تسجيل حضور حجز».
  "booking.attendance:absent": t("noShowConfirmTitle"),
  "booking.fee.waive:cancelled": t("undoAttendanceTitle"),
  "booking.review:accepted": t("logBookingConfirmed"), "booking.review:declined": t("logBookingDeclined"),
  "request.review:offered": t("logBoardingOffered"), "request.review:revised": t("logBoardingRevised"), "request.review:declined": t("logBoardingDeclined"),
  "request.accept:accepted": t("logOfferAccepted"), "request.accept:declined": t("logOfferDeclined"),
  "service.add.review:accepted": t("logServiceApproved"), "service.add.review:offered": t("logServiceOffered"), "service.add.review:declined": t("logServiceDeclined"),
  "service.add.respond:accepted": t("logServiceOfferAccepted"), "service.add.respond:declined": t("logServiceOfferDeclined"),
  "expense.delete:cancelled": t("logExpenseCancelled"),
  "timing.change.review:accepted": t("logTimingApproved"), "timing.change.review:declined": t("logTimingDeclined"),
};
/** إسطبلي (الجولة الخامسة، البند 23): حفظ خيل غيّر مالكه يظهر «نقل ملكية خيل». */
export const activityLabel = (l: Row) => l.ownerTransferred ? t("logOwnerTransfer") : OUTCOME_LABELS[`${l.action}:${l.outcome}`] || actionLabel(l.action);
export function actionLabel(action: string) {
  return (
    (
      {
        "horse.save": t("registerOrUpdateHorse"),
        "owner.save": t("registerOrUpdateOwner"),
        "horse.checkout": t("checkHorseOut2"),
        "horse.restore": t("restoreHorse2"),
        "horse.photo": t("logHorsePhoto"),
        "request.create": t("newRegistrationRequest"),
        "member.join": t("memberJoinedByInvitation"),
        "request.review": t("reviewRequest2"),
        "request.accept": t("respondToBoardingOffer"),
        "request.withdraw": t("withdrawRequestAction"),
        "meal.save": t("updateItem"),
        "meal.delete": t("deleteItem2"),
        "stock.move": t("stockMovement"),
        "stock.purchase": t("paidStockPurchase"),
        "stock.purchase.correct": t("correctPurchase3"),
        "finance.rollover": t("saveFinancialPeriod"),
        "switches.save": t("logControlsSet"),
        "expense.save": t("recordExpense"),
        "expense.pay": TERMS.expensePayment,
        "expense.payment.void": t("cancelExpensePayment"),
        "finance.snapshot": t("saveFinancialReport"),
        "finance.reopen": t("reopenClosedMonth"),
        "finance.reclose": t("closeMonthAgain"),
        "expense.delete": t("deleteExpense2"),
        "income.collect": t("collectBoardingFees"),
        "income.pay": t("recordOwnerPayment"),
        "income.correct": t("correctOwnerPayment"),
        "income.void": t("cancelOwnerPayment"),
        "profile.save": t("updateAccount"),
        "settings.save": t("updateStableDetails"),
        "terms.save": t("logTermsSaved"),
        "invite.create": t("logInviteCreated"),
        "invite.revoke": t("logInviteCancelled"),
        "message.send": t("logMessageSent"),
        // إسطبلي (العطل 48): الشعار والصفحة العامة وقرار إدارة المنصة عليها.
        "logo.save": t("logLogoSaved"),
        "logo.remove": t("logLogoRemoved"),
        "page.publish": t("logPagePublished"),
        "page.submit": t("logPageSubmitted"),
        "page.withdraw": t("logPageWithdrawn"),
        "page.approved": t("logPageApproved"),
        "page.rejected": t("logPageRejected"),
        "page.hidden": t("logPageHidden"),
        "member.create": t("registerMember"),
        "member.update": t("changeMembershipType2"),
        "member.disable": t("disableMember2"),
        "member.enable": t("enableMember2"),
        "member.delete": t("removeMember2"),
        // إسطبلي: الحجوزات والخدمات ودفعات الزوار والانضمام كانت تظهر «تحديث سجل».
        "member.leave": t("memberLeftStable"),
        "member.visit": t("visitorJoinedFromPublicPage"),
        "service.add.request": t("requestAnAdditionalService"),
        "service.add.review": t("reviewAdditionalServiceRequest"),
        "service.add.respond": t("respondToServiceOffer"),
        // إسطبلي (الجولة ٢٩، ق-4)
        "timing.change.request": t("timingChangeRequest"),
        "timing.change.cancel": t("timingChangeCancelAction"),
        "timing.change.review": t("timingChangeReviewAction"),
        "service.performance": t("updateScheduledServiceDelivery"),
        "service.save": t("addOrEditService"),
        "horse.services.save": t("setHorseServices"),
        "horse.service.pause": t("pauseServiceAction"),
        "horse.service.resume": t("resumeServiceAction"),
        "service.record": t("recordServiceForHorse"),
        "service.record.cancel": t("cancelRecordedService"),
        "booking.create": t("newBooking"),
        "booking.review": t("reviewBooking"),
        "booking.cancel": t("cancelBooking2"),
        "booking.move": t("rescheduleBooking"),
        "booking.attendance": t("recordAttendance"),
        // إسطبلي (الجولة ٣٢، C-01، الصف 189): «إلغاء رسوم عدم الحضور».
        "booking.fee.waive": t("waiveFeeTitle"),
        "visitor.payment": t("visitorPayment"),
        "visitor.payment.void": t("cancelVisitorPayment"),
        "finance.setup": t("initializeAccounts"),
        "stable.setup": t("stableSetupTitle"),
        "feeding.skip": t("skipAFeedingDay"),
        "stock.reconcile": t("countStock"),
        "stock.value": t("valueStock"),
      } as Record<string, string>
    )[action] || t("updateRecord")
  );
}
