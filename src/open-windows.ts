// إسطبلي (الأعطال 58 و60 و61، D-131): كل نافذة مفتوحة تسجّل نفسها هنا، فزر رجوع أندرويد وضغط الإشعار والرابط يغلقونها كلها بطريقة واحدة،
// ولو فُتحت من شاشة لا يعرفها App (دليل الإسطبلات، صافي الخيل، معاينة الرسالة). منطق خالص بلا React.
export type OpenWindow = {
  /** يطلب الإغلاق: false = بقيت (أثناء الحفظ، أو تسأل عن مكتوب لم يُحفظ). */
  close: () => boolean;
  /** نجح حفظ وبقيت النافذة: ما فيها صار محفوظًا. */
  saved?: () => void;
};
const open: OpenWindow[] = [];
let waiting: { run: () => void; kept?: () => void } | null = null;

export const openWindowCount = () => open.length;
const watchers = new Set<() => void>();
/** يُستدعى كلما فُتحت نافذة أو أُغلقت، ولو من شاشة لا يعرفها App (الدليل، صافي الخيل، معاينة الرسالة). */
export const watchWindows = (fn: () => void) => { watchers.add(fn); return () => { watchers.delete(fn); }; };
const changed = () => { for (const fn of [...watchers]) fn(); };
export function registerWindow(win: OpenWindow) {
  open.push(win);
  changed();
  return () => {
    const at = open.indexOf(win);
    if (at < 0) return;
    open.splice(at, 1);
    changed();
    // إجراء ينتظر (إشعار ضُغط ونافذة تسأل): بعد «تجاهل» أو انتهاء الحفظ يكمل. بعد رسم الشاشة، لا أثناءه.
    if (waiting) queueMicrotask(() => { if (waiting) afterWindows(waiting.run, waiting.kept); });
  };
}
/** زر الرجوع: النافذة العليا وحدها. */
export function closeTopWindow(): "none" | "closed" | "kept" {
  const top = open[open.length - 1];
  return !top ? "none" : top.close() ? "closed" : "kept";
}
/** يغلق كل النوافذ ثم ينفّذ. نافذة فيها كتابة تسأل: «متابعة الكتابة» (keepWindow) تلغي الإجراء وتستدعي `kept`، و«تجاهل» يكمله. */
export function afterWindows(run: () => void, kept?: () => void): boolean {
  waiting = null;
  for (const win of [...open].reverse()) if (!win.close()) { waiting = { run, kept }; return false; }
  run();
  return true;
}
export function keepWindow() { const dropped = waiting?.kept; waiting = null; dropped?.(); }

/** حقل إدخال بما يكفي المقارنة (في الصفحة عنصر حقيقي، وفي الاختبار كائن). */
export type TypedField = { type?: string; value?: string; checked?: boolean; isConnected: boolean; files?: { length: number } | null };
const toggles = (el: TypedField) => el.type === "checkbox" || el.type === "radio";
const read = (el: TypedField) => (toggles(el) ? !!el.checked : String(el.value ?? ""));
/** هل كُتب في النافذة شيء لم يُحفظ؟ كل حقل يُقارن بقيمته أول ما لُمس، فالرجوع للقيمة الأولى أو إخفاء الحقل لا يسأل. */
export function typedGuard() {
  const first = new Map<TypedField, string | boolean>(), files = new Set<TypedField>();
  return {
    /** لُمس الحقل قبل أن يتغيّر. */
    touched(el: TypedField) { if (!first.has(el)) first.set(el, read(el)); },
    /** تغيّر. حقل تغيّر بلا لمس قبله: كان فارغًا، وزر الاختيار بعكس حاله. */
    changed(el: TypedField) {
      if (el.type === "file") { if (el.files?.length) files.add(el); return; }
      if (!first.has(el)) first.set(el, toggles(el) ? !el.checked : "");
    },
    dirty: () => [...files].some((el) => el.isConnected) || [...first].some(([el, value]) => el.isConnected && read(el) !== value),
    /** ما كُتب حتى الآن محفوظ، ولو أُفرغت الحقول بعده. */
    saved() { files.clear(); first.clear(); },
  };
}
/** حقول البحث والتصفية ليست كتابة تُفقد. */
export const countsAsTyped = (el: { type?: string; matches?: (selector: string) => boolean; closest?: (selector: string) => unknown }) =>
  !!el.matches?.("input, textarea, select") && el.type !== "search" && !el.closest?.("[data-filter], [role=search], .search");
/** المكتوب في نموذج داخل الصفحة نفسها (خدمة، حجز، دعوة، رسالة)، لا في نافذة. */
export const pageTyped = typedGuard();
/** نجح حفظ: ما في النوافذ المفتوحة وفي نموذج الصفحة صار محفوظًا. */
export const windowsSaved = () => { for (const win of open) win.saved?.(); pageTyped.saved(); };
