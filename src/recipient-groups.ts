// إسطبلي (الجولة ٣٢، C-05، الصف 175 والصف 178): مجموعات المستلمين في «إرسال إشعار» (رسائل الإدارة)، منطق خالص مختبَر.
// «وكيل المالك = نفس مالك الخيل بحساب مختلف… يستلم كل إشعارات خيل المالك»، فمجموعتا «كل الملاك» و«عليهم مستحقات متأخرة» تشملان الوكيل
// (viewer مرتبط بسجل مالك)، و«المتأخرون» بمطابقة سجل المالك (ownerRecordId). كانتا تختاران role==="owner" وحده.
export type RecipientGroup = "all" | "owners" | "late" | "staff";
type Member = { id: string; role?: string; ownerRecordId?: string };

/** مالك خيل أو وكيله: سجل المالك الذي يتبعه، أو "" لغيرهما. */
export const ownerRecordOf = (u: Member) =>
  u.role === "owner" ? u.ownerRecordId || u.id : u.role === "viewer" && u.ownerRecordId ? u.ownerRecordId : "";

/** معرّفات المستلمين في المجموعة. lateOwners: سجلات الملاك المتأخرين (horse.ownerId). */
export function recipientGroup(recipients: Member[], group: RecipientGroup, lateOwners: (string | undefined)[]) {
  return recipients.filter((u) => {
    if (group === "all") return true;
    if (group === "staff") return u.role === "employee";
    const owner = ownerRecordOf(u);
    if (!owner) return false;
    return group === "owners" || lateOwners.includes(owner);
  }).map((u) => u.id);
}
