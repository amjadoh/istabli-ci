// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// عزل الإسطبلات في الخادم (المرحلة ٢). وظائف الخادم الحقيقية نفسها (functions/lib) على محاكي Firestore المعزول،
// بحسابات مصطنعة (دليل حسابات في الذاكرة بدل خدمة الدخول). لا مشروع حقيقي ولا شبكة خارجية.
// إسطبلان «أ» و«ب» ببيانات فعلية منشأة عبر الخادم. ثم لكل عملية في قائمة operate المغلقة (needs):
//   ١) مدير «أ» يطلبها على «ب» ← تُرفض بنفس رفض غير العضو، وقاعدة البيانات كلها لا تتغير حرفاً.
//   ٢) مدير «أ» يطلبها على «أ» بمعرّفات وثائق «ب» ← النتيجة هي ما يحسبه منطق التطبيق من بيانات «أ» وحدها
//      («غير موجود» لكل عملية تشير إلى وثيقة)، و«ب» لا يتغير حرفاً، وما يُكتب كله داخل «أ».
// ثم إدارة الأعضاء والبلاغات ورسالة الإدارة، وإنشاء الإسطبل (التكرار وحد الثلاثة)، وحساب بصفتين في إسطبلين،
// والمهام المجدولة ومشغّل تنبيه المخزون: كلٌّ يكتب داخل الإسطبل الذي يعالجه فقط.
const assert = require("node:assert/strict"),
  path = require("node:path"),
  { createRequire } = require("node:module");
const backend = createRequire(path.resolve(__dirname, "../functions/package.json"));

