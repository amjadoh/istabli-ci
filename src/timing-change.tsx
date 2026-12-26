import { useAllow } from "./member-allow";
// إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع». مالك الخيل أو وكيله يطلبه من تفاصيل خيله حين يكون موعد الإسطبل
// «يختاره مالك الخيل (أول الشهر أو آخره)»، وإدارة الإسطبل والموظف (D-128، P-020) يقبلونه أو يرفضونه في «الطلبات».
import { useState } from "react";
import { t } from "./i18n";
import { staff, type Actor, type Row, type State } from "../functions/src/domain";
import { stableSetup } from "../functions/src/stable-setup";
import { TIMING_CLOSED_HORSE_CHANGED, TIMING_CLOSED_STABLE_FIXED, TIMING_REQUEST } from "../functions/src/timing-change";
import { displayMonthName } from "./format";
import type { Act, Ask } from "./services-ui";

const timingName = (timing: unknown) => t(timing === "start" ? "boardingFeeDueStart" : "boardingFeeDueEnd");
const isOwnerSide = (a: Actor) => a.role === "owner" || a.role === "viewer";

/** حالة الطلب المختصرة (الشارة)، وسطر التفصيل تحتها. */
export function timingRequestStatus(r: Row) {
  return r.status === "pending" ? t("pendingReview") : r.status === "approved" ? t("registered")
    : r.status === "rejected" ? t("requestDeclined") : r.status === "cancelled" ? t("timingChangeCancelled") : t("timingChangeClosed");
}
export function timingRequestDetail(r: Row) {
  if (r.status === "approved") return t("timingChangeApproved", { month: displayMonthName(r.effectiveMonth) });
  if (r.status === "closed" && r.closedReason === TIMING_CLOSED_STABLE_FIXED) return t("timingChangeClosedStableFixed");
  if (r.status === "closed" && r.closedReason === TIMING_CLOSED_HORSE_CHANGED) return t("timingChangeClosedHorseChanged");
  return "";
}

/** بطاقة الطلب: في «الطلبات» عند الطرفين، وفي تفاصيل الخيل عند مالكه. إسطبلي (E-28): كل قرار فيها يُسأل عنه باسم الخيل والموعد المطلوب (كان بضغطة واحدة). */
export function TimingRequestCard({ request: r, actor, ask }: { request: Row; actor: Actor; ask: Ask }) {
  const can = useAllow();
  const pending = r.status === "pending", wanted = t("timingChangeRequested", { timing: timingName(r.toTiming) });
  const decide = (title: string, action: string, data: Record<string, unknown> = {}, danger = true) =>
    ask(title, <><bdi dir="auto">{r.horseName}</bdi> · {wanted}</>, action, r.id, data, danger);
  return <section className="card timing-request" data-status={r.status}>
    <div className="spread heading-with-pill">
      <h2>{t("timingChangeRequest")}</h2>
      <span className={"pill" + (["rejected", "closed"].includes(r.status) ? " red" : "")}>{timingRequestStatus(r)}</span>
    </div>
    <p><bdi dir="auto">{r.horseName}</bdi>{!isOwnerSide(actor) && <> · <bdi dir="auto">{r.ownerName}</bdi></>}</p>
    <p className="muted small">{t("timingChangeCurrent", { timing: timingName(r.fromTiming) })}</p>
    <p>{wanted}</p>
    {r.notes && <p><bdi dir="auto">{r.notes}</bdi></p>}
    {timingRequestDetail(r) && <p className="notice">{timingRequestDetail(r)}</p>}
    {pending && staff(actor) && can("requestsReview") && <div className="actions">
      <button className="button" onClick={() => decide(t("timingChangeApprove"), "timing.change.review", { decision: "approve" }, false)}>{t("timingChangeApprove")}</button>
      <button className="button outline" onClick={() => decide(t("declineRequest"), "timing.change.review", { decision: "reject" })}>{t("declineRequest")}</button>
    </div>}
    {pending && isOwnerSide(actor) && <div className="actions">
      <button className="button outline" onClick={() => decide(t("timingChangeCancel"), "timing.change.cancel")}>{t("timingChangeCancel")}</button>
    </div>}
  </section>;
}

/** في تفاصيل الخيل لمالكه: زر الطلب ونموذجه، أو آخر طلب للخيل بحالته. */
export function TimingChangePanel({ state, horse, actor, act, ask }: { state: State; horse: Row; actor: Actor; act: Act; ask: Ask }) {
  const can = useAllow();
  const [open, setOpen] = useState(false), [note, setNote] = useState(""), [busy, setBusy] = useState(false);
  if (!isOwnerSide(actor) || horse.ownerId !== (actor.ownerRecordId || actor.uid)) return null;
  if (!["boarding", "boarding_breeding"].includes(horse.status)) return null;
  const requests = state.registrationRequests.filter((r) => r.requestType === TIMING_REQUEST && r.horseId === horse.id)
    .sort((a, b) => String(b.createdAt || "").localeCompare(String(a.createdAt || "")));
  const pending = requests.find((r) => r.status === "pending");
  if (pending) return <TimingRequestCard request={pending} actor={actor} ask={ask} />;
  // الخيار يظهر فقط حين يختار مالك الخيل الموعد في هذا الإسطبل؛ وإلا لا طلب (والخادم يرفضه).
  if (stableSetup(state).dueTiming !== "owner_choice" || !can("timingRequest")) return null;
  const current = horse.paymentTiming === "start" ? "start" : "end";
  const wanted = current === "start" ? "end" : "start";
  const last = requests[0];
  if (!open) return <div className="timing-change">
    {last && last.status !== "cancelled" && <p className="muted small">{t("timingChangeRequest")} · {timingRequestStatus(last)}{timingRequestDetail(last) && <> · {timingRequestDetail(last)}</>}</p>}
    <button className="button outline" onClick={() => setOpen(true)}>{t("timingChangeRequest")}</button>
  </div>;
  return <form className="card timing-change-form" onSubmit={async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    try { if (await act("timing.change.request", horse.id, { timing: wanted, note })) { setOpen(false); setNote(""); } }
    finally { setBusy(false); }
  }}>
    <h2>{t("timingChangeRequest")}</h2>
    <p className="muted small">{t("timingChangeCurrent", { timing: timingName(current) })}</p>
    <p><b>{t("timingChangeRequested", { timing: timingName(wanted) })}</b></p>
    <p className="notice">{t("timingChangeHint")}</p>
    <label className="field">{t("noteToTheStable")}<textarea maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
    <div className="actions">
      <button className="button" disabled={busy}>{t("sendRequest")}</button>
      <button className="button outline" type="button" disabled={busy} onClick={() => setOpen(false)}>{t("back2")}</button>
    </div>
  </form>;
}
