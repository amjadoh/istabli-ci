// إسطبلي (D-127، تجربة السامسونج، الدفعة ب): إشعارات الطلبات والحجوزات والردود: من يستلمها، ونصها، وحفظها في صفحة «الإشعارات».
import test from "node:test";
import assert from "node:assert/strict";
import { pushFunctions } from "../functions/src/push-server";
import { bookingEvent, bookingTransition, pushMessage, pushRecipients, type PushEvent } from "../functions/src/push-events";
import { alertTextFor, allowedAlertKinds, feedbackResolvedAlert, pageReviewAlert } from "../functions/src/alerts";

const sid = "stable-test", base = "stables/" + sid;
function fixture() {
  const records = new Map<string, any>();
  const ref = (path: string): any => ({ path, id: path.split("/").at(-1), delete: async () => records.delete(path),
    update: async (v: any) => records.set(path, { ...records.get(path), ...v }),
    get: async () => ({ ref: ref(path), id: path.split("/").at(-1), exists: records.has(path), get: (k: string) => records.get(path)?.[k], data: () => records.get(path) }) });
  const collection = (path: string) => {
    const docs = async (field?: string, value?: string) => ({ docs: await Promise.all([...records.keys()]
      .filter((k) => k.slice(0, k.lastIndexOf("/")) === path && (!field || records.get(k)[field] === value)).map((k) => ref(k).get())) });
    return { get: () => docs(), doc: (id: string) => ref(path + "/" + id), where: (f: string, _: string, v: string) => ({ get: () => docs(f, v) }) };
  };
  const db: any = { doc: ref, collection, runTransaction: async (fn: any) => fn({ get: (r: any) => r.get(), set: (r: any, v: any) => records.set(r.path, v),
    update: (r: any, v: any) => r.update(v), create: (r: any, v: any) => { assert.ok(!records.has(r.path)); records.set(r.path, v); }, delete: (r: any) => r.delete() }) };
  const sent: { token: string; title: string; body: string }[] = [];
  const services = pushFunctions(db, { region: "x", maxInstances: 1 }, "(default)", async () => ({}), async (token, m) => { sent.push({ token, ...m.notification }); });
  const member = (id: string, role: string, extra = {}) => {
    records.set(`${base}/users/${id}`, { uid: id, role, membershipApproved: true, disabled: false, ...extra });
    records.set("pushDevices/" + id, { userId: id, token: "device-" + id, lastSeenAt: Date.now(), expiresAt: Date.now() + 86400000 });
  };
  member("boss", "admin"); member("deputy", "admin", { language: "en" }); member("staff", "employee");
  member("fahd", "owner", { ownerRecordId: "o1" }); member("agent", "viewer", { ownerRecordId: "o1" }); member("saad", "owner", { ownerRecordId: "o2" });
  member("guest", "visitor");
  const inbox = (uid: string) => [...records.entries()].filter(([k]) => k.startsWith(`${base}/users/${uid}/staffAlerts/`)).map(([, v]) => v);
  const booking = async (before: any, after: any, id = "b1", event = "ev-" + sent.length) => {
    records.set(`${base}/bookings/${id}`, after);
    await services.bookingPush.run({ id: event, time: new Date().toISOString(), params: { sid, id },
      data: { before: { data: () => before }, after: { data: () => after, ref: ref(`${base}/bookings/${id}`) } } } as any);
  };
  const request = async (before: any, after: any, event = "rq-" + sent.length) => {
    records.set(`${base}/registrationRequests/r1`, after);
    await services.boardingStatusPush.run({ id: event, time: new Date().toISOString(), params: { sid, id: "r1" },
      data: { before: { data: () => before }, after: { data: () => after, ref: ref(`${base}/registrationRequests/r1`) } } } as any);
  };
  return { records, services, sent, inbox, booking, request, ref };
}
const visit = { who: "visitor", visitorId: "guest", visitorName: "سارة", serviceName: "جلسة ركوب", date: "2030-05-06", time: "17:00", status: "confirmed", price: 200 };
const to = (sent: { token: string }[]) => sent.map((x) => x.token.replace("device-", "")).sort();

