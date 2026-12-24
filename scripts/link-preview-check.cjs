// إسطبلي: معاينة رابط صفحة الإسطبل على وظيفة الخادم الحقيقية (functions/lib: stablePreview) ومحاكي Firestore المعزول،
// بطلبات وردود مصطنعة (بلا خادم HTTP للوظيفة) وحسابات مصطنعة. صفحة التطبيق تُجلب من خادم محلي صغير داخل الفحص.
//   • إسطبل منشور (عبر الوظائف الحقيقية: إنشاء ← إرسال ← اعتماد المشرف): الوسوم بعنوانه ووصفه وصورته، والصور ببايتاتها ونوعها.
//   • غير منشور، بانتظار المراجعة، مسحوب، مخفي، موقوف، ومعرّف بصيغة خاطئة: صفحة التطبيق كما هي برد 200، والصور 404.
//   • نص فيه علامات اقتباس وأقواس وسوم يُرمَّز كله، والحقول غير المسموحة لا تخرج، والمحتوى غير الصورة لا يُقدَّم.
//   • الوظيفة لا تقرأ من قاعدة البيانات إلا publicStables/{id} وصورتيه.
const assert = require("node:assert/strict"),
  fs = require("node:fs"),
  http = require("node:http"),
  path = require("node:path"),
  { createRequire } = require("node:module");
const backend = createRequire(path.resolve(__dirname, "../functions/package.json"));

