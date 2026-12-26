// إسطبلي (سهولة الاستخدام): شاشة بلا متصفح. المكوّن يُرسم بـrenderToStaticMarkup كبقية الاختبارات، وتُلتقط عناصره وهي تُرسم، فتُضغط أزرارها وتُكتب حقولها بأسمائها كما يراها
// المستخدم، وتبقى حالتها بين الضغطات. يُستورد أول ملف، قبل react وملفات الواجهة، لأنه يلتقط `jsx` و`useState` قبل أن تأخذهما. التأثيرات (useEffect) لا تعمل، كما في الرسم الساكن.
import assert from "node:assert/strict";
import { createRequire, registerHooks } from "node:module";

// ملفات العرض بلا CSS، و`import.meta.env` (من Vite) فارغ، كما في round6-screens.
registerHooks({ load: (url, context, next) => {
  if (url.endsWith(".css")) return { format: "module", source: "", shortCircuit: true };
  const out = next(url, context);
  return /\/src\/[\w-]+\.tsx?$/.test(url.split("?")[0]) && !url.includes("/functions/") && out.source ? { ...out, source: "import.meta.env ??= {};\n" + String(out.source) } : out;
} });
const load = createRequire(import.meta.url), react = load("react"), runtime = load("react/jsx-runtime"), { renderToStaticMarkup } = load("react-dom/server");

type Element = { type: string; props: Record<string, any> };
/** ما يُرسم الآن: عناصره بأرقامها، وحالة مكوّناته باسم كل مكوّن ورقمه، فلا تختلط حالة مكوّن بغيره حين يظهر واحد أو يختفي. */
/** ضُبطت حالة أثناء الرسم: React يعيد الرسم ما دام ذلك، ولو بالقيمة نفسها، ويوقف الشاشة بعد 25 مرة. */
let again = false;
let drawing: { elements: Element[]; state: Map<string, unknown>; seen: Map<string, number> } | null = null, owner = "", hook = 0;
const owned = new WeakMap<Function, Function>();
const named = (component: Function) => {
  if (!owned.has(component)) owned.set(component, (props: unknown) => {
    const nth = (drawing!.seen.get(component.name) || 0) + 1, before = [owner, hook] as const;
    drawing!.seen.set(component.name, nth);
    [owner, hook] = [`${component.name}#${nth}`, 0];
    try { return component(props); } finally { [owner, hook] = before; }
  });
  return owned.get(component)!;
};
for (const name of ["jsx", "jsxs"] as const) {
  const make = runtime[name];
  runtime[name] = (type: any, props: any, key: any) => {
    if (drawing && typeof type === "function" && !type.prototype?.isReactComponent) return make(named(type), props, key);
    if (!drawing || !["button", "form", "input", "select", "textarea"].includes(type)) return make(type, props, key);
    drawing.elements.push({ type, props });
    return make(type, { ...props, "data-at": drawing.elements.length - 1 }, key);
  };
}
const useState = react.useState;
react.useState = (first: unknown) => {
  if (!drawing) return useState(first);
  const at = `${owner}:${hook++}`, { state } = drawing;
  if (!state.has(at)) state.set(at, typeof first === "function" ? (first as () => unknown)() : first);
  return [state.get(at), (next: unknown) => { if (drawing) again = true; state.set(at, typeof next === "function" ? (next as (value: unknown) => unknown)(state.get(at)) : next); }];
};

// المتصفح يُبقي useRef بين الرسمات؛ وبلا هذا يتولّد معرّف جديد مع كل ضغطة فلا يظهر عطل إعادة الإرسال.
const useRef = react.useRef;
react.useRef = (first: unknown) => drawing ? react.useState(() => ({ current: first }))[0] : useRef(first);

