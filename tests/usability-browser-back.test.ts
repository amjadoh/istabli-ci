// إسطبلي (سهولة الاستخدام، التنقل): E-34 رجوع المتصفح يرجع للصفحة السابقة داخل التطبيق، وE-27 يغلق أي نافذة مفتوحة أولًا ويسأل عن المكتوب.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { browserBack } from "../src/browser-back";
import { openWindowCount, registerWindow, watchWindows } from "../src/open-windows";

/** متصفح وتطبيق مصغّران: `press` زر الرجوع، و`left` خرج من التطبيق. الرسم بعد كل خطوة كما في App (note مع تغيّر الصفحة، ثم sync).
 *  لا يقلّد تخطي كروم لسطر أُضيف بلا لمسة: رجوعان متتاليان بلا لمس يُجرَّبان بمتصفح حقيقي. */
function browser(first = "dashboard") {
  const entries: any[] = [{}], windows: { name: string; close: () => boolean }[] = [];
  let at = 0, left = false, tab = first, scope = "u|s1|admin", noted = "", dirty = false; // `path`: صفحة عامة (الدليل)، لا إسطبل فيها.
  const history = {
    get state() { return entries[at]; },
    pushState(state: unknown) { entries.splice(at + 1); entries.push(structuredClone(state)); at++; },
    replaceState(state: unknown) { entries[at] = structuredClone(state); },
    back() { if (at === 0) { left = true; return; } at--; step.pop(entries[at]); },
  };
  const window = (name: string, onClose?: () => void) => windows.push({ name, close: () => { windows.splice(windows.findIndex((w) => w.name === name), 1); onClose?.(); return true; } });
  const make = () => browserBack(history, {
    scope: () => (entries[at].path ? "" : scope), page: () => tab, home: () => "dashboard",
    closeTop: () => (windows.length ? windows[windows.length - 1].close() : true),
    show: (page, kept) => { if (!dirty) { tab = page; return; } pending = page; window("ask", kept); },
  });
  let pending = "", step: ReturnType<typeof browserBack> = make();
  const draw = () => { if (noted !== tab + scope) { noted = tab + scope; step.note(); } step.sync(windows.length); };
  draw();
  return {
    go(page: string) { if (page !== tab) step.open(page); tab = page; draw(); },
    /** صفحة تُفتح من نافذة (قائمة الحساب، التنبيه): تُغلق بفتحها. */
    goFrom(name: string, page: string) { windows.splice(windows.findIndex((w) => w.name === name), 1); step.open(page); tab = page; draw(); },
    window(name: string) { window(name); draw(); },
    busy(name: string) { windows.push({ name, close: () => false }); draw(); },
    close() { windows.pop(); draw(); },
    type() { dirty = true; },
    keep() { windows.pop(); step.open(tab); draw(); },
    discard() { dirty = false; windows.pop(); tab = pending; draw(); },
    /** الجولة تعرض صفحة بنفسها بلا سطر جديد. */
    tour(page: string) { tab = page; draw(); },
    directory() { history.pushState({ path: "/stables" }); draw(); },
    /** الشريط السفلي من الدليل: عنوان التطبيق يُضاف أولًا، ثم صفحته فيه (openPage). */
    bar(page: string) { history.pushState({}); step.open(page, true); tab = page; draw(); },
    /** الجرس أو قائمة الحساب في رأس الدليل (openPage). */
    bell(page: string) { history.pushState({}); if (page !== tab) step.open(page, true); tab = page; step.markDirectory(page); draw(); },
    /** زر «رجوع» في رأس الصفحة (pageBack): المتصفح، ثم الدليل، ثم الرئيسية. */
    header() { if (step.back()) { draw(); return; } if (step.fromDirectory()) history.back(); else tab = "dashboard"; draw(); },
    stable(id: string) { scope = `u|${id}|admin`; tab = "dashboard"; draw(); },
    pageBack() { const moved = step.back(); draw(); return moved; },
    reload() { step = make(); noted = ""; windows.length = 0; tab = "dashboard"; draw(); },
    press() { history.back(); if (!left) draw(); },
    now: () => (left ? "خرج" : [entries[at].path || tab, ...windows.map((w) => w.name)].join(" + ")),
    entries, history,
  };
}

