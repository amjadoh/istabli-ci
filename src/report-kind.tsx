import { t } from "./i18n";
import { REPORT_KINDS, type ReportKind } from "../functions/src/layer-text";

/** إسطبلي (الجولة ٢٩، D64): اسم نوع البلاغ بلغة الواجهة (كان «ملاحظة» عربية داخل الواجهة الإنجليزية). */
const KIND_KEYS = { problem: "reportKindProblem", suggestion: "reportKindSuggestion", note: "reportKindNote" } as const;
export const reportKindLabel = (kind?: string) => t(KIND_KEYS[(kind && kind in KIND_KEYS ? kind : "problem") as ReportKind]);

/** إسطبلي (C-30): جهة البلاغ في صندوق الإسطبل: ما وصل إلى إدارته من أعضائه وزواره، وما أرسلته إلى إدارة التطبيق (يُحفظ بلا `destination`). */
export type ReportRecipient = "stable" | "platform";
const RECIPIENT_KEYS = { stable: "stableManagement", platform: "appAdministration" } as const;
const recipientOf = (note: { destination?: string }): ReportRecipient => note.destination === "stable" ? "stable" : "platform";
export const reportRecipientLabel = (note: { destination?: string }) => t(RECIPIENT_KEYS[recipientOf(note)]);
export const shownReports = <N extends { kind?: ReportKind; destination?: string }>(notes: N[], kind: ReportKind | "", recipient: ReportRecipient | "") =>
  notes.filter((n) => (!kind || (n.kind || "problem") === kind) && (!recipient || recipientOf(n) === recipient));
export function ReportRecipientFilter({ value, onChange }: { value: ReportRecipient | ""; onChange: (recipient: ReportRecipient | "") => void }) {
  return <label className="field"><span>{t("recipient2")}</span>
    <select data-filter="" value={value} onChange={e => onChange(e.target.value as ReportRecipient | "")}>
      <option value="">{t("all")}</option>
      {(["stable", "platform"] as const).map(key => <option key={key} value={key}>{t(RECIPIENT_KEYS[key])}</option>)}
    </select>
  </label>;
}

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
