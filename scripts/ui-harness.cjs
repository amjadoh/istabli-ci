const path = require("node:path");
const { createRequire } = require("node:module");
const { spawn } = require("node:child_process");

const requireQA = process.env.QA_NODE_MODULES
  ? createRequire(path.join(process.env.QA_NODE_MODULES, "_qa.cjs"))
  : require;
const { chromium } = requireQA("playwright");

async function startVite(base, probe, options = {}) {
  if (process.env.QA_BASE_URL && !options.force) return;
  const url = new URL(base);
  const server = spawn(
    process.execPath,
    ["node_modules/vite/bin/vite.js", "--config", "vite.qa.config.ts", "--host", url.hostname, "--port", url.port, "--strictPort"],
    { stdio: "ignore" },
  );
  for (let i = 0; i < (options.attempts || 120); i++) {
    try {
      if ((await fetch(new URL(probe, base))).ok) return server;
    } catch {}
    await new Promise((resolve) => setTimeout(resolve, options.delay || 200));
  }
  server.kill();
  throw new Error(options.error || "QA server did not start");
}

// إسطبلي: المتصفح صار يعرض قبل تسجيل الدخول «الموقع» (عريضًا على الحاسب وبتخطيط جوال على العرض الضيق)، والتطبيق المثبت
// يبقى على شاشة الترحيب. فحوص الواجهة ولقطات التطبيق كلها تفتح الويب بعرض ضيق وتقصد التطبيق لا الموقع، فتعمل هنا
// بوضع التطبيق الصريح (المفتاح نفسه ‎?view=app‎ الذي يحفظه التطبيق في sessionStorage؛ src/wide-web.ts) دون تغيير أي فحص:
// يُكتب المفتاح قبل تحميل كل صفحة في كل سياق يفتحه المتصفح. الفحص الذي يقصد الموقع يطلب view: "site" (scripts/wide-web-check.cjs).
const APP_VIEW_KEY = "stables.view";

// إسطبلي: كل قياس (التجاوز، القص، الأطوال) يعتمد على خط الواجهة الحقيقي. إن لم يُخدَم ملف الخط (مثل 403 من خادم الفحص
// في شجرة عمل node_modules فيها وصلة) يرسم المتصفح بخط بديل أضيق فتنجح فحوص كان يجب أن تفشل. لذلك بعد كل فتح لصفحة
// (goto/reload) نطلب تحميل «Readex Pro» بالأوزان المستوردة (400/500/600، src/main.tsx) على نص عربي وننتظره،
// ثم نتحقق بـ document.fonts.check، ونفشل برسالة صريحة إن لم يكن محمّلًا فعلًا.
const UI_FONT = "Readex Pro";
const UI_FONT_WEIGHTS = [400, 500, 600];
async function requireUiFont(page) {
  const url = page.url();
  if (!/^https?:/.test(url)) return;
  const result = await page.evaluate(async ({ family, weights }) => {
    const sample = "خميس الحجز";
    const failed = [];
    for (const weight of weights) {
      const spec = `${weight} 16px "${family}"`;
      try { await document.fonts.load(spec, sample); } catch (error) { failed.push(`${weight}: ${error && error.message}`); continue; }
      if (!document.fonts.check(spec, sample)) failed.push(`${weight}: غير محمّل`);
    }
    await document.fonts.ready;
    return failed;
  }, { family: UI_FONT, weights: UI_FONT_WEIGHTS });
  if (result.length) throw new Error(`خط الواجهة «${UI_FONT}» لم يُحمَّل في ${url} (${result.join("، ")}). القياسات بخط بديل غير موثوقة: تأكد أن خادم الفحص يخدم ملفات woff (vite.qa.config.ts ‏server.fs.allow) وأن الصفحة تستورد أوزان الخط.`);
}
function guardFonts(page) {
  for (const name of ["goto", "reload"]) {
    const original = page[name].bind(page);
    page[name] = async (...args) => {
      const response = await original(...args);
      await requireUiFont(page);
      return response;
    };
  }
  return page;
}

