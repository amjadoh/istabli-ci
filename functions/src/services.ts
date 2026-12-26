/**
 * Stable services: horse services (stage 1) and bookings for owners and
 * visitors (stage 2). Pure, deterministic helpers only; the server applies
 * them inside one transaction (see service-commands.ts).
 *
 * Horse services live on the horse document (`services` subscriptions and
 * `serviceCharges` records). The horse document is already part of every
 * saved month basis and of the account revision, so a closed month keeps its
 * figures and the account keeps the same partial payment, advance credit and
 * arrears rules as boarding. Existing horses keep `boardingFee` untouched.
 */
import type { Actor, Row } from "./domain";
import { businessDay } from "./dates";
import { billingStartDay, boardingTerms } from "./boarding";
import { monthCents, standsOn, voidableEntries } from "./settlement";
import { arabicCount, joinBy, type CountNoun } from "./arabic-count";
import { monthlyServiceCents, monthDaysOf, pauseInMonth, pauseNote, stayDates } from "./service-pause";

export const BOARDING_SERVICE_ID = "boarding";
/** إسطبلي (D-142، D-043): سعر الإيواء الافتراضي حسب نوعه. «إيواء وتشبيه» بلا سعر خاص = سعر الإيواء. `undefined`: لم يُحدَّد سعر، وصفر سعر محدد. */
export function boardingPrice(services: Row[] | undefined, type: unknown = "boarding"): number | undefined {
  const s = (services || []).find((x) => x.id === BOARDING_SERVICE_ID), price = type === "boarding_breeding" ? s?.breedingPrice ?? s?.price : s?.price;
  return price === undefined || price === null ? undefined : Number(price);
}
export type ServiceKind = "horse" | "booking";
export type HorseBilling = "monthly" | "per_use";
export type ServiceUnit = "session" | "time" | "day";
export type NoShowRule = "none" | "percent" | "full";
export type BookingStatus =
  | "pending" | "confirmed" | "attended" | "no_show" | "cancelled" | "late_cancelled" | "rejected";

export const SERVICE_UNITS: Record<ServiceUnit, { label: string; plural: string }> = {
  session: { label: "جلسة", plural: "جلسات" },
  time: { label: "مرة", plural: "مرات" },
  day: { label: "يوم", plural: "أيام" },
};
export const SESSION_DURATIONS = [30, 60, 90] as const;
export const DURATION_LABELS: Record<number, string> = { 30: "نصف ساعة", 60: "ساعة", 90: "ساعة ونصف" };
export const BREAK_OPTIONS = [0, 10, 15, 30] as const;
export const FREE_HOURS_OPTIONS = [2, 6, 12, 24, 48] as const;
export const PERCENT_OPTIONS = [25, 50, 75] as const;
export const DAY_NAMES = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];
/** Bookings open this many days ahead, today included. */
export const BOOKING_WINDOW_DAYS = 30;
/** إسطبلي (T-147): 10,000 سجل لخيل واحد = 27 سنة بخدمة يومية، وقياسها مضغوطة 650 ألف بايت بأثقل الحالات، ومع صورة الخيل 914 ألفًا، تحت حد الوثيقة (MAX_PACKED). */
export const MAX_SERVICE_CHARGES = 10000;
export { serviceHistoryFull } from "./service-history";
export const BOOKING_STATUS: Record<BookingStatus, string> = {
  pending: "بانتظار التأكيد",
  confirmed: "مؤكد",
  attended: "حضر",
  no_show: "لم يحضر",
  cancelled: "ملغى",
  late_cancelled: "إلغاء متأخر",
  rejected: "مرفوض",
};
/** Statuses that hold a place in the slot. */
export const HOLDS_PLACE: BookingStatus[] = ["pending", "confirmed", "attended", "no_show"];
export const OPEN_BOOKING: BookingStatus[] = ["pending", "confirmed"];
/** حجز مالك أمواله على كشف الخيل (حضر بسعر، لم يحضر برسوم ولو أُلغيت، إلغاء متأخر برسوم) أو ستصير عليه (مؤكد). مبلغه يتبع اختيار نقل الملكية. */
export const bookingOnHorseAccount = (b: Record<string, any>) => b.who === "owner" && (b.status === "confirmed"
  || (b.status === "attended" && cents(b.price) > 0)
  || ((b.status === "no_show" || b.status === "late_cancelled") && cents(b.fee) > 0));
/** إسطبلي (T-153، D-021 «حكم محمد 26 ديس»): الحجز نفسه ينتقل مع «ينتقل» إن كان مؤكدًا ولم يبدأ موعده. ما فات (حضر، لم يحضر، إلغاء متأخر، أو بدأ موعده ولم يُسجَّل
 *  حضوره) يبقى باسم صاحبه في الخيارين، ومبلغه وحده يتبع الاختيار. كان كل حجز عليه مبلغ ينتقل، فيقرأ الجديد حجوزات السابق. */
