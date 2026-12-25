// إسطبلي (س5 من تجربة السامسونج، D-125، ٢٢ ديسمبر ٢٠٢٦): ما يقرؤه الزائر من الخدمات. قواعد Firestore لا تخفي حقولًا داخل وثيقة، فكان الزائر يقرأ
// من وثيقة الخدمة مباشرة «سعر مالك الخيل» (ownerPrice) وتاريخ الأسعار (priceHistory). الآن:
// - `services` لأعضاء الإسطبل عدا الزائر (الإدارة والموظف ومالك الخيل ووكيله كما كانوا).
// - `visitorServices/{id}` نسخة للزائر بحقول مسموحة صراحة، يكتبها الخادم وحده مع حفظ الخدمة في المعاملة نفسها.
// - الترحيل: دخول الزائر (ensureProfile) يطابق النسخ بالخدمات الحالية، فتُنشأ للخدمات المحفوظة قبل هذا التغيير ولما تكتبه البيانات التجريبية.
import type { Row } from "./domain";

export const VISITOR_SERVICES = "visitorServices";
/** الحقول الوحيدة التي تصل الزائر. حقل جديد على الخدمة لا يصله إلا إن أُضيف هنا. */
export const VISITOR_SERVICE_FIELDS = ["kind", "name", "description", "active", "visitorVisible", "duration", "breakMinutes", "days", "from", "to", "capacity",
  "visitorPrice", "policy", "billing", "unit", "price", "breedingPrice", "schedule", "inRegistration", "system"] as const;
/** نسخة الزائر من خدمة، أو null إن كانت غير معروضة له (موقوفة، أو خدمة خيل خارج نموذج الطلب). */
export function visitorService(service: Row): Record<string, unknown> | null {
  if (service.visitorVisible !== true) return null;
  return Object.fromEntries(VISITOR_SERVICE_FIELDS.filter((k) => service[k] !== undefined).map((k) => [k, service[k]]));
}
const stable = (v: unknown): unknown => Array.isArray(v) ? v.map(stable) : v && typeof v === "object"
  ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, stable((v as Record<string, unknown>)[k])])) : v;
/** ما يُكتب ويُحذف لتطابق النسخُ المحفوظة (`saved`) الخدمات الحالية. بلا فرق: لا كتابة. */
export function visitorServiceChanges(services: Row[], saved: Row[]) {
  const old = new Map(saved.map(({ id, ...data }) => [id, JSON.stringify(stable(data))])), set: { id: string; data: Record<string, unknown> }[] = [];
  for (const service of services) {
    const data = visitorService(service);
    if (!data) continue;
    if (old.get(service.id) !== JSON.stringify(stable(data))) set.push({ id: service.id, data });
    old.delete(service.id);
  }
  return { set, remove: [...old.keys()] };
}
