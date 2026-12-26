// إسطبلي (T-141): كل شاشة بكل مقاس ومظهر ولغة وخط، ببيانات «إسطبل الواحة»: صورة، ونص الشاشة، وأعطال الشكل
// (خارج الشاشة، نص مقصوص، تباين ضعيف، كلمة منكسرة، خط أصغر من 12، زر أضيق من 44).
// node scripts/design-check.cjs <مجلد> <phone|narrow|zoom|wide> [home,horses]
const path = require("node:path"), fs = require("node:fs");
require("tsx/cjs");
const { launchBrowser, startVite, textZoom } = require("./ui-harness.cjs");
const { lowContrastTexts, brokenWords } = require("./mobile-design-check.cjs");
const { ar } = require("../src/i18n/ar.ts"), { en } = require("../src/i18n/en.ts"), { FINANCE, FINANCE_EN } = require("../functions/src/finance-terms.ts");
const [out, setName = "phone", only] = process.argv.slice(2);
const SETS = {
  phone: { widths: [412], themes: ["light", "dark"], langs: ["ar", "en"], zooms: [1] },
  narrow: { widths: [320, 360], themes: ["light", "dark"], langs: ["ar", "en"], zooms: [1] },
  zoom: { widths: [360, 412], themes: ["light", "dark"], langs: ["ar"], zooms: [1.3, 2] },
  wide: { widths: [768, 1440], themes: ["light", "dark"], langs: ["ar", "en"], zooms: [1] },
};
const set = SETS[setName];
// تشغيل شاشات محددة أو لغة وحدة يكتب ملف لحاله، فما يمسح نتيجة المجموعة الكاملة.
const tag = setName + (only || ["LANGS", "WIDTHS", "ZOOMS", "THEMES"].some((x) => process.env["DESIGN_" + x]) ? "-part" : "");
if (!out || !set) { console.error("design-check.cjs <مجلد> <" + Object.keys(SETS).join("|") + "> [شاشات]"); process.exit(1); }
if (process.env.DESIGN_LANGS) set.langs = process.env.DESIGN_LANGS.split(",");
// مقاسات أو خطوط أو مظهر محدد بدل المجموعة كاملة، والصور JPEG لأن قرص السيرفر ضيق (DESIGN_SHOTS=0: القياس بلا صور).
for (const [key, name] of [["widths", "DESIGN_WIDTHS"], ["zooms", "DESIGN_ZOOMS"], ["themes", "DESIGN_THEMES"]])
  if (process.env[name]) set[key] = process.env[name].split(",").map((x) => key === "themes" ? x : Number(x));
