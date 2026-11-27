import { REPORT_KINDS, type ReportKind } from "../functions/src/layer-text";

export function ReportKindSelect({ value, onChange, filter = false }: {
  value: ReportKind | ""; onChange: (kind: ReportKind | "") => void; filter?: boolean;
}) {
  return <label className="field"><span>{filter ? "تصفية حسب النوع" : "نوع البلاغ"}</span>
    <select value={value} onChange={e => onChange(e.target.value as ReportKind | "")}>
      <option value="" disabled={!filter}>{filter ? "الكل" : "اختر النوع"}</option>
      {Object.entries(REPORT_KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}