async function main() {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator required");
  process.env.GCLOUD_PROJECT = "demo-stables";
  process.env.FIRESTORE_DATABASE_ID = "(default)";
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  const functions = require("../functions/lib/index");
  const { getAuth } = backend("firebase-admin/auth"),
    { getFirestore } = backend("firebase-admin/firestore"),
    { deleteApp, getApp } = backend("firebase-admin/app");
  const { applyCommand, emptyState, collections, nextMonth } = require("../functions/lib/domain"),
    { storageCollection, normalizeRecord } = require("../functions/lib/records"),
    { needs } = require("../functions/lib/operate-needs"),
    { bookingPrice, bookingPolicy } = require("../functions/lib/services"),
    { accountRevision, isReceipt } = require("../functions/lib/accounts"),
    { businessDay } = require("../functions/lib/dates"),
    { previousFeedingDay } = require("../functions/lib/feeding"),
    { NOT_A_MEMBER } = require("../functions/lib/access"),
    { STABLE_PAGE } = require("../functions/lib/notification-server");
  const db = getFirestore();
  const RealDate = Date;

  // ---------- دليل حسابات مصطنع بدل خدمة الدخول ----------
  const auth = getAuth(), accounts = new Map();
  let created = 0;
  const account = (uid, extra = {}) => {
    accounts.set(uid, { uid, email: uid + "@example.test", emailVerified: true, disabled: false, providerData: [{ providerId: "google.com" }, { providerId: "password" }], displayName: "حساب " + uid, ...extra });
    return uid;
  };
  const missing = () => Object.assign(new Error("no such user"), { code: "auth/user-not-found" });
  auth.getUser = async (uid) => accounts.get(uid) || Promise.reject(missing());
  auth.getUserByEmail = async (email) => [...accounts.values()].find((u) => u.email === email) || Promise.reject(missing());
  auth.createUser = async ({ email, displayName }) => accounts.get(account("created_" + ++created, { email, displayName, emailVerified: false }));
  // العضوية تخص الإسطبل؛ الخادم لا يعطّل ولا يحذف حساب Google نفسه (قد يكون عضواً في إسطبل آخر).
  for (const forbidden of ["updateUser", "deleteUser", "revokeRefreshTokens", "setCustomUserClaims"])
    auth[forbidden] = async () => { throw new Error("الخادم لمس حساب Google نفسه: " + forbidden); };
  const token = (uid, extra = {}) => ({
    email: accounts.get(uid)?.email, email_verified: true, auth_time: Math.floor(Date.now() / 1000),
    firebase: { sign_in_provider: "google.com" }, ...extra,
  });
  const call = (name, uid, data) => functions[name].run({ data, auth: { uid, token: token(uid) } });
  const operate = (uid, stableId, action, requestId, rest = {}) => call("operate", uid, { stableId, action, requestId, ...rest });

  // ---------- لقطة قاعدة البيانات كلها ----------
  const GROUPS = [...new Set([...collections.map(storageCollection), "stables", "memberships", "staffAlerts", "appFeedback", "chunks",
    "guestReportUsage", "stockAlertState", "staffAlertEvents", "pushReminders", "pushDeliveries", "operationUpdates", "pushDevices", "feedbackUsage",
    // إسطبلي (المرحلة ٣): مجموعات الطبقات (الصور، الصفحة العامة، الدعوات، سجلات المنصة) داخلة في اللقطة أيضاً.
    "files", "page", "invites", "publicStables", "images", "platformReviews", "platformInbox", "platformReports", "platformReportUsage", "platformPublic",
    // إسطبلي: عداد إسطبلات الحساب، وحد ملاحظات الحساب اليومي، وسجل البيانات التجريبية (للخادم وحده).
    "accountLimits", "feedbackAccountUsage", "sampleData",
    // إسطبلي (س5، D-125): نسخة الزائر من الخدمات.
    "visitorServices"])];
  const canon = (value) => {
    if (Array.isArray(value)) return value.map(canon);
    if (value && typeof value.toDate === "function") return { $time: value.toDate().toISOString() };
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canon(value[k])]));
    return value;
  };
  async function snapshot() {
    const out = {};
    await Promise.all(GROUPS.map(async (group) => {
      for (const d of (await db.collectionGroup(group).get()).docs) out[d.ref.path] = JSON.stringify(canon(d.data()));
    }));
    return out;
  }
  /** كل الوثائق بالمرور على كل المجموعات فعلاً: يثبت أن لقطة المجموعات المعروفة لا يفوتها شيء. */
  async function walkAll() {
    const paths = [];
    const visit = async (ref) => {
      for (const col of await ref.listCollections()) {
        for (const d of (await col.get()).docs) paths.push(d.ref.path);
        for (const d of await col.listDocuments()) await visit(d);
      }
    };
    await visit(db);
    return paths.sort();
  }
  const diff = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]).sort();
  const counts = {};
  let group = "", last = {};
  const section = async (name) => { group = name; counts[name] = 0; last = await snapshot(); };
  const tick = (n = 1) => { counts[group] += n; };
  async function rejected(label, run, pattern, code) {
    let error;
    try { await run(); } catch (e) { error = e; }
    assert.ok(error, `${label}: كان يجب أن يُرفض`);
    assert.match(String(error.message), pattern, `${label}: رسالة الرفض «${error.message}»`);
    if (code) assert.equal(error.code, code, `${label}: رمز الرفض`);
    tick();
    return error;
  }
  /** الطلب مرفوض، وقاعدة البيانات كلها (كل الإسطبلات والفهارس) لم يتغير فيها حرف. */
  async function refusedUntouched(label, run, pattern, code) {
    const error = await rejected(label, run, pattern, code);
    const now = await snapshot();
    assert.deepEqual(diff(last, now), [], `${label}: تغيّرت قاعدة البيانات بعد طلب مرفوض`);
    tick();
    last = now;
    return error;
  }
  /** بعد الطلب (قُبل أو رُفض): كل ما تغيّر داخل الإسطبل المسموح فقط (وفهرس عضويات أعضائه). */
  async function onlyInside(label, stableId) {
    const now = await snapshot(), changed = diff(last, now);
    // إسطبلي (المرحلة ٣): إنشاء الإسطبل يكتب أيضاً حدث «إسطبل جديد» في وارد مشرف المنصة، بمعرّف الإسطبل نفسه.
    // إسطبلي: وعداد إسطبلات الحساب المنشئ (accountLimits/<الحساب>)، وحد ملاحظات الحساب اليومي (feedbackAccountUsage/<الحساب>_<اليوم>):
    // وثيقتان باسم الحساب لا باسم إسطبل، لا يقرؤهما أحد من التطبيق.
    const outside = changed.filter((p) => !(p === `stables/${stableId}` || p.startsWith(`stables/${stableId}/`) || p === `platformInbox/stable_${stableId}` || /^users\/[^/]+\/memberships\//.test(p) && p.endsWith("/" + stableId)
      || /^accountLimits\/[^/]+$/.test(p) || /^feedbackAccountUsage\/[^/]+$/.test(p)));
    assert.deepEqual(outside, [], `${label}: كتابة خارج الإسطبل ${stableId}`);
    tick();
    last = now;
    return changed;
  }
  async function readState(stableId) {
    const s = emptyState();
    await Promise.all(collections.map(async (name) => {
      const snap = await db.collection(`stables/${stableId}/${storageCollection(name)}`).get();
      s[name] = snap.docs.map((d) => normalizeRecord(name, d.id, d.data()));
    }));
    return s;
  }
  const today = businessDay(new Date().toISOString());
  const day = (offset) => {
    const [y, m, d] = today.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
  };
  const thisMonth = today.slice(0, 7), lastMonth = day(-Number(today.slice(8)) - 1).slice(0, 7);

  try {
    for (const name of ["stables", "users", ...GROUPS]) await db.recursiveDelete(db.collection(name));
    for (const uid of ["adminA", "adminB", "a_employee", "a_owner", "a_visitor", "a_admin2", "b_employee", "b_owner", "b_visitor", "dual", "roamer", "outsider", "maker", "racer"]) account(uid);

    // ================= إنشاء الإسطبل: البيانات، التكرار، الحد =================
    await section("إنشاء الإسطبل (createStable)");
    await refusedUntouched("بلا دخول", () => functions.createStable.run({ data: { city: "الرياض", requestId: "create-0001", name: "إسطبل" } }), /سجل الدخول/, "unauthenticated");
    // إسطبلي: صار الدخول بالبريد وكلمة المرور مقبولاً بجانب Google بشرط تأكيد البريد (كان الفحص يرفض كل دخول غير Google).
    // المرفوض الآن: كل طريقة دخول أخرى، وبريد غير مؤكَّد في الرمز أو في سجل الحساب، وطريقة دخول لم تعد مربوطة بالحساب، وجلسة أُبطلت.
    const makerCall = (extra, name = "إسطبل") => functions.createStable.run({ data: { city: "الرياض", requestId: "create-0001", name }, auth: { uid: "maker", token: token("maker", extra) } });
    for (const provider of ["anonymous", "phone", "custom", "apple.com", "facebook.com", "oidc.other", ""])
      await refusedUntouched("دخول بطريقة غير مقبولة " + JSON.stringify(provider), () => makerCall({ firebase: { sign_in_provider: provider } }), /بحساب بريده مؤكَّد/, "permission-denied");
    await refusedUntouched("رمز بلا طريقة دخول", () => makerCall({ firebase: {} }), /بحساب بريده مؤكَّد/, "permission-denied");
    for (const provider of ["google.com", "password"]) {
      await refusedUntouched(`${provider}: البريد غير مؤكَّد في الرمز`, () => makerCall({ email_verified: false, firebase: { sign_in_provider: provider } }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      account("maker", { emailVerified: false });
      await refusedUntouched(`${provider}: البريد غير مؤكَّد في سجل الحساب`, () => makerCall({ firebase: { sign_in_provider: provider } }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      account("maker");
    }
    // حساب سُجّل بكلمة مرور ثم دخل صاحب البريد بـGoogle فحُذفت كلمة المرور: الجلسة القديمة بكلمة المرور لا تُقبل.
    account("maker", { providerData: [{ providerId: "google.com" }] });
    await refusedUntouched("كلمة مرور لم تعد مربوطة بالحساب", () => makerCall({ firebase: { sign_in_provider: "password" } }), /بحساب بريده مؤكَّد/, "permission-denied");
    account("maker", { providerData: [] });
    await refusedUntouched("حساب بلا طريقة دخول مربوطة", () => makerCall({ firebase: { sign_in_provider: "google.com" } }), /بحساب بريده مؤكَّد/, "permission-denied");
    account("maker", { tokensValidAfterTime: new Date(Date.now() + 60000).toUTCString() });
    await refusedUntouched("جلسة أُبطلت بعد صدورها", () => makerCall({ firebase: { sign_in_provider: "password" } }), /انتهت جلسة الدخول/, "unauthenticated");
    account("maker");
    // المقبول: بريد وكلمة مرور ببريد مؤكَّد ينشئ إسطبلاً مثل حساب Google تماماً (ثم يُمسح ليبدأ ما بعده من قاعدة فارغة).
    {
      const made = (await makerCall({ firebase: { sign_in_provider: "password" } }, "إسطبل كلمة المرور")).stableId;
      assert.ok(typeof made === "string" && made.length >= 6, "حساب بريد وكلمة مرور مؤكَّد ينشئ إسطبلاً"); tick();
      assert.equal((await db.doc(`stables/${made}/users/maker`).get()).data().primary, true, "وصاحبه مديره الأساسي"); tick();
      const passwordAuth = (extra) => ({ uid: "maker", token: token("maker", { firebase: { sign_in_provider: "password" }, ...extra }) });
      await functions.ensureProfile.run({ data: { stableId: made }, auth: passwordAuth() }); tick();
      await functions.operate.run({ data: { stableId: made, action: "owner.save", requestId: "pw-owner-0001", data: { displayName: "مالك" } }, auth: passwordAuth() }).then(() => tick(), (error) => {
        // الأمر نفسه قد يرفض بياناته؛ المهم أنه لم يُرفض بسبب طريقة الدخول.
        assert.doesNotMatch(String(error.message), /بريده مؤكَّد|أكّد بريدك/, "أمر الإسطبل لا يرفض كلمة المرور المؤكَّدة"); tick();
      });
      last = await snapshot();
      await refusedUntouched("كلمة مرور غير مؤكَّدة لا تفتح إسطبلها", () => functions.ensureProfile.run({ data: { stableId: made }, auth: passwordAuth({ email_verified: false }) }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      await refusedUntouched("كلمة مرور غير مؤكَّدة لا تنفّذ أمراً", () => functions.operate.run({ data: { stableId: made, action: "owner.save", requestId: "pw-owner-0002", data: { displayName: "مالك" } }, auth: passwordAuth({ email_verified: false }) }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      await refusedUntouched("كلمة مرور غير مؤكَّدة لا تدير الأعضاء", () => functions.manageMember.run({ data: { stableId: made, action: "create", data: { email: "x@example.test", role: "viewer", displayName: "عضو", phoneNumber: "" } }, auth: passwordAuth({ email_verified: false }) }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      for (const name of ["stables", "users", ...GROUPS]) await db.recursiveDelete(db.collection(name));
      last = await snapshot();
    }
    for (const name of [undefined, "", "   ", "x".repeat(61), 42, { name: "x" }, ["إسطبل"]])
      await refusedUntouched("اسم مرفوض " + JSON.stringify(name), () => call("createStable", "maker", { city: "الرياض", requestId: "create-0001", name }), /اسم الإسطبل/, "invalid-argument");
    for (const requestId of [undefined, "", "short", "has space 1", "a/b/c/d/e/f", "x".repeat(101), 123456])
      await refusedUntouched("معرف طلب مرفوض " + JSON.stringify(requestId), () => call("createStable", "maker", { city: "الرياض", requestId, name: "إسطبل" }), /معرف الطلب/, "invalid-argument");
    const first = await call("createStable", "maker", { city: "الرياض", requestId: "create-0001", name: "  إسطبل الصانع  " });
    assert.equal(first.created, true); assert.match(first.stableId, /^[A-Za-z0-9_-]{6,64}$/); tick(2);
    let changed = await onlyInside("إنشاء الإسطبل", first.stableId);
    // إسطبلي (المرحلة ٣): مع الإسطبل يُكتب حدثه في وارد المشرف، ووثيقته تحمل المدينة والحي والحالة ورقم نسخة الشعار.
    assert.deepEqual(changed, ["accountLimits/maker", `platformInbox/stable_${first.stableId}`, `stables/${first.stableId}`, `stables/${first.stableId}/settings/main`, `stables/${first.stableId}/users/maker`, `users/maker/memberships/${first.stableId}`].sort());
    const stableDoc = (await db.doc(`stables/${first.stableId}`).get()).data();
    assert.deepEqual(Object.keys(stableDoc).sort(), ["city", "createdAt", "createdBy", "district", "logo", "name", "status"]);
    assert.deepEqual([stableDoc.city, stableDoc.district, stableDoc.logo, stableDoc.status], ["الرياض", "", 0, "active"]);
    assert.deepEqual((await db.doc(`platformInbox/stable_${first.stableId}`).get()).data(), { type: "stable", stableId: first.stableId, name: "إسطبل الصانع", city: "الرياض", read: false, createdAt: stableDoc.createdAt });
    assert.equal(stableDoc.name, "إسطبل الصانع"); assert.equal(stableDoc.createdBy, "maker");
    const maker = (await db.doc(`stables/${first.stableId}/users/maker`).get()).data();
    assert.deepEqual([maker.role, maker.primary, maker.membershipApproved, maker.disabled, maker.email, maker.uid], ["admin", true, true, false, "maker@example.test", "maker"]);
    assert.equal((await db.doc(`stables/${first.stableId}/settings/main`).get()).data().stableName, "إسطبل الصانع");
    assert.deepEqual((await db.doc(`users/maker/memberships/${first.stableId}`).get()).data(), { stableName: "إسطبل الصانع", role: "admin", disabled: false, primary: true });
    tick(7);
    // نفس الطلب مرة ثانية (ولو باسم آخر): نفس الإسطبل، ولا يتغير شيء.
    const again = await call("createStable", "maker", { city: "الرياض", requestId: "create-0001", name: "اسم آخر" });
    assert.deepEqual([again.stableId, again.created], [first.stableId, false]);
    assert.deepEqual(await onlyInside("إعادة نفس الطلب", first.stableId), []); tick(2);
    // حساب آخر بنفس معرّف الطلب: إسطبل مختلف تماماً.
    const sameRequest = await call("createStable", "racer", { city: "الرياض", requestId: "create-0001", name: "إسطبل المتسابق" });
    assert.notEqual(sameRequest.stableId, first.stableId); tick();
    await onlyInside("نفس معرف الطلب من حساب آخر", sameRequest.stableId);
    // الحد: ثلاثة إسطبلات للحساب، والرابع يُرفض. والطلبات المتزامنة لا تتجاوز الحد.
    await call("createStable", "maker", { city: "الرياض", requestId: "create-0002", name: "الثاني" });
    await call("createStable", "maker", { city: "الرياض", requestId: "create-0003", name: "الثالث" });
    last = await snapshot();
    await refusedUntouched("الإسطبل الرابع", () => call("createStable", "maker", { city: "الرياض", requestId: "create-0004", name: "الرابع" }), /ثلاثة إسطبلات/, "failed-precondition");
    assert.equal((await call("createStable", "maker", { city: "الرياض", requestId: "create-0002", name: "الثاني" })).created, false, "إعادة طلب قديم بعد بلوغ الحد تبقى مقبولة");
    tick();
    const parallel = await Promise.allSettled(["r1", "r2", "r3", "r4", "r5", "r6"].map((r) => call("createStable", "racer", { city: "الرياض", requestId: "parallel-" + r, name: "متزامن " + r })));
    assert.equal(parallel.filter((x) => x.status === "fulfilled").length, 2, "حساب له إسطبل واحد: يُقبل اثنان فقط من ستة طلبات متزامنة");
    assert.equal((await db.collection("stables").where("createdBy", "==", "racer").get()).size, 3);
    assert.equal((await db.collection("stables").where("createdBy", "==", "maker").get()).size, 3);
    assert.equal((await db.collection("users/racer/memberships").get()).size, 3);
    tick(4);

    // ================= إسطبلان ببيانات فعلية عبر الخادم =================
    async function seedStable(p, admin, fee, quantity) {
      const sid = (await call("createStable", admin, { city: "الرياض", requestId: `${p}-iso-stable`, name: p === "a" ? "إسطبل أ" : "إسطبل ب" })).stableId;
      const op = (uid, action, name, rest = {}) => operate(uid, sid, action, `${p}-iso-${name}`, rest);
      for (const [uid, role] of [[`${p}_employee`, "employee"], [`${p}_owner`, "owner"], [`${p}_visitor`, "visitor"]])
        await call("manageMember", admin, { stableId: sid, action: "create", data: { email: uid + "@example.test", displayName: "عضو " + uid, phoneNumber: "0551112222", role } });
      await op(admin, "owner.save", "owner", { data: { displayName: "مالك " + p, phoneNumber: "0553334444" } });
      await op(admin, "meal.save", "meal", { data: { name: "شعير " + p, unit: "كجم", minThreshold: 5, currentStock: 0 } });
      await op(admin, "stock.purchase", "purchase", { id: `${p}-iso-meal`, data: { amount: 100, total: 1000, paidAt: day(-20), method: "cash", supplier: "مورد مصطنع", invoiceNumber: `INV-${p}` } });
      const horse = (name, ownerId, extra = {}) => ({ name, ownerId, status: "boarding", boardingFee: fee, entryDate: day(-45), dueDate: nextMonth(day(-45)), feeding: [], notes: "فحص العزل", ...extra });
      await op(admin, "horse.save", "horse", { data: horse("خيل " + p, `${p}-iso-owner`, { feeding: [{ mealTypeId: `${p}-iso-meal`, quantity }] }) });
      await op(admin, "horse.save", "horse2", { data: horse("خيل المالك " + p, `${p}_owner`) });
      await op(admin, "expense.save", "expense", { data: { name: "راتب العامل", cost: 2000, frequency: "monthly", startMonth: day(-45).slice(0, 7), expenseCategory: "salary" } });
      await op(admin, "expense.pay", "payment", { id: `${p}-iso-expense`, data: { amount: 2000, expectedRemaining: 2000, paidAt: day(-5), period: lastMonth } });
      await op(admin, "service.save", "walker", { data: { kind: "horse", name: "التمشية", billing: "per_use", unit: "session", price: 50 } });
      await op(admin, "service.save", "ride", { data: { kind: "booking", name: "ركوب الخيل", description: "جلسة", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6],
        from: "16:00", to: "21:00", capacity: 3, visitorPrice: 150, ownerFree: false, ownerPrice: 100, policy: { freeHours: 12, noShow: "percent", percent: 50 } } });
      await op(admin, "service.record", "use", { data: { serviceId: `${p}-iso-walker`, horseId: `${p}-iso-horse`, date: day(-3), quantity: 1, expectedUnitPrice: 50 } });
      let state = await readState(sid);
      const ride = state.services.find((x) => x.id === `${p}-iso-ride`), price = bookingPrice(ride, "visitor");
      await op(`${p}_visitor`, "booking.create", "booking", { data: { serviceId: ride.id, date: day(3), time: "17:00", acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(ride, price, "visitor").text } });
      await op(`${p}_owner`, "request.create", "request", { data: { horseName: "مهرة " + p, age: "4 سنوات", requestType: "boarding", notes: "" } });
      state = await readState(sid);
      await op(admin, "income.pay", "receipt", { id: `${p}-iso-horse`, data: { amount: 300, paymentType: "partial", paidAt: today, method: "cash", periods: [],
        expectedRevision: accountRevision(state, state.horses.find((h) => h.id === `${p}-iso-horse`)) } });
      await op(admin, "settings.save", "settings", { data: { stableName: p === "a" ? "إسطبل أ" : "إسطبل ب", phone: "0550000000", address: "عنوان " + p } });
      await call("appFeedback", admin, { stableId: sid, action: "create", id: `${p}_iso_note`, title: "بلاغ " + p, text: "نص البلاغ " + p, version: "0.1.0", files: [] });
      await call("appFeedback", admin, { stableId: sid, action: "submit", id: `${p}_iso_note` });
      await call("sendManagementMessage", admin, { stableId: sid, body: "رسالة " + p, requestId: `${p}-iso-message`, recipientIds: [`${p}_employee`] });
      state = await readState(sid);
      const ids = {
        sid, admin, owner: `${p}-iso-owner`, meal: `${p}-iso-meal`, horse: `${p}-iso-horse`, expense: `${p}-iso-expense`, walker: `${p}-iso-walker`, ride: `${p}-iso-ride`,
        booking: state.bookings[0].id, request: state.registrationRequests[0].id, visitor: `${p}_visitor`, employee: `${p}_employee`, ownerMember: `${p}_owner`, note: `${p}_iso_note`,
        purchase: state.inventoryTransactions.find((t) => t.movementKind === "purchase").id, receipt: state.income.find((r) => isReceipt(r)).id,
        payment: state.expensePayments[0].id, charge: (state.horses.find((h) => h.id === `${p}-iso-horse`).serviceCharges || [])[0]?.id || `${p}-iso-use`,
        entry: day(-45), due: nextMonth(day(-45)),
      };
      for (const [key, value] of Object.entries(ids)) assert.ok(value, `${p}: ${key}`);
      return ids;
    }
    const TA = await seedStable("a", "adminA", 1000, 2), TB = await seedStable("b", "adminB", 1500, 5);
    const A = TA.sid, B = TB.sid;
    // مدير ثانٍ في «أ» (غير أساسي). حساب «dual»: موظف في «أ» ومالك في «ب». حساب «roamer»: مدير أساسي لإسطبله ومدير عادي في «أ».
    await call("manageMember", "adminA", { stableId: A, action: "create", data: { email: "a_admin2@example.test", displayName: "مدير ثانٍ", phoneNumber: "0551112222", role: "admin" } });
    await call("manageMember", "adminA", { stableId: A, action: "create", data: { email: "dual@example.test", displayName: "حساب بصفتين", phoneNumber: "0551112222", role: "employee" } });
    await call("manageMember", "adminB", { stableId: B, action: "create", data: { email: "dual@example.test", displayName: "حساب بصفتين", phoneNumber: "0551112222", role: "owner" } });
    await call("manageMember", "adminA", { stableId: A, action: "create", data: { email: "roamer@example.test", displayName: "مدير متنقل", phoneNumber: "0551112222", role: "admin" } });
    const C = (await call("createStable", "roamer", { city: "الرياض", requestId: "roamer-stable", name: "إسطبل المتنقل" })).stableId;
    assert.deepEqual(await walkAll(), Object.keys(await snapshot()).sort(), "لقطة المجموعات المعروفة تغطي كل وثائق القاعدة");

    // ================= ١) كل عملية في operate: مدير «أ» على الإسطبل «ب» =================
    const payloads = (T) => ({
      "owner.save": { id: T.owner, data: { displayName: "مالك معدّل", phoneNumber: "0559998888" } },
      "request.accept": { id: T.request, data: {} },
      "request.withdraw": { id: T.request, data: {} },
      "horse.save": { id: T.horse, data: { name: "خيل معدّل", ownerId: T.owner, status: "boarding", boardingFee: 1234, entryDate: T.entry, dueDate: T.due, feeding: [{ mealTypeId: T.meal, quantity: 3 }] } },
      "horse.checkout": { id: T.horse, data: { exitDate: today, exitReason: "customer_request" } },
      "horse.restore": { id: T.horse, data: { entryDate: today } },
      "horse.photo": { id: T.horse, data: { photoURL: "" } },
      "meal.save": { id: T.meal, data: { name: "علف معدّل", unit: "كجم", minThreshold: 9 } },
      "meal.delete": { id: T.meal },
      "stock.move": { id: T.meal, data: { type: "remove", amount: 1, reason: "تالف" } },
      "stock.purchase": { id: T.meal, data: { amount: 10, total: 100, paidAt: today, method: "cash", supplier: "مورد", invoiceNumber: "X-1" } },
      "stock.purchase.correct": { id: T.purchase, data: { expectedCorrectionId: T.purchase, amount: 90, total: 900, reason: "تصحيح" } },
      "stock.reconcile": { id: T.meal, data: { actualQuantity: 50, reason: "جرد", activate: true } },
      "stock.value": { id: T.meal, data: { batchId: "x", expectedQuantity: 1, total: 10 } },
      "feeding.skip": { id: T.horse, data: { date: today, mealTypeId: T.meal } },
      "expense.save": { id: T.expense, data: { name: "راتب معدّل", cost: 2100, frequency: "monthly", startMonth: T.entry.slice(0, 7), expenseCategory: "salary" } },
      "expense.delete": { id: T.expense },
      "expense.pay": { id: T.expense, data: { amount: 100, expectedRemaining: 2000, paidAt: today, period: thisMonth } },
      "expense.payment.void": { id: T.payment, data: { reason: "خطأ" } },
      "finance.snapshot": { data: { month: lastMonth } },
      // إسطبلي (D-011): فتح شهر مقفل للتعديل وإقفاله من جديد. شهر قديم ما انقفل في «أ»، فالقسم الثاني يُرفض بنفس رفض المنطق ولا يغيّر شي.
      "finance.reopen": { data: { month: "2020-01", reason: "من الخارج" } },
      "finance.reclose": { data: { month: "2020-01" } },
      "income.collect": { id: T.horse, data: {} },
      "income.pay": { id: T.horse, data: { amount: 100, paymentType: "partial", paidAt: today, method: "cash", periods: [], expectedRevision: "x" } },
      "income.correct": { id: T.receipt, data: { amount: 100, paymentType: "partial", paidAt: today, method: "cash", periods: [], expectedRevision: "x", reason: "تصحيح" } },
      "income.void": { id: T.receipt, data: { expectedRevision: "x", reason: "خطأ" } },
      "profile.save": { data: { displayName: "اسم جديد", phoneNumber: "0550000001" } },
      "settings.save": { data: { stableName: "اسم مفروض من الخارج", phone: "0550000002", address: "عنوان" } },
      "request.create": { data: { horseName: "مهرة", age: "3", requestType: "boarding", notes: "" } },
      "request.review": { id: T.request, data: { status: "rejected", reason: "لا مكان" } },
      "service.save": { id: T.walker, data: { kind: "horse", name: "تمشية معدلة", billing: "per_use", unit: "session", price: 60 } },
      "horse.services.save": { id: T.horse, data: { services: [{ serviceId: T.walker, price: 40 }] } },
      // إسطبلي (الجولة ٣٠، م٧-١): «إيقاف مؤقت» لخدمة على الخيل وإنهاؤه.
      "horse.service.pause": { id: T.horse, data: { serviceId: T.walker, from: today, to: today, reason: "من الخارج", feeRule: "full" } },
      "horse.service.resume": { id: T.horse, data: { serviceId: T.walker, pauseId: "x" } },
      "service.performance": {id:T.horse,data:{chargeId:T.charge,decision:"skip",version:0,reason:"لم تتم"}},
      "service.add.request": {id:T.horse,data:{serviceId:T.walker,expectedPrice:50}},
      "service.add.review": {id:T.request,data:{decision:"approve",price:50}},
      "service.add.respond": {id:T.request,data:{decision:"accept",expectedPrice:50}},
      // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» وإلغاؤه لمالك الخيل، ومراجعته لمالك الإسطبل.
      "timing.change.request": {id:T.horse,data:{timing:"start",note:"من الخارج"}},
      "timing.change.cancel": {id:T.request,data:{}},
      "timing.change.review": {id:T.request,data:{decision:"approve"}},
      "service.record": { data: { serviceId: T.walker, horseId: T.horse, date: today, quantity: 1, expectedUnitPrice: 50 } },
      "service.record.cancel": { id: T.horse, data: { chargeId: T.charge, reason: "خطأ" } },
      "booking.create": { data: { serviceId: T.ride, date: day(4), time: "18:00", acceptPolicy: true, expectedPrice: 150, expectedPolicy: "x", who: "visitor", visitorName: "ضيف", visitorPhone: "0531111111" } },
      "booking.review": { id: T.booking, data: { decision: "confirm" } },
      "booking.cancel": { id: T.booking, data: { expectedFee: 0 } },
      "booking.move": { id: T.booking, data: { date: day(5), time: "19:00" } },
      "booking.attendance": { id: T.booking, data: { attended: true } },
      // إسطبلي (الجولة ٣٢، C-01): «إلغاء رسوم عدم الحضور» لمالك الإسطبل أو نائبه.
      "booking.fee.waive": { id: T.booking, data: { reason: "من الخارج" } },
      "visitor.payment": { id: T.visitor, data: { amount: 10, method: "cash" } },
      "visitor.payment.void": { id: T.visitor, data: { paymentId: "x", reason: "خطأ" } },
      "finance.setup": { data: { expectedStartDate: T.entry } },
      // إسطبلي (الجولة ٢٧): «جهّز إسطبلك» بلا شهر بداية الحسابات، فلا يغيّر بداية «أ» التي تعتمد عليها الأقسام التالية.
      "stable.setup": { data: { boardingDueTiming: "end", boardingBasis: "full_month" } },
      "finance.freeze-history": { data: {} },
      "expense.start": { id: T.expense, data: { startDate: today, reason: "تصحيح البداية" } },
      "expense.salary.settle-history": { id: T.expense, data: { through: lastMonth } },
      "finance.rollover": { data: {} },
    });
    const actions = Object.keys(needs).sort();
    // أي عملية جديدة تُضاف لقائمة الخادم بلا حمولة هنا تُفشل الفحص: لا عملية بلا اختبار عزل.
    assert.deepEqual(Object.keys(payloads(TB)).sort(), actions, "كل عملية في قائمة operate لها اختبار عزل، ولا شيء غيرها");
    const notMember = new RegExp(NOT_A_MEMBER.split("؛")[0].slice(0, 30));
    await section(`operate: مدير «أ» على «ب» (${actions.length} عملية)`);
    for (const action of actions)
      await refusedUntouched(`${action} على «ب»`, () => operate("adminA", B, action, `x-cross-${action.replace(/\./g, "-")}`, payloads(TB)[action]), notMember, "failed-precondition");
    // والموظف والمالك والزائر من «أ» كذلك، والمدير الأساسي لإسطبل ثالث.
    for (const uid of ["a_employee", "a_owner", "a_visitor", "a_admin2", "roamer", "outsider"])
      for (const action of ["horse.save", "settings.save", "income.pay", "booking.create", "request.create", "profile.save"])
        await refusedUntouched(`${uid} ${action} على «ب»`, () => operate(uid, B, action, `x-cross-${uid}-${action.replace(/\./g, "-")}`, payloads(TB)[action]), notMember, "failed-precondition");

    // ================= نسخة الزائر من الخدمات (visitorServices): كل إسطبل بنسخه، بلا سعر مالك الخيل ولا تاريخ الأسعار =================
    await section("نسخ الخدمات للزائر");
    const copiesOf = async (sid) => (await db.collection(`stables/${sid}/visitorServices`).get()).docs;
    for (const T of [TA, TB]) {
      const copies = await copiesOf(T.sid);
      assert.deepEqual(copies.map((d) => d.id), [T.ride], "خدمة الحجز وحدها، وحفظ الخدمة كتبها");
      for (const field of ["ownerPrice", "ownerFree", "priceHistory", "createdBy"]) assert.equal(field in copies[0].data(), false, field);
      assert.equal(copies[0].data().visitorPrice, 150); tick(6);
    }
    for (const uid of ["a_visitor", "outsider"])
      await refusedUntouched(`${uid} يطابق نسخ «ب»`, () => call("ensureProfile", uid, { stableId: B }), notMember);
    // نسخة ناقصة ونسخة يتيمة في «أ»: دخول زائره يصلحهما فيه وحده.
    await db.doc(`stables/${A}/visitorServices/${TA.ride}`).delete();
    await db.doc(`stables/${A}/visitorServices/orphan`).set({ kind: "booking", name: "محذوفة" });
    last = await snapshot();
    await call("ensureProfile", "a_visitor", { stableId: A });
    const synced = await onlyInside("مطابقة نسخ الزائر", A);
    for (const id of [TA.ride, "orphan"]) assert.ok(synced.includes(`stables/${A}/visitorServices/${id}`), id);
    assert.deepEqual((await copiesOf(A)).map((d) => d.id), [TA.ride]); tick(3);
    // إسطبلي (الجولة ٣٢، A-18): مصروف خيل «سدّده الإسطبل» من «أ» على «ب» يُرفض ولا يُنشئ مصروفًا ولا سدادًا في «ب».
    await refusedUntouched("expense.save (من دفع: الإسطبل) على «ب»", () => operate("adminA", B, "expense.save", "x-cross-expense-paid-by",
      { data: { name: "بيطري", cost: 100, frequency: "once", allocationScope: "selected", horseIds: [TB.horse], expenseKind: "operating", chargedTo: "owner", incurredAt: today, paidBy: "stable" } }),
      notMember, "failed-precondition");

    // ================= ٢) كل عملية: مدير «أ» في «أ» بمعرّفات وثائق «ب» =================
    await section(`operate: مدير «أ» في «أ» بمعرّفات «ب» (${actions.length} عملية)`);
    // العمليات التي تشير إلى وثيقة: المعرّف موجود في «ب» فقط، فالجواب «غير موجود» كأنه لم يوجد قط.
    const notFound = new Set(actions.filter((x) => !LOCAL_ACTIONS.has(x)));
    const outcomes = {};
    for (const action of actions) {
      const requestId = `x-ids-${action.replace(/\./g, "-")}`, command = { action, requestId, ...payloads(TB)[action] };
      // إسطبلي: أوامر مالك الخيل وحده تُجرَّب بمالك من «أ»، لأن المدير يُرفض قبل قراءة أي وثيقة فلا يُختبر بها العزل.
      const uid = OWNER_ONLY_ACTIONS.has(action) ? "a_owner" : "adminA";
      const stateA = await readState(A), actor = stateA.users.find((u) => u.id === uid);
      assert.ok(actor, `${uid} موجود في «أ»`);
      let predicted = "";
      try { applyCommand(stateA, { ...actor, uid }, command); } catch (e) { predicted = e.message; }
      let actual = "";
      try { await operate(uid, A, action, requestId, payloads(TB)[action]); } catch (e) { actual = e.message; }
      assert.equal(actual, predicted, `${action}: الخادم «${actual || "قبل"}» ومنطق «أ» وحده «${predicted || "قبل"}»`);
      tick();
      if (notFound.has(action)) { assert.match(actual, /غير موجود/, `${action}: يجب أن يكون الرد «غير موجود» لا «${actual || "قبل"}»`); tick(); }
      const touched = await onlyInside(`${action} بمعرّفات «ب»`, A);
      if (actual) { assert.deepEqual(touched, [], `${action}: طلب مرفوض غيّر بيانات`); tick(); }
      outcomes[action] = actual ? (/غير موجود/.test(actual) ? "غير موجود" : "رُفض: " + actual) : `قُبل داخل «أ» (${touched.length} وثيقة)`;
    }
    for (const action of [...LOCAL_ACTIONS].sort()) console.log(`    ${action.padEnd(30)} ${outcomes[action]}`);
    assert.equal([...notFound].filter((x) => outcomes[x] === "غير موجود").length, notFound.size);
    // التطبيق يرسل معرّف السجل فارغاً عند الإنشاء (null أو نص فارغ): يبقى مقبولاً كأنه لم يُرسل.
    for (const [n, id] of [[1, null], [2, ""], [3, undefined]]) {
      await operate("adminA", A, "owner.save", `x-empty-id-000${n}`, { id, data: { displayName: "مالك بلا معرف " + n, phoneNumber: "055000000" + n } });
      assert.deepEqual((await onlyInside("إنشاء بمعرّف فارغ", A)).filter((p) => p.includes("/owners/")), [`stables/${A}/owners/x-empty-id-000${n}`]);
    }
    // معرّفات تحاول الخروج من مسار الإسطبل.
    for (const id of [`../../${B}/horses/${TB.horse}`, `${TB.horse}/../../../${B}/horses/${TB.horse}`, `stables/${B}/horses/${TB.horse}`, "a/b"])
      await refusedUntouched(`معرف سجل ملتوٍ ${id}`, () => operate("adminA", A, "horse.checkout", "x-twisted-id-1", { id, data: { exitDate: today, exitReason: "customer_request" } }), /معرف السجل/, "invalid-argument");
    for (const stableId of [`${A}/../${B}`, `${B}/users`, "../" + B, B + " ", "", "short", undefined, null, 12345678, { id: B }, [B], "x".repeat(65)])
      for (const [name, data] of [["operate", { action: "horse.checkout", requestId: "x-twisted-stable", id: TB.horse, data: {} }], ["ensureProfile", {}],
        ["manageMember", { action: "disable", id: TB.employee }], ["appFeedback", { action: "status", id: TB.note, status: "resolved", resolution: "x" }],
        ["sendManagementMessage", { body: "x", requestId: "x-twisted-message", recipientIds: [TB.employee] }], ["sampleData", { action: "fill" }]])
        await refusedUntouched(`${name} بمعرف إسطبل مرفوض ${JSON.stringify(stableId)}`, () => call(name, "adminA", { ...data, stableId }), /معرف الإسطبل/, "invalid-argument");

    // ================= ٣) نفس الرفض للإسطبل الموجود وغير الموجود =================
    await section("نفس الرفض لغير العضو وللإسطبل غير الموجود");
    const probes = {
      ensureProfile: {},
      updatePushDevice: {action:"remove", deviceId:"00000000-0000-4000-8000-000000000000"},
      operate: { action: "settings.save", requestId: "x-probe-0001", data: { stableName: "x" } },
      manageMember: { action: "create", data: { email: "outsider@example.test", displayName: "x", phoneNumber: "1", role: "admin" } },
      appFeedback: { action: "create", id: "x_probe_note", text: "x", version: "0.1.0", files: [] },
      sendManagementMessage: { body: "x", requestId: "x-probe-0002", recipientIds: ["adminB"] },
      // إسطبلي: «جرّب ببيانات تجريبية» مربوطة بالإسطبل المطلوب كغيرها.
      sampleData: { action: "fill" },
    };
    for (const [name, data] of Object.entries(probes))
      for (const uid of ["adminA", "outsider"]) {
        const real = await refusedUntouched(`${uid} ${name} على «ب»`, () => call(name, uid, { ...data, stableId: B }), notMember);
        const ghost = await refusedUntouched(`${uid} ${name} على إسطبل غير موجود`, () => call(name, uid, { ...data, stableId: "st0000000000000000000000ff" }), notMember);
        assert.deepEqual([real.code, real.message], [ghost.code, ghost.message], `${name}: الرد يكشف وجود الإسطبل`);
        tick();
      }

    // إسطبلي: معرفة رقم جيل التعبئة لا تمنح الوصول إلى الإسطبل ولا تكشف وجوده.
    for (const action of ["prepare", "finish"]) {
      const probe = (stableId) => call("sampleData", "adminA", {stableId, action, generation: 1});
      const real = await refusedUntouched(action + " على «ب»", () => probe(B), notMember);
      const ghost = await refusedUntouched(action + " على إسطبل غير موجود", () => probe("st0000000000000000000000ff"), notMember);
      assert.deepEqual([real.code, real.message], [ghost.code, ghost.message]);
      tick();
    }

    // إسطبلي: الدفتر الجزئي يتحقق من عضوية الموظف وصفته مثل الكشف الكامل.
    for (const part of ["income","costs"]) {
      const ledger = await call("ensureProfile","a_employee",{stableId:A,view:"employeeLedger",part});
      // إسطبلي (الجولة ٣١، الإصلاح الرابع B والإصلاح الخامس الحكم ٣): جزء المصروفات يحمل أيضًا معرّفات الأشهر المقفلة والمفتوحة وحدها
      // (closedMonths وopenMonths)، لتطابق معاينة الموظف ما يحفظه الخادم. معرّفات أشهر «أ» وحدها، بلا أي رقم من التقارير.
      assert.deepEqual(Object.keys(ledger).sort(),part==="income"?["income"]:["closedMonths","expensePayments","expenses","openMonths"]);
      if(part==="costs") for (const key of ["closedMonths","openMonths"]) {
        assert.ok(Array.isArray(ledger[key]) && ledger[key].every((id)=>typeof id==="string" && /^\d{4}-\d{2}$/.test(id)),key+": معرّفات أشهر فقط");
        const periods=(await db.collection(`stables/${A}/financialPeriods`).get()).docs
          .filter((doc)=>doc.get("basis")!=null && (key==="closedMonths")===(doc.get("closed")===true)).map((doc)=>doc.id).sort();
        assert.deepEqual(ledger[key],periods,key+": أشهر «أ» وحدها");
      }
      await refusedUntouched("دفتر جزئي خارج إسطبل الموظف",()=>call("ensureProfile","a_employee",{stableId:B,view:"employeeLedger",part}),notMember);
      await refusedUntouched("كشف تشغيل لمالك",()=>call("ensureProfile","a_owner",{stableId:A,view:"employeeLedger",part}),/للموظف فقط/);
    }
    // إسطبلي (T-132 ب): وشهر محفوظ واحد: للموظف في إسطبله وحده، بلا ملخص ولا راتب.
    const closedMonth = (await db.collection(`stables/${A}/financialPeriods`).get()).docs.find((doc) => doc.get("closed") === true)?.id || "2026-11";
    const monthDoc = await call("ensureProfile","a_employee",{stableId:A,view:"employeeMonth",month:closedMonth});
    assert.ok(!/"summary"|"edits"|"salary"/.test(JSON.stringify(monthDoc)),"شهر الموظف بلا ملخص ولا راتب");
    await refusedUntouched("شهر محفوظ خارج إسطبل الموظف",()=>call("ensureProfile","a_employee",{stableId:B,view:"employeeMonth",month:closedMonth}),notMember);
    await refusedUntouched("شهر محفوظ لمالك خيل",()=>call("ensureProfile","a_owner",{stableId:A,view:"employeeMonth",month:closedMonth}),/للموظف فقط/);

    // إسطبلي: تسجيل الجهاز يخص الحساب، لكن توجيه إشعار الصندوق يتطلب عضوية نشطة في إسطبل الحدث نفسه.
    const deviceId="00000000-0000-4000-8000-000000000019";
    await call("updatePushDevice","b_employee",{stableId:B,deviceId,token:"synthetic-isolation-device-19"});
    last=await snapshot();
    const notifyStock=sid=>functions.staffAlertPush.run({id:"stock-"+sid,time:new Date().toISOString(),
      params:{sid,uid:"b_employee",id:"stock-1"},data:{data:()=>({userId:"b_employee",kind:"stock_low"})}});
    await notifyStock(A);
    assert.deepEqual(diff(last,await snapshot()),[],"إشعار «أ» لا يصل إلى موظف «ب»");
    await notifyStock(B);
    const stockDeliveries=await onlyInside("إشعار موظف الإسطبل صاحب التنبيه",B);
    assert.ok(stockDeliveries.some(p=>p.includes("/pushDeliveries/") && JSON.parse(last[p]).status==="sent"));
    await call("updatePushDevice","b_employee",{scope:"account",deviceId,action:"remove"});
    last=await snapshot();

    // ================= ٤) إدارة الأعضاء =================
    await section("إدارة الأعضاء (manageMember)");
    const memberData = { role: "admin", displayName: "اسم", phoneNumber: "0551112222" };
    for (const action of ["update", "disable", "enable", "delete"]) {
      await refusedUntouched(`${action} لعضو «ب» على «ب»`, () => call("manageMember", "adminA", { stableId: B, action, id: TB.employee, data: memberData }), notMember, "failed-precondition");
      await refusedUntouched(`${action} لعضو «ب» من داخل «أ»`, () => call("manageMember", "adminA", { stableId: A, action, id: TB.employee, data: memberData }), /العضو غير موجود/, "failed-precondition");
      await refusedUntouched(`${action} للمدير الأساسي لـ«ب» من داخل «أ»`, () => call("manageMember", "adminA", { stableId: A, action, id: "adminB", data: memberData }), /العضو غير موجود/);
      // المدير الأساسي محمي داخل إسطبله من أي مدير آخر، ولا يغيّر نفسه من هذه الشاشة.
      for (const uid of ["a_admin2", "roamer"])
        await refusedUntouched(`${uid} ${action} لمالك الإسطبل الأساسي`, () => call("manageMember", uid, { stableId: A, action, id: "adminA", data: memberData }), /مالك الإسطبل/);
      await refusedUntouched(`المدير الأساسي ${action} لنفسه`, () => call("manageMember", "adminA", { stableId: A, action, id: "adminA", data: memberData }), /لا يمكنك/);
      for (const uid of ["a_employee", "a_owner", "a_visitor"])
        await refusedUntouched(`${uid} ${action}`, () => call("manageMember", uid, { stableId: A, action, id: "dual", data: memberData }), /لمالك الإسطبل فقط/);
      for (const id of [`../../${B}/users/${TB.employee}`, `${TB.employee}/staffAlerts/x`, ""])
        await refusedUntouched(`${action} بمعرف ملتوٍ`, () => call("manageMember", "adminA", { stableId: A, action, id, data: memberData }), /غير موجود|لا يمكنك/);
    }
    await refusedUntouched("إضافة عضو إلى «ب»", () => call("manageMember", "adminA", { stableId: B, action: "create", data: { ...memberData, email: "adminA@example.test" } }), notMember);
    await refusedUntouched("ربط عضو في «أ» بسجل مالك من «ب»", () => call("manageMember", "adminA", { stableId: A, action: "create", data: { ...memberData, role: "owner", email: "outsider@example.test", ownerRecordId: TB.owner } }), /سجل المالك غير موجود/);
    await refusedUntouched("ربط عضو قائم بسجل مالك من «ب»", () => call("manageMember", "adminA", { stableId: A, action: "update", id: "a_employee", data: { ...memberData, role: "owner", ownerRecordId: TB.owner } }), /سجل المالك غير موجود/);
    // صفة المدير الأساسي لا تُمنح من أي طلب: لا عند الإضافة ولا عند التعديل.
    await call("manageMember", "adminA", { stableId: A, action: "create", data: { ...memberData, role: "viewer", email: "outsider@example.test", primary: true, deleted: true, disabled: true } });
    changed = await onlyInside("إضافة عضو", A);
    assert.ok(changed.includes(`stables/${A}/users/outsider`) && changed.includes(`users/outsider/memberships/${A}`));
    const memberOf = async (sid, uid) => (await db.doc(`stables/${sid}/users/${uid}`).get()).data();
    const indexOf = async (uid, sid) => (await db.doc(`users/${uid}/memberships/${sid}`).get()).data();
    let outsider = await memberOf(A, "outsider");
    assert.deepEqual([outsider.role, outsider.primary, outsider.deleted, outsider.disabled, outsider.membershipApproved], ["viewer", undefined, undefined, false, true]);
    const nameOf = async (sid) => (await db.doc(`stables/${sid}`).get()).data().name;
    assert.deepEqual(await indexOf("outsider", A), { stableName: await nameOf(A), role: "viewer", disabled: false, primary: false });
    await call("manageMember", "adminA", { stableId: A, action: "update", id: "outsider", data: { ...memberData, role: "employee", primary: true } });
    await onlyInside("تعديل عضو", A);
    outsider = await memberOf(A, "outsider");
    assert.deepEqual([outsider.role, outsider.primary], ["employee", undefined]);
    assert.equal((await indexOf("outsider", A)).role, "employee");
    tick(6);
    // تعطيل «dual» في «أ» لا يمس عضويته في «ب» ولا حساب Google نفسه، وفهرسه يتبع كل إسطبل وحده.
    const dualInB = JSON.stringify(canon(await memberOf(B, "dual"))), dualIndexB = JSON.stringify(await indexOf("dual", B));
    await call("manageMember", "adminA", { stableId: A, action: "disable", id: "dual" });
    changed = await onlyInside("تعطيل عضو", A);
    assert.equal((await memberOf(A, "dual")).disabled, true);
    assert.deepEqual(await indexOf("dual", A), { stableName: await nameOf(A), role: "employee", disabled: true, primary: false });
    assert.equal(JSON.stringify(canon(await memberOf(B, "dual"))), dualInB); assert.equal(JSON.stringify(await indexOf("dual", B)), dualIndexB);
    assert.equal(accounts.get("dual").disabled, false);
    await refusedUntouched("المعطل لا يرسل بلاغًا لإدارة أ", () => call("reportProblem","dual",{stableId:A,destination:"stable",kind:"problem",requestId:"disabled-report",text:"بلاغ تجريبي"}), /عضويتك.*موقوفة/);
    await rejected("المعطل في «أ» يعمل فيه", () => operate("dual", A, "owner.save", "x-dual-disabled-1", { data: { displayName: "x", phoneNumber: "1" } }), /معطل/);
    await operate("dual", B, "request.create", "x-dual-request-1", { data: { horseName: "مهرة المالك", age: "2", requestType: "boarding", notes: "" } });
    await onlyInside("المعطل في «أ» ما زال يعمل في «ب» بصفته مالكاً", B);
    await call("manageMember", "adminA", { stableId: A, action: "enable", id: "dual" });
    await onlyInside("إعادة تفعيل عضو", A);
    assert.equal((await indexOf("dual", A)).disabled, false);
    // الحذف: العضوية تُعلَّم محذوفة ويُزال فهرسها، ولا يُحذف الحساب؛ ثم تُعاد إضافته عضوية جديدة.
    await call("manageMember", "adminA", { stableId: A, action: "delete", id: "outsider" });
    await onlyInside("حذف عضو", A);
    outsider = await memberOf(A, "outsider");
    assert.deepEqual([outsider.deleted, outsider.disabled], [true, true]);
    assert.equal(await indexOf("outsider", A), undefined); assert.ok(accounts.has("outsider"));
    await rejected("المحذوف من «أ»", () => call("ensureProfile", "outsider", { stableId: A }), /معطل أو محذوف/);
    await call("manageMember", "adminA", { stableId: A, action: "create", data: { ...memberData, role: "viewer", email: "outsider@example.test" } });
    await onlyInside("إعادة إضافة عضو محذوف", A);
    outsider = await memberOf(A, "outsider");
    assert.deepEqual([outsider.role, outsider.deleted, outsider.disabled], ["viewer", undefined, false]);
    assert.equal((await indexOf("outsider", A)).role, "viewer");
    await call("manageMember", "adminA", { stableId: A, action: "delete", id: "outsider" });
    await onlyInside("حذف العضو المعاد", A);
    tick(14);
    // تغيير اسم الإسطبل: وثيقة الإسطبل وفهرس كل أعضائه (غير المحذوفين) في نفس المعاملة، ولا يمس «ب».
    await operate("adminA", A, "settings.save", "x-rename-0001", { data: { stableName: "إسطبل أ الجديد", phone: "0550000000", address: "عنوان a" } });
    changed = await onlyInside("تغيير اسم الإسطبل", A);
    assert.equal((await db.doc(`stables/${A}`).get()).data().name, "إسطبل أ الجديد");
    const membersA = (await db.collection(`stables/${A}/users`).get()).docs;
    for (const m of membersA) {
      const index = await indexOf(m.id, A);
      if (m.data().deleted) assert.equal(index, undefined, m.id);
      else assert.deepEqual(index, { stableName: "إسطبل أ الجديد", role: m.data().role, disabled: m.data().disabled === true, primary: m.data().primary === true }, m.id);
      tick();
    }
    assert.equal((await indexOf("dual", B)).stableName, "إسطبل ب"); tick(2);
    for (const language of ["ar", "en"]) {
      await call("ensureProfile","a_employee",{stableId:A,language});
      assert.equal((await memberOf(A,"a_employee")).language,language);
      await onlyInside("حفظ لغة العضو", A);
    }
    await refusedUntouched("رفض لغة ثالثة",()=>call("ensureProfile","a_employee",{stableId:A,language:"fr"}),/لغة غير معتمدة/);
    await refusedUntouched("رفض لغة عضو آخر",()=>call("ensureProfile","a_employee",{stableId:A,uid:"adminA",language:"ar"}),/حدد حسابك/);
    await refusedUntouched("رفض تغيير اللغة خارج الإسطبل",()=>call("ensureProfile","a_employee",{stableId:B,language:"ar"}),notMember);
    // ensureProfile يصلح فهرساً اختلف، ولا يكتب شيئاً إن كان صحيحاً.
    await db.doc(`users/a_employee/memberships/${A}`).set({ stableName: "قديم", role: "admin", disabled: true });
    last = await snapshot();
    await call("ensureProfile", "a_employee", { stableId: A });
    assert.deepEqual(await onlyInside("إصلاح الفهرس", A), [`users/a_employee/memberships/${A}`]);
    assert.deepEqual(await indexOf("a_employee", A), { stableName: "إسطبل أ الجديد", role: "employee", disabled: false, primary: false });
    await call("ensureProfile", "a_employee", { stableId: A });
    assert.deepEqual(await onlyInside("فهرس صحيح", A), []); tick(2);
    // إسطبلي (الجولة ٣٢، D-06): فهرس قديم بلا primary لمالك الإسطبل الأساسي يُصلَح عند الدخول، ونائبه (admin بلا primary) يبقى false.
    await db.doc(`users/adminA/memberships/${A}`).set({ stableName: "إسطبل أ الجديد", role: "admin", disabled: false });
    last = await snapshot();
    await call("ensureProfile", "adminA", { stableId: A });
    assert.deepEqual(await onlyInside("إصلاح primary في الفهرس", A), [`users/adminA/memberships/${A}`]);
    assert.deepEqual(await indexOf("adminA", A), { stableName: "إسطبل أ الجديد", role: "admin", disabled: false, primary: true });
    await call("ensureProfile", "a_admin2", { stableId: A });
    await onlyInside("فهرس النائب", A);
    assert.equal((await indexOf("a_admin2", A)).primary, false); tick(3);

    // ================= ٥) البلاغات ورسالة الإدارة =================
    await section("البلاغات ورسالة الإدارة");
    for (const [action, extra] of [["create", { text: "x", version: "0.1.0", files: [] }], ["upload", { file: 0, chunk: 0, base64: "eA==" }], ["submit", {}],
      ["status", { status: "resolved", resolution: "حُل" }], ["download", { file: 0 }]]) {
      await refusedUntouched(`بلاغ ${action} على «ب»`, () => call("appFeedback", "adminA", { stableId: B, action, id: TB.note, ...extra }), notMember, "permission-denied");
      if (action !== "create")
        await refusedUntouched(`بلاغ ${action} لبلاغ «ب» من داخل «أ»`, () => call("appFeedback", "adminA", { stableId: A, action, id: TB.note, ...extra }), /الملاحظة غير موجودة/);
    }
    // نفس معرّف بلاغ «ب» في «أ»: بلاغ مستقل داخل «أ»، وبلاغ «ب» لا يتغير.
    await call("appFeedback", "adminA", { stableId: A, action: "create", id: TB.note, text: "بلاغ بنفس المعرف", version: "0.1.0", files: [] });
    changed = await onlyInside("بلاغ بنفس المعرف في «أ»", A);
    assert.ok(changed.includes(`stables/${A}/appFeedback/${TB.note}`));
    assert.equal((await db.doc(`stables/${B}/appFeedback/${TB.note}`).get()).data().text, "نص البلاغ b"); tick(2);
    // إسطبلي: النائب يدير بلاغات الإسطبل الذي فُوّض فيه فقط.
    await call("appFeedback", "roamer", { stableId: A, action: "status", id: TA.note, status: "discussion" });
    await onlyInside("النائب يعالج البلاغ", A);
    await call("appFeedback", "adminA", { stableId: A, action: "status", id: TA.note, status: "discussion" });
    await onlyInside("حالة بلاغ", A);
    for (const uid of ["a_employee", "a_owner", "a_visitor"])
      await refusedUntouched(`${uid} بلاغ`, () => call("appFeedback", uid, { stableId: A, action: "create", id: "x_role_note", text: "x", version: "0.1.0", files: [] }), /لمالك الإسطبل ونائبه فقط/);
    // إسطبلي: رقم المتابعة لا يكشف نص البلاغ للمنصة ولا ينشئ إشعارًا خارج الإدارة المعنية.
    const scopedReport = { requestId:"member-report-test", kind:"suggestion", destination:"stable", stableId:A, text:"اقتراح تجريبي داخل الإسطبل" };
    for (const bad of [{kind:"other"}, {destination:"nobody"}, {stableId:B}, {destination:"stable",stableId:"nonexistent"}])
      await refusedUntouched("جهة أو نوع غير متاح للعضو", () => call("reportProblem","a_employee",{...scopedReport,...bad}), /اختر|غير متاح/);
    const offered = await call("reportProblem", "a_employee", {action:"memberships", stableId:B, uid:"adminB"});
    assert.deepEqual(offered, {members:[{id:A, role:"employee", name:"إسطبل أ الجديد"}], pageStatus:"none"});
    const outsiderChoices = await call("reportProblem", "outsider", {action:"memberships", stableId:A});
    assert.equal(outsiderChoices.pageStatus, "former");
    assert.ok(!outsiderChoices.members.some(m => m.id === A));
    assert.deepEqual(diff(last, await snapshot()), [], "التحقق من جهات البلاغ للقراءة فقط");
    // إسطبلي (D-035، D-127): عضو يرسل مشكلة التطبيق نفسه لإدارة التطبيق: لا يُكتب شيء داخل أي إسطبل.
    await call("reportProblem","a_employee",{...scopedReport,destination:"platform",requestId:"member-app-report"});
    const appReport = diff(last, await snapshot());
    assert.ok(appReport.length && appReport.every(p => /^platform(Reports|Inbox|ReportUsage)\//.test(p)), appReport.join(" "));
    const reportsBefore = await snapshot();
    const receipts = await Promise.all([1,2].map(() => call("reportProblem","a_employee",scopedReport)));
    assert.deepEqual(receipts[0],receipts[1]);
    last = await snapshot();
    const writes = diff(reportsBefore,last);
    const managers = (await db.collection("stables/"+A+"/users").where("role","==","admin").get()).docs
      .filter(d => d.data().membershipApproved === true && !d.data().disabled && !d.data().deleted).map(d=>d.id).sort();
    const notePath = writes.find(p => p.startsWith("stables/"+A+"/appFeedback/"));
    assert.ok(notePath);
    assert.equal((await db.doc(notePath).get()).get("kind"), "suggestion");
    const alertPaths = writes.filter(p => p.includes("/staffAlerts/"));
    assert.deepEqual(alertPaths.map(p => p.split("/")[3]).sort(), managers);
    assert.ok(writes.every(p => p === notePath || alertPaths.includes(p) || p.startsWith("platformReportUsage/a_employee_")));
    tick();
    // إسطبلي: عند آخر مكان يتنافس طلبان مختلفان. الطلب المرفوض لا ينشئ بلاغًا أو تنبيهًا أو استهلاكًا.
    const published = db.doc("publicStables/" + A);
    assert.equal((await published.get()).exists, false);
    await refusedUntouched("الاستفسار مرتبط بصفحة منشورة",()=>call("reportProblem","a_employee",{...scopedReport,action:"inquiry",kind:"note",stableId:B}),/غير متاح/);
    const inquiryPage=db.doc("publicStables/"+B);
    assert.equal((await inquiryPage.get()).exists,false);
    await inquiryPage.set({name:"إسطبل الفحص"});
    // إسطبلي: الاستفسار يصل إلى الإسطبل المنشور وحده، ولو كان المرسل عضوًا في إسطبل آخر.
    const inquiryBefore=await snapshot();
    const inquiryData={...scopedReport,stableId:B,action:"inquiry",kind:"note",requestId:"ask-public-stable"};
    const inquiryFirst=await call("reportProblem","a_employee",inquiryData);
    assert.deepEqual(await call("reportProblem","a_employee",inquiryData),inquiryFirst);
    const inquiryPaths=diff(inquiryBefore,await snapshot());
    assert.ok(inquiryPaths.some(p=>p.startsWith("stables/"+B+"/appFeedback/")));
    assert.ok(inquiryPaths.every(p=>p.startsWith("stables/"+B+"/") || p.startsWith("platformReportUsage/a_employee_")));
    await inquiryPage.delete();
    await published.set({name:"إسطبل الفحص"});
    last=await snapshot();
    const guestReport = (uid, requestId) => call("reportProblem", uid, {...scopedReport, requestId});
    account("quota_one");
    await guestReport("quota_one", "guest-report-first");
    const usage = db.collection("stables/" + A + "/guestReportUsage");
    const counters = await usage.get();
    assert.equal(counters.size, 2);
    const stableCounter = counters.docs.find(d => /^\d{4}-\d{2}-\d{2}$/.test(d.id));
    assert.ok(stableCounter);
    const checkLastSlot = async (uids) => {
      const before = await snapshot();
      const results = await Promise.allSettled(uids.map((uid,i) => guestReport(uid, "guest-race-" + uid + i)));
      assert.equal(results.filter(r => r.status === "fulfilled").length, 1);
      assert.match(results.find(r => r.status === "rejected").reason.message, /غد/);
      const winner = uids[results.findIndex(r => r.status === "fulfilled")];
      const paths = diff(before, await snapshot());
      assert.equal(paths.filter(p => p.startsWith("stables/" + A + "/appFeedback/")).length, 1);
      assert.deepEqual(paths.filter(p => p.includes("/staffAlerts/")).map(p => p.split("/")[3]).sort(), managers);
      const budgets = paths.filter(p => p.startsWith(usage.path + "/"));
      assert.equal(budgets.length, 2);
      assert.ok(budgets.includes(stableCounter.ref.path));
      assert.ok(paths.includes("platformReportUsage/" + winner + "_" + stableCounter.id));
      assert.equal(paths.length, 4 + managers.length);
    };
    await checkLastSlot(["quota_one","quota_one"]);
    assert.equal((await stableCounter.ref.get()).get("count"), 2);
    await stableCounter.ref.set({count:19});
    await checkLastSlot([account("quota_two"),account("quota_three")]);
    assert.equal((await stableCounter.ref.get()).get("count"), 20);
    await published.delete();
    last = await snapshot();
    // رسالة الإدارة.
    await refusedUntouched("رسالة على «ب»", () => call("sendManagementMessage", "adminA", { stableId: B, body: "x", requestId: "x-message-0001", recipientIds: [TB.employee] }), notMember);
    await refusedUntouched("رسالة لعضو «ب» من داخل «أ»", () => call("sendManagementMessage", "adminA", { stableId: A, body: "x", requestId: "x-message-0002", recipientIds: [TB.employee] }), /غير نشط أو غير معتمد/);
    await refusedUntouched("رسالة لأعضاء «أ» ومعهم عضو من «ب»", () => call("sendManagementMessage", "adminA", { stableId: A, body: "x", requestId: "x-message-0003", recipientIds: ["a_employee", "adminB"] }), /غير نشط أو غير معتمد/);
    // إسطبلي: لكل نائب طلب مستقل، والموظف لا يرسل باسم الإدارة.
    for (const uid of ["a_admin2", "roamer"]) {
      await call("sendManagementMessage", uid, {stableId:A,body:"تنبيه",requestId:"x-deputy-"+uid,recipientIds:["a_employee"]});
      await onlyInside("رسالة النائب",A);
    }
    // إسطبلي: قرار أمجد ٢٠٢٦-١١-٢٨: الرسالة صارت «لمالك الإسطبل ونائبه» بدل «للمدير ونائبه».
    await refusedUntouched("رسالة الموظف",()=>call("sendManagementMessage","a_employee",{stableId:A,body:"تنبيه",requestId:"x-employee-msg",recipientIds:["adminA"]}),/لمالك الإسطبل ونائبه/);
    await call("sendManagementMessage", "roamer", { stableId: C, body: "رسالة المتنقل لنفسه", requestId: "x-message-0005", recipientIds: ["roamer"] });
    await onlyInside("المدير الأساسي يرسل في إسطبله", C);
    // نفس معرّف طلب رسالة «ب» في «أ»: طلب مستقل.
    const sent = await call("sendManagementMessage", "adminA", { stableId: A, body: "رسالة أ", requestId: "b-iso-message", recipientIds: ["a_employee", "dual"] });
    assert.deepEqual([sent.recipients, sent.duplicate], [2, false]);
    changed = await onlyInside("رسالة في «أ»", A);
    assert.equal(changed.filter((p) => p.includes("/staffAlerts/")).length, 2); tick(2);

    // ================= ٦) حساب واحد بصفات مختلفة في إسطبلين =================
    await section("صفات مختلفة للحساب نفسه");
    // «dual»: موظف في «أ» (يعمل كموظف، لا كمدير)، ومالك في «ب» (طلباته فقط).
    await operate("dual", A, "owner.save", "x-dual-owner-01", { data: { displayName: "مالك أضافه الموظف", phoneNumber: "0557776666" } });
    await onlyInside("موظف «أ» يضيف مالكاً", A);
    // D-128 (P-064): الموظف يعدّل بيانات الإسطبل في إسطبله؛ حقل محاسبة زائد يُرفض. (العزل: لا شيء خارج «أ» إلا فهرس أعضائه.)
    await refusedUntouched("موظف «أ» يغيّر إعدادات المحاسبة", () => operate("dual", A, "settings.save", "x-dual-settings-1", { data: { stableName: "x", boardingDueTiming: "end" } }), /بقية الإعدادات لمالك الإسطبل أو نائبه/);
    await refusedUntouched("مالك «ب» يضيف مالكاً", () => operate("dual", B, "owner.save", "x-dual-owner-02", { data: { displayName: "x", phoneNumber: "1" } }), /للإدارة والموظف فقط/);
    await refusedUntouched("مالك «ب» يغيّر الإعدادات", () => operate("dual", B, "settings.save", "x-dual-settings-2", { data: { stableName: "x" } }), /للإدارة والموظف فقط/);
    await refusedUntouched("موظف «أ» يطلب إيواء كمالك", () => operate("dual", A, "request.create", "x-dual-request-2", { data: { horseName: "x", age: "1", requestType: "boarding", notes: "" } }), /إضافة خيل/);
    await refusedUntouched("مالك «ب» يدير الأعضاء", () => call("manageMember", "dual", { stableId: B, action: "disable", id: TB.employee }), /لمالك الإسطبل فقط/);
    // إسطبلي: النائب ينفذ العمليات المالية داخل إسطبله والموظف يُرفض من الخادم لكل عملية.
    for (const action of ["finance.setup", "expense.salary.settle-history", "finance.freeze-history"]) {
      const args = payloads(TA)[action];
      if (action === "expense.salary.settle-history") args.data.reason = "مطابقة السجل التجريبي";
      await refusedUntouched("رفض الموظف " + action, () => operate("dual", A, action, "x-staff-" + action.replace(/\./g, "-"), args), /لمالك الإسطبل فقط/);
      // تجميد السجل يغلق الأشهر السابقة في «أ»، فتنفيذ النائب له يُؤجَّل لآخر الفحص حتى لا يغيّر الأقسام التالية.
      if (action === "finance.freeze-history") continue;
      await operate("roamer", A, action, "x-deputy-" + action.replace(/\./g, "-"), args);
      await onlyInside("النائب " + action, A);
    }
    // إسطبلي (الجولة ٣٢، C-01، ثم D-128): «إلغاء رسوم عدم الحضور» يُرفض لمالك الخيل والزائر قبل أي قراءة، ولا يتغير شيء. (الموظف يقدر: tests/permissions-matrix.)
    for (const [uid, stableId, T] of [["a_visitor", A, TA], ["a_owner", A, TA]])
      await refusedUntouched(`رفض ${uid} booking.fee.waive`, () => operate(uid, stableId, "booking.fee.waive", `x-${uid}-fee-waive`, payloads(T)["booking.fee.waive"]), /لإدارة الإسطبل والموظف فقط/);
    // إسطبلي (الجولة ٢٧): «جهّز إسطبلك» لمالك الإسطبل وحده؛ الموظف يُرفض ولا يتغير شيء.
    await refusedUntouched("رفض الموظف stable.setup", () => operate("dual", A, "stable.setup", "x-staff-stable-setup", payloads(TA)["stable.setup"]), /لمالك الإسطبل فقط/);
    // إسطبلي (الجولة ٢٧، إصلاح البند ٩): من يحق له «جهّز إسطبلك» كتهيئة الحسابات: مالك الإسطبل ونائبه داخل إسطبله فقط.
    // مالك الخيل والزائر يُرفضان ولا يتغير شيء. والموعد يُنسخ إلى وثيقة «أ» وحدها، ووثيقة «ب» لا تتغير.
    for (const uid of ["a_owner", "a_visitor"])
      await refusedUntouched(`رفض ${uid} stable.setup`, () => operate(uid, A, "stable.setup", `x-${uid}-stable-setup`, { data: { boardingDueTiming: "start", boardingBasis: "full_month" } }), /./);
    const stableBBefore = (await db.doc(`stables/${B}`).get()).data();
    await operate("roamer", A, "stable.setup", "x-deputy-stable-setup", { data: { boardingDueTiming: "start", boardingBasis: "per_day" } });
    const deputySetup = await onlyInside("النائب stable.setup", A);
    assert.ok(deputySetup.some((p) => p.startsWith(`stables/${A}/settings/`)), "النائب stable.setup: حُفظ التجهيز في إعدادات «أ»");
    assert.equal((await db.doc(`stables/${A}`).get()).data().boardingDueTiming, "start", "نُسخ موعد الاستحقاق إلى وثيقة «أ»");
    assert.deepEqual((await db.doc(`stables/${B}`).get()).data(), stableBBefore, "وثيقة «ب» لم تتغير");
    tick(3);
    // مالك الإسطبل الأساسي يعيد الموعد كما كان في «أ» (آخر كل شهر)، فلا يتغير ما بعده من الفحص.
    await operate("adminA", A, "stable.setup", "x-primary-stable-setup", payloads(TA)["stable.setup"]);
    await onlyInside("مالك الإسطبل stable.setup", A);
    assert.equal((await db.doc(`stables/${A}`).get()).data().boardingDueTiming, "end", "نُسخ موعد الاستحقاق المعاد إلى وثيقة «أ»");
    tick();
    await operate("roamer", A, "settings.save", "x-roamer-settings", { data: { stableName: "إسطبل أ الجديد", phone: "0551234567", address: "عنوان a" } });
    await onlyInside("مدير عادي في «أ» يحفظ الإعدادات", A);
    // نفس معرّف الطلب في إسطبلين: عمليتان مستقلتان، وإيصال كل واحدة داخل إسطبلها.
    await operate("adminA", A, "owner.save", "x-same-request-1", { data: { displayName: "مالك بنفس الطلب أ", phoneNumber: "0551110000" } });
    await onlyInside("طلب في «أ»", A);
    await operate("adminB", B, "owner.save", "x-same-request-1", { data: { displayName: "مالك بنفس الطلب ب", phoneNumber: "0552220000" } });
    await onlyInside("نفس معرف الطلب في «ب»", B);
    assert.equal((await db.doc(`stables/${A}/owners/x-same-request-1`).get()).data().displayName, "مالك بنفس الطلب أ");
    assert.equal((await db.doc(`stables/${B}/owners/x-same-request-1`).get()).data().displayName, "مالك بنفس الطلب ب");
    tick(2);

    // ================= ٧) المهام المجدولة ومشغّل تنبيه المخزون =================
    await section("المهام المجدولة ومشغّل المخزون");
    const yesterday = previousFeedingDay(today);
    const stock = async (T) => (await db.doc(`stables/${T.sid}/mealTypes/${T.meal}`).get()).data().currentStock;
    // مشغّل تنبيه المخزون: يقيّم صنف الإسطبل الذي تغيّر فيه فقط.
    await db.doc(`stables/${A}/mealTypes/${TA.meal}`).update({ minThreshold: 100000 });
    last = await snapshot();
    await functions.inventoryAlert.run({ data: { after: { exists: true } }, params: { stableId: A, mealId: TA.meal } });
    changed = await onlyInside("تنبيه مخزون «أ»", A);
    const stockAlerts = changed.filter((p) => p.includes("/staffAlerts/"));
    assert.ok(stockAlerts.length >= 2 && stockAlerts.every((p) => p.startsWith(`stables/${A}/users/`)), "تنبيه المخزون يصل موظفي «أ» داخل «أ»");
    assert.ok(changed.includes(`stables/${A}/stockAlertState/${TA.meal}`));
    await functions.inventoryAlert.run({ data: { after: { exists: true } }, params: { stableId: B, mealId: TA.meal } });
    assert.deepEqual(await onlyInside("صنف «أ» بمعرّف الإسطبل «ب»", B), []);
    await functions.inventoryAlert.run({ data: { after: { exists: false } }, params: { stableId: A, mealId: TA.meal } });
    assert.deepEqual(await onlyInside("حذف صنف", A), []);
    tick(4);
    // خصم التغذية: يمر على كل الإسطبلات (أكثر من صفحة)، وكل إسطبل يُخصم من مخزونه بخطة خيله وحده.
    // تفعيل الخصم التلقائي من أمس مباشرة في بيانات الفحص (كما في feed-batches-backend-check.cjs)، ودفعات الشراء أقدم منه.
    // دفعات الشراء تُؤرَّخ قبل أمس كي يُخصم منها استهلاك أمس (الدفعة لا تُصرف قبل تاريخ استلامها).
    for (const T of [TA, TB]) {
      const ref = db.doc(`stables/${T.sid}/mealTypes/${T.meal}`), meal = (await ref.get()).data();
      await ref.update({ autoFeedingFrom: yesterday, batchCostFrom: yesterday,
        feedBatches: (meal.feedBatches || []).map((batch) => ({ ...batch, receivedAt: "2020-01-01T00:00:00Z" })) });
    }
    for (let i = 0; i < STABLE_PAGE + 5; i++) await db.doc(`stables/aa_page_${String(i).padStart(3, "0")}`).set({ name: "إسطبل فارغ " + i, createdBy: "nobody", createdAt: new Date().toISOString() });
    // إسطبل ببيانات تالفة يسبق غيره في الترتيب: فشله لا يوقف الباقين.
    const BROKEN = "aa_broken_000";
    await db.doc(`stables/${BROKEN}`).set({ name: "إسطبل تالف", createdBy: "nobody", createdAt: new Date().toISOString() });
    await db.doc(`stables/${BROKEN}/mealTypes/bad`).set({ name: "تالف", unit: "kg", currentStock: 5, minThreshold: 1, autoFeedingFrom: "2020-01-01", autoFeedingThrough: "2020-01-01", batchCostFrom: "2000-01-01", feedBatches: 7 });
    await db.doc(`stables/${BROKEN}/horses/bad`).set({ name: "تالف", status: "private", entryDate: "2019-01-01", feeding: [{ mealTypeId: "bad", quantity: 1, frequency: "daily" }] });
    // إسطبلي: اتفاقان بالمعرّف المحلي نفسه وسعرين مختلفين. إعادة المزامنة لا تكرر أي جلسة.
    for(const [T,price] of [[TA,11.25],[TB,17.50]]){
      const ref=db.doc("stables/"+T.sid+"/horses/"+T.horse),data=(await ref.get()).data();
      await ref.update({services:[...(data.services||[]),{serviceId:"iso-clock",name:"جلسة اختبار",billing:"per_use",unit:"session",
        history:[{month:yesterday.slice(0,7),price}],schedule:{mode:"auto",days:[new Date(yesterday+"T12:00:00Z").getUTCDay()],time:"00:00"},nextServiceDay:yesterday}]});
    }
    const before = { a: await stock(TA), b: await stock(TB) };
    last = await snapshot();
    await rejected("المهمة تفشل في آخرها بسبب الإسطبل التالف", () => functions.synchronizeFeeding.run({}), /تعذرت معالجة 1 إسطبل/);
    let now = await snapshot();
    changed = diff(last, now);
    assert.deepEqual(changed.filter((p) => !p.startsWith(`stables/${A}/`) && !p.startsWith(`stables/${B}/`)), [], "الخصم كتب خارج الإسطبلين");
    assert.ok(changed.includes(`stables/${A}/inventoryTransactions/feeding_${TA.meal}_${yesterday}`) && changed.includes(`stables/${B}/inventoryTransactions/feeding_${TB.meal}_${yesterday}`), "الإسطبلان بعد الإسطبل التالف وفي الصفحة الثانية عولجا");
    assert.equal(before.a - (await stock(TA)), 2, "«أ» خُصم بخطة خيله (2)"); assert.equal(before.b - (await stock(TB)), 5, "«ب» خُصم بخطة خيله (5)");
    for(const [T,amount] of [[TA,11.25],[TB,17.50]]){
      const h=(await db.doc("stables/"+T.sid+"/horses/"+T.horse).get()).data();
      assert.deepEqual(h.serviceCharges.filter(c=>c.id==="schedule_iso-clock_"+yesterday).map(c=>c.amount),[amount]);
    }
    const movementA = (await db.doc(`stables/${A}/inventoryTransactions/feeding_${TA.meal}_${yesterday}`).get()).data();
    assert.deepEqual(movementA.breakdown.map((x) => x.horseId), [TA.horse]);
    assert.equal(Object.keys(now).filter((p) => p.startsWith(`stables/${BROKEN}/`)).length, 2, "الإسطبل التالف لم يُكتب فيه شيء");
    tick(7);
    last = now;
    await rejected("إعادة المهمة", () => functions.synchronizeFeeding.run({}), /تعذرت معالجة 1 إسطبل/);
    now = await snapshot();
    assert.deepEqual(diff(last, now), [], "إعادة الخصم لا تكرر حركة"); tick();
    await db.recursiveDelete(db.doc(`stables/${BROKEN}`));
    await functions.synchronizeFeeding.run({});
    // تنبيه الاستحقاق (٩ مساءً بتوقيت السعودية): لكل إسطبل خيله المستحقة في يومها، وتنبيهاته لموظفيه هو.
    for (const [T, admin] of [[TA, "adminA"], [TB, "adminB"]])
      await operate(admin, T.sid, "horse.save", `x-due-horse-${T.sid.slice(-6)}`, { data: { name: "خيل مستحق " + T.sid.slice(-4), ownerId: T.owner, status: "boarding", boardingFee: 700,
        entryDate: day(-31), dueDate: today, feeding: [] } });
    // آخر كل شهر (الافتراضي): استحقاق الشهر في آخر يوم منه. نقدّم ساعة هذا الفحص وحده إلى ٩:٣٠ مساء آخر يوم
    // في الشهر الحالي بتوقيت السعودية (لا شيء خارج هذه العملية يتأثر).
    const [dueYear, dueMonth] = today.split("-").map(Number);
    const dueDay = new RealDate(RealDate.UTC(dueYear, dueMonth, 0)).toISOString().slice(0, 10);
    const shift = Math.max(0, RealDate.parse(`${dueDay}T21:30:00+03:00`) - RealDate.now());
    class ShiftedDate extends RealDate {
      constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + shift); }
      static now() { return RealDate.now() + shift; }
    }
    last = await snapshot();
    global.Date = ShiftedDate;
    try {
      assert.equal(businessDay(new Date().toISOString()), dueDay);
      await functions.remindCollections.run({});
      now = await snapshot();
      changed = diff(last, now);
      for (const T of [TA, TB]) {
        const alerts = changed.filter((p) => p.startsWith(`stables/${T.sid}/users/`) && p.includes("/staffAlerts/")).map((p) => JSON.parse(now[p]));
        const horses = new Set((await readState(T.sid)).horses.map((h) => h.id));
        assert.ok(alerts.length >= 2 && alerts.every((a) => a.kind === "collection_due" && horses.has(a.horseId)), "تنبيهات الاستحقاق لخيل الإسطبل نفسه فقط");
        assert.ok(changed.some((p) => p.startsWith(`stables/${T.sid}/staffAlertEvents/`)));
        tick(2);
      }
      assert.deepEqual(changed.filter((p) => !p.startsWith(`stables/${A}/`) && !p.startsWith(`stables/${B}/`)), [], "تنبيه الاستحقاق كتب خارج الإسطبلين");
      last = now;
      await functions.remindCollections.run({});
      assert.deepEqual(diff(last, await snapshot()), [], "إعادة تنبيه الاستحقاق لا تكرر شيئاً"); tick(2);
    } finally { global.Date = RealDate; }

    // إسطبلي: تحفظ المهمة الشهر السابق بتوقيت الرياض وتحترم ما حفظه المالك بيده.
    const firstOfNext = new RealDate(RealDate.UTC(dueYear, dueMonth, 1) - 3 * 3600000).toISOString();
    const monthToClose = dueDay.slice(0, 7);
    const reportRef = sid => db.doc("stables/" + sid + "/financialReports/" + monthToClose);
    await reportRef(A).set({ month: monthToClose, createdBy: "manual", summary: { amount: 19 } });
    // إسطبلي (الجولة ٢٥): الإغلاق في منتصف ليل أول الشهر، وقبله تكون المزامنة كل ساعة قد سجّلت الصرف المجدول حتى أمس.
    // نقدّم الساعة إلى ١١:٠٥ مساء آخر يوم ونشغّل المزامنة حتى تستقر (كل تشغيل يلحق ٧ أيام على الأكثر)، وإلا فشل الفحص
    // في أي يوم قبل آخر الشهر بثمانية أيام لأن الصرف المعلّق من «اليوم» الحقيقي إلى آخر الشهر أطول من أسبوع.
    const syncShift = Math.max(0, RealDate.parse(`${dueDay}T23:05:00+03:00`) - RealDate.now());
    class SyncDate extends RealDate {
      constructor(...args) { if (args.length) super(...args); else super(RealDate.now() + syncShift); }
      static now() { return RealDate.now() + syncShift; }
    }
    global.Date = SyncDate;
    try {
      for (let i = 0, before = null, after = await snapshot(); i < 8 && JSON.stringify(before) !== JSON.stringify(after); i++) {
        before = after;
        await functions.synchronizeFeeding.run({});
        after = await snapshot();
      }
    } finally { global.Date = RealDate; }
    await functions.closeMonthlyReports.run({scheduleTime: firstOfNext});
    assert.deepEqual((await reportRef(A).get()).data(), {month: monthToClose, createdBy: "manual", summary: {amount: 19}});
    const saved = (await reportRef(B).get()).data();
    assert.equal(saved.month, monthToClose);
    assert.equal(saved.createdBy, "monthly-scheduler");
    assert.ok(saved.summary.movement);
    const afterClose = await snapshot();
    await functions.closeMonthlyReports.run({scheduleTime: firstOfNext});
    assert.deepEqual(await snapshot(), afterClose);
    // إسطبلي (T-147): لقطة شهر مضغوطة قريبة من حد الوثيقة: تُكتب فعلًا، ويجدها استعلام الموظف نفسه (index.ts: orderBy("basis"))، وتُقرأ كما كانت.
    const { packStored } = require("../functions/lib/stored-pack"), { createHash } = require("node:crypto");
    const packedRef = db.doc(`stables/${B}/financialPeriods/2020-01`);
    const bigBasis = { horses: Array.from({ length: 16000 }, (_, i) => ({ id: "h" + i, note: createHash("sha256").update(String(i)).digest("hex") })), mealTypes: [], expenses: [], income: [], expensePayments: [] };
    const packedPeriod = packStored("financialPeriods", { closed: true, basis: bigBasis });
    assert.ok(packedPeriod.basis.packed.length > 600000 && packedPeriod.basis.packed.length < 1000000, "حجم المضغوط: " + packedPeriod.basis.packed.length);
    await packedRef.set(packedPeriod);
    const visible = await db.collection(`stables/${B}/financialPeriods`).orderBy("basis").startAfter(null).select("closed", "reopened").get();
    assert.ok(visible.docs.some((d) => d.id === "2020-01"), "الشهر المضغوط لا يظهر في استعلام الموظف");
    assert.deepEqual(normalizeRecord("financialPeriods", "2020-01", (await packedRef.get()).data()).basis, bigBasis);
    await packedRef.delete();

    // ================= خاتمة: لا وثيقة خارج الإسطبلات وفهارس العضويات =================
    const everything = await walkAll();
    assert.deepEqual(everything, Object.keys(await snapshot()).sort(), "لقطة المجموعات المعروفة غطت كل وثائق القاعدة حتى النهاية");
    // إسطبلي (المرحلة ٣): خارج الإسطبلات وفهارس العضويات يوجد فقط حدث «إسطبل جديد» لكل إسطبل في وارد مشرف المنصة.
    // إسطبلي: وعداد إسطبلات كل حساب أنشأ إسطبلاً، وحد ملاحظاته اليومي: باسم الحساب، بلا أي بيانات إسطبل.
    const stray = everything.filter((p) => !/^stables\/[A-Za-z0-9_-]{6,64}(\/|$)/.test(p) && !/^users\/[^/]+\/memberships\/[A-Za-z0-9_-]{6,64}$/.test(p) && !/^platformInbox\/stable_st[a-f0-9]{24}$/.test(p)
      && !/^accountLimits\/[^/]+$/.test(p) && !/^feedbackAccountUsage\/[^/_]+_\d{4}-\d{2}-\d{2}$/.test(p)
      // إسطبلي (قرار أمجد 2026-11-19): بلاغ المدير التقني يصل أيضاً لمشرف المنصة: بلاغ وحدث وارد بمعرّف مشتق منه.
      && !/^platformReports\/[a-f0-9]{24}$/.test(p) && !/^platformInbox\/report_[a-f0-9]{24}$/.test(p)
      // إسطبلي (قرار أمجد 2026-11-27): حد البلاغات اليومي للحساب عبر كل الإسطبلات: عدد فقط باسم الحساب، بلا بيانات إسطبل.
      && !/^platformReportUsage\/[^/]+_\d{4}-\d{2}-\d{2}$/.test(p));
    for (const p of everything.filter((x) => /^(accountLimits|feedbackAccountUsage|platformReportUsage)\//.test(x)))
      assert.deepEqual(Object.keys(JSON.parse((await snapshot())[p])).sort(), p.startsWith("accountLimits/") ? ["stablesCreated", "updatedAt"] : p.startsWith("platformReportUsage/") ? ["count"] : ["bytes", "count"], p);
    assert.deepEqual(stray, [], "وثائق خارج stables/ وفهارس العضويات");
    // حدث واحد لكل إسطبل أُنشئ عبر الخادم (createStable)؛ الإسطبلات المصطنعة المكتوبة مباشرة في هذا الفحص بلا أحداث.
    const made = (await db.collection("stables").get()).docs.map((d) => d.id).filter((id) => /^st[a-f0-9]{24}$/.test(id));
    assert.deepEqual(everything.filter((p) => p.startsWith("platformInbox/stable_")), made.map((id) => `platformInbox/stable_${id}`).sort(), "حدث واحد في وارد المشرف لكل إسطبل أُنشئ عبر الخادم");
    // النائب يجمّد السجل المالي داخل «أ» وحدها (مؤجَّل من قسم «صفات مختلفة» لأنه يغلق الأشهر السابقة).
    await section("النائب يجمّد السجل");
    await operate("roamer", A, "finance.freeze-history", "x-deputy-finance-freeze-history", { data: {} });
    await onlyInside("النائب finance.freeze-history", A);
    let total = 0;
    for (const [name, n] of Object.entries(counts)) { total += n; console.log(`  ${String(n).padStart(4)} فحص · ${name}`); }
    console.log(`PASS stable isolation on the real handlers: ${total} assertions, ${actions.length} operate actions × 2 (other stable, other stable's ids), ${everything.length} documents all inside their stables`);
  } finally {
    global.Date = RealDate;
    await deleteApp(getApp());
  }
}
// العمليات التي لا تشير إلى وثيقة قائمة (إنشاء جديد أو على مستوى الإسطبل كله أو ملف العضو نفسه): تعمل داخل «أ» وحده.
// service.save منها: الحفظ بمعرّف غير موجود ينشئ خدمة جديدة بهذا المعرّف داخل الإسطبل نفسه (هكذا تُنشأ خدمة «الإيواء» الثابتة).
const OWNER_ONLY_ACTIONS = new Set(["horse.photo", "request.withdraw", "service.add.request", "service.add.respond", "timing.change.request", "timing.change.cancel"]);
const LOCAL_ACTIONS = new Set(["finance.freeze-history", "finance.reclose", "finance.reopen", "finance.rollover", "finance.setup", "finance.snapshot", "profile.save", "request.create", "service.save", "settings.save", "stable.setup"]);
main().catch((e) => { console.error(e); process.exitCode = 1; });
