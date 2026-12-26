import { ensure, Row } from "./domain";
import { normalizeEmail } from "./access";

export const VISITOR_NO_OWNER_LINK = "حساب الزائر لا يُربط بسجل مالك";
/** إسطبلي (T-153): عضو بصفته وربطه كما يعمل بهما الخادم: زائر بقي على وثيقته سجل مالك (من نسخة سابقة) يعمل بحسابه وحده. */
export const withoutVisitorLink = <T extends { role?: string; ownerRecordId?: string }>(member: T): T =>
  member.role === "visitor" && member.ownerRecordId ? { ...member, ownerRecordId: undefined } : member;

/** An administrator explicitly links a login to one existing business owner. */
export function assertOwnerLink(
  owner: Row | undefined,
  uid: string,
  email: string,
  currentOwnerId?: string,
) {
  ensure(owner, "سجل المالك غير موجود");
  ensure(
    !owner.linkedUserId || owner.linkedUserId === uid,
    "المالك مرتبط بحساب آخر",
  );
  ensure(
    !currentOwnerId || currentOwnerId === owner.id,
    "الحساب مرتبط بمالك آخر؛ لا يمكن نقل ملكية السجلات بتعديل العضوية",
  );
  // إسطبلي (فحص TestSprite D5، حكم المدير ٥ ديسمبر): السجل المربوط أصلًا بهذا الحساب (بدعوة سمحت باختلاف البريد) لا يُعاد
  // فحص بريده عند تغيير نوع العضوية (مالك خيل ← وكيل المالك ← مالك خيل). الربط الجديد يبقى بشرط تطابق البريد.
  ensure(
    owner.linkedUserId === uid || !owner.email || normalizeEmail(owner.email) === normalizeEmail(email),
    "بريد الحساب لا يطابق بريد المالك؛ صحح بيانات المالك أولًا",
  );
}

/**
 * إسطبلي (الجولة ٣٣ الإصلاح، Codex ٦): سجل المالك بعد «تعديل العضوية». الحقل الغائب (undefined) يُبقي الربط المحفوظ، و«بلا ربط»
 * الصريح ("") يفك الربط (كان `data.ownerRecordId || member.ownerRecordId` يعيد السجل القديم، فيُرفض تحويل وكيل سجلٍ له حساب إلى
 * «مالك خيل» بلا ربط بـ«المالك مرتبط بحساب آخر»). والوكيل الذي يصير غير وكيل ولا مالك يُفك ربطه كما كان.
 * إسطبلي (T-153): و«الزائر» بلا سجل مالك دائمًا، فلا يقرأ طلبات صاحب السجل: ربطه السابق يُفك مع أي حفظ، وربط جديد يُرفض.
 */
export function memberOwnerLink(member: { role?: string; ownerRecordId?: string }, role: string, requested: unknown): { ownerId: string; clear: boolean } {
  if (role === "visitor") {
    ensure(!requested || requested === member.ownerRecordId, VISITOR_NO_OWNER_LINK);
    return { ownerId: "", clear: true };
  }
  const detachProxy = member.role === "viewer" && !["viewer", "owner"].includes(role);
  const unlink = requested === "" && !!member.ownerRecordId;
  if (detachProxy || unlink) return { ownerId: "", clear: true };
  return { ownerId: ((requested as string) || member.ownerRecordId || ""), clear: false };
}

export function invitationRequested(data: Record<string, any>) {
  return data.sendInvitation === true || data.sendInvitation === "yes";
}
