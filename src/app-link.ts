import { parseRoute } from "./layer-links";

/** إسطبلي (العطل 64، D-131): رابط الدعوة وصفحة الإسطبل اللذان يفتحهما أندرويد في التطبيق (AndroidManifest: ‎/i/‎ و‎/s/‎ على موقع البيئة نفسها).
 *  يعيد المسار داخل التطبيق، أو "" لرابط موقع آخر أو مسار لا نستقبله. الرابط لا يُكتب في أي سجل. */
export function appLinkPath(url: unknown, origin: string): string {
  let link: URL;
  try { link = new URL(String(url || "")); if (link.protocol !== "https:" || link.host !== new URL(origin).host) return ""; } catch { return ""; }
  const route = parseRoute(link.pathname);
  if (route.name === "stable") return "/s/" + route.id;
  return route.name === "invite" && /^[A-Za-z0-9_-]{43}$/.test(route.token) ? "/i/" + route.token : "";
}

const KEY = "stables.invite.open", DAY = 86400000;
type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;
/** الدعوة المفتوحة من رابط تبقى على الجهاز يومًا حتى تُقبل أو تُترك: من يخرج ليؤكد بريده ويغلق أندرويد التطبيق يعود إليها. */
export const openInvite = {
  keep(path: string, now = Date.now(), store: Store = localStorage) { if (path.startsWith("/i/")) try { store.setItem(KEY, JSON.stringify({ path, at: now })); } catch { /* بلا تخزين: تبقى مفتوحة ما دام التطبيق مفتوحًا. */ } },
  read(now = Date.now(), store: Store = localStorage): string {
    try {
      const { path, at } = JSON.parse(store.getItem(KEY) || "{}");
      if (typeof path === "string" && /^\/i\/[A-Za-z0-9_-]{43}$/.test(path) && now - Number(at) < DAY && now >= Number(at)) return path;
    } catch { /* محفوظ غير مفهوم: كأنه غير موجود. */ }
    return "";
  },
  clear(store: Store = localStorage) { try { store.removeItem(KEY); } catch { /* لا شيء محفوظ. */ } },
};
