// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// تجارب على الخادم الحقيقي (محاكي Firebase): الحجز المتزامن، ثم آلاف العمليات العشوائية عبر وظيفة operate
// الحقيقية. قبل كل عملية تُقرأ قاعدة البيانات كاملة ويُتوقع الناتج بمنطق التطبيق (applyCommand)، وبعدها
// يُقارن ما كتبه الخادم بالمتوقع، وتُفحص نفس قواعد المحاكاة. يشغّلها npm test على محاكي معزول (24xxx):
//   firebase emulators:exec --only auth,firestore,functions "tsx scripts/seed.ts && tsx scripts/e2e-scenarios.ts --ops=300"
import { createRequire } from "node:module";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { signIn, type Client } from "./emulator-client";
import { DEMO_ACCOUNTS } from "../src/demo-accounts";
import { ownershipOf } from "../functions/src/owner-guard";
import { applyCommand, collections, emptyState, type Actor, type Row, type State } from "../functions/src/domain";
import { normalizeRecord, storageCollection } from "../functions/src/records";
import { bookingPolicy, bookingPrice, generateSlots, slotDocId, visitorBalance } from "../functions/src/services";
import { check, type Cmd } from "../tests/sim/engine";
// إسطبلي (الجولة ٣١): رسائل الخادم الجديدة وبصمة نموذج الخيل لقسم «الجولة ٣١» أدناه.
import { HORSE_OWNER_LOCKED_STAFF, horseHasStatementItems } from "../functions/src/domain";
import { BOOKING_HORSE_NOT_YOURS, OWNER_BOOKING_VIA_WHATSAPP } from "../functions/src/service-commands";
import { horseFormRevision } from "../functions/src/horse-revision";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const OPS = Number(args.ops || 300), ROUNDS = Number(args.rounds || 10);
const backend = createRequire(join(process.cwd(), "functions/package.json"));
process.env.GCLOUD_PROJECT ||= "demo-stables";
backend("firebase-admin/app").initializeApp({ projectId: "demo-stables" });
const adminDb = backend("firebase-admin/firestore").getFirestore();

