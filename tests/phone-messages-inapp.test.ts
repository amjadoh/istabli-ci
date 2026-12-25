// إسطبلي (D-127): ما يصل والتطبيق مفتوح: من صندوق الإسطبل المفتوح مرة واحدة، ومن إشعار الجهاز لما لا صندوق له فيه (الدعوة وإسطبل آخر).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { freshAlert, pushDestination, showsForegroundPush } from "../src/push-navigation";
import { FeedbackReplyBody } from "../src/feedback-reply";
import { INBOX_EVENTS, pushMessage, STORED_ALERTS } from "../functions/src/push-events";

const now = Date.parse("2026-12-22T09:00:00Z");
const row = (id: string, minutes: number, read = false) => ({ id, read, createdAt: new Date(now - minutes * 60000).toISOString() });
test("تنبيه جديد يُعرض مرة واحدة، ولا يُعرض ما كان محفوظًا ولا المقروء ولا القديم", () => {
  assert.equal(freshAlert(null, [row("a", 0)], now), undefined, "أول قراءة للصندوق");
  assert.equal(freshAlert(new Set(["a"]), [row("a", 0)], now), undefined);
  assert.equal(freshAlert(new Set(["a"]), [row("a", 0), row("b", 1), row("c", 2)], now)?.id, "b");
  assert.equal(freshAlert(new Set(), [row("read", 0, true), row("old", 11)], now), undefined);
});
test("إشعار الدعوة وإشعار إسطبل آخر يظهران والتطبيق مفتوح، والمحفوظ في الإسطبل المفتوح لا يتكرر، وإشعار حساب آخر لا يظهر", () => {
  const session = { uid: "u1", current: "s1", ready: true };
  const target = (kind: Parameters<typeof pushMessage>[0]["kind"], stableId = "s1", userId = "u1") => pushMessage({ kind, stableId }, userId, "t").data;
  assert.equal(showsForegroundPush(target("invite_new", "s2"), session), true);
  assert.equal(showsForegroundPush(target("invite_new", "s2"), { uid: "u1", current: null, ready: false }), true, "بلا إسطبل بعد");
  assert.equal(showsForegroundPush(target("boarding_approved"), session), false);
  assert.equal(showsForegroundPush(target("boarding_approved", "s2"), session), true);
  assert.equal(showsForegroundPush(target("appointment"), session), true, "التذكير بالموعد غير محفوظ");
  assert.equal(showsForegroundPush(target("invite_new", "s2", "u2"), session), false);
});
test("كل حدث محفوظ له وجهة تفتح لصاحبه", () => {
  for (const [kind, box] of Object.entries(INBOX_EVENTS)) {
    const data = pushMessage({ kind: kind as any, stableId: "s1" }, "u1", "t").data;
    assert.equal(data.inbox, "1");
    for (const role of box === "staff_request" ? ["admin", "employee"] : box === "invite_used" ? ["admin"] /* D-131: لمالك الإسطبل ونائبه */ : kind.startsWith("payment_") ? ["owner", "viewer"] /* الدفعة لمالك الخيل ووكيله (T-040) */ : kind.startsWith("boarding_") ? ["owner", "viewer", "visitor"] : ["owner", "viewer", "visitor"])
      assert.equal(pushDestination(data, { uid: "u1", current: "s1", memberships: [{ id: "s1" }], ready: true, role }).action, "open", kind + " " + role);
  }
  assert.ok(STORED_ALERTS.has("feedback_answered"));
});
test("الضغط على الرد يفتح السؤال ونص الرد، والبلاغ يبقى بلاغًا", () => {
  const base = { kind: "feedback_resolved", createdAt: "2026-12-22T09:00:00Z" };
  const reply = renderToStaticMarkup(createElement(FeedbackReplyBody, { alert: { ...base, inquiry: true, question: "هل تستقبلون الأطفال؟", answer: "نعم، من عمر سبع سنوات.",
    title: "رد الإسطبل على سؤالك", body: "نعم، من عمر سبع سنوات." } }));
  assert.match(reply, /سؤالك<\/h3>.*هل تستقبلون الأطفال؟.*رد الإسطبل<\/h3>.*نعم، من عمر سبع سنوات\./s);
  assert.doesNotMatch(reply, /بلاغ|ملاحظة/);
  const report = renderToStaticMarkup(createElement(FeedbackReplyBody, { alert: { ...base, question: "الباب مكسور", title: "تم حل بلاغك", body: "تم الحل: «الباب مكسور»." } }));
  assert.match(report, /بلاغك<\/h3>.*تم الحل: «الباب مكسور»\./s);
  const screen = readFileSync("src/notifications.tsx", "utf8");
  assert.match(screen, /if \(a\.kind === "feedback_resolved"\) setAnswer\(a\)/);
  assert.match(readFileSync("src/feedback.tsx", "utf8"), /disabled=\{busy\|\|\(!!note\.inquiry&&!resolution\.trim\(\)\)\}/, "لا يُغلق السؤال بلا رد مكتوب");
});
