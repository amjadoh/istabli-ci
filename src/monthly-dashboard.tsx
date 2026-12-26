import { t } from "./i18n";
import {reportCredits,reportTitle} from "./report-data";
import {businessDay} from "../functions/src/dates";
import {reopenDeadline} from "../functions/src/periods";
import type {Row} from "../functions/src/domain";
import type {State} from "./service";
import {displayAmount,displayDate,displayMonth} from "./format";

const FIGURES = [["revenue", "revenue"], ["total", "costs2"], ["collected", "paymentsReceived"], ["outstanding", "outstanding2"], ["stockValue", "inventoryValue"]] as const;
/** إسطبلي (D-134): ما تغيّر من أرقام الشهر بين فتحه وإقفاله، ومنها المتراكم الذي انتقل إليه من تصحيح شهر قبله. كان السجل يكتب الإيرادات وحدها ولو لم تتغير. */
export function figureChanges(before: Row | null | undefined, after: Row | null | undefined) {
  if (!before || !after) return "";
  const known = (x: unknown) => typeof x === "number";
  const changed = FIGURES.filter(([key]) => before[key] !== undefined && after[key] !== undefined && (before[key] ?? null) !== (after[key] ?? null))
    .map(([key, label]) => t("monthFigureChanged", { label: t(label), before: known(before[key]) ? displayAmount(before[key]) : "—", after: known(after[key]) ? displayAmount(after[key]) : "—" }));
  return changed.length ? changed.join(" · ") : t("monthFiguresSame");
}
export function MonthlyReports({state,month,onSave,admin,onExport,onReopen,onReclose}:{state:State;month:string;onSave:()=>void;admin:boolean;onExport?:(saved:Row,format:"PDF"|"Excel")=>void;
  /** إسطبلي (D-011): مالك الإسطبل أو نائبه يفتح الشهر المقفل للتعديل بسبب مكتوب، ثم يقفله. */
  onReopen?:()=>void;onReclose?:()=>void}){
  const saved=state.financialReports.find(r=>r.id===month);
  const period=state.financialPeriods.find(p=>p.id===month);
  return <details className="card"><summary>{t("report")} {displayMonth(month)}</summary>
    {saved && <><p>{saved.createdAt ? reportTitle(month,businessDay(new Date().toISOString()),!!period?.closed,saved.createdAt) : t("saveDateUnavailable")}</p>{onExport && <div className="actions">{(["Excel","PDF"] as const).map(format=><button key={format} className="button outline" onClick={()=>onExport(saved,format)}>{format} {t("savedCopy")}</button>)}</div>}</>}
    {period?.source==="opening_history" && <p>{t("openingReportBasedOnTheRecordsAvailable")}</p>}
    {saved?.summary?.movement?.net != null && <p>{t("monthlyNetWhenSaved")} {displayAmount(saved.summary.movement.net)}{t("sar2")}</p>}
    {saved && reportCredits(saved.summary?.horses).map(([label,value],i)=><p key={i}>{label} {displayAmount(value)}{t("sar2")}</p>)}
    {saved?.summary?.plannedPayments != null && <p>{t("totalEstimatedCommitmentsWhenSaved")} <b>{displayAmount(saved.summary.plannedPayments)}{t("sar2")}</b></p>}
    {saved && saved.summary?.movement?.net == null && saved.summary?.plannedPayments == null && <p>{t("aSavedReportExistsForThisMonth")}</p>}
    {period?.closed ? <><p>{t("theAccountsWereSavedWhenTheMonth")}</p>{onReopen && <button className="button outline" onClick={onReopen}>{t("reopenClosedMonth")}</button>}</>:
      period?.reopened ? <><p className="notice" role="status">{t("monthOpenForEditing")}{reopenDeadline(period) && " " + t("monthAutoCloseOn",{date:displayDate(reopenDeadline(period))})}</p>{onReclose && <button className="button gold" onClick={onReclose}>{t("closeMonthAgain")}</button>}</>:
      !saved && admin && <button className="button outline" onClick={onSave}>{t("saveMonthlyReport")}</button>}
    {/* إسطبلي (D-011): كل فتح وإقفال بعد الإقفال ينسجل: مين ومتى وليش، والأرقام قبل وبعد. */}
    {(period?.edits || []).length > 0 && <details><summary>{t("closedMonthEditLog")}</summary><ul>{(period!.edits as Row[]).map((e,i)=><li key={i}>
      {e.kind==="reopen" ? t("reopenedBy",{name:String(e.byName||""),date:displayDate(businessDay(e.at)),reason:String(e.reason||"")})
        : t(e.auto ? "reclosedAutomatically" : "reclosedBy",{name:String(e.byName||""),date:displayDate(businessDay(e.at)),changes:figureChanges(e.before,e.after)})}
    </li>)}</ul></details>}
  </details>;
}
