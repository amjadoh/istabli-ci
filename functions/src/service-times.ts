/**
 * عدد مرات الخدمة في الشهر (D-142). القاعدة كلها هنا، ويقرؤها الخادم والشاشة: المتفق عليه، والمنفّذ، وما ينتظر التأكيد، والباقي.
 * نص أمجد (٢٧ نوفمبر): «خدمة محسوبه بعدد معين بالشهر اذا خرج بعد مرتين يدفع حقها... قيمتها 100 واختار المالك يبغاها 3 مرات».
 * الأصل: ما وافق عليه مالك الخيل حد شهري لا يزيد إلا بطلبه أو موافقته، بجدول أو بدونه. وكل مرة تمت ضمنه تُحتسب ولا تضيع.
 */
import { ensure, serviceCorrectionChangesAmount, type Row, type State } from "./domain";
import { accountingStart } from "./accounting-boundary";
import { businessDay } from "./dates";
import { horsePresentOn } from "./feeding";
import { inClosedMonth, openFromProblem, settledMonth, DAY_IN_CLOSED_MONTH } from "./periods";
import { addDays, cents, lineTotal, weekday } from "./services";

type Agreed = { month: string; times: number };
/** أيام تخطاها النظام لاكتمال العدد: أول يوم وآخر يوم، وأيام الأسبوع ووقتها وسعرها يومها. شهر واحد في كل قطعة. */
type Held = { from: string; to: string; days: number[]; time: string; price: number };
const monthOf = (day: string) => day.slice(0, 7);
const nextMonthOf = (month: string) => monthOf(addDays(month + "-28", 7));
export const TIMES_COMPLETE = "اكتمل عدد مرات الخدمة لهذا الشهر، فلا تُحتسب مرة زيادة";

/* -------- المتفق عليه -------- */
/** أكثر عدد يُختار في الشهر. كل يوم خدمة يأتي أربع مرات على الأقل في أي شهر، فالعدد المختار ممكن دائمًا. خدمة بلا جدول: حتى 30. */
export const maxTimes = (schedule?: { days: number[] } | null) => schedule ? schedule.days.length * 4 : 30;
/** عدد المرات في الشهر كما أُرسل، أو `undefined`: كل المواعيد. */
export function readTimes(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const n = Number(value);
  ensure(Number.isInteger(n) && n >= 1 && n <= 30, "اختر عدد المرات في الشهر");
  return n;
}
const history = (entry?: Record<string, any>) => (entry?.timesHistory || []) as Agreed[];
/** العدد المتفق عليه لاشتراك الخيل في شهر، أو 0 (بلا عدد). `timesHistory` كتاريخ السعر: عدد جديد لا يغيّر حد شهر قبله. ويبقى على خدمة أُوقفت. */
export const agreedTimes = (entry: Record<string, any> | undefined, month: string) => Number(history(entry).filter((x) => x.month <= month).at(-1)?.times || 0);
/** آخر عدد اتُّفق عليه، ولو كان يسري من الشهر القادم. */
export const latestTimes = (entry?: Record<string, any>) => Number(history(entry).at(-1)?.times || 0);
function setTimes(entry: Row, month: string, times: number) {
  const before = history(entry).filter((x) => x.month < month);
  if (Number(before.at(-1)?.times || 0) !== times) before.push({ month, times });
  if (before.length) entry.timesHistory = before; else delete entry.timesHistory;
}
/** طلب مالك الخيل أو موافقته على عرض: العدد من هذا الشهر، زاد أو نقص. وما حلّ من مواعيده فوق عدد أقل لا يُلغى، ولا يُزاد عليه حتى الشهر القادم. */
export function agreeTimes(horse: Row, entry: Row, month: string, times = 0) {
  const { done, waiting } = countTimes(horse, entry.serviceId, month), used = done + waiting;
  setTimes(entry, month, times && Math.max(times, used));
  if (times && used > times) setTimes(entry, nextMonthOf(month), times);
  // ما تخطاه الحد السابق كان خارج الاتفاق، فلا يعود بعدد جديد.
  if (entry.held) { entry.held = (entry.held as Held[]).filter((x) => monthOf(x.from) < month); if (!entry.held.length) delete entry.held; }
}
/** الشهر الذي يسري منه عدد أقل يحدده الإسطبل: هذا الشهر، أو القادم إن حلّ من مواعيده (تمت أو تنتظر التأكيد) أكثر منه. */
export function reducedFrom(horse: Row, serviceId: string, month: string, times: number) {
  const { done, waiting } = countTimes(horse, serviceId, month);
  return times && times < done + waiting ? nextMonthOf(month) : month;
}
/** من بطاقة الخيل (P-022): العدد ينقص ولا يزيد على ما وافق عليه مالك الخيل، ولو أُوقفت الخدمة وأُعيدت. */
export function reduceTimes(horse: Row, entry: Row, month: string, value: unknown) {
  const agreed = latestTimes(entry), times = value === undefined ? agreed : readTimes(value) || 0;
  ensure(!agreed || (times > 0 && times <= agreed), "زيادة عدد المرات بطلب من مالك الخيل");
  if (times !== agreed) setTimes(entry, reducedFrom(horse, entry.serviceId, month, times), times);
  return times;
}

