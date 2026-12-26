// إسطبلي: تسخين خادم واجهة الاختبار قبل فحوص الشاشات.
// أول فتح للصفحة بعد تشغيل Vite يحوّل كل ملفات التطبيق، وقد يتجاوز مهلة أول فحص (٣٠ ثانية) على جهاز بطيء،
// فيفشل الفحص بلا خلل في التطبيق. هنا نفتح الصفحة مرة واحدة بمهلة واسعة حتى تكتمل التحويلات، ولا نفحص شيئًا.
const { launchBrowser } = require("./ui-harness.cjs");
const base = process.env.QA_BASE_URL;
if (!base) { console.error("QA_BASE_URL مطلوب"); process.exit(1); }
(async () => {
  const browser = await launchBrowser();
  try {
    const page = await browser.newPage({locale:"ar-SA"});
    await page.goto(`${base}/tests/ui/app.html?scenario=services`, { timeout: 300000, waitUntil: "load" });
    await page.locator(".app").first().waitFor({ timeout: 300000 });
    console.log("✓ خادم واجهة الاختبار جاهز");
  } finally {
    await browser.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
