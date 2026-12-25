// إسطبلي (الجولة السادسة، الدفعة ب، D-131): الدعوات (32، 54، حكم 4)، ونوع عضوية مالك له خيل (52)، وإشعارات الإخفاء وحل البلاغ وقبول الدعوة،
// ووسوم درج الجوال (63)، وسطور «سجل العمليات» (48). الخادم بقاعدة بيانات مصطنعة، بلا اتصال.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { Timestamp } from "firebase-admin/firestore";
import { layerFunctions } from "../functions/src/layers";
import { pushFunctions } from "../functions/src/push-server";
import { eventTag, eventText, INBOX_EVENTS, pushCopy, pushRecipients, STORED_ALERTS, type PushKind } from "../functions/src/push-events";
import { tagMatches, topicTag } from "../functions/src/push-topics";
import { canRemoveMember, memberTypeLocked, MEMBER_TYPE_HAS_HORSES } from "../functions/src/visibility-guards";
import { activityDetail } from "../functions/src/activity-detail";
import { emptyState } from "../functions/src/domain";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { displayDate } from "../src/format";
import { activityDetailText, activityLabel, actionLabel } from "../src/action-labels";

const sid = "stable_alpha";
process.env.PLATFORM_ADMIN_EMAILS = "chief@example.test";
function server() {
  const rows = new Map<string, Record<string, any>>();
  const doc = (path: string): any => ({ path, id: path.split("/").pop(), collection: (key: string) => collection(path + "/" + key), get: async () => snap(path) });
  const match = (value: any, [, op, wanted]: any) => op === "in" ? wanted.includes(value) : value === wanted;
  const query = (base: string, filters: [string, string, any][]): any => ({ base, filters, where: (f: string, op: string, v: any) => query(base, [...filters, [f, op, v]]), limit: () => query(base, filters),
    orderBy: () => query(base, filters), get: async () => list({ base, filters }) });
  const collection = (base: string): any => ({ ...query(base, []), doc: (id: string) => doc(base + "/" + id) });
  const snap = (p: string) => ({ id: p.split("/").pop(), ref: doc(p), exists: rows.has(p), data: () => rows.get(p), get: (k: string) => rows.get(p)?.[k] });
  const list = (q: any) => { const docs = [...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === q.base && q.filters.every((f: any) => match(rows.get(p)?.[f[0]], f))).map(snap);
    return { docs, size: docs.length, empty: !docs.length }; };
  const put = (r: any, v: any, o?: any) => rows.set(r.path, o?.merge ? { ...rows.get(r.path), ...v } : v);
  const tx = { get: async (r: any) => (r.path ? snap(r.path) : list(r)), set: put, update: (r: any, v: any) => put(r, v, { merge: true }), delete: (r: any) => rows.delete(r.path),
    create: (r: any, v: any) => { assert.ok(!rows.has(r.path), "موجودة: " + r.path); put(r, v); } };
  const db = { doc, collection, runTransaction: (fn: any) => fn(tx) };
  const verify = async (r: any) => ({ u: { uid: r.auth.uid, email: r.auth.uid + "@example.test", displayName: r.auth.uid },
    identity: { email: r.auth.uid + "@example.test", emailVerified: true, signInProvider: "google.com", linkedProviders: ["google.com"] } }) as any;
  const api = layerFunctions(db as any, {}, verify);
  const member = (uid: string, role: string, extra = {}, stable = sid) => rows.set(`stables/${stable}/users/${uid}`, { email: uid + "@example.test", displayName: uid, role, membershipApproved: true, disabled: false, ...extra });
  const run = (name: keyof typeof api, uid: string, data: any) => (api[name] as any).run({ auth: { uid, token: { email_verified: true, email: uid + "@example.test" } }, data });
  return { rows, db, verify, member, run, under: (prefix: string) => [...rows].filter(([p]) => p.startsWith(prefix)) };
}
function stable() {
  const s = server();
  s.rows.set("stables/" + sid, { name: "نجد", city: "الرياض" });
  s.member("boss", "admin", { primary: true }); s.member("deputy", "admin"); s.member("staff", "employee");
  return s;
}
const invite = (s: ReturnType<typeof stable>, uid: string, data: any) => s.run("stableInvites", uid, { action: "create", stableId: sid, ...data });
const openInvites = async (s: ReturnType<typeof stable>, uid = "boss") => (await s.run("stableInvites", uid, { action: "list", stableId: sid })).open;

