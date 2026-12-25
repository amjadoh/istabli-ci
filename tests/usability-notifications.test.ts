// إسطبلي (سهولة الاستخدام، الإشعارات والبلاغات): C-26 «إرسال إشعار» (P-069): المجموعة المختارة، و«عضو محدد»، ونص لا يُمسح؛ وC-30 ما وصل وما أُرسل في صندوق البلاغات (P-070)؛ وC-41 زر البلاغات بلا نقطة ثابتة.
import { screen } from "./screen";
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { Row } from "../functions/src/domain";
import { ar } from "../src/i18n/ar";
import { ReportRecipientFilter, reportRecipientLabel, shownReports } from "../src/report-kind";

const { NotificationsPanel } = await import("../src/notifications");
const { FeedbackLauncher } = await import("../src/feedback");

const member = (id: string, displayName: string, role: string, extra = {}) => ({ id, displayName, role, email: id + "@example.test", membershipApproved: true, disabled: false, ...extra }) as Row;
const MEMBERS = [member("admin", "نورة", "admin"), member("salem", "سالم", "employee"), member("fahd", "فهد", "owner", { ownerRecordId: "o1" }), member("saad", "سعد", "owner", { ownerRecordId: "o2" }), member("sara", "سارة", "visitor")];
/** «إرسال إشعار» كما يراه مالك الإسطبل: المجموعة المضغوطة، وأسماء المختارين، ونص الرسالة ونوعها. */
function composer(lateOwners: string[] = []) {
  const view = screen(NotificationsPanel, { canCompose: true, users: MEMBERS, lateOwners, notifications: { isStaff: true, alerts: [], unread: 0, enabled: false, busy: false, error: "", enable: async () => {}, disable: async () => {}, open: async () => {} } } as unknown as Parameters<typeof NotificationsPanel>[0]);
  return Object.assign(view, {
    pressed: () => [...view.html().matchAll(/<button type="button" aria-pressed="true" class="selected">([^<]+)<\/button>/g)].map((m) => m[1]),
    chips: () => [...(view.html().match(/<div class="recipient-chips".*?<\/div>/s)?.[0] || "").matchAll(/<span>([^<]+)</g)].map((m) => m[1]),
    message: () => view.field("نص الرسالة").value as string, kind: () => view.field("نوع الرسالة").value as string,
  });
}

test("C-26: المجموعة المختارة وحدها مضغوطة بشكل التبويب المختار، وكانت الأزرار كلها سواء", async () => {
  const view = composer(["o2"]);
  assert.deepEqual(view.pressed(), [], "قبل الاختيار لا شيء مختار");
  assert.equal(view.html().split('aria-pressed="false"').length - 1, 5);
  await view.press("كل الملاك");
  assert.deepEqual([view.pressed(), view.chips()], [["كل الملاك"], ["فهد", "سعد"]]);
  await view.press("عليهم مستحقات متأخرة");
  assert.deepEqual([view.pressed(), view.chips()], [["عليهم مستحقات متأخرة"], ["سعد"]]);
  // مجموعة بلا أحد: مختارة، والعدد يقول لماذا لا أسماء تحتها.
  const none = composer();
  await none.press("عليهم مستحقات متأخرة");
  assert.deepEqual([none.pressed(), none.chips()], [["عليهم مستحقات متأخرة"], []]);
  assert.match(none.text(), /تم اختيار 0 عضو/);
});
test("C-26: «عضو محدد» لا «مالك محدد»: يفتح كل الأعضاء، ومن اختير بيده يبقى لو ضُغط ثانية", async () => {
  const view = composer();
  assert.doesNotMatch(view.text(), /مالك محدد/);
  await view.press("عضو محدد");
  assert.deepEqual([view.pressed(), view.chips()], [["عضو محدد"], []]);
  assert.match(view.text(), /اختر شخصًا أو أكثر/);
  for (const name of ["نورة", "سالم", "فهد", "سعد", "سارة"]) assert.match(view.text(), new RegExp(name + " (مالك الإسطبل|موظف|مالك خيل|زائر)"), name);
  await view.check(/^سالم/);
  await view.press("عضو محدد");
  assert.deepEqual([view.pressed(), view.chips()], [["عضو محدد"], ["سالم"]]);
});
test("C-26: تعديل مجموعة باليد يجعلها «عضو محدد»، و«تحديد جميع الأعضاء» هي «كل الأعضاء»", async () => {
  const view = composer();
  await view.press("كل الأعضاء");
  assert.deepEqual([view.pressed(), view.chips().length], [["كل الأعضاء"], 5]);
  await view.press(/^تم اختيار/);
  await view.check(/^سارة/, false);
  assert.deepEqual([view.pressed(), view.chips()], [["عضو محدد"], ["نورة", "سالم", "فهد", "سعد"]]);
  await view.check(/^تحديد جميع الأعضاء النشطين/);
  assert.deepEqual([view.pressed(), view.chips().length], [["كل الأعضاء"], 5]);
});

