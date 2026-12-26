// إسطبلي (الجولة ٣٢، C-01 وC-13): خطوات التأكيد داخل بطاقة الحجز في جدول الحجوزات (services-ui.tsx StaffBookingRow): «لم يحضر» و«حضر»،
// و«إلغاء رسوم عدم الحضور»، و«رفض» الطلب بسبب اختياري. ملف بلا CSS ليُختبر عرضه ومنطقه مباشرة.
import { language, t as message } from "./i18n";
import type { Row, State } from "../functions/src/domain";
import { attendanceHolders, attendanceUndoProblem, bookingChargeVersion, movedBookingShares, noShowFeeWaiveProblem } from "../functions/src/service-commands";
import { seenOwnership } from "./ownership-pin";
import type { Ticket } from "./saved-record";
import { waiverReason } from "../functions/src/owner-transfer";
import { bookingFee } from "../functions/src/services";
import { displayAmount as money } from "./format";
/** أمر على الحجز يرسله التطبيق؛ true عند النجاح (كـ Act في services-ui.tsx). */
export type Act = (action: string, id?: string, data?: Record<string, any>, ticket?: Ticket) => Promise<boolean>;

const holderList = (shares: { name: string; amount: number }[]) => new Intl.ListFormat(language).format(shares.map((x) => shares.length > 1 ? message("holderShare", { name: x.name, amount: money(x.amount) }) : x.name));
/** إسطبلي (الجولة ٣٢، C-01): نص التأكيد قبل «لم يحضر» أو «حضر»: ثلاث صيغ (زائر، مالك خيل برسوم على كشف خيله، بلا رسوم).
 *  المبلغ هو ما يضيفه الخادم نفسه: رسوم عدم الحضور (bookingFee) أو سعر الجلسة. */
export function attendanceConfirmText(b: Row, attended: boolean, state?: State, today = "") {
  const amount = attended ? Number(b.price || 0) : bookingFee(b);
  const name = (b.who === "owner" ? b.ownerName : b.visitorName) || "";
  const base = attended ? "attendedConfirm" : "noShowConfirm";
  // إسطبلي (T-157): الحجز الفائت باسم صاحبه، ومبلغه يتبع اختيار البيع (D-021): يُذكر من يقع عليه، بقاعدة التسجيل نفسها.
  const moved = state ? holderList(attendanceHolders(state, b, attended, today, new Date().toISOString())) : "";
  const body = !(amount > 0) ? message(`${base}Free`, { name })
    : moved ? message(`${base}Moved`, { name, amount: money(amount), holders: moved })
    : b.who === "owner" ? message(`${base}Owner`, { name, amount: money(amount), horse: b.horseName || "" })
    : message(`${base}Visitor`, { name, amount: money(amount) });
  return {
    title: message(attended ? "attendedConfirmTitle" : "noShowConfirmTitle"),
    body,
    button: message(attended ? "attendedConfirmButton" : "noShowConfirmButton"),
  };
}
/* إسطبلي (الجولة ٣٢، C-01): لا يُرسل أمر الحجز نفسه مرتين أثناء انتظار الخادم (ضغطتان سريعتان على زر التأكيد). */
const sending = new Set<string>();
async function sendOnce(key: string, run: () => Promise<boolean>) {
  if (sending.has(key)) return false;
  sending.add(key);
  try { return await run(); } finally { sending.delete(key); }
}
/** إسطبلي (الجولة ٣٢، C-01): زرا «لم يحضر» و«حضر» يفتحان التأكيد فقط (onAsk)، ولا يرسلان شيئًا. */
export function AttendanceButtons({ onAsk }: { onAsk: (attended: boolean) => void }) {
  return <>
    <button type="button" className="button danger svc-small" onClick={() => onAsk(false)}>{message("noShow")}</button>
    <button type="button" className="button gold svc-small" onClick={() => onAsk(true)}>{message("attended")}</button>
  </>;
}
/** إسطبلي (الجولة ٣٢، C-01): خطوة التأكيد داخل بطاقة الحجز (مثل CancelBox): العنوان والنص بالاسم والمبلغ، و«تسجيل…» يرسل
 *  booking.attendance مرة واحدة، و«تراجع» يغلق بلا إرسال. */
