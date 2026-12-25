// إسطبلي (الجولة ٣٠، ق-3، approved-decisions.md:130): حقل «تسري الرسوم الجديدة من شهر» في نموذج تعديل الخيل.
// يظهر حين تتغير رسوم إيواء خيل قائم. الافتراضي الشهر القادم، والشهر الحالي متاح فقط إن لم يُسدَّد من رسوم إيوائه شيء
// ولم يحل موعدها (feeChangeWindow نفسها التي يفرضها الخادم في horse.save).
import type { Row, State } from "../functions/src/domain";
import { money } from "../functions/src/domain";
import { boardingTerms } from "../functions/src/boarding";
import { addMonths, feeChangeBasis, feeChangeWindow } from "../functions/src/fee-change";
import { MonthSelect } from "./month-select";
import { displayAmount, displayMonthName } from "./format";
import { t } from "./i18n";

/** هل تغيرت رسوم خيل يُحتسب إيواؤه عن المحفوظة؟ (بالهللة). «ملك الإسطبل» يُحوَّل إلى إيواء: رسومه من الشهر الحالي كما يفعل الخادم. */
// إسطبلي (مراجعة الجولة ٣٠، ن-3): و«ملك الإسطبل» حُسبت رسومه قبلُ يعود إيواءً: القاعدة نفسها (feeChangeBasis كالخادم).
export const feeChanged = (saved: Row | undefined, value: unknown) =>
  !!saved && ((saved.status !== "private" && !!saved.dueDate) || !!saved.previousBillingStart) &&
  value !== "" && value !== undefined && Number.isFinite(Number(value)) &&
  Math.round(money(Number(value)) * 100) !== Math.round(Number(saved.boardingFee || 0) * 100);

/** إسطبلي (الجولة ٣١، م٧): هل تغيّر «أساس احتساب رسوم الإيواء» لخيل يُحتسب إيواؤه؟ يخضع لقيد ق-3 نفسه (الخادم في horse.save). */
export const basisChanged = (saved: Row | undefined, value: unknown) =>
  !!saved && ((saved.status !== "private" && !!saved.dueDate) || !!saved.previousBillingStart) &&
  (value === "full_month" || value === "per_day") && value !== (saved.billingPolicy || "full_month");
/** حقل «تسري الرسوم الجديدة من شهر» يظهر ويُرسل حين تتغير الرسوم أو أساس احتسابها. */
export const termsChanged = (saved: Row | undefined, values: { boardingFee?: unknown; billingPolicy?: unknown }) =>
  feeChanged(saved, values.boardingFee) || basisChanged(saved, values.billingPolicy);

/** شهر السريان المعروض: المختار إن كان متاحًا، وإلا الشهر القادم (افتراضي الخادم نفسه). */
export function feeFromValue(state: State, saved: Row, chosen: unknown, today: string, values: { status?: string; dueDate?: string } = {}) {
  const b = feeChangeBasis(state, saved, values.status || saved.status, values.dueDate || "");
  const w = feeChangeWindow(b.state, b.horse, today), min = w.currentAllowed ? w.current : w.next;
  return typeof chosen === "string" && chosen >= min && chosen <= w.last ? chosen : w.next;
}

export function FeeFromQuestion({ state, saved, values, today, update }: {
  state: State; saved: Row | undefined; values: Record<string, any>; today: string;
  update: (patch: Record<string, unknown>) => void;
}) {
  if (!saved || values.status === "private" || !termsChanged(saved, values)) return null;
  const b = feeChangeBasis(state, saved, values.status, values.dueDate || "");
  const w = feeChangeWindow(b.state, b.horse, today);
  const value = feeFromValue(state, saved, values.feeFromMonth, today, values);
  const label = t("feeFromMonth");
  return <label className="field fee-from" data-field="feeFromMonth">
    <span>{label}</span>
    <MonthSelect label={label} value={value} min={w.currentAllowed ? w.current : w.next} max={w.last} onChange={(feeFromMonth) => update({ feeFromMonth })} />
    {feeChanged(saved, values.boardingFee) && <small className="field-hint">{t("feeFromKeepsOld", { amount: displayAmount(boardingTerms(saved, addMonths(value, -1)).fee), month: displayMonthName(value) })}</small>}
    {basisChanged(saved, values.billingPolicy) && <small className="field-hint">{t("feeFromKeepsBasis", {
      basis: t(boardingTerms(saved, addMonths(value, -1)).policy === "per_day" ? "boardingFeeBasisByDays" : "boardingFeeBasisFullMonth"), month: displayMonthName(value) })}</small>}
    {!w.currentAllowed && <small className="field-hint">{t(w.reason === "paid" ? "feeFromCurrentPaid" : "feeFromCurrentDue", { month: displayMonthName(w.current) })}</small>}
  </label>;
}
