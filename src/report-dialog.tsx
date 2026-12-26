import { ArrowRight } from "lucide-react";
import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
import {useRef,useEffect,useState,type ReactNode,type RefObject} from "react";
import { LeaveAsk } from "./leave-ask";
import { countsAsTyped, keepWindow, registerWindow, typedGuard } from "./open-windows";
/** إغلاق النافذة: `false` = بقيت مفتوحة (أثناء الحفظ مثلًا). */
export type CloseWindow = () => unknown;
/**
 * إسطبلي (العطلان 60 و61، D-131): نافذة مسجّلة في open-windows: زر رجوع أندرويد وضغط الإشعار يغلقانها، وإن كُتب فيها شيء لم يُحفظ تسأل
 * «تجاهل ما كتبته؟» أولًا، بأي طريق أُغلقت (زر الرجوع، Escape، رجوع الجوال). `guard: false` لنافذة تسأل بنفسها (نموذج App، والكشف) أو للدخول.
 */
export function useGuardedWindow(ref: RefObject<HTMLElement | null>, close: CloseWindow, guard = true) {
  const [asking, setAsking] = useState(false), typed = useRef(typedGuard()), latest = useRef(close);
  latest.current = close;
  const request = useRef(() => {
    if (guard && typed.current.dirty()) { setAsking(true); return false; }
    return latest.current() !== false;
  });
  useEffect(() => {
    const box = ref.current, fields = typed.current;
    const on = (note: (el: any) => void) => (event: Event) => { const el = event.target as any; if (guard && countsAsTyped(el)) note(el); };
    const touched = on(fields.touched), changed = on(fields.changed);
    box?.addEventListener("focusin", touched); box?.addEventListener("input", changed); box?.addEventListener("change", changed);
    const leave = registerWindow({ close: () => request.current(), saved: () => { fields.saved(); setAsking(false); } });
    return () => { leave(); box?.removeEventListener("focusin", touched); box?.removeEventListener("input", changed); box?.removeEventListener("change", changed); };
  }, []);
  const ask = asking && <LeaveAsk onKeep={() => { keepWindow(); setAsking(false); }} onDiscard={() => { typed.current.saved(); setAsking(false); latest.current(); }} />;
  return { ask, request: () => { request.current(); } };
}
export function ReportDialog({
  title,
  children,
  close,
  guard = true,
  closeLabel,
}: {
  title: string;
  children: ReactNode;
  close: CloseWindow;
  /** نص زر الإغلاق حين لا يكون «رجوع»، مثل «التجهيز لاحقًا». */
  closeLabel?: string;
  /** false: النافذة تسأل بنفسها عن المكتوب (نموذج App والكشف)، أو لا يُحفظ ما فيها (الدخول). */
  guard?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  const { ask, request } = useGuardedWindow(ref, close, guard);
  return (
    <dialog
      ref={ref}
      dir={interfaceDirection}
      onCancel={(e) => {
        e.preventDefault();
        request();
      }}
      aria-label={title}
    >
      <div className="modal-heading">
        <button type="button" className="text-link" onClick={request} aria-label={closeLabel || t("back2")}>
          {closeLabel || <><ArrowRight size={15} aria-hidden="true" /> {t("back")}</>}
        </button>
        <h2>{title}</h2>
      </div>
      <div className="modal-body">{ask}{children}</div>
    </dialog>
  );
}
/**
 * إسطبلي (الجولة ٣٢، E-25 وA-04): رسالة النجاح والخطأ ومؤشر التنفيذ في الطبقة العليا (popover)، فتظهر فوق النافذة المفتوحة
 * (`showModal` يضع النافذة في الطبقة العليا وما خارجها تحتها). متصفح بلا popover يعرضها كما كانت.
 */
export function TopLayerStatus({ className, role, children }: { className: string; role: "status" | "alert"; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current as (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void }) | null;
    try { el?.showPopover?.(); } catch { /* مفتوحة أصلًا أو غير مدعومة. */ }
    return () => { try { el?.hidePopover?.(); } catch { /* أُغلقت. */ } };
  }, []);
  return <div ref={ref} popover="manual" className={className} role={role}>{children}</div>;
}
/** إسطبلي (D-127): إشارة داخل التطبيق لما وصل وهو مفتوح (دعوة، أو حدث طلب أو حجز، أو رد). أعلى الشاشة، وتختفي بعد عشر ثوانٍ. */
export function ArrivalNotice({ title, body, onOpen, onDismiss }: { title: string; body: string; onOpen: () => void; onDismiss: () => void }) {
  const dismiss = useRef(onDismiss);
  dismiss.current = onDismiss;
  useEffect(() => { const timer = setTimeout(() => dismiss.current(), 10000); return () => clearTimeout(timer); }, []);
  return <TopLayerStatus className="toast arrival-notice" role="status">
    <span><b>{title}</b><span><bdi dir="auto">{body}</bdi></span></span>
    <button type="button" onClick={onOpen}>{t("openArrival")}</button>
    <button type="button" aria-label={t("close")} onClick={onDismiss}>×</button>
  </TopLayerStatus>;
}