export const bookingMovesWithHorse = (b: Record<string, any>, now: string) => b.who === "owner" && b.status === "confirmed" && slotStart(b.date, b.time) > Date.parse(now);
/** حالات الحجز التي يقرؤها horse.save لهذا الخيل (المؤكد، والمعلّق لقفل الموظف، وما قد تكون أمواله على الكشف). */
export const HORSE_SAVE_BOOKING_STATUSES: BookingStatus[] = ["confirmed", "pending", "attended", "no_show", "late_cancelled"];
/** إسطبلي (الجولة ٣٣، حكم يوم الخروج ومراجعة ٦): حالات حجز الخيل التي يلغيها الإخراج إن كان تاريخها في يوم الخروج أو بعده (ولم يُسجَّل حضوره)؛
 *  ويقرؤها horse.checkout لهذا الخيل وحده. */
export const EXIT_CANCELS_BOOKING: BookingStatus[] = ["confirmed", "pending"];

export const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
const fromCents = (n: number) => n / 100;

export const unitLabel = (unit: unknown) => SERVICE_UNITS[unit as ServiceUnit]?.label || "مرة";

/* ---------------- Stage 1: horse services ---------------- */

/** Price of a horse subscription in a month; null when the horse is not subscribed that month. */
export function subscriptionPrice(entry: Row, month: string): number | null {
  let price: number | null = null;
  for (const h of [...(entry.history || [])].sort((a: Row, b: Row) => a.month.localeCompare(b.month)))
    if (h.month <= month) price = h.price === null || h.price === undefined ? null : Number(h.price);
  return price;
}
/** إسطبلي (D-124، قرار أمجد ٢٢ ديسمبر): «تحسب متى ما تقدم الخدمه». سطر السجل الذي بدأ به تقديم الخدمة الشهرية السارية في الشهر:
 *  `startDate` تاريخ بدء الخدمة، و`startSetOn` يوم تسجيله (لا يُطالب بها متأخرة قبله). `null` لسجل قديم بلا تاريخ: يبقى على حسابه. */
export function serviceStartOf(entry: Row | undefined, month: string): Row | null {
  for (const h of ([...(entry?.history || [])] as Row[]).filter((x) => x.month <= month).sort((a, b) => b.month.localeCompare(a.month))) {
    if (h.price === null || h.price === undefined) return null;
    if (h.startDate) return h;
  }
  return null;
}
/** إسطبلي (D-124): اشتراك مسجل يبدأ في شهر قادم (لم يسرِ بعد)، أو null. */
export const upcomingService = (entry: Row | undefined, month: string): Row | null =>
  ([...(entry?.history || [])] as Row[]).filter((x) => x.month > month && x.price !== null && x.price !== undefined)
    .sort((a, b) => a.month.localeCompare(b.month))[0] || null;
/** السعر الساري هذا الشهر، أو سعر اشتراك مسجل يبدأ في شهر قادم؛ `null`: الخيل غير مشترك. */
export const subscribedPrice = (entry: Row, month: string): number | null => {
  const now = subscriptionPrice(entry, month), next = now === null ? upcomingService(entry, month) : null;
  return next ? Number(next.price) : now;
};
/** إسطبلي (T-123، D-124): فترة قُدّمت فيها الخدمة ثم أُوقفت، محفوظة على سطر شهر الإيقاف (`served`): من `from` (أو أول الشهر) إلى اليوم الذي
 *  قبل `until` (يوم الإيقاف لا يُحتسب، كيوم الخروج D-106). سطر قديم بلا `served` يبقى على حسابه. */
export type ServedSpan = { price: number; until: string; from?: string; setOn?: string };
const servedIn = (entry: Row | undefined, month: string) =>
  (((entry?.history || []) as Row[]).find((x) => x.month === month)?.served || []) as ServedSpan[];
/** فترات الخدمة في الشهر بعد إيقافها اليوم: ما سبق، والفترة السارية إلى أمس. خدمة لم تبدأ بعد، أو أُوقفت يوم بدئها، بلا فترة. */
export function servedUntil(entry: Row, month: string, today: string): ServedSpan[] {
  const price = subscriptionPrice(entry, month), start = serviceStartOf(entry, month), before = servedIn(entry, month);
  const from = start && String(start.startDate) > month + "-01" ? String(start.startDate) : month + "-01";
  if (price === null || from >= today) return before;
  return [...before, { price, until: today, ...(start && String(start.startDate).slice(0, 7) === month ? { from: String(start.startDate) } : {}),
    ...(start?.startSetOn ? { setOn: String(start.startSetOn) } : {}) }];
}
/** إسطبلي (D-124): رسوم الخدمة الشهرية في شهر، دالة واحدة للكشف والتقرير والمعاينات. الأيام المحتسبة: أيام الإقامة من تاريخ بدء الخدمة إلى إيقافها.
 *  - «بعدد أيام الإقامة»: أيام كل فترة بسعرها (فترتان بسعر واحد تُجمعان ثم تُقرّبان مرة).
 *  - «الشهر كاملًا»: الشهر مرة واحدة بآخر سعر، ولو أُوقفت فيه أو رجعت. بلا أي يوم خدمة: صفر.
 *  `undatedFrom`: بداية احتساب الإيواء؛ فترة بلا تاريخ بدء لا تُحتسب قبل شهرها. إسطبلي (D-134): الافتراضي بداية الخيل نفسه، فلا تنساها معاينة؛ وسندات النظام
 *  القديم تُمرَّر معها (billingStartDay). */
