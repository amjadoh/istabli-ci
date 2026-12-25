import { displayUnit } from "./display-unit";
import { FINANCE } from "./finance-terms";
import type { Row, State } from "./domain";
import { listedItem } from "./inventory";
import { horseAccount, ownerViews } from "./accounts";
import { isPrivateHorse } from "./services";
import { quantityDigits } from "./feeding";
import { reopenDeadline, REOPEN_ALERT_DAYS } from "./periods";
export type AlertKind =
  "collection_due" | "stock_low" | "stock_empty" | "app_update" | "app_feedback" | "management_message" | "feedback_resolved" | "month_reclose" | "page_approved" | "page_rejected" | "page_hidden" | "stable_suspended" | "employee_invite" | "employee_waiver";
export type StaffAlert = {
  key: string;
  kind: AlertKind;
  title: string;
  body: string;
  english?: {title:string;body:string};
  page: "income" | "inventory" | "update" | "feedback" | "notifications";
  horseId?: string;
  /** إسطبلي (D-134، الحكم 7): مالك سابق للخيل: يُفتح كشفه هو. */
  ownerKey?: string;
  mealTypeId?: string;
  amount?: number;
  versionCode?: number;
  channel?: "stable" | "beta";
};
/** إسطبلي (الجولة ٢٩، D64): نص التنبيه باللغتين، يُحفظ مع التنبيه فيُعرض بلغة القارئ وقت القراءة لا بلغته وقت الإرسال. */
export type AlertTexts = { ar: { title: string; body: string }; en: { title: string; body: string } };
export const alertTexts = (ar: { title: string; body: string }, en: { title: string; body: string }): AlertTexts =>
  ({ ar: { title: ar.title, body: ar.body }, en: { title: en.title, body: en.body } });
/** النص الذي يحفظه الخادم في حقلي title وbody (لغة المستلم وقت الإرسال، للإشعارات القديمة والجهاز)، ومعه النصان. */
export function storedAlertText(texts: AlertTexts, language: unknown) {
  const own = language === "en" ? texts.en : texts.ar;
  return { title: own.title, body: own.body, texts };
}
// التنبيهات المحفوظة قبل الجولة ٢٩ بلا texts: نصوصها الثابتة معروفة، فتُعرض بلغة القارئ؛ وما سواها يُعرض كما حُفظ.
const LEGACY_TITLES: [string, string][] = [
  ["بلاغ جديد على التطبيق", "New app report"], ["تم حل بلاغك", "Your report was resolved"],
  ["بلاغ لإدارة الإسطبل", "Report for stable management"], ["رسالة من إدارة الإسطبل", "Message from stable management"],
  ["تحصيل مستحقات الملاك اليوم", "Owner collections today"],
];
const LEGACY_BODIES: [string, string][] = [["افتح صندوق البلاغات للاطلاع عليه.", "Open the reports inbox to review it."]];
function legacyText(text: string, language: "ar" | "en", pairs: [string, string][]) {
  const pair = pairs.find(([ar, en]) => text === ar || text === en);
  return pair ? pair[language === "en" ? 1 : 0] : text;
}
/** نص التنبيه بلغة القارئ: النصان المحفوظان إن وُجدا، وإلا ترجمة النص الثابت القديم، وإلا النص كما حُفظ. */
export function alertTextFor(row: { title?: unknown; body?: unknown; kind?: unknown; texts?: Partial<AlertTexts> }, language: "ar" | "en") {
  const own = row.texts?.[language];
  if (own && typeof own.title === "string" && typeof own.body === "string") return { title: own.title, body: own.body };
  const title = String(row.title ?? ""), body = String(row.body ?? "");
  let localBody = legacyText(body, language, LEGACY_BODIES);
  if (row.kind === "feedback_resolved") {
    const subject = body.match(/^تم الحل: «(.*)»\.$/s)?.[1] ?? body.match(/^Resolved: (.*)\.$/s)?.[1];
    if (subject !== undefined) localBody = language === "en" ? `Resolved: ${subject}.` : `تم الحل: «${subject}».`;
  }
  return { title: legacyText(title, language, LEGACY_TITLES), body: localBody };
}
export type StockAlertState = {
  phase: "healthy" | "low" | "empty";
  sequence: number;
};
const amount = (n: number) =>
  "\u2066" +
  n.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }) +
  "\u2069";
