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
