// إسطبلي (D-130، T-129): منطق شاشة «التحكم بالأعضاء» بلا واجهة، يُختبر وحده.
// المتاح والافتراضي ومن يتحكم من functions/src/switches.ts وحده: ما تعرضه الشاشة هو ما ينفّذه الخادم.
import type { ar } from "./i18n/ar";
import { SWITCHES, SWITCH_KEYS, switchCell, switchDefault, switchOn, switchOwner, type SwitchChange, type SwitchDoc, type SwitchGroup, type SwitchKey } from "../functions/src/switches";

export type { SwitchChange, SwitchGroup, SwitchKey };
export type TextKey = keyof typeof ar;
/** من يفتح الشاشة. */
export type Viewer = "platform" | "primary" | "deputy";
export type ControlsData = { general: SwitchDoc; stable: SwitchDoc; stables: number };
export type ControlDef = { key: string; section: string; right?: true };
export type Cell = { on: boolean; fixed: boolean; why?: TextKey };

/** الفئات لكل من يفتح الشاشة، بترتيب النموذج المعتمد. فئته هو آخر القائمة باسم «ما يخصني». */
export const GROUPS: Record<Viewer, readonly SwitchGroup[]> = {
  platform: ["primary", "deputy", "employee", "owner", "viewer", "visitor"],
  primary: ["deputy", "employee", "owner", "viewer", "primary"],
  deputy: ["employee", "owner", "viewer", "deputy"],
};
export const GROUP_TEXT: Record<SwitchGroup, TextKey> = {
  primary: "stableOwner", deputy: "deputyStableOwner", employee: "mcStaff", owner: "mcHorseOwner", viewer: "mcAgent", visitor: "mcVisitor",
};
export const FIXED_TEXT: Record<SwitchGroup, TextKey> = {
  primary: "mcFixedOwner", deputy: "mcFixedDeputy", employee: "mcFixedStaff", owner: "mcFixedHorseOwner", viewer: "mcFixedAgent", visitor: "mcFixedVisitor",
};
export const SECTION_TEXT: Record<string, TextKey> = {
  horses: "mcSecHorses", requests: "mcSecRequests", bookings: "mcSecBookings", payments: "mcSecPayments",
  expenses: "mcSecExpenses", stock: "mcSecInventory", members: "mcSecMembers", general: "mcSecApp",
};
/** حقوق ثابتة لا يوقفها أحد (P-033 وP-063 وP-071 وP-073 وP-074). تُعرض رمادية شغّالة، ولا مفتاح لها في الخادم. */
const EVERYONE: readonly SwitchGroup[] = ["primary", "deputy", "employee", "owner", "viewer", "visitor"];
const RIGHTS: readonly { key: string; groups: readonly SwitchGroup[] }[] = [
  { key: "own", groups: ["owner", "viewer"] }, { key: "rep", groups: EVERYONE },
  { key: "leave", groups: EVERYONE.filter((group) => group !== "primary") }, { key: "me", groups: EVERYONE },
];
export const controlsOf = (group: SwitchGroup): ControlDef[] => [
  ...SWITCH_KEYS.filter((key) => switchCell(key, group)).map((key) => ({ key, section: SWITCHES[key].section })),
  ...RIGHTS.filter((right) => right.groups.includes(group)).map((right) => ({ key: right.key, section: "general", right: true as const })),
];
const cap = (key: string) => key[0].toUpperCase() + key.slice(1);
/** اسم المفتاح وشرحه في القاموس: «paymentsCorrect» ← mcTPaymentsCorrect وmcNPaymentsCorrect. */
export const titleOf = (def: { key: string }) => ("mcT" + cap(def.key)) as TextKey;
export const noteOf = (def: { key: string }) => ("mcN" + cap(def.key)) as TextKey;

