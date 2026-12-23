// إسطبلي (الجولة السادسة، D-131): قواعد شاشات الخدمات والحجوزات وطلب الإيواء، بلا React ولا CSS، فتُختبر مباشرة.
import type { Row } from "../functions/src/domain";
import { slotStart } from "../functions/src/services";
import { t } from "./i18n";

/** إسطبلي (العطل 53): وصف موعد في جدول الحجوزات. «متاح» لما يُحجز فعلًا: الموعد لم يفت، والخدمة غير موقوفة، وفيه مكان. "" = الحجوزات أو العدد يكفي. */
export function slotNote(service: Row, day: string, time: string, booked: number, taken: number, now = Date.now()): "" | "available" | "ended" | "slotClosed" {
  if (booked) return "";
  if (slotStart(day, time) <= now) return "ended";
  if (service.active === false) return "slotClosed";
  return taken >= Number(service.capacity) ? "" : "available";
}
/** إسطبلي (العطل 31): ما يُعرض في «تسجيل خدمة حسب عدد المرات» لهذا الخيل: ما يقبله الخادم (service.record). */
export const recordableServices = (catalogue: Row[], horse: Row) => catalogue.filter((x) => x.billing === "per_use" && x.active !== false
  && !((horse.services || []) as Row[]).some((e) => e.serviceId === x.id && e.schedule));
/** إسطبلي (العطلان 46 و65): ما ينقص طلب الإيواء، بأسماء حقوله. الموعد يُطلب حين يختاره مالك الخيل في هذا الإسطبل. */
export const requestMissing = (v: { horseName: string; age: string; timing: string; dueTiming?: string; termsReady: boolean }): string[] => [
  ...(!v.horseName.trim() ? [t("horseName")] : []), ...(!v.age.trim() ? [t("age2")] : []),
  ...(v.dueTiming === "owner_choice" && !v.timing ? [t("boardingFeeDueDate")] : []), ...(!v.termsReady ? [t("acceptTermsShort")] : []),
];
