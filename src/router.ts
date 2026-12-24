// إسطبلي (المرحلة ٣): موجّه صغير لمسارات ما قبل الدخول (/stables، /s/<id>، /i/<token>، /platform، /about).
// كل ما عداها هو التطبيق نفسه. بلا مكتبة: عنوان الصفحة هو الحالة.
import { useEffect, useState } from "react";
import { parseRoute, type Route } from "./layer-links";

const listeners = new Set<() => void>();
/** إسطبلي (العطل 60): كم صفحة فُتحت داخل التطبيق قبل الحالية، محفوظ مع عنوانها، فزر رجوع أندرويد يعرف هل قبلها صفحة. */
export const routeDepth = () => Number(history.state?.stablesDepth) || 0;
export function navigate(path: string, replace = false) {
  // إسطبلي (E-27): علامة نافذة مفتوحة في المتصفح (browser-back) تصير سطر الصفحة الجديدة، فلا يبقى في السجل سطر لا يفعل شيئًا.
  if (path !== location.pathname + location.search) history[replace || history.state?.stablesOverlay ? "replaceState" : "pushState"]({ stablesDepth: routeDepth() + (replace ? 0 : 1) }, "", path);
  listeners.forEach((fn) => fn());
  window.scrollTo(0, 0);
}
export function useRoute(): Route {
  const [path, setPath] = useState(location.pathname);
  useEffect(() => {
    const update = () => setPath(location.pathname);
    listeners.add(update);
    window.addEventListener("popstate", update);
    return () => { listeners.delete(update); window.removeEventListener("popstate", update); };
  }, []);
  return parseRoute(path);
}
// ما اختاره صاحب الحساب في شاشة الترحيب، وما ينتظره بعد الدخول لإسطبل. يحدد مسار البداية فقط، ولا يمنح شيئاً.
const read = (key: string) => { try { return sessionStorage.getItem(key) || ""; } catch { return ""; } };
const write = (key: string, value: string) => { try { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); } catch {} };
export const startIntent = { get: () => read("stables.intent"), set: (value: "" | "stable" | "owner") => write("stables.intent", value) };
/** بعد فتح الإسطبل: افتح الحجز أو طلب الإيواء وفق الزر الذي اختاره الزائر. */
// إسطبلي: مربوط بمعرّف الإسطبل الذي طُلب منه، فلا يُفتح النموذج في إسطبل آخر إن تعذر الدخول أو بُدّل الإسطبل.
export const afterEnter = {
  get: (stableId?: string | null) => {
    const [what, sid] = read("stables.after").split(":");
    return (what === "request" || what === "wait" || what === "book") && sid && sid === stableId ? what : "";
  },
  set: (value: "" | "request" | "wait" | "book", stableId = "") => write("stables.after", value && stableId ? `${value}:${stableId}` : ""),
};
