import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
import {useRef,useEffect,type ReactNode} from "react";
export function ReportDialog({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
    return () => ref.current?.close();
  }, []);
  return (
    <dialog
      ref={ref}
      dir={interfaceDirection}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      aria-label={title}
    >
      <div className="modal-heading">
        <h2>{title}</h2>
        <button type="button" className="text-link" onClick={close} aria-label={t("back2")}>
          {t("back")}
        </button>
      </div>
      <div className="modal-body">{children}</div>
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
