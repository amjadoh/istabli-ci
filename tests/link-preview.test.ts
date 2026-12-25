// إسطبلي: معاينة رابط صفحة الإسطبل — المنطق الخالص (المسارات، العنوان المسموح، الترميز، الحقول المسموحة، الوسوم)،
// وإعداد الاستضافة الذي يكتبه سكربت الرفع (دون تشغيله)، ووسيط العرض بخادم مصطنع مكان محاكي الوظائف.
// بلا قاعدة بيانات ولا مشروع حقيقي؛ الوظيفة نفسها تُفحص في scripts/link-preview-check.cjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  PREVIEW_CACHE, previewRoute, siteOrigins, escapeHtml, previewFields, injectPreview, siteName, isAppPage,
} from "../functions/src/preview-text";
// @ts-expect-error ملف سكربت بلا تعريف أنواع
import { liveConfig, functionsRegion, parseEnv, PREVIEW_FUNCTION, PREVIEW_SOURCES, FRAME_PATHS } from "../scripts/live-config.mjs";
// @ts-expect-error ملف سكربت بلا تعريف أنواع
import { startProxy } from "../scripts/serve.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");
const APP_PAGE = readFileSync(join(ROOT, "index.html"), "utf8");
const ID = "st4e38c7ee2ad75c8c8fcd37b7";
const metas = (html: string) => Object.fromEntries([...html.matchAll(/<meta (?:property|name)="((?:og|twitter):[^"]+|description)" content="([^"]*)" \/>/g)].map((m) => [m[1], m[2]]));

test("only /s/<stable id> and /og/<stable id>/<logo|cover> are preview routes; malformed ids are not", () => {
  assert.deepEqual(previewRoute(`/s/${ID}`), { kind: "page", id: ID });
  assert.deepEqual(previewRoute(`/s/${ID}/`), { kind: "page", id: ID });
  assert.deepEqual(previewRoute(`/og/${ID}/logo`), { kind: "image", id: ID, image: "logo" });
  assert.deepEqual(previewRoute(`/og/${ID}/cover`), { kind: "image", id: ID, image: "cover" });
  for (const bad of ["/s/abc", "/s/" + "x".repeat(65), "/s/a.b.c.d.e.f", "/s/%3Cscript%3E", "/s/<script>", `/s/${ID}/x`, `/s/${ID}//`, "/s/", "/s", "/", "",
    `/S/${ID}`, `/s/${ID}\n`, `/x/s/${ID}`, `/og/${ID}/banner`, `/og/${ID}/logo/`, `/og/${ID}/logo.png`, `/og/${ID}`, "/og/abc/logo", `/og/../${ID}/logo`, undefined, null, 5, {}])
    assert.deepEqual(previewRoute(bad), { kind: "other" }, String(bad));
});

test("the real project fetches the app page only from its own hosting origins, whatever the request claims", () => {
  const live = (headers: Record<string, unknown>) => siteOrigins(headers, "istabli", false);
  assert.deepEqual(live({ "x-forwarded-host": "istabli.web.app" }), { site: "https://istabli.web.app", base: "https://istabli.web.app" });
  assert.deepEqual(live({ "x-forwarded-host": "istabli.firebaseapp.com" }), { site: "https://istabli.firebaseapp.com", base: "https://istabli.firebaseapp.com" });
  assert.deepEqual(live({ "x-forwarded-host": "ISTABLI.Web.App" }), { site: "https://istabli.web.app", base: "https://istabli.web.app" });
  assert.deepEqual(live({ host: "istabli.firebaseapp.com" })?.site, "https://istabli.firebaseapp.com");
  assert.deepEqual(live({ "x-forwarded-host": ["istabli.firebaseapp.com", "evil.example"] })?.site, "https://istabli.firebaseapp.com");
  // أي عنوان آخر (ومنه المحلي والداخلي وعنوان مشروع آخر) يُتجاهل ويُستعمل العنوان الأساسي؛ والتلميحات الخاصة بالمحاكي لا أثر لها.
  const fallback = { site: "https://istabli.web.app", base: "https://istabli.web.app" };
  for (const host of ["evil.example", "localhost", "localhost:8080", "127.0.0.1:25000", "169.254.169.254", "metadata.google.internal", "other.web.app",
    "istabli.web.app.evil.example", "evil.example/istabli.web.app", "istabli.web.app:8443", "istabli.web.app@evil.example", "evil.example, istabli.web.app", "", " "])
    assert.deepEqual(live({ "x-forwarded-host": host, host: "me-central1-istabli.cloudfunctions.net" }), fallback, host);
  assert.deepEqual(live({ "x-forwarded-host": "evil.example", "x-forwarded-proto": "http", "x-preview-base": "http://127.0.0.1:9999" }), fallback);
  assert.deepEqual(live({}), fallback);
  assert.deepEqual(siteOrigins(undefined, "istabli", false), fallback);
  for (const project of ["", "x", "Evil.Example/", "a/b", "evil.example#"]) assert.equal(siteOrigins({ host: "istabli.web.app" }, project, false), null, project);
});

