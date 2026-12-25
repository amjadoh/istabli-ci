import { DAY_NAMES, DAY_SHORT } from "./service-copy";
/** إسطبلي (T-148): أيام الأسبوع لخدمة الخيل وخدمة الحجز: سبع خانات متساوية من الأحد، بالاسم المختصر نفسه في تقويم الحجز. */
export const toggleDay = (days: number[], day: number) => (days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort((a, b) => a - b));
export function DayPicker({ label, days, onChange }: { label: string; days: number[]; onChange: (days: number[]) => void }) {
  return <div className="svc-days svc-week" role="group" aria-label={label}>{DAY_NAMES.map((name, d) => (
    <button type="button" key={d} aria-label={name} aria-pressed={days.includes(d)} onClick={() => onChange(toggleDay(days, d))}>{DAY_SHORT[d]}</button>))}</div>;
}