const entities: Record<string, string> = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#x27;": "'" };
/** النص كما يُقرأ: بلا وسوم ولا علامات العزل الاتجاهي. */
export const readable = (html: string) => html.replace(/<span class="sj-dec">(.*?)<\/span>/g, "$1").replace(/<[^>]*>/g, " ").replace(/&(?:amp|lt|gt|quot|#x27);/g, (x) => entities[x]).replace(/[\u2066-\u2069]/g, "").replace(/\s+/g, " ").trim();
type Name = string | RegExp;
const matches = (name: Name, text: string) => typeof name === "string" ? text === name : name.test(text);

export function screen<P extends object>(component: (props: P) => any, props: P) {
  const state = new Map<string, unknown>();
  let html = "", elements: Element[] = [];
  const draw = () => {
    for (let pass = 0; ; pass++) {
      assert.ok(pass < 25, "Too many re-renders: حالة تُضبط مع كل رسم");
      again = false; elements = []; drawing = { elements, state, seen: new Map() };
      try { html = renderToStaticMarkup(runtime.jsx(component, { ...props })); } finally { drawing = null; }
      if (!again) break;
    }
  };
  /** ينتظر ما وصل (رد أمر) ثم يعيد الرسم. */
  const settle = async () => { await new Promise((done) => setImmediate(done)); draw(); };
  const event = (target: Record<string, unknown> = {}) => { const e = { target, currentTarget: target, stopped: false, preventDefault() { e.stopped = true; }, stopPropagation() {} }; return e; };
  const buttons = () => [...html.matchAll(/<button\b[^>]*data-at="(\d+)"[^>]*>(.*?)<\/button>/gs)].map((m) => ({ index: m.index!, name: readable(m[2]), props: elements[Number(m[1])].props }));
  /** الزر باسمه، ولا يتكرر في الشاشة إلا بترتيبه (`nth`) بين أمثاله. */
  const button = (name: Name, nth?: number) => {
    const found = buttons().filter((x) => matches(name, x.name));
    assert.ok(nth === undefined ? found.length === 1 : found[nth], `زر «${name}»، والمعروض: ${buttons().map((x) => x.name).join(" | ")}`);
    return found[nth ?? 0];
  };
  /** الحقل بنص تسميته: أول ما في `<label>`. */
  const field = (label: Name) => {
    const found = [...html.matchAll(/<label\b[^>]*>(.*?)<\/label>/gs)].map((m) => ({ name: readable(m[1].replace(/<(select|textarea)\b.*?<\/\1>/gs, " ")), at: /data-at="(\d+)"/.exec(m[1])?.[1] })).filter((x) => x.at !== undefined && matches(label, x.name));
    assert.equal(found.length, 1, `حقل «${label}» في: ${readable(html)}`);
    return elements[Number(found[0].at)].props;
  };
  draw();
  return {
    html: () => html.replace(/ data-at="\d+"/g, "").replace(/[\u2066-\u2069]/g, ""),
    text: () => readable(html),
    buttons: () => buttons().map((x) => x.name),
    button: (name: Name, nth?: number) => button(name, nth).props,
    field,
    settle,
    /** ضغطة: تنفّذ `onClick`، ثم ترسل النموذج إن كان الزر زر إرساله. المتصفح لا يرسل نموذجًا فيه حقل مطلوب فارغ. */
    async press(name: Name, nth?: number) {
      const hit = button(name, nth), click = event();
      assert.ok(!hit.props.disabled, `زر «${hit.name}» معطّل`);
      hit.props.onClick?.(click);
      const form = [...html.matchAll(/<form\b[^>]*data-at="(\d+)"[^>]*>.*?<\/form>/gs)].find((m) => m.index! < hit.index && m.index! + m[0].length > hit.index);
      if (form && !click.stopped && hit.props.type !== "button") {
        const empty = [...form[0].matchAll(/data-at="(\d+)"/g)].some((m) => { const p = elements[Number(m[1])].props; return p.required && !p.disabled && String(p.value ?? "").trim() === ""; });
        if (!empty) elements[Number(form[1])].props.onSubmit?.(event());
      }
      await settle();
    },
    async fill(label: Name, value: string) { field(label).onChange(event({ value })); await settle(); },
    async check(label: Name, checked = true) { field(label).onChange(event({ checked })); await settle(); },
  };
}
