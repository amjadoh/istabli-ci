import { ensure, type Row } from "./domain";
import { eligibleMessageMember } from "./alerts";

const recipientId = /^[A-Za-z0-9_-]{1,128}$/;
const requestId = /^[A-Za-z0-9_-]{6,100}$/;

export const messageRecipient = eligibleMessageMember;

/**
 * إسطبلي: المرسل مدير أو نائب نشط داخل الإسطبل نفسه، لا بريد ثابت.
 * sender = وثيقة عضوية المرسل داخل الإسطبل المطلوب. allowed (D-130): الخادم يمرّر الموظف هنا، ويفحص مفتاحه بعدها داخل معاملة الإرسال.
 */
export function validateManagementMessage(data: any, sender?: Record<string, any>, allowed = sender?.role === "admin") {
  ensure(
    allowed && sender?.disabled === false && !sender.deleted && sender.membershipApproved === true,
    "إرسال رسائل الإدارة متاح لمالك الإسطبل ونائبه فقط",
  );
  const body = String(data?.body || "").trim();
  ensure(body.length > 0 && body.length <= 500, "نص الإشعار يجب أن يكون من 1 إلى 500 حرف");
  ensure(requestId.test(String(data?.requestId || "")), "معرف الإرسال غير صالح");
  ensure(
    Array.isArray(data?.recipientIds) &&
      data.recipientIds.length > 0 &&
      data.recipientIds.length <= 100 &&
      data.recipientIds.every((id: unknown) =>
        recipientId.test(String(id || "")),
      ),
    "اختر من 1 إلى 100 مستلم صالح",
  );
  return {
    body,
    requestId: String(data.requestId),
    recipientIds: [...new Set(data.recipientIds as string[])],
  };
}