export function monthlyServiceCharge(h: Row, entry: Row, month: string, undatedFrom = billingStartDay(h)) {
  const current = subscriptionPrice(entry, month), start = serviceStartOf(entry, month), full = monthDaysOf(month), perDay = boardingTerms(h, month).policy === "per_day";
  const spansOf = (horse: Row) => {
    const stay = [...stayDates(horse, month)];
    return [...servedIn(entry, month).map((x) => ({ price: Number(x.price), from: x.from || "", until: x.until, setOn: x.setOn || "", dated: !!x.setOn })),
      ...(current === null ? [] : [{ price: current, from: start && String(start.startDate).slice(0, 7) === month ? String(start.startDate) : "", until: "",
        setOn: String(start?.startSetOn || ""), dated: !!start }])]
      .filter((x) => x.dated || !undatedFrom || month >= undatedFrom.slice(0, 7))
      .map((x) => ({ ...x, held: false, days: stay.filter((d) => d >= x.from && (!x.until || d < x.until)) })).filter((x) => x.days.length);
  };
  type Spans = ReturnType<typeof spansOf>;
  // إسطبلي (الجولة ٣٠، م٧-١): «تُخصم أيام الإيقاف» تطرح أيام الإيقاف من الأيام المحتسبة، بالهللة كـ«بعدد أيام الإقامة».
  const pausedIn = (list: Spans, horse: Row) => list.map((x) => pauseInMonth(entry, horse, month, x.from, x.until))
    .reduce((n, p) => ({ days: n.days + p.days, deducted: n.deducted + p.deducted }), { days: 0, deducted: 0 });
  const chargeOf = (list: Spans, horse = h) => {
    let paused = pausedIn(list, horse), amount = 0;
    const served = list.reduce((n, x) => n + x.days.length, 0);
    if (perDay) {
      for (const each of new Set(list.map((x) => x.price))) {
        const same = list.filter((x) => x.price === each);
        amount += monthlyServiceCents(cents(each), full, same.reduce((n, x) => n + x.days.length, 0), true, pausedIn(same, horse).deducted);
      }
    } else if (served && !(paused.deducted > 0 && paused.deducted >= served)) {
      // أيام الإيقاف المخصومة تُطرح ولو أُوقفت الخدمة نهائيًا أثناءها، فلا يزيد الإيقاف النهائي ما على المالك.
      const from = list[0].from;
      paused = pauseInMonth(entry, horse, month, from);
      amount = monthlyServiceCents(cents(list.at(-1)!.price), full, [...stayDates(horse, month)].filter((d) => d >= from).length, false, paused.deducted);
    }
    return { paused, cents: amount };
  };
  const spans = spansOf(h);
  // إسطبلي (D-107، D-147): «لا يُسترد شيء» يُبقي الخدمة السارية يوم الخروج بمبلغها قبله (بخصم إيقافها)، ولو خرج يوم 1. وبعد رجوعه في الشهر نفسه:
  // لا ينقص المحفوظ بإيقافها، ويزيد لو انتهى إيقاف مخصوم قبل موعده، وفترة جديدة لا يُحتسب منها إلا ما زاد سعرها على المحفوظ: أيامها مدفوعة به.
  const kept = keptServicesOf(h, month)?.[entry.serviceId];
  const ranAt = (x: Spans[number]) => !kept || x.from <= month + "-01" || x.from < kept.exit;
  const addedBy = (list: Spans) => perDay && kept ? chargeOf(list.filter((x) => !ranAt(x)).map((x) => ({ ...x, price: Math.max(0, x.price - kept.price) }))).cents : 0;
  const keptCharge = ({ cents: floor, total, exit }: KeptService) => {
    const home: Row = { ...h, stayPeriods: [...(h.stayPeriods || []), { entryDate: exit }] }, all = spansOf(home), base = chargeOf(perDay ? all.filter(ranAt) : all, home);
    return { paused: base.paused, base: base.cents, cents: Math.max(total, Math.max(floor, base.cents) + addedBy(spans)) };
  };
  if (kept && !spans.some(ranAt)) spans.unshift({ price: kept.price, from: "", until: "", setOn: "", dated: true, held: true, days: [kept.exit] });
  const days = spans.reduce((n, x) => n + x.days.length, 0), price = spans.at(-1)?.price ?? current ?? 0;
  const { paused, cents: amount, base = 0 } = kept ? keptCharge(kept) : { ...chargeOf(spans), base: undefined };
  // إسطبلي (D-129): نصيب كل فترة من مبلغ الشهر: الأولى بما كان عليها لو لم ترجع الخدمة، وكل فترة بعدها بما أضافته. المجموع هو الشهر نفسه بالهللة.
  let counted = 0;
  const parts = spans.map((x, i) => {
    // المحفوظ كله على ما قُدّم قبل الخروج، وعلى الفترة الجديدة ما زاد سعرها وحده.
    const upTo = i === spans.length - 1 ? amount : kept && perDay && !ranAt(spans[i + 1]) ? Math.max(counted, amount - addedBy(spans.slice(i + 1))) : Math.min(amount, Math.max(counted, chargeOf(spans.slice(0, i + 1)).cents));
    const part = { span: x, cents: upTo - counted, paused: pausedIn([x], h) };
    counted = upTo;
    return part;
  });
  return { price, days, spans, paused, cents: amount, parts, base };
}
/** مبلغ خدمة شهرية محفوظ على دورة شهر الخروج مع «لا يُسترد شيء»: `cents` و`price` يوم أول خروج (`exit`)، ويرتفع `cents` بإنهاء إيقاف مخصوم مبكر؛ و`total` أقل ما يبقى عليها بعد خروج ثانٍ. */
export type KeptService = { price: number; cents: number; exit: string; total: number };
export const keptServicesOf = (h: Row, month: string) => ((h.accountCycles || []) as Row[])
  .find((c) => String(c.dueDate).slice(0, 7) === month && c.prepaidExit === "keep")?.keptServices as Record<string, KeptService> | undefined;