test("32: دعوة موظف أُوقف أو تغيّرت عضويته لا تظهر للإدارة، ومعاينتها غير صالحة مثل قبولها", async () => {
  const s = stable();
  const { token, id } = await invite(s, "staff", { role: "owner", label: "فهد" });
  assert.deepEqual((await openInvites(s)).map((x: any) => x.id), [id]);
  assert.equal((await s.run("invitePreview", "guest", { token })).valid, true);
  for (const change of [{ disabled: true }, { deleted: true }, { role: "visitor" }]) {
    s.member("staff", "employee", change);
    assert.deepEqual(await openInvites(s), [], JSON.stringify(change));
    assert.equal((await s.run("invitePreview", "guest", { token })).valid, false);
    await assert.rejects(() => s.run("inviteAccept", "guest", { token }), /لم يعد صالحًا/);
  }
});
test("54: دعوة قُبلت تخرج من «بانتظار القبول»", async () => {
  const s = stable();
  const { token } = await invite(s, "boss", { role: "viewer", ownerRecordId: "", label: "نورة" }).catch(() => invite(s, "boss", { role: "employee", label: "نورة" }));
  await s.run("inviteAccept", "guest", { token });
  assert.deepEqual(await openInvites(s), []);
  assert.equal((await s.run("stableInvites", "boss", { action: "list", stableId: sid })).used.length, 1);
});
test("حكم 4: دعوة ثانية لنفس البريد والنوع تنبّه أولًا، وبالتأكيد تلغي القديمة. ونوع آخر أو بريد آخر بلا تنبيه، والنص لا يذكر حسابًا مسجّلًا", async () => {
  const s = stable();
  const first = await invite(s, "boss", { role: "employee", recipientEmail: "Sami@Example.test" });
  const again = { role: "employee", recipientEmail: "sami@example.test" };
  const error: any = await invite(s, "deputy", again).then(() => null, (e: any) => e);
  assert.equal(error?.details?.duplicateInvite, true);
  assert.doesNotMatch(error.message, /مسجّل|حساب|@/);
  assert.match(renderServerMessage(describeServerMessage(error.message), "en")!, /open invitation for this email/);
  assert.equal(s.rows.get("invites/" + first.id)!.status, "open", "التنبيه وحده لا يلغي شيئًا");
  assert.equal((await openInvites(s)).length, 1);
  await invite(s, "boss", { role: "owner", recipientEmail: "sami@example.test" });
  await invite(s, "boss", { role: "employee", recipientEmail: "other@example.test" });
  const second = await invite(s, "deputy", { ...again, replaceEmail: true });
  assert.equal(s.rows.get("invites/" + first.id)!.status, "revoked");
  assert.equal(s.rows.get("invites/" + second.id)!.status, "open");
  assert.equal((await openInvites(s)).length, 3);
});
test("52: مالك له خيل نشط لا يتغيّر نوع عضويته، وبعد خروج خيله يتغيّر، وغيره كالمعتاد", () => {
  const owner = { id: "u1", role: "owner", ownerRecordId: "rec1" }, horses = [{ id: "h", ownerId: "rec1", status: "boarding" }];
  assert.equal(memberTypeLocked(horses, owner), true);
  assert.equal(canRemoveMember({ horses }, owner), false, "مثل منع إزالته");
  assert.equal(memberTypeLocked([{ ...horses[0], ownerId: "u1" }], { id: "u1", role: "owner" }), true, "حساب بلا سجل مستقل");
  assert.equal(memberTypeLocked([{ ...horses[0], status: "archived" }], owner), false);
  assert.equal(memberTypeLocked([{ ...horses[0], ownerId: "rec2" }], owner), false);
  for (const role of ["viewer", "employee", "visitor"]) assert.equal(memberTypeLocked(horses, { ...owner, role }), false, role);
  assert.match(renderServerMessage(describeServerMessage(MEMBER_TYPE_HAS_HORSES), "en")!, /active horse/);
  const update = readFileSync("functions/src/index.ts", "utf8").split('} else if (action === "update") {')[1].split("tx.update(ref, {")[0];
  assert.match(update, /if \(data\.role !== member\.role && member\.role === "owner"\) \{[\s\S]*ensure\(!memberTypeLocked\(/);
});

test("إخفاء المنصة للصفحة: إشعار لمالك الإسطبل ونائبه بالسبب، ولا يصل الموظف ولا موقوفًا، وسطر في السجل بلا هوية المشرف", async () => {
  const s = stable();
  s.member("off", "admin", { disabled: true });
  await s.run("platformAdmin", "chief", { action: "hide", stableId: sid, reason: "صورة الغلاف غير مناسبة." });
  const alerts = [...s.rows].filter(([p]) => p.includes("/staffAlerts/"));
  assert.deepEqual(alerts.map(([p]) => p.split("/")[3]).sort(), ["boss", "deputy"]);
  for (const [, x] of alerts) { assert.equal(x.kind, "page_hidden"); assert.match(x.texts.ar.body, /السبب: صورة الغلاف غير مناسبة\. عدّل/); assert.match(x.texts.en.title, /hidden/); }
  assert.ok(STORED_ALERTS.has("page_hidden"));
  assert.equal(eventText({ kind: "page_hidden", stableId: sid, reason: "السبب هنا" }).body, "السبب: السبب هنا");
  const log = s.under(`stables/${sid}/activities/`).map(([, x]) => x);
  assert.deepEqual(log.map((x) => [x.action, x.performedBy, x.performedByName]), [["page.hidden", "platform", "إدارة المنصة"]]);
  assert.doesNotMatch(JSON.stringify(log), /chief|@/);
});
test("P-079: إيقاف المنصة للإسطبل: إشعار لمالك الإسطبل ونائبه بالسبب مثل الإخفاء، ولا يصل الموظف ولا مالك الخيل ولا موقوفًا", async () => {
  const s = stable();
  s.member("off", "admin", { disabled: true }); s.member("noura", "owner");
  await s.run("platformAdmin", "chief", { action: "suspend", stableId: sid, reason: "بيانات تواصل غير صحيحة." });
  const alerts = [...s.rows].filter(([p]) => p.includes("/staffAlerts/"));
  assert.deepEqual(alerts.map(([p]) => p.split("/")[3]).sort(), ["boss", "deputy"]);
  for (const [, x] of alerts) { assert.equal(x.kind, "stable_suspended"); assert.match(x.texts.ar.body, /السبب: بيانات تواصل غير صحيحة\. تتوقف/); assert.match(x.texts.en.title, /suspended/); assert.doesNotMatch(JSON.stringify(x), /chief|@/); }
  assert.ok(STORED_ALERTS.has("stable_suspended"));
  assert.deepEqual([eventText({ kind: "stable_suspended", stableId: sid, reason: "كذا" }).body, eventText({ kind: "stable_suspended", stableId: sid, reason: "x" }, "en").body], ["السبب: كذا", "Reason: x"]);
  const to = (role: string) => pushRecipients({ kind: "stable_suspended", stableId: sid, recipientId: "u" }, [{ id: "u", role, membershipApproved: true, disabled: false }] as any).length;
  assert.deepEqual(["admin", "employee", "owner", "visitor"].map(to), [1, 0, 0, 0]);
  assert.match(readFileSync("functions/src/push-server.ts", "utf8"), /"page_hidden","stable_suspended"\]\.includes\(row\.kind\)/);
  assert.equal(s.rows.get("stables/" + sid)!.status, "suspended");
  assert.equal(JSON.stringify(s.rows.get("stables/" + sid)).includes("بيانات تواصل"), false, "وثيقة الإسطبل يقرؤها الزوار: بلا سبب");
});
test("بلاغ «إدارة التطبيق» لما ينحل يصل صاحبه مرة واحدة في إسطبله، بلا ملاحظة الحل، ومن غادر لا يصله", async () => {
  const s = stable();
  s.member("noura", "owner"); s.rows.set(`users/noura/memberships/${sid}`, { disabled: false });
  await s.run("reportProblem", "noura", { stableId: sid, kind: "problem", destination: "platform", text: "الشاشة لا تفتح", requestId: "report_app_1" });
  const [path, report] = s.under("platformReports/")[0], reportId = path.split("/")[1];
  assert.equal(report.stableId, sid);
  const resolve = () => s.run("platformAdmin", "chief", { action: "resolveReport", reportId, resolution: "ملاحظة داخلية" });
  await resolve(); await resolve();
  const alerts = [...s.rows].filter(([p]) => p.includes("/staffAlerts/"));
  assert.equal(alerts.length, 1);
  assert.equal(alerts[0][0].split("/")[3], "noura");
  assert.equal(alerts[0][1].kind, "feedback_resolved");
  assert.match(alerts[0][1].body, /تم الحل لدى إدارة التطبيق: «الشاشة لا تفتح»/);
  assert.doesNotMatch(JSON.stringify(alerts), /ملاحظة داخلية/);
  // بلاغ أقدم بلا إسطبل: أول عضوية فعّالة. ومن لا عضوية له يُحل بلاغه بلا تنبيه.
  s.rows.set("platformReports/" + "a".repeat(24), { uid: "noura", text: "قديم", status: "new" });
  s.rows.set("platformReports/" + "b".repeat(24), { uid: "guest", text: "زائر", status: "new" });
  for (const id of ["a", "b"]) await s.run("platformAdmin", "chief", { action: "resolveReport", reportId: id.repeat(24), resolution: "تم" });
  assert.equal([...s.rows].filter(([p]) => p.includes("/staffAlerts/")).length, 2);
  assert.equal(s.rows.get("platformReports/" + "b".repeat(24))!.status, "resolved");
});
test("«قبل العضو دعوتك» تُحفظ لمالك الإسطبل ونائبه باسم المنضم ونوع عضويته، ولا بريد فيها، ولا تصل الموظف", async () => {
  assert.equal(INBOX_EVENTS.invite_used, "invite_used");
  const s = stable();
  const api = pushFunctions(s.db as any, { region: "x", maxInstances: 1 }, "(default)", s.verify, async () => {});
  const accept = (usedByName: string, id: string) => (api.inviteAcceptedPush as any).run({ id, time: new Date().toISOString(), params: { id: "i" },
    data: { before: { data: () => ({ status: "open" }) }, after: { data: () => ({ status: "used", stableId: sid, usedBy: "noura", usedByName, role: "owner" }) } } });
  await accept("نورة", "event-1"); await accept("نورة", "event-1");
  const alerts = [...s.rows].filter(([p]) => p.includes("/staffAlerts/"));
  assert.deepEqual(alerts.map(([p]) => p.split("/")[3]).sort(), ["boss", "deputy"], "مرة لكل مستلم ولو تكرر المشغّل");
  assert.deepEqual([alerts[0][1].kind, alerts[0][1].page, alerts[0][1].subjectId, alerts[0][1].body], ["invite_used", "members", "noura", "انضم نورة. نوع العضوية: مالك الخيل."]);
  await accept("noura@example.test", "event-2");
  assert.doesNotMatch(JSON.stringify([...s.rows].filter(([p]) => p.includes("/staffAlerts/"))), /@/);
  assert.deepEqual(pushRecipients({ kind: "invite_used", stableId: sid }, [{ id: "a", role: "admin", disabled: false, membershipApproved: true }, { id: "e", role: "employee", disabled: false, membershipApproved: true }]), ["a"]);
  const rules = readFileSync("firestore.rules", "utf8");
  for (const kind of ["page_hidden", "stable_suspended", "invite_used"]) assert.match(rules, new RegExp(`function managerOnlyAlert\\(kind\\) \\{ return kind in \\[[^\\]]*'${kind}'`));
});

test("63: كل إشعارات الإسطبل الواحد لا تتجاوز 12 في الدرج مهما كثرت، والتذكير لا يغطيه غيره", () => {
  const tags = new Map<string, Set<string>>();
  const staff: PushKind[] = ["booking_new", "booking_withdrawn", "boarding_new", "stock_low", "stock_empty", "collection_due", "app_feedback", "inquiry_new", "invite_used", "management_message", "page_hidden", "employee_invite", "employee_waiver", "month_reclose"];
  const holder: PushKind[] = ["booking_moved", "booking_confirmed", "booking_cancelled", "boarding_offer", "boarding_rejected", "appointment", "arrears", "payment_recorded", "management_message", "feedback_resolved", "feedback_answered"];
  for (const [who, kinds] of [["staff", staff], ["holder", holder]] as const) {
    const seen = new Set<string>();
    for (const kind of kinds) for (let i = 0; i < 40; i++) seen.add(eventTag({ kind, stableId: sid, entityId: `row-${i}` }));
    tags.set(who, seen);
    assert.ok(seen.size <= 12, `${who}: ${seen.size}`);
  }
  const event = { kind: "booking_new" as const, stableId: sid, entityId: "b1" };
  assert.equal(eventTag(event), eventTag({ ...event, kind: "booking_withdrawn" }), "آخر حال للحجز نفسه يحل محل السابق");
  assert.notEqual(eventTag(event), eventTag({ ...event, stableId: "stable_bravo" }));
  assert.notEqual(eventTag({ kind: "appointment", stableId: sid, entityId: "b1" }), eventTag({ kind: "booking_confirmed", stableId: sid, entityId: "b1" }));
  for (const kind of Object.keys(pushCopy) as PushKind[]) assert.doesNotMatch(eventTag({ kind, stableId: sid, entityId: "x" }), /undefined|@/);
});
test("63: ما يُشال من الدرج: مواضيع الصفحة في إسطبلها وحده، ووسوم النسخ السابقة بصفحة الإشعارات", () => {
  const tag = topicTag("schedule", sid, "b1");
  assert.equal(tagMatches(tag, ["schedule"], sid), true);
  assert.equal(tagMatches(tag, ["requests"], sid), false);
  assert.equal(tagMatches(tag, ["schedule"], "stable_bravo"), false);
  assert.equal(tagMatches("f".repeat(64), ["schedule"], sid), false);
  assert.equal(tagMatches("f".repeat(64), ["schedule"], sid, true), true);
  assert.equal(tagMatches(null, ["schedule"], sid, true), false);
});

test("48: نشر الصفحة وسحبها وتغيير الشعار في «سجل العمليات» باسم من سوّاها، ولكل فعل اسمه", async () => {
  const s = stable();
  s.rows.set(`stables/${sid}/page/state`, { options: { description: "إسطبل للإيواء والتدريب في الرياض" } });
  const png = "data:image/png;base64," + Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]).toString("base64");
  await s.run("stableImage", "staff", { stableId: sid, kind: "logo", image: png });
  await s.run("stablePage", "boss", { stableId: sid, action: "submit" });
  await s.run("stablePage", "deputy", { stableId: sid, action: "withdraw" });
  const log = s.under(`stables/${sid}/activities/`).map(([, x]) => x);
  assert.deepEqual(log.map((x) => [x.action, x.performedByName]), [["logo.save", "staff"], ["page.publish", "boss"], ["page.withdraw", "deputy"]]);
  for (const action of ["logo.save", "logo.remove", "page.publish", "page.submit", "page.withdraw", "page.approved", "page.rejected", "page.hidden"])
    assert.notEqual(actionLabel(action), actionLabel("غير معروف"), action);
});
test("48: مراجعة الحجز والطلب بنتيجتها، والخدمة باسمها، وتخطي الوجبة بصنفها وموعدها", () => {
  const line = (action: string, after: any, data: any = {}) => {
    const row = { action, ...activityDetail(emptyState(), { ...emptyState(), ...after }, { action, id: "x", requestId: "r", data } as any) };
    return [activityLabel(row as any), activityDetailText(row as any)];
  };
  const booking = (status: string) => ({ bookings: [{ id: "x", who: "visitor", visitorName: "سامي", serviceName: "ركوب", status, price: 100 }] });
  assert.deepEqual(line("booking.review", booking("confirmed")), ["تأكيد حجز", "سامي · ركوب"]);
  assert.deepEqual(line("booking.review", booking("rejected")), ["رفض طلب حجز", "سامي · ركوب"]);
  assert.equal(line("booking.cancel", booking("cancelled"))[0], actionLabel("booking.cancel"));
  const request = (status: string) => ({ registrationRequests: [{ id: "x", horseName: "برق", status }] });
  assert.equal(line("request.review", request("awaiting_owner_approval"))[0], "إرسال عرض إيواء");
  assert.equal(line("request.review", request("rejected"))[0], "رفض طلب إيواء");
  assert.equal(line("request.accept", request("rejected"))[0], "رفض عرض الإيواء");
  assert.equal(line("service.add.review", request("approved"))[0], "قبول طلب خدمة");
  assert.equal(line("timing.change.review", request("rejected"))[0], "رفض طلب تغيير موعد الدفع");
  assert.equal(line("service.save", { services: [{ id: "x", name: "سباحة" }] })[1], "سباحة");
  assert.equal(line("feeding.skip", { horses: [{ id: "x", name: "كحيلة" }], mealTypes: [{ id: "m", name: "برسيم" }] }, { mealTypeId: "m", date: "2026-12-25" })[1], "كحيلة · برسيم · " + displayDate("2026-12-25"));
  assert.equal(activityLabel({ id: "o", action: "booking.review" }), actionLabel("booking.review"), "سجل قديم بلا نتيجة");
});
test("العطل 86: «لم يحضر» في السجل باسمه، والحضور كما كان، وسطر قديم بلا نتيجة يبقى", () => {
  const before = emptyState(), after = emptyState();
  const row = (status: string) => { after.bookings = [{ id: "b", who: "owner", horseName: "برق", serviceName: "ركوب", status, fee: 0 }];
    return { id: "l", action: "booking.attendance", ...activityDetail(before, after, { action: "booking.attendance", id: "b", data: {}, requestId: "r" } as any) }; };
  assert.equal(activityLabel(row("no_show")), "تسجيل عدم الحضور");
  assert.equal(activityLabel(row("attended")), "تسجيل حضور حجز");
  assert.equal(activityLabel({ id: "l", action: "booking.attendance" }), "تسجيل حضور حجز");
});
