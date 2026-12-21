// ملاحظات الإصدار: سجل إصدارات الأثيل لا ينتقل إلى إسطبلي. يُكتب هنا ما يجد في إسطبلي عند كل إصدار.
// رقم الإصدار يطابق package.json (version و nativeVersionCode): تعتمد عليه فحوص الواجهة وتطبيق أندرويد،
// ويفحص التطابق tests/update-manifest.test.ts. أول قسم هو ما يُكتب في وصف تحديث أندرويد (scripts/app-update-manifest.mjs).
export const RELEASE_VERSION = "0.3.3";
export const RELEASE_VERSION_CODE = 6;
export const RELEASE_NOTES = [
  {
    title: "إصلاحات من التجارب",
    items: [
      "تطبيق أندرويد لا يعرض تلميح «افتح الرابط في Safari أو Chrome» داخل نفسه",
      "رسالة واضحة لمن غادر الإسطبل بنفسه بدل رسالة خطأ عامة",
      "التحقق من صلاحية مشرف المنصة لا يظهر خطأً لبقية المستخدمين عند الدخول",
    ],
  },
  {
    title: "الدخول بالبريد وكلمة المرور",
    items: [
      "تسجيل الدخول بالبريد الإلكتروني وكلمة المرور بجانب حساب Google: إنشاء حساب، تأكيد البريد، واستعادة كلمة المرور",
      "شروط الإيواء تظهر في نموذج طلب تسجيل الخيل عند معاينة التطبيق كمالك أو زائر",
      "حقل «شهر الحساب» يظهر كاملًا على الجوال",
    ],
  },
  {
    title: "الدخول بالبصمة والشهر الكامل",
    items: [
      "الدخول بالبصمة في تطبيق أندرويد: بعد انتهاء مدة الدخول أو تسجيل الخروج تدخل ببصمتك دون اختيار الحساب من جديد",
      "الحسابات على الشهر الكامل من أوله إلى آخره: فترة الشراء واحتياج التغذية وتسوية الرواتب (لا ارتباط بيوم 27)",
      "رسائل أوضح عند التحقق من تحديث التطبيق",
      "تسجيل الدخول بحساب Google في تطبيق أندرويد يجرّب طريقة ثانية تلقائيًا إن تعطلت الأولى",
    ],
  },
  {
    title: "تطبيق أندرويد مستقل",
    items: [
      "تطبيق أندرويد كامل يعمل بنفسه، وتسجيل الدخول بحساب Google من داخله",
      "تحديث التطبيق من صفحة «بيانات حسابي والإعدادات»: تحقّق من التحديث ثم نزّله وثبّته",
    ],
  },
  {
    title: "أول نسخة من إسطبلي",
    items: [
      "إدارة الإسطبل كاملة: الخيل والملاك والإيواء والتغذية والمخزون والمصاريف والتحصيل",
      "الخدمات والحجوزات للملاك والزوار، وجولة تعريفية لكل نوع مستخدم",
      "الهوية الجديدة: ختم الشمع الفحمي",
    ],
  },
];
const key = "stables.release.read." + RELEASE_VERSION;
type Store = Pick<Storage, "getItem" | "setItem">;
let readInSession = false;
export function needsReleaseNotes(store: Store) {
  try {
    return !readInSession && store.getItem(key) !== "yes";
  } catch {
    return !readInSession;
  }
}
export function markReleaseNotesRead(store: Store) {
  readInSession = true;
  try {
    store.setItem(key, "yes");
  } catch {
    /* Retain dismissal in this session if device storage is unavailable. */
  }
}
