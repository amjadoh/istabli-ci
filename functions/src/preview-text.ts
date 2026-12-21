// إسطبلي: معاينة رابط صفحة الإسطبل العامة (العنوان والوصف والصورة التي يعرضها واتساب وتلقرام عند لصق الرابط).
// منطق نصي خالص بلا قاعدة بيانات ولا شبكة: المسارات، العنوان المسموح لجلب صفحة التطبيق منه، الحقول المسموحة
// من النسخة العامة، وبناء الوسوم مع ترميز كل نص. الوظيفة نفسها في preview.ts.
import { STABLE_ID } from "./access";

/** تخزين قصير عند الشبكة والمتصفح: سحب الصفحة أو تعديلها يظهر في المعاينة خلال دقائق. */
export const PREVIEW_CACHE = "public, max-age=300, s-maxage=600";
export const PREVIEW_KINDS = ["logo", "cover"] as const;
export type PreviewKind = (typeof PREVIEW_KINDS)[number];
export type PreviewRoute =
  | { kind: "page"; id: string }
  | { kind: "image"; id: string; image: PreviewKind }
  | { kind: "other" };

/** /s/<معرّف الإسطبل> صفحة، و /og/<المعرّف>/<logo|cover> صورتها العامة. أي شيء آخر (ومنه معرّف بصيغة خاطئة) ليس لنا. */
export function previewRoute(path: unknown): PreviewRoute {
  const text = typeof path === "string" ? path : "";
  const page = /^\/s\/([^/]+)\/?$/.exec(text);
  if (page) return STABLE_ID.test(page[1]) ? { kind: "page", id: page[1] } : { kind: "other" };
  const image = /^\/og\/([^/]+)\/(logo|cover)$/.exec(text);
  if (image && STABLE_ID.test(image[1])) return { kind: "image", id: image[1], image: image[2] as PreviewKind };
  return { kind: "other" };
}

const PROJECT_ID = /^[a-z][a-z0-9-]{4,28}[a-z0-9]$/;
const LOOPBACK_HOST = /^(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;
const LOOPBACK_ORIGIN = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d{1,5})?$/;
const HOST = /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*(?::\d{1,5})?$/;
const header = (headers: Record<string, unknown> | undefined, name: string) => {
  const value = headers?.[name];
  return String((Array.isArray(value) ? value[0] : value) ?? "").split(",")[0].trim().toLowerCase();
};

/**
 * عنوان الموقع الذي تُبنى عليه روابط المعاينة (site)، والعنوان الذي تُجلب منه صفحة التطبيق (base).
 * في المشروع الحقيقي: عنوانا الاستضافة فقط (‎<المشروع>.web.app و‎<المشروع>.firebaseapp.com)؛ أي عنوان آخر في الطلب
 * يُتجاهل ويُستعمل العنوان الأساسي، فلا تجلب الوظيفة شيئاً من عنوان يختاره صاحب الطلب.
 * في المحاكي المحلي فقط: العنوان المحلي (localhost) مقبول، ووسيط العرض يرسل العنوان الظاهر للمتصفح
 * ومعه عنواناً محلياً داخلياً تُجلب منه صفحة التطبيق (x-preview-base).
 */
export function siteOrigins(headers: Record<string, unknown> | undefined, project: string, emulator: boolean): { site: string; base: string } | null {
  const host = header(headers, "x-forwarded-host") || header(headers, "host");
  if (!emulator) {
    if (!PROJECT_ID.test(project)) return null;
    const allowed = [`${project}.web.app`, `${project}.firebaseapp.com`];
    const site = `https://${allowed.includes(host) ? host : allowed[0]}`;
    return { site, base: site };
  }
  if (!HOST.test(host)) return null;
  const local = LOOPBACK_HOST.test(host);
  const site = `${!local && header(headers, "x-forwarded-proto") === "https" ? "https" : "http"}://${host}`;
  const hint = header(headers, "x-preview-base");
  return { site, base: LOOPBACK_ORIGIN.test(hint) ? hint : local ? site : "" };
}