export function riyadhClock(now: string) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Riyadh",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(now));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  return { day: `${p.year}-${p.month}-${p.day}`, hour: Number(p.hour) };
}
export const eligibleStaff = (u: Row) =>
  ["admin", "employee"].includes(u.role) &&
  u.disabled === false &&
  u.membershipApproved === true;
export const eligiblePushUser = (u: Row) =>
  ["admin", "employee", "owner", "viewer"].includes(u.role) &&
  u.disabled === false &&
  u.membershipApproved === true;
export const eligibleMessageMember = (u:Row) => !u.deleted && (eligiblePushUser(u) ||
  (u.role === "visitor" && u.disabled === false && u.membershipApproved === true));
export const eligiblePrimaryAdmin = (u: Row) =>
  eligiblePushUser(u) &&
  u.role === "admin" &&
  u.primary === true;
export const eligibleAlertRecipient = (alert: StaffAlert, u: Row) =>
  ["app_feedback","month_reclose","page_approved","page_rejected","page_hidden","stable_suspended","employee_invite","employee_waiver"].includes(alert.kind) ? eligibleStaff(u) && u.role === "admin" : alert.kind === "app_update"
    ? alert.channel === "beta"
      ? eligiblePrimaryAdmin(u)
      : eligiblePushUser(u)
    : alert.kind === "management_message" || alert.kind === "feedback_resolved" ? eligibleMessageMember(u)
    : eligibleStaff(u);
export const allowedAlertKinds = (u: Row): AlertKind[] =>
  eligibleStaff(u)
    ? ["collection_due", "stock_low", "stock_empty", "app_update", "management_message", "feedback_resolved", ...(u.role==="admin"?["app_feedback" as const, "month_reclose" as const, "page_approved" as const, "page_rejected" as const, "page_hidden" as const, "stable_suspended" as const, "employee_invite" as const, "employee_waiver" as const]:[])]
    : eligiblePushUser(u)
      ? ["app_update", "management_message", "feedback_resolved"]
      : eligibleMessageMember(u) ? ["management_message", "feedback_resolved"] : [];
/** At most three attempts within 24 hours; no seven-day platform retry policy. */
export function deliveryDecision(row: Row, now = Date.now()) {
  if (["sent", "cancelled", "failed", "not_needed"].includes(row.deliveryState))
    return "done";
  if (row.deliveryState === "sending" && Number(row.leaseUntil) > now)
    return "leased";
  if (
    !Number.isFinite(Date.parse(row.createdAt)) ||
    now - Date.parse(row.createdAt) >= 86400000
  )
    return "expired";
  return Number(row.deliveryAttempts || 0) >= 3 ? "limit" : "ready";
}
export function deviceWantsAlert(
  device: Row,
  alert: StaffAlert,
  now = Date.now(),
) {
  return (
    device.enabled === true &&
    Number(device.sessionExpiresAt) > now &&
    (["app_feedback", "management_message", "feedback_resolved", "month_reclose", "page_approved", "page_rejected", "page_hidden", "stable_suspended", "employee_invite", "employee_waiver"].includes(alert.kind) || !device.kinds || device.kinds.includes(alert.kind)) &&
    (alert.kind !== "app_update" ||
      Number(device.installedVersionCode || 0) < Number(alert.versionCode))
  );
}
/** إسطبلي (D-134، الحكم 7، وD-021): ما بقي على كل مالك من كل خيل حتى اليوم: المالك الحالي، ومالك سابق بقي عليه شيء، كلٌّ ببنوده. لإشعار المستحق اليوم ولتذكير المتأخر:
 *  كانا على المالك الحالي وحده، فـ3,000 بقيت على فهد بعد نقل خيله لا يصل عنها إشعار ولا تذكير. */
const openStatements = (s: State, today: string) => s.horses.filter((h) => !isPrivateHorse(h)).flatMap((horse) => ownerViews(s, horse).map((owner) =>
  ({ horse, owner, items: horseAccount(s, horse, today, undefined, owner.key).items.filter((x) => x.remaining > 0) })));
/** الملاك الذين عليهم متأخر اليوم. */
export const overdueOwners = (s: State, today: string) =>
  new Set(openStatements(s, today).filter((x) => x.owner.id && x.items.some((i) => i.dueDate < today)).map((x) => x.owner.id));
