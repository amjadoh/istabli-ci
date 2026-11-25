// عزل الإسطبلات (المرحلة ٢): كل بيانات الإسطبل تحت stables/{stableId}/، والصفة من عضوية الحساب فيه.
// خارج الإسطبل وثيقتان فقط يكتبهما الخادم: stables/{stableId} (الاسم والمنشئ)، وفهرس عضويات الحساب
// users/{uid}/memberships/{stableId} (اسم الإسطبل، الصفة، التعطيل) ليعرف التطبيق إسطبلات صاحبه.
import { HttpsError } from "firebase-functions/v2/https";
import { validStableId } from "./access";

/** معرّف الإسطبل من بيانات الطلب. الصيغة فقط تُفحص هنا؛ وجود الإسطبل لا يُكشف إلا لعضو فيه. */
export function stableIdOf(data: any): string {
  const stableId = data?.stableId;
  if (!validStableId(stableId))
    throw new HttpsError("invalid-argument", "معرف الإسطبل غير صحيح");
  return stableId;
}
export const stablePath = (stableId: string) => `stables/${stableId}`;
export const memberPath = (stableId: string, uid: string) =>
  `stables/${stableId}/users/${uid}`;
export const membershipPath = (uid: string, stableId: string) =>
  `users/${uid}/memberships/${stableId}`;
/** محتوى فهرس العضوية كما يُحفظ بالضبط (يقارنه ensureProfile ليصلح أي فرق). */
export const membershipIndex = (stableName: unknown, member: Record<string, any>) => ({
  stableName: String(stableName || ""),
  role: String(member.role || ""),
  disabled: member.disabled === true,
});
/** أقصى عدد إسطبلات ينشئها الحساب الواحد. */
export const MAX_STABLES_PER_ACCOUNT = 3;
export const STABLE_NAME_MAX = 60;
/** إسطبلي: الإضافة بالبريد (manageMember create) لمشاريع المحاكي (demo-) فقط: بيانات العرض والفحوص. */
export const memberCreateAllowed = (projectId: string | undefined) => /^demo-/.test(String(projectId || ""));

// إسطبلي (المرحلة ٣): مسارات الطبقات. خارج الإسطبل: الدعوات وسجلات المنصة (للخادم وحده) والنسخة العامة (قراءة عامة).
export const filePath = (stableId: string, kind: "logo" | "cover") => `stables/${stableId}/files/${kind}`;
export const pagePath = (stableId: string) => `stables/${stableId}/page/state`;
/** إسطبلي: سبب تعليق الإسطبل في وثيقة للخادم وحده (وثيقة الإسطبل يقرؤها كل أعضائه ومنهم الزوار). */
export const suspensionPath = (stableId: string) => `stables/${stableId}/page/suspension`;
export const publicPath = (stableId: string) => `publicStables/${stableId}`;
export const publicImagePath = (stableId: string, kind: "logo" | "cover") => `publicStables/${stableId}/images/${kind}`;
export const reviewPath = (stableId: string) => `platformReviews/${stableId}`;
export const reviewImagePath = (stableId: string, kind: "logo" | "cover") => `platformReviews/${stableId}/images/${kind}`;
/** إسطبلي: شروط الإسطبل الحالية (يقرؤها الجميع)، وأرشيف نسخها وسجل الموافقات (للخادم وحده). */
export const termsPath = (stableId: string) => `stableTerms/${stableId}`;
export const termsVersionPath = (stableId: string, kind: string, version: number) => `stables/${stableId}/termsVersions/${kind}_${version}`;
export const termsAcceptancePath = (stableId: string, id: string) => `stables/${stableId}/termsAcceptances/${id}`;
export const invitePath = (tokenHash: string) => `invites/${tokenHash}`;
export const inboxPath = (eventId: string) => `platformInbox/${eventId}`;
/** الإسطبل الموقوف من إدارة المنصة: تتوقف صفحته العامة ودعواته الجديدة وانضمام الزوار، ويستمر عمله الداخلي. */
export const isSuspended = (stable: Record<string, any> | undefined) => stable?.status === "suspended";
