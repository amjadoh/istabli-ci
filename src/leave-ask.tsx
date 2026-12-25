import { useEffect, useRef } from "react";
import { t } from "./i18n";
/**
 * إسطبلي (الجولة ٣٣، م١-06، جوال سامسونج): السؤال يُرسم أول النافذة، فكان بعد رجوع أندرويد في أسفل نموذج طويل (الدفعة، ونماذج FormView)
 * خارج الشاشة، فيظن صاحب الإسطبل أن الرجوع لا يعمل. الآن يلتصق بأعلى ما يُرى من النافذة (sticky داخل منطقة التمرير)، ويُمرَّر إليه
 * ويُركَّز زر «متابعة الكتابة» (الخيار الآمن) عند فتحه.
 */
export const LEAVE_ASK_STYLE = { position: "sticky", top: 0, zIndex: 5 } as const;
export function revealLeaveAsk(box: Pick<HTMLElement, "scrollIntoView" | "querySelector"> | null) {
  if (!box) return;
  box.scrollIntoView?.({ block: "nearest" });
  box.querySelector<HTMLButtonElement>("[data-leave-keep]")?.focus({ preventScroll: true });
}
/** إسطبلي (الجولة ٣٢، B-27، الصف 102): «تجاهل ما كتبته؟» قبل ترك مدخلات الدفعة. */
export function LeaveAsk({ onDiscard, onKeep }: { onDiscard: () => void; onKeep: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { revealLeaveAsk(box.current); }, []);
  return (
    <div ref={box} style={LEAVE_ASK_STYLE} className="notice warning leave-ask" role="alertdialog" aria-label={t("discardChangesQuestion")}>
      <b>{t("discardChangesQuestion")}</b>
      <div className="actions">
        <button type="button" className="button danger" onClick={onDiscard}>{t("discardChanges")}</button>
        <button type="button" className="button outline" data-leave-keep="" onClick={onKeep}>{t("keepEditing")}</button>
      </div>
    </div>
  );
}