async function main() {
  assert.ok(process.env.FIRESTORE_EMULATOR_HOST, "Firestore emulator required");
  process.env.GCLOUD_PROJECT = "demo-stables";
  process.env.FIRESTORE_DATABASE_ID = "(default)";
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  process.env.PLATFORM_ADMIN_EMAILS = "boss@example.test";
  // كما يضبطها محاكي الوظائف: العنوان المحلي مقبول في المحاكي فقط (المشروع الحقيقي لا يقبله؛ انظر tests/link-preview.test.ts).
  process.env.FUNCTIONS_EMULATOR = "true";
  const functions = require("../functions/lib/index");
  const { getAuth } = backend("firebase-admin/auth"),
    { getFirestore } = backend("firebase-admin/firestore"),
    { deleteApp, getApp } = backend("firebase-admin/app");
  const { PREVIEW_CACHE } = require("../functions/lib/preview-text");
  const db = getFirestore();

  // ---------- حسابات مصطنعة بدل خدمة الدخول ----------
  const auth = getAuth(), accounts = new Map();
  const account = (uid) => accounts.set(uid, { uid, email: uid + "@example.test", emailVerified: true, disabled: false, providerData: [{ providerId: "google.com" }, { providerId: "password" }], displayName: "حساب " + uid });
  auth.getUser = async (uid) => accounts.get(uid) || Promise.reject(Object.assign(new Error("no such user"), { code: "auth/user-not-found" }));
  const token = (uid) => ({ email: accounts.get(uid).email, email_verified: true, auth_time: Math.floor(Date.now() / 1000), firebase: { sign_in_provider: "google.com" } });
  const call = (name, uid, data) => functions[name].run({ data, auth: { uid, token: token(uid) } });
  const page = (uid, stableId, data) => call("stablePage", uid, { stableId, ...data });
  const platform = (data) => call("platformAdmin", "boss", data);

  // ---------- صفحة التطبيق من خادم محلي صغير (مكان الاستضافة) ----------
  const APP_PAGE = fs.readFileSync(path.resolve(__dirname, "../index.html"), "utf8");
  let pageFetches = 0;
  const hosting = http.createServer((request, response) => {
    if (request.url !== "/index.html") { response.writeHead(404).end(); return; }
    pageFetches++;
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(APP_PAGE);
  });
  await new Promise((resolve) => hosting.listen(0, "127.0.0.1", resolve));
  const HOST = `127.0.0.1:${hosting.address().port}`, SITE = `http://${HOST}`;

  // ---------- طلب ورد مصطنعان ----------
  function send(target, { method = "GET", headers = {} } = {}) {
    const [pathname, search = ""] = target.split("?");
    const all = { "x-forwarded-host": HOST, host: "preview.invalid", ...headers };
    const request = { method, path: pathname, url: target, originalUrl: target, query: Object.fromEntries(new URLSearchParams(search)), headers: all, get: (name) => all[String(name).toLowerCase()] };
    return new Promise((resolve, reject) => {
      const out = { status: 200, headers: {}, body: undefined };
      const done = (body) => { out.body = body; resolve(out); return response; };
      const response = {
        status(code) { out.status = code; return response; },
        set(key, value) { for (const [k, v] of Object.entries(typeof key === "string" ? { [key]: value } : key)) out.headers[k.toLowerCase()] = String(v); return response; },
        setHeader(key, value) { return response.set(key, value); },
        getHeader: (key) => out.headers[String(key).toLowerCase()],
        send: done, end: done, on: () => response,
      };
      Promise.resolve(functions.stablePreview(request, response)).catch(reject);
    });
  }
  const text = (answer) => (Buffer.isBuffer(answer.body) ? answer.body.toString("utf8") : String(answer.body ?? ""));
  const metas = (html) => Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+|description)" content="([^"]*)" \/>/g)].map((m) => [m[1], m[2]]));
  const count = (html, piece) => html.split(piece).length - 1;
  const title = (html) => /<title>([^<]*)<\/title>/.exec(html)?.[1];
  const afterHead = (html) => html.slice(html.indexOf("</head>"));

  // ---------- ما تقرؤه الوظيفة من قاعدة البيانات ----------
  const reads = [];
  const realDoc = db.doc.bind(db), realGetAll = db.getAll.bind(db);
  let watching = false;
  db.doc = (p) => {
    const ref = realDoc(p);
    if (!watching) return ref;
    const get = ref.get.bind(ref);
    ref.get = (...args) => { reads.push(p); return get(...args); };
    return ref;
  };
  db.getAll = (...refs) => { if (watching) reads.push(...refs.map((r) => r.path)); return realGetAll(...refs); };
  /** طلب معاينة مع تسجيل كل ما قُرئ من قاعدة البيانات أثناءه. */
  async function preview(target, options) {
    watching = true;
    try { return await send(target, options); } finally { watching = false; }
  }

  let checks = 0;
  const ok = (value, message) => { assert.ok(value, message); checks++; };
  const same = (actual, expected, message) => { assert.deepEqual(actual, expected, message); checks++; };
  /** صفحة التطبيق كما هي: رد 200 بنفس المحتوى حرفاً، ووسوم إسطبلي العامة. */
  async function untouched(label, target, options) {
    const answer = await preview(target, options);
    same([answer.status, answer.headers["content-type"], answer.headers["cache-control"]], [200, "text/html; charset=utf-8", PREVIEW_CACHE], label);
    same(text(answer), APP_PAGE, `${label}: صفحة التطبيق كما هي`);
    same([metas(text(answer))["og:title"], title(text(answer))], ["إسطبلي | إدارة الإسطبل", "إسطبلي | إدارة الإسطبل"], `${label}: وسوم إسطبلي العامة`);
  }
  async function noImage(label, target) {
    const answer = await preview(target);
    same([answer.status, answer.body === undefined || answer.body === "", answer.headers["content-type"]], [404, true, undefined], label);
  }

  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]),
    JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 9, 9, 9, 9]);
  const dataUrl = (type, bytes) => `data:${type};base64,${bytes.toString("base64")}`;

  try {
    for (const col of await db.listCollections()) await db.recursiveDelete(col);
    for (const uid of ["adminA", "adminB", "adminC", "adminD", "boss"]) account(uid);

    // ================= ١) إسطبل منشور عبر الوظائف الحقيقية =================
    const A = (await call("createStable", "adminA", { requestId: "preview-stable-a", name: "إسطبل الواحة", city: "الرياض", district: "العمارية", logo: dataUrl("image/png", PNG) })).stableId;
    await untouched("إسطبل أُنشئ ولم يُنشر", `/s/${A}`);
    await noImage("شعار إسطبل لم يُنشر", `/og/${A}/logo`);
    // رقم واتساب منشور باختيار المدير، ورابط موقع: كلاهما في النسخة العامة، ولا يدخلان المعاينة.
    await call("operate", "adminA", { stableId: A, action: "settings.save", requestId: "preview-settings-a", data: { stableName: "إسطبل الواحة", phone: "", address: "", city: "الرياض", district: "العمارية", whatsapp: "0551234567" } });
    await call("stableImage", "adminA", { stableId: A, kind: "cover", image: dataUrl("image/jpeg", JPEG) });
    await page("adminA", A, { action: "save", description: "إيواء ودروس ركوب", publishWhatsapp: true, website: "https://example.org/waha" });
    // D-128: المراجعة لصفحة أخفاها مدير المنصة؛ غيرها يُنشر مباشرة.
    await platform({ action: "hide", stableId: A, reason: "تجهيز فحص المراجعة" });
    const sent = await page("adminA", A, { action: "submit" });
    await untouched("صفحة بانتظار مراجعة المشرف", `/s/${A}`);
    await noImage("غلاف نسخة لم تُعتمد", `/og/${A}/cover`);
    await platform({ action: "decide", stableId: A, version: sent.version, approve: true });
    const live = (await realDoc(`publicStables/${A}`).get()).data();
    same([live.name, live.logo, live.cover, live.website, live.whatsapp], ["إسطبل الواحة", sent.version, sent.version, "https://example.org/waha", "966551234567"], "نُشرت النسخة برقمها ورابطها");

    reads.length = 0;
    const shown = await preview(`/s/${A}`);
    const html = text(shown), tags = metas(html);
    same([shown.status, shown.headers["content-type"], shown.headers["cache-control"], shown.headers["x-content-type-options"]], [200, "text/html; charset=utf-8", PREVIEW_CACHE, "nosniff"]);
    // إسطبلي: صفحة المعاينة لا تُعرض داخل إطار موقع آخر.
    same([shown.headers["x-frame-options"], shown.headers["content-security-policy"]], ["DENY", "frame-ancestors 'none'"], "منع الإطار");
    // إسطبلي (الجولة ٢٨): اسم الموقع «إسطبلي · Stably» من og:site_name في صفحة التطبيق.
    same(title(html), "إسطبل الواحة | إسطبلي · Stably");
    same(tags, {
      description: "إيواء ودروس ركوب", "og:site_name": "إسطبلي · Stably", "og:type": "website", "og:locale": "ar_SA",
      "og:title": "إسطبل الواحة", "og:description": "إيواء ودروس ركوب", "og:url": `${SITE}/s/${A}`,
      "og:image": `${SITE}/og/${A}/cover?v=${sent.version}`, "twitter:card": "summary_large_image",
      "twitter:title": "إسطبل الواحة", "twitter:description": "إيواء ودروس ركوب", "twitter:image": `${SITE}/og/${A}/cover?v=${sent.version}`,
    }, "وسوم الإسطبل المنشور");
    for (const once of ["<title>", "</head>", 'property="og:title"', 'property="og:image"', 'name="twitter:card"', 'name="description"'])
      same(count(html, once), 1, `«${once}» مرة واحدة`);
    same(afterHead(html), afterHead(APP_PAGE), "ما بعد رأس الصفحة هو صفحة التطبيق نفسها");
    ok(html.includes('<link rel="manifest" href="/manifest.webmanifest" />') && html.includes('<meta name="robots" content="noindex" />'), "بقية رأس الصفحة كما هي");
    ok(!html.includes("example.org") && !html.includes("966551234567") && !html.includes("0551234567"), "رقم واتساب ورابط الموقع لا يدخلان المعاينة");
    same([...new Set(reads)], [`publicStables/${A}`], "قرأت النسخة العامة وحدها");
    // HEAD مثل GET، وغيرهما مرفوض، وشرطة أخيرة مقبولة.
    same((await preview(`/s/${A}`, { method: "HEAD" })).status, 200);
    same(metas(text(await preview(`/s/${A}/`)))["og:title"], "إسطبل الواحة");
    for (const method of ["POST", "PUT", "DELETE", "OPTIONS"]) {
      const refused = await preview(`/s/${A}`, { method });
      same([refused.status, refused.headers.allow, refused.headers["cache-control"]], [405, "GET, HEAD", "no-store"], method);
    }

    // ================= ٢) الصورة العامة: بايتاتها ونوعها =================
    reads.length = 0;
    for (const [kind, bytes, type] of [["logo", PNG, "image/png"], ["cover", JPEG, "image/jpeg"]]) {
      const image = await preview(`/og/${A}/${kind}?v=${sent.version}`);
      same([image.status, image.headers["content-type"], image.headers["content-length"], image.headers["cache-control"], image.headers["x-content-type-options"]],
        [200, type, String(bytes.length), PREVIEW_CACHE, "nosniff"], `صورة ${kind}`);
      ok(Buffer.isBuffer(image.body) && image.body.equals(bytes), `بايتات ${kind} كما نُشرت`);
    }
    same([...new Set(reads)].sort(), [`publicStables/${A}`, `publicStables/${A}/images/cover`, `publicStables/${A}/images/logo`], "الصور من النسخة العامة وحدها");
    same((await preview(`/og/${A}/logo`, { method: "HEAD" })).status, 200);
    same((await preview(`/og/${A}/logo`, { method: "POST" })).status, 405);

    // ================= ٣) صيغ خاطئة ومسارات أخرى: صفحة التطبيق كما هي، بلا أي قراءة =================
    reads.length = 0;
    for (const bad of ["/s/abc", "/s/" + "x".repeat(65), "/s/a.b.c.d.e.f", "/s/%3Cscript%3E", "/s/<script>alert(1)</script>", `/s/${A}/extra`, `/s/${A}%2F..`, "/s/", "/s",
      "/s/../stables/" + A, `/og/${A}/banner`, "/og/abc/logo", `/og/${A}/logo/x`, `/og/${A}`, "/", "/stables", "/anything/else"])
      await untouched("مسار " + bad, bad);
    same(reads, [], "المسارات الخاطئة لا تقرأ قاعدة البيانات");
    await untouched("معرّف صحيح الصيغة بلا إسطبل", "/s/st0000000000000000000000ff");
    await noImage("صورة إسطبل غير موجود", "/og/st0000000000000000000000ff/logo");

    // ================= ٤) نص عدائي في النسخة العامة: كله مرمَّز، والحقول غير المسموحة لا تخرج =================
    const EVIL = "st_evil_000001";
    await realDoc(`publicStables/${EVIL}`).set({
      name: `"><script>alert(1)</script>`, city: `<i>الرياض</i>`, district: `'"&`,
      description: `</title></head><img src=x onerror=alert(2)> & 'واحد' "اثنان" $& $1 ‮مقلوب\n<!-- `,
      whatsapp: "966500000001", website: "https://evil.example/x", logo: 7, cover: 0, version: 7,
      secret: "لا يخرج", internalNote: "<b>لا يخرج</b>", services: [{ name: "<svg onload=alert(3)>", duration: 60, visitorPrice: 1 }],
    });
    const evil = text(await preview(`/s/${EVIL}`)), evilTags = metas(evil);
    same(count(evil, "<script"), count(APP_PAGE, "<script"), "لا وسم script جديد");
    for (const raw of ["<script>alert", "<img", "onerror=alert(2)>", "<i>", "<svg", "<!-- \" />", "‮"])
      same(count(evil, raw), count(APP_PAGE, raw), `النص الخام «${raw}» لا يزيد عمّا في صفحة التطبيق`);
    for (const once of ["<title>", "</title>", "</head>", "<head>"]) same(count(evil, once), 1, `«${once}» مرة واحدة مع النص العدائي`);
    same(title(evil), "&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; | إسطبلي · Stably");
    same(evilTags["og:title"], "&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt;");
    same(evilTags["og:description"], "&lt;/title&gt;&lt;/head&gt;&lt;img src=x onerror=alert(2)&gt; &amp; &#39;واحد&#39; &quot;اثنان&quot; $&amp; $1 مقلوب &lt;!--");
    same([evilTags["og:image"], evilTags["twitter:card"], evilTags["og:url"]], [`${SITE}/og/${EVIL}/logo?v=7`, "summary", `${SITE}/s/${EVIL}`]);
    for (const hidden of ["966500000001", "evil.example", "لا يخرج", "internalNote", "secret"]) ok(!evil.includes(hidden), `«${hidden}» ليس من الحقول المسموحة`);
    same(afterHead(evil), afterHead(APP_PAGE), "صفحة التطبيق لم تتغير خارج رأسها");
    // حقول بأنواع غير متوقعة: لا تُستعمل. بلا اسم لا معاينة.
    await realDoc(`publicStables/st_evil_000002`).set({ name: "إسطبل الأنواع", description: { html: "<b>x</b>" }, city: ["<i>"], logo: `1"><x`, cover: -4, version: "9" });
    const typed = metas(text(await preview("/s/st_evil_000002")));
    same([typed["og:title"], typed["og:description"], typed["og:image"], typed["twitter:card"]], ["إسطبل الأنواع", "إسطبل الأنواع", `${SITE}/brand/stably-og.jpg`, "summary"]); // إسطبلي (الجولة ٢٨): صورة المعاينة العامة صارت شعار Stably (الحصان في الحذوة) بدل الختم الفحمي.
    await realDoc(`publicStables/st_evil_000003`).set({ name: { evil: "<script>" }, description: "وصف", logo: 1 });
    await untouched("نسخة عامة بلا اسم نصي", "/s/st_evil_000003");
    // محتوى ليس صورة لا يُقدَّم أبداً، ولا صورة لا تشير لها النسخة العامة.
    await realDoc(`publicStables/${EVIL}/images/logo`).set({ contentType: "image/png", data: Buffer.from("<!doctype html><script>alert(4)</script>"), version: 7 });
    await noImage("HTML محفوظ بنوع صورة", `/og/${EVIL}/logo`);
    await realDoc(`publicStables/${EVIL}/images/logo`).set({ contentType: "text/html", data: PNG, version: 7 });
    const sniffed = await preview(`/og/${EVIL}/logo`);
    same([sniffed.status, sniffed.headers["content-type"]], [200, "image/png"], "النوع من المحتوى الفعلي لا من الحقل المحفوظ");
    await realDoc(`publicStables/${EVIL}/images/cover`).set({ contentType: "image/jpeg", data: JPEG, version: 7 });
    await noImage("غلاف لا تشير له النسخة العامة", `/og/${EVIL}/cover`);
    await realDoc(`publicStables/st_orphan_0001/images/logo`).set({ contentType: "image/png", data: PNG, version: 1 });
    await noImage("صورة بلا نسخة عامة", "/og/st_orphan_0001/logo");

    // ================= ٥) السحب والإخفاء والتعليق: المعاينة تختفي فوراً من الخادم =================
    await platform({ action: "suspend", stableId: A, reason: "مخالفة شروط النشر" });
    await untouched("إسطبل موقوف", `/s/${A}`);
    await noImage("شعار إسطبل موقوف", `/og/${A}/logo`);
    await noImage("غلاف إسطبل موقوف", `/og/${A}/cover`);
    await platform({ action: "restore", stableId: A });
    await untouched("إسطبل أُرجع ولم يُنشر من جديد", `/s/${A}`);
    const publish = async (uid, requestId, name, description) => {
      const id = (await call("createStable", uid, { requestId, name, city: "جدة", logo: dataUrl("image/png", PNG) })).stableId;
      await page(uid, id, { action: "save", description });
      same((await page(uid, id, { action: "submit" })).published, true);
      return id;
    };
    const B = await publish("adminB", "preview-stable-b", "مربط الصافنات", "خيل عربية أصيلة على البحر");
    const tagsB = metas(text(await preview(`/s/${B}`)));
    same([tagsB["og:title"], tagsB["og:description"], tagsB["twitter:card"], /\/og\/[^/]+\/logo\?v=\d+$/.test(tagsB["og:image"])], ["مربط الصافنات", "خيل عربية أصيلة على البحر", "summary", true], "بلا غلاف: الشعار وبطاقة صغيرة");
    await platform({ action: "hide", stableId: B, reason: "صورة غير مناسبة" });
    await untouched("صفحة أخفاها المشرف", `/s/${B}`);
    await noImage("شعار صفحة مخفية", `/og/${B}/logo`);
    const C = await publish("adminC", "preview-stable-c", "إسطبل النخبة", "إيواء وتدريب للخيل");
    same(metas(text(await preview(`/s/${C}`)))["og:title"], "إسطبل النخبة");
    await page("adminC", C, { action: "withdraw" });
    await untouched("صفحة سحبها مديرها", `/s/${C}`);
    await noImage("شعار صفحة مسحوبة", `/og/${C}/logo`);
    // إسطبل منشور لا يتأثر بغيره.
    const D = await publish("adminD", "preview-stable-d", "إسطبل البادية", "ركوب وتدريب");
    same([metas(text(await preview(`/s/${D}`)))["og:title"], (await preview(`/og/${D}/logo`)).status], ["إسطبل البادية", 200]);

    // ================= ٦) صفحة التطبيق: تُجلب مرة وتُحفظ لحظات، وعنوان لا يُجلب منه يأخذ صفحة انتظار بلا حفظ =================
    same(pageFetches, 1, "صفحة التطبيق جُلبت مرة واحدة لكل هذه الطلبات");
    const unreachable = await preview(`/s/${D}`, { headers: { "x-forwarded-host": "127.0.0.1:9" } });
    same([unreachable.status, unreachable.headers["cache-control"], unreachable.headers["retry-after"]], [503, "no-store", "3"], "تعذر جلب صفحة التطبيق");
    ok(!text(unreachable).includes("البادية") && text(unreachable).includes('http-equiv="refresh"'), "صفحة انتظار قصيرة بلا بيانات");
    const badHost = await preview(`/s/${D}`, { headers: { "x-forwarded-host": "evil host/../x" } });
    same([badHost.status, badHost.headers["cache-control"]], [503, "no-store"], "عنوان غير صالح لا يُجلب منه شيء");
    // عنوان ظاهر آخر (وسيط العرض خلف نفق): الروابط عليه، وصفحة التطبيق من العنوان المحلي الداخلي.
    const tunnel = metas(text(await preview(`/s/${D}`, { headers: { "x-forwarded-host": "demo.example.test", "x-forwarded-proto": "https", "x-preview-base": SITE } })));
    same([tunnel["og:url"], tunnel["og:image"].startsWith("https://demo.example.test/og/")], [`https://demo.example.test/s/${D}`, true]);
    const noBase = await preview(`/s/${D}`, { headers: { "x-forwarded-host": "demo.example.test", "x-preview-base": "https://attacker.example" } });
    same(noBase.status, 503, "عنوان الجلب الداخلي محلي فقط");
    same(pageFetches, 1, "ولا جلب إضافي");
    ok(reads.every((p) => /^publicStables\/[A-Za-z0-9_-]{6,64}(\/images\/(logo|cover))?$/.test(p)), "كل ما قرأته الوظيفة من النسخة العامة: " + [...new Set(reads)].join(" "));
    console.log(`PASS link preview on the real handler: ${checks} assertions (published, unpublished, pending, hidden, withdrawn, suspended, malformed ids, escaping, allow-listed fields, image bytes and types, public-only reads)`);
  } finally {
    hosting.close();
    await deleteApp(getApp());
  }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });
