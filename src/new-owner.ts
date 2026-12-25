// إسطبلي (A-11، D-139، P-002 وP-012: الفئات نفسها): «تسجيل مالك جديد» داخل نموذج الخيل، بحقول نموذج المالك. كان الحقل إلزاميًا وقائمته فارغة في إسطبل جديد، فلا
// يُحفظ أول خيل إلا بترك النموذج وإضافة المالك من «سجل الملاك». قواعد خالصة تستعملها App.tsx، فتُختبر مباشرة.
import { t } from "./i18n";
import type { Row, State } from "../functions/src/domain";
import { sameNamedOwner, sameOwnerText, stableOwnedHorse } from "./app-rules";

type Values = Record<string, any>;

/** حقول المالك الجديد تحت الاختيار، كنموذج المالك. `id`: معرّفه من لحظة فتح النموذج، وهو قيمة الخيار نفسه، فطلب الخيل ومعايناته تحمله كأي مالك في القائمة. */
export const newOwnerFields = (id: string) => [
  { name: "newOwnerName", label: t("ownerName"), required: true },
  { name: "newOwnerPhone", label: t("mobileNumber"), type: "tel" },
  { name: "newOwnerEmail", label: t("emailOptional"), type: "email" },
].map((field) => ({ ...field, when: ["ownerId", id] as [string, string], hidden: stableOwnedHorse }));

/** اختير «تسجيل مالك جديد» والخيل ليس «ملك الإسطبل» (حقل المالك فيه مخفي، فلا يُضاف أحد). */
const adding = (id: string, v: Values) => v.ownerId === id && !stableOwnedHorse(v);

/** سؤال «هل هو شخص آخر؟» (D-132) كما في نموذج المالك. مالك حُفظ من محاولة سابقة لا يُسأل عن نفسه. */
export const newOwnerAsk = (owners: Row[], id: string, v: Values) =>
  adding(id, v) ? sameOwnerText(sameNamedOwner(owners, { displayName: v.newOwnerName }, id)) : "";

/** حالة الإسطبل ومعها المالك الذي يُكتب الآن: سؤال نقل الملكية ومعايناته تراه باسمه قبل حفظه. */
export function withNewOwner(state: State, id: string | undefined, v: Values): State {
  if (!id || !adding(id, v) || state.owners.some((o) => o.id === id)) return state;
  return { ...state, owners: [...state.owners, { id, displayName: String(v.newOwnerName || "").trim() || "…" }] };
}

/** بيانات المالك الجديد مع طلب الخيل نفسه: يحفظ الخادم السجلين معًا أو لا شيء، فلا يبقى مالك بلا خيل إن رُفض الخيل. */
export const newOwnerData = (id: string, v: Values) => !adding(id, v) ? {} : { newOwner: { id, displayName: String(v.newOwnerName || "").trim(),
  phoneNumber: String(v.newOwnerPhone || "").trim(), email: String(v.newOwnerEmail || "").trim().toLowerCase() } };
