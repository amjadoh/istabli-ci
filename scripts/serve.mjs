// وسيط العرض: عنوان واحد يقدّم التطبيق ويمرّر للمحاكي المحلي ما يحتاجه المتصفح فقط.
// منافذ المحاكي تبقى محلية (127.0.0.1)، وواجهات إدارة المحاكي لا تمر من هنا.
import http from "node:http";
import { createHash, timingSafeEqual } from "node:crypto";
import { createReadStream, existsSync, readFileSync, statSync } from "node:fs";
import { extname, join, normalize, sep } from "node:path";
import { PROJECT, root } from "./env.mjs";

const TYPES = {
  ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8", ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json; charset=utf-8", ".svg": "image/svg+xml",
  ".png": "image/png", ".apk": "application/vnd.android.package-archive", ".jpg": "image/jpeg", ".woff2": "font/woff2", ".woff": "font/woff",
  ".ico": "image/x-icon", ".txt": "text/plain; charset=utf-8",
};
const SECURITY = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};

const same = (a, b) => {
  const [x, y] = [createHash("sha256").update(a).digest(), createHash("sha256").update(b).digest()];
  return timingSafeEqual(x, y);
};
const gatePage = (next, wrong) => `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>عرض تجريبي خاص</title>
<style>body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#FAF6EF;color:#2A1F18;font-family:system-ui,sans-serif}
form{width:min(88vw,340px);display:grid;gap:14px;text-align:center}input,button{font:inherit;padding:14px 16px;border-radius:14px;border:1.5px solid #E6DCCD}
button{background:#8C4F27;color:#fff;border:0;font-weight:600}p{margin:0;color:#786759}.wrong{color:#AE3B29}</style></head>
<body><form method="post" action="/__gate?next=${encodeURIComponent(next)}"><h1>عرض تجريبي خاص</h1>
<p>بيانات مصطنعة للتجربة فقط. اكتب كلمة العرض للمتابعة.</p>${wrong ? '<p class="wrong">الكلمة غير صحيحة. حاول مرة أخرى.</p>' : ""}
<input name="password" type="password" autocomplete="current-password" placeholder="كلمة العرض" autofocus required>
<button>ادخل العرض</button></form></body></html>`;

/**
 * password: حين يُتاح العرض عبر الإنترنت، كل الطلبات (التطبيق والمحاكي) تمر من بوابة بكلمة عرض أولاً.
 * ports: منافذ المحاكيات مباشرة بدل ملف الإعداد (للاختبارات التي تضع خادماً مصطنعاً مكان المحاكي).
 */
