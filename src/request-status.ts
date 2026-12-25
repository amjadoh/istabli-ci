import { t } from "./i18n";
import { statusLabels } from "./record-labels";
import type { Row } from "../functions/src/domain";
/** إسطبلي (D-127): حالة طلب الإيواء أو الخدمة بلفظ من يقرؤها: من رفض (الإسطبل أو مالك الخيل)، ومن سحب. `""` لحالة أخرى. */
export function endedRequestStatus(r: Row, ownerSide: boolean) {
  if (r.status === "rejected") return r.declinedByOwner ? t(ownerSide ? "offerDeclinedByMe" : "offerDeclinedByOwner") : t("requestDeclinedByStable");
  if (r.status === "cancelled") return t(ownerSide ? "requestWithdrawn" : "requestWithdrawnByOwner");
  return "";
}
/** إسطبلي (C-24): رسوم تُعرض في بطاقة طلب الإيواء: ما عُرض على المالك. طلب رفضه الإسطبل بلا عرض، فلا رسوم فيه (كان يظهر «0.00» أو الرسوم الافتراضية). */
export const offeredFee = (r: Row) => r.boardingFee !== undefined && (r.status !== "rejected" || !!r.declinedByOwner);
export function serviceRequestStatus(r: Row, ownerSide: boolean) {
  return endedRequestStatus(r, ownerSide) || (r.status === "pending" ? t("pendingReview") : r.status === "approved" ? t("serviceEnabled")
    : t(ownerSide ? "awaitingYourApproval" : "awaitingOwnerApproval"));
}
export function boardingRequestStatus(r: Row, ownerSide: boolean) {
  return endedRequestStatus(r, ownerSide) || (r.status === "awaiting_owner_approval" && ownerSide ? t("awaitingYourApproval") : statusLabels()[r.status]);
}