/** ما يعرضه المفتاح لمن فتح الشاشة، وهل يغيّره، ولماذا لا. grey لمدير المنصة وحده: الرمادي يعرض الافتراضي أو وضع إسطبل اختاره. */
export function cell(viewer: Viewer, group: SwitchGroup, def: ControlDef, data: ControlsData, grey: "start" | "stable" = "start"): Cell {
  if (def.right) return { on: true, fixed: true, why: "mcWhyRight" };
  const key = def.key as SwitchKey, holder = switchOwner(key, group);
  if (!holder) return { on: false, fixed: true, why: "mcWhyLocked" };
  const works = (k: SwitchKey, g: SwitchGroup) => switchOn(k, g, data.general, data.stable), on = works(key, group);
  // حجز الزائر وطلب إيوائه بلا من يراجعهما (D-143): يفتحهما مدير المنصة من مفتاح مالك الإسطبل، لا من هنا.
  const review = SWITCHES[key].needs;
  if (viewer === "platform" && holder === "platform" && review && !works(review, "primary")) return { on: false, fixed: true, why: "mcWhyNoReviewer" };
  if (viewer === "platform" && holder === "stable")
    return grey === "start" ? { on: switchDefault(key, group), fixed: true, why: "mcWhyStableStart" } : { on, fixed: true, why: "mcWhyStableNow" };
  if (viewer !== "platform") {
    if (holder === "platform") return { on, fixed: true, why: "mcWhyPlatform" };
    // needs: طلبات مالك الخيل تتوقف لو أوقفت المنصة «مراجعة الطلبات» عن مالك الإسطبل، فتظهر رمادية لا مفتاحًا لا يشتغل.
    const needs = SWITCHES[key].needs;
    if ((switchCell(key, "primary") && !works(key, "primary")) || (needs && !works(needs, "primary"))) return { on: false, fixed: true, why: "mcWhyPlatformOff" };
    if (group === "viewer" && switchCell(key, "owner") && !works(key, "owner")) return { on: false, fixed: true, why: "mcWhyHorseOwnerOff" };
    if (viewer === "deputy" && group === "deputy") return { on, fixed: true, why: "mcWhyOwner" };
    if (viewer === "deputy" && switchCell(key, "deputy") && !works(key, "deputy")) return { on, fixed: true, why: "mcWhyNotYours" };
  }
  return { on, fixed: false };
}
const saved = (group: SwitchGroup, key: SwitchKey, data: ControlsData) => (switchOwner(key, group) === "platform" ? data.general : data.stable)?.values?.[group]?.[key];
export const isEdited = (viewer: Viewer, group: SwitchGroup, def: ControlDef, data: ControlsData) =>
  !def.right && !cell(viewer, group, def, data).fixed && typeof saved(group, def.key as SwitchKey, data) === "boolean";
/** ما عدّله من فتح الشاشة وحده، بقيمة الرجوع للافتراضي. مدير المنصة: مفاتيحه العامة فقط، فلا يمس اختيار إسطبل. */
export const resetList = (viewer: Viewer, data: ControlsData, groups: readonly SwitchGroup[] = GROUPS[viewer]): SwitchChange[] =>
  groups.flatMap((group) => controlsOf(group).filter((def) => isEdited(viewer, group, def, data))
    .map((def) => ({ group, key: def.key as SwitchKey, on: switchDefault(def.key as SwitchKey, group) })));
/** من يتوقف معه إن أوقفت المنصة المفتاح عن مالك الإسطبل. المقفل دائمًا لا يُذكر: لا يتغيّر عليه شيء. */
export const fallout = (group: SwitchGroup, def: ControlDef): SwitchGroup[] => group !== "primary" || def.right ? []
  : (["deputy", "employee", "owner", "viewer", "visitor"] as const).filter((under) => SWITCH_KEYS.some((key) => (key === def.key && switchOwner(key, under) === "stable") || (SWITCHES[key].needs === def.key && !!switchOwner(key, under))));
/** المفتاح الذي يحكم صفحة كاملة. كشف مالك الخيل حق ثابت، فلا يدخل هنا. وقائمة الأعضاء تبقى للإدارة ولو توقفت إدارتها (D-143، 13). */
export const pageControl = (page: string, staffView: boolean, manager = false): SwitchKey | undefined =>
  ({ ...(manager ? {} : { members: "membersManage" }), controls: "membersManage", reports: "financeReports", activity: "activityLog", inventory: "stockManage",
    ...(staffView ? { expenses: "expensesRecord", income: "statementsView" } : {}) } as Record<string, SwitchKey>)[page];
/** أين يذهب من فتح صفحة متوقفة: صفحة مالية أخرى متاحة، وإلا «الرئيسية». */
export const pageInstead = (page: string, can: (key: SwitchKey) => boolean): string => !["expenses", "income", "reports"].includes(page) ? "dashboard"
  : (["expenses", "income", "reports"] as const).find((other) => other !== page && can(pageControl(other, true)!)) || "dashboard";
