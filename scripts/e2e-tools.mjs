// أدوات الشاشة المشتركة بين تجارب التطبيق الحقيقي على المحاكي (ui-e2e.mjs وsend-loss-e2e.mjs).
import { createRequire } from "node:module";
const { plain } = createRequire(import.meta.url)("./layers-ui-check.cjs");
export const H = 3600_000;
export const flat = (text) => plain(text).replace(/\s+/g, " ").trim();
export const riyadhDay = (ms = Date.now()) => new Date(ms + 3 * H).toISOString().slice(0, 10);
export const addDays = (date, n) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
export const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const exact = (s) => new RegExp(`^\\s*${escapeRe(s)}\\s*$`);
export const startsWith = (s) => new RegExp(`^\\s*${escapeRe(s)}`);
/** الخادم يكتب داخل معاملة قبل أن يرد، لكن نعيد المحاولة قليلاً تحسباً لتأخر الشاشة عن الرد. */
export async function eventually(fn, timeout = 15000) {
  const end = Date.now() + timeout;
  for (;;) {
    try { return await fn(); } catch (e) { if (Date.now() > end) throw e; await sleep(300); }
  }
}
export const button = (scope, name) => scope.getByRole("button", { name, exact: true });
export const dialog = (page, name) => page.getByRole("dialog", { name, exact: true });
export const namedCard = (page, name) => page.locator("section.card").filter({ has: page.getByRole("heading", { name, exact: true }) });
export const mainNav = (page) => page.getByRole("navigation", { name: "التنقل الرئيسي" });
/**
 * يغلق «ما الجديد» ويتخطى الجولة (يظهران واحداً بعد الآخر). إن ظهرا معاً فالجولة فوق، فتُتخطى أولاً.
 * يعيد هل ظهرت الجولة، وهل فُتحت فوق «ما الجديد» (عيب: المقصود أن تأتي بعده).
 */
export async function dismissIntro(page) {
  let quiet = 0, overlapped = false, tourSeen = false;
  for (let i = 0; i < 40 && quiet < 4; i++) {
    const release = page.getByRole("dialog", { name: /^ما الجديد في/ });
    const skip = page.locator(".tour-skip");
    const [releaseShown, tourShown] = [await release.isVisible(), await skip.isVisible()];
    if (releaseShown && tourShown) overlapped = true;
    if (tourShown) { tourSeen = true; await skip.click(); quiet = 0; }
    else if (releaseShown) { await release.getByRole("button", {name:/^(إغلاق|رجوع)$/}).click(); quiet = 0; }
    else quiet++;
    await sleep(400);
  }
  return { overlapped, tourSeen };
}
