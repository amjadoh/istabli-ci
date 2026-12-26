/** الأوامر التي تغيّر رقمًا في الشهر: تقفل المنقضي قبلها، وتجدد لقطة الشهر بعدها، وتقرأ كل مجموعات الحساب. قائمة واحدة لـperiods وoperate-needs (T-132 ب). بلا استيراد: الاثنان يستوردانها. */
export const FINANCIAL_ACTIONS = [
  "stock.purchase", "stock.purchase.correct", "stock.reconcile", "stock.value", "feeding.skip",
  "finance.rollover", "finance.snapshot", "finance.reopen", "finance.reclose",
  "horse.save", "horse.checkout", "horse.restore", "request.accept", "meal.save", "meal.delete",
  "expense.save", "expense.delete", "expense.pay", "expense.payment.void",
  "income.pay", "income.correct", "income.void", "income.collect",
  "service.performance", "service.add.review", "service.add.respond", "timing.change.review",
  "horse.services.save", "horse.service.pause", "horse.service.resume", "service.record", "service.record.cancel",
  "booking.cancel", "booking.attendance", "booking.fee.waive",
] as const;