test("إلغاء الزائر حجزه يصل مالك الإسطبل ونائبه وحدهما، بالخدمة واليوم والساعة وبلا مبلغ", async () => {
  for (const status of ["cancelled", "late_cancelled"]) {
    const f = fixture();
    await f.booking(visit, { ...visit, status, cancelledByStaff: false, fee: 100 });
    assert.deepEqual(to(f.sent), ["boss", "deputy"]);
    assert.deepEqual([f.sent[0].title, f.sent[0].body], ["ألغى الزائر حجزه", "سارة: جلسة ركوب يوم 06/05/2030 الساعة 17:00."]);
    assert.equal(f.inbox("boss").length, 1);
    assert.deepEqual([f.inbox("staff").length, f.inbox("guest").length, f.inbox("fahd").length], [0, 0, 0]);
    assert.doesNotMatch(JSON.stringify(f.sent) + JSON.stringify(f.inbox("boss")), /ر\.س|SAR|100|200/);
  }
  assert.equal(bookingTransition({ ...visit, who: "owner" }, { ...visit, who: "owner", status: "cancelled", cancelledByStaff: false }), undefined);
});
test("أحداث الحجز تُحفظ في إشعارات صاحبه بلغته، والإعادة لا تكررها، ومن لا جهاز له يجدها", async () => {
  const f = fixture();
  f.records.delete("pushDevices/guest");
  await f.booking({ ...visit, status: "pending" }, visit, "b1", "same");
  await f.booking({ ...visit, status: "pending" }, visit, "b1", "same");
  assert.equal(f.sent.length, 0);
  const [row, ...rest] = f.inbox("guest");
  assert.equal(rest.length, 0);
  assert.deepEqual([row.kind, row.event, row.page, row.read, row.userId], ["request_update", "booking_confirmed", "bookings", false, "guest"]);
  assert.deepEqual(alertTextFor(row, "ar"), { title: "تأكّد حجزك", body: "حجزك: جلسة ركوب يوم 06/05/2030 الساعة 17:00." });
  assert.equal(alertTextFor(row, "en").body, "Your booking: جلسة ركوب on 06/05/2030 at 17:00.");
});
test("رفض طلب فات موعده: لا إشعار جوال متأخر، ويبقى في صفحة الإشعارات", async () => {
  const f = fixture(), past = { ...visit, date: "2020-01-01" };
  await f.booking({ ...past, status: "pending" }, { ...past, status: "rejected", rejectReason: "الميدان مغلق" });
  assert.equal(f.sent.length, 0);
  assert.match(f.inbox("guest")[0].body, /جلسة ركوب يوم 01\/01\/2020 الساعة 17:00\. السبب: الميدان مغلق$/);
});
test("D-033: إشعارات خيل المالك وطلباته تصل المالك ووكيله، لا مالكًا آخر", async () => {
  const f = fixture();
  const row = { requestType: "service_add", ownerId: "o1", applicantId: "fahd", horseName: "برق", serviceName: "حدوة", status: "pending", requestedPrice: 250 };
  for (const [status, title] of [["awaiting_owner_approval", "عرض خدمة بانتظار موافقتك"], ["approved", "فُعّلت الخدمة للخيل"], ["rejected", "رُفض طلب إضافة الخدمة"]]) {
    f.sent.length = 0;
    await f.request(row, { ...row, status, offeredPrice: 300 }, status);
    assert.deepEqual(to(f.sent), ["agent", "fahd"], status);
    assert.deepEqual([f.sent[0].title, f.sent[0].body], [title, "خدمة حدوة للخيل «برق»."]);
  }
  assert.deepEqual([f.inbox("fahd").length, f.inbox("agent").length, f.inbox("saad").length], [3, 3, 0]);
  const ride = { who: "owner", ownerId: "o1", ownerName: "فهد", horseId: "h1", horseName: "برق", serviceName: "مسبح", date: "2030-05-06", time: "09:00", status: "pending" };
  f.sent.length = 0;
  await f.booking(ride, { ...ride, status: "confirmed" });
  assert.deepEqual(to(f.sent), ["agent", "fahd"]);
  assert.equal(f.sent[0].body, "حجزك: مسبح للخيل «برق» يوم 06/05/2030 الساعة 09:00.");
  assert.deepEqual(pushRecipients({ kind: "arrears", stableId: sid, ownerId: "o1" }, [...f.records.entries()].filter(([k]) => k.startsWith(base + "/users/") && !k.includes("staffAlerts")).map(([k, v]) => ({ ...v, id: k.split("/").at(-1) }))), ["fahd", "agent"]);
});
test("طلب خدمة جديد يذكر الخيل والخدمة للإدارة، وطلب الإيواء يذكر الخيل", async () => {
  const f = fixture();
  const created = async (row: any, id: string) => { f.records.set(`${base}/registrationRequests/${id}`, row);
    await f.services.boardingPush.run({ id, time: new Date().toISOString(), params: { sid, id }, data: await f.ref(`${base}/registrationRequests/${id}`).get() } as any); };
  await created({ status: "pending", requestType: "service_add", horseName: "ريح", serviceName: "تمشية", ownerId: "o1" }, "r1");
  assert.deepEqual(to(f.sent), ["boss", "deputy", "staff"]);
  assert.equal(f.sent[0].body, "خدمة تمشية للخيل «ريح».");
  await created({ status: "pending", requestType: "boarding", horseName: "نجمة", ownerId: "guest" }, "r2");
  assert.equal(f.sent[3].body, "طلب إيواء الخيل «نجمة».");
  assert.deepEqual(f.inbox("staff").map((x) => [x.kind, x.page]), [["staff_request", "requests"], ["staff_request", "requests"]]);
});
test("إشعار الدعوة يذكر اسم الإسطبل بلغة المستلم", () => {
  const event: PushEvent = { kind: "invite_new", stableId: sid, entityId: "i", stableName: "إسطبل نجد" };
  assert.equal(pushMessage(event, "u", "t").notification.title, "دعوة من «إسطبل نجد»");
  assert.equal(pushMessage({ ...event, stableName: "Najd" }, "u", "t", 1, "en").notification.title, "Invitation from Najd");
});
test("العطل 12: رد الإسطبل على سؤال الزائر: نص الرد محفوظ له، وإشعاره باسم الرد لا «بلاغك»", async () => {
  const f = fixture();
  const alert = feedbackResolvedAlert({ id: "q1", text: "هل تستقبلون الأطفال؟", createdBy: "guest", inquiry: true, resolution: "نعم، من عمر سبع سنوات ومع ولي الأمر." }, "2026-12-22T09:00:00Z");
  assert.deepEqual([alert.title, alert.body], ["رد الإسطبل على سؤالك", "نعم، من عمر سبع سنوات ومع ولي الأمر."]);
  assert.deepEqual([alert.question, alert.answer], ["هل تستقبلون الأطفال؟", "نعم، من عمر سبع سنوات ومع ولي الأمر."]);
  const run = async (uid: string, row: any, id: string) => { f.records.set(`${base}/users/${uid}/staffAlerts/${id}`, row);
    await f.services.staffAlertPush.run({ id, time: new Date().toISOString(), params: { sid, uid, id }, data: await f.ref(`${base}/users/${uid}/staffAlerts/${id}`).get() } as any); };
  await run("guest", alert, "a1");
  assert.deepEqual(f.sent.map((x) => [x.token, x.title]), [["device-guest", "رد الإسطبل على سؤالك"]]);
  // بلاغ عادي: يبقى بلاغًا، وملاحظة الحل الداخلية لا تصل صاحبه.
  const report = feedbackResolvedAlert({ id: "p1", text: "الباب مكسور", createdBy: "guest", resolution: "ملاحظة داخلية" }, "2026-12-22T09:00:00Z");
  assert.doesNotMatch(JSON.stringify(report), /داخلية/);
  await run("guest", report, "a2");
  assert.equal(f.sent[1].title, "تم حل بلاغك");
  await run("boss", { kind: "app_feedback", inquiry: true, userId: "boss" }, "a3");
  assert.equal(f.sent[2].title, "سؤال جديد من زائر");
  assert.ok(allowedAlertKinds({ id: "guest", role: "visitor", disabled: false, membershipApproved: true }).includes("feedback_resolved"));
});
test("قرار المنصة على الصفحة العامة: الرفض بسببه، ولا يُرسل لغير مالك الإسطبل ونائبه", async () => {
  const f = fixture();
  const rejected = pageReviewAlert("boss", 2, false, "الوصف يحتاج توضيحًا.", "2026-12-22T09:00:00Z", "ar");
  assert.equal(rejected.body, "السبب: الوصف يحتاج توضيحًا. عدّل الصفحة ثم أرسلها للمراجعة مرة أخرى.");
  assert.equal(pageReviewAlert("boss", 3, true, "", "2026-12-22T09:00:00Z", "en").title, "Your stable's public page is live");
  for (const uid of ["boss", "staff"]) {
    f.records.set(`${base}/users/${uid}/staffAlerts/p`, { ...rejected, userId: uid });
    await f.services.staffAlertPush.run({ id: "p-" + uid, time: new Date().toISOString(), params: { sid, uid, id: "p" }, data: await f.ref(`${base}/users/${uid}/staffAlerts/p`).get() } as any);
  }
  assert.deepEqual(f.sent.map((x) => [x.token, x.title, x.body]), [["device-boss", "لم تُقبل الصفحة العامة للإسطبل", "السبب: الوصف يحتاج توضيحًا."]]);
});
test("تغيير الموعد يذكر الخدمة والخيل", () => {
  const moved = { who: "owner", ownerId: "o1", horseName: "برق", serviceName: "مسبح", date: "2026-12-11", time: "17:00", status: "confirmed" };
  assert.equal(pushMessage(bookingEvent("booking_moved", sid, "b", moved), "u", "t").notification.body, "موعدك الجديد لحجز مسبح للخيل «برق» يوم 11/12/2026 الساعة 17:00.");
});
