import type { Actor, Row } from "../functions/src/domain";
import { ownsBooking, slotStart } from "../functions/src/services";

export function StopReview({ bookings }: { bookings: Row[] }) {
  return <div className="svc-confirm" role="alert">
    <b>عدد الحجوزات التي ستُلغى دون رسوم: {bookings.length}</b>
    {bookings.length > 0 && <details><summary>عرض الحجوزات</summary><ul>
      {bookings.map(b => <li key={b.id}><bdi>{b.date} · {b.time}</bdi> · {b.horseName || b.visitorName || b.serviceName}</li>)}
    </ul></details>}
    <p>يظهر الإلغاء داخل التطبيق. تواصل مباشرة مع أصحاب الحجوزات المسجلة يدويًا.</p>
  </div>;
}

export function StoppedBookingNotices({ bookings, actor, now = Date.now() }: {
  bookings: Row[]; actor: Actor; now?: number;
}) {
  const affected = bookings.filter(b => b.status === "cancelled" && b.serviceStopped &&
    ownsBooking(actor, b) && slotStart(b.date, b.time) > now);
  if (!affected.length) return null;
  return <section className="card" role="status" aria-label="تغييرات حجوزاتك">
    <b>ألغى الإسطبل المواعيد التالية بسبب إيقاف الخدمة. الإلغاء دون رسوم.</b>
    <ul>{affected.map(b => <li key={b.id}>{b.serviceName} · <bdi>{b.date} · {b.time}</bdi>{b.horseName && " · " + b.horseName}</li>)}</ul>
  </section>;
}
