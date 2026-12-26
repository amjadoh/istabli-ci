import type { PushKind } from "./push-events";

/**
 * إسطبلي (العطل 63، D-131): وسم الإشعار في درج الجوال. أندرويد يتوقف عند 50 إشعارًا للتطبيق ويضيع ما بعدها بصمت، وكان لكل حدث وسم وحده فيتراكم.
 * الوسم الآن «موضوع + إسطبل + خانة»: الجديد في الموضوع نفسه يحل محل القديم في الدرج (والمحفوظ منه باقٍ في صفحة «الإشعارات»).
 * مواضيع الطلبات والحجوزات لها ثلاث خانات بمعرّف الطلب أو الحجز، وغيرها خانة واحدة؛ فلا يزيد الإسطبل الواحد عند العضو على 12.
 * يستعمله الخادم عند الإرسال، والتطبيق ليشيل من الدرج ما فُتحت صفحته.
 */
export type PushTopic = "bookings" | "schedule" | "requests" | "my_requests" | "appointment" | "arrears" | "collections" | "inventory" | "feedback" | "members" | "notifications" | "invite" | "payments";
/** المواضيع التي فيها أكثر من بطاقة في الدرج (حجزان مختلفان لا يغطي أحدهما الآخر غالبًا). */
const SLOTTED: readonly PushTopic[] = ["bookings", "schedule", "requests", "my_requests"];
export const TOPIC_SLOTS = 3;
const PREFIX = "tray";
/** تذكيران لا يُحفظان في صفحة «الإشعارات»، فلهما موضوعان لا يُمسحان بفتحها. والدفعة محفوظة وصفحتها كشف الحساب، فلها موضوعها. وما عداها موضوعه صفحته. */
export const pushTopic = (kind: PushKind, page: string): PushTopic => kind === "appointment" ? "appointment" : kind === "arrears" ? "arrears"
  : kind.startsWith("payment_") ? "payments" : page as PushTopic;
function slot(id: string) {
  let n = 0;
  for (const c of id) n = (n * 31 + c.charCodeAt(0)) >>> 0;
  return n % TOPIC_SLOTS;
}
export const topicTag = (topic: PushTopic, stableId: string, entityId = "") =>
  [PREFIX, topic, stableId, SLOTTED.includes(topic) ? slot(entityId) : 0].join(":");
/** وسوم النسخ السابقة: بصمة لكل حدث، بلا موضوع. */
const LEGACY = /^[a-f0-9]{64}$/;
/** هل بطاقة الدرج هذه من أحد المواضيع في هذا الإسطبل؟ `stableId` فارغ = أي إسطبل (الدعوة). `legacy`: ومعها وسوم النسخ السابقة. */
export function tagMatches(tag: string | null | undefined, topics: readonly PushTopic[], stableId = "", legacy = false) {
  if (!tag) return false;
  if (LEGACY.test(tag)) return legacy;
  const [prefix, topic, sid] = tag.split(":");
  return prefix === PREFIX && topics.includes(topic as PushTopic) && (!stableId || sid === stableId);
}