test("on the local emulator the demo proxy names the visible address and a loopback address for the app page", () => {
  const local = (headers: Record<string, unknown>) => siteOrigins(headers, "demo-stables", true);
  assert.deepEqual(local({ "x-forwarded-host": "127.0.0.1:25000" }), { site: "http://127.0.0.1:25000", base: "http://127.0.0.1:25000" });
  assert.deepEqual(local({ host: "localhost:24710", "x-forwarded-proto": "https" }), { site: "http://localhost:24710", base: "http://localhost:24710" });
  assert.deepEqual(local({ "x-forwarded-host": "demo.example.test", "x-forwarded-proto": "https", "x-preview-base": "http://127.0.0.1:40123" }),
    { site: "https://demo.example.test", base: "http://127.0.0.1:40123" });
  // العنوان الذي تُجلب منه الصفحة محلي دائماً: تلميح غير محلي يُهمل، وبلا عنوان محلي لا جلب.
  for (const hint of ["https://attacker.example", "http://attacker.example", "http://127.0.0.1:1/path", "http://127.0.0.1.evil.example", "http://localhost@evil.example", "ftp://127.0.0.1", ""])
    assert.deepEqual(local({ "x-forwarded-host": "demo.example.test", "x-preview-base": hint }), { site: "http://demo.example.test", base: "" }, hint);
  for (const host of ["", "evil host", "a/b", "host/../x", "<script>", "a..b", "-x.example"]) assert.equal(local({ "x-forwarded-host": host }), null, host);
});

test("every text is escaped, and only allow-listed fields of the public copy are used", () => {
  assert.equal(escapeHtml(`<a href="x" onclick='y'>&</a>`), "&lt;a href=&quot;x&quot; onclick=&#39;y&#39;&gt;&amp;&lt;/a&gt;");
  assert.equal(escapeHtml("إسطبل الواحة · الرياض"), "إسطبل الواحة · الرياض");
  assert.deepEqual(previewFields({
    name: "  إسطبل\n الواحة ‮ ", city: "الرياض", district: "العمارية", description: "إيواء\tودروس   ركوب", logo: 3, cover: 0,
    whatsapp: "966551234567", website: "https://example.org", badges: ["partner"], services: [{ name: "x" }], version: 3, keywords: ["k"], secret: "s",
  }), { name: "إسطبل الواحة", city: "الرياض", district: "العمارية", description: "إيواء ودروس ركوب", logo: 3, cover: 0 });
  assert.deepEqual(previewFields({ name: "اسم", description: 5, city: null, district: ["x"], logo: "7", cover: 1.5 }),
    { name: "اسم", city: "", district: "", description: "", logo: 0, cover: 0 });
  for (const none of [undefined, {}, { name: "" }, { name: "  \n " }, { name: 5 }, { name: { x: 1 } }, { description: "بلا اسم" }]) assert.equal(previewFields(none as any), null);
  // الطول محدود بالحروف، ولا يُقطع رمز من نصفه.
  const long = previewFields({ name: "ن".repeat(200), description: "🐎".repeat(300) })!;
  assert.deepEqual([Array.from(long.name).length, Array.from(long.description).length, long.description.endsWith("🐎…")], [80, 200, true]);
  assert.equal(PREVIEW_CACHE, "public, max-age=300, s-maxage=600");
});

