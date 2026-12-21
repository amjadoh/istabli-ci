// إسطبلي (الجولة ٣٠، ق-3، قرار أمجد ٢ ديسمبر، approved-decisions.md:130): «تسري الرسوم الجديدة من شهر».
// تغيير رسوم إيواء خيل قائم يسري افتراضيًا من الشهر القادم. والشهر الحالي مسموح فقط إن لم يُسدَّد من رسوم إيوائه شيء ولم يحل موعدها.
// سجل الرسوم (`boardingHistory`) يبقي الرسوم السابقة للأشهر قبل شهر السريان. دوال خالصة يستعملها الخادم (horse.save) والنموذج.
import type { Row, State } from "./domain";
import { ALL_OWNERS, horseAccount } from "./accounts";
import { boardingTerms } from "./boarding";

export const FEE_FROM_INVALID = "حدد الشهر الذي تسري منه الرسوم الجديدة: هذا الشهر أو شهر بعده خلال سنة";
export const FEE_FROM_CURRENT_PAID = "توجد دفعة مسجلة من رسوم إيواء هذا الشهر أو خدماته الشهرية؛ تسري الرسوم الجديدة من الشهر القادم أو بعده";
export const FEE_FROM_CURRENT_DUE = "حلّ موعد رسوم إيواء هذا الشهر؛ تسري الرسوم الجديدة من الشهر القادم أو بعده";
/** أبعد شهر سريان: سنة بعد الشهر الحالي. */
export const FEE_FROM_MONTHS_AHEAD = 12;

export const addMonths = (month: string, n: number) => {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
};
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** متى يجوز أن تسري الرسوم الجديدة. `reason`: "paid" سُدّد من رسوم الشهر الحالي شيء، "due" حلّ موعدها، "" مسموح. */
export function feeChangeWindow(s: State, h: Row, today: string) {
  const current = today.slice(0, 7);
  const items = horseAccount(s, h, today, undefined, ALL_OWNERS).items;
  const cycle = items.find((x) => x.kind === "boarding" && String(x.cycleKey || x.dueDate).slice(0, 7) === current);
  // إسطبلي (الجولة ٣١، ن-4): الشهر «مدفوع» إن سُدّد شيء من أي بند شهري فيه (الإيواء أو خدمة شهرية تتبعه)؛ كان: الإيواء وحده، فخيل
  // رسومه صفر وخدمته الشهرية مدفوع منها يُغيَّر أساسه من الشهر الحالي ويتغير مبلغ خدمة مدفوعة.
  const paid = items.some((x) => x.paid > 0 && (x === cycle || (x.kind === "service" && !!x.id && !x.id.startsWith("service_charge_") && x.id.endsWith("_" + current))));
  const reason: "" | "paid" | "due" = paid ? "paid" : !cycle ? "" : cycle.dueDate <= today ? "due" : "";
  return { current, next: addMonths(current, 1), last: addMonths(current, FEE_FROM_MONTHS_AHEAD), currentAllowed: !reason, reason };
}

/**
 * إسطبلي (مراجعة الجولة ٣٠، ن-3): على أي خيل تنطبق قاعدة ق-3، وبأي حال يُحكم على شهرها الحالي.
 * - خيل يُحتسب إيواؤه: هو نفسه.
 * - «ملك الإسطبل» حُسبت رسومه قبلُ (`previousBillingStart`) ويعود إيواءً: يُحكم عليه بدوراته من بدايته (الجديدة أو القديمة)،
 *   فلا يُلتف على «ولم يحل موعدها» بحفظتين.
 * - «ملك الإسطبل» لم يُحتسب عليه شيء: لا رسوم متفق عليها قبله، فرسومه من الشهر الحالي.
 */
export function feeChangeBasis(s: State, old: Row, status: string, start: string): { billed: boolean; state: State; horse: Row } {
  if (old.status !== "private" && old.dueDate) return { billed: true, state: s, horse: old };
  if (!old.previousBillingStart) return { billed: false, state: s, horse: old };
  const horse = { ...old, status: status === "private" ? "boarding" : status, dueDate: start || old.previousBillingStart };
  return { billed: true, state: { ...s, horses: s.horses.map((x) => x.id === old.id ? horse : x) }, horse };
}