test("E-34: من «الرئيسية» إلى «الخيل» ثم «المالية»: كل رجوع يرجع صفحة، ولا خروج إلا من الأولى", () => {
  const b = browser();
  b.go("horses"); b.go("expenses");
  b.press(); assert.equal(b.now(), "horses", "كان يخرج من التطبيق");
  b.press(); assert.equal(b.now(), "dashboard");
  b.press(); assert.equal(b.now(), "خرج");
});
test("E-27: نافذة مفتوحة تُغلق أولًا وتبقى الصفحة، ثم ترجع الصفحة. ونافذتان بضغطتين", () => {
  const b = browser();
  b.go("horses"); b.window("horse"); b.window("payment");
  b.press(); assert.equal(b.now(), "horses + horse");
  b.press(); assert.equal(b.now(), "horses");
  b.press(); assert.equal(b.now(), "dashboard");
});
test("E-27: نافذة أُغلقت من داخلها لا تترك ضغطة رجوع بلا أثر", () => {
  const b = browser();
  b.go("horses"); b.window("horse"); b.close();
  b.press(); assert.equal(b.now(), "dashboard");
});
test("E-34: صفحة فُتحت من قائمة الحساب: ضغطة واحدة تعيد ما قبلها", () => {
  const b = browser();
  b.go("horses"); b.window("menu"); b.goFrom("menu", "owners");
  b.press(); assert.equal(b.now(), "horses");
  b.press(); assert.equal(b.now(), "dashboard");
});
test("E-27: أثناء الحفظ تبقى النافذة ولو تكرر الرجوع", () => {
  const b = browser();
  b.go("horses"); b.busy("form");
  b.press(); b.press(); assert.equal(b.now(), "horses + form");
});
test("E-34 وD-131 (61): نموذج في الصفحة فيه كتابة يسأل: «متابعة الكتابة» تبقي الصفحة وسجلها، و«تجاهل» يرجع خطوة", () => {
  const b = browser();
  b.go("services"); b.type();
  b.press(); assert.equal(b.now(), "services + ask");
  b.keep(); assert.equal(b.now(), "services");
  b.press(); assert.equal(b.now(), "services + ask", "يسأل مرة ثانية ولا يخرج");
  b.press(); assert.equal(b.now(), "services", "رجوع المتصفح عن السؤال = متابعة الكتابة");
  b.press(); b.discard(); assert.equal(b.now(), "dashboard");
  b.press(); assert.equal(b.now(), "خرج");
});
test("E-34: صفحة من إسطبل سابق لا تُفتح في الإسطبل الجديد", () => {
  const b = browser();
  b.go("members"); b.go("owners"); b.stable("s2"); b.go("horses");
  b.press(); assert.equal(b.now(), "dashboard");
  b.press(); assert.equal(b.now(), "dashboard", "«الأعضاء» كانت للإسطبل السابق");
});
test("E-34: من الدليل إلى صفحة في الشريط السفلي: الرجوع للدليل، ثم لما قبله، بلا ضغطة بلا أثر", () => {
  const b = browser();
  b.go("horses"); b.directory(); b.bar("expenses");
  assert.equal(b.now(), "expenses");
  b.press(); assert.equal(b.now(), "/stables");
  b.press(); assert.equal(b.now(), "horses");
  b.press(); assert.equal(b.now(), "dashboard");
});
test("E-34: الجولة تمر على صفحات كثيرة ولا تترك سطرًا لكل واحدة، ورجوع المتصفح أثناءها يغلقها ويعيد صفحة البداية", () => {
  const b = browser();
  b.go("horses"); b.window("tour"); b.tour("inventory"); b.tour("services"); b.close();
  assert.equal(b.now(), "services");
  b.press(); assert.equal(b.now(), "dashboard");
  const c = browser();
  c.go("horses"); c.window("tour"); c.tour("inventory");
  c.press(); assert.equal(c.now(), "horses");
});
test("E-34: زر «رجوع» في رأس الصفحة هو رجوع المتصفح: لا يزيد سطرًا، وبلا صفحة قبلها يقول false", () => {
  const b = browser();
  assert.equal(b.pageBack(), false);
  b.go("owners"); assert.equal(b.pageBack(), true); assert.equal(b.now(), "dashboard");
  b.press(); assert.equal(b.now(), "خرج");
});
test("E-34: إعادة التحميل لا تكسر الرجوع ولا تفتح نافذة", () => {
  const b = browser();
  b.go("horses"); b.window("horse"); b.reload();
  assert.equal(b.now(), "dashboard");
  assert.equal(b.history.state.stablesOverlay, undefined, "علامة النافذة القديمة تُمسح، فلا يستبدل navigate سطر الصفحة");
  for (let i = 0; i < 3 && b.now() !== "خرج"; i++) b.press();
  assert.equal(b.now(), "خرج");
});
test("E-27: بلاغ أُغلق من داخله لا يُفتح وحده مع إعادة التحميل", () => {
  const b = browser();
  b.history.replaceState({ ...b.history.state, reportAt: "/about" });
  b.window("report"); b.history.replaceState({ ...b.history.state, reportAt: "" }); b.close();
  assert.equal(b.history.state.reportAt, "");
});
test("E-27: كل نافذة تُفتح أو تُغلق تُبلّغ App، ولو من شاشة لا يعرفها", () => {
  const seen: number[] = [], stop = watchWindows(() => seen.push(openWindowCount()));
  const leave = registerWindow({ close: () => true });
  leave(); leave(); stop();
  registerWindow({ close: () => true })();
  assert.deepEqual(seen, [1, 0]);
});
test("E-34 وE-27: App في المتصفح وحده يستعمل browser-back، وأندرويد على زره", () => {
  const app = readFileSync("src/App.tsx", "utf8"), at = (text: string) => { const i = app.indexOf(text); assert.ok(i > 0, text); return i; };
  at("!browserStep.current && !Capacitor.isNativePlatform()");
  at("if (!tourOpen) browserStep.current?.open(page, fresh);");
  at("if (browserStep.current?.back()) return;");
  assert.ok(at("browserStep.current?.note();") < at("browserStep.current?.sync("), "الصفحة تُكتب في سطرها قبل علامة النافذة");
  assert.match(app, /NativeApp\.addListener\("backButton", \(\) => goBack\.current\(\)\)/);
  assert.match(readFileSync("src/router.ts", "utf8"), /replace \|\| history\.state\?\.stablesOverlay \? "replaceState" : "pushState"/);
});