export function collectionDueAlerts(s: State, today: string): StaffAlert[] {
  return openStatements(s, today).flatMap(({ horse: h, owner, items }) => {
    const remaining = items.filter((x) => x.dueDate === today).reduce((n, x) => n + x.remaining, 0);
    if (remaining < 0.005) return [];
    const previous = owner.key !== undefined;
    return [
      {
        key: `due_${h.id}_${today}${previous ? "_" + owner.key : ""}`,
        kind: "collection_due" as const,
        title: FINANCE.taskCollection,
        body: `${h.name} · ${previous ? `المالك السابق ${owner.name} · ` : ""}${FINANCE.today} ${amount(remaining)} ر.س`,
        english: {title:"Owner collections today",body:`${h.name} · ${previous ? `Previous owner ${owner.name} · ` : ""}Due today ${amount(remaining)} SAR`},
        page: "income" as const,
        horseId: h.id,
        ...(previous ? { ownerKey: owner.key } : {}),
        amount: Math.round(remaining * 100) / 100,
      },
    ];
  });
}
const MONTH_NAMES: [string, string][] = [["يناير", "January"], ["فبراير", "February"], ["مارس", "March"], ["أبريل", "April"], ["مايو", "May"], ["يونيو", "June"],
  ["يوليو", "July"], ["أغسطس", "August"], ["سبتمبر", "September"], ["أكتوبر", "October"], ["نوفمبر", "November"], ["ديسمبر", "December"]];
/** إسطبلي (G-02، قرار أمجد ٢١ ديسمبر): تنبيه مالك الإسطبل ونائبه قبل الإقفال التلقائي لشهر مفتوح للتعديل بيومين. مرة واحدة لكل مهلة. */
export function reopenedCloseAlerts(periods: Row[], today: string): StaffAlert[] {
  return periods.flatMap((p) => {
    const last = reopenDeadline(p);
    if (!last || today > last) return [];
    const from = new Date(Date.parse(last + "T00:00:00Z") - REOPEN_ALERT_DAYS * 86400000).toISOString().slice(0, 10);
    if (today < from) return [];
    const [year, month] = String(p.id).split("-"), names = MONTH_NAMES[Number(month) - 1];
    if (!names) return [];
    const day = (d: string) => "\u2066" + d + "\u2069";
    return [{
      key: `reopen_close_${p.id}_${last}`,
      kind: "month_reclose" as const,
      title: "إقفال تلقائي قريب لشهر مفتوح للتعديل",
      body: `شهر ${names[0]} ${day(year)} مفتوح للتعديل، وسيُقفل تلقائيًا في نهاية يوم ${day(last)}. أكمل التصحيح ثم أقفله قبل ذلك.`,
      english: { title: "A month open for editing will close automatically soon",
        body: `${names[1]} ${year} is open for editing and will close automatically at the end of ${last}. Finish the corrections and close it before then.` },
      page: "notifications" as const,
    }];
  });
}
export function stockAlert(
  meal: Row,
  old?: StockAlertState,
): { state: StockAlertState; alert?: StaffAlert } {
  const stock = Number(meal.currentStock || 0), phase = stockPhase(meal);
  const sequence = (old?.sequence || 0) + (old?.phase === phase ? 0 : 1);
  const state = { phase, sequence } as StockAlertState;
  const rank = { healthy: 0, low: 1, empty: 2 };
  if (phase === "healthy" || rank[phase] <= rank[old?.phase || "healthy"])
    return { state };
  const empty = phase === "empty";
  return {
    state,
    alert: {
      key: `stock_${meal.id}_${phase}_${sequence}`,
      kind: empty ? "stock_empty" : "stock_low",
      title: `${empty ? "نفاد" : "انخفاض"} مخزون ${meal.name}`,
      body: `${meal.name} · المتوفر المحسوب \u2066${stock.toLocaleString("en-US", { maximumFractionDigits: quantityDigits(stock) })}\u2069 ${meal.unit}`,
      english:{title:`${empty?"Out of stock":"Low stock"}: ${meal.name}`,body:`${meal.name} · In stock: ${stock.toLocaleString("en-US",{maximumFractionDigits:quantityDigits(stock)})} ${displayUnit(meal.unit, "en")}`},
      page: "inventory",
      mealTypeId: meal.id,
    },
  };
}
const stockPhase = (meal: Row) => Number(meal.currentStock || 0) <= 0 ? "empty" : Number(meal.currentStock || 0) <= Number(meal.minThreshold || 0) ? "low" : "healthy";
/** إسطبلي (D-125، ٢٢ ديسمبر): تنبيه المخزون المحفوظ يُعرض ما دام الصنف على حاله الذي نبّه عنه؛ يختفي بعد الشراء (أو حذف الصنف) فلا يقول
 *  «نفاد» وفي المخزن 350 كجم. ولكل صنف أحدث تنبيه وحده. `meals` غير موجودة: لم تصل الأصناف بعد، فيبقى المعروض كما هو. */
