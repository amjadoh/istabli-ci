import { t } from "./i18n";
import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";
import { decimalInputValue, formatNumber } from "./format";
import { fieldMessage, type Validity } from "./form-messages";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode">;
/** إسطبلي (A-31 وB-14): سبب رفض الرقم بحدّه: أقل من …، أو أكبر من …، أو منازله العشرية أكثر مما يُحفظ. كانت رسالة واحدة لكل غلط بلا الحد. */
export function decimalMessage(v: Validity, { min, max, step }: Pick<Props, "min" | "max" | "step">): string {
  if (v.stepMismatch && !v.rangeUnderflow && !v.rangeOverflow && Number(step) === 0.01) return t("valueTwoDecimals");
  const limit = (value: Props["min"]) => value === undefined ? undefined : formatNumber(value);
  return fieldMessage(v, { tag: "INPUT", type: "number", min: limit(min), max: limit(max) });
}

export function DecimalInput({ value, step = "any", min, max, required, onChange, ...props }: Props) {
  const input = useRef<HTMLInputElement>(null);
  // حقل النص يقبل لوحة المفاتيح العربية. نستخدم فحص المتصفح نفسه للحدود ودقة الكمية.
  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    const check = document.createElement("input");
    check.type = "number";
    check.step = String(step);
    if (min !== undefined) check.min = String(min);
    if (max !== undefined) check.max = String(max);
    check.value = field.value;
    const invalid = field.value !== "" && (!check.value || !check.validity.valid);
    field.setCustomValidity(invalid ? decimalMessage(check.validity, { min, max, step }) : "");
  }, [value, step, min, max]);
  return <input {...props} ref={input} type="text" inputMode="decimal" dir="ltr"
    value={value} required={required} onChange={event => {
      const entered = event.currentTarget;
      const normalized = decimalInputValue(entered.value);
      if (normalized !== entered.value) entered.value = normalized;
      onChange?.(event);
    }} />;
}