test("the stable's tags replace the generic ones in the app page, and nothing else in the page changes", () => {
  assert.equal(isAppPage(APP_PAGE), true);
  // إسطبلي (الجولة ٢٨): اسم الموقع بالاسمين «إسطبلي · Stably» (كان «إسطبلي» وحده)، ومعه عنوان معاينة الإسطبل.
  assert.equal(siteName(APP_PAGE), "إسطبلي · Stably");
  // وسوم إسطبلي العامة في صفحة التطبيق نفسها (لمن يجلب رابطاً غير صفحة إسطبل منشور).
  const generic = metas(APP_PAGE);
  // إسطبلي (الجولة ٢٨): صورة المعاينة العامة صارت شعار Stably (الحصان في الحذوة) بدل الختم الفحمي.
  assert.deepEqual([generic["og:site_name"], generic["og:title"], generic["og:type"], generic["og:image"], generic["twitter:card"]],
    ["إسطبلي · Stably", "إسطبلي | إدارة الإسطبل", "website", "/brand/stably-og.jpg", "summary"]);
  assert.ok(generic["og:description"] && generic["og:description"] === generic.description);
  const fields = previewFields({ name: "إسطبل الواحة", city: "الرياض", district: "العمارية", description: "إيواء ودروس ركوب", logo: 2, cover: 2 })!;
  const html = injectPreview(APP_PAGE, "https://istabli.web.app", ID, fields)!;
  assert.deepEqual(metas(html), {
    description: "إيواء ودروس ركوب", "og:site_name": "إسطبلي · Stably", "og:type": "website", "og:locale": "ar_SA", "og:title": "إسطبل الواحة",
    "og:description": "إيواء ودروس ركوب", "og:url": `https://istabli.web.app/s/${ID}`, "og:image": `https://istabli.web.app/og/${ID}/cover?v=2`,
    "twitter:card": "summary_large_image", "twitter:title": "إسطبل الواحة", "twitter:description": "إيواء ودروس ركوب",
    "twitter:image": `https://istabli.web.app/og/${ID}/cover?v=2`,
  });
  assert.equal(/<title>([^<]*)<\/title>/.exec(html)![1], "إسطبل الواحة | إسطبلي · Stably");
  for (const once of ["<title>", "</title>", "<head>", "</head>", 'property="og:title"', 'name="description"']) assert.equal(html.split(once).length - 1, 1, once);
  assert.equal(html.slice(html.indexOf("</head>")), APP_PAGE.slice(APP_PAGE.indexOf("</head>")), "ما بعد رأس الصفحة لم يتغير");
  // بقية رأس الصفحة باقية سطراً سطراً (ما عدا العنوان والوسوم العامة).
  const kept = (text: string) => text.slice(0, text.indexOf("</head>")).split("\n").map((l) => l.trim())
    .filter((l) => l && !/^<meta (property|name)="(og:|twitter:|description)/.test(l) && !l.startsWith("<title>"));
  assert.deepEqual(kept(html), kept(APP_PAGE));
  // بلا غلاف: الشعار وبطاقة صغيرة. بلا صور: شعار إسطبلي (stably-og.jpg، الجولة ٢٨). بلا وصف: الاسم والمكان.
  const logoOnly = metas(injectPreview(APP_PAGE, "https://istabli.web.app", ID, { ...fields, cover: 0 })!);
  assert.deepEqual([logoOnly["og:image"], logoOnly["twitter:card"]], [`https://istabli.web.app/og/${ID}/logo?v=2`, "summary"]);
  const bare = metas(injectPreview(APP_PAGE, "https://istabli.web.app", ID, { ...fields, cover: 0, logo: 0, description: "" })!);
  assert.deepEqual([bare["og:image"], bare["og:description"]], ["https://istabli.web.app/brand/stably-og.jpg", "إسطبل الواحة · الرياض، العمارية"]);
  // نص عدائي: لا يخرج من الخاصية، ولا يُفسَّر «$&» نمط استبدال.
  const evil = injectPreview(APP_PAGE, "https://istabli.web.app", ID, previewFields({ name: `"><script>x</script>$&$1$'`, description: `</head><body onload="x">` })!)!;
  assert.equal(evil.split("<script").length, APP_PAGE.split("<script").length);
  assert.equal(evil.split("</head>").length, 2);
  assert.equal(metas(evil)["og:title"], "&quot;&gt;&lt;script&gt;x&lt;/script&gt;$&amp;$1$&#39;");
  assert.equal(metas(evil)["og:description"], "&lt;/head&gt;&lt;body onload=&quot;x&quot;&gt;");
  // صفحة ليست صفحة التطبيق، أو عنوان أو معرّف غير سليم: لا تعديل.
  assert.equal(injectPreview("<html><body>خطأ</body></html>", "https://istabli.web.app", ID, fields), null);
  assert.equal(injectPreview(APP_PAGE + "</head>", "https://istabli.web.app", ID, fields), null);
  assert.equal(injectPreview(APP_PAGE, 'https://x" onload="y', ID, fields), null);
  assert.equal(injectPreview(APP_PAGE, "javascript:alert(1)", ID, fields), null);
  assert.equal(injectPreview(APP_PAGE, "https://istabli.web.app", "../x", fields), null);
  for (const not of ["", "<html></html>", APP_PAGE.replace('<div id="root"', '<div id="other"'), "x".repeat(500_000), 5, null]) assert.equal(isAppPage(not), false);
});

test("the live hosting config sends /s/** and /og/** to the preview function in its region, before the app catch-all", () => {
  const config = liveConfig({ project: "istabli", region: "me-central1", supportEmail: "support@example.test" });
  assert.deepEqual(config.hosting.rewrites, [
    { source: "/s/**", function: { functionId: "stablePreview", region: "me-central1" } },
    { source: "/og/**", function: { functionId: "stablePreview", region: "me-central1" } },
    { source: "**", destination: "/index.html" },
  ]);
  assert.deepEqual([PREVIEW_FUNCTION, PREVIEW_SOURCES], ["stablePreview", ["/s/**", "/og/**"]]);
  assert.deepEqual(config.hosting.rewrites.at(-1), { source: "**", destination: "/index.html" }, "قاعدة التطبيق العامة آخر القواعد");
  // الوظيفة مصدَّرة بهذا الاسم من كود الخادم، بمنطقة FUNCTIONS_REGION كبقية الوظائف وبنداء عام.
  const index = readFileSync(join(ROOT, "functions/src/index.ts"), "utf8");
  assert.match(index, /export const stablePreview = previewFunctions\(db, options\)\.stablePreview;/);
  assert.match(index, /const options = \{\s*region: process\.env\.FUNCTIONS_REGION \|\| "us-central1",\s*maxInstances: 5,\s*invoker: "public" as const,\s*\/\/ إسطبلي \(T-147\)[^\n]*\s*memory: "1GiB" as const,\s*\};/);
  // بقية الإعداد كما كان قبل المعاينة.
  assert.deepEqual(config.functions, { source: "functions", predeploy: [] });
  assert.deepEqual(config.firestore, { rules: "firestore.rules", indexes: "firestore.indexes.json" });
  assert.deepEqual([config.hosting.public, config.hosting.appAssociation, config.hosting.ignore], [".live/dist", "NONE", ["firebase.json"]]);
  assert.deepEqual(config.hosting.headers, [
    // إسطبلي: صفحة التطبيق تُتحقق كل مرة (لا تُحفظ ساعة)، وملفات /assets/ الفريدة تبقى سنة.
    { source: "**", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    { source: "/assets/**", headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }] },
    { source: "**", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "no-referrer" }] },
    // إسطبلي: منع العرض داخل إطار موقع آخر، لكل المسارات عدا المحجوزة /__/ (إطار دخول Google).
    { regex: FRAME_PATHS, headers: [{ key: "X-Frame-Options", value: "DENY" }, { key: "Content-Security-Policy", value: "frame-ancestors 'none'" }] },
  ]);
  for (const path of ["/", "/s/st1", "/i/abc", "/stables", "/_x", "/assets/a.js", "/og/st1/logo"]) assert.match(path, new RegExp(FRAME_PATHS), path);
  for (const path of ["/__/auth/handler", "/__/auth/iframe", "/__/firebase/init.json"]) assert.doesNotMatch(path, new RegExp(FRAME_PATHS), path);
  // إسطبلي (الجولة ٢٨): اسم التطبيق في نافذة موافقة Google «Stably» (كان «Istabli»).
  assert.equal(config.auth.providers.googleSignIn.oAuthBrandDisplayName, "Stably");
  assert.deepEqual(config.auth.providers.googleSignIn.authorizedRedirectUris, ["https://istabli.firebaseapp.com/__/auth/handler", "https://istabli.web.app/__/auth/handler"]);
  // إسطبلي: رفع إعداد الدخول يفعّل البريد وكلمة المرور بجانب Google، ولا يفعّل غيرهما (لا دخول مجهول).
  assert.equal(config.auth.providers.emailPassword, true);
  assert.deepEqual(Object.keys(config.auth.providers).sort(), ["emailPassword", "googleSignIn"]);
  assert.equal("auth" in liveConfig({ project: "istabli", region: "me-central1" }), false);
  for (const project of ["", "demo-stables", "Bad Project", undefined]) assert.throws(() => liveConfig({ project, region: "me-central1" }), /معرّف المشروع/);
  // إسطبلي: إعداد الخادم إلزامي واختلاف منطقة الواجهة يوقف الرفع.
  assert.equal(functionsRegion({ FUNCTIONS_REGION: "me-central1" }, { VITE_FUNCTIONS_REGION: "me-central1" }), "me-central1");
  assert.throws(() => functionsRegion({}, { VITE_FUNCTIONS_REGION: "europe-west1" }), /FUNCTIONS_REGION/);
  assert.equal(functionsRegion({ FUNCTIONS_REGION: "me-central1" }, {}), "me-central1");
  assert.throws(() => functionsRegion(), /FUNCTIONS_REGION/);
  assert.throws(() => functionsRegion({ FUNCTIONS_REGION: "me-central1" }, { VITE_FUNCTIONS_REGION: "us-central1" }), /مختلفة/);
  assert.throws(() => functionsRegion({ FUNCTIONS_REGION: "me central1; rm" }), /غير صحيحة/);
  assert.deepEqual(parseEnv("# تعليق\nFUNCTIONS_REGION=me-central1 \nlower=x\n\nA_B=1=2"), { FUNCTIONS_REGION: "me-central1", A_B: "1=2" });
  // سكربت الرفع (خطواته في deploy-env.mjs للحي والتجربة) يكتب هذا الإعداد نفسه، ولا يعمل بلا موافقة.
  const steps = readFileSync(join(ROOT, "scripts/deploy-env.mjs"), "utf8");
  assert.match(steps, /JSON\.stringify\(liveConfig\(\{ project, region, supportEmail, publicDir \}\), null, 2\)/);
  const deploy = readFileSync(join(ROOT, "scripts/deploy-live.mjs"), "utf8");
  assert.match(deploy, /if \(process\.env\.ALLOW_LIVE_DEPLOY !== "1"\) \{[^}]*process\.exit\(1\);/);
  assert.ok(deploy.indexOf("ALLOW_LIVE_DEPLOY") < deploy.indexOf("deployEnv(\"live\""), "فحص الموافقة قبل أي كتابة");
  const qa = readFileSync(join(ROOT, "scripts/deploy-qa.mjs"), "utf8");
  assert.match(qa, /if \(process\.env\.ALLOW_QA_DEPLOY !== "1"\) \{[^}]*process\.exit\(1\);/);
  assert.ok(qa.indexOf("ALLOW_QA_DEPLOY") < qa.indexOf("deployEnv(\"qa\""), "فحص الموافقة قبل أي كتابة");
  assert.equal(liveConfig({ project: "istabli-qa", region: "me-central1", publicDir: ".qa-deploy/dist" }).hosting.public, ".qa-deploy/dist");
});

