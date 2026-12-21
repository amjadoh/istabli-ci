import { displayUnit } from "./display-unit";
import { FINANCE } from "./finance-terms";
import type { Row, State } from "./domain";
import { horseAccount } from "./accounts";
import { isPrivateHorse } from "./services";
export type AlertKind =
  "collection_due" | "stock_low" | "stock_empty" | "app_update" | "app_feedback" | "management_message" | "feedback_resolved";
export type StaffAlert = {
  key: string;
  kind: AlertKind;
  title: string;
  body: string;
  english?: {title:string;body:string};
  page: "income" | "inventory" | "update" | "feedback" | "notifications";
  horseId?: string;
  mealTypeId?: string;
  amount?: number;
  versionCode?: number;
  channel?: "stable" | "beta";
};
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
  alert.kind === "app_feedback" ? eligibleStaff(u) && u.role === "admin" : alert.kind === "app_update"
    ? alert.channel === "beta"
      ? eligiblePrimaryAdmin(u)
      : eligiblePushUser(u)
    : alert.kind === "management_message" ? eligibleMessageMember(u) : alert.kind === "feedback_resolved"
      ? eligiblePushUser(u)
    : eligibleStaff(u);
export const allowedAlertKinds = (u: Row): AlertKind[] =>
  eligibleStaff(u)
    ? ["collection_due", "stock_low", "stock_empty", "app_update", "management_message", "feedback_resolved", ...(u.role==="admin"?["app_feedback" as const]:[])]
    : eligiblePushUser(u)
      ? ["app_update", "management_message", "feedback_resolved"]
      : eligibleMessageMember(u) ? ["management_message"] : [];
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
    (["app_feedback", "management_message", "feedback_resolved"].includes(alert.kind) || !device.kinds || device.kinds.includes(alert.kind)) &&
    (alert.kind !== "app_update" ||
      Number(device.installedVersionCode || 0) < Number(alert.versionCode))
  );
}
export function collectionDueAlerts(s: State, today: string): StaffAlert[] {
  return s.horses.flatMap((h) => {
    if (isPrivateHorse(h)) return [];
    const remaining = horseAccount(s, h, today)
      .items.filter((x) => x.dueDate === today)
      .reduce((n, x) => n + x.remaining, 0);
    if (remaining < 0.005) return [];
    return [
      {
        key: `due_${h.id}_${today}`,
        kind: "collection_due" as const,
        title: FINANCE.taskCollection,
        body: `${h.name} · ${FINANCE.today} ${amount(remaining)} ر.س`,
        english: {title:"Owner collections today",body:`${h.name} · Due today ${amount(remaining)} SAR`},
        page: "income" as const,
        horseId: h.id,
        amount: Math.round(remaining * 100) / 100,
      },
    ];
  });
}
export function stockAlert(
  meal: Row,
  old?: StockAlertState,
): { state: StockAlertState; alert?: StaffAlert } {
  const stock = Number(meal.currentStock || 0),
    threshold = Number(meal.minThreshold || 0);
  const phase = stock <= 0 ? "empty" : stock <= threshold ? "low" : "healthy";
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
      body: `${meal.name} · المتوفر المحسوب \u2066${stock.toLocaleString("en-US", { maximumFractionDigits: 8 })}\u2069 ${meal.unit}`,
      english:{title:`${empty?"Out of stock":"Low stock"}: ${meal.name}`,body:`${meal.name} · In stock: ${stock.toLocaleString("en-US",{maximumFractionDigits:8})} ${displayUnit(meal.unit, "en")}`},
      page: "inventory",
      mealTypeId: meal.id,
    },
  };
}
/** Push banners omit financial details; the authenticated inbox provides the complete alert. */
/** يصل التنبيه لصاحب البلاغ مرة واحدة عند حلّه من مالك الإسطبل أو نائبه. */
export function feedbackResolvedAlert(note: { id: string; title?: string; text?: string; createdBy: string }, now: string, language:"ar"|"en"="ar") {
  const subject = String(note.title || note.text || "").trim().slice(0, 80) || (language==="en" ? "your report" : "بلاغك");
  return {
    key: "feedback_resolved_" + note.id,
    kind: "feedback_resolved" as const,
    title: language==="en" ? "Your report was resolved" : "تم حل بلاغك",
    // إسطبلي (الجولة ٢٥): «تم الحل» حالة البلاغ الموحدة (كانت «عولج»)، والنص لا يكرر العنوان.
    body: language==="en" ? `Resolved: ${subject}.` : `تم الحل: «${subject}».`,
    page: "feedback" as const,
    feedbackId: note.id,
    userId: note.createdBy,
    read: false,
    createdAt: now,
    deliveryState: "pending",
  };
}
export function pushCopy(kind: "app_update", channel: "stable" | "beta", stableName: string): {title: string; body: string};
export function pushCopy(kind: Exclude<AlertKind, "app_update">): {title: string; body: string};
export function pushCopy(kind: AlertKind, channel?: "stable" | "beta", stableName?: string) {
  if(kind==="app_feedback")return {title:"بلاغ جديد على تطبيق إسطبلي",body:"وصل بلاغ جديد. افتح التطبيق لمراجعته."};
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
