// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// إسطبلي: إصلاحات مراجعتي الأمان والمنطق على وظائف الخادم الحقيقية (functions/lib) ومحاكي Firestore المعزول،
// بحسابات مصطنعة (دليل حسابات في الذاكرة). كل فحص هنا كان يفشل قبل الإصلاح:
//   • حد إنشاء الإسطبلات تحت التزامن، وتنظيف اسم الإسطبل.
//   • الصفة تُفحص قبل قراءة أي مجموعة (زائر يطلب أمراً للإدارة في إسطبل كبير)، ومعرّف الطلب إلزامي.
//   • نافذة الحجوزات تضيق بدل أن يتوقف الحجز كله عند امتلائها.
//   • الإضافة بالبريد مغلقة خارج المحاكي ولا تعيد معرّف حساب؛ «مغادرة الإسطبل».
//   • الدعوة تسقط حين يفقد منشئها صفة المدير؛ الزائر يُرقّى بدعوة؛ الاسم المخزّن بغير نص يُصلَح.
//   • حد ملاحظات التطبيق للحساب في اليوم عبر إسطبلاته.
//   • رقم واتساب الصفحة المنشورة يُسحب فوراً عند تغييره أو إلغاء إظهاره.
//   • «جرّب ببيانات تجريبية»: تعبئة ومسح ما أُنشئ بالضبط، وما عدّله المستخدم يبقى.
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
    { getFirestore, Timestamp } = backend("firebase-admin/firestore"),
    { deleteApp, getApp } = backend("firebase-admin/app");
  const { LAYER_LIMITS } = require("../functions/lib/layer-rules"),
    { bookingPrice, bookingPolicy } = require("../functions/lib/services"),
    { businessDay } = require("../functions/lib/dates");
  const db = getFirestore();
  const notMember = new RegExp(require("../functions/lib/access").NOT_A_MEMBER);
  const auth = getAuth(), accounts = new Map();
  const account = (uid, extra = {}) => { accounts.set(uid, { uid, email: uid + "@example.test", emailVerified: true, disabled: false, providerData: [{ providerId: "google.com" }, { providerId: "password" }], displayName: "حساب " + uid, ...extra }); return uid; };
  const missing = () => Object.assign(new Error("no such user"), { code: "auth/user-not-found" });
  auth.getUser = async (uid) => accounts.get(uid) || Promise.reject(missing());
  auth.getUserByEmail = async (email) => [...accounts.values()].find((u) => u.email === email) || Promise.reject(missing());
  let created = 0;
  auth.createUser = async () => { created++; throw new Error("غير متوقع: إنشاء حساب"); };
  const token = (uid) => ({ email: accounts.get(uid)?.email, email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" } });
  const call = (name, uid, data) => functions[name].run({ data, auth: uid ? { uid, token: token(uid) } : undefined });
  const operate = (uid, stableId, action, requestId, rest = {}) => call("operate", uid, { stableId, action, requestId, ...rest });
  const read = async (p) => (await db.doc(p).get()).data();
  const exists = async (p) => (await db.doc(p).get()).exists;
  const today = businessDay(new Date().toISOString());
  const day = (offset) => { const [y, m, d] = today.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10); };
  let checks = 0;
  const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
  const ok = (value, message) => { assert.ok(value, message); checks++; };
  async function refused(label, run, pattern) {
    let error;
    try { await run(); } catch (e) { error = e; }
    assert.ok(error, `${label}: كان يجب أن يُرفض`);
    assert.match(String(error.message), pattern, `${label}: «${error.message}»`);
    checks++;
    return error;
  }
  const fill = async (p, count, make) => {
    for (let i = 0; i < count; i += 400) {
      const batch = db.batch();
      for (let j = i; j < Math.min(count, i + 400); j++) batch.set(db.doc(`${p}/f${String(j).padStart(5, "0")}`), make(j));
      await batch.commit();
    }
  };

  try {
    for (const uid of ["founder", "racer", "visitor", "visitor2", "employee", "admin2", "guest", "boss", "weird"]) account(uid);
    // ---- ١) إنشاء الإسطبل: الاسم يُنظَّف، وخمسة طلبات متزامنة من حساب واحد لا تتجاوز الحد ----
    const A = (await call("createStable", "founder", { requestId: "abuse-stable-a", name: "‮  إسطبل⁦ الاختبار\n ", city: "الرياض" })).stableId;
    same((await read(`stables/${A}`)).name, "إسطبل الاختبار", "اسم بلا رموز اتجاه أو أسطر");
    await refused("اسم طويل", () => call("createStable", "founder", { requestId: "abuse-stable-long", name: "س".repeat(61), city: "الرياض" }), /اسم الإسطبل/);
    const race = await Promise.allSettled([1, 2, 3, 4, 5].map((n) => call("createStable", "racer", { requestId: "abuse-race-" + n, name: "سباق " + n, city: "جدة" })));
    same(race.filter((r) => r.status === "fulfilled").length, 3, "خمسة طلبات متزامنة: ثلاثة إسطبلات فقط");
    same((await db.collection("stables").where("createdBy", "==", "racer").get()).size, 3);
    same((await read("accountLimits/racer")).stablesCreated, 3);

    // ---- ٢) الإضافة بالبريد: لا تعيد معرّف الحساب، ومغلقة خارج المحاكي ----
    const added = await call("manageMember", "founder", { stableId: A, action: "create", data: { email: "employee@example.test", displayName: "موظف", phoneNumber: "0551112222", role: "employee" } });
    same(added, { ok: true }, "لا يُعاد معرّف الحساب");
    await call("manageMember", "founder", { stableId: A, action: "create", data: { email: "admin2@example.test", displayName: "مدير ثانٍ", phoneNumber: "0551112223", role: "admin" } });
    process.env.GCLOUD_PROJECT = "istabli-real";
    await refused("الإضافة بالبريد في مشروع حقيقي", () => call("manageMember", "founder", { stableId: A, action: "create", data: { email: "victim@example.test", displayName: "x", phoneNumber: "1", role: "admin" } }), /برابط دعوة/);
    process.env.GCLOUD_PROJECT = "demo-stables";
    same([created, await exists(`stables/${A}/users/victim`)], [0, false], "لا حساب أُنشئ ولا عضوية");

    // ---- ٣) الصفة قبل القراءة: إسطبل فيه أكثر من 4000 سجل في مجموعة يحتاجها أمر الإدارة ----
    await db.doc(`publicStables/${A}`).set({ name: "إسطبل الاختبار", version: 1, services: [], whatsapp: "966551234567" });
    same((await call("joinAsVisitor", "visitor", { stableId: A })).joined, true);
    await fill(`stables/${A}/expensePayments`, 4001, (j) => ({ expenseId: "x", amount: 1, paidAt: "2026-01-01", n: j }));
    // إسطبلي (الجولة ٥): الموظف لا يحفظ التقرير الشهري أصلًا، فيُرفض بصفته قبل القراءة. والحد يبقى مختبرًا على المدير.
    await refused("موظف: التقرير الشهري لمالك الإسطبل فقط", () => operate("employee", A, "finance.snapshot", "abuse-snapshot-1", { data: {} }), /لمالك الإسطبل فقط/);
    await refused("مدير: الحد يمنع القراءة", () => operate("founder", A, "finance.snapshot", "abuse-snapshot-1b", { data: {} }), /حجم السجلات/);
    // قبل الإصلاح كان الزائر يصل إلى قراءة المجموعات فيُرفض بسبب حجمها؛ الآن يُرفض بصفته قبل أي قراءة.
    await refused("زائر: أمر للإدارة يُرفض قبل القراءة", () => operate("visitor", A, "finance.snapshot", "abuse-snapshot-2", { data: {} }), /للإدارة والموظف فقط/);
    await refused("زائر: قبول طلب غير موجود", () => operate("visitor", A, "expense.pay", "abuse-snapshot-3", { id: "x", data: {} }), /للإدارة والموظف فقط/);
    await refused("بلا معرف طلب", () => call("operate", "founder", { stableId: A, action: "profile.save", data: { displayName: "x" } }), /عملية غير معروفة/);
    await refused("معرف طلب غير نصي", () => call("operate", "founder", { stableId: A, action: "profile.save", requestId: 12345678, data: { displayName: "x" } }), /عملية غير معروفة/);
    for (const batchStart of [0, 400, 800, 1200, 1600, 2000, 2400, 2800, 3200, 3600, 4000]) {
      const batch = db.batch();
      for (let j = batchStart; j < Math.min(4001, batchStart + 400); j++) batch.delete(db.doc(`stables/${A}/expensePayments/f${String(j).padStart(5, "0")}`));
      await batch.commit();
    }

    // ---- ٤) الحجوزات: نافذة القراءة تضيق عند امتلائها، وحدود الزائر ----
    const ride = { kind: "booking", name: "‮ركوب\n الخيل", description: "جلسة", duration: 30, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "08:00", to: "20:00",
      capacity: 20, visitorPrice: 0, ownerFree: true, ownerPrice: 0, policy: { freeHours: 0, noShow: "none", percent: 0 } };
    await operate("founder", A, "service.save", "abuse-ride", { data: ride });
    same((await read(`stables/${A}/services/abuse-ride`)).name, "ركوب الخيل", "اسم الخدمة نظيف");
    const svc = { ...(await read(`stables/${A}/services/abuse-ride`)), id: "abuse-ride" };
    const book = (uid, requestId, date, time) => operate(uid, A, "booking.create", requestId, { data: { serviceId: svc.id, date, time, acceptPolicy: true, expectedPrice: 0, expectedPolicy: bookingPolicy(svc, bookingPrice(svc, "visitor"), "visitor").text } });
    // 4001 حجز قديم داخل نافذة الستين يوماً (قبل أسبوعين): كان كل أمر حجز يتوقف.
    await fill(`stables/${A}/bookings`, 4001, () => ({ who: "visitor", visitorId: "old", serviceId: "abuse-ride", date: day(-14), time: "09:00", status: "attended", duration: 30 }));
    await book("visitor", "abuse-book-1", day(1), "09:00");
    same((await read(`stables/${A}/bookings/abuse-book-1`)).status, "pending", "الحجز يعمل رغم امتلاء النافذة الطويلة");
    await book("visitor", "abuse-book-2", day(1), "10:00");
    await refused("حجز ثالث في اليوم نفسه", () => book("visitor", "abuse-book-3", day(1), "11:00"), /حجزان قائمان/);
    for (const [n, d] of [[3, 2], [4, 2], [5, 3]]) await book("visitor", "abuse-book-" + n, day(d), n % 2 ? "09:00" : "10:00");
    await refused("حجز سادس قائم", () => book("visitor", "abuse-book-6", day(4), "09:00"), /5 حجوزات قائمة/);
    same((await db.collection(`stables/${A}/bookings`).where("visitorId", "==", "visitor").get()).size, 5);

    // ---- ٥) الاسم المخزّن بغير نص: لا يصل إلى سجلات غيره، ويُصلَح عند الدخول ----
    await call("joinAsVisitor", "weird", { stableId: A });
    await db.doc(`stables/${A}/users/weird`).update({ displayName: { boom: 1 }, phoneNumber: "x".repeat(5000) });
    await operate("weird", A, "request.create", "abuse-weird-request", { data: { horseName: "مهرة", age: "3", requestType: "boarding" } });
    same(typeof (await read(`stables/${A}/registrationRequests/abuse-weird-request`)).ownerName, "string");
    same(typeof (await read(`stables/${A}/activities/abuse-weird-request`)).performedByName, "string");
    await call("ensureProfile", "weird", { stableId: A });
    const healed = await read(`stables/${A}/users/weird`);
    same([typeof healed.displayName, healed.phoneNumber.length <= LAYER_LIMITS.phoneMax], ["string", true], "الدخول يصلح الاسم والجوال");

    // ---- ٦) الدعوات: تسقط حين يفقد منشئها صفة المدير؛ والزائر يُرقّى بالدعوة ولا تُنزَّل صفة ----
    const invite = (uid, data) => call("stableInvites", uid, { stableId: A, ...data });
    const byAdmin2 = await invite("admin2", { action: "create", role: "employee" });
    const byAdmin2b = await invite("admin2", { action: "create", role: "viewer" });
    await call("manageMember", "founder", { stableId: A, action: "update", id: "admin2", data: { role: "employee", displayName: "مدير ثانٍ", phoneNumber: "0551112223" } });
    same([(await read(`invites/${byAdmin2.id}`)).status, (await read(`invites/${byAdmin2b.id}`)).status], ["revoked", "revoked"], "تغيير صفته يلغي دعواته");
    await refused("قبول دعوة مدير لم يعد مديراً", () => call("inviteAccept", "guest", { token: byAdmin2.token }), /لم يعد صالحًا/);
    // دعوة باقية مفتوحة (كُتبت قبل الإصلاح) ومنشئها مُوقف: تُرفض عند القبول.
    await call("manageMember", "founder", { stableId: A, action: "update", id: "admin2", data: { role: "admin", displayName: "مدير ثانٍ", phoneNumber: "0551112223" } });
    const stale = await invite("admin2", { action: "create", role: "employee" });
    await db.doc(`stables/${A}/users/admin2`).update({ disabled: true });
    await refused("قبول دعوة منشئها موقوف", () => call("inviteAccept", "guest", { token: stale.token }), /لم يعد صالحًا/);
    await db.doc(`stables/${A}/users/admin2`).update({ disabled: false });
    await call("manageMember", "founder", { stableId: A, action: "disable", id: "admin2" });
    same((await read(`invites/${stale.id}`)).status, "revoked", "الإيقاف يلغي دعواته");
    // الزائر (حجوزاته قائمة) يقبل دعوة مالك من المدير: تُرقّى عضويته وتبقى حجوزاته له.
    const ownerInvite = await invite("founder", { action: "create", role: "owner" });
    const accepted = await call("inviteAccept", "visitor", { token: ownerInvite.token });
    same([accepted.role, (await read(`stables/${A}/users/visitor`)).role, (await read(`stables/${A}/users/visitor`)).upgradedFrom, (await read(`users/visitor/memberships/${A}`)).role], ["owner", "owner", "visitor", "owner"]);
    same((await read(`stables/${A}/bookings/abuse-book-1`)).visitorId, "visitor", "حجوزاته كزائر باقية");
    await operate("visitor", A, "booking.cancel", "abuse-cancel-after-upgrade", { id: "abuse-book-1", data: { expectedFee: 0 } });
    same((await read(`stables/${A}/bookings/abuse-book-1`)).status, "cancelled", "ويديرها بعد الترقية");
    // مالك (أو موظف) لا تُستبدل عضويته بدعوة.
    const employeeInvite = await invite("founder", { action: "create", role: "employee" });
    await refused("مالك يقبل دعوة موظف", () => call("inviteAccept", "visitor", { token: employeeInvite.token }), /عضو في هذا الإسطبل من قبل/);

    // ---- ٧) «مغادرة الإسطبل» ----
    await call("joinAsVisitor", "visitor2", { stableId: A });
    await call("manageMember", "visitor2", { stableId: A, action: "leave" });
    same([(await read(`stables/${A}/users/visitor2`)).deleted, await exists(`users/visitor2/memberships/${A}`)], [true, false]);
    same((await call("joinAsVisitor", "visitor2", { stableId: A })).joined, true, "يعود زائراً بنفسه");
    await refused("مالك الإسطبل لا يغادر", () => call("manageMember", "founder", { stableId: A, action: "leave" }), /مالك الإسطبل/);

    // ---- ٨) رقم واتساب الصفحة المنشورة ----
    await operate("founder", A, "settings.save", "abuse-settings-1", { data: { stableName: "إسطبل الاختبار", city: "الرياض", whatsapp: "0551234567" } });
    same((await read(`publicStables/${A}`)).whatsapp, "966551234567", "الرقم نفسه لا يُمس");
    await operate("founder", A, "settings.save", "abuse-settings-2", { data: { stableName: "إسطبل الاختبار", city: "الرياض", whatsapp: "0559999999" } });
    same((await read(`publicStables/${A}`)).whatsapp, "", "تغيير الرقم يسحب القديم من الصفحة المنشورة");
    await db.doc(`publicStables/${A}`).update({ whatsapp: "966559999999" });
    await call("stablePage", "founder", { stableId: A, action: "save", description: "وصف", publishWhatsapp: false });
    same((await read(`publicStables/${A}`)).whatsapp, "", "إلغاء «أظهر رقم واتساب» يسحبه فوراً");
    same((await call("stablePage", "founder", { stableId: A, action: "get" })).liveWhatsapp, false);
    // إسطبلي: نسخة مطابقة للمنشورة (نصاً وصوراً) لا تُنشر من جديد؛ أي تعديل يُنشر مباشرة (D-128).
    const settingsNow = await read(`stables/${A}/settings/main`), stableNow = await read(`stables/${A}`);
    await db.doc(`stables/${A}/page/state`).set({ live: { version: 1 }, lastVersion: 1, request: null }, { merge: true });
    await db.doc(`publicStables/${A}`).set({ name: stableNow.name, city: stableNow.city, district: stableNow.district || "", description: "وصف", whatsapp: "", website: "", version: 1, services: [] });
    await refused("إرسال نسخة مطابقة للمنشورة", () => call("stablePage", "founder", { stableId: A, action: "submit" }), /مطابقة لهذه النسخة/);
    await call("stablePage", "founder", { stableId: A, action: "save", description: "وصف جديد", publishWhatsapp: false });
    same((await call("stablePage", "founder", { stableId: A, action: "submit" })).version, 2, "التعديل يُنشر");
    same((await read(`publicStables/${A}`)).description, "وصف جديد");
    ok(settingsNow, "الإعدادات موجودة");
    // إسطبلي: إخفاء المشرف يسحب النسخة المعلّقة معه (كانت تبقى في الطابور).
    // D-128: طلب معلّق من قبل النشر المباشر.
    await db.doc(`platformReviews/${A}`).set({ stableId: A, version: 3, content: {}, submittedAt: new Date() });
    await db.doc(`stables/${A}/page/state`).set({ request: { version: 3, status: "pending" } }, { merge: true });
    await call("platformAdmin", "boss", { action: "hide", stableId: A, reason: "صورة غير مناسبة" });
    const hiddenPage = await read(`stables/${A}/page/state`);
    same([hiddenPage.hidden.by, hiddenPage.request.status, await exists(`platformReviews/${A}`)], ["platform", "withdrawn", false]);

    // ---- ٩) ملاحظات التطبيق: حد الحساب في اليوم عبر إسطبلاته ----
    const note = (stableId, n, size) => call("appFeedback", "racer", { stableId, action: "create", id: `abuse_note_${stableId.slice(-6)}_${n}`, text: "ملاحظة " + n, version: "0.1.0",
      files: size ? [{ name: "a.png", size, sha256: "a".repeat(64), mime: "image/png" }, { name: "b.png", size, sha256: "b".repeat(64), mime: "image/png" }] : [] });
    const racerStables = (await db.collection("stables").where("createdBy", "==", "racer").get()).docs.map((d) => d.id);
    await note(racerStables[0], 1, 10 * 1024 * 1024);
    await note(racerStables[1], 2, 10 * 1024 * 1024);
    await refused("مرفقات فوق حد الحساب اليومي (إسطبل ثالث)", () => note(racerStables[2], 3, 1024), /حد حجم المرفقات/);
    await note(racerStables[2], 4, 0);
    for (let n = 5; n < 18; n++) await note(racerStables[n % 2], n, 0);
    for (let n = 18; n < 22; n++) await note(racerStables[2], n, 0);
    await refused("الملاحظة الحادية والعشرون للحساب", () => note(racerStables[2], 22, 0), /حد الملاحظات اليوم/);

    // ---- ١٠) «جرّب ببيانات تجريبية» ----
    const S = (await call("createStable", "boss", { requestId: "abuse-stable-sample", name: "إسطبل التجربة", city: "الرياض" })).stableId;
    const sample = (uid, action, stableId = S) => call("sampleData", uid, { stableId, action });
    await refused("ليس عضواً في الإسطبل", () => sample("founder", "fill"), notMember);
    await refused("مدير غير أساسي", () => sample("employee", "fill", A), /لمالك الإسطبل ونائبه فقط/);
    await refused("إسطبل فيه خيل", async () => {
      await operate("founder", A, "owner.save", "abuse-owner-real", { data: { displayName: "مالك حقيقي", phoneNumber: "0551231231" } });
      await operate("founder", A, "horse.save", "abuse-horse-real", { data: { name: "حقيقي", ownerId: "abuse-owner-real", status: "boarding", boardingFee: 100, entryDate: day(-3), dueDate: day(27), feeding: [], notes: "" } });
      return sample("founder", "fill", A);
    }, /خيل مسجلة/);
    const filled = await sample("boss", "fill");
    ok(filled.created > 30, "أُنشئت سجلات: " + filled.created);
    same((await read(`stables/${S}/settings/main`)).sampleData, true, "علامة الشريط في الإعدادات");
    const horses = (await db.collection(`stables/${S}/horses`).get()).docs;
    same(horses.length, 6);
    // إسطبلي: الوسم في المعرّف والسجل، والأسماء المعروضة هي الأسماء التسويقية.
    ok(horses.every(h=>h.id.startsWith("sample-") && h.data().name && !h.data().name.includes("تجريبي")), "علامة الخيل وأسماؤها");
    const nextWorkingDay=new Date(day(1)+"T12:00Z").getUTCDay()===5 ? day(2) : day(1);
    ok((await db.collection(`stables/${S}/bookings`).get()).size === (day(0).slice(0,7)===nextWorkingDay.slice(0,7)?24:27) && (await db.collection(`stables/${S}/owners`).get()).size === 4, "حجوزات وملاك");
    await refused("تعبئة ثانية", () => sample("boss", "fill"), /موجودة/);
    // المستخدم يعدّل خيلاً تجريبياً ويضيف خيلاً حقيقياً: الأول يبقى بعد المسح، والثاني لا يُمس.
    const P = `sample-1-`;
    const edited = horses.find((h) => h.id === P + "horse-ghaith").data();
    await operate("boss", S, "horse.save", "abuse-edit-ghaith", { id: P + "horse-ghaith", data: { name: "غيث (صار حقيقياً)", ownerId: edited.ownerId, status: edited.status, boardingFee: 1400, entryDate: edited.entryDate, dueDate: edited.dueDate, feeding: edited.feeding, notes: "" } });
    await operate("boss", S, "owner.save", "abuse-real-owner", { data: { displayName: "مالك حقيقي", phoneNumber: "0557777777" } });
    same((await sample("boss", "status")).edited >= 1, true, "التعديل مُعلَّم");
    const cleared = await sample("boss", "clear");
    ok(cleared.kept >= 1 && cleared.removed > 20, JSON.stringify(cleared));
    same((await db.collection(`stables/${S}/horses`).get()).docs.map((d) => d.id), [P + "horse-ghaith"], "يبقى الخيل المعدَّل فقط");
    const keptHorse = await read(`stables/${S}/horses/${P}horse-ghaith`);
    same(await exists(`stables/${S}/owners/${keptHorse.ownerId}`), true, "ومالكه باقٍ معه");
    ok(keptHorse.feeding.every((f) => f.mealTypeId), "وأعلافه");
    for (const f of keptHorse.feeding) same(await exists(`stables/${S}/mealTypes/${f.mealTypeId}`), true, "صنف علفه باقٍ");
    same(await exists(`stables/${S}/owners/abuse-real-owner`), true, "السجل الحقيقي لا يُمس");
    // إسطبلي: اشتراك الرياضة مرتبط بالخيل المعدّل، فيبقى معه.
    same((await db.collection(`stables/${S}/bookings`).get()).size,0);
    same((await db.collection(`stables/${S}/services`).get()).docs.filter(d=>d.id.startsWith("sample-")).map(d=>d.id),[P+"svc-exercise"]);
    // إسطبلي: المسح يعيد إعدادات الإسطبل كما كانت قبل التعبئة، فالعلامة تُحذف إن لم تكن موجودة. الشريط يظهر فقط حين تكون true.
    same((await read(`stables/${S}/settings/main`)).sampleData === true, false, "الشريط يختفي");
    await refused("مسح بلا بيانات", () => sample("boss", "clear"), /لا توجد بيانات تجريبية/);
    // الإسطبل فيه خيل الآن (المعدَّل): لا تعبئة جديدة.
    await refused("تعبئة بعد بقاء خيل", () => sample("boss", "fill"), /خيل مسجلة/);
    console.log(`PASS review fixes on the real handlers: ${checks} assertions (stable limit, role-before-read, booking caps and window, member create/leave, invites, names, feedback quota, WhatsApp, sample data)`);
  } finally {
    await deleteApp(getApp());
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