export function currentAlerts<T extends { kind: string; mealTypeId?: string; createdAt?: string }>(alerts: T[], meals?: Row[]): T[] {
  if (!meals) return alerts;
  const phases = new Map(meals.filter(listedItem).map((m) => [m.id, stockPhase(m)])), latest = new Map<string, T>();
  const isStock = (x: T) => x.kind === "stock_low" || x.kind === "stock_empty";
  for (const x of alerts) {
    const id = String(x.mealTypeId || "");
    if (isStock(x) && phases.get(id) === (x.kind === "stock_empty" ? "empty" : "low") &&
      String(x.createdAt || "") >= String(latest.get(id)?.createdAt || "")) latest.set(id, x);
  }
  return alerts.filter((x) => !isStock(x) || latest.get(String(x.mealTypeId || "")) === x);
}
/** Push banners omit financial details; the authenticated inbox provides the complete alert. */
/** يصل التنبيه لصاحب البلاغ مرة واحدة عند حلّه من مالك الإسطبل أو نائبه. */
export function feedbackResolvedAlert(note: { id: string; title?: string; text?: string; createdBy: string; inquiry?: boolean; resolution?: string }, now: string, language:"ar"|"en"="ar") {
  const subject = String(note.title || note.text || "").trim().slice(0, 80), answer = note.inquiry ? String(note.resolution || "").trim() : "";
  return {
    key: "feedback_resolved_" + note.id,
    kind: "feedback_resolved" as const,
    // إسطبلي (الجولة ٢٥): «تم الحل» حالة البلاغ الموحدة (كانت «عولج»)، والنص لا يكرر العنوان.
    // إسطبلي (الجولة ٢٩، D64): النصان معًا، فيقرؤه صاحب البلاغ بلغته الحالية.
    // إسطبلي (D-127، العطل 12): سؤال الزائر سؤال لا بلاغ، ونص رد الإسطبل نفسه في التنبيه. ملاحظة حل البلاغ تبقى للإدارة كما كانت.
    ...(note.inquiry
      ? { inquiry: true, ...storedAlertText(alertTexts({ title: "رد الإسطبل على سؤالك", body: answer }, { title: "The stable answered your question", body: answer }), language) }
      : storedAlertText(alertTexts(
        { title: "تم حل بلاغك", body: `تم الحل: «${subject || "بلاغك"}».` },
        { title: "Your report was resolved", body: `Resolved: ${subject || "your report"}.` }), language)),
    question: String(note.text || note.title || "").trim().slice(0, 1000),
    ...(answer ? { answer } : {}),
    page: "feedback" as const,
    feedbackId: note.id,
    userId: note.createdBy,
    read: false,
    createdAt: now,
    deliveryState: "pending",
  };
}
/** إسطبلي (D-127): قرار المنصة على الصفحة العامة، لمالك الإسطبل ونائبه، ومعه سبب الرفض. */
export function pageReviewAlert(uid: string, version: number, approved: boolean, reason: string, now: string, language: unknown) {
  return {
    key: `page_review_${version}`, kind: approved ? "page_approved" as const : "page_rejected" as const,
    ...storedAlertText(approved
      ? alertTexts({ title: "نُشرت الصفحة العامة للإسطبل", body: "وافقت إدارة المنصة على صفحة الإسطبل، وهي ظاهرة الآن في دليل الإسطبلات." },
        { title: "Your stable's public page is live", body: "Platform administration approved the page. It is now shown in the stable directory." })
      : alertTexts({ title: "لم تُقبل الصفحة العامة للإسطبل", body: `السبب: ${reason.replace(/[.\s]+$/, "")}. عدّل الصفحة ثم أرسلها للمراجعة مرة أخرى.` },
        { title: "Your stable's public page was not approved", body: `Reason: ${reason.replace(/[.\s]+$/, "")}. Edit the page, then submit it for review again.` }), language),
    ...(approved ? {} : { reason }), page: "public_page" as const, userId: uid, read: false, createdAt: now, deliveryState: "pending",
  };
}
/** إسطبلي (D-131): إدارة المنصة أخفت الصفحة العامة: لمالك الإسطبل ونائبه بالسبب المكتوب. `at` وقت الإخفاء: كل إخفاء تنبيه. */
export function pageHiddenAlert(uid: string, reason: string, at: string, language: unknown) {
  const why = reason.replace(/[.\s]+$/, "");
  return {
    key: "page_hidden_" + at, kind: "page_hidden" as const,
    ...storedAlertText(alertTexts(
      { title: "أُخفيت الصفحة العامة للإسطبل", body: `السبب: ${why}. عدّل الصفحة ثم أرسلها للمراجعة لتعود إلى دليل الإسطبلات.` },
      { title: "Your stable's public page was hidden", body: `Reason: ${why}. Edit the page, then submit it for review to return it to the stable directory.` }), language),
    reason, page: "public_page" as const, userId: uid, read: false, createdAt: at, deliveryState: "pending",
  };
}
/** إسطبلي (P-079، حكم محمد في مراجعة الجولة السادسة): إدارة المنصة أوقفت الإسطبل: لمالكه ونائبه بالسبب المكتوب، مثل إخفاء الصفحة. */
export function stableSuspendedAlert(uid: string, reason: string, at: string, language: unknown) {
  const why = reason.replace(/[.\s]+$/, "");
  return {
    key: "stable_suspended_" + at, kind: "stable_suspended" as const,
    ...storedAlertText(alertTexts(
      { title: "أُوقف الإسطبل مؤقتًا", body: `السبب: ${why}. تتوقف الصفحة العامة والدعوات الجديدة وانضمام الزوار، ويستمر عمل الإسطبل اليومي ولا يُحذف شيء.` },
      { title: "Your stable was temporarily suspended", body: `Reason: ${why}. The public page, new invitations and new visitors are paused. The stable's daily work continues and nothing is deleted.` }), language),
    reason, page: "public_page" as const, userId: uid, read: false, createdAt: at, deliveryState: "pending",
  };
}
/** إسطبلي (D-131): بلاغ أُرسل إلى إدارة التطبيق وحُلّ: لصاحبه في إسطبله، مثل حل بلاغ الإسطبل. ملاحظة الحل تبقى لإدارة التطبيق (D-127). */
export function platformReportResolvedAlert(report: { id: string; uid: string; text?: unknown }, now: string, language: unknown) {
  // بلاغ مالك الإسطبل من صندوقه يسبقه عنوان لإدارة المنصة (feedback-server)، ولا يُعاد عليه.
  const own = String(report.text || "").replace(/^\[بلاغ من إدارة الإسطبل: [^\]]*\]\s*/, "").trim(), subject = own.slice(0, 80);
  return {
    key: "platform_report_" + report.id, kind: "feedback_resolved" as const,
    ...storedAlertText(alertTexts(
      { title: "تم حل بلاغك", body: `تم الحل لدى إدارة التطبيق: «${subject || "بلاغك"}».` },
      { title: "Your report was resolved", body: `Resolved by app administration: ${subject || "your report"}.` }), language),
    question: own.slice(0, 1000),
    page: "feedback" as const, feedbackId: report.id, userId: report.uid, read: false, createdAt: now, deliveryState: "pending",
  };
}
const INVITE_TYPE: Record<string, [string, string]> = { owner: ["مالك خيل", "Horse owner"], viewer: ["وكيل المالك", "Owner's agent"] };
/** إسطبلي (D-128، P-058): دعوة أنشأها موظف، لمالك الإسطبل ونائبه: اسم الموظف والمدعو ونوع العضوية. بلا رابط ولا بريد: اسم كُتب فيه بريد أو رابط لا يُعرض. */
export function employeeInviteAlert(uid: string, inviteId: string, invite: { by: string; label: string; role: string }, now: string, language: unknown) {
  const name = /[@/]/.test(invite.label) ? "" : invite.label.trim(), [ar, en] = INVITE_TYPE[invite.role] || ["", ""];
  return {
    key: "employee_invite_" + inviteId.slice(0, 24), kind: "employee_invite" as const,
    ...storedAlertText(alertTexts(
      { title: "دعوة جديدة أنشأها موظف", body: `الموظف: ${invite.by}. المدعو: ${name || "لم يُكتب اسمه"}. نوع العضوية: ${ar}. يمكنك إلغاء الدعوة من «الأعضاء».` },
      { title: "A staff member created an invitation", body: `Staff member: ${invite.by}. Invitee: ${name || "no name entered"}. Membership type: ${en}. You can cancel the invitation from Members.` }), language),
    page: "notifications" as const, userId: uid, read: false, createdAt: now, deliveryState: "pending",
  };
}
/** إسطبلي (D-128، P-031): موظف ألغى رسوم عدم حضور، لمالك الإسطبل ونائبه: صاحب الحجز والمبلغ والسبب ومن ألغاها. المفتاح من الحجز، والرسوم تُلغى مرة واحدة. */
export function employeeWaiverAlert(uid: string, booking: Row, by: string, now: string, language: unknown) {
  const who = String((booking.who === "owner" ? booking.ownerName : booking.visitorName) || ""), sum = amount(Number(booking.feeWaiver?.amount || 0));
  const reason = String(booking.feeWaiver?.reason || "").replace(/[.\s]+$/, "");
  return {
    key: "employee_waiver_" + booking.id, kind: "employee_waiver" as const,
    ...storedAlertText(alertTexts(
      { title: "ألغى موظف رسوم عدم الحضور", body: `صاحب الحجز: ${who || "بلا اسم"}. المبلغ: ${sum} ر.س. السبب: ${reason}. ألغاها: ${by}.` },
      { title: "A staff member waived a no-show fee", body: `Booked by: ${who || "no name"}. Amount: SAR ${sum}. Reason: ${reason}. Waived by: ${by}.` }), language),
    // حذف حساب صاحب الحجز يزيل التنبيه الذي فيه اسمه (account-deletion).
    subjectId: String((booking.who === "owner" ? booking.ownerId : booking.visitorId) || ""),
    page: "notifications" as const, userId: uid, read: false, createdAt: now, deliveryState: "pending",
  };
}
/** إسطبلي (D-139، P-085): موظف ألغى حضورًا مسجّلًا، لمالك الإسطبل ونائبه. المفتاح بالوقت لأنه قد يتكرر. */
export function employeeAttendanceAlert(uid: string, booking: Row, by: string, why: string, now: string, language: unknown) {
  const undone = (booking.attendanceUndone || {}) as Row, who = String((booking.who === "owner" ? booking.ownerName : booking.visitorName) || ""), sum = amount(Number(undone.amount || 0));
  const reason = String(why || "").replace(/[.\s]+$/, "");
  return {
    key: "employee_attendance_" + booking.id + "_" + Date.parse(now), kind: "employee_waiver" as const, attendance: true,
    ...storedAlertText(alertTexts(
      { title: "ألغى موظف تسجيل حضور", body: `صاحب الحجز: ${who || "بلا اسم"}. المبلغ: ${sum} ر.س. السبب: ${reason}. ألغاه: ${by}.` },
      { title: "A staff member undid an attendance record", body: `Booked by: ${who || "no name"}. Amount: SAR ${sum}. Reason: ${reason}. Undone by: ${by}.` }), language),
    subjectId: String((booking.who === "owner" ? booking.ownerId : booking.visitorId) || ""),
    page: "notifications" as const, userId: uid, read: false, createdAt: now, deliveryState: "pending",
  };
}
export function pushCopy(kind: "app_update", channel: "stable" | "beta", stableName: string): {title: string; body: string};
export function pushCopy(kind: Exclude<AlertKind, "app_update">): {title: string; body: string};
export function pushCopy(kind: AlertKind, channel?: "stable" | "beta", stableName?: string) {
  if(kind==="app_feedback")return {title:"بلاغ جديد على تطبيق إسطبلي",body:"وصل بلاغ جديد. افتح التطبيق لمراجعته."};
  if(kind==="month_reclose")return {title:"إقفال تلقائي قريب لشهر مفتوح للتعديل",body:"افتح إسطبلي لإكمال التصحيح وإقفال الشهر."};
  if (kind === "app_update")
    return {
      title: (channel === "beta" ? "تحديث تجريبي جديد" : "تحديث جديد") + " · " + stableName,
      body: "تم معالجة وتحسين بعض الإجراءات",
    };
  return kind === "collection_due"
    ? {
        title: FINANCE.taskCollection,
        body: "يوجد مبلغ مستحق. افتح إسطبلي لمراجعة كشف الحساب.",
      }
    : kind === "stock_low"
      ? {
          title: "انخفاض المخزون",
          body: "وصل أحد الأصناف إلى حد التنبيه. افتح إسطبلي للمراجعة.",
        }
      : {
          title: "نفاد المخزون",
          body: "نفد أحد الأصناف. افتح إسطبلي للمراجعة.",
        };
}