// ---------- وسيط العرض: نفس مساري الاستضافة يمران لوظيفة المعاينة في محاكي الوظائف ----------
type Seen = { method: string; url: string; headers: http.IncomingHttpHeaders };
const listen = (server: http.Server) => new Promise<number>((resolve) => server.listen(0, "127.0.0.1", () => resolve((server.address() as { port: number }).port)));
const close = (server: http.Server) => new Promise<void>((resolve) => { server.closeAllConnections?.(); server.close(() => resolve()); });
function get(port: number, path: string, options: { method?: string; headers?: Record<string, string> } = {}) {
  return new Promise<{ status: number; headers: http.IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const request = http.request({ host: "127.0.0.1", port, path, method: options.method || "GET", headers: options.headers, agent: false }, (answer) => {
      const chunks: Buffer[] = [];
      answer.on("data", (chunk) => chunks.push(chunk));
      answer.on("end", () => resolve({ status: answer.statusCode || 0, headers: answer.headers, body: Buffer.concat(chunks) }));
    });
    request.on("error", reject);
    request.end();
  });
}

test("the demo proxy forwards stable pages and their public images to the preview function, and never breaks the app when it fails", async () => {
  const dir = ".qa-results/link-preview-proxy";
  mkdirSync(join(ROOT, dir), { recursive: true });
  writeFileSync(join(ROOT, dir, "index.html"), APP_PAGE);
  writeFileSync(join(ROOT, dir, "secret.txt"), "ليس لوظيفة المعاينة");
  const seen: Seen[] = [];
  let mode: "ok" | "fail" = "ok";
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
  // خادم مصطنع مكان محاكي الوظائف.
  const functions = http.createServer((request, response) => {
    seen.push({ method: request.method || "", url: request.url || "", headers: request.headers });
    if (mode === "fail") { response.writeHead(503, { "Cache-Control": "no-store" }).end("retry"); return; }
    if (request.url!.includes("/og/")) {
      if (request.url!.includes("missing")) { response.writeHead(404, { "Cache-Control": "public, max-age=60" }).end(); return; }
      response.writeHead(200, { "Content-Type": "image/png", "Cache-Control": PREVIEW_CACHE }).end(PNG);
      return;
    }
    response.writeHead(200, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": PREVIEW_CACHE }).end("<!doctype html><title>معاينة</title>");
  });
  const functionsPort = await listen(functions);
  const ports = { auth: { port: 1 }, firestore: { port: 1 }, functions: { port: functionsPort } };
  const proxy: http.Server = await startProxy({ port: 0, app: dir, ports });
  const gated: http.Server = await startProxy({ port: 0, app: dir, ports, password: "كلمة-العرض" });
  const port = (proxy.address() as { port: number }).port, gatedPort = (gated.address() as { port: number }).port;
  try {
    // صفحة إسطبل: تمر للوظيفة بمسار الاستضافة نفسه، ومعها العنوان الظاهر للمتصفح وعنوان محلي لصفحة التطبيق، بلا بيانات دخول.
    const page = await get(port, `/s/${ID}?x=1`, { headers: { cookie: "gate=abc; session=secret", authorization: "Bearer secret", "x-preview-base": "https://attacker.example" } });
    assert.deepEqual([page.status, page.headers["content-type"], page.headers["cache-control"], page.body.toString()],
      [200, "text/html; charset=utf-8", PREVIEW_CACHE, "<!doctype html><title>معاينة</title>"]);
    assert.equal(seen.length, 1);
    assert.deepEqual([seen[0].method, seen[0].url], ["GET", `/demo-stables/us-central1/stablePreview/s/${ID}?x=1`]);
    assert.deepEqual([seen[0].headers["x-forwarded-host"], seen[0].headers["x-forwarded-proto"], seen[0].headers.cookie, seen[0].headers.authorization],
      [`127.0.0.1:${port}`, "http", undefined, undefined]);
    const base = String(seen[0].headers["x-preview-base"]);
    assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
    assert.notEqual(base, `http://127.0.0.1:${port}`);
    // والوظيفة (كما هي في المحاكي) تقبل هذين العنوانين.
    assert.deepEqual(siteOrigins(seen[0].headers, "demo-stables", true), { site: `http://127.0.0.1:${port}`, base });
    // العنوان الداخلي يقدّم صفحة التطبيق وحدها.
    const basePort = Number(new URL(base).port);
    const appPage = await get(basePort, "/index.html");
    assert.deepEqual([appPage.status, appPage.headers["content-type"], appPage.body.toString()], [200, "text/html; charset=utf-8", APP_PAGE]);
    for (const other of ["/", "/secret.txt", "/index.html?x=1", "/assets/x.js", `/s/${ID}`, "/__gate", "/../index.html"])
      assert.equal((await get(basePort, other)).status, 404, other);
    assert.equal((await get(basePort, "/index.html", { method: "POST" })).status, 404);
    // خلف نفق HTTPS: البروتوكول الظاهر يصل للوظيفة.
    await get(port, `/s/${ID}`, { headers: { host: "demo.example.test", "x-forwarded-proto": "https" } });
    assert.deepEqual([seen[1].headers["x-forwarded-host"], seen[1].headers["x-forwarded-proto"]], ["demo.example.test", "https"]);
    // الصورة العامة: تمر كما هي (بايتاتها ونوعها)، وغير الموجودة 404.
    const image = await get(port, `/og/${ID}/logo?v=3`);
    assert.deepEqual([image.status, image.headers["content-type"], image.body.equals(PNG)], [200, "image/png", true]);
    assert.equal(seen[2].url, `/demo-stables/us-central1/stablePreview/og/${ID}/logo?v=3`);
    assert.equal((await get(port, `/og/missing_stable/cover`)).status, 404);
    assert.equal((await get(port, `/s/${ID}`, { method: "HEAD" })).status, 200);
    assert.equal(seen.at(-1)!.method, "HEAD");
    // ما ليس مسار معاينة سليماً لا يصل للوظيفة: صفحة التطبيق كما كانت، وغير GET مرفوض.
    const before = seen.length;
    for (const path of ["/s/abc", `/s/${ID}/extra`, "/s/%3Cscript%3E", `/s/${ID}%2F..`, "/s/", "/stables", "/", `/og/${ID}`, `/og/${ID}/logo/x`]) {
      const answer = await get(port, path);
      assert.deepEqual([answer.status, answer.body.toString()], [200, APP_PAGE], path);
    }
    assert.equal((await get(port, `/og/${ID}/banner.png`)).status, 404);
    assert.equal((await get(port, `/s/${ID}`, { method: "POST" })).status, 404);
    assert.equal((await get(port, `/og/${ID}/logo`, { method: "DELETE" })).status, 404);
    assert.equal(seen.length, before, "لم يصل للوظيفة شيء من المسارات الخاطئة");
    // بوابة كلمة العرض قبل كل شيء: بلا كلمة لا يمر الطلب للوظيفة، وصفحة التطبيق الداخلية للوظيفة لا تحتاجها.
    assert.equal((await get(gatedPort, `/s/${ID}`)).status, 401);
    assert.equal((await get(gatedPort, `/og/${ID}/logo`)).status, 401);
    assert.equal(seen.length, before);
    // الوظيفة تعثرت أو توقفت: صفحة الإسطبل تفتح التطبيق كما كانت (بلا حفظ)، والصورة تفشل وحدها.
    mode = "fail";
    const failed = await get(port, `/s/${ID}`);
    assert.deepEqual([failed.status, failed.headers["cache-control"], failed.body.toString()], [200, "no-cache", APP_PAGE]);
    assert.equal((await get(port, `/og/${ID}/logo`)).status, 503);
    await close(functions);
    const down = await get(port, `/s/${ID}`);
    assert.deepEqual([down.status, down.body.toString()], [200, APP_PAGE]);
    assert.equal((await get(port, `/og/${ID}/logo`)).status, 502);
  } finally {
    await close(proxy); await close(gated);
    if (functions.listening) await close(functions);
  }
});
