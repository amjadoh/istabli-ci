import { t } from "./i18n";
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

export function MonthSelect({ label, value, onChange, min = "0001-01", max = "9999-12", required, clearable }: Props) {
  const today = businessDay(new Date().toISOString()).slice(0, 7);
  const current = value || (today < min ? min : today > max ? max : today);
  function adjacent(step: number) {
    const [year, month] = current.split("-").map(Number);
    const index = year * 12 + month - 1 + step;
    return String(Math.floor(index / 12)).padStart(4, "0") + "-" + String(index % 12 + 1).padStart(2, "0");
  }
  return <span role="group" aria-label={label} className="month-stepper" data-month={value}>
    <button type="button" aria-label={t("previousMonth")} disabled={current <= min} onClick={() => onChange(adjacent(-1))}>→</button>
    {value ? <span>{formatMonthName(value)}</span> :
      <button type="button" aria-required={required} onClick={() => onChange(current)}>{formatMonthName(current)}</button>}
    <button type="button" aria-label={t("nextMonth")} disabled={current >= max} onClick={() => onChange(adjacent(1))}>←</button>
    {clearable && value && <button type="button" onClick={() => onChange("")}>{t("clear")}</button>}
  </span>;
}
