// إسطبلي (C-21، D-142): نافذة الموافقة على عرض الإيواء. ما تعرضه هو ما يُرسل معه: رقم نسخة العرض، ويوم الرياض الذي حُسبت عليه أول الرسوم. لو تغيّر أحدهما وهي مفتوحة
// (عدّله الإسطبل، أو مضى منتصف الليل) تعرض القيم الجديدة قبل أن تُرسل الموافقة، والخادم يرفض ما لم يُعرض.
import { useState } from "react";
import { offerVersion, type Row } from "../functions/src/domain";
import { firstAmountChanged } from "../functions/src/boarding-offer";
import { displayAmount, displayMonthName } from "./format";
import { boardingOfferMonth } from "./offer-month";
import { requestServicesText, type Act } from "./services-ui";
import { t } from "./i18n";

export function AcceptOffer({ request, live, today, visitor, act, onDone }: { request: Row; /** الطلب كما هو الآن، أو لا شيء إن لم يعد له. */ live: () => Row | undefined; today: () => string;
  visitor: boolean; act: Act; onDone: () => void }) {
  const [shown, setShown] = useState({ r: request, day: today() }), [note, setNote] = useState(""), [busy, setBusy] = useState(false), { r, day } = shown;
  /** تغيّر المعروض؟ يعرض الجديد ويقول ذلك. */
  const refreshed = () => {
    const now = live(), date = today();
    if (!now || now.status !== "awaiting_owner_approval") { setNote(t("offerNoLonger")); return true; }
    if (offerVersion(now) === offerVersion(r) && !firstAmountChanged(now, day, date)) return false;
    setShown({ r: now, day: date }); setNote(t("offerFigures"));
    return true;
  };
  const accept = async () => {
    if (busy || refreshed()) return;
    setBusy(true);
    try { if (await act("request.accept", r.id, { expectedOffer: offerVersion(r), expectedDay: day })) onDone(); else refreshed(); } finally { setBusy(false); }
  };
  return <>
    {note && <p className="notice warning" role="alert">{note}</p>}
    <p><bdi dir="auto">{r.horseName}</bdi> · {t("AppText37", { value4: displayMonthName([String(r.billingStartMonth || ""), day.slice(0, 7)].sort().pop()!), value1: displayAmount(r.boardingFee),
      value5: t(r.paymentTiming === "start" ? "acceptDueStart" : "acceptDueEnd"), value2: r.services?.length ? t("AppText12", { value1: requestServicesText(r) }) : "",
      value3: (" " + boardingOfferMonth(r, day)).trimEnd() + (visitor ? t("afterApprovalYouBecomeAHorseOwner") : "") })}</p>
    <div className="actions confirm-actions">
      <button type="button" className="button gold" disabled={busy} onClick={() => void accept()}>{t("confirmAction")}</button>
      <button type="button" className="button outline" onClick={onDone}>{t("goBack")}</button>
    </div>
  </>;
}
