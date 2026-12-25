// المجموعات التي يقرؤها كل أمر من أوامر operate داخل معاملته (كلها تحت مسار الإسطبل المطلوب).
// القائمة مغلقة: أي أمر ليس هنا يُرفض. اختبار العزل بين الإسطبلات يمر على كل مفاتيحها.
import type { Collection } from "./domain";
export const needs: Record<string, Collection[]> = {
  "service.add.request":["horses","services","registrationRequests"],
  "service.add.review":["services","registrationRequests"],
  "service.add.respond":["services","registrationRequests"],
  // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع»: الطلب يقرأ موعد الإسطبل، والموافقة تغيّر مواعيد كشف الخيل.
  // إسطبلي (D-127): سحب الطلب لا يحتاج إلا الطلب نفسه.
  "request.withdraw":["registrationRequests"],
  "timing.change.request":["horses","registrationRequests","settings"],
  "timing.change.cancel":["registrationRequests"],
  "timing.change.review":["horses","registrationRequests","settings"],
  "owner.save": ["owners", "horses"],
  // إسطبلي: الزائر المقبول طلبه يحصل على سجل مالك؛ تُقرأ سجلات الملاك كي لا يتكرر.
  "request.accept": ["registrationRequests", "horses", "owners"],
  // إسطبلي (الجولة ٢٩، مراجعة ن-4): حفظ الخيل وإخراجه يغلقان «طلب تغيير موعد الدفع» المفتوح إن لم يعد له محل.
  "horse.save": [
    "horses",
    "owners",
    "users",
    "mealTypes",
    "income",
    "expenses",
    "registrationRequests",
    // إسطبلي (الجولة ٣١، الإصلاح التاسع): قفل المالك للموظف يقرأ الحجوزات المؤكدة برسوم على الخيل.
    "bookings",
    // إسطبلي (T-091): نقل الملكية يلغي الطلبات المعلّقة للمالك القديم ويُنقص عدادات مواعيدها.
    "bookingSlots",
  ],
  // إسطبلي (الجولة ٣٢، N-08): الإخراج يلغي حجوزات الخيل المؤكدة بعد تاريخ الخروج ويُنقص عدادات مواعيدها.
  "horse.checkout": ["horses", "registrationRequests", "bookings", "bookingSlots"],
  "horse.restore": ["horses"],
  "horse.photo": ["horses"],
  "meal.save": ["mealTypes"],
  "meal.delete": ["mealTypes", "horses"],
  "stock.move": ["mealTypes"],
  "stock.purchase": ["mealTypes"],
  "stock.purchase.correct": ["mealTypes", "inventoryTransactions", "expenses", "expensePayments"],
  "stock.reconcile": ["mealTypes", "horses", "inventoryTransactions"],
  "stock.value": ["mealTypes", "horses", "inventoryTransactions"],
  "feeding.skip": ["horses", "mealTypes", "inventoryTransactions"],
  "expense.save": ["expenses", "horses", "mealTypes", "expensePayments"],
  "expense.delete": ["expenses", "expensePayments"],
  "expense.pay": ["expenses", "expensePayments"],
  "expense.payment.void": ["expensePayments"],
  "finance.snapshot": [
    "horses",
    "expenses",
    "mealTypes",
    "income",
    "expensePayments",
    "financialReports", "visitorAccounts",
  ],
  // إسطبلي (D-011): فتح شهر مقفل للتعديل وإقفاله من جديد، والتقرير المحفوظ يتحدّث مع الإقفال.
  "finance.reopen": ["financialReports"],
  "finance.reclose": ["horses", "expenses", "mealTypes", "income", "expensePayments", "financialReports", "visitorAccounts"],
  "income.collect": ["horses", "expenses", "income"],
  "income.pay": ["horses", "expenses", "income"],
  "income.correct": ["horses", "expenses", "income"],
  "income.void": ["horses", "expenses", "income"],
  // إسطبلي: عضوية صاحب الأمر وحدها تكفي (تُقرأ قبل كل أمر)؛ لا تُقرأ عضويات الإسطبل كله.
  "profile.save": [],
  // إسطبلي: تغيير اسم الإسطبل يُحدَّث معه فهرس عضويات كل الأعضاء، فتُقرأ عضوياتهم في نفس المعاملة.
  "settings.save": ["settings", "users"],
  // إسطبلي (المرحلة ٣): حد الطلبات المفتوحة للزائر يُحسب من طلبات الإسطبل نفسها في نفس المعاملة.
  // إسطبلي (الجولة ٢٧): موعد استحقاق رسوم الإيواء من تجهيز الإسطبل (settings) يُقرأ في الطلب والعرض.
  "request.create": ["services", "registrationRequests", "owners", "settings"],
  "request.review": ["registrationRequests", "services", "settings"],
  // إسطبلي (الجولة ٢٧): «جهّز إسطبلك». الدفعات تُقرأ كي لا تبدأ الحسابات بعد دفعة مسجلة.
  // إسطبلي (مراجعة الجولة ٢٧): والأشهر المقفلة كي لا تبدأ الحسابات بعد شهر مقفل فيسقط تقريره المحفوظ.
  // إسطبلي (الجولة ٢٧، إصلاح البندين ١ و٩): والخيل كي لا يسقط شهر إيواء محسوب، ودفعات الزوار كي لا تختفي دفعة مسجلة.
  // والمصروفات كي لا يسقط مصروف على مالك خيل تاريخه قبل البداية الجديدة (D-134).
  "stable.setup": ["settings", "income", "expenses", "expensePayments", "financialPeriods", "horses", "visitorAccounts", "registrationRequests"],
  // إسطبلي: إيقاف خدمة حجز يلغي حجوزاتها القادمة ويُنقص عدادات مواعيدها في نفس المعاملة.
  "service.save": ["services", "bookings", "bookingSlots", "horses"],
  "horse.services.save": ["services"],
  // إسطبلي (الجولة ٣٠، م٧-١): «إيقاف مؤقت» لخدمة شهرية على خيل، وإنهاؤه. يقرأ كشف الخيل (الدفعات) فهو في الأوامر المالية.
  "horse.service.pause": ["horses"],
  "horse.service.resume": ["horses"],
  "service.record": ["services"],
  "service.record.cancel": [],
  "booking.create": ["services", "bookings", "bookingSlots", "visitorAccounts", "horses"],
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١): التأكيد يقرأ الخيل (طلب مالك سابق لا يُؤكَّد).
  "booking.review": ["bookings", "bookingSlots", "horses"],
  // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع٢): الإلغاء وتغيير الموعد يقرآن الخيل (مالك سابق لا يعمل على حجز خيل نُقل).
  "booking.cancel": ["bookings", "bookingSlots", "visitorAccounts", "horses"],
  "booking.move": ["services", "bookings", "bookingSlots", "visitorAccounts", "horses"],
  "booking.attendance": ["bookings", "visitorAccounts"],
  // إسطبلي (الجولة ٣٢، C-01): «إلغاء رسوم عدم الحضور»: حساب الزائر أو كشف الخيل (مالي: يقرأ الأشهر المقفلة والدفعات).
  "booking.fee.waive": ["bookings", "bookingSlots", "visitorAccounts", "horses"],
  "visitor.payment": ["visitorAccounts","financialPeriods","settings"],
  "visitor.payment.void": ["visitorAccounts","financialPeriods"],
};
// Financial mutations and rollover must see one transactional basis.
for (const action of [
  "finance.setup",
  "finance.freeze-history",
  "expense.start",
  "expense.salary.settle-history",
  "stock.purchase",
  "stock.purchase.correct",
  "stock.reconcile",
  "stock.value",
  "feeding.skip",
  "finance.rollover",
  "finance.snapshot",
  "finance.reopen",
  "finance.reclose",
  "horse.save",
  "horse.checkout",
  "horse.restore",
  "request.accept",
  "meal.save",
  "meal.delete",
  "expense.save",
  "expense.delete",
  "expense.pay",
  "expense.payment.void",
  "income.pay",
  "income.correct",
  "income.void",
  "income.collect",
  "service.performance", "service.add.review", "service.add.respond",
  "timing.change.review",
  "horse.services.save",
  "horse.service.pause",
  "horse.service.resume",
  "service.record",
  "service.record.cancel",
  "booking.cancel",
  "booking.attendance",
  "booking.fee.waive",
])
  needs[action] = [
    ...new Set([
      ...(needs[action] || []),
      "horses",
      "mealTypes",
      "expenses",
      "income",
      "expensePayments",
      "financialPeriods",
      "visitorAccounts",
      "inventoryTransactions",
      "settings",
    ]),
  ] as Collection[];
needs["stock.move"] = ["horses", "mealTypes", "inventoryTransactions"];
// إسطبلي (T-091): فترات الملاك السابقين في مجموعة مستقلة؛ كل أمر يقرأ الخيل يقرؤها معه (كشف الخيل يُقسم بها).
for (const action of Object.keys(needs)) if (needs[action].includes("horses") && !needs[action].includes("ownerPeriods")) needs[action] = [...needs[action], "ownerPeriods"];