async function launchBrowser({ view = "app" } = {}) {
  const browser = await chromium.launch({
    headless: true,
    ...(process.env.QA_CHROME ? { executablePath: process.env.QA_CHROME } : {}),
  });
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (options) => {
    const context = await newContext(options);
    if (view === "app")
      await context.addInitScript((key) => { try { sessionStorage.setItem(key, "app"); } catch { /* صفحة بلا تخزين (about:blank). */ } }, APP_VIEW_KEY);
    const newPage = context.newPage.bind(context);
    context.newPage = async () => guardFonts(await newPage());
    return context;
  };
  // newPage ينشئ سياقه؛ نمرّه من newContext أعلاه ونغلق السياق مع صفحته كما يفعل المتصفح.
  browser.newPage = async (options) => {
    const context = await browser.newContext(options);
    const page = await context.newPage();
    page.once("close", () => { context.close().catch(() => {}); });
    return page;
  };
  return browser;
}

/** إسطبلي (الجولة السابعة): خط الجوال المكبّر كما يفعله WebView أندرويد: كل حجم خط محسوب يُضرب في العامل، والمقاسات بالبكسل كما هي. 1 يعيده. */
async function textZoom(page, factor) {
  await page.evaluate(async (factor) => {
    const all = [...document.querySelectorAll("body *")].filter((el) => el.style && el.dataset.textProbe === undefined);
    for (const el of all) if (el.dataset.qaZoom) { el.style.removeProperty("font-size"); delete el.dataset.qaZoom; }
    // إسطبلي (T-141): الجوال يكبّر عينة القياس مع كل النص، فيُحسب ‎--text-zoom‎ قبل أن تُقرأ الأحجام (src/text-zoom.ts).
    const probe = document.querySelector("[data-text-probe]");
    if (probe) { if (factor !== 1) { probe.style.setProperty("font-size", 20 * factor + "px"); } else probe.style.setProperty("font-size", "20px"); for (let i = 0; i < 60 && Math.abs(parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--text-zoom") || "1") - factor) > 0.02; i++) await new Promise((done) => setTimeout(done, 25)); }
    if (factor === 1) return;
    const sizes = all.map((el) => parseFloat(getComputedStyle(el).fontSize));
    all.forEach((el, i) => { el.style.setProperty("font-size", sizes[i] * factor + "px", "important"); el.dataset.qaZoom = "1"; });
  }, factor);
}
/** إسطبلي (العطل 80، D-133): يضع `amount` مكان كل مبلغ في النافذة المفتوحة (أو الصفحة)، ويعيد كل مبلغ انقسم سطرين أو خرج عن أي حاوية له أو عن
 *  الشاشة. «restoreAmounts» تعيد النصوص. */
async function amountFaults(page, amount) {
  return page.evaluate((amount) => {
    const root = [...document.querySelectorAll("dialog[open]")].at(-1) || document.querySelector("main");
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT), nodes = [];
    while (walker.nextNode()) if (/\d\.\d{2}(?!\d)/.test(walker.currentNode.nodeValue)) nodes.push(walker.currentNode);
    window.__qaAmounts = nodes.map((node) => [node, node.nodeValue]);
    for (const node of nodes) node.nodeValue = node.nodeValue.replace(/[-−]?\d[\d,]*\.\d{2}(?!\d)/g, amount);
    // إسطبلي (T-141): درجة الرقم الكبير بعدد خاناته كما يحسبها المكوّن (bigSize في src/look-sarj.tsx)، لأن النص هنا يتبدل بلا إعادة رسم.
    const size = (text) => { const n = text.replace(/[^\d.,−-]/g, "").length; return n <= 8 ? "sj-l" : n <= 10 ? "sj-m" : "sj-s"; };
    window.__qaSizes = [...root.querySelectorAll(".sj-l,.sj-m,.sj-s")].map((el) => [el, el.className]);
    window.__qaResize = (el, name) => { // الدرجة أول، ثم خط الجوال عليها: الحجم المكبّر مكتوب على العنصر من درجته السابقة.
      const zoom = parseFloat(document.querySelector("[data-text-probe]")?.style.fontSize || "20") / 20, parts = [el, ...el.querySelectorAll("*")];
      for (const part of parts) part.style.removeProperty("font-size");
      el.className = name;
      if (zoom !== 1) { const now = parts.map((part) => parseFloat(getComputedStyle(part).fontSize)); parts.forEach((part, i) => { part.style.setProperty("font-size", now[i] * zoom + "px", "important"); part.dataset.qaZoom = "1"; }); }
    };
    for (const [el, name] of window.__qaSizes) window.__qaResize(el, name.replace(/\bsj-[lms]\b/, size(el.textContent)));
    const faults = [];
    let seen = 0;
    // إسطبلي (T-141): المبلغ الكبير هللاته في عنصر أصغر (Amount في src/look-sarj.tsx): جزآه يتبدلان معًا، ويُقاس كله قطعة واحدة.
    window.__qaBig = [...root.querySelectorAll(".sj-amt")].filter((el) => el.querySelector(".sj-dec")).map((el) => [el.firstChild, el.firstChild.nodeValue, el.querySelector(".sj-dec").firstChild, el.querySelector(".sj-dec").firstChild.nodeValue]);
    for (const [whole, , dec] of window.__qaBig) { whole.nodeValue = amount.slice(0, -3); dec.nodeValue = amount.slice(-3); }
    for (const [el] of window.__qaSizes) window.__qaResize(el, el.className.replace(/\bsj-[lms]\b/, size(el.textContent)));
    for (const [whole] of window.__qaBig) {
      const el = whole.parentElement, box = el.getBoundingClientRect(), rows = [...el.querySelectorAll("*"), el].map((x) => x.getBoundingClientRect().bottom), where = el.parentElement.className + ": " + el.closest("div,li,p,tr,section")?.textContent.slice(0, 70);
      if (!box.width) continue;
      seen++;
      if (Math.max(...rows) - Math.min(...rows) > parseFloat(getComputedStyle(el).fontSize)) faults.push("انقسم سطرين · " + where);
      if (box.left < -1 || box.right > innerWidth + 1) faults.push("خرج عن الشاشة · " + where);
      for (let up = el.parentElement; up && root.contains(up); up = up.parentElement) {
        const style = getComputedStyle(up), outer = up.getBoundingClientRect();
        if (/inline$|contents/.test(style.display)) continue;
        if (box.left < outer.left - 1 || box.right > outer.right + 1) { faults.push(`خرج عن ${up.tagName}.${up.className} · ` + where); break; }
      }
    }
    for (const node of nodes) for (let at = node.nodeValue.indexOf(amount); at >= 0; at = node.nodeValue.indexOf(amount, at + 1)) {
      const range = document.createRange(); range.setStart(node, at); range.setEnd(node, at + amount.length);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0);
      if (!rects.length) continue;
      seen++;
      const where = node.parentElement.closest("[class]")?.className + ": " + node.parentElement.closest("div,li,p,tr,section")?.textContent.slice(0, 70);
      if (Math.max(...rects.map((r) => r.top)) - Math.min(...rects.map((r) => r.top)) > 2) faults.push("انقسم · " + where);
      const left = Math.min(...rects.map((r) => r.left)), right = Math.max(...rects.map((r) => r.right));
      if (left < -1 || right > innerWidth + 1) faults.push("خرج عن الشاشة · " + where);
      for (let el = node.parentElement; el && root.contains(el); el = el.parentElement) {
        const style = getComputedStyle(el), box = el.getBoundingClientRect();
        if (/inline$|contents/.test(style.display)) continue;
        if (left < box.left - 1 || right > box.right + 1) { faults.push(`خرج عن ${el.tagName}.${el.className} · ` + where); break; }
      }
    }
    return { seen, faults };
  }, amount);
}
const restoreAmounts = (page) => page.evaluate(() => { for (const [node, text] of window.__qaAmounts || []) node.nodeValue = text; for (const [whole, a, dec, b] of window.__qaBig || []) { whole.nodeValue = a; dec.nodeValue = b; } for (const [el, name] of window.__qaSizes || []) window.__qaResize(el, name); });

module.exports = { chromium, launchBrowser, startVite, textZoom, amountFaults, restoreAmounts };