export function AttendanceBox({ b, seen, state, today, attended, act, onClose }: { b: Row; seen: Pick<Seen, "ownership">; state?: State; today?: string; attended: boolean; act: Act; onClose: () => void }) {
  const copy = attendanceConfirmText(b, attended, state, today);
  return (
    <div className="svc-confirm" role="group" aria-label={copy.title}>
      <b>{copy.title}</b>
      <p>{copy.body}</p>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className={`button ${attended ? "gold" : "danger"} svc-small`}
          onClick={async () => { if (await sendOnce(`attendance:${b.id}`, () => act("booking.attendance", b.id, { attended, ownership: seen.ownership }))) onClose(); }}>{copy.button}</button>
      </div>
    </div>
  );
}
/** إسطبلي (الجولة ٣٢، C-01، الصف 189 وأحكام المدير): «إلغاء الرسوم» يظهر لإدارة الإسطبل والموظف (D-128، P-031)، في حجز «لم يحضر»
 *  برسوم غير مسددة، بالدالة نفسها التي يرفض بها الخادم (noShowFeeWaiveProblem). */
export const canWaiveFee = (state: State, role: string | undefined, b: Row, today: string) =>
  (role === "admin" || role === "employee") && b.status === "no_show" && noShowFeeWaiveProblem(state, b, today) === "";
/** سبب الإلغاء: من الحجز، أو من السجل الخاص بالفريق إن انتقل المبلغ مع الخيل (P-031). */
const cancelReason = (b: Row, record: Row, state?: State) => String(record.reason || (state ? waiverReason(state, b.horseId, b.id, record.at) : ""));
/** سطر الإلغاء بعد تسجيله، في بطاقة الحجز («حجوزاتي» وجدول الحجوزات). */
export function FeeWaiverLine({ b, state }: { b: Row; state?: State }) {
  if (!b.feeWaiver) return null;
  const reason = cancelReason(b, b.feeWaiver, state);
  return <p className="svc-line muted" role="note">{reason ? message("waiveFeeLine", { reason }) : message("waiveFeeDone")}</p>;
}
/** إسطبلي (T-153): من يُحذف عنه المبلغ إن انتقل مع الخيل، بحصة كل واحد إن قُسم. "": المبلغ على صاحب الحجز، ويصله الإشعار. */
function movedHolders(b: Row, state?: State, today?: string) {
  return holderList(state && today ? movedBookingShares(state, b, today) : []);
}
/** إسطبلي (T-153): ما رآه من فتح التأكيد، ويُثبَّت لحظة فتحه (usePinned في بطاقة الحجز): رقم ملكية الخيل، ونسخة الحجز وصاحب مبلغه (bookingChargeVersion). يُرفض الطلب إن تغيّر أحدهما. */
export type Seen = { ownership: Record<string, number>; expected?: string };
export const bookingSeen = (state: State, b: Row, today: string): Seen => ({ ownership: seenOwnership(state, [b.horseId]), expected: bookingChargeVersion(state, b, today) });
/** `state` و`today`: لمعرفة صاحب المبلغ الآن. */
type CancelBoxProps = { b: Row; seen: Seen; state?: State; today?: string; reason: string; onReason: (value: string) => void; act: Act; onClose: () => void };
/** إسطبلي (الجولة ٣٢، C-01): «إلغاء رسوم عدم الحضور» بسبب إلزامي (حتى 200 حرف، كالخادم). */
export function WaiveFeeBox({ b, seen, state, today, reason, onReason, act, onClose }: CancelBoxProps) {
  const title = message("waiveFeeTitle"), holders = movedHolders(b, state, today);
  return (
    <div className="svc-confirm" role="group" aria-label={title}>
      <b>{title}</b>
      <p>{holders ? message("waiveFeeBodyMoved", { amount: money(b.fee), holders }) : message("waiveFeeBody", { amount: money(b.fee), name: (b.who === "owner" ? b.ownerName : b.visitorName) || "" })}</p>
      <label className="field"><span>{message("reasonForCancellationRequired")}</span>
        <input value={reason} maxLength={200} required onChange={(e) => onReason(e.target.value)} /></label>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button danger svc-small" disabled={!reason.trim()}
          onClick={async () => { if (reason.trim() && await sendOnce(`waive:${b.id}`, () => act("booking.fee.waive", b.id, { reason: reason.trim(), ...seen }))) onClose(); }}>{message("waiveFeeButton")}</button>
      </div>
    </div>
  );
}
/** إسطبلي (D-139، P-085): «إلغاء الحضور» لإدارة الإسطبل والموظف، في حجز «حضر» لم يُسدد مبلغه، بدالة الخادم نفسها. */
export const canUndoAttendance = (state: State, role: string | undefined, b: Row, today: string) =>
  (role === "admin" || role === "employee") && b.status === "attended" && attendanceUndoProblem(state, b, today) === "";
