// إسطبلي: تطابق الفحوص تسمية مالك الإسطبل في التطبيق.
// إسطبلي (المرحلة ٣): طبقات ما قبل الدخول على وظائف الخادم الحقيقية (functions/lib) ومحاكي Firestore المعزول،
// بحسابات مصطنعة (دليل حسابات في الذاكرة بدل خدمة الدخول). لا مشروع حقيقي ولا شبكة خارجية.
//   • تسجيل الإسطبل بمدينته وشعاره، وصور الإسطبل (فحص النوع والحجم والمحتوى الفعلي).
//   • روابط الدعوة: الرمز لا يُحفظ، مرة واحدة، انتهاء وإلغاء، قبولان متزامنان، لا استبدال لعضوية أو ارتباط مالك، وبين إسطبلين.
//   • الصفحة العامة: كل إرسال نسخة مرقّمة، والاعتماد ينشر النسخة التي رُوجعت بالذات بحقول مسموحة فقط، والسحب فوري.
//   • الزائر: ينضم لإسطبل منشور فقط وبحد، يحجز، يطلب إيواء خيله، ويصير مالكاً عند قبول طلبه.
//   • مشرف المنصة: يرفض غير المشرف، ولا يعيد أي بيانات داخلية، والتعليق يوقف الصفحة والدعوات وانضمام الزوار فقط.
//   • «بلّغ عن مشكلة»: بلا تكرار، وبحد يومي.
const assert = require("node:assert/strict"),
  path = require("node:path"),
  { createRequire } = require("node:module");
const backend = createRequire(path.resolve(__dirname, "../functions/package.json"));

