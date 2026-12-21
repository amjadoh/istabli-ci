import { t } from "./i18n";
import { REPORT_KINDS, type ReportKind } from "../functions/src/layer-text";

export function ReportKindSelect({ value, onChange, filter = false }: {
  value: ReportKind | ""; onChange: (kind: ReportKind | "") => void; filter?: boolean;
}) {
  return <label className="field"><span>{filter ? t("filterByType") : t("reportType")}</span>
    <select value={value} onChange={e => onChange(e.target.value as ReportKind | "")}>
      <option value="" disabled={!filter}>{filter ? t("all") : t("chooseType")}</option>
      {Object.entries(REPORT_KINDS).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
    </select>
  </label>;
}
