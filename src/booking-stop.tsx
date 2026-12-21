import { t } from "./i18n";
import type { Actor, Row } from "../functions/src/domain";
import { ownsBooking, slotStart } from "../functions/src/services";

export function StopReview({ bookings }: { bookings: Row[] }) {
  return <div className="svc-confirm" role="alert">
    <b>{t("bookingsThatWillBeCancelledWithoutFees")} {bookings.length}</b>
    {bookings.length > 0 && <details><summary>{t("viewBookings")}</summary><ul>
      {bookings.map(b => <li key={b.id}><bdi>{b.date} · {b.time}</bdi> · {b.horseName || b.visitorName || b.serviceName}</li>)}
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
    <ul>{affected.map(b => <li key={b.id}>{b.serviceName} · <bdi>{b.date} · {b.time}</bdi>{b.horseName && " · " + b.horseName}</li>)}</ul>
  </section>;
}