async function main() {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator required");
  process.env.GCLOUD_PROJECT = "demo-stables";
  process.env.FIRESTORE_DATABASE_ID = "(default)";
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  // مشرف المنصة من إعداد الخادم فقط.
  process.env.PLATFORM_ADMIN_EMAILS = " Boss@Example.test , second-boss@example.test ";
  const functions = require("../functions/lib/index");
  const { getAuth } = backend("firebase-admin/auth"),
    { getFirestore, Timestamp, FieldValue } = backend("firebase-admin/firestore"),
    { deleteApp, getApp } = backend("firebase-admin/app");
  const { NOT_A_MEMBER } = require("../functions/lib/access"),
    { PUBLIC_STABLE_KEYS, LAYER_LIMITS, inviteTokenHash, isInviteToken, DEFAULT_TRANSPARENCY } = require("../functions/lib/layer-rules"),
    { bookingPrice, bookingPolicy } = require("../functions/lib/services"),
    { businessDay } = require("../functions/lib/dates"),
    { nextMonth } = require("../functions/lib/domain");
  const db = getFirestore();

  // ---------- دليل حسابات مصطنع بدل خدمة الدخول ----------
  const auth = getAuth(), accounts = new Map();
  const account = (uid, extra = {}) => { accounts.set(uid, { uid, email: uid + "@example.test", emailVerified: true, disabled: false, providerData: [{ providerId: "google.com" }, { providerId: "password" }], displayName: "حساب " + uid, ...extra }); return uid; };
  const missing = () => Object.assign(new Error("no such user"), { code: "auth/user-not-found" });
  auth.getUser = async (uid) => accounts.get(uid) || Promise.reject(missing());
  auth.getUserByEmail = async (email) => [...accounts.values()].find((u) => u.email === email) || Promise.reject(missing());
  auth.createUser = async () => { throw new Error("غير متوقع: إنشاء حساب"); };
  for (const forbidden of ["updateUser", "deleteUser", "revokeRefreshTokens", "setCustomUserClaims"])
    auth[forbidden] = async () => { throw new Error("الخادم لمس حساب Google نفسه: " + forbidden); };
  const token = (uid, extra = {}) => ({ email: accounts.get(uid)?.email, email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" }, ...extra });
  const call = (name, uid, data, extra) => functions[name].run({ data, auth: uid ? { uid, token: token(uid, extra) } : undefined });
  const operate = (uid, stableId, action, requestId, rest = {}) => call("operate", uid, { stableId, action, requestId, ...rest });

  // ---------- لقطة قاعدة البيانات كلها ----------
  const canon = (value) => {
    if (Array.isArray(value)) return value.map(canon);
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) return { $bytes: Buffer.from(value).toString("base64") };
    if (value && typeof value.toDate === "function") return { $time: value.toDate().toISOString() };
    if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((k) => [k, canon(value[k])]));
    return value;
  };
  async function snapshot() {
    const out = {};
    const visit = async (ref) => {
      for (const col of await ref.listCollections()) {
        for (const d of (await col.get()).docs) out[d.ref.path] = JSON.stringify(canon(d.data()));
        for (const d of await col.listDocuments()) await visit(d);
      }
    };
    await visit(db);
    return out;
  }
  const diff = (before, after) => [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((k) => before[k] !== after[k]).sort();
  const counts = {};
  let group = "", last = {};
  const section = async (name) => { group = name; counts[name] = 0; last = await snapshot(); };
  const tick = (n = 1) => { counts[group] += n; };
  const ok = (value, message) => { assert.ok(value, message); tick(); };
  const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); tick(); };
  async function rejected(label, run, pattern, code) {
    let error;
    try { await run(); } catch (e) { error = e; }
    assert.ok(error, `${label}: كان يجب أن يُرفض`);
    assert.match(String(error.message), pattern, `${label}: رسالة الرفض «${error.message}»`);
    if (code) assert.equal(error.code, code, `${label}: رمز الرفض «${error.code}»`);
    tick();
    return error;
  }
  /** الطلب مرفوض، وقاعدة البيانات كلها لم يتغير فيها حرف. */
  async function refusedUntouched(label, run, pattern, code) {
    const error = await rejected(label, run, pattern, code);
    const now = await snapshot();
    assert.deepEqual(diff(last, now), [], `${label}: تغيّرت قاعدة البيانات بعد طلب مرفوض`);
    tick();
    last = now;
    return error;
  }
  /** ما تغيّر منذ آخر لقطة. */
  async function changes() { const now = await snapshot(), changed = diff(last, now); last = now; return changed; }
  const read = async (p) => (await db.doc(p).get()).data();
  const exists = async (p) => (await db.doc(p).get()).exists;
  const today = businessDay(new Date().toISOString());
  const day = (offset) => { const [y, m, d] = today.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10); };

  // صور مصطنعة: يكفي الخادم أول بايتات المحتوى ليعرف النوع الفعلي.
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]),
    JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]),
    WEBP = Buffer.from([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, 7]);
  const dataUrl = (type, bytes) => `data:${type};base64,${bytes.toString("base64")}`;
  const BAD_IMAGES = [
    ["صفحة HTML", dataUrl("image/png", Buffer.from("<!doctype html><script>alert(1)</script>")), /ليس صورة/],
    ["ملف SVG", dataUrl("image/svg+xml", Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>")), /تعذر قراءة الصورة/],
    ["SVG بنوع معلن PNG", dataUrl("image/png", Buffer.from("<svg onload=alert(1)>")), /ليس صورة/],
    ["نوع معلن لا يطابق المحتوى", dataUrl("image/png", JPEG), /ليس صورة/],
    ["أكبر من الحد", dataUrl("image/png", Buffer.concat([PNG, Buffer.alloc(LAYER_LIMITS.imageBytes)])), /الصورة كبيرة/],
    ["ليست نصاً", { bytes: [1, 2, 3] }, /تعذر قراءة الصورة/],
    ["GIF", dataUrl("image/gif", Buffer.from("GIF89a")), /تعذر قراءة الصورة/],
  ];

  try {
    for (const col of await db.listCollections()) await db.recursiveDelete(col);
    for (const uid of ["adminA", "adminB", "a_employee", "a_owner", "round5-deputy", "b_employee", "guest1", "guest2", "guest3", "racer1", "racer2", "linked", "outsider", "limit", "leaver", "latecomer", "boss", "second-boss", "fake-boss"]) account(uid);
    account("boss", { email: "boss@example.test" });
    // حساب ببريد المشرف لكن بريده غير موثّق.
    account("fake-boss", { email: "boss@example.test", emailVerified: false });
    const notMember = new RegExp(NOT_A_MEMBER.slice(0, 30));

    // ================= ١) تسجيل الإسطبل: المدينة والحي والشعار =================
    await section("تسجيل الإسطبل بمدينته وشعاره (createStable)");
    const base = { requestId: "layers-stable-a", name: "إسطبل الواحة" };
    for (const city of [undefined, "", " ", "x", 5, "م".repeat(41)])
      await refusedUntouched("مدينة مرفوضة " + JSON.stringify(city), () => call("createStable", "adminA", { ...base, city }), /المدينة/, "invalid-argument");
    await refusedUntouched("حي طويل", () => call("createStable", "adminA", { ...base, city: "الرياض", district: "ح".repeat(41) }), /الحي طويل/, "invalid-argument");
    for (const [label, image, pattern] of BAD_IMAGES)
      await refusedUntouched("شعار مرفوض: " + label, () => call("createStable", "adminA", { ...base, city: "الرياض", logo: image }), pattern, "invalid-argument");
    const A = (await call("createStable", "adminA", { ...base, city: "  الرياض ", district: " الثمامة ", logo: dataUrl("image/png", PNG) })).stableId;
    // إسطبلي: ومعه عداد إسطبلات الحساب (accountLimits).
    same(await changes(), ["accountLimits/adminA", `platformInbox/stable_${A}`, `stables/${A}`, `stables/${A}/files/logo`, `stables/${A}/settings/main`, `stables/${A}/users/adminA`, `users/adminA/memberships/${A}`].sort());
    const stableA = await read(`stables/${A}`);
    same([stableA.name, stableA.city, stableA.district, stableA.status, stableA.createdBy], ["إسطبل الواحة", "الرياض", "الثمامة", "active", "adminA"]);
    ok(stableA.logo > 0);
    const logoA = await read(`stables/${A}/files/logo`);
    same([logoA.contentType, Buffer.from(logoA.data).equals(PNG), logoA.size, logoA.version, logoA.updatedBy], ["image/png", true, PNG.length, stableA.logo, "adminA"]);
    const settingsA = await read(`stables/${A}/settings/main`);
    same([settingsA.stableName, settingsA.city, settingsA.district], ["إسطبل الواحة", "الرياض", "الثمامة"]);
    // إعادة نفس الطلب (ولو بشعار ومدينة أخرى) لا تغيّر شيئاً.
    same((await call("createStable", "adminA", { ...base, city: "جدة", logo: dataUrl("image/jpeg", JPEG) })).created, false);
    same(await changes(), []);
    const B = (await call("createStable", "adminB", { requestId: "layers-stable-b", name: "مربط الصافنات", city: "جدة" })).stableId;
    same([(await read(`stables/${B}`)).logo, await exists(`stables/${B}/files/logo`)], [0, false], "بلا شعار: لا وثيقة صورة");
    const member = (admin, sid, uid, role) => call("manageMember", admin, { stableId: sid, action: "create", data: { email: uid + "@example.test", displayName: "عضو " + uid, phoneNumber: "0551112222", role } });
    await member("adminA", A, "a_employee", "employee");
    await member("adminA", A, "a_owner", "owner");
    await member("adminB", B, "b_employee", "employee");

    // ================= ٢) صور الإسطبل (stableImage) =================
    await section("شعار الإسطبل وغلافه (stableImage)");
    const image = (uid, sid, kind, img) => call("stableImage", uid, { stableId: sid, kind, image: img });
    // إسطبلي (D-128، P-064 وP-067): الشعار للموظف كذلك، والغلاف (الصفحة العامة) لمالك الإسطبل ونائبه وحدهما.
    await refusedUntouched("a_owner يغيّر الشعار", () => image("a_owner", A, "logo", dataUrl("image/jpeg", JPEG)), /لإدارة الإسطبل والموظف فقط/, "failed-precondition");
    for (const uid of ["a_employee", "a_owner"])
      await refusedUntouched(`${uid} يغيّر الغلاف`, () => image(uid, A, "cover", dataUrl("image/jpeg", JPEG)), /لمالك الإسطبل أو نائبه/, "failed-precondition");
    ok((await image("a_employee", A, "logo", dataUrl("image/jpeg", JPEG))).version > 0, "الموظف يغيّر الشعار");
    { // إسطبلي (العطل 48، D-131): تغيير الشعار سطر في «سجل العمليات».
      const written = await changes(), log = written.filter((p) => p.includes("/activities/"));
      same(written.filter((p) => !p.includes("/activities/")), [`stables/${A}`, `stables/${A}/files/logo`]);
      same([log.length, (await read(log[0])).action], [1, "logo.save"]);
    }
    for (const uid of ["adminB", "outsider", "boss"])
      await refusedUntouched(`${uid} يغيّر شعار «أ»`, () => image(uid, A, "logo", dataUrl("image/jpeg", JPEG)), notMember, "failed-precondition");
    await refusedUntouched("بلا دخول", () => call("stableImage", null, { stableId: A, kind: "logo", image: dataUrl("image/jpeg", JPEG) }), /سجل الدخول/, "unauthenticated");
    const ghost = await refusedUntouched("إسطبل غير موجود", () => image("adminA", "st0000000000000000000000ff", "logo", dataUrl("image/jpeg", JPEG)), notMember);
    const real = await refusedUntouched("إسطبل قائم ليس عضواً فيه", () => image("adminA", B, "logo", dataUrl("image/jpeg", JPEG)), notMember);
    same([real.code, real.message], [ghost.code, ghost.message], "الرد لا يكشف وجود الإسطبل");
    for (const kind of ["horse", "", undefined, "../logo", "logo/x"])
      await refusedUntouched("نوع صورة مرفوض " + JSON.stringify(kind), () => image("adminA", A, kind, dataUrl("image/jpeg", JPEG)), /نوع الصورة/, "invalid-argument");
    for (const [label, bad, pattern] of BAD_IMAGES)
      await refusedUntouched("صورة مرفوضة: " + label, () => image("adminA", A, "logo", bad), pattern, "invalid-argument");
    const saved = await image("adminA", A, "logo", dataUrl("image/webp", WEBP));
    { // إسطبلي (العطل 48، D-131): تغيير الشعار سطر في «سجل العمليات».
      const written = await changes(), log = written.filter((p) => p.includes("/activities/"));
      same(written.filter((p) => !p.includes("/activities/")), [`stables/${A}`, `stables/${A}/files/logo`]);
      same([log.length, (await read(log[0])).action], [1, "logo.save"]);
    }
    same([(await read(`stables/${A}`)).logo, (await read(`stables/${A}/files/logo`)).contentType], [saved.version, "image/webp"]);
    await image("adminA", A, "cover", dataUrl("image/jpeg", JPEG));
    same(await changes(), [`stables/${A}`, `stables/${A}/files/cover`, `stables/${A}/page/state`]);
    ok((await read(`stables/${A}/page/state`)).options.cover > 0);
    await image("adminA", A, "cover", null);
    same([await exists(`stables/${A}/files/cover`), (await read(`stables/${A}/page/state`)).options.cover], [false, 0]);
    await image("adminA", A, "logo", null);
    same([await exists(`stables/${A}/files/logo`), (await read(`stables/${A}`)).logo], [false, 0]);
    await image("adminA", A, "logo", dataUrl("image/png", PNG));
    last = await snapshot();

    // ================= ٣) بيانات الإسطبل: المدينة والحي ورقم واتساب =================
    await section("بيانات الإسطبل (settings.save)");
    await operate("adminA", A, "settings.save", "layers-settings-1", { data: { stableName: "إسطبل الواحة", phone: "0550000000", address: "طريق", city: "الرياض", district: "العمارية", whatsapp: "0551234567" } });
    same((await changes()).filter((p) => !p.includes("/activities/")), [`stables/${A}`, `stables/${A}/settings/main`]);
    same([(await read(`stables/${A}`)).district, (await read(`stables/${A}/settings/main`)).whatsapp], ["العمارية", "966551234567"]);
    await refusedUntouched("مدينة فارغة", () => operate("adminA", A, "settings.save", "layers-settings-2", { data: { stableName: "إسطبل الواحة", city: " " } }), /المدينة/);
    // إسطبلي (D-128، P-064): الموظف يعدّل بيانات الإسطبل بحقولها الصريحة؛ حقل محاسبة زائد يُرفض كله، ومالك الخيل لا يعدّلها.
    await refusedUntouched("موظف يرسل بداية الحسابات مع بيانات الإسطبل", () => operate("a_employee", A, "settings.save", "layers-settings-3", { data: { stableName: "x", city: "جدة", accountingStartDate: "2020-01-01" } }), /بقية الإعدادات لمالك الإسطبل أو نائبه/);
    await refusedUntouched("مالك خيل يغيّر بيانات الإسطبل", () => operate("a_owner", A, "settings.save", "layers-settings-3b", { data: { stableName: "x", city: "جدة" } }), /للإدارة والموظف فقط/);
    await operate("a_employee", A, "settings.save", "layers-settings-3c", { data: { stableName: "إسطبل الواحة", phone: "0550000000", address: "طريق الموظف", city: "الرياض", district: "العمارية", whatsapp: "0551234567" } });
    same((await read(`stables/${A}/settings/main`)).address, "طريق الموظف");
    last = await snapshot();
    await refusedUntouched("مدير «ب» يغيّر مدينة «أ»", () => operate("adminB", A, "settings.save", "layers-settings-4", { data: { stableName: "x", city: "جدة" } }), notMember);
    // إسطبلي: اسم الإسطبل بقيود الإنشاء نفسها: لا أطول من 60 حرفًا، ورموز الاتجاه والأسطر تُزال.
    await refusedUntouched("اسم إسطبل طويل", () => operate("adminA", A, "settings.save", "layers-settings-5", { data: { stableName: "س".repeat(61), city: "الرياض" } }), /اسم الإسطبل طويل/);
    await operate("adminA", A, "settings.save", "layers-settings-6", { data: { stableName: "\u202eإسطبل\nالواحة\u200f", phone: "0550000000", address: "طريق", city: "الرياض", district: "العمارية", whatsapp: "0551234567" } });
    same([(await read(`stables/${A}/settings/main`)).stableName, (await read(`stables/${A}`)).name], ["إسطبل الواحة", "إسطبل الواحة"]);
    last = await snapshot();

    // ================= ٤) روابط الدعوة =================
    await section("روابط الدعوة (stableInvites / invitePreview / inviteAccept)");
    const invite = (uid, sid, data) => call("stableInvites", uid, { stableId: sid, ...data });
    await operate("adminA", A, "owner.save", "layers-owner-1", { data: { displayName: "خالد الشمري", phoneNumber: "0554444444" } });
    await operate("adminA", A, "owner.save", "layers-owner-2", { data: { displayName: "سارة القحطاني", phoneNumber: "0555555555" } });
    await operate("adminB", B, "owner.save", "layers-owner-b", { data: { displayName: "مالك «ب»", phoneNumber: "0556666666" } });
    const horse = (name, ownerId) => ({ name, ownerId, status: "boarding", boardingFee: 1000, entryDate: day(-10), dueDate: nextMonth(day(-10)), feeding: [], notes: "" });
    await operate("adminA", A, "horse.save", "layers-horse-1", { data: horse("فارس", "layers-owner-1") });
    last = await snapshot();
    // إسطبلي (D-128، P-058): الدعوات لإدارة الإسطبل والموظف؛ والموظف لمالك الخيل ووكيله وحدهما.
    for (const action of ["create", "list", "revoke"])
      await refusedUntouched(`a_owner ${action} دعوة`, () => invite("a_owner", A, { action, role: "employee", inviteId: "a".repeat(64) }), /^الدعوات لإدارة الإسطبل والموظف فقط$/, "failed-precondition");
    for (const role of ["employee", "admin"])
      await refusedUntouched(`الموظف يدعو ${role}`, () => invite("a_employee", A, { action: "create", role, recipientEmail: "x@example.test" }), /^يدعو الموظف مالك خيل أو وكيله فقط/, "failed-precondition");
    {
      const hiddenFromStaff = await invite("adminA", A, { action: "create", role: "employee", label: "عامل" });
      last = await snapshot();
      same((await invite("a_employee", A, { action: "list" })).open, [], "الموظف لا يرى دعوة موظف");
      await refusedUntouched("الموظف يلغي دعوة موظف", () => invite("a_employee", A, { action: "revoke", inviteId: hiddenFromStaff.id }), /^الدعوة غير موجودة$/, "failed-precondition");
      const byStaff = await invite("a_employee", A, { action: "create", role: "owner", label: "ناصر", recipientEmail: "nasser@example.test" });
      const alertPath = `stables/${A}/users/adminA/staffAlerts/employee_invite_${byStaff.id.slice(0, 24)}`, alert = await read(alertPath);
      same([alert.kind, alert.read, alert.body.includes("ناصر"), /@|nasser/.test(JSON.stringify(alert)), JSON.stringify(alert).includes(byStaff.token)], ["employee_invite", false, true, false, false], "إشعار الدعوة بلا رابط ولا بريد");
      same((await invite("a_employee", A, { action: "list" })).open.map((x) => x.id), [byStaff.id]);
      // إسطبلي (D-131): دعوة ثانية لنفس البريد والنوع تنبّه ولا تكتب شيئًا قبل التأكيد.
      last = await snapshot();
      await refusedUntouched("دعوة ثانية لنفس البريد والنوع بلا تأكيد", () => invite("adminA", A, { action: "create", role: "owner", recipientEmail: "Nasser@example.test" }), /^توجد دعوة سارية لهذا البريد/);
      for (const id of [byStaff.id, hiddenFromStaff.id]) await invite("adminA", A, { action: "revoke", inviteId: id });
      last = await snapshot();
    }
    for (const uid of ["adminB", "outsider", "boss"])
      for (const action of ["create", "list", "revoke"])
        await refusedUntouched(`${uid} ${action} دعوة في «أ»`, () => invite(uid, A, { action, role: "employee", inviteId: "a".repeat(64) }), notMember, "failed-precondition");
    await refusedUntouched("بلا دخول", () => call("stableInvites", null, { stableId: A, action: "create", role: "owner" }), /سجل الدخول/, "unauthenticated");
    // إسطبلي: يسمح للمالك وحده بدعوة نائب، ثم يُختبر منع التفويض من حساب النائب.
    // إسطبلي (M3، أمر ٥ ديسمبر): دعوة النائب بلا بريد لا تُنشأ، ودعوة نائب قديمة بلا بريد لا تُقبل.
    for (const recipientEmail of [undefined, "", "   "])
      await refusedUntouched("دعوة نائب بلا بريد " + JSON.stringify(recipientEmail), () => invite("adminA", A, { action:"create", role:"admin", recipientEmail }), /دعوة النائب لا تُنشأ بلا بريد/);
    const legacyDeputy = await invite("adminA", A, { action:"create", role:"admin", recipientEmail:"legacy-deputy@example.test" });
    await db.doc(`invites/${legacyDeputy.id}`).update({ recipientHash: FieldValue.delete() });
    await changes();
    await refusedUntouched("دعوة نائب قديمة بلا بريد لا تُقبل", () => call("inviteAccept","guest1",{token:legacyDeputy.token}), /دعوة جديدة ببريدك/);
    await invite("adminA", A, { action:"revoke", inviteId: legacyDeputy.id });
    await changes();
    const deputyInvite = await invite("adminA", A, { action:"create", role:"admin", recipientEmail:"round5-deputy@example.test" });
    last = await snapshot();
    await refusedUntouched("دعوة النائب الموجهة لا يقبلها حساب آخر", () => call("inviteAccept","guest1",{token:deputyInvite.token}), /موجّهة إلى حساب آخر/);
    // إسطبلي (D-127): الدعوة الموجهة يعرف غير صاحبها قبل الضغط أنها ليست له، بلا كشف البريد المدعو.
    same((await call("invitePreview","guest1",{token:deputyInvite.token})).otherAccount,true);
    same("otherAccount" in (await call("invitePreview","round5-deputy",{token:deputyInvite.token})),false);
    same("otherAccount" in (await call("invitePreview",null,{token:deputyInvite.token})),false);
    const mobileHandle = "addressed-" + deputyInvite.id;
    await refusedUntouched("إشعار الدعوة يتطلب حساب المدعو", () => call("inviteAccept","guest1",{token:mobileHandle}), /موجّهة إلى حساب آخر/);
    same((await call("invitePreview","guest1",{token:mobileHandle})).valid,false);
    same((await call("invitePreview","round5-deputy",{token:mobileHandle})).valid,true);
    await call("inviteAccept", "round5-deputy", { token:mobileHandle });
    await call("inviteAccept", "round5-deputy", { token:deputyInvite.token });
    last = await snapshot();
    await refusedUntouched("النائب لا يدعو نائباً", () => invite("round5-deputy", A, {action:"create",role:"admin"}), /لمالك الإسطبل/);
    await call("manageMember","adminA",{stableId:A,action:"delete",id:"round5-deputy"});
    last = await snapshot();
    for (const role of ["visitor", "", undefined, "manager", ["owner"]])
      await refusedUntouched("صفة دعوة مرفوضة " + JSON.stringify(role), () => invite("adminA", A, { action: "create", role }), /نوع الدعوة/, "invalid-argument");
    await refusedUntouched("سجل مالك مع دعوة موظف", () => invite("adminA", A, { action: "create", role: "employee", ownerRecordId: "layers-owner-1" }), /سجل المالك/, "invalid-argument");
    await refusedUntouched("سجل مالك من «ب»", () => invite("adminA", A, { action: "create", role: "owner", ownerRecordId: "layers-owner-b" }), /سجل المالك غير موجود/);
    await refusedUntouched("سجل مالك بمسار ملتوٍ", () => invite("adminA", A, { action: "create", role: "owner", ownerRecordId: `../../${B}/owners/layers-owner-b` }), /سجل المالك/, "invalid-argument");
    await refusedUntouched("عملية غير معروفة", () => invite("adminA", A, { action: "accept" }), /غير معروفة/, "invalid-argument");

    // دعوة مالك مربوطة بسجله: الرمز عشوائي قوي، وتُحفظ بصمته فقط.
    const first = await invite("adminA", A, { action: "create", role: "owner", ownerRecordId: "layers-owner-1", label: "اسم يتجاهله الخادم" });
    ok(isInviteToken(first.token) && Buffer.from(first.token, "base64url").length === 32, "الرمز ٢٥٦ بت");
    same([first.id, first.role, first.label, first.stableName], [inviteTokenHash(first.token), "owner", "خالد الشمري", "إسطبل الواحة"]);
    // إسطبلي: تنتهي آخر اليوم السابع بتوقيت الرياض (اليوم المكتوب «صالح حتى …»)، لا في ساعة الإنشاء من ذلك اليوم.
    ok(first.expiresAtMs >= Date.now() + 7 * 86400000 - 60000 && first.expiresAtMs < Date.now() + 8 * 86400000, "تنتهي بعد ٧ أيام");
    same(new Date(first.expiresAtMs + 1).toISOString().slice(11, 19), "21:00:00", "آخر لحظة من يوم الرياض");
    // إسطبلي (العطل 6): إنشاء الدعوة سطر واحد في «سجل العمليات» بلا بريد ولا رابط.
    const inviteWrites = await changes();
    same(inviteWrites.filter((p) => !p.includes("/activities/")), [`invites/${first.id}`]);
    same((await read(inviteWrites.find((p) => p.startsWith(`stables/${A}/activities/`)))).action, "invite.create");
    await refusedUntouched("بصمة دعوة غير موجّهة لا تكفي لقبولها", () => call("inviteAccept","guest1",{token:"addressed-"+first.id}), /الرابط لم يعد صالحًا/);
    same((await call("invitePreview","guest1",{token:"addressed-"+first.id})).valid,false);
    const stored = await read(`invites/${first.id}`);
    same(Object.keys(stored).sort(), ["createdAt", "createdBy", "expiresAt", "label", "ownerRecordId", "role", "stableId", "status"]);
    ok(!JSON.stringify(await snapshot()).includes(first.token), "الرمز نفسه غير محفوظ في أي وثيقة");
    // المعاينة: بلا دخول، لا تكتب شيئاً، ولا تعيد غير اسم الإسطبل وشعاره ونوع الدعوة.
    for (let i = 0; i < 3; i++) same(await call("invitePreview", null, { token: first.token }), { valid: true, stableName: "إسطبل الواحة", role: "owner", logo: dataUrl("image/png", PNG) });
    same(await changes(), [], "المعاينة لا تستهلك الدعوة");
    for (const bad of [undefined, "", "short", first.token.slice(0, -1) + "!", first.id, "x".repeat(43), { token: first.token }])
      same(await call("invitePreview", null, { token: bad }), { valid: false });
    for (const bad of [undefined, "", "short", "x".repeat(43), first.id])
      await refusedUntouched("قبول برمز مرفوض " + JSON.stringify(bad), () => call("inviteAccept", "guest1", { token: bad }), /لم يعد صالحًا/, "failed-precondition");
    await refusedUntouched("قبول بلا دخول", () => call("inviteAccept", null, { token: first.token }), /سجل الدخول/, "unauthenticated");
    // إسطبلي: الدخول بالبريد وكلمة المرور صار مقبولاً بشرط تأكيد البريد (كان الفحص يرفض كل دخول غير Google).
    // المرفوض: كل طريقة أخرى، وكلمة مرور لم يؤكَّد بريدها. والمقبول (كلمة مرور ببريد مؤكَّد) يُفحص في آخر هذا القسم.
    for (const provider of ["anonymous", "phone", "custom", "apple.com"])
      await refusedUntouched("قبول بطريقة دخول غير مقبولة " + provider, () => call("inviteAccept", "guest1", { token: first.token }, { firebase: { sign_in_provider: provider } }), /بحساب بريده مؤكَّد/, "permission-denied");
    await refusedUntouched("قبول بكلمة مرور لم يؤكَّد بريدها", () => call("inviteAccept", "guest1", { token: first.token }, { email_verified: false, firebase: { sign_in_provider: "password" } }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
    // من هو عضو فعلاً (المدير نفسه، موظف، مالك) لا تُستبدل عضويته.
    // إسطبلي (الجولة ٢٥): الرسالة صارت «أنت عضو في إدارة هذا الإسطبل بهذا الحساب؛ هذه الدعوة لحساب آخر» (لا «مدير»). الرفض نفسه لم يتغير.
    await refusedUntouched("المدير الأساسي يقبل دعوة إسطبله", () => call("inviteAccept", "adminA", { token: first.token }), /^أنت عضو في إدارة هذا الإسطبل بهذا الحساب؛ هذه الدعوة لحساب آخر$/);
    for (const uid of ["a_employee", "a_owner"])
      await refusedUntouched(`${uid} عضو قائم يقبل دعوة`, () => call("inviteAccept", uid, { token: first.token }), /عضو في هذا الإسطبل من قبل/);
    // دعوة جديدة لنفس سجل المالك تلغي السابقة.
    const second = await invite("adminA", A, { action: "create", role: "owner", ownerRecordId: "layers-owner-1" });
    same((await changes()).filter((p) => !p.includes("/activities/")), [`invites/${first.id}`, `invites/${second.id}`].sort());
    same((await read(`invites/${first.id}`)).status, "revoked");
    same(await call("invitePreview", null, { token: first.token }), { valid: false });
    await refusedUntouched("قبول دعوة ملغاة", () => call("inviteAccept", "guest1", { token: first.token }), /لم يعد صالحًا/);
    // قبولان متزامنان من حسابين: حساب واحد فقط يرتبط.
    const race = await Promise.allSettled(["racer1", "racer2"].map((uid) => call("inviteAccept", uid, { token: second.token })));
    same(race.filter((r) => r.status === "fulfilled").length, 1, "قبولان متزامنان: واحد فقط");
    const winner = race[0].status === "fulfilled" ? "racer1" : "racer2", loser = winner === "racer1" ? "racer2" : "racer1";
    assert.match(race.find((r) => r.status === "rejected").reason.message, /لم يعد صالحًا|مرتبط بحساب آخر/);
    const joined = await changes();
    same(joined.filter((p) => !p.includes("/activities/")), [`invites/${second.id}`, `stables/${A}/owners/layers-owner-1`, `stables/${A}/users/${winner}`, `users/${winner}/memberships/${A}`].sort());
    const won = await read(`stables/${A}/users/${winner}`);
    same([won.role, won.ownerRecordId, won.membershipApproved, won.disabled, won.primary, won.email, won.approvedBy], ["owner", "layers-owner-1", true, false, undefined, winner + "@example.test", "adminA"]);
    same(await read(`users/${winner}/memberships/${A}`), { stableName: "إسطبل الواحة", role: "owner", disabled: false, primary: false });
    same([(await read(`stables/${A}/owners/layers-owner-1`)).linkedUserId, (await read(`stables/${A}/owners/layers-owner-1`)).displayName], [winner, "خالد الشمري"]);
    same([await exists(`stables/${A}/users/${loser}`), await exists(`users/${loser}/memberships/${A}`)], [false, false]);
    const used = await read(`invites/${second.id}`);
    same([used.status, used.usedBy], ["used", winner]);
    // المنضم يدخل إسطبله فعلاً، ويرى خيل سجله (من نفس مسار التطبيق).
    await call("ensureProfile", winner, { stableId: A });
    // إسطبلي: والعضو نفسه يدخل إسطبله بكلمة المرور أيضاً ما دام بريده مؤكَّداً، ولا يدخله إن لم يؤكَّد.
    await call("ensureProfile", winner, { stableId: A }, { firebase: { sign_in_provider: "password" } });
    await refusedUntouched("عضو بكلمة مرور لم يؤكَّد بريدها", () => call("ensureProfile", winner, { stableId: A }, { email_verified: false, firebase: { sign_in_provider: "password" } }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
    same((await db.collection(`stables/${A}/horses`).where("ownerId", "==", won.ownerRecordId).get()).docs.map((d) => d.data().name), ["فارس"]);
    last = await snapshot();
    // إعادة القبول بالحساب نفسه: نجاح بلا أي تغيير. وأي حساب آخر يُرفض.
    same((await call("inviteAccept", winner, { token: second.token })).joined, false);
    same(await changes(), [], "إعادة القبول لا تكتب شيئاً");
    // إسطبلي (العطل 52، D-131): مالك له خيل نشط لا يتغيّر نوع عضويته، من مالك الإسطبل كذلك.
    await refusedUntouched("مالك له خيل نشط يصير موظفًا", () => call("manageMember", "adminA", { stableId: A, action: "update", id: winner, data: { role: "employee", displayName: "عضو", phoneNumber: "" } }), /خيل نشط في الإسطبل، فلا يتغيّر نوع عضويته/);
    await refusedUntouched("حساب آخر بدعوة مستخدمة", () => call("inviteAccept", "guest1", { token: second.token }), /لم يعد صالحًا/);
    same(await call("invitePreview", null, { token: second.token }), { valid: false });
    await refusedUntouched("دعوة لمالك ارتبط بحساب", () => invite("adminA", A, { action: "create", role: "owner", ownerRecordId: "layers-owner-1" }), /مرتبط بحساب من قبل/);
    // دعوة لسجل مالك ثم يرتبط السجل بحساب آخر قبل قبولها: لا يُستبدل الارتباط.
    const third = await invite("adminA", A, { action: "create", role: "owner", ownerRecordId: "layers-owner-2" });
    await db.doc(`stables/${A}/owners/layers-owner-2`).update({ linkedUserId: "linked" });
    last = await snapshot();
    await refusedUntouched("سجل ارتبط بحساب آخر بعد إصدار الدعوة", () => call("inviteAccept", "guest1", { token: third.token }), /مرتبط بحساب آخر/);
    await db.doc(`stables/${A}/owners/layers-owner-2`).update({ linkedUserId: "" });
    // دعوة منتهية.
    await db.doc(`invites/${third.id}`).update({ expiresAt: Timestamp.fromMillis(Date.now() - 1000) });
    last = await snapshot();
    same(await call("invitePreview", null, { token: third.token }), { valid: false });
    await refusedUntouched("دعوة منتهية", () => call("inviteAccept", "guest1", { token: third.token }), /لم يعد صالحًا/);
    // الإلغاء: من مدير إسطبلها فقط؛ دعوة إسطبل آخر تُعامل كأنها غير موجودة.
    const staffInvite = await invite("adminA", A, { action: "create", role: "employee", label: "  سالم  الموظف " });
    same((await read(`invites/${staffInvite.id}`)).label, "سالم الموظف");
    last = await snapshot();
    await refusedUntouched("مدير «ب» يلغي دعوة «أ» من إسطبله", () => invite("adminB", B, { action: "revoke", inviteId: staffInvite.id }), /الدعوة غير موجودة/);
    await refusedUntouched("مدير «ب» يلغي دعوة «أ» على «أ»", () => invite("adminB", A, { action: "revoke", inviteId: staffInvite.id }), notMember);
    for (const bad of ["", "x", `../${staffInvite.id}`, "g".repeat(64)])
      await refusedUntouched("إلغاء بمعرف مرفوض " + JSON.stringify(bad), () => invite("adminA", A, { action: "revoke", inviteId: bad }), /الدعوة غير موجودة/);
    // دعوة «أ» لا تُدخل أحداً إلى «ب»، ودعوة موظف لا تربط بسجل مالك.
    await call("inviteAccept", "guest2", { token: staffInvite.token });
    same((await changes()).filter((p) => !p.includes("/activities/")), [`invites/${staffInvite.id}`, `stables/${A}/users/guest2`, `users/guest2/memberships/${A}`].sort());
    const employee = await read(`stables/${A}/users/guest2`);
    same([employee.role, employee.ownerRecordId, employee.displayName], ["employee", undefined, "حساب guest2"]);
    same(await exists(`stables/${B}/users/guest2`), false);
    // القائمة: المفتوحة والمقبولة لهذا الإسطبل فقط، بلا رموز.
    // إسطبلي: الوكيل يرتبط بمالك موجود، ويبقى حساب المالك مرتبطًا بسجله.
    const viewerInvite = await invite("adminA", A, { action: "create", role: "viewer", ownerRecordId: "layers-owner-1" });
    const inviteB = await invite("adminB", B, { action: "create", role: "owner" });
    const list = await invite("adminA", A, { action: "list" });
    same(list.open.map((x) => x.id), [viewerInvite.id]);
    same(list.used.map((x) => [x.id, x.usedByName]).sort(), [[deputyInvite.id, "حساب round5-deputy"], [second.id, "حساب " + winner], [staffInvite.id, "حساب guest2"]].sort());
    ok(!JSON.stringify(list).includes(viewerInvite.token) && !JSON.stringify(list).includes(inviteB.id), "القائمة بلا رموز ولا دعوات إسطبل آخر");
    same(Object.keys(list.open[0]).sort(), ["createdAtMs", "expiresAtMs", "id", "label", "ownerRecordId", "role", "state", "usedAtMs", "usedByName"]);
    // عضو معطل أو محذوف أمام دعوة جديدة.
    await call("manageMember", "adminA", { stableId: A, action: "disable", id: "guest2" });
    last = await snapshot();
    // إسطبلي: كلمة واحدة لحالة العضو في كل التطبيق: «موقوف/موقوفة» (D-131).
    await refusedUntouched("عضو معطل يقبل دعوة", () => call("inviteAccept", "guest2", { token: viewerInvite.token }), /عضويتك في هذا الإسطبل موقوفة/);
    await refusedUntouched("عضو موقوف يعيد قبول دعوته القديمة", () => call("inviteAccept", "guest2", { token: staffInvite.token }), /لم يعد صالحًا/);
    await call("manageMember", "adminA", { stableId: A, action: "delete", id: "guest2" });
    last = await snapshot();
    same((await call("inviteAccept", "guest2", { token: viewerInvite.token })).role, "viewer");
    const back = await read(`stables/${A}/users/guest2`);
    same(back.ownerRecordId, "layers-owner-1");
    same((await read(`stables/${A}/owners/layers-owner-1`)).linkedUserId, winner);
    same([back.role, back.deleted, back.disabled, back.membershipApproved], ["viewer", undefined, false, true], "العضو المحذوف ينضم من جديد بدعوة جديدة");
    // دعوة مالك بلا سجل: هويته كمالك حسابه، ولا تُدمج مع سجل قائم لغيره.
    const loose = await invite("adminA", A, { action: "create", role: "owner", label: "مالك جديد" });
    await db.doc(`stables/${A}/owners/guest3`).set({ displayName: "سجل باسم الحساب مرتبط بغيره", linkedUserId: "linked" });
    last = await snapshot();
    await refusedUntouched("سجل بمعرّف الحساب مرتبط بغيره", () => call("inviteAccept", "guest3", { token: loose.token }), /لم يعد صالحًا/);
    await db.doc(`stables/${A}/owners/guest3`).delete();
    await call("inviteAccept", "guest3", { token: loose.token });
    same([(await read(`stables/${A}/users/guest3`)).ownerRecordId, (await read(`stables/${A}/owners/guest3`)).linkedUserId, (await read(`stables/${A}/owners/guest3`)).displayName], ["guest3", "guest3", "حساب guest3"]);
    // حد الدعوات المفتوحة.
    const before = (await invite("adminA", A, { action: "list" })).open.length;
    for (let i = before; i < LAYER_LIMITS.openInvitesPerStable; i++) await invite("adminA", A, { action: "create", role: "viewer", label: "دعوة " + i });
    last = await snapshot();
    await refusedUntouched("فوق حد الدعوات المفتوحة", () => invite("adminA", A, { action: "create", role: "viewer" }), /حد الدعوات المفتوحة/);
    same((await invite("adminB", B, { action: "list" })).open.length, 1, "حد «أ» لا يمس «ب»");
    for (const row of (await invite("adminA", A, { action: "list" })).open) await invite("adminA", A, { action: "revoke", inviteId: row.id });
    same((await invite("adminA", A, { action: "list" })).open, []);
    last = await snapshot();

    // ================= ٥) الصفحة العامة: تجهيز وإرسال واعتماد نسخة محددة =================
    await section("الصفحة العامة (stablePage) واعتماد المشرف");
    const page = (uid, sid, data) => call("stablePage", uid, { stableId: sid, ...data });
    const platform = (uid, data, extra) => call("platformAdmin", uid, data, extra);
    // حساب ببريد المشرف لكن بريده غير موثّق يُرفض قبل أن يُسأل هل هو مشرف.
    // إسطبلي: نص الرفض صار «أكّد بريدك الإلكتروني أولًا» (كان «حساب Google موثّق») بعد قبول البريد وكلمة المرور.
    const notAdmin = (uid) => (uid === "fake-boss" ? /أكّد بريدك الإلكتروني أولًا/ : /لإدارة المنصة فقط/);
    for (const action of ["get", "save", "submit", "withdraw", "withdrawContact"]) {
      for (const uid of ["a_employee", "a_owner"]) await refusedUntouched(`${uid} ${action} الصفحة`, () => page(uid, A, { action }), /لمالك الإسطبل فقط/, "failed-precondition");
      for (const uid of ["adminB", "outsider", "boss"]) await refusedUntouched(`${uid} ${action} صفحة «أ»`, () => page(uid, A, { action }), notMember, "failed-precondition");
    }
    await refusedUntouched("بلا دخول", () => call("stablePage", null, { stableId: A, action: "get" }), /سجل الدخول/, "unauthenticated");
    for (const website of ["http://example.org", "javascript:alert(1)", "example.org", "https://user:pw@example.org"])
      await refusedUntouched("رابط موقع مرفوض " + website, () => page("adminA", A, { action: "save", website }), /رابط الموقع/, "invalid-argument");
    await refusedUntouched("وصف طويل", () => page("adminA", A, { action: "save", description: "و".repeat(401) }), /وصف الإسطبل طويل/, "invalid-argument");
    await refusedUntouched("إرسال بلا وصف", () => page("adminA", A, { action: "submit" }), /وصفًا قصيرًا/);
    await page("adminA", A, { action: "save", description: "  إيواء ودروس ركوب  ", publishWhatsapp: false, website: "https://example.org/waha" });
    same(await changes(), [`stables/${A}/page/state`], "الحفظ يغيّر مسودة الصفحة فقط");
    same(await exists(`publicStables/${A}`), false, "الحفظ لا ينشر شيئاً");
    await image("adminA", A, "cover", dataUrl("image/jpeg", JPEG));
    // خدمة حجز ليراها الناس في الصفحة.
    const ride = { kind: "booking", name: "ركوب الخيل", description: "جلسة", duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "21:00",
      capacity: 3, visitorPrice: 150, ownerFree: false, ownerPrice: 100, policy: { freeHours: 12, noShow: "percent", percent: 50 } };
    await operate("adminA", A, "service.save", "layers-ride", { data: ride });
    await operate("adminA", A, "service.save", "layers-walker", { data: { kind: "horse", name: "التمشية", billing: "per_use", unit: "session", price: 50 } });
    // إسطبلي (D-128): النشر مباشر؛ والمراجعة بقيت لصفحة أخفاها مدير المنصة. نبدأ بإخفائها فيُفحص مسار المراجعة كاملًا كما كان.
    await platform("boss", { action: "hide", stableId: A, reason: "تجهيز فحص المراجعة" });
    last = await snapshot();
    const v1 = await page("adminA", A, { action: "submit" });
    same([v1.version, v1.published], [1, false]);
    same((await changes()).filter((p) => !p.includes("/activities/")), [`platformInbox/page_${A}_1`, `platformReviews/${A}`, `platformReviews/${A}/images/cover`, `platformReviews/${A}/images/logo`, `stables/${A}`, `stables/${A}/page/state`].sort());
    const review1 = await read(`platformReviews/${A}`);
    // إسطبلي (الجولة ٩): النسخة تحمل حالة الاستقبال وتاريخها وسعر الإيواء المنشور (فارغة هنا)، وواتساب يبقى فارغًا دون اختيار صريح.
    same(review1.content, { name: "إسطبل الواحة", city: "الرياض", district: "العمارية", description: "إيواء ودروس ركوب", whatsapp: "", website: "https://example.org/waha", logo: true, cover: true,
      reception: "", receptionDate: "", boardingPrice: null },
      "رقم واتساب لا يدخل النسخة إلا باختيار صريح");
    same([(await read(`stables/${A}`)).page, await exists(`publicStables/${A}`)], [{ state: "hidden", pending: true }, false], "صفحة أخفاها مدير المنصة لا تعود دون موافقته");
    // غير المشرف لا يعتمد، ولا مدير الإسطبل نفسه.
    for (const uid of ["adminA", "adminB", "a_employee", "outsider", "fake-boss"])
      await refusedUntouched(`${uid} يعتمد الصفحة`, () => platform(uid, { action: "decide", stableId: A, version: 1, approve: true }, uid === "fake-boss" ? { email_verified: false } : {}), notAdmin(uid), "permission-denied");
    // أثناء المراجعة يغيّر المدير الاسم والوصف والشعار (بلا إرسال): الاعتماد ينشر ما رُوجع بالذات.
    await operate("adminA", A, "settings.save", "layers-settings-5", { data: { stableName: "اسم لم يُراجع", city: "أبها", district: "حي لم يُراجع", whatsapp: "0559999999" } });
    await page("adminA", A, { action: "save", description: "وصف لم يُراجع", publishWhatsapp: true, website: "https://example.org/other" });
    await image("adminA", A, "logo", dataUrl("image/jpeg", JPEG));
    last = await snapshot();
    await refusedUntouched("اعتماد برقم نسخة آخر", () => platform("boss", { action: "decide", stableId: A, version: 2, approve: true }), /تغيّر هذا الطلب/);
    await refusedUntouched("رفض بلا سبب", () => platform("boss", { action: "decide", stableId: A, version: 1, approve: false, reason: " " }), /سبب الرفض/, "invalid-argument");
    const shownReview = await platform("boss", { action: "review", stableId: A });
    same([shownReview.version, shownReview.content.name, shownReview.live, shownReview.logo, shownReview.cover], [1, "إسطبل الواحة", null, dataUrl("image/png", PNG), dataUrl("image/jpeg", JPEG)]);
    await platform("boss", { action: "decide", stableId: A, version: 1, approve: true });
    const live1 = await read(`publicStables/${A}`);
    same(Object.keys(live1).sort(), [...PUBLIC_STABLE_KEYS].sort(), "النسخة العامة بحقولها المسموحة فقط");
    same([live1.name, live1.city, live1.district, live1.description, live1.whatsapp, live1.website, live1.version, live1.logo, live1.cover],
      ["إسطبل الواحة", "الرياض", "العمارية", "إيواء ودروس ركوب", "", "https://example.org/waha", 1, 1, 1], "نُشرت النسخة التي رُوجعت لا ما عُدّل بعدها");
    same(live1.services, [{ name: "ركوب الخيل", duration: 60, visitorPrice: 150 }], "خدمات الحجز فقط، باسمها ومدتها وسعر الزائر");
    same([Buffer.from((await read(`publicStables/${A}/images/logo`)).data).equals(PNG), Buffer.from((await read(`publicStables/${A}/images/cover`)).data).equals(JPEG)], [true, true], "الشعار المنشور هو شعار النسخة المراجعة");
    same([await exists(`platformReviews/${A}`), await exists(`platformReviews/${A}/images/logo`), (await read(`stables/${A}`)).page], [false, false, { state: "published", pending: false }]);
    const statePage = await read(`stables/${A}/page/state`);
    same([statePage.live, statePage.request, statePage.hidden], [{ version: 1 }, null, null]);
    last = await snapshot();
    await refusedUntouched("اعتماد مكرر", () => platform("boss", { action: "decide", stableId: A, version: 1, approve: true }), /تغيّر هذا الطلب/);
    // دليل الخدمات يتبعه المنشور: خدمة حجز جديدة تظهر، وخدمة الخيل وأسعار الملاك لا تظهر أبداً.
    await operate("adminA", A, "service.save", "layers-visit", { data: { ...ride, name: "زيارة الإسطبل", duration: 30, visitorPrice: 0 } });
    // إسطبلي (D-128، P-077): خدمة جديدة في الصفحة المنشورة نص يراه الناس، فيصل مدير المنصة حدث واحد؛ وتغيير سعرها وحده بلا حدث.
    same((await changes()).filter((p) => !p.startsWith(`stables/${A}/`)), [`platformInbox/page_${A}_2`, `publicStables/${A}`]);
    same([(await read(`platformInbox/page_${A}_2`)).change, (await read(`publicStables/${A}`)).version], ["edit", 2]);
    await operate("adminA", A, "service.save", "layers-visit-price", { id: "layers-visit", data: { ...ride, name: "زيارة الإسطبل", duration: 30, visitorPrice: 20 } });
    same((await changes()).filter((p) => !p.startsWith(`stables/${A}/`)), [`publicStables/${A}`], "السعر وحده بلا إشعار");
    await operate("adminA", A, "service.save", "layers-visit-price-back", { id: "layers-visit", data: { ...ride, name: "زيارة الإسطبل", duration: 30, visitorPrice: 0 } });
    await changes();
    same((await read(`publicStables/${A}`)).services, [{ name: "ركوب الخيل", duration: 60, visitorPrice: 150 }, { name: "زيارة الإسطبل", duration: 30, visitorPrice: 0 }]);
    await operate("adminA", A, "service.save", "layers-walker-2", { id: "layers-walker", data: { kind: "horse", name: "التمشية", billing: "per_use", unit: "session", price: 70 } });
    same((await changes()).filter((p) => !p.startsWith(`stables/${A}/`)), [], "خدمة الخيل لا تغيّر المنشور");
    // إسطبل غير منشور: حفظ خدماته لا ينشئ له نسخة عامة.
    await operate("adminB", B, "service.save", "layers-ride-b", { data: ride });
    same(await exists(`publicStables/${B}`), false);
    last = await snapshot();
    // إسطبلي (D-128، P-067): بعد زوال الإخفاء النشر مباشر: النسخة وصورها وحدث وارد مدير المنصة معًا، بلا طلب مراجعة.
    const direct = await page("adminA", A, { action: "submit" });
    same([direct.version, direct.published], [3, true]);
    const directWrites = await changes();
    ok([`platformInbox/page_${A}_3`, `publicStables/${A}`, `publicStables/${A}/images/logo`, `stables/${A}/page/state`].every((p) => directWrites.includes(p)) && !directWrites.some((p) => p.startsWith("platformReviews/")), directWrites.join(" "));
    const live2 = await read(`publicStables/${A}`), event2 = await read(`platformInbox/page_${A}_3`);
    same([live2.name, live2.city, live2.whatsapp, live2.description, live2.version, live2.logo], ["اسم لم يُراجع", "أبها", "966559999999", "وصف لم يُراجع", 3, 3]);
    same(Object.keys(live2).sort(), [...PUBLIC_STABLE_KEYS].sort());
    same([event2.published, event2.change, event2.read], [true, "edit", false]);
    // بيانات الإسطبل (من الموظف) تنتقل للمنشور ومعها حدث؛ ثم تُعاد كما كانت.
    await operate("a_employee", A, "settings.save", "layers-settings-live-1", { data: { stableName: "اسم من الموظف", city: "أبها", district: "حي لم يُراجع", whatsapp: "0558888888" } });
    same([(await read(`publicStables/${A}`)).name, (await read(`publicStables/${A}`)).whatsapp, (await read(`platformInbox/page_${A}_4`)).change], ["اسم من الموظف", "966558888888", "edit"]);
    await operate("adminA", A, "settings.save", "layers-settings-live-2", { data: { stableName: "اسم لم يُراجع", city: "أبها", district: "حي لم يُراجع", whatsapp: "0559999999" } });
    // إخفاء ثانٍ: ما يُرسل بعده طلب، والمنشور غائب حتى الموافقة.
    await platform("boss", { action: "hide", stableId: A, reason: "وصف يحتاج مراجعة" });
    await page("adminA", A, { action: "save", description: "وصف لم يُراجع", publishWhatsapp: true, website: "https://example.org/other" });
    last = await snapshot();
    const v2 = await page("adminA", A, { action: "submit" });
    same([v2.version, v2.published], [6, false]);
    const review2 = await read(`platformReviews/${A}`);
    same([review2.version, review2.content.name, review2.content.city, review2.content.whatsapp, review2.content.description], [6, "اسم لم يُراجع", "أبها", "966559999999", "وصف لم يُراجع"]);
    same([await exists(`publicStables/${A}`), await exists(`publicStables/${A}/images/logo`), (await read(`stables/${A}`)).page], [false, false, { state: "hidden", pending: true }]);
    last = await snapshot();
    await refusedUntouched("اعتماد النسخة القديمة بعد إرسال جديدة", () => platform("boss", { action: "decide", stableId: A, version: 1, approve: true }), /تغيّر هذا الطلب/);
    same((await platform("boss", { action: "review", stableId: A })).live, null);
    await platform("boss", { action: "decide", stableId: A, version: 6, approve: false, reason: "الوصف يحتاج توضيحًا" });
    same([(await read(`stables/${A}/page/state`)).request, (await read(`stables/${A}/page/state`)).hidden.by, await exists(`platformReviews/${A}`)],
      [{ version: 6, status: "rejected", reason: "الوصف يحتاج توضيحًا" }, "platform", false], "الرفض يصل بسببه والصفحة باقية مخفية");
    // إسطبلي (D-127): الموافقة والرفض (بسببه) يصلان صندوق كل مالك ونائب في الإسطبل نفسه وحده، لا الموظف ولا غيره.
    for (const [version, kind] of [[1, "page_approved"], [6, "page_rejected"]]) {
      const sent = await db.collectionGroup("staffAlerts").where("kind", "==", kind).get();
      const admins = (await db.collection(`stables/${A}/users`).where("role", "==", "admin").get()).docs.filter((d) => !d.data().disabled && !d.data().deleted && d.data().membershipApproved === true);
      same(sent.docs.map((d) => d.ref.path).sort(), admins.map((d) => `stables/${A}/users/${d.id}/staffAlerts/page_review_${version}`).sort());
      if (version === 6) same(sent.docs.every((d) => d.data().reason === "الوصف يحتاج توضيحًا" && d.data().texts.ar.body.includes("الوصف يحتاج توضيحًا")), true);
    }
    // إرسال آخر واعتماده: ينشر النسخة ٧ بشعارها ورقمها، ويعود النشر مباشرًا بعدها.
    same((await page("adminA", A, { action: "submit" })).published, false, "الرفض لا يفتح النشر المباشر لصفحة مخفية");
    await platform("boss", { action: "decide", stableId: A, version: 7, approve: true });
    const live3 = await read(`publicStables/${A}`);
    same([live3.name, live3.city, live3.whatsapp, live3.version, live3.logo], ["اسم لم يُراجع", "أبها", "966559999999", 7, 7]);
    same(Buffer.from((await read(`publicStables/${A}/images/logo`)).data).equals(JPEG), true);
    same(Object.keys(live3).sort(), [...PUBLIC_STABLE_KEYS].sort());
    // سحب رقم التواصل فوري، ويلغي طلباً معلّقاً (من قبل النشر المباشر) كي لا يعود الرقم باعتماد قديم.
    // إسطبلي: نسخة مطابقة للمنشورة لا تُنشر من جديد.
    const legacyRequest = async (version) => {
      await db.doc(`platformReviews/${A}`).set({ stableId: A, version, content: { ...review1.content, description: "نسخة معلّقة قديمة" }, submittedAt: new Date() });
      for (const kind of ["logo", "cover"]) await db.doc(`platformReviews/${A}/images/${kind}`).set({ contentType: "image/png", data: PNG, version });
      await db.doc(`stables/${A}/page/state`).set({ request: { version, status: "pending" } }, { merge: true });
    };
    last = await snapshot();
    await refusedUntouched("إرسال نسخة مطابقة للمنشورة", () => page("adminA", A, { action: "submit" }), /مطابقة لهذه النسخة/);
    const before3 = (await read(`stables/${A}/page/state`)).options;
    await page("adminA", A, { action: "save", description: before3.description + " ومسبح", publishWhatsapp: before3.publishWhatsapp, website: before3.website });
    same((await page("adminA", A, { action: "submit" })).published, true);
    await legacyRequest(40);
    last = await snapshot();
    await page("adminA", A, { action: "withdrawContact" });
    const afterContact = await read(`stables/${A}/page/state`);
    same([(await read(`publicStables/${A}`)).whatsapp, afterContact.options.publishWhatsapp, afterContact.request.status, await exists(`platformReviews/${A}`)], ["", false, "withdrawn", false]);
    last = await snapshot();
    await refusedUntouched("اعتماد طلب سُحب", () => platform("boss", { action: "decide", stableId: A, version: 40, approve: true }), /تغيّر هذا الطلب/);
    // سحب الصفحة فوري، ومعه الطلب المعلّق القديم.
    await legacyRequest(41);
    await page("adminA", A, { action: "withdraw" });
    const afterWithdraw = await read(`stables/${A}/page/state`);
    same([await exists(`publicStables/${A}`), await exists(`publicStables/${A}/images/logo`), await exists(`publicStables/${A}/images/cover`), await exists(`platformReviews/${A}`), afterWithdraw.live, afterWithdraw.request.status, afterWithdraw.hidden.by],
      [false, false, false, false, null, "withdrawn", "manager"]);
    same((await read(`stables/${A}`)).page, { state: "hidden", pending: false });
    last = await snapshot();
    await refusedUntouched("اعتماد صفحة سُحبت", () => platform("boss", { action: "decide", stableId: A, version: 41, approve: true }), /تغيّر هذا الطلب/);
    // صفحة سحبها مالكها يعيدها هو مباشرة. تُنشر من جديد لبقية الفحوص، ويُنشر «ب» أيضاً.
    await page("adminA", A, { action: "save", description: "إيواء ودروس ركوب", publishWhatsapp: true, website: "" });
    const v6 = await page("adminA", A, { action: "submit" });
    same(v6.published, true);
    await page("adminB", B, { action: "save", description: "مربط خيل عربية" });
    await page("adminB", B, { action: "submit" });
    last = await snapshot();
    await refusedUntouched("اعتماد «ب» برقم نسخة «أ»", () => platform("boss", { action: "decide", stableId: B, version: v6.version, approve: true }), /تغيّر هذا الطلب/);
    same([(await read(`publicStables/${B}`)).name, (await read(`publicStables/${B}`)).logo, await exists(`publicStables/${B}/images/logo`)], ["مربط الصافنات", 0, false]);
    const info = await page("adminA", A, { action: "get" });
    same([info.page.live.version, info.stable.name, info.stable.suspended, info.cover], [v6.version, "اسم لم يُراجع", false, dataUrl("image/jpeg", JPEG)]);
    last = await snapshot();

    // معرّف إسطبل ملتوٍ أو ناقص يُرفض قبل أي قراءة، في كل وظائف الطبقات المربوطة بإسطبل.
    for (const stableId of [`${A}/../${B}`, `${B}/users`, "../" + B, B + " ", "", "short", undefined, null, 12345678, { id: B }, [B], "x".repeat(65)])
      for (const [name, data] of [["stableImage", { kind: "logo", image: dataUrl("image/png", PNG) }], ["stableInvites", { action: "create", role: "owner" }],
        ["stablePage", { action: "submit" }], ["platformAdmin", { action: "suspend", reason: "مخالفة" }]])
        await refusedUntouched(`${name} بمعرف إسطبل مرفوض ${JSON.stringify(stableId)}`, () => call(name, name === "platformAdmin" ? "boss" : "adminA", { ...data, stableId }), /معرف الإسطبل/, "invalid-argument");

    // ================= ٦) الانضمام كزائر، الحجز، طلب الإيواء، والترقية لمالك =================
    await section("الزائر: الانضمام والحجز وطلب الإيواء والترقية");
    const C = (await call("createStable", "outsider", { requestId: "layers-stable-c", name: "إسطبل غير منشور", city: "تبوك" })).stableId;
    last = await snapshot();
    const join = (uid, stableId) => call("joinAsVisitor", uid, { stableId });
    await refusedUntouched("بلا دخول", () => call("joinAsVisitor", null, { stableId: A }), /سجل الدخول/, "unauthenticated");
    const hidden = await refusedUntouched("إسطبل غير منشور", () => join("guest1", C), /غير متاح للزيارة/, "failed-precondition");
    const none = await refusedUntouched("إسطبل غير موجود", () => join("guest1", "st0000000000000000000000ff"), /غير متاح للزيارة/, "failed-precondition");
    same([hidden.code, hidden.message], [none.code, none.message], "الرد لا يكشف وجود إسطبل غير منشور");
    for (const stableId of [undefined, "", "short", `${A}/users`, { id: A }])
      await refusedUntouched("معرف إسطبل مرفوض " + JSON.stringify(stableId), () => join("guest1", stableId), /معرف الإسطبل/, "invalid-argument");
    // طلبان متزامنان من الحساب نفسه: عضوية واحدة.
    const twice = await Promise.all([join("guest1", A), join("guest1", A)]);
    same(twice.map((r) => r.role), ["visitor", "visitor"]);
    // إسطبلي: الانضمام يُسجَّل أيضاً في «سجل العمليات» (نشاط واحد ولو تزامن الطلبان).
    const joinedPaths = await changes();
    same(joinedPaths.filter((p) => !p.includes("/activities/")), [`stables/${A}/users/guest1`, `users/guest1/memberships/${A}`]);
    same(joinedPaths.filter((p) => p.includes("/activities/")).length, 1);
    same((await read(joinedPaths.find((p) => p.includes("/activities/")))).action, "member.visit");
    const guest = await read(`stables/${A}/users/guest1`);
    same([guest.role, guest.membershipApproved, guest.disabled, guest.primary, guest.ownerRecordId, guest.email, guest.joinedBy], ["visitor", true, false, undefined, undefined, "guest1@example.test", "public"]);
    same(await read(`users/guest1/memberships/${A}`), { stableName: "اسم لم يُراجع", role: "visitor", disabled: false, primary: false });
    same((await join("guest1", A)).joined, false);
    same(await changes(), [], "الانضمام مرة ثانية لا يكتب شيئاً");
    // من له عضوية أخرى (مدير، موظف، مالك) لا تُستبدل: يُعاد له ما هو عليه.
    for (const [uid, role] of [["adminA", "admin"], ["a_employee", "employee"], ["a_owner", "owner"]]) same((await join(uid, A)).role, role);
    same(await changes(), [], "الانضمام لا يغيّر عضوية قائمة");
    // الزائر عضو في «أ» فقط: لا يدخل «ب» ولا يقرأ منه شيئاً عبر الخادم.
    await refusedUntouched("زائر «أ» على «ب»", () => call("ensureProfile", "guest1", { stableId: B }), notMember);
    // حد عشرة إسطبلات كزائر (الفهرس يكتبه الخادم؛ نملؤه هنا لنبلغ الحد).
    for (let i = 0; i < LAYER_LIMITS.visitorJoinsPerAccount; i++) await db.doc(`users/limit/memberships/stfill${String(i).padStart(4, "0")}`).set({ stableName: "إسطبل " + i, role: "visitor", disabled: false, primary: false });
    last = await snapshot();
    await refusedUntouched("الإسطبل الحادي عشر كزائر", () => join("limit", A), /عشرة إسطبلات كزائر/);
    await db.doc("users/limit/memberships/stfill0000").update({ role: "owner" }); // عضويات غير الزائر لا تُحسب
    last = await snapshot();
    same((await join("limit", A)).joined, true);
    last = await snapshot();
    await refusedUntouched("فوق الحد من جديد", () => join("limit", B), /عشرة إسطبلات كزائر/);
    // موقوف أو مُزال: لا ينضم بنفسه من جديد.
    await call("manageMember", "adminA", { stableId: A, action: "disable", id: "limit" });
    last = await snapshot();
    await refusedUntouched("زائر معطل", () => join("limit", A), /موقوفة/);
    await call("manageMember", "adminA", { stableId: A, action: "delete", id: "limit" });
    last = await snapshot();
    await refusedUntouched("زائر أُزيل", () => join("limit", A), /أُزيل حسابك/);
    // إسطبلي: «مغادرة الإسطبل»: الزائر يغادر بنفسه فيخرج من قائمة إسطبلاته ويتحرر مكانه في حد العشرة، ويعود إن شاء.
    await join("leaver", A);
    // إسطبلي (س6): وعليه رسوم غير مسددة أو له حجز قادم لا يغادر، ولا يُكتب شيء.
    const leaverAccount = db.doc(`stables/${A}/visitorAccounts/leaver`), leaverVisit = db.doc(`stables/${A}/bookings/layers-leaver-visit`);
    await leaverAccount.set({ visitorId: "leaver", displayName: "زائر", charges: [{ id: "c1", kind: "no_show", amount: 75.65, date: "2026-01-02" }], payments: [] });
    last = await snapshot();
    await refusedUntouched("زائر عليه رسوم يغادر", () => call("manageMember", "leaver", { stableId: A, action: "leave" }), /رسوم غير مسددة/);
    await leaverAccount.delete();
    await leaverVisit.set({ who: "visitor", visitorId: "leaver", status: "pending", date: "2999-01-01", time: "10:00" });
    last = await snapshot();
    await refusedUntouched("زائر له حجز قادم يغادر", () => call("manageMember", "leaver", { stableId: A, action: "leave" }), /حجز قادم/);
    await leaverVisit.delete();
    last = await snapshot();
    await call("manageMember", "leaver", { stableId: A, action: "leave" });
    const left = await changes();
    same(left.filter((p) => !p.includes("/activities/")), [`stables/${A}/users/leaver`, `users/leaver/memberships/${A}`]);
    same([(await read(`stables/${A}/users/leaver`)).deleted, await exists(`users/leaver/memberships/${A}`)], [true, false]);
    await refusedUntouched("بعد المغادرة لا يقرأ ولا يعمل", () => call("ensureProfile", "leaver", { stableId: A }), /غادرت هذا الإسطبل/);
    same((await join("leaver", A)).joined, true, "يعود زائراً بنفسه");
    last = await snapshot();
    await refusedUntouched("مالك الإسطبل لا يغادر", () => call("manageMember", "adminA", { stableId: A, action: "leave" }), /مالك الإسطبل/);
    await refusedUntouched("مغادرة إسطبل ليس عضواً فيه", () => call("manageMember", "leaver", { stableId: B, action: "leave" }), notMember);
    // الزائر يحجز زيارة بنظام الحجز القائم.
    await call("ensureProfile", "guest1", { stableId: A });
    // إسطبلي (س5): دخول الزائر ينشئ نسخه من الخدمات بلا سعر مالك الخيل ولا تاريخ الأسعار.
    const visitorCopies = (await db.collection(`stables/${A}/visitorServices`).get()).docs.map((d) => d.data());
    ok(visitorCopies.length > 0 && visitorCopies.every((x) => !("ownerPrice" in x) && !("priceHistory" in x)), "نسخ الزائر من الخدمات");
    last = await snapshot();
    const services = (await db.collection(`stables/${A}/services`).get()).docs.map((d) => ({ ...d.data(), id: d.id }));
    const svc = services.find((x) => x.id === "layers-ride"), price = bookingPrice(svc, "visitor");
    await operate("guest1", A, "booking.create", "layers-booking-1", { data: { serviceId: svc.id, date: day(3), time: "17:00", acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, "visitor").text } });
    const booking = (await db.collection(`stables/${A}/bookings`).where("visitorId", "==", "guest1").get()).docs[0].data();
    same([booking.who, booking.visitorId, booking.status, booking.serviceId], ["visitor", "guest1", "pending", "layers-ride"]);
    last = await snapshot();
    // طلب الإيواء: ثلاثة طلبات مفتوحة على الأكثر، ثم عرض المدير، ثم موافقة الزائر فيصير مالكاً.
    const req = (uid, n) => operate(uid, A, "request.create", `layers-request-${uid}-${n}`, { data: { horseName: "مهرة " + n, age: "4", requestType: "boarding", notes: "" } });
    for (const n of [1, 2, 3]) await req("guest1", n);
    last = await snapshot();
    await refusedUntouched("طلب رابع مفتوح", () => req("guest1", 4), /ثلاثة طلبات مفتوحة/);
    await refusedUntouched("طلب إيواء في «ب» بلا عضوية", () => operate("guest1", B, "request.create", "layers-request-b", { data: { horseName: "x", age: "1", requestType: "boarding" } }), notMember);
    const requestId = "layers-request-guest1-1";
    same([(await read(`stables/${A}/registrationRequests/${requestId}`)).ownerId, (await read(`stables/${A}/registrationRequests/${requestId}`)).status], ["guest1", "pending"]);
    await refusedUntouched("موافقة قبل عرض المدير", () => operate("guest1", A, "request.accept", "layers-accept-0", { id: requestId }), /ليس بانتظار موافقتك/);
    // إسطبلي: طلب كُتب بحالة «بانتظار موافقتك» دون مراجعة الإدارة عبر الخادم (كان ممكناً بالكتابة المباشرة) لا يُقبل،
    // ولا بنوع غير الإيواء أو برسوم سالبة أو كسرية، ويبقى الزائر زائراً.
    const forged = { ownerId: "guest1", ownerName: "x", horseName: "مزوّر", status: "awaiting_owner_approval", requestType: "boarding", boardingFee: 0, createdAt: Timestamp.now(), updatedAt: Timestamp.now() };
    const forgeries = {
      "layers-forged-noreview": forged,
      "layers-forged-private": { ...forged, requestType: "private", reviewedBy: "adminA", reviewedAt: new Date().toISOString() },
      "layers-forged-negative": { ...forged, boardingFee: -99999, reviewedBy: "adminA", reviewedAt: new Date().toISOString() },
      "layers-forged-fraction": { ...forged, boardingFee: 10.555, reviewedBy: "adminA", reviewedAt: new Date().toISOString() },
      "layers-forged-text": { ...forged, boardingFee: "100", reviewedBy: "adminA", reviewedAt: new Date().toISOString() },
    };
    for (const [id, data] of Object.entries(forgeries)) await db.doc(`stables/${A}/registrationRequests/${id}`).set(data);
    last = await snapshot();
    for (const [id, pattern] of [["layers-forged-noreview", /لم تراجعه/], ["layers-forged-private", /نوع الطلب/], ["layers-forged-negative", /رسوم الطلب/], ["layers-forged-fraction", /رسوم الطلب/], ["layers-forged-text", /رسوم الطلب/]])
      await refusedUntouched("قبول طلب مزوّر " + id, () => operate("guest1", A, "request.accept", "accept-" + id, { id, data: { expectedOffer: 1, expectedDay: day(0) } }), pattern);
    same((await read(`stables/${A}/users/guest1`)).role, "visitor", "الطلب المزوّر لا يرقّي الزائر");
    for (const id of Object.keys(forgeries)) await db.doc(`stables/${A}/registrationRequests/${id}`).delete();
    last = await snapshot();
    // إسطبلي: العرض بلا رسوم مكتوبة يُرفض (كان الحقل الفارغ عرضاً بصفر).
    for (const boardingFee of ["", null, undefined, -1, "abc"])
      await refusedUntouched("عرض برسوم " + JSON.stringify(boardingFee), () => operate("adminA", A, "request.review", "layers-review-bad-" + String(boardingFee).length, { id: requestId, data: { status: "awaiting_owner_approval", boardingFee } }), /رسوم الإيواء/);
    await operate("adminA", A, "request.review", "layers-review-1", { id: requestId, data: { status: "awaiting_owner_approval", boardingFee: 1400 } });
    const reviewed = await read(`stables/${A}/registrationRequests/${requestId}`);
    same([reviewed.reviewedBy, typeof reviewed.reviewedAt], ["adminA", "string"], "ختم المراجعة من الخادم");
    await join("guest2", B); // زائر في إسطبل آخر
    // إسطبلي: تعديل عضوية الوكيل ثم تحويله إلى زائر لا يغيّر حساب المالك.
    await call("manageMember", "adminA", { stableId:A, action:"update", id:"guest2", data:{role:"viewer",displayName:"وكيل المالك",phoneNumber:"0550000002"} });
    await call("manageMember", "adminA", { stableId: A, action: "update", id: "guest2", data: { role: "visitor", displayName: "زائر ثانٍ", phoneNumber: "0550000002" } });
    last = await snapshot();
    same((await read(`stables/${A}/owners/layers-owner-1`)).linkedUserId,winner);
    same((await read(`stables/${A}/users/guest2`)).ownerRecordId,undefined);
    await refusedUntouched("زائر آخر يوافق على طلب غيره", () => operate("guest2", A, "request.accept", "layers-accept-x", { id: requestId }), /طلبك فقط/);
    await refusedUntouched("الموافقة على طلب «أ» من داخل «ب»", () => operate("guest2", B, "request.accept", "layers-accept-y", { id: requestId }), /غير موجود/);
    same((await read(`stables/${A}/users/guest1`)).role, "visitor", "لا ترقية قبل الموافقة");
    await operate("guest1", A, "request.accept", "layers-accept-1", { id: requestId, data: { expectedOffer: 1, expectedDay: day(0) } });
    const promoted = await changes();
    same(promoted.filter((p) => !p.startsWith(`stables/${A}/`)), [`users/guest1/memberships/${A}`], "خارج الإسطبل يتغير فهرس عضويته فقط");
    // إسطبلي: الزائر المقبول له سجل مالك باسمه (يظهر في «سجل الملاك» بخيله وتحصيله) ومربوط بحسابه.
    const ownerRecord = await read(`stables/${A}/owners/guest1`);
    same([ownerRecord.linkedUserId, ownerRecord.email, typeof ownerRecord.displayName, (await read(`stables/${A}/users/guest1`)).ownerRecordId], ["guest1", "guest1@example.test", "string", "guest1"]);
    same([(await read(`stables/${A}/users/guest1`)).role, (await read(`stables/${A}/users/guest1`)).membershipApproved, (await read(`stables/${A}/users/guest1`)).primary], ["owner", true, undefined]);
    same(await read(`users/guest1/memberships/${A}`), { stableName: "اسم لم يُراجع", role: "owner", disabled: false, primary: false });
    const boarded = await read(`stables/${A}/horses/request_${requestId}`);
    same([boarded.name, boarded.ownerId, boarded.boardingFee], ["مهرة 1", "guest1", 1400]);
    same([(await read(`stables/${A}/users/guest2`)).role, (await read(`stables/${B}/users/guest2`)).role, (await read(`stables/${A}/users/a_employee`)).role], ["visitor", "visitor", "employee"], "لا أحد غيره تغيّرت صفته");
    await call("ensureProfile", "guest1", { stableId: A });
    // بصفته مالكاً: إعادة نفس الطلب لا تكرر شيئاً، ويطلب خيلاً أخرى بلا حد الزائر.
    await operate("guest1", A, "request.accept", "layers-accept-1", { id: requestId, data: { expectedOffer: 1, expectedDay: day(0) } });
    same(await changes(), [], "إعادة نفس الموافقة لا تكتب شيئاً");
    for (const n of [5, 6]) await req("guest1", n);
    last = await snapshot();
    // إسطبلي: بعد الترقية يبقى يدير زيارته التي حجزها كزائر (تغيير الموعد ثم الإلغاء)، ولا يديرها غيره ولا تُمس من إسطبل آخر.
    const visitPath = `stables/${A}/bookings/layers-booking-1`, visitOnly = (paths) => paths.every((p) => /^stables\/[^/]+\/(bookings|bookingSlots|activities)\//.test(p) && p.startsWith(`stables/${A}/`));
    await refusedUntouched("زائر آخر يلغي زيارة من صار مالكاً", () => operate("guest2", A, "booking.cancel", "layers-visit-x1", { id: "layers-booking-1", data: { expectedFee: 0 } }), /حجوزاتك فقط/);
    await refusedUntouched("زائر آخر يغيّر موعدها", () => operate("guest2", A, "booking.move", "layers-visit-x2", { id: "layers-booking-1", data: { date: day(4), time: "18:00" } }), /حجوزاتك فقط/);
    await refusedUntouched("إلغاؤها من داخل إسطبل آخر", () => operate("guest2", B, "booking.cancel", "layers-visit-x3", { id: "layers-booking-1", data: { expectedFee: 0 } }), /غير موجود/);
    await operate("guest1", A, "booking.move", "layers-visit-move", { id: "layers-booking-1", data: { date: day(4), time: "18:00" } });
    const movedVisit = await read(visitPath);
    same([movedVisit.who, movedVisit.visitorId, movedVisit.date, movedVisit.time, movedVisit.status], ["visitor", "guest1", day(4), "18:00", "pending"], "المالك المُرقّى غيّر موعد زيارته السابقة");
    const moveWrites = await changes();
    ok(moveWrites.includes(visitPath) && visitOnly(moveWrites), "تغيير الموعد كتب الحجز وعداداته وإيصاله فقط: " + moveWrites.join(" "));
    await operate("guest1", A, "booking.cancel", "layers-visit-cancel", { id: "layers-booking-1", data: { expectedFee: 0 } });
    const cancelledVisit = await read(visitPath);
    same([cancelledVisit.status, cancelledVisit.cancelledByStaff, cancelledVisit.visitorId, (await read(`stables/${A}/users/guest1`)).role], ["cancelled", false, "guest1", "owner"], "وألغاها بصفته مالكاً");
    same(Number((await read(`stables/${A}/bookingSlots/layers-ride_${day(4)}`)).counts["18:00"]), 0, "المكان رجع متاحاً");
    const cancelWrites = await changes();
    ok(cancelWrites.includes(visitPath) && visitOnly(cancelWrites), "الإلغاء كتب الحجز وعداداته وإيصاله فقط: " + cancelWrites.join(" "));

    // ================= ٧) التعليق: يوقف الصفحة والدعوات وانضمام الزوار فقط =================
    await section("تعليق الإسطبل وإرجاعه وإخفاء الصفحة");
    const openInvite = await invite("adminA", A, { action: "create", role: "viewer", label: "قبل التعليق" });
    // إسطبلي: تعديل حقيقي (النسخة المطابقة للمنشورة لا تُرسل).
    await page("adminA", A, { action: "save", description: "إيواء ودروس ركوب ومسبح", publishWhatsapp: true, website: "" });
    await legacyRequest(42); // طلب معلّق قديم عند التعليق
    last = await snapshot();
    // إسطبلي (الجولة ٢٥): توحيد المسميات: حقل السبب «سبب الإيقاف» (كان «سبب التعليق»).
    await refusedUntouched("تعليق بلا سبب", () => platform("boss", { action: "suspend", stableId: A, reason: "" }), /سبب الإيقاف/, "invalid-argument");
    await refusedUntouched("تعليق إسطبل غير موجود", () => platform("boss", { action: "suspend", stableId: "st0000000000000000000000ff", reason: "مخالفة" }), /الإسطبل غير موجود/);
    for (const uid of ["adminA", "adminB", "outsider", "fake-boss"])
      for (const action of ["suspend", "restore", "hide"])
        await refusedUntouched(`${uid} ${action}`, () => platform(uid, { action, stableId: B, reason: "مخالفة" }, uid === "fake-boss" ? { email_verified: false } : {}), notAdmin(uid), "permission-denied");
    await platform("boss", { action: "suspend", stableId: A, reason: "مخالفة شروط النشر" });
    const suspended = await changes();
    { // إسطبلي (P-079، D-131): إشعار بالسبب لمالك الإسطبل ونائبه الفعّالين وحدهم.
      const sent = suspended.filter((p) => p.includes("/staffAlerts/")), team = await db.collection(`stables/${A}/users`).where("role", "==", "admin").get();
      same(sent.map((p) => p.split("/").slice(0, 4).join("/")).sort(), team.docs.filter((d) => !d.data().disabled && !d.data().deleted && d.data().membershipApproved === true).map((d) => d.ref.path).sort());
      ok(sent.some((p) => p.startsWith(`stables/${A}/users/adminA/`)));
      for (const p of sent) { const alert = await read(p); same([alert.kind, alert.reason, alert.read], ["stable_suspended", "مخالفة شروط النشر", false]); }
    }
    same(suspended.filter((p) => !p.startsWith("platformInbox/") && !p.includes("/staffAlerts/")), [`platformReviews/${A}`, `platformReviews/${A}/images/cover`, `platformReviews/${A}/images/logo`, `publicStables/${A}`, `publicStables/${A}/images/cover`, `publicStables/${A}/images/logo`, `stables/${A}`, `stables/${A}/page/state`, `stables/${A}/page/suspension`].sort(),
      "التعليق لا يمس بيانات الإسطبل الداخلية ولا إسطبلاً آخر");
    const offA = await read(`stables/${A}`);
    // إسطبلي: سبب التعليق في وثيقة للخادم وحده؛ وثيقة الإسطبل (يقرؤها كل أعضائه ومنهم الزوار) بلا سبب.
    same([offA.status, offA.suspension.reason, offA.page, await exists(`publicStables/${A}`), await exists(`publicStables/${B}`)], ["suspended", undefined, { state: "hidden", pending: false }, false, true]);
    same((await read(`stables/${A}/page/suspension`)).reason, "مخالفة شروط النشر", "السبب محفوظ للخادم");
    await refusedUntouched("دعوة جديدة والإسطبل موقوف", () => invite("adminA", A, { action: "create", role: "viewer" }), /موقوف مؤقتًا من إدارة المنصة/);
    await refusedUntouched("قبول دعوة قديمة والإسطبل موقوف", () => call("inviteAccept", "latecomer", { token: openInvite.token }), /موقوف مؤقتًا/);
    same(await call("invitePreview", null, { token: openInvite.token }), { valid: false });
    const publicReport = () => call("reportProblem","latecomer",{stableId:A, destination:"stable", kind:"problem", requestId:"public-report-01", text:"بلاغ من الصفحة العامة"});
    await refusedUntouched("بلاغ زائر والإسطبل موقوف", publicReport, /غير متاح/);
    await refusedUntouched("انضمام زائر والإسطبل موقوف", () => join("latecomer", A), /غير متاح للزيارة/);
    await refusedUntouched("إرسال الصفحة والإسطبل موقوف", () => page("adminA", A, { action: "submit" }), /موقوف مؤقتًا/);
    same((await page("adminA", A, { action: "get" })).stable.suspensionReason, "مخالفة شروط النشر", "المدير يرى سبب التعليق");
    // العمل الداخلي مستمر: المدير والموظف والمالك والزائر السابق يعملون كما هم.
    await operate("adminA", A, "owner.save", "layers-owner-suspended", { data: { displayName: "مالك أثناء التعليق", phoneNumber: "0557777777" } });
    await operate("a_employee", A, "horse.save", "layers-horse-suspended", { data: horse("خيل أثناء التعليق", "layers-owner-suspended") });
    await call("manageMember", "adminA", { stableId: A, action: "update", id: "guest2", data: { role: "viewer", displayName: "عضو", phoneNumber: "0550000002" } });
    await call("ensureProfile", "guest1", { stableId: A });
    await invite("adminA", A, { action: "revoke", inviteId: openInvite.id });
    same((await changes()).every((p) => p.startsWith(`stables/${A}/`) || p === `invites/${openInvite.id}` || p === `users/guest2/memberships/${A}`), true);
    same(await exists(`stables/${A}/horses/layers-horse-suspended`), true);
    // الإرجاع لا ينشر الصفحة تلقائياً: صفحة كانت منشورة عند الإيقاف تعود بعد مراجعة مدير المنصة.
    await platform("boss", { action: "restore", stableId: A });
    // إسطبلي: الإرجاع يحذف وثيقة سبب التعليق أيضاً.
    same(await changes(), [`stables/${A}`, `stables/${A}/page/suspension`]);
    same([(await read(`stables/${A}`)).status, await exists(`publicStables/${A}`)], ["active", false]);
    await refusedUntouched("بلاغ زائر قبل إعادة النشر", publicReport, /غير متاح/);
    await refusedUntouched("زائر جديد قبل إعادة النشر", () => join("latecomer", A), /غير متاح للزيارة/);
    const again = await page("adminA", A, { action: "submit" });
    same(again.published, false);
    await platform("boss", { action: "decide", stableId: A, version: again.version, approve: true });
    same([(await read(`publicStables/${A}`)).version, (await read(`stables/${A}/page/state`)).hidden], [again.version, null]);
    same((await join("latecomer", A)).joined, true);
    same((await invite("adminA", A, { action: "create", role: "viewer" })).role, "viewer");
    // الإخفاء: الصفحة فقط، والإسطبل يبقى يعمل ويدعو.
    await platform("boss", { action: "hide", stableId: B, reason: "صورة غير مناسبة" });
    same([await exists(`publicStables/${B}`), (await read(`stables/${B}`)).status, (await read(`stables/${B}/page/state`)).hidden], [false, "active", { by: "platform", reason: "صورة غير مناسبة" }]);
    same((await invite("adminB", B, { action: "create", role: "viewer" })).role, "viewer");
    last = await snapshot();

    // ================= ٨) لوحة مشرف المنصة: حقول تشغيلية فقط =================
    await section("لوحة مشرف المنصة (platformAdmin)");
    const adminActions = ["overview", "inbox", "markRead", "stables", "reviews", "review", "decide", "hide", "suspend", "restore", "badges", "reports", "resolveReport", "about"];
    // إسطبلي: «whoami» يجيب بلا رفض: المشرف admin=true، وغيره admin=false بلا أي بيانات؛ وبلا دخول يُرفض كبقية الإجراءات.
    for (const uid of ["adminA", "a_employee", "guest1", "outsider"]) same(await platform(uid, { action: "whoami" }), { ok: true, admin: false }, `${uid} whoami`);
    same(await platform("boss", { action: "whoami" }), { ok: true, admin: true }, "boss whoami");
    for (const action of adminActions) {
      for (const uid of ["adminA", "a_employee", "guest1", "outsider"])
        await refusedUntouched(`${uid} ${action}`, () => platform(uid, { action, stableId: A, all: true, badges: ["x"], reason: "سبب", transparency: "نص" }), /لإدارة المنصة فقط/, "permission-denied");
      await refusedUntouched(`بريد المشرف غير موثّق ${action}`, () => platform("fake-boss", { action, stableId: A, transparency: "نص" }, { email_verified: false }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      // إسطبلي: بريد المشرف بكلمة مرور لم يؤكَّد (في الرمز أو في السجل) لا يصير مشرفاً.
      await refusedUntouched(`بريد المشرف بكلمة مرور غير مؤكَّدة ${action}`, () => platform("fake-boss", { action, stableId: A, transparency: "نص" }, { firebase: { sign_in_provider: "password" } }), /أكّد بريدك الإلكتروني أولًا/, "permission-denied");
      await refusedUntouched(`بلا دخول ${action}`, () => call("platformAdmin", null, { action }), /سجل الدخول/, "unauthenticated");
    }
    for (const action of [undefined, "", "delete", "__proto__", "constructor", "toString"])
      await refusedUntouched("إجراء غير معروف " + JSON.stringify(action), () => platform("boss", { action }), /إجراء غير معروف/, "invalid-argument");
    same((await platform("second-boss", { action: "overview" })).ok, true, "كل بريد في إعداد الخادم مشرف");
    // قائمة الإسطبلات: حقول محددة فقط، وأعداد تطابق الفعلي.
    const listed = await platform("boss", { action: "stables" });
    const KEYS = ["badges", "city", "createdAt", "district", "horses", "id", "members", "name", "page", "pagePending", "suspended", "suspensionReason"];
    for (const row of listed.items) same(Object.keys(row).sort(), KEYS, "حقول قائمة الإسطبلات");
    const rowA = listed.items.find((x) => x.id === A), rowB = listed.items.find((x) => x.id === B), rowC = listed.items.find((x) => x.id === C);
    const actual = async (sid) => [
      (await db.collection(`stables/${sid}/horses`).get()).docs.filter((d) => d.data().status !== "archived").length,
      (await db.collection(`stables/${sid}/users`).get()).docs.filter((d) => !d.data().deleted).length,
    ];
    same([rowA.horses, rowA.members], await actual(A)); same([rowB.horses, rowB.members], await actual(B)); same([rowC.horses, rowC.members], [0, 1]);
    ok(rowA.horses >= 3 && rowA.members >= 7);
    same([rowA.name, rowA.city, rowA.page, rowA.suspended, rowB.page, rowC.page, rowC.city], ["اسم لم يُراجع", "أبها", "published", false, "hidden", "draft", "تبوك"]);
    same(listed.items.map((x) => x.createdAt), [...listed.items.map((x) => x.createdAt)].sort().reverse(), "الأحدث أولاً");
    // لا يعود من أي إجراء قراءة شيء من البيانات الداخلية: أسماء الخيل والملاك والأعضاء وبريدهم وأرقامهم ومبالغهم.
    const INTERNAL = ["فارس", "خالد الشمري", "سارة القحطاني", "مهرة 1", "خيل أثناء التعليق", "مالك أثناء التعليق", "عضو a_employee", "حساب guest1", "a_owner@example.test", "adminA@example.test",
      "0554444444", "0551112222", "1400", "التمشية", "ownerRecordId", "boardingFee", "createdBy", "phoneNumber"];
    const outputs = {};
    for (const action of ["overview", "inbox", "stables", "reviews", "reports", "about"]) outputs[action] = JSON.stringify(await platform("boss", { action }));
    // إسطبلي (٣ ديسمبر): المبلغ «1400» يُبحث عنه رقمًا مستقلًا، لأن createdAtMs في الوارد (وقت بالملي ثانية) قد يحوي الأرقام 1400
    // بالمصادفة فيفشل الفحص بلا تسريب (حدث في الفحص الكامل على 37fd9d1). النصوص غير الرقمية تُبحث كما هي.
    const leaks = (text, secret) => /^\d+$/.test(secret) ? new RegExp(`(?<!\\d)${secret}(?!\\d)`).test(text) : text.includes(secret);
    for (const [action, text] of Object.entries(outputs)) for (const secret of INTERNAL) assert.ok(!leaks(text, secret), `${action} أعاد «${secret}»`);
    tick(Object.keys(outputs).length * INTERNAL.length);
    same(await changes(), [], "إجراءات القراءة لا تكتب شيئاً");
    // الوارد: حدث واحد لكل إسطبل جديد ولكل نسخة صفحة، بلا تكرار.
    const inbox = (await platform("boss", { action: "inbox" })).items;
    same(inbox.filter((x) => x.type === "stable").map((x) => x.stableId).sort(), [A, B, C].sort());
    same(new Set(inbox.map((x) => x.id)).size, inbox.length);
    same(Object.keys(inbox.find((x) => x.published)).sort(), ["change", "city", "createdAtMs", "id", "name", "pending", "published", "read", "stableId", "tracking", "type", "version"]);
    same(Object.keys(inbox.find((x) => !x.published)).sort(), ["city", "createdAtMs", "id", "name", "pending", "read", "stableId", "tracking", "type", "version"]);
    const overview = await platform("boss", { action: "overview" });
    same([overview.stables, overview.pages], [3, 0]);
    await platform("boss", { action: "markRead", eventId: `stable_${A}` });
    same(await changes(), [`platformInbox/stable_${A}`]);
    same((await platform("boss", { action: "overview" })).stables, 2);
    await platform("boss", { action: "markRead", eventId: "missing_event" });
    same(await changes(), [], "حدث غير موجود لا يُنشأ");
    await platform("boss", { action: "markRead", all: true });
    same((await platform("boss", { action: "overview" })).stables, 0);
    // الشارات: نص تعريفي على الصفحة المنشورة، بحد ثلاث.
    await platform("boss", { action: "badges", stableId: A, badges: ["شريك التجربة", " شريك التجربة ", "موثّق"] });
    same([(await read(`publicStables/${A}`)).badges, (await read(`stables/${A}`)).badges], [["شريك التجربة", "موثّق"], ["شريك التجربة", "موثّق"]]);
    same(Object.keys(await read(`publicStables/${A}`)).sort(), [...PUBLIC_STABLE_KEYS].sort());
    last = await snapshot();
    await refusedUntouched("أكثر من ثلاث شارات", () => platform("boss", { action: "badges", stableId: A, badges: ["1١", "2٢", "3٣", "4٤"] }), /الحد 3 شارات/, "invalid-argument");
    await refusedUntouched("شارة طويلة", () => platform("boss", { action: "badges", stableId: A, badges: ["ش".repeat(25)] }), /الشارة طويل/, "invalid-argument");
    await refusedUntouched("شارات لإسطبل غير موجود", () => platform("boss", { action: "badges", stableId: "st0000000000000000000000ff", badges: ["x1"] }), /الإسطبل غير موجود/);
    await platform("boss", { action: "badges", stableId: B, badges: ["إسطبل مخفي"] });
    same([await exists(`publicStables/${B}`), (await read(`stables/${B}`)).badges], [false, ["إسطبل مخفي"]], "الشارة لا تنشر صفحة مخفية");
    // سطر الشفافية.
    same(await platform("boss", { action: "about" }), { ok: true, transparency: "", fallback: DEFAULT_TRANSPARENCY });
    await platform("boss", { action: "about", transparency: "  نرى الأعداد فقط.  " });
    same((await read("platformPublic/about")).transparency, "نرى الأعداد فقط.");
    last = await snapshot();
    await refusedUntouched("سطر شفافية طويل", () => platform("boss", { action: "about", transparency: "ش".repeat(401) }), /سطر الشفافية طويل/, "invalid-argument");

    // ================= ٩) «بلّغ عن مشكلة» =================
    await section("بلّغ عن مشكلة (reportProblem)");
    // إسطبلي: اختبارات صندوق المنصة تخص زوارًا بلا عضويات.
    for (const uid of ["unjoined1", "unjoined2", "unjoined3"]) account(uid);
    // إسطبلي: يحدد العميل الجهة والنوع صراحة. العميل القديم يحصل على تعليمات التحديث.
    const report = (uid, requestId, text, p = "/s/" + A) => call("reportProblem", uid, { requestId, text, path: p, destination:"platform", kind:"problem" });
    await refusedUntouched("نسخة بلا جهة", () => call("reportProblem", "unjoined1", { requestId:"old-report-01", text:"وصف مشكلة قديمة" }), /حدّث التطبيق/, "invalid-argument");
    await refusedUntouched("بلا دخول", () => call("reportProblem", null, { requestId: "report-0001", text: "مشكلة في الصفحة" }), /سجل الدخول/, "unauthenticated");
    await refusedUntouched("نص قصير", () => report("unjoined1", "report-0001", "هاا"), /وصف المشكلة/, "invalid-argument");
    await refusedUntouched("نص طويل", () => report("unjoined1", "report-0001", "م".repeat(1001)), /وصف المشكلة طويل/, "invalid-argument");
    for (const requestId of [undefined, "", "short", "a/b/c/d/e/f"]) await refusedUntouched("معرف بلاغ مرفوض " + JSON.stringify(requestId), () => report("unjoined1", requestId, "مشكلة في الصفحة"), /معرف الطلب/, "invalid-argument");
    const sent = await report("unjoined1", "report-0001", "  زر الحجز\nلا يعمل  ", "/i/" + "t".repeat(43));
    assert.match(sent.tracking, /^[A-Z2-9]{8}$/); tick();
    const created = await changes();
    same(created.length, 3);
    const reportPath = created.find((p) => p.startsWith("platformReports/")), stored1 = await read(reportPath);
    same([stored1.uid, stored1.email, stored1.text, stored1.path, stored1.status, stored1.tracking], ["unjoined1", "unjoined1@example.test", "زر الحجز لا يعمل", "/i/…", "new", sent.tracking], "رمز الدعوة لا يُحفظ في مسار البلاغ");
    ok(created.includes(`platformInbox/report_${reportPath.split("/")[1]}`) && created.some((p) => p.startsWith("platformReportUsage/unjoined1_")));
    // نفس المعرّف مرة ثانية (ولو بنص آخر): نفس رقم المتابعة، ولا بلاغ ثانٍ.
    same(await report("unjoined1", "report-0001", "نص آخر تماماً"), { ok: true, tracking: sent.tracking });
    same(await changes(), [], "إعادة الإرسال لا تكرر البلاغ");
    // حساب آخر بنفس المعرّف: بلاغ مستقل برقم مختلف.
    const otherReport = await report("unjoined2", "report-0001", "مشكلة أخرى في التطبيق");
    assert.notEqual(otherReport.tracking, sent.tracking); tick();
    // الحد اليومي لكل حساب.
    for (let i = 2; i <= LAYER_LIMITS.reportsPerAccountPerDay; i++) await report("unjoined1", "report-" + String(i).padStart(4, "0"), "بلاغ رقم " + i);
    last = await snapshot();
    await refusedUntouched("فوق الحد اليومي", () => report("unjoined1", "report-9999", "بلاغ زائد عن الحد"), /حد البلاغات اليوم/);
    same(await report("unjoined1", "report-0001", "إعادة بعد الحد"), { ok: true, tracking: sent.tracking }, "إعادة بلاغ قديم تبقى مقبولة بعد الحد");
    same((await report("unjoined3", "report-0001", "حساب آخر لم يبلغ حده")).ok, true);
    // المشرف يرى البلاغات ويقفلها بملاحظة؛ وصاحب البلاغ لا يصل لهذه القائمة.
    const reports = (await platform("boss", { action: "reports" })).items;
    same(reports.length, LAYER_LIMITS.reportsPerAccountPerDay + 2);
    same(Object.keys(reports[0]).sort(), ["createdAtMs", "email", "id", "kind", "path", "resolution", "status", "text", "tracking"]);
    same((await platform("boss", { action: "overview" })).reports, reports.length);
    const target = reports.find((x) => x.tracking === sent.tracking);
    last = await snapshot();
    await refusedUntouched("حل بلا ملاحظة", () => platform("boss", { action: "resolveReport", reportId: target.id, resolution: "" }), /ملاحظة الحل/, "invalid-argument");
    await refusedUntouched("حل بلاغ غير موجود", () => platform("boss", { action: "resolveReport", reportId: "f".repeat(24), resolution: "تم" }), /البلاغ غير موجود/);
    await refusedUntouched("حل بمعرف ملتوٍ", () => platform("boss", { action: "resolveReport", reportId: "../invites/x", resolution: "تم" }), /البلاغ غير موجود/, "invalid-argument");
    await refusedUntouched("صاحب البلاغ يقفله", () => platform("unjoined1", { action: "resolveReport", reportId: target.id, resolution: "تم" }), /لإدارة المنصة فقط/, "permission-denied");
    await platform("boss", { action: "resolveReport", reportId: target.id, resolution: "أُصلح زر الحجز" });
    same([(await read(`platformReports/${target.id}`)).status, (await read(`platformReports/${target.id}`)).resolution], ["resolved", "أُصلح زر الحجز"]);
    same((await platform("boss", { action: "overview" })).reports, reports.length - 1);

    // ================= خاتمة: النسخة العامة كلها بحقول مسموحة، ولا رمز دعوة محفوظ =================
    await section("خاتمة");
    const all = await snapshot();
    for (const p of Object.keys(all).filter((x) => /^publicStables\/[^/]+$/.test(x)))
      same(Object.keys(JSON.parse(all[p])).sort(), [...PUBLIC_STABLE_KEYS].sort(), p);
    const tokens = [first, second, third, staffInvite, viewerInvite, inviteB, loose, openInvite].map((x) => x.token);
    for (const secret of tokens) assert.ok(!JSON.stringify(all).includes(secret), "رمز دعوة محفوظ في قاعدة البيانات");
    tick(tokens.length);
    const top = [...new Set(Object.keys(all).map((p) => p.split("/")[0]))].sort();
    // إسطبلي: accountLimits عداد إسطبلات كل حساب (حد الإنشاء تحت التزامن)، للخادم وحده.
    same(top, ["accountLimits", "invites", "platformInbox", "platformPublic", "platformReportUsage", "platformReports", "publicStables", "stables", "users"], "المجموعات العليا المعروفة فقط");
    ok(Object.keys(all).filter((p) => p.startsWith("users/")).every((p) => /^users\/[^/]+\/memberships\/[A-Za-z0-9_-]{6,64}$/.test(p)), "تحت users فهرس العضويات فقط");
    let total = 0;
    for (const [name, n] of Object.entries(counts)) { total += n; console.log(`  ${String(n).padStart(4)} فحص · ${name}`); }
    console.log(`PASS pre-entry layers on the real handlers: ${total} assertions (stable registration with logo, invite links, public page versions, visitors, platform admin, reports)`);
  } finally {
    await deleteApp(getApp());
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
