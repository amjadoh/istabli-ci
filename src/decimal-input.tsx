import { t } from "./i18n";
import { useLayoutEffect, useRef, type InputHTMLAttributes } from "react";
import { decimalInputValue } from "./format";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "inputMode">;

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
    field.setCustomValidity(invalid ? t("checkTheAmountOrQuantityAndIts") : "");
  }, [value, step, min, max]);
  return <input {...props} ref={input} type="text" inputMode="decimal" dir="ltr"
    value={value} required={required} onChange={event => {
      const entered = event.currentTarget;
      const normalized = decimalInputValue(entered.value);
      if (normalized !== entered.value) entered.value = normalized;
      onChange?.(event);
    }} />;
}
