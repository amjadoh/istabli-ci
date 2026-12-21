import { t } from "./i18n";
// إسطبلي: اسم كل عملية في «سجل العمليات» (منطق خالص، ومختبَر أن لكل أمر اسماً).
import { TERMS } from "./terms";
export function actionLabel(action: string) {
  return (
    (
      {
        "horse.save": t("registerOrUpdateHorse"),
        "owner.save": t("registerOrUpdateOwner"),
        "horse.checkout": t("checkHorseOut2"),
        "horse.restore": t("restoreHorse2"),
        "request.create": t("newRegistrationRequest"),
        "member.join": t("memberJoinedByInvitation"),
        "request.review": t("reviewRequest2"),
        "request.accept": t("respondToBoardingOffer"),
        "meal.save": t("updateItem"),
        "meal.delete": t("deleteItem2"),
        "stock.move": t("stockMovement"),
        "stock.purchase": t("paidStockPurchase"),
        "stock.purchase.correct": t("correctPurchase3"),
        "finance.rollover": t("saveFinancialPeriod"),
        "expense.save": t("recordExpense"),
        "expense.pay": TERMS.expensePayment,
        "expense.payment.void": t("cancelExpensePayment"),
        "finance.snapshot": t("saveFinancialReport"),
        "expense.delete": t("deleteExpense2"),
        "income.collect": t("collectBoardingFees"),
        "income.pay": t("recordOwnerPayment"),
        "income.correct": t("correctOwnerPayment"),
        "income.void": t("cancelOwnerPayment"),
        "profile.save": t("updateAccount"),
        "settings.save": t("updateStableDetails"),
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
        "service.performance": t("updateScheduledServiceDelivery"),
        "service.save": t("addOrEditService"),
        "horse.services.save": t("setHorseServices"),
        "service.record": t("recordServiceForHorse"),
        "service.record.cancel": t("cancelRecordedService"),
        "booking.create": t("newBooking"),
        "booking.review": t("reviewBooking"),
        "booking.cancel": t("cancelBooking2"),
        "booking.move": t("rescheduleBooking"),
        "booking.attendance": t("recordAttendance"),
        "visitor.payment": t("visitorPayment"),
        "visitor.payment.void": t("cancelVisitorPayment"),
        "finance.setup": t("initializeAccounts"),
        "feeding.skip": t("skipAFeedingDay"),
        "stock.reconcile": t("countStock"),
        "stock.value": t("valueStock"),
      } as Record<string, string>
    )[action] || t("updateRecord")
  );
}
