// إسطبلي (الجولة ٣٠، طلب أمجد): «عرض نسخة الحاسب» في متصفح الجوال (أيقونة التبويب في tests/round30-favicon.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";
import {
  APP_VIEW_KEY, DESKTOP_CLASS, DESKTOP_STORED, DESKTOP_VIEWPORT, DESKTOP_WIDTH, PHONE_VIEWPORT, WIDE_MIN,
  appViewRequest, desktopViewRequest, desktopViewSwitch, type SiteView,
} from "../src/wide-web";

const PHONE = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Mobile Safari/537.36";
const IPHONE = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1";
const WEBVIEW = "Mozilla/5.0 (Linux; Android 14; Pixel 8 Build/UQ1A; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/130.0.0.0 Mobile Safari/537.36";
const read = (path: string) => readFileSync(path, "utf8");

test("نسخة الحاسب: عرض ثابت ١٢٨٠ يتجاوز حد النسخة العريضة، والوسم الأصلي هو وسم index.html", () => {
  assert.equal(DESKTOP_WIDTH, 1280);
  assert.ok(DESKTOP_WIDTH >= WIDE_MIN, "عرض نسخة الحاسب أقل من حد النسخة العريضة");
  assert.equal(DESKTOP_VIEWPORT, "width=1280,viewport-fit=cover");
  // بلا initial-scale: المتصفح يصغّر الصفحة لتملأ عرض الشاشة.
  assert.doesNotMatch(DESKTOP_VIEWPORT, /initial-scale|device-width/);
  assert.equal(DESKTOP_CLASS, "desktop-view");
  // العودة تعيد وسم index.html نفسه حرفيًا.
  const meta = read("index.html").match(/<meta\s+name="viewport"\s+content="([^"]+)"\s*\/>/);
  assert.ok(meta, "وسم viewport في index.html");
  assert.equal(meta![1], PHONE_VIEWPORT);
  // يُحفظ بمفتاح وضع التطبيق نفسه، فلا يجتمع الوضعان.
  assert.equal(APP_VIEW_KEY, "stables.view");
  assert.equal(DESKTOP_STORED, "desktop");
});

test("نسخة الحاسب عند فتح الصفحة: المحفوظ في التبويب فقط، ولا مع وضع التطبيق أو ‎?view=site‎ أو غلاف أندرويد", () => {
  for (const ua of [PHONE, IPHONE]) {
    assert.equal(desktopViewRequest("", "desktop", ua), true);
    assert.equal(desktopViewRequest("?scenario=tour-guest", "desktop", ua), true);
    assert.equal(desktopViewRequest("", null, ua), false, "بلا اختيار");
    assert.equal(desktopViewRequest("", "app", ua), false, "وضع التطبيق المحفوظ");
    assert.equal(desktopViewRequest("", "DESKTOP", ua), false, "المطابقة حرفية");
    assert.equal(desktopViewRequest("?view=app", "desktop", ua), false, "‎?view=app‎ يحل محله");
    assert.equal(desktopViewRequest("?view=site", "desktop", ua), false, "‎?view=site‎ يلغيه");
    assert.equal(desktopViewRequest("?view=other", "desktop", ua), true, "قيمة أخرى تتبع المحفوظ");
  }
  // غلاف أندرويد (WebView) لا يطبّقه أبدًا، ولو وُجد المحفوظ.
  assert.equal(desktopViewRequest("", "desktop", WEBVIEW), false);
  assert.equal(desktopViewRequest("", "desktop", WEBVIEW.toUpperCase()), false);
  // والمفتاح المحفوظ يتصرف مع وضع التطبيق كما كان: ‎?view=app‎ يكتب "app" فوقه، و‎?view=site‎ يمسحه، وغير ذلك لا يغيّره.
  assert.deepEqual(appViewRequest("?view=app", "desktop"), { app: true, store: "app" });
  assert.deepEqual(appViewRequest("?view=site", "desktop"), { app: false, store: "" });
  assert.deepEqual(appViewRequest("", "desktop"), { app: false, store: null });
});

