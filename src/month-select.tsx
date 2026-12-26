import { t } from "./i18n";
import { ChevronLeft, ChevronRight } from "lucide-react";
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
  // إسطبلي (الجولة ٣٣، A-26): السهمان أيقونتا Chevron تتبعان اتجاه الواجهة (style.css: html[dir="ltr"] يعكس أيقونات lucide)،
  // فيشير «الشهر السابق» إلى الخارج في العربية والإنجليزية؛ كانا «→» و«←» نصًا ثابتًا ينعكس خطأً في الإنجليزية.
  return <span role="group" aria-label={label} className="month-stepper" data-month={value}>
    <button type="button" aria-label={t("previousMonth")} disabled={current <= min} onClick={() => onChange(adjacent(-1))}><ChevronRight size={18} aria-hidden="true" /></button>
    {value ? <span>{formatMonthName(value)}</span> :
      <button type="button" aria-required={required} onClick={() => onChange(current)}>{formatMonthName(current)}</button>}
    <button type="button" aria-label={t("nextMonth")} disabled={current >= max} onClick={() => onChange(adjacent(1))}><ChevronLeft size={18} aria-hidden="true" /></button>
    {clearable && value && <button type="button" onClick={() => onChange("")}>{t("clear")}</button>}
  </span>;
}