/* -------- المنفّذ والمعلّق والباقي -------- */
export const sessionDay = (c: Row) => businessDay(c.scheduledFor || c.originalDate || c.date);
const charges = (horse: Row) => (horse.serviceCharges || []) as Row[];
/** مرات الموعد التي حُسبت بالتسجيل اليدوي الذي يغطيه (صفر لو أُلغي ذلك التسجيل)؛ «تمت» على الموعد يحسب ما زاد عنها وحده. */
export const coveredQuantity = (horse: Row, record: Row) => record.coveredBy ? Number(charges(horse).find((c) => c.id === record.coveredBy && !c.cancelled)?.quantity || 0) : 0;
const net = (horse: Row, c: Row) => Math.max(0, Number(c.quantity || 1) - coveredQuantity(horse, c));
/** مرات الخدمة على الخيل في شهر الموعد (ولو قُيّد بعده): ما تم، وما ينتظر التأكيد. «لم تتم» والملغى ليسا منها، وموعد يغطيه تسجيل يدوي لا يُعدّ مرتين. */
export function countTimes(horse: Row, serviceId: string, month: string) {
  let done = 0, waiting = 0;
  for (const c of charges(horse)) if (["scheduled", "record"].includes(c.source) && c.serviceId === serviceId && !c.cancelled && monthOf(sessionDay(c)) === month)
    if (c.pending) waiting += net(horse, c); else done += net(horse, c);
  return { done, waiting };
}
const entryOf = (horse: Row, serviceId: string) => ((horse.services || []) as Row[]).find((e) => e.serviceId === serviceId);
/** ما بقي من عدد الشهر لموعد أو تسجيل جديد (`Infinity` بلا عدد). ما ينتظر التأكيد محجوز منه. */
export function timesLeft(horse: Row, serviceId: string, month: string) {
  const limit = agreedTimes(entryOf(horse, serviceId), month);
  if (!limit) return Infinity;
  const { done, waiting } = countTimes(horse, serviceId, month);
  return Math.max(0, limit - done - waiting);
}
/** أكثر كمية تقبلها «تمت» على موعد: الحد بعد ما نُفّذ في غيره. صفر: اكتمل العدد. */
export function maxDone(horse: Row, record: Row) {
  const month = monthOf(sessionDay(record)), limit = agreedTimes(entryOf(horse, record.serviceId), month);
  if (!limit) return 100;
  const others = countTimes(horse, record.serviceId, month).done - (record.pending || record.cancelled ? 0 : net(horse, record));
  return Math.min(100, coveredQuantity(horse, record) + Math.max(0, limit - others));
}
/** أكثر كمية يقبلها التسجيل اليدوي، بجدول أو بدونه. */
export const maxRecorded = (horse: Row, serviceId: string, month: string) => Math.min(100, timesLeft(horse, serviceId, month));

/** قرار الفريق على موعد: مبلغه بعده. */
export const performedAmount = (horse: Row, record: Row, skipped: boolean, quantity: number) =>
  record.billing !== "per_use" || skipped ? 0 : lineTotal(record.unitPrice, Math.max(0, quantity - coveredQuantity(horse, record)));
