// إسطبلي (D-021، T-091): المالك القديم لخيل انتقلت ملكيته يشوف سطر «خيل منتقل» بالمبلغ اللي عليه. الكشف محفوظ في سجل نشاطه
// (activities، يقراه بقيد ownerId نفسه)، وفيه بنوده هو بس، بدون أي بيانات للمالك الجديد.
import { t } from "./i18n";
import type { State } from "../functions/src/domain";
import { transferredAccounts } from "../functions/src/owner-transfer";
export { transferredAccounts };
import { displayAmount, displayDate } from "./format";

export function TransferredHorses({ state, ownerId }: { state: State; ownerId: string }) {
  const rows = transferredAccounts(state, ownerId).filter((x) => Number(x.outstanding) > 0 || Number(x.credit) > 0);
  if (!rows.length) return null;
  return (
    <section className="card transferred-horses" aria-label={t("transferredHorse")}>
      <h2>{t("transferredHorse")}</h2>
      {rows.map((x) => (
        <p key={x.id}>
          {t("transferredHorseLine", { horse: x.horseName, until: displayDate(x.until), amount: displayAmount(Number(x.outstanding || 0)) })}
          {Number(x.credit) > 0 && <> {t("transferredHorseCredit", { amount: displayAmount(Number(x.credit)) })}</>}
        </p>
      ))}
    </section>
  );
}
