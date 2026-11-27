import { formatMonthName } from "./format";
import { businessDay } from "../functions/src/dates";

type Props = {
  label: string;
  value: string;
  onChange: (month: string) => void;
  min?: string;
  max?: string;
  required?: boolean;
  clearable?: boolean;
};

// قيمة الحقل تبقى YYYY-MM. أسماء الشهور داخل القائمة وعلى الحقل عربية حتى لو كانت لغة الجهاز إنجليزية.
export function MonthSelect({ label, value, onChange, min, max, required, clearable }: Props) {
  const current = value || businessDay(new Date().toISOString()).slice(0, 7);
  const year = Number(current.slice(0, 4));
  const yearStep = (step: number) => {
    const month = String(year + step).padStart(4, "0") + current.slice(4);
    return min && month < min ? min : max && month > max ? max : month;
  };
  const months = Array.from({ length: 12 }, (_, i) =>
    String(year).padStart(4, "0") + "-" + String(i + 1).padStart(2, "0")
  ).filter(month => (!min || month >= min) && (!max || month <= max));
  return <select className="month-select" aria-label={label} required={required} value={value}
    onChange={event => onChange(event.target.value)}>
    {(clearable || !value) && <option value="">اختر الشهر</option>}
    {value && !months.includes(value) && <option value={value}>{formatMonthName(value)}</option>}
    {year > Number(min?.slice(0, 4) || 1) && <option value={yearStep(-1)}>{formatMonthName(yearStep(-1))} · السنة السابقة</option>}
    {months.map(month => <option key={month} value={month}>{formatMonthName(month)}</option>)}
    {year < Number(max?.slice(0, 4) || 9999) && <option value={yearStep(1)}>{formatMonthName(yearStep(1))} · السنة التالية</option>}
  </select>;
}
