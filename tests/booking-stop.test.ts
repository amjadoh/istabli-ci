import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { StopReview, StoppedBookingNotices } from "../src/booking-stop";
import type { Actor } from "../functions/src/domain";

const visit = { id: "visit", who: "visitor", visitorId: "u1", status: "cancelled", serviceStopped: true,
  date: "2026-11-10", time: "17:00", serviceName: "زيارة تجريبية" };
const horse = { ...visit, id: "horse", who: "owner", ownerId: "o1", serviceName: "حصة خيل تجريبية" };
const now = Date.parse("2026-11-09T11:00:00Z");
const actor: Actor = { uid: "u1", displayName: "عضو", role: "owner", ownerRecordId: "o1" };

test("the stop review shows the precise affected count and identifiable appointments", () => {
  const html = renderToStaticMarkup(createElement(StopReview, { bookings: [visit, horse] }));
  assert.match(html, /دون رسوم: 2/);
  assert.match(html, /زيارة تجريبية/);
  assert.match(html, /حصة خيل تجريبية/);
  // إسطبلي (العطل 74): بصيغة التطبيق وفي سطر واحد (كانت «2026-11-10»).
  assert.match(html.replace(/[\u2066-\u2069]/g, ""), /<bdi dir="ltr" class="one-line">10\/11\/2026 · 17:00<\/bdi>/);
});

test("the in-app cancellation notice follows visitor and horse ownership, date and status", () => {
  const bookings = [visit, horse, { ...visit, id: "other", visitorId: "u2", serviceName: "زائر آخر" },
    { ...visit, id: "past", date: "2026-11-08", serviceName: "انتهى" },
    { ...visit, id: "self", serviceStopped: false, serviceName: "ألغاه الزائر" }];
  const render = (a: Actor) => renderToStaticMarkup(createElement(StoppedBookingNotices, { actor: a, bookings, now }));
  const owner = render(actor);
  assert.match(owner, /زيارة تجريبية/);
  assert.match(owner, /حصة خيل تجريبية/);
  assert.equal(owner.replace(/[\u2066-\u2069]/g, "").split('class="one-line">10/11/2026 · 17:00<').length - 1, 2);
  assert.doesNotMatch(owner, /زائر آخر|انتهى|ألغاه الزائر/);
  assert.doesNotMatch(render({ ...actor, role: "visitor" }), /حصة خيل تجريبية/);
  assert.match(render({ ...actor, role: "visitor" }), /زيارة تجريبية/);
  assert.equal(render({ ...actor, role: "employee" }), "");
});
