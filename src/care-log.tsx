import type { Row, State } from "../functions/src/domain";
import { careEntries, type CareEntry } from "../functions/src/care-log";
import { displayDate } from "./format";
import { t } from "./i18n";
import { savedName } from "./item-names";
/** إسطبلي (T-148، P-090): التاريخ والوصف بلا مبالغ. الإدارة والموظف من المصروفات، ومالك الخيل ووكيله من وثيقة خيلهم (المصروفات لا يقرؤونها). */
export function CareLog({ state, horse, staff }: { state: State; horse: Row; staff: boolean }) {
  const log = staff ? careEntries(state, horse, false) : ((horse.careLog || []) as CareEntry[]);
  return <>
    <h3>{t("careLogTitle")}</h3>
    {log.length ? <ul className="care-log">{log.map((x) => <li key={x.id}>
      <b><bdi dir="auto">{savedName(x.name)}</bdi></b> <small className="muted">{displayDate(x.date)}{x.by === "direct" ? " · " + t("ownerPaidDirectly") : ""}</small></li>)}</ul>
      : <p className="muted">{t("careLogEmpty")}</p>}
  </>;
}
