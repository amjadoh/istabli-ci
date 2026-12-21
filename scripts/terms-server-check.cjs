// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// إسطبلي: شروط وأحكام الإسطبل على وظائف الخادم الحقيقية (functions/lib) ومحاكي Firestore المعزول، بحسابات مصطنعة.
//   • المدير وحده يحفظ الشروط؛ كل تغيير نسخة جديدة محفوظة بنصها.
//   • حجز الزائر وطلب الإيواء يُرفضان بلا موافقة على النسخة الحالية، وسجل الموافقة يُكتب مع الأمر نفسه.
//   • تسجيل الإسطبل يحفظ الوصف وموقع الخريطة مسودةً للصفحة العامة، ويرفض رابطاً ليس من خرائط Google.
const assert = require("node:assert/strict"),
  path = require("node:path"),
  { createRequire } = require("node:module");
const backend = createRequire(path.resolve(__dirname, "../functions/package.json"));

async function main() {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator required");
  process.env.GCLOUD_PROJECT = "demo-stables";
  process.env.FIRESTORE_DATABASE_ID = "(default)";
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  process.env.PLATFORM_ADMIN_EMAILS = "boss@example.test";
  const functions = require("../functions/lib/index");
  const { getAuth } = backend("firebase-admin/auth"),
    { getFirestore } = backend("firebase-admin/firestore"),
    { deleteApp, getApp } = backend("firebase-admin/app");
  const { bookingPrice, bookingPolicy } = require("../functions/lib/services"),
    { businessDay } = require("../functions/lib/dates"),
    { termsHash } = require("../functions/lib/terms");
  const db = getFirestore();
  const auth = getAuth(), accounts = new Map();
  const account = (uid) => { accounts.set(uid, { uid, email: uid + "@example.test", emailVerified: true, disabled: false, providerData: [{ providerId: "google.com" }, { providerId: "password" }], displayName: "حساب " + uid }); return uid; };
  const missing = () => Object.assign(new Error("no such user"), { code: "auth/user-not-found" });
  auth.getUser = async (uid) => accounts.get(uid) || Promise.reject(missing());
  auth.getUserByEmail = async (email) => [...accounts.values()].find((u) => u.email === email) || Promise.reject(missing());
  const token = (uid) => ({ email: accounts.get(uid)?.email, email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" } });
  const call = (name, uid, data) => functions[name].run({ data, auth: uid ? { uid, token: token(uid) } : undefined });
  const operate = (uid, stableId, action, requestId, rest = {}) => call("operate", uid, { stableId, action, requestId, ...rest });
  const read = async (p) => (await db.doc(p).get()).data();
  const exists = async (p) => (await db.doc(p).get()).exists;
  const today = businessDay(new Date().toISOString());
  const day = (offset) => { const [y, m, d] = today.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10); };
  let checks = 0;
  const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
  async function refused(label, run, pattern) {
    let error;
    try { await run(); } catch (e) { error = e; }
    assert.ok(error, `${label}: كان يجب أن يُرفض`);
    assert.match(String(error.message), pattern, `${label}: «${error.message}»`);
    checks++;
  }

  try {
    for (const uid of ["tboss", "tvisitor", "tother"]) account(uid);
    // ---- ١) التسجيل: الوصف وموقع الخريطة ----
    const base = { requestId: "terms-stable-a", name: "إسطبل الشروط", city: "الرياض" };
    await refused("رابط ليس من الخرائط", () => call("createStable", "tboss", { ...base, mapUrl: "https://example.com/maps" }), /خرائط Google/);
    await refused("رابط http", () => call("createStable", "tboss", { ...base, mapUrl: "http://maps.google.com/?q=1,2" }), /https/);
    const A = (await call("createStable", "tboss", { ...base, description: " إيواء وتدريب ودروس ركوب ", mapUrl: "https://www.google.com/maps?q=24.700000,46.700000" })).stableId;
    const page = await read(`stables/${A}/page/state`);
    same([page.options.description, page.options.mapUrl], ["إيواء وتدريب ودروس ركوب", "https://www.google.com/maps?q=24.700000,46.700000"]);
    for (const good of ["https://maps.app.goo.gl/AbCd123", "https://maps.google.com/?q=24.7,46.7", "https://www.google.com.sa/maps/place/x"])
      await call("stablePage", "tboss", { stableId: A, action: "save", description: "وصف", website: "", mapUrl: good });
    same((await read(`stables/${A}/page/state`)).options.mapUrl, "https://www.google.com.sa/maps/place/x");

    // ---- ٢) حفظ الشروط: المدير وحده، ونسخ مرقّمة محفوظة ----
    const terms = (uid, data) => call("stableTerms", uid, { stableId: A, ...data });
    const V1 = "١. الالتزام بالموعد.\n٢. الأطفال بمرافقة ولي أمر.", B1 = "١. الرسوم أول كل شهر.\n٢. للإسطبل حبس الخيل حتى السداد.";
    await refused("غير عضو يحفظ", () => terms("tother", { action: "save", kind: "visit", text: V1 }), /./);
    await refused("نوع مجهول", () => terms("tboss", { action: "save", kind: "other", text: V1 }), /نوع الشروط/);
    await refused("نص قصير", () => terms("tboss", { action: "save", kind: "visit", text: "قصير" }), /قصيرة/);
    await refused("نص طويل", () => terms("tboss", { action: "save", kind: "visit", text: "س".repeat(6001) }), /طويلة/);
    same(await exists(`stableTerms/${A}`), false, "لا شيء حُفظ");

    // بلا شروط: الحجز وطلب الإيواء يعملان كما كانا.
    await db.doc(`publicStables/${A}`).set({ name: "إسطبل الشروط", version: 1, services: [], whatsapp: "" });
    same((await call("joinAsVisitor", "tvisitor", { stableId: A })).joined, true);
    await refused("زائر يحفظ الشروط", () => terms("tvisitor", { action: "save", kind: "visit", text: V1 }), /لمالك الإسطبل فقط/);
    await refused("زائر يقرأ سجل الموافقات", () => terms("tvisitor", { action: "acceptances" }), /لمالك الإسطبل فقط/);
    const ride = { kind: "booking", name: "ركوب", description: "جلسة", duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00",
      capacity: 20, visitorPrice: 0, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "none", percent: 0 } };
    await operate("tboss", A, "service.save", "terms-ride", { data: ride });
    const svc = { ...(await read(`stables/${A}/services/terms-ride`)), id: "terms-ride" };
    const book = (requestId, time, extra = {}, offset = 1) => operate("tvisitor", A, "booking.create", requestId, { data: { serviceId: svc.id, date: day(offset), time, acceptPolicy: true, expectedPrice: 0, expectedPolicy: bookingPolicy(svc, bookingPrice(svc, "visitor"), "visitor").text, ...extra } });
    const request = (requestId, extra = {}) => operate("tvisitor", A, "request.create", requestId, { data: { horseName: "مهرة", age: "4", requestType: "boarding", notes: "", ...extra } });
    await book("terms-book-0", "09:00");
    same(await exists(`stables/${A}/termsAcceptances/visit_terms-book-0`), false, "بلا شروط لا يُكتب سجل موافقة");

    same(await terms("tboss", { action: "save", kind: "visit", text: "  " + V1 + "\n\n\n" }), { ok: true, version: 1, changed: true });
    same(await terms("tboss", { action: "save", kind: "visit", text: V1 }), { ok: true, version: 1, changed: false }, "النص نفسه لا ينشئ نسخة");
    same(await terms("tboss", { action: "save", kind: "boarding", text: B1 }), { ok: true, version: 1, changed: true });
    const B2 = B1 + "\n٣. الإنهاء بإشعار قبل ثلاثين يومًا.";
    same((await terms("tboss", { action: "save", kind: "boarding", text: B2 })).version, 2);
    const current = await read(`stableTerms/${A}`);
    same([current.visit.text, current.visit.version, current.boarding.text, current.boarding.version], [V1, 1, B2, 2]);
    same([(await read(`stables/${A}/termsVersions/boarding_1`)).text, (await read(`stables/${A}/termsVersions/boarding_2`)).text, (await read(`stables/${A}/termsVersions/visit_1`)).textHash], [B1, B2, termsHash(V1)], "كل نسخة محفوظة بنصها");

    // ---- ٣) الحجز وطلب الإيواء يشترطان الموافقة على النسخة الحالية ----
    await refused("حجز بلا موافقة", () => book("terms-book-1", "10:00"), /اقرأ شروط الإسطبل/);
    await refused("حجز بنسخة غير الحالية", () => book("terms-book-1", "10:00", { termsVersion: 7 }), /حدّث الإسطبل شروطه/);
    await refused("حجز بنسخة غير رقمية", () => book("terms-book-1", "10:00", { termsVersion: "1" }), /اقرأ شروط الإسطبل/);
    same(await exists(`stables/${A}/bookings/terms-book-1`), false, "لا حجز بلا موافقة");
    await book("terms-book-1", "10:00", { termsVersion: 1 });
    const accepted = await read(`stables/${A}/termsAcceptances/visit_terms-book-1`);
    same([accepted.kind, accepted.version, accepted.textHash, accepted.uid, accepted.email, accepted.action, accepted.requestId],
      ["visit", 1, termsHash(V1), "tvisitor", "tvisitor@example.test", "booking.create", "terms-book-1"]);
    assert.ok(!Number.isNaN(Date.parse(accepted.acceptedAt))); checks++;
    same((await read(`stables/${A}/bookings/terms-book-1`)).status, "pending");
    // المدير يحجز باسم زائر: لا يُطلب منه شيء.
    await operate("tboss", A, "booking.create", "terms-book-staff", { data: { serviceId: svc.id, who: "visitor", visitorName: "ضيف", visitorPhone: "0551234567", date: day(1), time: "11:00", acceptPolicy: true, expectedPrice: 0, expectedPolicy: bookingPolicy(svc, 0, "visitor").text } });

    await refused("طلب إيواء بلا موافقة", () => request("terms-request-1"), /اقرأ شروط الإسطبل/);
    await refused("طلب إيواء بنسخة قديمة", () => request("terms-request-1", { termsVersion: 1 }), /حدّث الإسطبل شروطه/);
    same(await exists(`stables/${A}/registrationRequests/terms-request-1`), false);
    await request("terms-request-1", { termsVersion: 2 });
    same((await read(`stables/${A}/termsAcceptances/boarding_terms-request-1`)).textHash, termsHash(B2));
    // إعادة الطلب نفسه بعد تغيير الشروط: نجاح بلا تكرار (الموافقة الأولى قائمة على نسختها).
    await terms("tboss", { action: "save", kind: "boarding", text: B2 + "\n٤. بند جديد مضاف لاحقًا." });
    same(await request("terms-request-1", { termsVersion: 2 }), { ok: true });
    same((await read(`stables/${A}/termsAcceptances/boarding_terms-request-1`)).version, 2, "السجل القديم لا يتغير");
    // إزالة الشروط: لا تُطلب موافقة بعدها.
    same((await terms("tboss", { action: "save", kind: "visit", text: "" })).version, 2);
    await book("terms-book-2", "12:00", {}, 2);

    const log = (await terms("tboss", { action: "acceptances" })).items;
    same(log.map((row) => [row.kind, row.version, row.action]).sort(), [["boarding", 2, "request.create"], ["visit", 1, "booking.create"]]);
    console.log(`PASS stable terms on the real handlers: ${checks} assertions (registration details, versions, consent gate, acceptance log)`);
  } finally {
    await deleteApp(getApp());
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