/** بعد إنهاء إيقاف مخصوم مبكر: ما زاد على المحفوظ يثبت (بلا فرق سعر فترة جديدة)، فلا ينقصه إيقاف الخدمة بعده. */
export function raiseKept(h: Row, entry: Row, month: string) {
  const kept = keptServicesOf(h, month)?.[entry.serviceId];
  if (kept) kept.cents = Math.max(kept.cents, monthlyServiceCharge(h, entry, month).base);
}
/** الخدمات الشهرية السارية يوم الخروج بمبالغها قبله (`h` الخيل قبل الإخراج). */
export function servicesKeptAt(h: Row, exit: string, undatedFrom = billingStartDay(h)): Record<string, KeptService> {
  const month = exit.slice(0, 7), out: Record<string, KeptService> = {}, before = keptServicesOf(h, month);
  for (const entry of ((h.services || []) as Row[]).filter((x) => x.billing === "monthly" && x.history?.length)) {
    const { spans, price, cents: value } = monthlyServiceCharge(h, entry, month, undatedFrom);
    // غير سارية يوم الخروج (أُوقفت قبله، أو تعود بعده): يبقى محفوظها السابق كما هو.
    if (spans.some((x) => !x.held && (x.from <= month + "-01" || x.from < exit) && (!x.until || x.until > exit))) out[entry.serviceId] = { ...(before?.[entry.serviceId] || { price, cents: value, exit }), total: value };
  }
  return out;
}
export const SERVICE_START_INVALID = "حدد تاريخ بدء الخدمة";
export const SERVICE_START_BEFORE_ENTRY = "تاريخ بدء الخدمة يسبق دخول الخيل إلى الإسطبل";
export const SERVICE_START_ABSENT = "الخيل لم يكن في الإسطبل في تاريخ بدء الخدمة";
export const SERVICE_START_BEFORE_BOOKS = "تاريخ بدء الخدمة يسبق بداية الحسابات في الإسطبل";
export const SERVICE_START_CLOSED = "تاريخ بدء الخدمة يحتسب رسومًا في شهر مقفل؛ اختر تاريخًا في شهر مفتوح";
export const SERVICE_START_TOO_LATE = "تاريخ بدء الخدمة لا يتجاوز نهاية الشهر القادم";
export const SERVICE_START_SERVED = "تاريخ بدء الخدمة يقع في أيام محتسبة قبل إيقافها؛ اختر يوم الإيقاف أو يومًا بعده";
export const SERVICE_ALREADY_CHARGED = "الخدمة محتسبة على هذا الخيل في شهر هذا التاريخ";
/** آخر تاريخ يُقبل لبدء الخدمة: نهاية الشهر القادم. */
export const lastServiceStart = (today: string) => `${monthAfter(today.slice(0, 7))}-${String(monthDaysOf(monthAfter(today.slice(0, 7)))).padStart(2, "0")}`;
/** إسطبلي (D-124): سبب رفض تاريخ بدء خدمة شهرية، أو "" (الخادم). `closed` الأشهر المقفلة، و`books` بداية الحسابات. */
export function serviceStartProblem(h: Row, entry: Row | undefined, start: unknown, today: string, closed: string[], books = "") {
  if (typeof start !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(start) || Number.isNaN(Date.parse(start + "T00:00:00Z")) ||
    new Date(start + "T00:00:00Z").toISOString().slice(0, 10) !== start) return SERVICE_START_INVALID;
  if (start > lastServiceStart(today)) return SERVICE_START_TOO_LATE;
  const entered = [h.entryDate, ...((h.stayPeriods || []) as Row[]).map((p) => p.entryDate)].map((d) => businessDay(d)).filter(Boolean).sort()[0];
  if (entered && start < entered) return SERVICE_START_BEFORE_ENTRY;
  if (books && start < books) return SERVICE_START_BEFORE_BOOKS;
  if (closed.some((m) => m >= start.slice(0, 7))) return SERVICE_START_CLOSED;
  if (!stayDates(h, start.slice(0, 7)).has(start)) return SERVICE_START_ABSENT;
  if (entry && subscriptionPrice(entry, start.slice(0, 7)) !== null) return SERVICE_ALREADY_CHARGED;
  // إسطبلي (T-123): لا تتداخل فترتان: الفترة الجديدة من يوم الإيقاف أو بعده.
  if (((entry?.history || []) as Row[]).some((x) => ((x.served || []) as ServedSpan[]).some((p) => p.until > start))) return SERVICE_START_SERVED;
  return "";
}
/** إسطبلي (D-124): سجل السعر بعد بدء الخدمة في `start`: يبدأ سطرًا جديدًا في شهر البدء، وما قبله كما هو. وفترة قُدّمت في الشهر نفسه
 *  قبل إيقافها (`served`) تبقى محتسبة (T-123). */