const { announcementFromStableManagement: NEWS, pleaseReviewYourHorseSAccountStatement: DUE, thereIsAnUpdateAboutYourHorse: HORSE } = ar;
test("C-26: «نوع الرسالة» يبدّل نصًا لم يغيّره المرسل بلا سؤال، ولو رجع إلى «اختر نصًا لتعديله»", async () => {
  const view = composer();
  for (const text of [DUE, HORSE, "", NEWS]) {
    await view.fill("نوع الرسالة", text);
    assert.deepEqual([view.message(), view.kind()], [text, text]);
    assert.doesNotMatch(view.text(), /تجاهل ما كتبته؟/);
  }
});
test("C-26: نص كتبه المرسل أو عدّله لا يُمسح باختيار نوع: يُسأل، و«متابعة الكتابة» تبقيه بنوعه، و«تجاهل» وحده يبدّله", async () => {
  for (const [before, written] of [["", "البيطري غدًا الساعة 9."], [NEWS, NEWS + "الإسطبل مغلق يوم الجمعة."]]) {
    const view = composer();
    if (before) await view.fill("نوع الرسالة", before);
    await view.fill("نص الرسالة", written);
    for (const other of [DUE, before ? "" : HORSE]) {
      await view.fill("نوع الرسالة", other);
      assert.equal(view.message(), written);
      assert.match(view.text(), /تجاهل ما كتبته؟ تجاهل متابعة الكتابة/);
      await view.press("متابعة الكتابة");
      assert.deepEqual([view.message(), view.kind()], [written, before]);
      assert.doesNotMatch(view.text(), /تجاهل ما كتبته؟/);
    }
    // من أكمل الكتابة والسؤال مفتوح فقد أبقى نصه.
    await view.fill("نوع الرسالة", DUE);
    await view.fill("نص الرسالة", written + " نعتذر.");
    assert.deepEqual([view.message(), view.kind()], [written + " نعتذر.", before]);
    assert.doesNotMatch(view.text(), /تجاهل ما كتبته؟/);
    await view.fill("نوع الرسالة", DUE);
    await view.press("تجاهل");
    assert.deepEqual([view.message(), view.kind()], [DUE, DUE]);
  }
});
test("C-26: نص أُفرغ يرجع نوعه إلى «اختر نصًا لتعديله»، فيُختار النوع نفسه من جديد", async () => {
  const view = composer();
  await view.fill("نوع الرسالة", DUE);
  await view.fill("نص الرسالة", "");
  assert.equal(view.kind(), "");
  await view.fill("نوع الرسالة", DUE);
  assert.equal(view.message(), DUE);
});

test("C-30: صندوق البلاغات يُصفّى بالجهة: ما وصل إلى إدارة الإسطبل، وما أرسلته إلى إدارة التطبيق (محفوظ بلا جهة)", () => {
  const notes = [{ id: "عضو", kind: "problem", destination: "stable" }, { id: "سؤال زائر", kind: "note", destination: "stable" }, { id: "بلاغ المالك", kind: "problem" }, { id: "قديم" }] as { id: string; kind?: "problem" | "note"; destination?: string }[];
  const ids = (...filter: ["" | "problem" | "note", "" | "stable" | "platform"]) => shownReports(notes, ...filter).map((n) => n.id);
  assert.deepEqual([ids("", ""), ids("", "stable"), ids("", "platform"), ids("problem", "stable"), ids("problem", "platform"), ids("note", "platform")],
    [["عضو", "سؤال زائر", "بلاغ المالك", "قديم"], ["عضو", "سؤال زائر"], ["بلاغ المالك", "قديم"], ["عضو"], ["بلاغ المالك", "قديم"], []]);
  // الخيارات بلفظ الجهة المكتوب في كل بلاغ، والجهة نفسها دالة واحدة.
  const chosen: string[] = [], filter = screen(ReportRecipientFilter, { value: "", onChange: (x: string) => { chosen.push(x); } });
  assert.equal(filter.text(), "الجهة المستلمة الكل إدارة الإسطبل إدارة التطبيق");
  assert.deepEqual(notes.map(reportRecipientLabel), ["إدارة الإسطبل", "إدارة الإسطبل", "إدارة التطبيق", "إدارة التطبيق"]);
  const panel = readFileSync("src/feedback.tsx", "utf8");
  assert.match(panel, /const visibleNotes = shownReports\(notes, kindFilter, recipientFilter\);/);
  assert.match(panel, /<ReportKindSelect filter value=\{kindFilter\} onChange=\{setKindFilter\}\/>\s*<ReportRecipientFilter value=\{recipientFilter\} onChange=\{setRecipientFilter\}\/>/);
  assert.match(panel, /\{!visibleNotes\.length&&<p className="muted">\{t\(notes\.length \? "noMatches" : "noFeedbackSentYet"\)\}<\/p>\}/, "«لا توجد بلاغات مرسلة» لصندوق فارغ، لا لتصفية بلا نتيجة");
  assert.doesNotMatch(panel, /destination === "stable" \? t\(/);
});

test("C-41: زر البلاغات العائم بلا نقطة: كانت ثابتة كأن فيه جديدًا دائمًا", () => {
  const html = renderToStaticMarkup(createElement(FeedbackLauncher, { visible: true, onOpen: () => {} }));
  assert.match(html, /<button class="feedback-launcher" aria-label="صندوق البلاغات"><svg /);
  assert.doesNotMatch(html, /<span/);
  for (const file of ["src/feedback.css", "src/theme-dark.generated.css"]) assert.doesNotMatch(readFileSync(file, "utf8"), /\.feedback-launcher>span/, file);
});