test("زر التبديل: «عرض نسخة الحاسب» في موقع الجوال على جهاز لمس، و«عرض نسخة الجوال» ما دامت مختارة، ولا شيء في شكل التطبيق", () => {
  const views: SiteView[] = ["app", "app-wide", "site-mobile", "site-wide"];
  for (const view of views) for (const active of [false, true]) for (const coarse of [false, true]) {
    const result = desktopViewSwitch({ view, active, coarse });
    if (view === "app") assert.equal(result, null, `شكل التطبيق ${active} ${coarse}`);
    else if (active) assert.equal(result, "phone", `${view} مختارة`);
    else assert.equal(result, view === "site-mobile" && coarse ? "desktop" : null, `${view} ${coarse}`);
  }
  // متصفح حاسب ضُيّقت نافذته (مؤشر دقيق) لا يرى الزر: لا يقرأ وسم viewport.
  assert.equal(desktopViewSwitch({ view: "site-mobile", active: false, coarse: false }), null);
});

test("سطر index.html الذي يطبّق نسخة الحاسب قبل أول رسم يوافق desktopViewRequest في كل الحالات", () => {
  const html = read("index.html");
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((match) => match[1]);
  const early = scripts.filter((code) => code.includes("stables.view"));
  assert.equal(early.length, 1, "سطر واحد لنسخة الحاسب");
  // يأتي بعد وسم viewport مباشرة وقبل أي سكربت آخر.
  assert.ok(html.indexOf(early[0]) > html.indexOf('name="viewport"') && html.indexOf(early[0]) < html.indexOf('<script type="module"'));
  for (const stored of [null, "app", "desktop", "DESKTOP", "x"])
    for (const search of ["", "?view=app", "?view=site", "?view=desktop", "?scenario=tour-guest", "?scenario=a&view=app"])
      for (const ua of [PHONE, IPHONE, WEBVIEW]) {
        let content = PHONE_VIEWPORT;
        const classes = new Set<string>();
        const meta = { setAttribute: (name: string, value: string) => { assert.equal(name, "content"); content = value; } };
        const env = {
          sessionStorage: { getItem: (key: string) => (key === "stables.view" ? stored : null) },
          location: { search },
          navigator: { userAgent: ua },
          document: { querySelector: (selector: string) => { assert.equal(selector, 'meta[name="viewport"]'); return meta; }, documentElement: { classList: { add: (name: string) => classes.add(name) } } },
          URLSearchParams,
        };
        new Function(...Object.keys(env), early[0])(...Object.values(env));
        const expected = desktopViewRequest(search, stored, ua);
        assert.equal(content, expected ? DESKTOP_VIEWPORT : PHONE_VIEWPORT, `${stored} ${search} ${ua.slice(-30)}`);
        assert.equal(classes.has(DESKTOP_CLASS), expected);
      }
  // ولا يتعطل إن مُنع التخزين (نافذة خاصة).
  const env = { sessionStorage: { getItem: () => { throw new Error("blocked"); } }, location: { search: "" }, navigator: { userAgent: PHONE }, document: { querySelector: () => assert.fail("لا تغيير بلا تخزين") }, URLSearchParams };
  new Function(...Object.keys(env), early[0])(...Object.values(env));
});

test("ألفاظ زر التبديل واحدة في القاموسين والواجهة", () => {
  assert.equal(ar.siteDesktopView, "عرض نسخة الحاسب");
  assert.equal(ar.sitePhoneView, "عرض نسخة الجوال");
  assert.equal(en.siteDesktopView, "Desktop view");
  assert.equal(en.sitePhoneView, "Phone view");
  const site = read("src/public-site.tsx");
  // الزر في قائمة ☰ والتذييل، والزر العائم فوق كل الشاشات من App.
  assert.match(site, /<ViewSwitch className="site-menu-view" mobile/);
  assert.match(site, /<ViewSwitch className="site-footer-view" mobile=\{mobile\} \/>/);
  assert.match(read("src/App.tsx"), /return <><AppScreens \/><DesktopViewReturn \/><\/>;/);
  // في قاموس المصطلحات المعتمد (خارج المستودع عند أمجد؛ يُفحص إن وُجد).
  for (const [file, terms] of [["../dl/glossary.md", ["عرض نسخة الحاسب", "عرض نسخة الجوال"]], ["../dl/glossary-en.md", ["Desktop view", "Phone view"]]] as const)
    if (existsSync(file)) for (const term of terms) assert.ok(read(file).includes(term), `${file}: ${term}`);
});
