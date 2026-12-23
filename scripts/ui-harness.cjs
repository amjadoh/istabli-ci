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
// (goto/reload) نطلب تحميل «Noto Sans Arabic» بالأوزان المستوردة (400/600/800، src/main.tsx) على نص عربي وننتظره،
// ثم نتحقق بـ document.fonts.check، ونفشل برسالة صريحة إن لم يكن محمّلًا فعلًا.
const UI_FONT = "Noto Sans Arabic";
const UI_FONT_WEIGHTS = [400, 600, 800];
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

module.exports = { chromium, launchBrowser, startVite };
