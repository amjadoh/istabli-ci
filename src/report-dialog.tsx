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
