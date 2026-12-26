// إسطبلي (T-157، D-148 بند 5): الخيل انتقل والنموذج مفتوح، والمكتوب باقٍ. من يُسجَّل عليه المبلغ يُعرض باسمه ويُؤكَّد بزر غير زر الحفظ، ومكان الزر يبقى بعد تأكيده فلا يقع الحفظ تحت ضغطة ثانية.
import { t } from "./i18n";
import type { OwnerCheck } from "./ownership-pin";
export function OwnerConfirm({ check, onConfirm, disabled }: { check: OwnerCheck | null; onConfirm: (key: string) => void; disabled?: boolean }) {
  if (!check?.moved.length) return null;
  return <div className="notice warning owner-confirm" role="alert">
    {check.moved.map((x, i) => <p key={i}>{t("ownerMovedLine", { horse: x.horse, from: x.from || t("stable"), to: x.to || t("stable") })}</p>)}
    <p>{t("ownerMovedTarget", { name: check.holder })}</p>
    <button type="button" className="button outline" disabled={disabled || check.ready} onClick={() => onConfirm(check.key)}>{t(check.ready ? "ownerNameConfirmed" : "confirmOwnerName", { name: check.holder })}</button>
  </div>;
}
/** نص زر الحفظ: باسم المالك ما دام الخيل انتقل بعد فتح النموذج. */
export const saveOnOwner = (check: OwnerCheck | null, label: string) => check?.moved.length ? t("saveOnOwner", { name: check.holder }) : label;