test("الرجوع من نموذج في الصفحة إلى الدليل: يسأل، و«متابعة الكتابة» تبقى، و«تجاهل» يكمل الرجوع", async () => {
  const { publicLeave } = await import("../src/router");
  const at = { list: [{ url: "/stables", state: { stablesDepth: 0 } as any }, { url: "/", state: { stablesDepth: 1 } as any }], i: 1 };
  const history = { get state() { return at.list[at.i].state; }, pushState(state: unknown, _: string, url: string) { at.list = [...at.list.slice(0, at.i + 1), { url, state }]; at.i++; }, back() { at.i--; leave.pop(); } };
  const leave = publicLeave(() => at.list[at.i].url, history);
  let typed = true; const asked: (() => void)[] = [];
  leave.set({ typed: () => typed, ask: (go) => { asked.push(go); } });
  history.back();
  assert.deepEqual([at.list[at.i].url, asked.length], ["/", 1], "بقي النموذج وسُئل");
  history.back(); assert.deepEqual([at.list[at.i].url, asked.length], ["/", 2], "متابعة الكتابة ثم رجوع ثانٍ: يُسأل من جديد");
  typed = false; asked[1](); assert.equal(at.list[at.i].url, "/stables");
  const free = publicLeave(() => at.list[at.i].url, history); at.i = 1; free.set({ typed: () => false, ask: () => assert.fail("بلا كتابة") }); at.i = 0; free.pop(); assert.equal(at.list[at.i].url, "/stables");
});

test("المسار كاملًا: نموذج فيه كتابة، ونافذة السؤال لها علامة في السجل: «تجاهل» يصل الدليل برجوع واحد بعد زوال العلامة، ولا يبقى أثر يتخطى السؤال التالي", async () => {
  const { publicLeave } = await import("../src/router");
  const list = [{ url: "/stables", state: {} as any }, { url: "/", state: {} as any }], queue: number[] = []; let i = 1;
  const history = { get state() { return list[i].state; }, replaceState(state: unknown) { list[i] = { ...list[i], state }; },
    pushState(state: unknown, _: string, url = list[i].url) { list.splice(i + 1, list.length, { url, state }); i++; }, back() { queue.push(1); } };
  let typed = true, windows = 0, leave = () => {}; const inApp = () => list[i].url === "/";
  const back = browserBack(history as any, { scope: () => (inApp() ? "u|s|admin" : ""), page: () => "services", home: () => "dashboard", closeTop: () => { windows = 0; return true; }, show: () => {} });
  const guard = publicLeave(() => list[i].url, history as any);
  guard.set({ typed: () => typed, ask: (go) => { back.note(); windows = 1; leave = go; } });
  const settle = () => { back.sync(windows); while (queue.length) { queue.pop(); i--; guard.pop(); back.pop(list[i].state); back.sync(windows); } };
  back.note();
  history.back(); settle(); assert.deepEqual([list[i].url, windows], ["/", 1], "سُئل والنموذج باقٍ");
  typed = false; windows = 0; leave(); settle(); assert.equal(list[i].url, "/stables");
  // عاد وكتب من جديد: يُسأل كأول مرة.
  history.pushState({}, "", "/"); guard.set({ typed: () => typed, ask: (go) => { back.note(); windows = 1; leave = go; } }); back.note(); typed = true;
  history.back(); settle(); assert.deepEqual([list[i].url, windows], ["/", 1]);
});

test("سرج: صفحة فُتحت من رأس الدليل ترجع إليه، ولو فُتحت بعدها صفحات أو كانت هي نفسها تحته", () => {
  const b = browser(); b.go("horses"); b.directory(); b.bell("notifications");
  assert.equal(b.now(), "notifications");
  b.go("inventory"); b.press(); assert.equal(b.now(), "notifications");
  b.header(); assert.equal(b.now(), "/stables");
  b.press(); assert.equal(b.now(), "horses");
  // «الإشعارات» كانت مفتوحة قبل الدليل: الجرس لا يفتح صفحة جديدة، والرجوع إلى الدليل كذلك.
  const c = browser(); c.go("notifications"); c.directory(); c.bell("notifications"); c.header(); assert.equal(c.now(), "/stables");
  c.press(); assert.equal(c.now(), "notifications"); c.header(); assert.equal(c.now(), "dashboard");
  // إسطبل آخر: علامة الدليل لا تنتقل إليه.
  const d = browser(); d.directory(); d.bell("notifications"); d.stable("s2"); d.header(); assert.equal(d.now(), "dashboard");
});