export async function startProxy({ port, host = "127.0.0.1", config = "firebase.json", password = "", app = "dist", ports }) {
  const emulators = ports || JSON.parse(readFileSync(join(root, config), "utf8")).emulators;
  const dist = join(root, app);
  // إسطبلي: معاينة رابط صفحة الإسطبل كما في الاستضافة الحقيقية (scripts/live-config.mjs): المساران /s/<المعرّف>
  // و /og/<المعرّف>/<logo|cover> يمران لوظيفة stablePreview في محاكي الوظائف، فتعيد صفحة التطبيق بوسوم الإسطبل المنشور
  // وصورته العامة. الوظيفة تجلب صفحة التطبيق من منفذ محلي داخلي لا يقدّم إلا index.html (فلا تصطدم ببوابة كلمة العرض).
  const PREVIEW = /^\/(?:s\/[A-Za-z0-9_-]{6,64}\/?|og\/[A-Za-z0-9_-]{6,64}\/(?:logo|cover))$/;
  const baseServer = http.createServer((request, response) => {
    if (request.method === "GET" && request.url === "/index.html" && existsSync(join(dist, "index.html"))) {
      response.writeHead(200, { ...SECURITY, "Content-Type": TYPES[".html"], "Cache-Control": "no-cache" });
      createReadStream(join(dist, "index.html")).pipe(response);
    } else response.writeHead(404, SECURITY).end();
  });
  await new Promise((resolve, reject) => {
    baseServer.once("error", reject);
    baseServer.listen(0, "127.0.0.1", resolve);
  });
  baseServer.unref();
  const baseOrigin = `http://127.0.0.1:${baseServer.address().port}`;
  const routes = [
    [/^\/(identitytoolkit|securetoken)\.googleapis\.com\//, emulators.auth.port],
    [new RegExp(`^/(google\\.firestore\\.v1\\.Firestore/|v1/projects/${PROJECT}/databases/)`), emulators.firestore.port],
    [new RegExp(`^/${PROJECT}/us-central1/[A-Za-z]+$`), emulators.functions.port],
    // صفحة اختيار حساب Google المصطنع من محاكي الدخول، لزر «تسجيل الدخول باستخدام Google» في العرض.
    // قراءة فقط (GET)؛ بقية مسارات إدارة المحاكي (/emulator/v1/...) لا تمر من هنا.
    [/^\/emulator\/auth\/(handler|iframe)$/, emulators.auth.port, ["GET", "HEAD"]],
  ];

  // اتصال جديد لكل طلب: إعادة استخدام اتصال أغلقه المحاكي تسبب أخطاء متقطعة.
  const agent = new http.Agent({ keepAlive: false });

  function forward(request, response, target) {
    // «Bearer owner» مفتاح إدارة خاص بالمحاكي يتجاوز القواعد: لا يمر من الوسيط.
    if (/^\s*Bearer\s+owner\s*$/i.test(request.headers.authorization || "")) {
      response.writeHead(403, SECURITY).end();
      return;
    }
    const upstream = http.request(
      {
        agent, host: "127.0.0.1", port: target, method: request.method, path: request.url,
        headers: { ...request.headers, host: `127.0.0.1:${target}` },
      },
      (answer) => {
        response.writeHead(answer.statusCode || 502, answer.headers);
        answer.pipe(response);
      },
    );
    upstream.on("error", () => {
      if (!response.headersSent) response.writeHead(502, SECURITY);
      response.end();
    });
    // أغلق المتصفح الطلب (مثل انتهاء استماع): أغلق الطرف الآخر أيضاً.
    response.on("close", () => upstream.destroy());
    request.pipe(upstream);
  }

  function serveFile(response, file, cache) {
    response.writeHead(200, {
      ...SECURITY,
      "Content-Type": TYPES[extname(file)] || "application/octet-stream",
      "Cache-Control": cache,
    });
    createReadStream(file).pipe(response);
  }

  /** طلب معاينة (صفحة إسطبل أو صورتها العامة) إلى وظيفة stablePreview. إن تعذرت الوظيفة تُقدَّم صفحة التطبيق كما هي. */
  function preview(request, response, url) {
    const page = url.pathname.startsWith("/s/");
    const fallback = () => {
      if (response.headersSent) return response.end();
      if (page) serveFile(response, join(dist, "index.html"), "no-cache");
      else response.writeHead(502, SECURITY).end();
    };
    const target = emulators.functions.port;
    // العنوان الظاهر للمتصفح (لروابط المعاينة)، والعنوان الداخلي لصفحة التطبيق. لا تمر بيانات الدخول للوظيفة.
    const headers = {
      ...request.headers, host: `127.0.0.1:${target}`,
      "x-forwarded-host": request.headers.host || "",
      "x-forwarded-proto": request.headers["x-forwarded-proto"] === "https" ? "https" : "http",
      "x-preview-base": baseOrigin,
    };
    delete headers.cookie;
    delete headers.authorization;
    const upstream = http.request(
      { agent, host: "127.0.0.1", port: target, method: request.method, path: `/${PROJECT}/us-central1/stablePreview${url.pathname}${url.search}`, headers },
      (answer) => {
        if (page && answer.statusCode !== 200) {
          answer.resume();
          return fallback();
        }
        response.writeHead(answer.statusCode || 502, answer.headers);
        answer.pipe(response);
      },
    );
    upstream.setTimeout(15000, () => upstream.destroy(new Error("timeout")));
    upstream.on("error", fallback);
    response.on("close", () => upstream.destroy());
    upstream.end();
  }

  const pass = password ? createHash("sha256").update(`gate:${password}`).digest("hex") : "";
  let wrongTries = [];

  /** يعيد true إن اكتمل الرد هنا (الطلب لم يتجاوز البوابة). */
  function gate(request, response, url) {
    if (!pass) return false;
    const cookie = /(?:^|;\s*)gate=([0-9a-f]{64})/.exec(request.headers.cookie || "")?.[1] || "";
    if (cookie && same(cookie, pass)) return false;
    const safeNext = (value) => (typeof value === "string" && /^\/(?!\/)/.test(value) ? value : "/");
    if (request.method === "POST" && url.pathname === "/__gate") {
      const now = Date.now();
      wrongTries = wrongTries.filter((at) => now - at < 10 * 60 * 1000);
      if (wrongTries.length >= 20) {
        response.writeHead(429, { ...SECURITY, "Retry-After": "600" }).end();
        return true;
      }
      let body = "";
      request.on("data", (chunk) => {
        if (body.length < 2000) body += chunk;
      });
      request.on("end", () => {
        const next = safeNext(url.searchParams.get("next"));
        if (same(new URLSearchParams(body).get("password") || "", password)) {
          response.writeHead(303, {
            ...SECURITY,
            Location: next,
            "Set-Cookie": `gate=${pass}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${request.headers["x-forwarded-proto"] === "https" ? "; Secure" : ""}`,
          }).end();
        } else {
          wrongTries.push(now);
          response.writeHead(401, { ...SECURITY, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(gatePage(next, true));
        }
      });
      return true;
    }
    if (request.method === "GET" && (request.headers.accept || "").includes("text/html"))
      response.writeHead(401, { ...SECURITY, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" }).end(gatePage(safeNext(url.pathname), false));
    else response.writeHead(401, SECURITY).end();
    return true;
  }

  const server = http.createServer((request, response) => {
    let pathname;
    let url;
    try {
      url = new URL(request.url, "http://local");
      pathname = decodeURIComponent(url.pathname);
    } catch {
      response.writeHead(400, SECURITY).end();
      return;
    }
    if (gate(request, response, url)) return;
    if (PREVIEW.test(url.pathname) && (request.method === "GET" || request.method === "HEAD")) return preview(request, response, url);
    const route = routes.find(([pattern, , methods]) => pattern.test(pathname) && (!methods || methods.includes(request.method)));
    if (route) return forward(request, response, route[1]);
    if (request.method !== "GET" && request.method !== "HEAD") {
      response.writeHead(404, SECURITY).end();
      return;
    }
    const file = normalize(join(dist, pathname));
    if (file.startsWith(dist + sep) && existsSync(file) && statSync(file).isFile())
      return serveFile(response, file, pathname.startsWith("/assets/") ? "public, max-age=31536000, immutable" : "no-cache");
    // ملف غير موجود (له امتداد) أو مسار محاكي غير مسموح: 404. غير ذلك صفحة التطبيق.
    if (extname(pathname) || /^\/(emulator|__)\//.test(pathname)) {
      response.writeHead(404, SECURITY).end();
      return;
    }
    serveFile(response, join(dist, "index.html"), "no-cache");
  });
  server.on("close", () => baseServer.close());
  return new Promise((resolve, reject) => {
    server.once("error", (error) => { baseServer.close(); reject(error); });
    server.listen(port, host, () => resolve(server));
  });
}