/** سطر الإلغاء في بطاقة الحجز، ما دام الحجز لم يُسجَّل من جديد. */
export function AttendanceUndoneLine({ b, state }: { b: Row; state?: State }) {
  if (!b.attendanceUndone || b.status !== "confirmed") return null;
  const reason = cancelReason(b, b.attendanceUndone, state);
  return <p className="svc-line muted" role="note">{reason ? message("undoAttendanceLine", { reason }) : message("undoAttendanceDone")}</p>;
}
export function UndoAttendanceBox({ b, seen, state, today, reason, onReason, act, onClose }: CancelBoxProps) {
  const title = message("undoAttendanceTitle"), holders = movedHolders(b, state, today), name = (b.who === "owner" ? b.ownerName : b.visitorName) || "", amount = Number(b.price || 0);
  return (
    <div className="svc-confirm" role="group" aria-label={title}>
      <b>{title}</b>
      <p>{!(amount > 0) ? message("undoAttendanceFree", { name }) : holders ? message("undoAttendanceOwnerMoved", { name, amount: money(amount), holders }) : b.who === "owner" ? message("undoAttendanceOwner", { name, amount: money(amount), horse: b.horseName || "" })
        : message("undoAttendanceVisitor", { name, amount: money(amount) })}</p>
      <label className="field"><span>{message("reasonForCancellationRequired")}</span>
        <input value={reason} maxLength={200} required onChange={(e) => onReason(e.target.value)} /></label>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button danger svc-small" disabled={!reason.trim()}
          onClick={async () => { if (reason.trim() && await sendOnce(`undo:${b.id}`, () => act("booking.fee.waive", b.id, { reason: reason.trim(), undo: true, ...seen }))) onClose(); }}>{message("undoAttendanceButton")}</button>
      </div>
    </div>
  );
}
/** إسطبلي (الجولة ٣٢، C-13): «رفض» طلب الحجز يفتح صندوقًا بسبب اختياري يصل إلى booking.review ونص واتساب. */
export function RejectBox({ b, reason, onReason, act, onClose }: { b: Row; reason: string; onReason: (value: string) => void; act: Act; onClose: () => void }) {
  return (
    <div className="svc-confirm" role="group" aria-label={message("decline")}>
      <label className="field"><span>{message("reasonForDecliningOptional")}</span>
        <input value={reason} maxLength={200} onChange={(e) => onReason(e.target.value)} /></label>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button danger svc-small"
          onClick={async () => { if (await sendOnce(`reject:${b.id}`, () => act("booking.review", b.id, { decision: "reject", reason: reason.trim() }))) onClose(); }}>{message("decline")}</button>
      </div>
    </div>
  );
}

