import { t } from "./i18n";
// إسطبلي: نماذج جاهزة لشروط الإسطبل يعدّلها صاحبه قبل الحفظ. الصياغة على بحث في الأنظمة السعودية (2026-11-19):
// - الموافقة الإلكترونية صحيحة (نظام التعاملات الإلكترونية)، لكن الشرط الجائر في عقد الإذعان قد تعدّله المحكمة.
// - عند عدم السداد: للإسطبل حق حبس الخيل حتى يستوفي حقه، والبيع لا يكون إلا بإذن الجهة القضائية (نظام المعاملات المدنية).
//   لذلك لا يقول النموذج «يتصرف الإسطبل في الخيل»، بل: إشعار ← مهلة ← حبس ← الجهة القضائية المختصة.
// هذه نماذج استرشادية وليست استشارة قانونية؛ يُنصح صاحب الإسطبل بمراجعة محامٍ.
// إسطبلي (العطل 55): موعد الاستحقاق من «جهّز إسطبلك» (كان «أول كل شهر» مهما كان إعداد الإسطبل).
const DUE = { start: "termsDueStart", end: "termsDueEnd", owner_choice: "termsDueOwnerChoice", "": "termsDueUnset" } as const;
export const termsTemplate = (kind: "boarding" | "visit", dueTiming: keyof typeof DUE = "") => kind === "visit"
  ? t("label1AppointmentArriveTenMinutesBeforeThe") : t("label1FeesMonthlyBoardingFeesAreDue", { due: t(DUE[dueTiming]) });