export function startedHistory(history: Row[], price: number, start: string, today: string): Row[] {
  const month = start.slice(0, 7), served = history.find((x) => x.month === month)?.served;
  return [...history.filter((x) => x.month < month), { month, price, startDate: start, startSetOn: today, ...(served?.length ? { served } : {}) } as unknown as Row];
}
export const horseSubscription = (h: Row, serviceId: string) =>
  ((h.services || []) as Row[]).find((x) => x.serviceId === serviceId);

/** إسطبلي (D-148، أحكام المراجعة، 6): سعر الدليل الساري يوم `day` بتوقيت الرياض، من سجل أسعاره. قبل أول سعر محفوظ: أول سعر. */
function cataloguePrice(service: Row, day: string) {
  const history = (service.priceHistory || []) as Row[];
  return Number((history.filter((x) => businessDay(x.at) <= day).at(-1) || history[0] || service).price || 0);
}
/** سعر المرة لخدمة نُفذت يوم `day`: السعر المتفق عليه لهذا الخيل في شهره، وإلا سعر الدليل يومها. للمعاينة وللحفظ. */
export function perUsePrice(h: Row, service: Row, day: string) {
  const own = horseSubscription(h, service.id);
  return (own ? subscriptionPrice(own, day.slice(0, 7)) : null) ?? cataloguePrice(service, day);
}
export const isPrivateHorse = (h: Row) =>
  h.status === "private" || (h.status === "archived" && h.previousStatus === "private");

const monthAfter = (m: string) => {
  const [y, mo] = m.split("-").map(Number);
  return new Date(Date.UTC(y, mo, 1)).toISOString().slice(0, 7);
};

/** إسطبلي (الجولة ٣٠، م٧-١): `pause` أيام الإيقاف في الشهر وما خُصم منها، ليظهر الاختيار في كشف مالك الخيل. */
export type MonthlyLine = { serviceId: string; name: string; month: string; amount: number; pause?: { days: number; deducted: number; rule: string };
  /** إسطبلي (D-124): تاريخ بدء الخدمة إن وقع في هذا الشهر، وأقرب يوم تُستحق فيه (بدؤها أو يوم تسجيلها). */
  startDate?: string; notDueBefore?: string;
  /** إسطبلي (T-123): أيام تقديم الخدمة في شهر أُوقفت فيه (من وإلى، شاملين). */
  served?: { from: string; to: string }[];
  /** إسطبلي (D-129): خدمة أُوقفت ثم رجعت في الشهر نفسه: نصيب كل فترة وأقرب يوم تُستحق فيه. */
  parts?: (Pick<MonthlyLine, "amount" | "pause" | "startDate" | "notDueBefore" | "served">)[] };
/** Monthly subscriptions charged for each month the horse stays, up to `stop`.
 *  إسطبلي (الجولة ٢٦، ح-8، قرار ٢٨ نوفمبر ٢ب): الخدمة الشهرية تتبع الإيواء: لا تُحسب قبل بداية الاحتساب (`from`)،
 *  وفي «بعدد أيام الإقامة» تُجزّأ بأيام الإقامة في شهر الدخول والخروج. */
export function monthlyServiceLines(h: Row, stop: string, from = billingStartDay(h)): MonthlyLine[] {
  if (isPrivateHorse(h)) return [];
  const out: MonthlyLine[] = [];
  for (const entry of (h.services || []) as Row[]) {
    if (entry.billing !== "monthly" || !entry.history?.length) continue;
    let month = [...entry.history].map((x: Row) => x.month).sort()[0];
    for (let i = 0; i < 1200 && `${month}-01` <= stop; i++, month = monthAfter(month)) {
      // إسطبلي (D-124): تاريخ بدء محدد يغلب بداية احتساب الإيواء؛ وبلا تاريخ تتبع الخدمة الإيواء كما كانت.
      const { price, spans, paused, cents: amount, parts } = monthlyServiceCharge(h, entry, month, from);
      if (!spans.length || (price <= 0 && amount <= 0)) continue;
      const dueFrom = (x: (typeof spans)[number]) => [x.setOn && x.from, x.setOn].sort()[1];
      const servedDays = (x: (typeof spans)[number]) => ({ from: x.days[0], to: x.days.at(-1)! });
      const note = pauseNote(paused), startDate = spans[0].from, notDueBefore = dueFrom(spans[0]);
      out.push({ serviceId: entry.serviceId, name: entry.name, month, amount: fromCents(amount), ...(note ? { pause: note } : {}),
        ...(startDate ? { startDate } : {}), ...(notDueBefore ? { notDueBefore } : {}),
        ...(spans.some((x) => x.until) ? { served: spans.map(servedDays) } : {}),
        ...(parts.length > 1 ? { parts: parts.map(({ span, cents: value, paused: own }) => ({ amount: fromCents(value), ...(pauseNote(own) ? { pause: pauseNote(own)! } : {}),
          ...(span.from ? { startDate: span.from } : {}), ...(dueFrom(span) ? { notDueBefore: dueFrom(span) } : {}), served: [servedDays(span)] })) } : {}) });
    }
  }
  return out;
}
/** إسطبلي (الجولة ٣٢، C-01، وD-134): الخدمات والرسوم المسجلة على الخيل في شهر: كل رسم في شهره، وما أُلغي بعد إقفال شهره (`reversalDate`) يبقى فيه ويُطرح في شهر إلغائه. */
export const chargesOfMonth = (h: Row, month: string) => isPrivateHorse(h) ? 0 : fromCents(((h.serviceCharges || []) as Row[]).filter((c) => !c.pending)
  .reduce((n, c) => n + monthCents(voidableEntries(c.date, cents(c.amount), !!c.cancelled, c.reversalDate), month), 0));
