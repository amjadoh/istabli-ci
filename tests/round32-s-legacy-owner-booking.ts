// إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): مالك الخيل ووكيله لم يعودا ينشئان حجزًا (ينسّقان عبر واتساب)، وحجوزاتهما
// السابقة تبقى. اختبارات الجولة ٣١ تفحص ما يجري على تلك الحجوزات السابقة (طلب معلّق من فهد، ثم نقل الخيل، ثم التأكيد أو الإلغاء...)،
// فتُبنى الحالة نفسها كما كان ينشئها الخادم قبل الجولة ٣٢: الأمر نفسه يُنفَّذ بفحوص الإدارة (السعر والسياسة والمكان والتداخل وشروط الخيل)،
// مع فحص «خيولك» الذي كان للمالك، ثم يُكتب الحجز كما كان يُحفظ لطلب المالك: «معلّق» باسمه، لا من الإدارة، وإيصال العملية باسمه.
// هذا بناء حالة قائمة (seed) لا طريق إنشاء جديد: الخادم يرفض إنشاء المالك (اختبار C-39 في round32-s-server.test.ts).
import type { Actor, Command, State } from "../functions/src/domain";
import { applyNow as applyCommand } from "./ownership";

const legacyDesk: Actor = { uid: "r32_legacy_desk", role: "employee", displayName: "موظف" };

/** طلب حجز من مالك الخيل (أو وكيله) كما كان يُحفظ قبل الجولة ٣٢. لغير المالك والوكيل: الأمر كما هو. */
export function applyBeforeC39(s: State, a: Actor, c: Command, now?: string): State {
  if (c.action !== "booking.create" || (a.role !== "owner" && a.role !== "viewer")) return applyCommand(s, a, c, now);
  // إعادة الطلب نفسه بلا أثر، كما في applyCommand.
  if (s.activities.some((x) => x.id === c.requestId && x.performedBy === a.uid)) return s;
  const h = s.horses.find((x) => x.id === c.data?.horseId);
  if (!h) throw new Error("السجل غير موجود");
  if (h.ownerId !== (a.ownerRecordId || a.uid)) throw new Error("اختر خيلًا من خيولك");
  const next = applyCommand(s, legacyDesk, c, now);
  const b = next.bookings.find((x) => x.id === c.requestId)!;
  const at = String(b.createdAt);
  Object.assign(b, {
    status: "pending", createdBy: a.uid, createdByName: a.displayName, createdByStaff: false,
    history: [{ status: "pending", at, by: a.uid, byName: a.displayName }],
  });
  const receipt = next.activities.find((x) => x.id === c.requestId)!;
  Object.assign(receipt, { performedBy: a.uid, performedByName: a.displayName });
  return next;
}