/** سبب رفض «تمت» أو «لم تتم» على موعد، أو "". شرط الخادم وشرط الأزرار معًا. `s`: الأشهر كما هي لمن يقرر (المفتوح للتعديل مقفل على الموظف). */
export function performanceProblem(s: Pick<State, "financialPeriods">, role: string | undefined, horse: Row, record: Row, decision: string, quantity: number) {
  if (inClosedMonth(s, String(record.date))) return DAY_IN_CLOSED_MONTH;
  const skipped = decision === "skip";
  if (!skipped && record.billing === "per_use" && quantity > maxDone(horse, record)) return TIMES_COMPLETE;
  const before = record.pending || record.cancelled ? 0 : cents(record.amount), change = Math.abs(cents(performedAmount(horse, record, skipped, quantity)) - before);
  // قرار لا يغيّر مبلغًا (تأكيد خدمة شهرية، أو «لم تتم» لموعد ينتظر) لا يمس الشهر المقفل بعده.
  if (change && openFromProblem(s, String(record.date))) return openFromProblem(s, String(record.date));
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٢ / Cx٥-٣): أول قرار تسجيل؛ وتصحيح قرار مسجل من الموظف يُقبل إن لم يغيّر مبلغًا مسجلًا. وموعد ألغاه
  // خروج الخيل محسوم بصفر، ولو كان ينتظر التأكيد (D-138، 9).
  return role === "employee" && change && (!record.pending || record.cancelled) ? serviceCorrectionChangesAmount(change / 100) : "";
}

/* -------- موعد تخطاه النظام لاكتمال العدد -------- */
/** يُحفظ يومه، فلو تحرر مكان في شهره («لم تتم»، أو إلغاء، أو رجوع الخيل) عاد بانتظار التأكيد ولم يضع. */
export function holdDay(entry: Row, day: string, plan: { days: number[]; time: string }, price: number) {
  const list: Held[] = entry.held ||= [], last = list.at(-1);
  if (last && monthOf(last.from) === monthOf(day) && last.time === plan.time && last.price === price && last.days.join() === plan.days.join()) last.to = day;
  else list.push({ from: day, to: day, days: [...plan.days], time: plan.time, price });
}
const sessionId = (serviceId: string, day: string) => "schedule_" + serviceId + "_" + day;
/** المواعيد المتخطاة التي لا سجل لها، بأيامها. */
const heldDays = (horse: Row, entry: Row) => ((entry.held || []) as Held[]).flatMap((x) => {
  const out: { day: string; x: Held }[] = [];
  for (let day = x.from; day <= x.to; day = addDays(day, 1)) if (x.days.includes(weekday(day)) && !charges(horse).some((c) => c.id === sessionId(entry.serviceId, day))) out.push({ day, x });
  return out;
});
/** معرّفات المواعيد المتخطاة قبل يوم النقل: رسومها على المالك القديم لو عادت وتأكدت، كالمعلّقة. */
export const heldSessionIds = (horse: Row, before: string) => ((horse.services || []) as Row[]).flatMap((e) => heldDays(horse, e).filter((h) => h.day < before).map((h) => sessionId(e.serviceId, h.day)));
/** يعيد من المواعيد المتخطاة ما تحرر له مكان، والأقدم أولًا، **بانتظار التأكيد** ولو كانت الخدمة آلية: لا يُحتسب ما لم يتم. بشروط الإقامة وبداية الحسابات والإقفال نفسها. */
export function recallHeld(s: State, horse: Row, instant: string, full: (horse: Row) => boolean) {
  const today = businessDay(instant), start = accountingStart(s);
  let changed = false;
  for (const entry of (horse.services || []) as Row[]) {
    const dropped = charges(horse).filter((c) => c.heldBack && c.cancelled && c.serviceId === entry.serviceId).map((row) => ({ day: sessionDay(row), row, x: undefined }));
    if (!dropped.length && !entry.held?.length) continue;
    const list = [...dropped, ...heldDays(horse, entry).map((h) => ({ ...h, row: undefined }))].sort((a, b) => a.day.localeCompare(b.day));
    for (const { day, row, x } of list) {
      if (timesLeft(horse, entry.serviceId, monthOf(day)) < 1 || day < start || !horsePresentOn(horse, day)) continue;
      if (row) { delete row.cancelled; delete row.horseLeft; delete row.heldBack; Object.assign(row, { pending: true, quantity: 1, amount: 0, updatedAt: instant }); }
      else {
        // جلسة سُجّلت يدويًا في اليوم نفسه هي الموعد.
        if (charges(horse).some((c) => c.source === "record" && !c.cancelled && c.serviceId === entry.serviceId && sessionDay(c) === day) || full(horse)) continue;
        (horse.serviceCharges ||= []).push({ id: sessionId(entry.serviceId, day), source: "scheduled", serviceId: entry.serviceId, name: entry.name, unit: entry.unit || "", billing: entry.billing,
          date: settledMonth(s, monthOf(day)) ? today : day, scheduledFor: day, time: x!.time, mode: "confirm", pending: true, quantity: 1, unitPrice: x!.price, amount: 0, version: 0, createdAt: instant });
      }
      changed = true;
    }
  }
  if (changed) horse.updatedAt = instant;
  return changed;
}