/** رسالة رفض شهر السريان، أو "" إن كان مقبولًا. */
export function feeFromProblem(s: State, h: Row, month: unknown, today: string) {
  const w = feeChangeWindow(s, h, today);
  if (typeof month !== "string" || !MONTH.test(month) || month < w.current || month > w.last) return FEE_FROM_INVALID;
  if (month === w.current && w.reason) return w.reason === "paid" ? FEE_FROM_CURRENT_PAID : FEE_FROM_CURRENT_DUE;
  return "";
}

type Terms = { month: string; fee: number; policy: string };
/**
 * سجل الرسوم بعد الحفظ. `fee` و`policy` القيم الجديدة، و`from` شهر سريانهما (حين يتغير أحدهما).
 * - تغيّر الرسوم: تُحذف السجلات من شهر السريان فما بعده، ويُضاف سجل بالرسوم الجديدة وأساسها في شهر السريان.
 * - إسطبلي (الجولة ٣١، م٧): تغيّر أساس الاحتساب وحده يسري من شهر السريان نفسه (ق-3)، لا من الشهر الحالي: كل شهر من السريان
 *   فما بعده بأساسه الجديد ورسومه المتفق عليها لذلك الشهر (ومنها رسوم مجدولة لشهر قادم). كان: «يسري من الشهر الحالي».
 * - لا تغيير: السجل كما هو.
 */
export function nextBoardingHistory(old: Row, fee: number, policy: string, from: string, _today?: string): Terms[] {
  let history: Terms[] = [...((old.boardingHistory || []) as Terms[])];
  if (!history.length) history.push({ month: "0000-00", fee: Number(old.boardingFee || 0), policy: old.billingPolicy || "full_month" });
  const feeChanged = Math.round(fee * 100) !== Math.round(Number(old.boardingFee || 0) * 100);
  const policyChanged = policy !== (old.billingPolicy || "full_month");
  if (!feeChanged && !policyChanged) return history.sort((a, b) => a.month.localeCompare(b.month));
  // إسطبلي (مراجعة الجولة ٣٠، م-1، القرار المعتمد): الأشهر قبل أول سجل تأخذ أول رسوم سُجّلت (boardingTerms). خيل أُضيف هذا الشهر
  // سجله يبدأ بالشهر الحالي، فلو حُذف أو بُدّل لأُعيد تسعير أشهره السابقة (ومنها أشهر ق-1 المقفلة). فإن لم يكن في السجل شيء أقدم
  // من شهر السريان، تُثبَّت الرسوم القديمة أولًا بسجل «0000-00»، فتبقى الأشهر السابقة بسعرها وأساسها.
  if (!history.some((x) => x.month < from))
    history.push({ month: "0000-00", ...boardingTerms({ ...old, boardingHistory: history }, addMonths(from, -1)) });
  if (feeChanged && !policyChanged) {
    // إسطبلي (الجولة ٣١، م-2): الرسوم وحدها: أساس كل شهر من سجله (شهر السريان بأساسه القائم)، وتغييرات الأساس المجدولة بعده تبقى في
    // أشهرها بالرسوم الجديدة. كان: يُكتب الأساس الممرَّر (وهو المجدول المحفوظ على الخيل) من شهر السريان، فيُقدَّم الأساس المجدول.
    const base = { ...old, boardingHistory: history };
    const later = history.filter((x) => x.month > from).sort((a, b) => a.month.localeCompare(b.month));
    let last = boardingTerms(base, from).policy;
    history = history.filter((x) => x.month < from);
    history.push({ month: from, fee, policy: last });
    for (const x of later) if (x.policy !== last) { history.push({ month: x.month, fee, policy: x.policy }); last = x.policy; }
  } else if (feeChanged) {
    history = history.filter((x) => x.month < from);
    history.push({ month: from, fee, policy });
  } else {
    const atFrom = boardingTerms({ ...old, boardingHistory: history }, from).fee;
    history = history.filter((x) => x.month !== from).map((x) => x.month > from ? { ...x, policy } : x);
    history.push({ month: from, fee: atFrom, policy });
  }
  return history.sort((a, b) => a.month.localeCompare(b.month));
}

/** رسوم متفق عليها تسري في شهر قادم، لعرضها في ملف الخيل: { fee, month } أو null. */
export function scheduledFee(h: Row, today: string) {
  const month = today.slice(0, 7), now = boardingTerms(h, month).fee;
  const next = ((h.boardingHistory || []) as Terms[]).filter((x) => x.month > month)
    .sort((a, b) => a.month.localeCompare(b.month)).find((x) => Number(x.fee) !== now);
  return next ? { fee: Number(next.fee), month: next.month, current: now } : null;
}
