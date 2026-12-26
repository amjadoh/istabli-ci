// إسطبلي (الجولة ٣٠، م٧-١، approved-decisions.md:132): «إيقاف مؤقت» لخدمة شهرية على خيل.
// مالك الإسطبل يحدد المدة والسبب ويختار «تبقى الرسوم كاملة» (الافتراضي) أو «تُخصم أيام الإيقاف»، ويرى قبل الحفظ رسوم
// كل شهر في المدة بالدالة نفسها التي يحسب بها الكشف. ومالك الخيل يرى الإيقاف واختياره تحت الخدمة.
import { ownershipChangedText, seenOwnership, useFormRequest, usePinned } from "./ownership-pin";
import { useState } from "react";
import type { Row, State } from "../functions/src/domain";
import { businessDay } from "../functions/src/dates";
import { billingStartDay } from "../functions/src/boarding";
import { monthlyServiceCharge } from "../functions/src/services";
import { endPause, pauseMonths, pausesOf, type PauseRule } from "../functions/src/service-pause";
import { DateInput } from "./date-input";
import { displayAmount, displayDate, displayMonthName } from "./format";
import { t } from "./i18n";
import type { Act } from "./services-ui";

const todayKey = () => businessDay(new Date().toISOString());

/** مبلغ الخدمة الشهرية في شهر بإيقافات `entry` (بالدالة نفسها التي يحسب بها الكشف، ومنها تاريخ بدء الخدمة D-124، وبداية احتساب الإيواء `from` D-134). */
const monthAmount = (horse: Row, entry: Row, month: string, from: string) => monthlyServiceCharge(horse, entry, month, from).cents / 100;

/**
 * إسطبلي (مراجعة الجولة ٣٠، ن-4، قرار المنسق): إنهاء إيقاف «تُخصم أيام الإيقاف» مبكرًا يزيد أيام الخدمة فيزيد رسوم أشهره، ولو
 * سُدّدت. قبل الإنهاء يرى مالك الإسطبل لكل شهر يتغير: الرسوم الآن، وبعد الإنهاء، والفرق المستحق على المالك.
 */
export function resumeEffect(horse: Row, entry: Row, pauseId: string, today: string, billingFrom = billingStartDay(horse)) {
  const p = pausesOf(entry).find((x) => x.id === pauseId);
  const after = p && p.feeRule === "deduct" ? endPause(entry, pauseId, today) : null;
  if (!p || !after) return [];
  const ended = { ...entry, pauses: after };
  return pauseMonths(p.from > today ? p.from : today, p.to).map((month) => {
    const before = monthAmount(horse, entry, month, billingFrom), now = monthAmount(horse, ended, month, billingFrom);
    return { month, before, after: now, diff: Math.round((now - before) * 100) / 100 };
  }).filter((x) => x.diff > 0);
}

/** رسوم كل شهر في مدة الإيقاف لو حُفظ (للمعاينة). */
export function pausePreview(horse: Row, entry: Row, from: string, to: string, feeRule: PauseRule, billingFrom = billingStartDay(horse)) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to) || to < from) return [];
  const trial = { ...entry, pauses: [...pausesOf(entry), { id: "preview", from, to, reason: "", feeRule }] };
  return pauseMonths(from, to).map((month) => {
    const c = monthlyServiceCharge(horse, trial, month, billingFrom);
    return { month, price: c.price, amount: c.cents / 100, days: c.paused.days };
  });
}

