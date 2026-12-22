// إسطبلي (D-021، T-091): المالك القديم لخيل انتقلت ملكيته يشوف سطر «خيل منتقل» بالمبلغ اللي عليه. الكشف محفوظ في سجل نشاطه
// (activities، يقراه بقيد ownerId نفسه)، وفيه بنوده هو بس، بدون أي بيانات للمالك الجديد.
import { t } from "./i18n";
import type { State, Row } from "../functions/src/domain";
import { TRANSFERRED_ACCOUNT } from "../functions/src/owner-transfer";
import { displayAmount, displayDate } from "./format";

/** خيل رجع لنفس المالك (أ←ب←أ) ما يطلع له «خيل منتقل»: كشفه صار في الخيل نفسه، والسطر المحفوظ قديم (كان يطلع المبلغ مرتين). */
export const transferredAccounts = (s: Pick<State, "activities" | "horses">, ownerId: string) =>
  ((s.activities || []) as Row[]).filter((x) => x.action === TRANSFERRED_ACCOUNT && x.ownerId === ownerId &&
    !(s.horses || []).some((h) => h.id === x.horseId && String(h.ownerId) === String(ownerId)))
    .sort((a, b) => String(a.horseName).localeCompare(String(b.horseName)));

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