/** وحدة الخدمة كمعدود: جلسة أو مرة أو يوم. */
export const countUnit = (unit: unknown): CountNoun => (unit === "session" || unit === "day" ? unit : "time");
export function chargeLabel(c: Row) {
  const q = Number(c.quantity || 1);
  return `${c.name}${q > 1 ? ` (${arabicCount(q, countUnit(c.unit))})` : ""}`;
}
/** Recorded charges (per-use services and owner bookings) dated up to `horizon`, as they stood on `asOf`. */
export function recordedCharges(h: Row, horizon: string, asOf = horizon) {
  if (isPrivateHorse(h)) return [];
  return ((h.serviceCharges || []) as Row[]).filter(
    // موعد غطّاه تسجيل يدوي (coveredBy) بلا مبلغ: بنده هو ذلك التسجيل.
    (c) => !c.pending && standsOn(!!c.cancelled, c.reversalDate, asOf) && !(c.coveredBy && !cents(c.amount)) && businessDay(c.date) && businessDay(c.date) <= horizon,
  );
}
/** Service revenue of a horse in a month, recognised like boarding: monthly on its month, per-use on its date. */
export function serviceRevenue(h: Row, month: string, from = billingStartDay(h)) {
  if (isPrivateHorse(h)) return 0;
  let total = cents(chargesOfMonth(h, month));
  for (const line of monthlyServiceLines(h, `${month}-31`, from)) if (line.month === month) total += cents(line.amount);
  return fromCents(total);
}
export const lineTotal = (unitPrice: number, quantity: number) => fromCents(cents(unitPrice) * quantity);

/* ---------------- Stage 2: bookings ---------------- */

