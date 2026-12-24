// إسطبلي (A-11، D-139، P-002 وP-012: الفئات نفسها): «تسجيل مالك جديد» داخل نموذج الخيل، بحقول نموذج المالك. كان الحقل إلزاميًا وقائمته فارغة في إسطبل جديد، فلا
// يُحفظ أول خيل إلا بترك النموذج وإضافة المالك من «سجل الملاك». قواعد خالصة تستعملها App.tsx، فتُختبر مباشرة.
import { t } from "./i18n";
import type { Command, Row, State } from "../functions/src/domain";
import { OWNER_TRANSFER_CHOICES, OWNER_TRANSFER_REQUIRED } from "../functions/src/owner-transfer";
import { sameNamedOwner, sameOwnerText, stableOwnedHorse } from "./app-rules";
import { ownerTransferInfo } from "./billing-start";

type Values = Record<string, any>;
type Send = (command: Omit<Command, "requestId"> & { requestId?: string }) => Promise<void>;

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

/** يحفظ المالك الجديد قبل الخيل. معرّفه واحد في كل محاولة: إن حُفظ ثم رُفض حفظ الخيل (أو انقطع الاتصال) فإعادة الحفظ لا تضيفه مرة ثانية، وما عُدّل من اسمه
 *  أو جواله بين المحاولتين يُحدَّث في سجله. ونقل خيل عليه مبلغ بلا جواب «ينتقل أو يبقى» سيُرفض، فيُقال السبب قبل إضافة المالك. `state`: الحالة الحية لحظة الحفظ. */
export async function saveNewOwner(send: Send, state: State, id: string, v: Values, today: string, role?: string) {
  if (!adding(id, v)) return;
  if (ownerTransferInfo(withNewOwner(state, id, v), v, today, role) && !OWNER_TRANSFER_CHOICES.includes(v.ownerTransfer)) throw new Error(OWNER_TRANSFER_REQUIRED);
  const data = { displayName: String(v.newOwnerName || "").trim(), phoneNumber: String(v.newOwnerPhone || "").trim(), email: String(v.newOwnerEmail || "").trim().toLowerCase() };
  const saved = state.owners.find((o) => o.id === id);
  if (!saved) return send({ action: "owner.save", requestId: id, data });
  if (data.displayName !== saved.displayName || data.phoneNumber !== String(saved.phoneNumber || "") || data.email !== String(saved.email || ""))
    return send({ action: "owner.save", id, data: { ...saved, ...data } });
}
