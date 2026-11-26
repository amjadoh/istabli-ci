// إسطبلي: اسم كل عملية في «سجل العمليات» (منطق خالص، ومختبَر أن لكل أمر اسماً).
import { TERMS } from "./terms";
export function actionLabel(action: string) {
  return (
    (
      {
        "horse.save": "تسجيل أو تحديث خيل",
        "owner.save": "تسجيل أو تحديث مالك",
        "horse.checkout": "إخراج خيل",
        "horse.restore": "استعادة خيل",
        "request.create": "طلب تسجيل جديد",
        "member.join": "انضمام عضو برابط دعوة",
        "request.review": "مراجعة طلب",
        "request.accept": "اعتماد وتسجيل الخيل",
        "meal.save": "تحديث صنف",
        "meal.delete": "حذف صنف",
        "stock.move": "حركة مخزون",
        "stock.purchase": "شراء مخزون مدفوع",
        "stock.purchase.correct": "تصحيح عملية شراء",
        "finance.rollover": "حفظ الفترة المالية",
        "expense.save": "تسجيل مصروف",
        "expense.pay": TERMS.expensePayment,
        "expense.payment.void": "إلغاء سداد مصروف",
        "finance.snapshot": "حفظ التقرير المالي",
        "expense.delete": "حذف مصروف",
        "income.collect": "تحصيل رسوم الإيواء",
        "income.pay": "تسجيل دفعة من المالك",
        "income.correct": "تصحيح دفعة من المالك",
        "income.void": "إلغاء دفعة من المالك",
        "profile.save": "تحديث الحساب",
        "settings.save": "تحديث بيانات الإسطبل",
        "member.create": "تسجيل عضو",
        "member.update": "تحديث صلاحيات عضو",
        "member.disable": "تعطيل عضو",
        "member.enable": "تفعيل عضو",
        "member.delete": "حذف عضو",
        // إسطبلي: الحجوزات والخدمات ودفعات الزوار والانضمام كانت تظهر «تحديث سجل».
        "member.leave": "مغادرة عضو للإسطبل",
        "member.visit": "انضمام زائر من الصفحة العامة",
        "service.save": "إضافة أو تعديل خدمة",
        "horse.services.save": "تحديد خدمات خيل",
        "service.record": "تسجيل خدمة على خيل",
        "service.record.cancel": "إلغاء خدمة مسجلة",
        "booking.create": "حجز جديد",
        "booking.review": "مراجعة حجز",
        "booking.cancel": "إلغاء حجز",
        "booking.move": "تغيير موعد حجز",
        "booking.attendance": "تسجيل حضور حجز",
        "visitor.payment": "دفعة من زائر",
        "visitor.payment.void": "إلغاء دفعة زائر",
        "finance.setup": "تهيئة الحسابات",
        "feeding.skip": "إيقاف تغذية يوم",
        "stock.reconcile": "جرد المخزون",
        "stock.value": "تقييم المخزون",
      } as Record<string, string>
    )[action] || "تحديث سجل"
  );
}