fs.mkdirSync(out, { recursive: true });
const pairs = [...Object.keys(ar).map((k) => [ar[k], en[k]]), ...Object.keys(FINANCE).map((k) => [FINANCE[k], FINANCE_EN[k]])];
/** اسم الزر بلغة الشاشة، من النص العربي نفسه. */
const say = (lang, text) => {
  if (lang === "ar") return text;
  const hits = [...new Set(pairs.filter(([a]) => a === text).map(([, e]) => e))].filter((x) => typeof x === "string");
  if (!hits.length) throw new Error("بلا مقابل إنجليزي: " + text);
  return new RegExp("^(" + hits.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|") + ")$");
};
const nav = (p, key) => p.locator(`.bottom-nav [data-tour-tab="${key}"]`).click();
const menu = async (p, l, text) => { await p.locator(".account-menu-toggle").click(); await p.locator(".account-popover").getByRole("button", { name: say(l, text), exact: true }).first().click(); };
const press = (p, l, text, root = "main") => p.locator(root).last().getByRole("button", { name: say(l, text), exact: true }).or(p.locator(root).last().getByRole("tab", { name: say(l, text), exact: true })).first().click();
const dialog = (p) => p.locator("dialog[open]").last().waitFor();
const horse = async (p, n = 0) => { await nav(p, "horses"); await p.locator(".horse-card").nth(n).click(); await dialog(p); };
const SCREENS = {
  home: ["admin", async () => {}],
  horses: ["admin", (p) => nav(p, "horses")],
  horse: ["admin", (p) => horse(p)],
  statement: ["admin", async (p, l) => { await horse(p); await press(p, l, "كشف الحساب والدفعات", "dialog[open]"); }],
  pay: ["admin", async (p, l) => { await horse(p); await press(p, l, "كشف الحساب والدفعات", "dialog[open]"); await p.waitForTimeout(400); await press(p, l, "تسجيل دفعة", "dialog[open]"); }],
  horseform: ["admin", async (p, l) => { await nav(p, "horses"); await press(p, l, "إضافة خيل"); await dialog(p); }],
  inventory: ["admin", (p) => nav(p, "inventory")],
  item: ["admin", async (p) => { await nav(p, "inventory"); await p.locator('[data-tour="stock-item"]').first().click(); await dialog(p); }],
  servicesday: ["admin", (p) => nav(p, "services")],
  catalogue: ["admin", async (p) => { await nav(p, "services"); await p.locator(".svc-tabs button").nth(1).click(); }],
  bookings: ["admin", async (p) => { await nav(p, "services"); await p.locator(".svc-tabs button").nth(2).click(); }],
  newbooking: ["admin", async (p) => { await nav(p, "services"); await p.locator(".svc-tabs button").nth(3).click(); }],
  visitors: ["admin", async (p) => { await nav(p, "services"); await p.locator(".svc-tabs button").nth(4).click(); }],
  expenses: ["admin", (p) => nav(p, "expenses")],
  expenseform: ["admin", async (p, l) => { await nav(p, "expenses"); await press(p, l, "إضافة مصروف"); await dialog(p); }],
  receipts: ["admin", async (p, l) => { await nav(p, "expenses"); await press(p, l, "الدفعات المستلمة"); }],
  dues: ["admin", async (p, l) => { await nav(p, "expenses"); await press(p, l, "الدفعات المستلمة"); await p.waitForTimeout(300); await press(p, l, "الاستحقاقات"); }],
  reports: ["admin", async (p, l) => { await nav(p, "expenses"); await press(p, l, "التقارير"); }],
  owners: ["admin", (p, l) => menu(p, l, "سجل الملاك")],
  requests: ["admin", (p, l) => menu(p, l, "الطلبات")],
  members: ["admin", (p, l) => menu(p, l, "الأعضاء")],
  controls: ["admin", async (p, l) => { await menu(p, l, "الأعضاء"); await press(p, l, "التحكم بالأعضاء"); await p.locator(".mc-row").first().waitFor(); }],
  activity: ["admin", (p, l) => menu(p, l, "سجل العمليات")],
  notifications: ["admin", (p, l) => menu(p, l, "الإشعارات")],
  account: ["admin", async (p) => { await p.locator(".account-menu-toggle").click(); await p.locator(".account-popover").waitFor(); }],
  more: ["admin", async (p) => { await p.locator(".account-menu-toggle").click(); await p.locator(".account-popover button:has(.lucide-sliders-horizontal)").click(); }],
  terms: ["admin", async (p, l) => { await p.locator(".account-menu-toggle").click(); await p.locator(".account-popover button:has(.lucide-sliders-horizontal)").click(); await press(p, l, "الشروط والأحكام"); await p.locator("dialog[open] .terms-editor").waitFor(); }],
  staffhome: ["employee", async () => {}],
  staffhorse: ["employee", (p) => horse(p)],
  ownerhome: ["owner", async () => {}],
  ownerhorses: ["owner", (p) => nav(p, "horses")],
  ownerhorse: ["owner", (p) => horse(p)],
  ownerstatement: ["owner", async (p, l) => { await horse(p); await press(p, l, "كشف الحساب والدفعات", "dialog[open]"); }],
  ownerservices: ["owner", (p) => nav(p, "services")],
  directory: ["owner", (p) => nav(p, "stables")],
  ownermore: ["owner", (p) => nav(p, "more")],
  visitorservices: ["visitor", (p) => nav(p, "services")],
  visitorbookings: ["visitor", (p) => nav(p, "bookings")],
  visitormore: ["visitor", (p) => nav(p, "more")],
  // إدارة المنصة، واسم إسطبل طويل (43 حرفًا) في الرأس: لهما رابط غير رابط الصفة.
  platformcontrols: ["admin", async (p, l) => { await p.evaluate(() => { history.pushState({}, "", "/platform"); dispatchEvent(new PopStateEvent("popstate")); });
    await press(p, l, "التحكم بالأعضاء"); await p.locator(".mc-row").first().waitFor(); }, "scenario=demo&role=admin&platform=admin"],
  longname: ["admin", async () => {}, "scenario=services&audit=1&role=admin&stableName=" + encodeURIComponent("إسطبل الفروسية العربية الأصيلة للتدريب والإيواء")],
};
const faults = (p) => p.evaluate(() => {
  const found = new Set(), root = [...document.querySelectorAll("dialog[open]")].at(-1) || document.body;
  const note = (what, el) => found.add(`${what} · ${typeof el.className === "string" && el.className || el.tagName} · ${(el.textContent || el.getAttribute("aria-label") || "").trim().replace(/\s+/g, " ").slice(0, 40)}`);
  const slides = (el) => { for (let e = el.parentElement; e && root.contains(e); e = e.parentElement) if (/auto|scroll/.test(getComputedStyle(e).overflowX) && e.scrollWidth > e.clientWidth + 1) return true; return false; };
  if (document.documentElement.scrollWidth > innerWidth + 1) found.add("الصفحة أعرض من الشاشة · " + document.documentElement.scrollWidth);
  for (const el of root.querySelectorAll("*")) {
    const box = el.getBoundingClientRect(), style = getComputedStyle(el);
    if (!box.width || !box.height || style.visibility === "hidden" || el.closest(".visually-hidden,[data-brand]") || (el.closest("svg") && el.tagName !== "text")) continue;
    if ([...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) {
      const size = parseFloat(style.fontSize) * (el.tagName === "text" ? el.getScreenCTM().a : 1);
      if (size < 11.9 && !el.closest(".svc-days")) note("خط " + size.toFixed(1), el);
      if ((box.left < -1 || box.right > innerWidth + 1) && !slides(el)) note("خارج الشاشة", el);
      // الاسم المقصوص بعدد أسطر (line-clamp) آخره «…» عن قصد، كاسم الإسطبل الطويل.
      if (/hidden|clip/.test(style.overflowX + style.overflowY) && style.webkitLineClamp === "none" && (el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2)) note("نص مقصوص", el);
    }
    if (el.matches("button,a[href],select,summary,[role=tab],input:not([type=checkbox],[type=radio],[type=file],[type=hidden])") && style.display !== "inline" && (box.width < 43.5 || box.height < 43.5)) note(`ضيق على الإصبع ${Math.round(box.width)}×${Math.round(box.height)}`, el);
  }
  return [...found];
});
(async () => {
  const base = process.env.QA_BASE_URL || "http://127.0.0.1:24199", server = await startVite(base, "/tests/ui/app.html", { attempts: 600 });
  const report = {}, texts = {}; let failed = 0;
  // تُحفظ بعد كل شاشة: لو خلص الوقت أو وقف الأمر ما يضيع اللي انقاس.
  const save = () => { fs.writeFileSync(path.join(out, `faults-${tag}.json`), JSON.stringify(report, null, 1)); fs.writeFileSync(path.join(out, `texts-${tag}.json`), JSON.stringify(texts, null, 1)); };
  process.on("SIGTERM", () => { save(); server?.kill(); process.exit(143); });
  try {
    for (const width of set.widths) {
      const browser = await launchBrowser({ view: width >= 700 ? "site" : "app" });
      for (const lang of set.langs) for (const theme of set.themes) for (const [name, [role, go, query]] of Object.entries(SCREENS)) {
        if (only && !only.split(",").includes(name)) continue;
        const context = await browser.newContext({ locale: lang === "ar" ? "ar-SA" : "en-US", viewport: { width, height: width >= 700 ? 900 : 860 }, colorScheme: theme, deviceScaleFactor: 1 });
        await context.addInitScript(([v, t, l]) => { localStorage.setItem("stables.theme", t); localStorage.setItem("stables.language", l); localStorage.setItem("stables.release.read." + v, "yes"); for (const w of ["guest", "qa", "qa_visitor", "demo_admin", "demo_staff", "demo_owner"]) localStorage.setItem("stables.tour." + w, "9999"); }, [require("../package.json").version, theme, lang]);
        const p = await context.newPage(), errors = []; p.on("pageerror", (e) => errors.push(e.message)); p.setDefaultTimeout(20000);
        await p.clock.setFixedTime(new Date(role === "visitor" ? "2026-11-20T09:00:00Z" : "2026-12-24T09:00:00Z"));
        const key = (zoom) => `${name}-${width}-${lang}-${theme}${zoom === 1 ? "" : "-x" + zoom}`;
        try {
          await p.goto(`${base}/tests/ui/app.html?${query || `scenario=${role === "visitor" ? "services" : "demo"}&role=${role}`}`, { timeout: 180000 }); // بيانات «الواحة» بلا زائر
          await p.locator(query?.includes("platform=") ? ".app" : ".app > header .account-menu-toggle").first().waitFor({ timeout: 60000 });
          await go(p, lang); await p.waitForTimeout(600);
          if (theme === "light") texts[`${name}-${width}-${lang}`] = await p.evaluate(() => ([...document.querySelectorAll("dialog[open]")].at(-1) || document.querySelector("main")).innerText);
          for (const zoom of set.zooms) {
            await textZoom(p, zoom);
            const found = [...await faults(p), ...(await lowContrastTexts(p)).map((x) => "تباين ضعيف · " + x), ...(await brokenWords(p)).map((x) => "كلمة منكسرة · " + x), ...errors.map((x) => "خطأ صفحة · " + x)];
            report[key(zoom)] = found;
            // الشاشة كاملة: تمدد الارتفاع بطول المحتوى. والنافذة لا تأخذ طول الشاشة كله، فتُزاد حتى يظهر آخر زر.
            const tall = await p.evaluate(() => { const d = [...document.querySelectorAll("dialog[open]")].at(-1), e = d ? d.querySelector(".modal-body") || d : document.querySelector("main"); return Math.min(6000, Math.ceil(d ? (e.scrollHeight + 260) * 1.1 : e.scrollHeight + 240)); });
            if (process.env.DESIGN_SHOTS !== "0") {
              await p.setViewportSize({ width, height: Math.max(860, tall) }); await p.waitForTimeout(250);
              await p.screenshot({ path: path.join(out, key(zoom) + ".jpg"), type: "jpeg", quality: 82 });
            }
            await p.setViewportSize({ width, height: width >= 700 ? 900 : 860 });
            console.log("ok", key(zoom), found.length);
          }
        } catch (error) { failed++; console.log("FAIL", key(1), String(error.message).slice(0, 220).replace(/\n/g, " ")); await p.screenshot({ path: path.join(out, "fail-" + key(1) + ".png") }).catch(() => {}); }
        await context.close(); save();
      }
      await browser.close();
    }
  } finally { server?.kill(); save(); }
  console.log("الصور:", Object.keys(report).length, "| أعطال:", Object.values(report).flat().length, "| شاشات ما انفتحت:", failed);
  process.exit(failed ? 1 : 0);
})();