export function ServicePauses({ state, horse, entry, admin, act }: { state: State; horse: Row; entry: Row; admin: boolean; act: Act }) {
  const today = todayKey(), billingFrom = billingStartDay(horse, state.income);
  const [open, setOpen] = useState(false);
  const [v, setV] = useState({ from: today, to: today, reason: "", feeRule: "full" as PauseRule });
  const [ending, setEnding] = useState("");
  const { value: ownership, moved } = usePinned(seenOwnership(state, [horse.id]), open || !!ending, () => { setOpen(false); setEnding(""); setV({ from: today, to: today, reason: "", feeRule: "full" }); });
  const requestId = useFormRequest(open ? "pause" : ending ? "end:" + ending : false);
  const shown = pausesOf(entry).filter((p) => p.to >= today).sort((a, b) => a.from.localeCompare(b.from));
  const preview = open ? pausePreview(horse, entry, v.from, v.to, v.feeRule, billingFrom) : [];
  const min = today.slice(0, 7) + "-01";
  return <div className="svc-pauses">
    {moved && <p className="notice error" role="alert">{ownershipChangedText()}</p>}
    {shown.map((p) => <div className="svc-pause" key={p.id} data-pause={p.id}>
      <small><b>{entry.name}</b> · {t("pausedRange", { from: displayDate(p.from), to: displayDate(p.to), rule: t(p.feeRule === "deduct" ? "pauseRuleDeduct" : "pauseRuleFull") })}
        {p.reason ? " · " + p.reason : ""}</small>
      {admin && ending !== p.id && <button type="button" className="svc-link" onClick={() => setEnding(p.id)}>{t("endPause")}</button>}
      {admin && ending === p.id && resumeEffect(horse, entry, p.id, today, billingFrom).map((x) => <p className="small notice pause-raise" key={x.month} role="status">
        {t("endPauseRaises", { month: displayMonthName(x.month), amount: displayAmount(x.after), before: displayAmount(x.before), diff: displayAmount(x.diff) })}</p>)}
      {admin && ending === p.id && <span className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={() => setEnding("")}>{t("goBack")}</button>
        <button type="button" className="button gold svc-small" onClick={async () => {
          if (await act("horse.service.resume", horse.id, { serviceId: entry.serviceId, pauseId: p.id, ownership }, { requestId, onSpent: () => setEnding("") })) setEnding("");
        }}>{t("endPause")}</button>
      </span>}
    </div>)}
    {admin && !open && <button type="button" className="svc-link" data-pause-open={entry.serviceId} onClick={() => setOpen(true)}>{t("pauseService")} · {entry.name}</button>}
    {admin && open && <div className="svc-record svc-pause-form">
      <b className="small">{t("pauseService")} · {entry.name}</b>
      <div className="svc-two">
        <label className="field"><span>{t("pauseFrom")}</span><DateInput min={min} value={v.from} onChange={(e) => setV({ ...v, from: e.target.value, to: v.to < e.target.value ? e.target.value : v.to })} /></label>
        <label className="field"><span>{t("pauseTo")}</span><DateInput min={v.from || min} value={v.to} onChange={(e) => setV({ ...v, to: e.target.value })} /></label>
      </div>
      <label className="field"><span>{t("pauseReason")} <b>*</b></span><input maxLength={200} value={v.reason} onChange={(e) => setV({ ...v, reason: e.target.value })} /></label>
      <fieldset className="billing-start">
        <legend>{t("pauseFeeRule")}</legend>
        {(["full", "deduct"] as PauseRule[]).map((rule) => <label className="check-field" key={rule}>
          <input type="radio" name={"pause-rule-" + entry.serviceId} checked={v.feeRule === rule} onChange={() => setV({ ...v, feeRule: rule })} />
          <span className="check-field-text">{t(rule === "deduct" ? "pauseRuleDeduct" : "pauseRuleFull")}</span>
        </label>)}
      </fieldset>
      {preview.map((x) => <p className="small pause-preview" key={x.month}>
        {t("pausePreview", { month: displayMonthName(x.month), amount: displayAmount(x.amount), price: displayAmount(x.price) })}</p>)}
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={() => setOpen(false)}>{t("cancel")}</button>
        <button type="button" className="button gold svc-small" onClick={async () => {
          if (await act("horse.service.pause", horse.id, { serviceId: entry.serviceId, ...v, ownership }, { requestId, onSpent: () => setOpen(false) })) { setOpen(false); setV({ from: today, to: today, reason: "", feeRule: "full" }); }
        }}>{t("savePause")}</button>
      </div>
    </div>}
  </div>;
}
