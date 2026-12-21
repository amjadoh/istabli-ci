import { t } from "./i18n";
import {reportCredits,reportTitle} from "./report-data";
import {businessDay} from "../functions/src/dates";
import type {Row} from "../functions/src/domain";
import type {State} from "./service";
import {displayAmount,displayMonth} from "./format";

export function MonthlyReports({state,month,onSave,admin,onExport}:{state:State;month:string;onSave:()=>void;admin:boolean;onExport?:(saved:Row,format:"PDF"|"Excel")=>void}){
  const saved=state.financialReports.find(r=>r.id===month);
  const period=state.financialPeriods.find(p=>p.id===month);
  return <details className="card"><summary>{t("report")} {displayMonth(month)}</summary>
    {saved && <><p>{saved.createdAt ? reportTitle(month,businessDay(new Date().toISOString()),!!period?.closed,saved.createdAt) : t("saveDateUnavailable")}</p>{onExport && <div className="actions">{(["Excel","PDF"] as const).map(format=><button key={format} onClick={()=>onExport(saved,format)}>{format} {t("savedCopy")}</button>)}</div>}</>}
    {period?.source==="opening_history" && <p>{t("openingReportBasedOnTheRecordsAvailable")}</p>}
    {saved?.summary?.movement?.net != null && <p>{t("monthlyNetWhenSaved")} {displayAmount(saved.summary.movement.net)} {t("currency")}</p>}
    {saved && reportCredits(saved.summary?.horses).map(([label,value],i)=><p key={i}>{label} {displayAmount(value)} {t("currency")}</p>)}
    {saved?.summary?.plannedPayments != null && <p>{t("totalEstimatedCommitmentsWhenSaved")} <b>{displayAmount(saved.summary.plannedPayments)} {t("currency")}</b></p>}
    {saved && saved.summary?.movement?.net == null && saved.summary?.plannedPayments == null && <p>{t("aSavedReportExistsForThisMonth")}</p>}
    {period?.closed ? <p>{t("theAccountsWereSavedWhenTheMonth")}</p>:
      !saved && admin && <button className="button outline" onClick={onSave}>{t("saveMonthlyReport")}</button>}
  </details>;
}
