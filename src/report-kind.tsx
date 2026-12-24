import { t } from "./i18n";
import { REPORT_KINDS, type ReportKind } from "../functions/src/layer-text";

/** إسطبلي (الجولة ٢٩، D64): اسم نوع البلاغ بلغة الواجهة (كان «ملاحظة» عربية داخل الواجهة الإنجليزية). */
const KIND_KEYS = { problem: "reportKindProblem", suggestion: "reportKindSuggestion", note: "reportKindNote" } as const;
export const reportKindLabel = (kind?: string) => t(KIND_KEYS[(kind && kind in KIND_KEYS ? kind : "problem") as ReportKind]);

export function ReportKindSelect({ value, onChange, filter = false }: {
  value: ReportKind | ""; onChange: (kind: ReportKind | "") => void; filter?: boolean;
}) {
  return <label className="field"><span>{filter ? t("filterByType") : t("reportType")}</span>
    <select data-filter={filter ? "" : undefined} value={value} onChange={e => onChange(e.target.value as ReportKind | "")}>
      <option value="" disabled={!filter}>{filter ? t("all") : t("chooseType")}</option>
      {Object.keys(REPORT_KINDS).map(key => <option key={key} value={key}>{reportKindLabel(key)}</option>)}
    </select>
  </label>;
}
