import { isPrimaryManager } from "./access";
import { ensure, type Row } from "./domain";
import { eligiblePushUser } from "./alerts";

const recipientId = /^[A-Za-z0-9_-]{1,128}$/;
const requestId = /^[A-Za-z0-9_-]{6,100}$/;

/**
 * من يقبل الخادم إرسال رسالة الإدارة إليه. إسطبلي: شاشة الإرسال تعرض هؤلاء فقط بنفس الشرط
 * (كانت تعرض الزوار أيضاً، فيُرفض الإرسال كله عند «تحديد جميع الأعضاء النشطين»).
 */
export const messageRecipient = (user: Row) => !user.deleted && eligiblePushUser(user);

/**
 * إسطبلي: المرسل هو المدير الأساسي للإسطبل نفسه (عضويته تحمل primary)، لا بريد ثابت.
 * sender = وثيقة عضوية المرسل داخل الإسطبل المطلوب.
 */
export function validateManagementMessage(data: any, sender?: Record<string, any>) {
  ensure(
    isPrimaryManager(sender) && sender!.disabled !== true && sender!.membershipApproved === true,
    "إرسال رسائل الإدارة متاح للمدير الأساسي فقط",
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