export const toMinutes = (t: string) => {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
};
export const fromMinutes = (m: number) =>
  `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
export const validTime = (t: unknown) => typeof t === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

/** Start times generated from the working hours, session length and break. */
export function generateSlots(s: { from: string; to: string; duration: number; breakMinutes?: number }) {
  if (!validTime(s.from) || !validTime(s.to) || !(s.duration > 0)) return [];
  const out: string[] = [];
  const end = toMinutes(s.to);
  for (let t = toMinutes(s.from); t + s.duration <= end && out.length < 96; t += s.duration + (s.breakMinutes || 0))
    out.push(fromMinutes(t));
  return out;
}
/** Riyadh has no daylight saving: a slot starts at a fixed +03:00 offset. */
export const slotStart = (date: string, time: string) => Date.parse(`${date}T${time}:00+03:00`);
/**
 * إسطبلي: هل الحجز لصاحب الحساب نفسه؟ حجز الخيل لمالكه (لا للزائر)، وحجز الزائر لمن حجزه بحسابه
 * مهما صارت صفته بعدها (زائر قُبل طلب إيوائه فصار مالكاً يبقى يدير زياراته السابقة).
 */
export const ownsBooking = (a: Actor, b: Row) => ["owner", "viewer", "visitor"].includes(a.role) && (b.who === "owner"
  ? a.role !== "visitor" && b.ownerId === (a.ownerRecordId || a.uid)
  : b.visitorId === a.uid);

/** إسطبلي (D-127): مجموع حجوزات الزائر المؤكدة القادمة: لا تُستحق قبل الحضور، فتُعرض سطرًا منفصلًا عن رصيده. */
export const upcomingVisitorAmount = (bookings: Row[] | undefined, visitorId: string, now: number) => fromCents((bookings || [])
  .filter((b) => b.who === "visitor" && b.visitorId === visitorId && b.status === "confirmed" && slotStart(b.date, b.time) > now).reduce((n, b) => n + cents(b.price), 0));
export function upcomingServiceBookings(bookings: Row[], serviceId: string, now: number) {
  return bookings.filter(b => b.serviceId === serviceId && OPEN_BOOKING.includes(b.status) && slotStart(b.date, b.time) > now);
}

export const hoursUntil = (b: { date: string; time: string }, now: string) =>
  (slotStart(b.date, b.time) - Date.parse(now)) / 3600000;
/**
 * إسطبلي: نص الوقت الباقي على الموعد في تنبيه الإلغاء المتأخر. بالدقائق إن قلّ عن ساعة (كان يظهر «0 ساعة»)،
 * وبالساعات الكاملة غير المقرّبة لأعلى (كان 11.6 يظهر «12 ساعة» وهي مهلة الإلغاء المجاني نفسها).
 */
export const timeLeftText = (hours: number) =>
  hours >= 1 ? arabicCount(Math.floor(hours), "hour") : arabicCount(Math.max(1, Math.round(hours * 60)), "minute");
export const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
export const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const slotDocId = (serviceId: string, date: string) => `${serviceId}_${date}`;

/** إسطبلي (D-020، قرار أمجد ٢١ ديسمبر): مالك الإسطبل يحدد رسم واحد للإلغاء المتأخر وعدم الحضور (بدون `late`)، أو رسمين: `late` رسم الإلغاء
 * المتأخر، و`noShow` رسم عدم الحضور. */
export type LateRule = { noShow: NoShowRule; percent: number };
export type BookingPolicy = { freeHours: number; noShow: NoShowRule; percent: number; late?: LateRule; text: string };
const ruleText = (r: { noShow: NoShowRule; percent?: number }) =>
  r.noShow === "none" ? "لا رسوم" : r.noShow === "full" ? "رسوم الجلسة كاملة" : `${r.percent}% من رسوم الجلسة`;
function moveDeadlineText(hours: number) {
  return hours === 0 ? "يمكنك تعديل الحجز المؤكد حتى بداية الموعد."
    : "يمكنك تعديل الحجز المؤكد إذا بقي على الموعد " + arabicCount(hours, "hour") + " أو أكثر.";
}
export function policyText(p: { freeHours: number; noShow: NoShowRule; percent?: number; late?: LateRule }) {
  const free = `${joinBy("الإلغاء مجاني قبل الموعد بـ " + arabicCount(p.freeHours, "hour", { genitive: true }))}. ${moveDeadlineText(p.freeHours)}`;
  if (p.late) return `${free} الإلغاء المتأخر: ${ruleText(p.late)}. عدم الحضور: ${ruleText(p)}.`;
  if (p.noShow === "none") return `${free} لا توجد رسوم عند عدم الحضور أو الإلغاء المتأخر.`;
  if (p.noShow === "full") return `${free} في حال عدم الحضور أو الإلغاء المتأخر تُحتسب رسوم الجلسة كاملة.`;
  return `${free} في حال عدم الحضور أو الإلغاء المتأخر يُحتسب ${p.percent}% من رسوم الجلسة.`;
}
/** إسطبلي (D-127): سياسة محفوظة مع حجز (أو أرسلتها نسخة أقدم) بعدد غير مصرّف («6 ساعة»): تُعرض وتُقارن بالصيغة الصحيحة، فلا تُعد سياسة أخرى. */
export const policyWording = (text: string) => joinBy(text.replace(/(بـ )?(\d+) ساعة(?! واحدة)/g, (_, by: string | undefined, n: string) => (by || "") + arabicCount(Number(n), "hour", { genitive: !!by })));
export const FREE_OWNER_TEXT =
  "حجز مجاني لملاك الخيل. لا تترتب على هذا الحجز أي رسوم، ونرجو إلغاء الحجز عند تعذّر الحضور لإتاحة الموعد لغيرك.";
/** إسطبلي: نص الحجز المجاني للزائر (كان يظهر له نص ملاك الخيول). */
export const FREE_VISITOR_TEXT =
  "حجز مجاني. لا تترتب على هذا الحجز أي رسوم، ونرجو إلغاء الحجز عند تعذّر الحضور لإتاحة الموعد لغيرك.";

/** The price a booker pays: owners pay the owner price (or nothing when free for owners). */
export function bookingPrice(service: Row, who: "owner" | "visitor") {
  if (who === "visitor") return fromCents(cents(service.visitorPrice));
  return service.ownerFree ? 0 : fromCents(cents(service.ownerPrice));
}
/** The policy saved with a booking; a free booking never carries a fee. */
export function bookingPolicy(service: Row, price: number, who: "owner" | "visitor" = "owner"): BookingPolicy {
  const p = service.policy || {};
  if (!(price > 0)) {
    const freeHours = Number(p.freeHours || 0);
    const terms = who === "visitor" ? FREE_VISITOR_TEXT : FREE_OWNER_TEXT;
    return { freeHours, noShow: "none", percent: 0, text: terms + " " + moveDeadlineText(freeHours) };
  }
  const policy = { freeHours: Number(p.freeHours || 0), noShow: (p.noShow || "none") as NoShowRule, percent: Number(p.percent || 0),
    ...(p.late ? { late: { noShow: (p.late.noShow || "none") as NoShowRule, percent: Number(p.late.percent || 0) } } : {}) };
  return { ...policy, text: policyText(policy) };
}
/** No-show or late-cancellation fee, from the policy saved with the booking. With two fees (D-020) a late cancellation uses `late`. */
export function bookingFee(b: Row, kind: "no_show" | "late_cancel" = "no_show") {
  const price = cents(b.price), p = kind === "late_cancel" && b.policy?.late ? b.policy.late : b.policy || {};
  if (!(price > 0) || p.noShow === "none" || !p.noShow) return 0;
  if (p.noShow === "full") return fromCents(price);
  return fromCents(Math.round((price * Number(p.percent || 0)) / 100));
}
export const isLateCancellation = (b: Row, now: string) => hoursUntil(b as any, now) < Number(b.policy?.freeHours || 0);
/** إسطبلي: نهاية الجلسة (بداية الموعد + مدته المحفوظة مع الحجز). */
export const slotEnd = (b: { date: string; time: string; duration?: number }) =>
  slotStart(b.date, b.time) + Number(b.duration || 0) * 60000;
/** إسطبلي: هل يتداخل موعدان زمنياً (ولو بخدمتين مختلفتين)؟ */
export const overlaps = (a: { date: string; time: string; duration?: number }, b: { date: string; time: string; duration?: number }) =>
  slotStart(a.date, a.time) < slotEnd(b) && slotStart(b.date, b.time) < slotEnd(a);
/**
 * إسطبلي: صيغة واحدة لجوال الزائر، فلا يصير للرقم نفسه حسابان (05… و+966… و00966…).
 * الأرقام السعودية تُحفظ بصيغة 9665XXXXXXXX، وغيرها بأرقامه كما هي.
 */
export function normalizePhone(raw: unknown) {
  let digits = String(raw ?? "").replace(/[^\d]/g, "");
  if (digits.startsWith("00")) digits = digits.slice(2);
  if (/^05\d{8}$/.test(digits)) digits = "966" + digits.slice(1);
  else if (/^5\d{8}$/.test(digits)) digits = "966" + digits;
  return digits;
}
export function placesTaken(slots: Row[], serviceId: string, date: string, time: string) {
  const doc = slots.find((x) => x.id === slotDocId(serviceId, date));
  return Number(doc?.counts?.[time] || 0);
}

/**
 * Visitor account: charges (attended sessions and fees) paid in the order they were recorded.
 * A visitor with an unpaid no-show or late-cancellation fee cannot book.
 * إسطبلي (الجولة الخامسة، البند 15، D-020): الدفعة لا تتجاوز المستحق وقت تسجيلها، فما سُجّل بعدها (رسوم عدم حضور مثلًا) لا يأخذ منها شيئًا،
 * ولو كان تاريخه أقدم. كان الترتيب بالتاريخ ثم المعرّف، فيسبق `no_show_` جلسة مسددة في يومه ويُرفع منع الحجز. بند بلا وقت تسجيل: بتاريخه،
 * والجلسة قبل الرسوم عند التساوي، ثم المعرّف (ترتيب ثابت).
 */
// بوقت واحد للطرفين: بند قديم بتاريخه وحده = بداية يومه بالرياض، لا بمقارنة النص مع وقت غرينتش.
const chargeOrder = (c: Row) => Date.parse(String(c.createdAt || "")) || Date.parse(String(c.date || "").slice(0, 10) + "T00:00:00+03:00") || 0;
export function visitorBalance(account: Row | undefined) {
  const charges = ((account?.charges || []) as Row[])
    .filter((c) => !c.void)
    .sort((a, b) => chargeOrder(a) - chargeOrder(b) || Number(a.kind !== "session") - Number(b.kind !== "session") || String(a.id).localeCompare(String(b.id)));
  const payments = ((account?.payments || []) as Row[]).filter((p) => !p.void);
  let left = payments.reduce((n, p) => n + cents(p.amount), 0);
  const paidTotal = left;
  const lines = charges.map((c) => {
    const amount = cents(c.amount), use = Math.min(left, amount);
    left -= use;
    return { ...c, paid: fromCents(use), remaining: fromCents(amount - use) } as Row;
  });
  const unpaidFees = lines.filter((c) => c.kind !== "session").reduce((n, c) => n + cents(c.remaining), 0);
  const charged = charges.reduce((n, c) => n + cents(c.amount), 0);
  return {
    lines,
    charged: fromCents(charged),
    paid: fromCents(paidTotal),
    balance: fromCents(Math.max(0, charged - paidTotal)),
    credit: fromCents(Math.max(0, paidTotal - charged)),
    unpaidFees: fromCents(unpaidFees),
    blocked: unpaidFees > 0,
  };
}
/** إسطبلي (مراجعة الجولة السادسة): رصيد الزائر كما كان يوم `day`، بقاعدة النقد نفسها (visitorCash): دفعة بعده لا تُنقصه، وإلغاء بعده لم يقع. */
export function visitorBalanceAt(account: Row | undefined, day: string) {
  const live = (rows: Row[] | undefined, at: (x: Row) => unknown) => (rows || []).filter((x) => businessDay(at(x)) <= day && (!x.void || businessDay(x.reversalDate) > day)).map((x) => ({ ...x, void: false }) as Row);
  return visitorBalance(account && ({ ...account, charges: live(account.charges, (c) => c.date), payments: live(account.payments, (p) => p.paidAt) } as Row));
}
