// إسطبلي (الجولة ٢٩، D64): الواجهة الإنجليزية: الإشعارات تُقرأ بلغة القارئ الحالية لا بلغة لحظة الإرسال،
// ونوع البلاغ بلغة الواجهة، والعنوان بجانب الشارة لا ينكسر حرفًا حرفًا.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { alertTextFor, alertTexts, feedbackResolvedAlert, storedAlertText } from "../functions/src/alerts";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

test("التنبيه يحفظ النصين، ويُعرض بلغة القارئ ولو غيّر لغته بعد الإرسال", () => {
  // قبل: أُرسل لقارئ لغته العربية، فحُفظ «تم حل بلاغك» وحده، وظهر بالعربية بعد أن بدّل إلى الإنجليزية.
  const alert = feedbackResolvedAlert({ id: "n1", title: "Report T30", createdBy: "u" }, "2026-12-01T09:00:00Z", "ar");
  assert.equal(alert.title, "تم حل بلاغك");
  assert.deepEqual(alertTextFor(alert, "en"), { title: "Your report was resolved", body: "Resolved: Report T30." });
  assert.deepEqual(alertTextFor(alert, "ar"), { title: "تم حل بلاغك", body: "تم الحل: «Report T30»." });
  // وبلا عنوان: «بلاغك» / «your report».
  const bare = feedbackResolvedAlert({ id: "n2", createdBy: "u" }, "2026-12-01T09:00:00Z", "en");
  assert.equal(bare.title, "Your report was resolved");
  assert.deepEqual(alertTextFor(bare, "ar"), { title: "تم حل بلاغك", body: "تم الحل: «بلاغك»." });
  const stored = storedAlertText(alertTexts({ title: "رسالة من إدارة الإسطبل", body: "موعد التطعيم غدًا" },
    { title: "Message from stable management", body: "موعد التطعيم غدًا" }), "ar");
  assert.equal(stored.title, "رسالة من إدارة الإسطبل");
  assert.deepEqual(alertTextFor(stored, "en"), { title: "Message from stable management", body: "موعد التطعيم غدًا" });
});

test("الإشعارات القديمة بلا نصين تبقى مقروءة، وتُترجم نصوصها الثابتة المعروفة", () => {
  assert.deepEqual(alertTextFor({ kind: "app_feedback", title: "بلاغ جديد على التطبيق", body: "أمجد · Report T30" }, "en"),
    { title: "New app report", body: "أمجد · Report T30" });
  assert.deepEqual(alertTextFor({ kind: "feedback_resolved", title: "تم حل بلاغك", body: "تم الحل: «Report T30»." }, "en"),
    { title: "Your report was resolved", body: "Resolved: Report T30." });
  assert.deepEqual(alertTextFor({ kind: "app_feedback", title: "Report for stable management", body: "Open the reports inbox to review it." }, "ar"),
    { title: "بلاغ لإدارة الإسطبل", body: "افتح صندوق البلاغات للاطلاع عليه." });
  // نص غير معروف يُعرض كما حُفظ.
  assert.deepEqual(alertTextFor({ kind: "stock_low", title: "انخفاض مخزون رودس", body: "رودس · المتوفر: 3 ربطة" }, "en"),
    { title: "انخفاض مخزون رودس", body: "رودس · المتوفر: 3 ربطة" });
});

test("كل من يكتب تنبيهًا يحفظ النصين، والشاشة تعرض نص لغة القارئ", () => {
  for (const file of ["functions/src/notification-server.ts", "functions/src/feedback-server.ts", "functions/src/layers.ts"])
    assert.match(readFileSync(file, "utf8"), /storedAlertText\(alertTexts\(/, file);
  const screen = readFileSync("src/notifications.tsx", "utf8");
  assert.match(screen, /alertTextFor\(a, interfaceLanguage === "en" \? "en" : "ar"\)/);
  assert.match(screen, /<b>\{text\.title\}<\/b>/);
  assert.doesNotMatch(screen, /<b>\{a\.title\}<\/b>/);
});

test("نوع البلاغ بلغة الواجهة، و«محفوظة / Saved» أُزيلت فوق ملاحظة الحل", () => {
  assert.deepEqual([en.reportKindProblem, en.reportKindSuggestion, en.reportKindNote], ["Problem", "Suggestion", "Note"]);
  assert.deepEqual([ar.reportKindProblem, ar.reportKindSuggestion, ar.reportKindNote], ["مشكلة", "اقتراح", "ملاحظة"]);
  for (const file of ["src/feedback.tsx", "src/platform-ui.tsx", "src/report-kind.tsx"])
    assert.doesNotMatch(readFileSync(file, "utf8"), /REPORT_KINDS\[/, file);
  assert.doesNotMatch(readFileSync("src/feedback.tsx", "utf8"), /t\("saved"\)/);
});

test("العنوان بجانب الشارة: لا ينقسم حرفًا حرفًا، والشارة تنزل تحته إن ضاق السطر", () => {
  const css = readFileSync("src/style.css", "utf8");
  assert.match(css, /\.spread\.heading-with-pill \{\s*flex-wrap: wrap;/);
  assert.match(css, /\.spread\.heading-with-pill > h2 \{\s*overflow-wrap: break-word;/);
  const screen = readFileSync("src/notifications.tsx", "utf8");
  assert.match(screen, /className="spread heading-with-pill">\s*<h2>\{t\("sendNotification2"\)\}/);
  assert.match(screen, /className="spread heading-with-pill">\s*<h2>\{t\("yourAlerts"\)\}/);
});
