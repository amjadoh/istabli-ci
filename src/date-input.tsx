import type { InputHTMLAttributes } from "react";
import { displayDate } from "./format";

/**
 * إسطبلي (الجولة ٢٩): حقل التاريخ يعرض التاريخ بصيغة التطبيق (يوم/شهر/سنة) في اللغتين.
 * حقل المتصفح الأصلي يعرضه بترتيب لغة الجهاز («06/15/2026» بالترتيب الأمريكي) ولا يتبع لغة الصفحة،
 * فيبقى الحقل الأصلي بمنتقيه وقيمته (yyyy-mm-dd)، ويُخفى نصه حين لا يكون الحقل قيد التحرير، ويظهر فوقه التاريخ بصيغة التطبيق.
 */
export function DateInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, "type">) {
  const value = typeof props.value === "string" ? props.value : "";
  const shown = /^\d{4}-\d{2}-\d{2}$/.test(value) ? displayDate(value) : "";
  return <span className={"date-input" + (shown ? " has-value" : "")}>
    <input {...props} type="date" />
    {shown && <span className="date-input-text" aria-hidden="true">{shown}</span>}
  </span>;
}
