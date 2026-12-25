// إسطبلي (T-109، D-112): مصروف أو خدمة منسية تاريخها في شهر مقفل. التنبيه قبل الحفظ يقول أين يُحتسب المبلغ، ولمالك الإسطبل ونائبه فتح الشهر من مكانه بلا فقد ما كُتب.
import { useState } from "react";
import type { State } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { lateEntryMonth } from "../functions/src/staff-rules";
import { displayMonthName } from "./format";
import { t } from "./i18n";
import type { Act } from "./services-ui";

/** `closed`: الشهر المقفل الذي يمنع التاريخ. `counted`: الشهر الذي يُحتسب فيه، ويُرسل كما عُرض (countedMonth). */
export function lateEntry(state: State, role: string | undefined, day: unknown, service = false) {
  const now = new Date().toISOString(), closed = lateEntryMonth(state, role, day, now, service);
  return closed ? { closed, counted: businessDay(now).slice(0, 7), own: closed === String(day).slice(0, 7) } : null;
}
export function LateEntryNotice({ late, free = false, onReopen }: { late: NonNullable<ReturnType<typeof lateEntry>>; /** بلا مبلغ («المالك دفعها مباشرة»). */ free?: boolean;
  /** لمالك الإسطبل ونائبه وحدهما. */ onReopen?: Act }) {
  const [asking, setAsking] = useState(false), [reason, setReason] = useState("");
  const closed = displayMonthName(late.closed), month = displayMonthName(late.counted);
  return <div className="notice warning late-entry" role="status">
    <p>{t(late.own ? "lateEntryClosed" : "lateEntryClosedAfter", { closed })} {t(free ? "lateEntryListed" : "lateEntryCounted", { month })}</p>
    {onReopen && (asking ? <>
      <label className="field"><span>{t("reasonForEditRequired")}</span>
        <input value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") e.preventDefault(); }} /></label>
      <div className="actions">
        <button type="button" className="button gold" disabled={!reason.trim()} onClick={async () => { if (await onReopen("finance.reopen", undefined, { month: late.closed, reason })) { setAsking(false); setReason(""); } }}>{t("lateEntryReopen", { month: closed })}</button>
        <button type="button" className="button outline" onClick={() => setAsking(false)}>{t("goBack")}</button>
      </div>
    </> : <button type="button" className="button outline" onClick={() => setAsking(true)}>{t("lateEntryReopen", { month: closed })}</button>)}
  </div>;
}
