// إسطبلي (الجولة ٣٢، C-01 وC-13): خطوات التأكيد داخل بطاقة الحجز في جدول الحجوزات (services-ui.tsx StaffBookingRow): «لم يحضر» و«حضر»،
// و«إلغاء رسوم عدم الحضور»، و«رفض» الطلب بسبب اختياري. ملف بلا CSS ليُختبر عرضه ومنطقه مباشرة.
import { t as message } from "./i18n";
import type { Row, State } from "../functions/src/domain";
import { attendanceUndoProblem, noShowFeeWaiveProblem } from "../functions/src/service-commands";
import { bookingFee } from "../functions/src/services";
import { displayAmount as money } from "./format";
/** أمر على الحجز يرسله التطبيق؛ true عند النجاح (كـ Act في services-ui.tsx). */
export type Act = (action: string, id?: string, data?: Record<string, any>) => Promise<boolean>;

/** إسطبلي (الجولة ٣٢، C-01): نص التأكيد قبل «لم يحضر» أو «حضر»: ثلاث صيغ (زائر، مالك خيل برسوم على كشف خيله، بلا رسوم).
 *  المبلغ هو ما يضيفه الخادم نفسه: رسوم عدم الحضور (bookingFee) أو سعر الجلسة. */
export function attendanceConfirmText(b: Row, attended: boolean) {
  const amount = attended ? Number(b.price || 0) : bookingFee(b);
  const name = (b.who === "owner" ? b.ownerName : b.visitorName) || "";
  const base = attended ? "attendedConfirm" : "noShowConfirm";
  const body = !(amount > 0) ? message(`${base}Free`, { name })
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
export function AttendanceBox({ b, attended, act, onClose }: { b: Row; attended: boolean; act: Act; onClose: () => void }) {
  const copy = attendanceConfirmText(b, attended);
  return (
    <div className="svc-confirm" role="group" aria-label={copy.title}>
      <b>{copy.title}</b>
      <p>{copy.body}</p>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className={`button ${attended ? "gold" : "danger"} svc-small`}
          onClick={async () => { if (await sendOnce(`attendance:${b.id}`, () => act("booking.attendance", b.id, { attended }))) onClose(); }}>{copy.button}</button>
      </div>
    </div>
  );
}
/** إسطبلي (الجولة ٣٢، C-01، الصف 189 وأحكام المدير): «إلغاء الرسوم» يظهر لإدارة الإسطبل والموظف (D-128، P-031)، في حجز «لم يحضر»
 *  برسوم غير مسددة، بالدالة نفسها التي يرفض بها الخادم (noShowFeeWaiveProblem). */
export const canWaiveFee = (state: State, role: string | undefined, b: Row, today: string) =>
  (role === "admin" || role === "employee") && b.status === "no_show" && noShowFeeWaiveProblem(state, b, today) === "";
/** سطر الإلغاء بعد تسجيله، في بطاقة الحجز («حجوزاتي» وجدول الحجوزات). */
export const FeeWaiverLine = ({ b }: { b: Row }) =>
  b.feeWaiver ? <p className="svc-line muted" role="note">{b.feeWaiver.reason ? message("waiveFeeLine", { reason: b.feeWaiver.reason }) : message("waiveFeeDone")}</p> : null;
/** إسطبلي (الجولة ٣٢، C-01): «إلغاء رسوم عدم الحضور» بسبب إلزامي (حتى 200 حرف، كالخادم). */
export function WaiveFeeBox({ b, reason, onReason, act, onClose }: { b: Row; reason: string; onReason: (value: string) => void; act: Act; onClose: () => void }) {
  const title = message("waiveFeeTitle");
  return (
    <div className="svc-confirm" role="group" aria-label={title}>
      <b>{title}</b>
      <p>{message("waiveFeeBody", { amount: money(b.fee), name: (b.who === "owner" ? b.ownerName : b.visitorName) || "" })}</p>
      <label className="field"><span>{message("reasonForCancellationRequired")}</span>
        <input value={reason} maxLength={200} required onChange={(e) => onReason(e.target.value)} /></label>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button danger svc-small" disabled={!reason.trim()}
          onClick={async () => { if (reason.trim() && await sendOnce(`waive:${b.id}`, () => act("booking.fee.waive", b.id, { reason: reason.trim() }))) onClose(); }}>{message("waiveFeeButton")}</button>
      </div>
    </div>
  );
}
/** إسطبلي (D-139، P-085): «إلغاء الحضور» لإدارة الإسطبل والموظف، في حجز «حضر» لم يُسدد مبلغه، بدالة الخادم نفسها. */
export const canUndoAttendance = (state: State, role: string | undefined, b: Row, today: string) =>
  (role === "admin" || role === "employee") && b.status === "attended" && attendanceUndoProblem(state, b, today) === "";
/** سطر الإلغاء في بطاقة الحجز، ما دام الحجز لم يُسجَّل من جديد. */
export const AttendanceUndoneLine = ({ b }: { b: Row }) =>
  b.attendanceUndone && b.status === "confirmed" ? <p className="svc-line muted" role="note">{b.attendanceUndone.reason ? message("undoAttendanceLine", { reason: b.attendanceUndone.reason }) : message("undoAttendanceDone")}</p> : null;
export function UndoAttendanceBox({ b, reason, onReason, act, onClose }: { b: Row; reason: string; onReason: (value: string) => void; act: Act; onClose: () => void }) {
  const title = message("undoAttendanceTitle"), name = (b.who === "owner" ? b.ownerName : b.visitorName) || "", amount = Number(b.price || 0);
  return (
    <div className="svc-confirm" role="group" aria-label={title}>
      <b>{title}</b>
      <p>{!(amount > 0) ? message("undoAttendanceFree", { name }) : b.who === "owner" ? message("undoAttendanceOwner", { name, amount: money(amount), horse: b.horseName || "" })
        : message("undoAttendanceVisitor", { name, amount: money(amount) })}</p>
      <label className="field"><span>{message("reasonForCancellationRequired")}</span>
        <input value={reason} maxLength={200} required onChange={(e) => onReason(e.target.value)} /></label>
      <div className="svc-acts">
        <button type="button" className="button outline svc-small" onClick={onClose}>{message("goBack")}</button>
        <button type="button" className="button danger svc-small" disabled={!reason.trim()}
          onClick={async () => { if (reason.trim() && await sendOnce(`undo:${b.id}`, () => act("booking.fee.waive", b.id, { reason: reason.trim(), undo: true, expected: String(b.updatedAt || "") }))) onClose(); }}>{message("undoAttendanceButton")}</button>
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

