// إسطبلي: معاينة رابط صفحة الإسطبل العامة. /s/<المعرّف> مسار داخل التطبيق، فمن يجلب الرابط آلياً (واتساب، تلقرام)
// لا يرى إلا الصفحة العامة للتطبيق. هذه الوظيفة تقدّم صفحة التطبيق نفسها (index.html) وقد وُضع في رأسها عنوان
// الإسطبل ووصفه وصورته من النسخة العامة المنشورة publicStables/{id} وحدها، وتقدّم صورته العامة برابط حقيقي.
// • لا تقرأ إلا publicStables/{id} وصورتيه (وهما مقروءتان للعامة أصلاً). لا تسجيل دخول ولا بيانات داخلية.
// • الإسطبل غير المنشور (أو المسحوب أو الموقوف، أو معرّف بصيغة خاطئة) يأخذ صفحة التطبيق كما هي برد 200،
//   فيفتح التطبيق كما كان ويقرر هو ما يعرضه.
// • صفحة التطبيق تُجلب من عنوان الاستضافة نفسه (من قائمة مسموحة) وتُحفظ في الذاكرة لحظات.
import type { Firestore } from "firebase-admin/firestore";
import { onRequest } from "firebase-functions/v2/https";
import { publicPath, publicImagePath } from "./stables";
import { sniffImage } from "./layer-text";
import { logFailure } from "./localized-error";
import { PREVIEW_CACHE, previewRoute, siteOrigins, previewFields, injectPreview, isAppPage, type PreviewKind } from "./preview-text";

const BASE_TTL_MS = 60_000, BASE_TIMEOUT_MS = 5_000;
const bases = new Map<string, { html: string; at: number }>();
/** صفحة التطبيق من الاستضافة، محفوظة في الذاكرة دقيقة. عند تعذر الجلب تُستعمل آخر نسخة محفوظة إن وُجدت. */
async function appPage(origin: string): Promise<string | null> {
  const kept = bases.get(origin);
  if (kept && Date.now() - kept.at < BASE_TTL_MS) return kept.html;
  try {
    const answer = await fetch(`${origin}/index.html`, {
      redirect: "error", signal: AbortSignal.timeout(BASE_TIMEOUT_MS), headers: { accept: "text/html" },
    });
    const html = answer.ok && /^text\/html\b/i.test(answer.headers.get("content-type") || "") ? await answer.text() : "";
    if (isAppPage(html)) {
      if (bases.size >= 8) bases.clear();
      bases.set(origin, { html, at: Date.now() });
      return html;
    }
  } catch {
    // يُستعمل المحفوظ إن وُجد.
  }
  return kept?.html ?? null;
}
const projectId = () => {
  if (process.env.GCLOUD_PROJECT) return process.env.GCLOUD_PROJECT;
  try { return String(JSON.parse(process.env.FIREBASE_CONFIG || "{}").projectId || ""); } catch { return ""; }
};
// إسطبلي: صفحة المعاينة هي صفحة التطبيق نفسها؛ لا تُعرض داخل إطار موقع آخر.
const SAFE = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "no-referrer", "X-Frame-Options": "DENY", "Content-Security-Policy": "frame-ancestors 'none'" };
// تعذر جلب صفحة التطبيق (نادر): صفحة صغيرة تعيد المحاولة بنفسها، ولا تُحفظ في أي مكان.
const RETRY_PAGE = '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta http-equiv="refresh" content="3"><title>…</title></head><body></body></html>';

export function previewFunctions(db: Firestore, options: Record<string, any>) {
  async function image(id: string, kind: PreviewKind) {
    // الصورة للنسخة المنشورة الحالية فقط: وثيقة النسخة العامة موجودة وتشير لصورة، والمحتوى صورة فعلاً.
    const [stable, file] = await db.getAll(db.doc(publicPath(id)), db.doc(publicImagePath(id, kind)));
    const published = stable.exists && Number(stable.data()?.[kind] || 0) > 0;
    const data = published && file.exists ? file.data()?.data : undefined;
    const bytes = data ? Buffer.from(data) : null;
    const contentType = bytes ? sniffImage(bytes) : null;
    return bytes && contentType ? { bytes, contentType } : null;
  }
  const stablePreview = onRequest(options, async (req, res) => {
    if (req.method !== "GET" && req.method !== "HEAD") {
      res.status(405).set({ ...SAFE, Allow: "GET, HEAD", "Cache-Control": "no-store" }).end();
      return;
    }
    const route = previewRoute(req.path);
    if (route.kind === "image") {
      let found: Awaited<ReturnType<typeof image>> = null, failed = false;
      try { found = await image(route.id, route.image); } catch (e) { logFailure("stablePreview image", e); failed = true; }
      if (!found) {
        res.status(failed ? 503 : 404).set({ ...SAFE, "Cache-Control": failed ? "no-store" : "public, max-age=60" }).end();
        return;
      }
      res.status(200).set({
        ...SAFE, "Content-Type": found.contentType, "Content-Length": String(found.bytes.length), "Cache-Control": PREVIEW_CACHE,
        "Content-Disposition": "inline", "Content-Security-Policy": "default-src 'none'", "Cross-Origin-Resource-Policy": "cross-origin",
      }).send(found.bytes);
      return;
    }
    const origins = siteOrigins(req.headers, projectId(), process.env.FUNCTIONS_EMULATOR === "true");
    const page = origins?.base ? await appPage(origins.base) : null;
    if (!origins || !page) {
      res.status(503).set({ ...SAFE, "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "Retry-After": "3" }).send(RETRY_PAGE);
      return;
    }
    let html = page, cache = PREVIEW_CACHE;
    if (route.kind === "page") {
      try {
        const snap = await db.doc(publicPath(route.id)).get();
        const fields = previewFields(snap.exists ? snap.data() : undefined);
        if (fields) html = injectPreview(page, origins.site, route.id, fields) ?? page;
      } catch (e) {
        logFailure("stablePreview page", e);
        // تعذرت قراءة النسخة العامة: صفحة التطبيق كما هي، بلا حفظ، فتُعاد المحاولة مع الطلب التالي.
        cache = "no-store";
      }
    }
    res.status(200).set({ ...SAFE, "Content-Type": "text/html; charset=utf-8", "Cache-Control": cache }).send(html);
  });
  return { stablePreview };
}