const H = 3600_000;
const riyadhDay = (ms: number) => new Date(ms + 3 * H).toISOString().slice(0, 10);
const startMs = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) - 3 * H;
const failures: string[] = [];
const fail = (text: string) => { failures.push(text); console.log("  ✗ " + text); };
let rngState = Number(args.seed || 7);
const rand = () => ((rngState = (rngState * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const chance = (p: number) => rand() < p;

// إسطبلي: كل التجارب داخل إسطبل العرض (stables/{STABLE}/)، ومعرّفه يأتي من الخادم (انظر الحسابات).
let STABLE = "";
const base = () => `stables/${STABLE}`;
async function readState(stable = STABLE): Promise<State> {
  const s = emptyState();
  await Promise.all(collections.map(async (name) => {
    const snap = await adminDb.collection(`stables/${stable}/${storageCollection(name)}`).get();
    s[name] = snap.docs.map((d: any) => normalizeRecord(name, d.id, d.data()));
  }));
  return s;
}
async function actorOf(c: Client): Promise<Actor> {
  const p = await adminDb.doc(`${base()}/users/${c.uid}`).get();
  return { ...p.data(), uid: p.id } as Actor;
}
/** كل وثائق إسطبل (بكل مجموعاته الفرعية) نصاً واحداً مرتباً: للتحقق أن شيئاً فيه لم يتغير. */
async function snapshotStable(stable: string) {
  const out: Record<string, unknown> = {};
  const visit = async (ref: any) => {
    for (const col of await ref.listCollections()) {
      for (const d of (await col.get()).docs) out[d.ref.path] = d.data();
      for (const d of await col.listDocuments()) await visit(d);
    }
  };
  const root = adminDb.doc(`stables/${stable}`);
  out[root.path] = (await root.get()).data();
  await visit(root);
  return JSON.stringify(Object.keys(out).sort().map((k) => [k, out[k]]));
}

// ---------- الحسابات ----------
const extra = [
  { sub: "e2e-visitor2", email: "visitor2@demo.example", name: "زائر التجربة ٢" },
  { sub: "e2e-visitor3", email: "visitor3@demo.example", name: "زائر التجربة ٣" },
];
const account = (sub: string) => DEMO_ACCOUNTS.find((a) => a.sub === sub)!;
const founder = await signIn(account("demo-founder"));
// معرّف إسطبل العرض: إنشاء الإسطبل بنفس معرّف طلب scripts/seed.ts يعيد الإسطبل نفسه ولا ينشئ غيره.
STABLE = (await founder.call("createStable", { requestId: "seed-stable", name: "إسطبل الريان", city: "الرياض" })).stableId;
if (!(await adminDb.doc(`${base()}/activities/seed-settings`).get()).exists) throw new Error("بيانات العرض غير مجهزة: شغّل scripts/seed.ts أولاً");
founder.use(STABLE);
const staff = (await signIn(account("demo-staff"))).use(STABLE);
const owner = (await signIn(account("demo-owner"))).use(STABLE);
const visitor1 = (await signIn(account("demo-visitor"))).use(STABLE);
const visitors = [visitor1];
for (const x of extra) {
  const c = (await signIn(x)).use(STABLE);
  try {
    await founder.call("manageMember", { action: "create", data: { email: x.email, displayName: x.name, phoneNumber: "0557777777", role: "visitor" } });
  } catch (e) { if (!/مسجل بالفعل/.test((e as Error).message)) throw e; }
  visitors.push(c);
}
for (const c of [staff, owner, ...visitors]) await c.call("ensureProfile", {});
const clients = [founder, staff, owner, ...visitors];
const actors = new Map<string, Actor>();
for (const c of clients) actors.set(c.uid, await actorOf(c));
const nameOf = (c: Client) => (c === founder ? "المدير" : c === staff ? "الموظف" : c === owner ? "المالك" : "زائر");

// ---------- خدمات التجربة: كل اليوم بنصف ساعة (سعة ١) وبساعة (سعة ٣) ----------
const solo = { kind: "booking", name: "تجربة فردية", description: "", duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
  from: "00:00", to: "23:30", capacity: 1, visitorPrice: 100, ownerFree: false, ownerPrice: 60, policy: { freeHours: 2, noShow: "percent", percent: 50 } };
const group = { ...solo, name: "تجربة جماعية", duration: 60, to: "23:00", capacity: 3, policy: { freeHours: 1, noShow: "full", percent: 50 } };
await founder.call("operate", { action: "service.save", requestId: "e2e-svc-solo", data: solo });
await founder.call("operate", { action: "service.save", requestId: "e2e-svc-group", data: group });
const SOLO = "e2e-svc-solo", GROUP = "e2e-svc-group";
const horseIds = (await readState()).horses.filter((h) => h.ownerId === owner.uid && h.status !== "archived").map((h) => h.id);

function createData(state: State, serviceId: string, who: "visitor" | "owner", date: string, time: string, extraData: Record<string, any> = {}) {
  const svc = state.services.find((x) => x.id === serviceId)!;
  const price = bookingPrice(svc, who);
  return { serviceId, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, who).text, ...extraData };
}
const settle = (ps: Promise<any>[]) => Promise.allSettled(ps);

// إسطبلي: نختبر وظائف الإشعارات والعزل قبل أن ينشئ سباق الحجز عدة عمال لوظيفة التشغيل.
await checkNotifications();
const outsider = await signIn({ sub: "e2e-outsider", email: "outsider@demo.example", name: "حساب خارجي" });
// إسطبلي: يبدأ عامل البلاغات قبل عمال الحجز. يجب أن يرفض الحساب الخارجي الآن وبعد السباقات.
await rejected("حساب خارجي استطاع فتح بلاغ", /غير مسجل لدى الإسطبل/,
  outsider.call("appFeedback", { stableId: STABLE, action: "create", id: "e2e_warm_note", text: "بلاغ تجريبي", version: "0.1.0", files: [] }));

// ---------- ١) الحجز المتزامن ----------
console.log(`━━ الحجز المتزامن: ${ROUNDS} جولات`);
const futureSlot = (round: number, svcId: string) => {
  const d = new Date(Date.now() + (26 + round) * H + 3 * H);
  const date = d.toISOString().slice(0, 10);
  const svc = svcId === SOLO ? solo : group;
  const slots = generateSlots(svc as any);
  return { date, time: slots[(round * 7) % slots.length] };
};
let concurrentCalls = 0;
for (let round = 0; round < ROUNDS; round++) {
  const state = await readState();
  // أ) سعة ١: ثلاثة زوار + ثلاثة ضيوف بالهاتف في نفس اللحظة → واحد فقط ينجح.
  const a = futureSlot(round, SOLO);
  const tries = [
    ...visitors.map((v, i) => v.call("operate", { action: "booking.create", requestId: `e2e-c${round}-v${i}`, data: createData(state, SOLO, "visitor", a.date, a.time) })),
    ...[0, 1, 2].map((i) => staff.call("operate", { action: "booking.create", requestId: `e2e-c${round}-g${i}`,
      data: createData(state, SOLO, "visitor", a.date, a.time, { who: "visitor", visitorName: `ضيف ${i}`, visitorPhone: `05400000${round % 10}${i}` }) })),
  ];
  concurrentCalls += tries.length;
  const results = await settle(tries);
  const ok = results.filter((x) => x.status === "fulfilled").length;
  const after = await readState();
  const holds = after.bookings.filter((b) => b.serviceId === SOLO && b.date === a.date && b.time === a.time && ["pending", "confirmed"].includes(b.status)).length;
  const counter = Number(after.bookingSlots.find((x) => x.id === slotDocId(SOLO, a.date))?.counts?.[a.time] || 0);
  if (ok !== 1 || holds !== 1 || counter !== 1) fail(`جولة ${round} سعة ١: نجح ${ok}، الحجوزات ${holds}، العداد ${counter}`);
  // ب) سعة ٣: ستة في نفس اللحظة → ثلاثة فقط.
  const g = futureSlot(round, GROUP);
  const groupTries = [0, 1, 2, 3, 4, 5].map((i) => staff.call("operate", { action: "booking.create", requestId: `e2e-g${round}-${i}`,
    data: createData(state, GROUP, "visitor", g.date, g.time, { who: "visitor", visitorName: `مجموعة ${i}`, visitorPhone: `05410000${round % 10}${i}` }) }));
  concurrentCalls += groupTries.length;
  const groupOk = (await settle(groupTries)).filter((x) => x.status === "fulfilled").length;
  const after2 = await readState();
  const groupHolds = after2.bookings.filter((b) => b.serviceId === GROUP && b.date === g.date && b.time === g.time && ["pending", "confirmed"].includes(b.status)).length;
  const groupCounter = Number(after2.bookingSlots.find((x) => x.id === slotDocId(GROUP, g.date))?.counts?.[g.time] || 0);
  if (groupOk !== 3 || groupHolds !== 3 || groupCounter !== 3) fail(`جولة ${round} سعة ٣: نجح ${groupOk}، الحجوزات ${groupHolds}، العداد ${groupCounter}`);
  // ج) نفس الطلب مرتين بنفس اللحظة (ضغطتان) → حجز واحد.
  const twice = futureSlot(round + 40, SOLO);
  const same = { action: "booking.create", requestId: `e2e-twice-${round}`, data: createData(after2, SOLO, "owner", twice.date, twice.time, { horseId: horseIds[0] }) };
  concurrentCalls += 2;
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله. كان: owner.
  await settle([staff.call("operate", same), staff.call("operate", same)]);
  const after3 = await readState();
  if (after3.bookings.filter((b) => b.id === `e2e-twice-${round}`).length !== 1) fail(`جولة ${round}: الطلب المكرر أنشأ أكثر من حجز`);
  const twiceCounter = Number(after3.bookingSlots.find((x) => x.id === slotDocId(SOLO, twice.date))?.counts?.[twice.time] || 0);
  if (twiceCounter !== 1) fail(`جولة ${round}: عداد الطلب المكرر ${twiceCounter}`);
  // د) إلغاء وتغيير موعد لنفس الحجز بنفس اللحظة → حالة واحدة سليمة والعدادات صحيحة.
  const target = after3.bookings.find((b) => b.id === `e2e-twice-${round}`)!;
  const moveTo = futureSlot(round + 80, SOLO);
  concurrentCalls += 2;
  await settle([
    owner.call("operate", { action: "booking.cancel", requestId: `e2e-cx-${round}`, id: target.id, data: { expectedFee: 0 } }),
    staff.call("operate", { action: "booking.move", requestId: `e2e-mv-${round}`, id: target.id, data: { date: moveTo.date, time: moveTo.time } }),
  ]);
  const after4 = await readState();
  for (const rule of check(after3, after4, { action: "concurrent", actor: actors.get(staff.uid)!, data: {}, requestId: "x" } as Cmd, Date.now())
    .filter((x) => x.startsWith("عداد") || x.includes("متداخل")))
    fail(`جولة ${round} إلغاء+تغيير متزامن: ${rule}`);
}
console.log(`  ${concurrentCalls} طلب متزامن`);

// إسطبلي: العميل يقبل السعر الذي شاهده فقط، حتى لو غيّره المدير أثناء التأكيد.
console.log("━━ تعارض تغيير السعر وإيقاف خدمة عليها حجز");
const raceService = "e2e-price-race";
const offer = { ...solo, name: "خدمة فحص تغيّر السعر", visitorPrice: 100 };
const create = (requestId: string, data: Record<string, unknown>) =>
  visitor1.call("operate", { action: "booking.create", requestId, data });
const saveOffer = (requestId: string, data: Record<string, unknown>, id?: string) =>
  founder.call("operate", { action: "service.save", requestId, data, ...(id ? { id } : {}) });
await saveOffer(raceService, offer);
// يوم بعيد عن أيام جولات الحجز المتزامن (بعد ٢٧–٣٠ ساعة): الزائر نفسه يحجز هنا ثلاث مرات، وحد الحجزين في اليوم
// كان يسبق فحص السعر حين تقع جولة في اليوم نفسه، فيفشل الفحص حسب ساعة التشغيل.
const raceDate = new Date(Date.now() + 6 * 24 * H + 3 * H).toISOString().slice(0, 10);
const beforeRace = await readState();
const oldQuote = createData(beforeRace, raceService, "visitor", raceDate, "12:00");
const [updated, booked] = await settle([
  saveOffer("e2e-new-price", { ...offer, visitorPrice: 175 }, raceService),
  create("e2e-raced-booking", oldQuote),
]);
if (updated.status !== "fulfilled") fail("تعديل السعر المتزامن لم ينجح");
const afterRace = await readState();
const booking = afterRace.bookings.find((b) => b.id === "e2e-raced-booking");
const raceCount = Number(afterRace.bookingSlots.find((x) => x.id === slotDocId(raceService, raceDate))?.counts?.["12:00"] || 0);
if (booked.status === "fulfilled") {
  if (booking?.price !== 100 || raceCount !== 1) fail("الحجز المتزامن لم يحفظ السعر المقبول والعداد الصحيح");
} else if (!/تغيّر سعر الخدمة/.test(String(booked.reason)) || booking || raceCount !== 0) {
  fail("رفض الحجز المتزامن لم يكن بسبب السعر أو ترك حجزاً أو عداداً");
}

async function rejected(label: string, expected: RegExp, work: Promise<unknown>) {
  const [result] = await settle([work]);
  if (result.status === "fulfilled" || !expected.test(String(result.reason))) fail(label);
}
await rejected("السعر القديم بعد التعديل لم يُرفض", /تغيّر سعر الخدمة/,
  create("e2e-stale-price", { ...oldQuote, time: "12:30" }));
const freshQuote = createData(afterRace, raceService, "visitor", raceDate, "13:00");
await create("e2e-fresh-price", freshQuote);
// إعادة إرسال نفس الطلب تمثل إعادة المحاولة بعد ضياع الرد على الحجز.
await create("e2e-fresh-price", freshQuote);
await rejected("الحجز خارج نافذة الخدمة لم يُرفض", /الموعد غير متاح/,
  create("e2e-outside-hours", { ...freshQuote, time: "23:30" }));
// إسطبلي (قرار أمجد 2026-11-27): إيقاف خدمة عليها حجز قائم يلغيه ويُعيد مكانه. بلا تأكيد صريح من المدير يُرفض الإيقاف.
await rejected("الإيقاف بلا تأكيد ألغى حجوزات دون علم المدير", /أكّد الإيقاف/,
  saveOffer("e2e-disable-unconfirmed", { ...offer, visitorPrice: 175, active: false }, raceService));
// إسطبلي: الطلب يؤكد فقط الحجوزات التي راجعها المدير.
const expectedBookingIds = booked.status === "fulfilled" ? ["e2e-fresh-price", "e2e-raced-booking"] : ["e2e-fresh-price"];
await saveOffer("e2e-disable-service", { ...offer, visitorPrice: 175, active: false, confirmCancelBookings: true, expectedBookingIds }, raceService);
await rejected("الخدمة الموقوفة قبلت حجزاً جديداً", /الخدمة غير متاحة للحجز/,
  create("e2e-disabled-booking", { ...freshQuote, time: "14:00" }));
const disabled = await readState();
const retained = disabled.bookings.filter((b) => b.id === "e2e-fresh-price");
const retainedCount = Number(disabled.bookingSlots.find((x) => x.id === slotDocId(raceService, raceDate))?.counts?.["13:00"] || 0);
if (retained.length !== 1 || retained[0].status !== "cancelled" || !retained[0].cancelledByStaff || !retained[0].serviceStopped
  || retained[0].price !== 175 || retainedCount !== 0)
  fail("إيقاف الخدمة لم يلغِ الحجز القائم أو لم يُعِد مكانه");
if (disabled.bookings.some((b) => ["e2e-stale-price", "e2e-outside-hours", "e2e-disabled-booking"].includes(b.id)))
  fail("طلب مرفوض خلّف حجزاً في القاعدة");

// ---------- ٢) عمليات عشوائية مع مقارنة الخادم بالمنطق ----------
console.log(`━━ ${OPS} عملية عشوائية عبر الخادم الحقيقي`);
const tally: Record<string, [number, number]> = {};
let borderline = 0;
const project = (s: State) => ({
  bookings: s.bookings.map((b) => [b.id, b.status, b.date, b.time, b.charged ?? 0, b.price]).sort(),
  slots: s.bookingSlots.flatMap((d) => Object.entries(d.counts || {}).filter(([, n]) => Number(n)).map(([t, n]) => [d.id, t, Number(n)])).sort(),
  visitors: s.visitorAccounts.map((v) => [v.id, visitorBalance(v).charged, visitorBalance(v).paid, (v.payments || []).filter((p: Row) => p.void).length]).sort(),
  requests: s.registrationRequests.map((r) => [r.id, r.status, r.boardingFee ?? null]).sort(),
  horses: s.horses.map((h) => [h.id, h.status, ((h.serviceCharges || []) as Row[]).filter((c) => !c.cancelled).length]).sort(),
  services: s.services.map((x) => [x.id, x.active !== false, x.capacity ?? null, x.visitorPrice ?? x.price ?? null]).sort(),
});
for (let i = 0; i < OPS; i++) {
  const prev = await readState();
  const nowMs = Date.now();
  const today = riyadhDay(nowMs);
  const open = prev.bookings.filter((b) => ["pending", "confirmed"].includes(b.status));
  const roll = rand();
  let client: Client, action: string, id: string | undefined, data: Record<string, any>;
  const svcId = chance(0.6) ? SOLO : GROUP;
  const svc = prev.services.find((x) => x.id === svcId)!;
  const slots = generateSlots(svc as any);
  // مواعيد قريبة جداً (تبدأ أثناء التجربة نفسها) لتصير أوامر الحضور ممكنة لاحقاً، ومواعيد أبعد.
  const soon = slots.map((t) => ({ date: today, time: t })).filter((x) => startMs(x.date, x.time) > nowMs).slice(0, 3);
  const when = soon.length && chance(0.45) ? pick(soon) : { date: riyadhDay(nowMs + Math.floor(rand() * 20) * 86400_000), time: pick(slots) };
  if (roll < 0.34 || !open.length) {
    action = "booking.create";
    const kind = rand();
    if (kind < 0.45) { client = pick(visitors); data = createData(prev, svcId, "visitor", when.date, when.time); }
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله. كان: client = owner.
    else if (kind < 0.7) { client = pick([founder, staff]); data = createData(prev, svcId, "owner", when.date, when.time, { horseId: pick(horseIds) }); }
    else { client = pick([founder, staff]); data = createData(prev, svcId, "visitor", when.date, when.time, { who: "visitor", visitorName: "ضيف عشوائي", visitorPhone: pick(["0531111111", "+966531111111", "0532222222"]) }); }
  } else {
    const b = pick(open);
    const bookerClient = b.who === "owner" ? owner : visitors.find((v) => v.uid === b.visitorId);
    if (roll < 0.5) { action = "booking.review"; client = pick([founder, staff]); id = b.id; data = { decision: chance(0.75) ? "confirm" : "reject" }; }
    else if (roll < 0.62) {
      action = "booking.cancel"; client = bookerClient && chance(0.6) ? bookerClient : pick([founder, staff]); id = b.id;
      const late = client !== founder && client !== staff && b.status === "confirmed" && (startMs(b.date, b.time) - nowMs) / H < Number(b.policy?.freeHours || 0);
      const fee = late ? (b.policy?.noShow === "full" ? b.price : Math.round(b.price * Number(b.policy?.percent || 0)) / 100) : 0;
      data = { expectedFee: b.price > 0 && b.policy?.noShow !== "none" ? fee : 0 };
    } else if (roll < 0.76) {
      action = "booking.move"; client = bookerClient && chance(0.5) ? bookerClient : pick([founder, staff]); id = b.id;
      const s2 = prev.services.find((x) => x.id === b.serviceId)!;
      data = { date: riyadhDay(nowMs + Math.floor(rand() * 10) * 86400_000), time: pick(generateSlots(s2 as any)) };
    } else if (roll < 0.9) {
      const started = prev.bookings.filter((x) => x.status === "confirmed" && startMs(x.date, x.time) <= nowMs);
      action = "booking.attendance"; client = pick([founder, staff]); id = (started.length ? pick(started) : b).id; data = { attended: chance(0.6) };
    } else {
      const due = prev.visitorAccounts.filter((v) => visitorBalance(v).balance > 0);
      if (due.length) { const v = pick(due); action = "visitor.payment"; client = pick([founder, staff]); id = v.id; data = { amount: visitorBalance(v).balance, method: pick(["cash", "transfer"]) }; }
      else { action = "booking.review"; client = staff; id = b.id; data = { decision: "confirm" }; }
    }
  }
  const requestId = `e2e-op-${i}-${Math.floor(rand() * 1e9)}`;
  const actor = actors.get(client.uid)!;
  const cmd = { action, actor, id, data, requestId } as Cmd;
  let predicted: State | null = null, predictedError = "";
  try { predicted = applyCommand(prev, actor, { action, requestId, id, data }, new Date(nowMs).toISOString()); }
  catch (e) { predictedError = (e as Error).message; }
  let serverError = "";
  try { await client.call("operate", { action, requestId, id, data }); }
  catch (e) { serverError = (e as Error).message; }
  const next = await readState();
  tally[action] ||= [0, 0];
  tally[action][0]++;
  if (!serverError) tally[action][1]++;
  const near = (b?: Row) => !!b && Math.abs(startMs(b.date, b.time) - nowMs) < 15_000;
  const involved = prev.bookings.find((b) => b.id === id) || { date: data.date, time: data.time };
  if (!!predicted !== !serverError) {
    if (near(involved as Row)) { borderline++; continue; }
    fail(`${nameOf(client)} ${action}: المنطق ${predicted ? "قبل" : "رفض (" + predictedError + ")"} والخادم ${serverError ? "رفض (" + serverError.slice(0, 120) + ")" : "قبل"}`);
    continue;
  }
  if (predicted && !isDeepStrictEqual(project(predicted), project(next)) && !near(involved as Row)) {
    const p = project(predicted), n = project(next);
    const diff = (Object.keys(p) as (keyof typeof p)[]).filter((k) => !isDeepStrictEqual(p[k], n[k]));
    fail(`${nameOf(client)} ${action}: نتيجة الخادم تختلف عن المتوقع في ${diff.join("، ")}`);
  }
  if (!serverError) for (const rule of check(prev, next, cmd, nowMs)) fail(`${nameOf(client)} ${action}: ${rule}`);
  if ((i + 1) % 100 === 0) console.log(`  … ${i + 1} عملية (${failures.length} مشكلة)`);
}
for (const [k, [n, ok]] of Object.entries(tally)) console.log(`  ${k.padEnd(20)} ${String(n).padStart(5)} محاولة، ${String(ok).padStart(5)} قُبلت`);
if (borderline) console.log(`  (${borderline} عملية عند حد الثانية من بداية موعد: توقيت الخادم والمتوقع قد يختلفان بأجزاء ثانية؛ لم تُحسب)`);

async function checkNotifications() {
  // ---------- الإشعارات: رسالة الإدارة وتنبيه المخزون ----------
  console.log("━━ الإشعارات");
  await founder.call("sendManagementMessage", { body: "رسالة تجربة من الإدارة", requestId: "e2e-message-1", recipientIds: [owner.uid, staff.uid] });
  for (const c of [owner, staff]) {
    const inbox = await adminDb.collection(`${base()}/users/${c.uid}/staffAlerts`).where("kind", "==", "management_message").get();
    if (!inbox.docs.some((d: any) => d.data().body === "رسالة تجربة من الإدارة")) fail(`رسالة الإدارة لم تصل إلى ${nameOf(c)}`);
  }
  try {
    await visitor1.call("sendManagementMessage", { body: "تزوير", requestId: "e2e-message-2", recipientIds: [owner.uid] });
    fail("زائر أرسل رسالة إدارة");
  } catch {}
  const meal = (await readState()).mealTypes.find(row => Number(row.currentStock) > Math.max(0, Number(row.minThreshold || 0)));
  if (!meal) throw new Error("تحتاج البذرة صنفًا برصيد أعلى من حد التنبيه لاختبار انخفاضه");
  const previous = (await adminDb.doc(base()+"/stockAlertState/"+meal.id).get()).data();
  const key = "stock_"+meal.id+"_low_"+(Number(previous?.sequence || 0)+1);
  await founder.call("operate", { action: "meal.save", requestId: "e2e-meal-threshold", id: meal.id, data: { name: meal.name, unit: meal.unit, minThreshold: Number(meal.currentStock)+1 } });
  const inbox = adminDb.collection(base()+"/users/"+staff.uid+"/staffAlerts");
  let received = false;
  // إسطبلي: مشغّل تنبيه المخزون يبدأ في عامل جديد على المحاكي وقد يتأخر أكثر من ١٥ ثانية، فنمهله دقيقة. الشرط نفسه لم يتغير.
  for (let t = 0; t < 120 && !received; t++) {
    const result = await inbox.where("key", "==", key).get();
    received = result.docs.some((doc: any) => doc.data().kind === "stock_low" && doc.data().mealTypeId === meal.id);
    if (!received) await new Promise(r => setTimeout(r, 500));
  }
  if (!received) fail("لم يصل تنبيه الصنف المحدد إلى الموظف بعد رفع حد التنبيه");
}

// ---------- عزل الإسطبلات عبر الطريق الحقيقي كله (دخول Google على المحاكي ← الوظائف ← القواعد) ----------
// التغطية الكاملة لكل عملية في scripts/isolation-server-check.cjs؛ هنا نتأكد من الطريق نفسه الذي يسلكه التطبيق.
console.log("━━ عزل الإسطبلات");
{
  const { doc, getDoc, getDocs, collection } = await import("firebase/firestore");
  const refused = async (label: string, run: () => Promise<unknown>, pattern = /غير مسجل لدى الإسطبل/) => {
    try { await run(); fail(`عزل: ${label} قُبل`); }
    catch (e) { if (!pattern.test((e as Error).message)) fail(`عزل: ${label} رُفض برسالة غير متوقعة: ${(e as Error).message.slice(0, 140)}`); }
  };
  const denied = async (label: string, run: () => Promise<unknown>) => {
    try { await run(); fail(`عزل: ${label} قُرئ`); }
    catch (e) { if ((e as { code?: string }).code !== "permission-denied") fail(`عزل: ${label}: ${(e as { code?: string }).code} ${(e as Error).message.slice(0, 140)}`); }
  };
  // ننتظر حتى تهدأ كتابات الخادم المؤجلة (تنبيه المخزون من القسم السابق) كي تكون المقارنة على حالة ثابتة.
  let before = await snapshotStable(STABLE);
  for (let quiet = 0, t = 0; quiet < 2 && t < 40; t++) {
    await new Promise((r) => setTimeout(r, 750));
    const again = await snapshotStable(STABLE);
    quiet = again === before ? quiet + 1 : 0;
    before = again;
  }
  const horse = (await readState()).horses[0];
  // حساب Google موثّق لكنه ليس عضواً في إسطبل العرض: كل وظيفة ترفضه بالرفض نفسه، ولا يقرأ شيئاً.
  await refused("ensureProfile من حساب خارجي", () => outsider.call("ensureProfile", { stableId: STABLE }));
  await refused("operate من حساب خارجي", () => outsider.call("operate", { stableId: STABLE, action: "horse.save", requestId: "e2e-iso-out-1", id: horse.id, data: { ...horse, name: "مخترق" } }));
  await refused("manageMember من حساب خارجي", () => outsider.call("manageMember", { stableId: STABLE, action: "create", data: { email: outsider.email, displayName: "خارجي", phoneNumber: "0550000001", role: "admin" } }));
  await refused("sendManagementMessage من حساب خارجي", () => outsider.call("sendManagementMessage", { stableId: STABLE, body: "تزوير", requestId: "e2e-iso-out-2", recipientIds: [owner.uid] }));
  await refused("appFeedback من حساب خارجي", () => outsider.call("appFeedback", { stableId: STABLE, action: "create", id: "e2e_iso_note", text: "تزوير", version: "0.1.0", files: [] }));
  // نفس الرفض لإسطبل غير موجود: لا يُعرف من الرد هل الإسطبل موجود.
  await refused("operate على إسطبل غير موجود", () => outsider.call("operate", { stableId: "st000000000000000000000000", action: "horse.save", requestId: "e2e-iso-out-3", data: {} }));
  for (const path of [`stables/${STABLE}`, `${base()}/settings/main`, `${base()}/horses/${horse.id}`, `${base()}/users/${founder.uid}`])
    await denied(`قراءة ${path} من حساب خارجي`, () => getDoc(doc(outsider.db, path)));
  for (const name of ["horses", "users", "owners", "incomes", "services", "bookings", "settings"])
    await denied(`استعراض ${name} من حساب خارجي`, () => getDocs(collection(outsider.db, `${base()}/${name}`)));
  await denied("فهرس عضويات حساب آخر", () => getDocs(collection(outsider.db, `users/${founder.uid}/memberships`)));
  // الحساب الخارجي ينشئ إسطبله: مدير أساسي فيه، ولا يزال بلا أي صفة في إسطبل العرض.
  const mine = (await outsider.call("createStable", { requestId: "e2e-iso-stable", name: "إسطبل خارجي", city: "جدة" })).stableId;
  if ((await outsider.call("createStable", { requestId: "e2e-iso-stable", name: "اسم آخر", city: "جدة" })).stableId !== mine) fail("عزل: إعادة إنشاء الإسطبل بنفس الطلب أنشأت إسطبلاً آخر");
  outsider.use(mine);
  await outsider.call("ensureProfile", {});
  await outsider.op("owner.save", "e2e-iso-owner", { displayName: "مالك خارجي", phoneNumber: "0550000002" });
  await outsider.op("horse.save", "e2e-iso-horse", { name: "خيل خارجي", ownerId: "seed-e2e-iso-owner", status: "private", boardingFee: 0, entryDate: riyadhDay(Date.now()), feeding: [] });
  // معرّف سجل من إسطبل العرض داخل إسطبله: «غير موجود»، ولا يتغير إسطبل العرض.
  await refused("تعديل خيل إسطبل آخر بمعرّفه", () => outsider.call("operate", { action: "horse.checkout", requestId: "e2e-iso-out-4", id: horse.id, data: { exitDate: riyadhDay(Date.now()) } }), /السجل غير موجود/);
  await refused("عضو إسطبل آخر في إدارة الأعضاء", () => outsider.call("manageMember", { action: "disable", id: staff.uid }), /العضو غير موجود/);
  await refused("رسالة إدارة لعضو إسطبل آخر", () => outsider.call("sendManagementMessage", { body: "تزوير", requestId: "e2e-iso-out-5", recipientIds: [staff.uid] }), /غير نشط أو غير معتمد/);
  await refused("ما زال خارج إسطبل العرض بعد إنشاء إسطبله", () => outsider.call("operate", { stableId: STABLE, action: "settings.save", requestId: "e2e-iso-out-6", data: { stableName: "مخترق" } }));
  // زائر في إسطبل العرض ومدير أساسي في إسطبله: صفته في كل إسطبل من عضويته فيه.
  // (حساب تجربة لا يظهر في أزرار الدخول التجريبي، فلا يتغير شيء على حسابات العرض الأربعة.)
  const dual = visitors[1];
  const ownStable = (await dual.call("createStable", { requestId: "e2e-iso-dual-stable", name: "مربط الفهد", city: "الدمام" })).stableId;
  await dual.call("operate", { stableId: ownStable, action: "owner.save", requestId: "e2e-iso-own-1", data: { displayName: "مالك المربط", phoneNumber: "0550000003" } });
  await refused("زائر يحفظ مالكاً في إسطبل العرض", () => dual.call("operate", { action: "owner.save", requestId: "e2e-iso-own-2", data: { displayName: "تزوير", phoneNumber: "0550000004" } }), /للإدارة والموظف فقط/);
  const index = (await getDocs(collection(dual.db, `users/${dual.uid}/memberships`))).docs.map((d) => [d.id, d.data().role, d.data().stableName]).sort();
  const expected = [[STABLE, "visitor", (await adminDb.doc(base()).get()).data().name], [ownStable, "admin", "مربط الفهد"]].sort();
  if (!isDeepStrictEqual(index, expected)) fail(`عزل: فهرس عضويات الحساب ${JSON.stringify(index)} والمتوقع ${JSON.stringify(expected)}`);
  if ((await getDocs(collection(dual.db, `stables/${ownStable}/owners`))).size !== 1) fail("عزل: المدير لا يقرأ ملاك إسطبله");
  await denied("زائر يستعرض ملاك إسطبل العرض", () => getDocs(collection(dual.db, `${base()}/owners`)));
  await denied("مدير إسطبل آخر يقرأ خيل إسطبل العرض", () => getDocs(collection(outsider.db, `${base()}/horses`)));
  const after = await snapshotStable(STABLE);
  if (after !== before) {
    const original = Object.fromEntries(JSON.parse(before));
    const current = Object.fromEntries(JSON.parse(after));
    const paths = [...new Set([...Object.keys(original), ...Object.keys(current)])];
    const changed = paths.filter(path => JSON.stringify(original[path]) !== JSON.stringify(current[path]));
    fail("عزل: تغيّرت وثائق إسطبل العرض بعد محاولات حسابات من خارجه: " + changed.join("، "));
  }
  const other = await readState(mine);
  if (other.horses.length !== 1 || other.horses[0].name !== "خيل خارجي" || other.owners.length !== 1) fail("عزل: بيانات الإسطبل الخارجي ليست ما أنشأه صاحبه فقط");
  if (!failures.length) console.log("  لم يتغيّر إسطبل العرض بعد المحاولات المرفوضة، وكل حساب يرى إسطبله فقط");
}

// إسطبلي (الجولة ٣١): قراءات الخادم الجديدة عبر الوظائف الحقيقية: كشف الموظف (الأشهر المقفلة والمفتوحة)، وقفل مالك الخيل للموظف
// بحجز برسوم، وحجوزات خيل تغيّر مالكه. بعد قسم العزل (مقارنته اكتملت) وقبل حذف الموظف. سجلات جديدة فقط بمعرّفات e2e-r31-.
console.log("━━ الجولة ٣١: كشف الموظف، وقفل المالك، وحجوزات خيل تغيّر مالكه");
{
  const r31Fail = (text: string) => fail("الجولة ٣١: " + text);
  // أ) كشف الموظف: معرّفات الأشهر وحدها من financialPeriods (ما له basis، كاستعلام الخادم orderBy("basis"))، بلا أرقام تقارير.
  const periodsRef = adminDb.collection(`${base()}/financialPeriods`);
  const withBasis = async () => (await periodsRef.get()).docs.filter((d: any) => d.get("basis") != null);
  // بذرة العرض تمر بثلاثة أشهر فتنشئ فترات عادة؛ إن خلت، نكتب فترتين قديمتين (2020) ونحذفهما فور الفحص فلا يتأثر ما بعده.
  const temporary = (await withBasis()).length ? [] : ["2020-01", "2020-02"];
  const emptyBasis = { horses: [], mealTypes: [], expenses: [], income: [], expensePayments: [] };
  for (const [i, id] of temporary.entries())
    await periodsRef.doc(id).set({ id, closed: i === 0, basis: emptyBasis, createdAt: "2020-01-01T09:00:00.000Z", basisStartedAt: "2020-01-01" });
  const periods = await withBasis();
  const closedIds = periods.filter((d: any) => d.get("closed") === true).map((d: any) => d.id).sort();
  const openIds = periods.filter((d: any) => d.get("closed") !== true).map((d: any) => d.id).sort();
  for (const part of [undefined, "costs"]) {
    const label = `كشف الموظف${part ? " (المصروفات)" : ""}`;
    const got = await staff.call("ensureProfile", { view: "employeeLedger", ...(part ? { part } : {}) });
    const keys = ["closedMonths", "expensePayments", "expenses", ...(part ? [] : ["income"]), "openMonths", "unpaidMonths"];
    if (!isDeepStrictEqual(Object.keys(got).sort(), keys)) r31Fail(`${label}: الحقول ${Object.keys(got).sort().join("،")}`);
    if (!isDeepStrictEqual(got.closedMonths, closedIds) || !isDeepStrictEqual(got.openMonths, openIds)
      || ![...got.closedMonths, ...got.openMonths].every((m: unknown) => /^\d{4}-\d{2}$/.test(String(m))))
      r31Fail(`${label}: الأشهر ${JSON.stringify([got.closedMonths, got.openMonths])} والمتوقع ${JSON.stringify([closedIds, openIds])}`);
  }
  await rejected("الجولة ٣١: مالك الخيل فتح كشف الموظف", /كشف التشغيل للموظف فقط/, owner.call("ensureProfile", { view: "employeeLedger" }));
  for (const id of temporary) await periodsRef.doc(id).delete();

  // أمر واحد: يُتوقع بمنطق التطبيق (applyCommand) ويُقارن بالخادم كالعمليات العشوائية؛ والرفض برسالته ولا يغيّر شيئاً.
  const runOp = async (client: Client, action: string, requestId: string, data: Record<string, any>, id: string | undefined, label: string, expected = "") => {
    const prev = await readState(), nowMs = Date.now(), actor = actors.get(client.uid)!;
    // إسطبلي (T-153): كما ترسله شاشة مفتوحة الآن (owner-guard.ts).
    data = { ownership: ownershipOf(prev, prev.horses.map((h) => h.id)), ...data };
    let predictedError = "", serverError = "";
    try { applyCommand(prev, actor, { action, requestId, id, data }, new Date(nowMs).toISOString()); } catch (e) { predictedError = (e as Error).message; }
    try { await client.call("operate", { action, requestId, ...(id ? { id } : {}), data }); } catch (e) { serverError = (e as Error).message; }
    const next = await readState();
    if (!predictedError !== !serverError)
      r31Fail(`${label}: المنطق ${predictedError ? "رفض (" + predictedError + ")" : "قبل"} والخادم ${serverError ? "رفض (" + serverError.slice(0, 140) + ")" : "قبل"}`);
    if (expected ? !serverError.includes(expected) || !predictedError.includes(expected) : serverError)
      r31Fail(`${label}: ${serverError ? "رُفض: " + serverError.slice(0, 140) : "قُبل"}، والمتوقع ${expected ? "الرفض: " + expected : "القبول"}`);
    if (serverError && (!isDeepStrictEqual(project(prev), project(next)) || !isDeepStrictEqual(prev.horses, next.horses)))
      r31Fail(`${label}: الرفض غيّر الحجوزات أو العدادات أو الخيل`);
    if (!serverError && action.startsWith("booking.")) for (const rule of check(prev, next, { action, actor, id, data, requestId } as Cmd, nowMs)) r31Fail(`${label}: ${rule}`);
    return next;
  };
  const HORSE = "e2e-r31-horse", ownerKey = actors.get(owner.uid)!.ownerRecordId || owner.uid;
  const today = riyadhDay(Date.now()), [year, month] = today.split("-").map(Number);
  const nextMonthStart = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
  const day = (n: number) => riyadhDay(Date.now() + n * 86400_000);
  // أوقات خدمة SOLO الفارغة في يوم (العمليات العشوائية قد تشغل بعضها)، فلا يُرفض حجز بالسعة.
  const freeTimes = (s: State, date: string) => generateSlots(solo as any)
    .filter((t) => !Number(s.bookingSlots.find((x) => x.id === slotDocId(SOLO, date))?.counts?.[t] || 0));
  const horseForm = (h: Row, change: Record<string, unknown>) => ({ name: h.name, ownerId: h.ownerId, status: h.status, boardingFee: h.boardingFee,
    billingPolicy: h.billingPolicy, paymentTiming: h.paymentTiming, entryDate: h.entryDate, dueDate: h.dueDate, registrationNum: h.registrationNum ?? "",
    notes: h.notes ?? "", feeding: h.feeding || [], expectedRevision: horseFormRevision(h), ...change });
  let s = await readState();
  const other = s.owners.find((o) => o.id !== ownerKey && o.id !== owner.uid && !o.disabled && !o.deleted);
  if (!other) r31Fail("لا يوجد في البذرة مالك ثانٍ لنقل الخيل إليه");
  else {
    // خيل إيواء برسوم 0 تبدأ من الشهر القادم: لا بند في كشفه هذا الشهر، فقفل المالك يأتي من الحجز وحده.
    s = await runOp(founder, "horse.save", HORSE, { name: "خيل الجولة ٣١", ownerId: ownerKey, status: "boarding", boardingFee: 0, billingPolicy: "full_month",
      paymentTiming: "end", entryDate: today, dueDate: nextMonthStart, registrationNum: "", notes: "", feeding: [] }, undefined, "المدير يسجل خيل التجربة");
    const [d1, d2, d3] = [day(11), day(12), day(13)];
    const [t1, t2, t3] = freeTimes(s, d1), [t4] = freeTimes(s, d2), [t5] = freeTimes(s, d3);
    // ج-١) المالك الحالي يغيّر موعد حجز خيله ويلغيه: يُقبلان.
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله. والمالك نفسه يُرفض برسالة واتساب.
    s = await runOp(owner, "booking.create", "e2e-r32-owner-create", createData(s, SOLO, "owner", d1, t1, { horseId: HORSE }), undefined, "المالك يطلب حجزاً لخيله", OWNER_BOOKING_VIA_WHATSAPP);
    s = await runOp(staff, "booking.create", "e2e-r31-b0", createData(s, SOLO, "owner", d1, t1, { horseId: HORSE }), undefined, "الموظف يحجز لخيل المالك");
    s = await runOp(owner, "booking.move", "e2e-r31-b0-move", { date: d1, time: t2 }, "e2e-r31-b0", "المالك الحالي يغيّر موعد طلبه");
    s = await runOp(owner, "booking.cancel", "e2e-r31-b0-cancel", { expectedFee: 0 }, "e2e-r31-b0", "المالك الحالي يلغي طلبه");
    // ب) حجز مؤكد برسوم (60) على الخيل: الموظف يعدّل الملاحظات (يُقبل)، ولا يغيّر المالك (قفل المالك).
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله. (مؤكد عند إنشائه).
    s = await runOp(staff, "booking.create", "e2e-r31-b1", createData(s, SOLO, "owner", d1, t3, { horseId: HORSE }), undefined, "الموظف يحجز حجزاً ثانياً لخيل المالك");
    let horse = s.horses.find((h) => h.id === HORSE)!;
    if (horseHasStatementItems(s, horse, today)) r31Fail("لخيل التجربة بند في كشفه، فلا يُثبت الفحص أن القفل من الحجز");
    s = await runOp(staff, "horse.save", "e2e-r31-staff-notes", horseForm(horse, { notes: "ملاحظة من الموظف" }), HORSE, "الموظف يعدّل ملاحظات خيل عليه حجز مؤكد");
    horse = s.horses.find((h) => h.id === HORSE)!;
    s = await runOp(staff, "horse.save", "e2e-r31-staff-owner", horseForm(horse, { ownerId: other.id }), HORSE, "الموظف يغيّر مالك خيل عليه حجز مؤكد برسوم", HORSE_OWNER_LOCKED_STAFF);
    // ج-٢) طلب معلّق ثانٍ، ثم المدير ينقل الخيل إلى مالك آخر.
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل لا ينشئ حجزًا؛ الإدارة تحجز لخيله. ونقل المالك موعده بنفسه يعيده «معلّقًا».
    s = await runOp(staff, "booking.create", "e2e-r31-b2", createData(s, SOLO, "owner", d2, t4, { horseId: HORSE }), undefined, "الموظف يحجز حجزاً ثالثاً لخيل المالك");
    s = await runOp(owner, "booking.move", "e2e-r31-b2-move", { date: d3, time: t5 }, "e2e-r31-b2", "المالك ينقل موعده فيصير معلّقاً");
    s = await runOp(founder, "horse.save", "e2e-r31-transfer", horseForm(s.horses.find((h) => h.id === HORSE)!, { ownerId: other.id, ownerTransfer: "move" }), HORSE, "المدير ينقل الخيل لمالك آخر (D-021: المبلغ والحجوزات تنتقل)");
    // المالك السابق لا يلغي ولا يغيّر موعداً على خيل لم يعد له.
    // إسطبلي (الجولة ٣٢، N-09): الحجز المؤكد انتقل مع الخيل إلى المالك الجديد، فلم يعد حجز المالك السابق (كان: BOOKING_HORSE_NOT_YOURS).
    s = await runOp(owner, "booking.cancel", "e2e-r31-prev-cancel", { expectedFee: 0 }, "e2e-r31-b1", "المالك السابق يلغي حجزاً مؤكداً", "يمكنك إلغاء حجوزاتك فقط");
    if (s.bookings.find((b) => b.id === "e2e-r31-b1")?.ownerId !== other.id) r31Fail("الحجز المؤكد لم ينتقل مع الخيل إلى مالكه الجديد");
    s = await runOp(owner, "booking.move", "e2e-r31-prev-move", { date: d1, time: t2 }, "e2e-r31-b2", "المالك السابق يغيّر موعد طلب", BOOKING_HORSE_NOT_YOURS);
    // إسطبلي (T-091، متابعة النقل): الطلب المعلّق للمالك السابق أُلغي عند النقل نفسه وبُلِّغ به، فلا يُؤكَّد ولا يُرفض بعده. والإدارة تغيّر موعد المؤكد وتلغيه.
    if (s.bookings.find((b) => b.id === "e2e-r31-b2")?.status !== "cancelled") r31Fail("الطلب المعلّق للمالك السابق لم يُلغَ عند النقل");
    s = await runOp(staff, "booking.review", "e2e-r31-staff-confirm", { decision: "confirm" }, "e2e-r31-b2", "الموظف يؤكد طلب المالك السابق", "تمت مراجعة الحجز سابقًا");
    s = await runOp(founder, "booking.review", "e2e-r31-admin-confirm", { decision: "confirm" }, "e2e-r31-b2", "المدير يؤكد طلب المالك السابق", "تمت مراجعة الحجز سابقًا");
    s = await runOp(staff, "booking.move", "e2e-r31-team-move", { date: d2, time: t4 }, "e2e-r31-b1", "الموظف يغيّر موعد الحجز المؤكد بعد النقل");
    s = await runOp(founder, "booking.cancel", "e2e-r31-team-cancel", { expectedFee: 0 }, "e2e-r31-b1", "المدير يلغي الحجز المؤكد بعد النقل");
    s = await runOp(founder, "booking.review", "e2e-r31-team-reject", { decision: "reject" }, "e2e-r31-b2", "المدير يرفض طلب المالك السابق", "تمت مراجعة الحجز سابقًا");
    const left = s.bookings.filter((b) => String(b.id).startsWith("e2e-r31-")).map((b) => [b.id, b.status]).sort();
    if (!isDeepStrictEqual(left, [["e2e-r31-b0", "cancelled"], ["e2e-r31-b1", "cancelled"], ["e2e-r31-b2", "cancelled"]])) r31Fail(`حالات الحجوزات ${JSON.stringify(left)}`);
    if (s.horses.find((h) => h.id === HORSE)?.ownerId !== other.id) r31Fail("لم ينتقل الخيل إلى مالكه الجديد");
  }
}

// إسطبلي: تسجيل سداد يدوي واحد حتى لو أعاد العميل الطلب بعد عدم اعتماد الرد الأول.
console.log("━━ إعادة تسجيل سداد يدوي وسحب عضوية موظف متصل");
await adminDb.doc(`${base()}/visitorAccounts/e2e-manual-payment`).set({
  visitorId: "e2e-manual-payment", visitorName: "حساب سداد تجريبي",
  charges: [{ id: "e2e-charge", kind: "session", amount: 80, date: riyadhDay(Date.now()) }], payments: [],
});
const paymentCommand = {
  action: "visitor.payment", requestId: "e2e-payment-retry", id: "e2e-manual-payment",
  data: { amount: 40, method: "cash", paidAt: riyadhDay(Date.now()) },
};
await founder.call("operate", paymentCommand);
await founder.call("operate", paymentCommand);
const paymentAccount = (await adminDb.doc(`${base()}/visitorAccounts/e2e-manual-payment`).get()).data();
if (paymentAccount?.payments?.length !== 1 || paymentAccount.payments[0].amount !== 40
    || visitorBalance(paymentAccount).balance !== 40) {
  fail("إعادة طلب تسجيل السداد غيّرت الرصيد أو كرّرت السند");
}

const { doc: firestoreDoc, getDocFromServer } = await import("firebase/firestore");
const employeeHorse = firestoreDoc(staff.db, `${base()}/horses/${horseIds[0]}`);
if (!(await getDocFromServer(employeeHorse)).exists()) fail("الموظف النشط لم يقرأ الخيل المسموح له");
// D-128 (P-021 وP-065): الموظف يعدّل الخدمة؛ وتجهيز الحسابات لمالك الإسطبل ونائبه.
await rejected("الموظف استطاع تجهيز الحسابات", /لمالك الإسطبل فقط/,
  staff.call("operate", { action: "stable.setup", requestId: "e2e-staff-forbidden", data: { boardingDueTiming: "end", boardingBasis: "full_month" } }));
const beforeRevocation = (await readState()).bookings.find((b) => b.id === "e2e-fresh-price");
await founder.call("manageMember", { action: "delete", id: staff.uid });
await rejected("جلسة الموظف نفسها استطاعت القراءة بعد سحب العضوية", /permission-denied|insufficient permissions/i,
  getDocFromServer(employeeHorse));
// إسطبلي: رسالة الصفة غير المعروفة تستخدم وصف العضوية الجديد.
// إسطبلي (الجولة ٢٥): رسالة الخادم صارت «نوع العضوية غير معروف» (قرار أمجد د٣).
await rejected("جلسة الموظف نفسها استطاعت تنفيذ أمر بعد سحب العضوية", /غير مسجل|معطل أو محذوف|الحساب غير متاح|نوع العضوية غير معروف/,
  staff.call("operate", { action: "booking.review", requestId: "e2e-staff-revoked", id: "e2e-fresh-price", data: { decision: "confirm" } }));
if (!isDeepStrictEqual((await readState()).bookings.find((b) => b.id === "e2e-fresh-price"), beforeRevocation))
  fail("تغير حجز قائم بعد محاولة الموظف المحذوف");

console.log(failures.length ? `\n✗ ${failures.length} مشكلة` : "\n✓ نجحت تجارب الخادم الحقيقي");
process.exit(failures.length ? 1 : 0);
