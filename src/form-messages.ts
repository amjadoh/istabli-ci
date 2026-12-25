import { t } from "./i18n";

/** إسطبلي (D-127): سبب رفض الحقل بلغة التطبيق. المتصفح يكتب رسالته بلغة الجهاز («Please fill in this field.» في جوال لغته إنجليزية). */
export type Validity = Pick<ValidityState, "valueMissing" | "typeMismatch" | "patternMismatch" | "tooShort" | "tooLong" | "rangeUnderflow" | "rangeOverflow" | "stepMismatch" | "badInput">;
export function fieldMessage(v: Validity, field: { tag: string; type: string; min?: string; max?: string }): string {
  if (v.valueMissing) return field.tag === "SELECT" ? t("chooseFromTheList") : field.type === "checkbox" || field.type === "radio" ? t("selectThisOption") : t("fillInThisField");
  if (v.typeMismatch && field.type === "email") return t("enterAValidEmailAddress");
  if (v.rangeUnderflow && field.min && !field.type.match(/date|month|time/)) return t("valueAtLeast", { min: field.min });
  if (v.rangeOverflow && field.max && !field.type.match(/date|month|time/)) return t("valueAtMost", { max: field.max });
  return field.type.match(/date|month|time/) ? t("checkTheDate") : t("checkThisField");
}
type Field = HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement;
/** يضع رسالة التطبيق وقت فحص النموذج، ويزيلها قبل الفحص التالي أو مع أول تعديل، فلا يبقى الحقل مرفوضًا بعد تصحيحه. */
export function installFormMessages(root: Document) {
  const ours = new Set<Field>();
  const clear = () => { for (const field of ours) field.setCustomValidity(""); ours.clear(); };
  root.addEventListener("invalid", (event) => {
    const field = event.target as Field;
    // رسالة مخصصة من الشاشة نفسها (DecimalInput) تبقى.
    if (!field.validity || field.validity.customError) return;
    const input = field as HTMLInputElement;
    field.setCustomValidity(fieldMessage(field.validity, { tag: field.tagName, type: field.type, min: input.min, max: input.max }));
    ours.add(field);
  }, true);
  for (const name of ["input", "change", "click", "keydown"]) root.addEventListener(name, clear, true);
}