/** ترميز كل نص يدخل الصفحة: لا يخرج من خاصية الوسم ولا يفتح وسماً. */
const ENTITIES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
export const escapeHtml = (text: string) => String(text).replace(/[&<>"']/g, (ch) => ENTITIES[ch]);

/** نص سطر واحد بلا رموز تحكم ولا رموز اتجاه مخفية، وبطول محدود (بالحروف لا بأنصافها). */
function line(value: unknown, max: number): string {
  if (typeof value !== "string") return "";
  const clean = value.replace(/[\u0000-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]+/g, " ").replace(/\s+/g, " ").trim();
  const letters = Array.from(clean);
  return letters.length > max ? letters.slice(0, max - 1).join("").trimEnd() + "…" : clean;
}
const version = (value: unknown) => (typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : 0);

export type PreviewFields = { name: string; city: string; district: string; description: string; logo: number; cover: number };
/** الحقول المسموحة فقط من النسخة العامة المنشورة (لا رقم واتساب ولا موقع ولا أي حقل آخر). بلا اسم لا معاينة. */
export function previewFields(stable: Record<string, unknown> | undefined): PreviewFields | null {
  if (!stable) return null;
  const name = line(stable.name, 80);
  if (!name) return null;
  return {
    name, city: line(stable.city, 60), district: line(stable.district, 60), description: line(stable.description, 200),
    logo: version(stable.logo), cover: version(stable.cover),
  };
}

const OWN_TAG = /[ \t]*<meta\s+(?:property|name)\s*=\s*["'](?:og:[^"']*|twitter:[^"']*|description)["'][^>]*>[ \t]*\r?\n?/gi;
/** اسم الموقع كما كتبته صفحة التطبيق نفسها (og:site_name)، فلا يتكرر اسم الهوية في كود الخادم. */
export function siteName(html: string): string {
  const tag = /<meta\s+property\s*=\s*["']og:site_name["']\s+content\s*=\s*["']([^"'<>]{1,60})["']/i.exec(html);
  return tag ? tag[1].trim() : "";
}

/**
 * صفحة التطبيق نفسها وقد وُضعت في رأسها وسوم المعاينة لهذا الإسطبل (بدل الوسوم العامة والعنوان العام).
 * تعيد null إن لم تكن الصفحة صفحة التطبيق المتوقعة، فتُرسل كما هي.
 */
export function injectPreview(html: string, site: string, id: string, fields: PreviewFields): string | null {
  if (!STABLE_ID.test(id) || !/^https?:\/\/[a-z0-9.:-]+$/.test(site) || (html.match(/<\/head>/gi) || []).length !== 1) return null;
  const brand = siteName(html);
  const place = [fields.city, fields.district].filter(Boolean).join("، ");
  const title = brand ? `${fields.name} | ${brand}` : fields.name;
  const description = fields.description || [fields.name, place].filter(Boolean).join(" · ");
  const url = `${site}/s/${id}`;
  const image = fields.cover ? `${site}/og/${id}/cover?v=${fields.cover}`
    : fields.logo ? `${site}/og/${id}/logo?v=${fields.logo}` : `${site}/brand/stably-og.jpg`;
  const meta = (key: "property" | "name", name: string, content: string) => `    <meta ${key}="${name}" content="${escapeHtml(content)}" />`;
  const tags = [
    `    <title>${escapeHtml(title)}</title>`,
    meta("name", "description", description),
    ...(brand ? [meta("property", "og:site_name", brand)] : []),
    meta("property", "og:type", "website"),
    meta("property", "og:locale", "ar_SA"),
    meta("property", "og:title", fields.name),
    meta("property", "og:description", description),
    meta("property", "og:url", url),
    meta("property", "og:image", image),
    meta("name", "twitter:card", fields.cover ? "summary_large_image" : "summary"),
    meta("name", "twitter:title", fields.name),
    meta("name", "twitter:description", description),
    meta("name", "twitter:image", image),
  ].join("\n");
  // دوال الاستبدال (لا نصوص): اسم فيه «$&» لا يُفسَّر نمطاً.
  const stripped = html.replace(OWN_TAG, "").replace(/[ \t]*<title>[\s\S]*?<\/title>[ \t]*\r?\n?/i, "");
  return stripped.replace(/[ \t]*<\/head>/i, () => `${tags}\n  </head>`);
}

/** هل هذا النص صفحة التطبيق فعلاً (لا صفحة خطأ ولا شيء آخر)؟ */
export const isAppPage = (html: unknown): html is string =>
  typeof html === "string" && html.length > 200 && html.length <= 400_000 && /<div id="root"/.test(html) && (html.match(/<\/head>/gi) || []).length === 1;
