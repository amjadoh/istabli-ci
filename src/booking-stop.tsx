import { t } from "./i18n";
import { displayDate } from "./format";
import type { Actor, Row } from "../functions/src/domain";
import { ownsBooking, slotStart } from "../functions/src/services";

/** إسطبلي (العطل 74): التاريخ بصيغة التطبيق «24/12/2026 · 11:00»، ولا ينقسم سطرين. */
const When = ({ booking }: { booking: Row }) => <bdi dir="ltr" className="one-line">{displayDate(booking.date)} · {booking.time}</bdi>;

export function StopReview({ bookings }: { bookings: Row[] }) {
  return <div className="svc-confirm" role="alert">
    <b>{t("bookingsThatWillBeCancelledWithoutFees")} {bookings.length}</b>
    {bookings.length > 0 && <details><summary>{t("viewBookings")}</summary><ul>
      {bookings.map(b => <li key={b.id}><When booking={b}/> · {b.horseName || b.visitorName || b.serviceName}</li>)}
    </ul></details>}
    <p>{t("theAppShowsTheCancellationContactPeople")}</p>
  </div>;
}

export function StoppedBookingNotices({ bookings, actor, now = Date.now() }: {
  bookings: Row[]; actor: Actor; now?: number;
}) {
  const affected = bookings.filter(b => b.status === "cancelled" && b.serviceStopped &&
    ownsBooking(actor, b) && slotStart(b.date, b.time) > now);
  if (!affected.length) return null;
  return <section className="card" role="status" aria-label={t("changesToYourBookings")}>
    <b>{t("theStablePausedThisServiceAndCancelled")}</b>
    <ul>{affected.map(b => <li key={b.id}>{b.serviceName} · <When booking={b}/>{b.horseName && " · " + b.horseName}</li>)}</ul>
  </section>;
}
