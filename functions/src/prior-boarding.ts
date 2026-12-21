// إسطبلي (الجولة ٣٠، ق-1، قرار أمجد ٢ ديسمبر، approved-decisions.md:129): خيل تبدأ رسوم إيوائه من شهر مقفل.
// التقارير المقفلة تبقى كما حُفظت، ورسوم تلك الأشهر تظهر في دخل الشهر الحالي (المفتوح) سطرًا مستقلًا «رسوم إيواء عن أشهر سابقة».
// - كشف المالك يطالب بها كأي شهر إيواء (بنود الإيواء من بداية الاحتساب، فتظهر متأخرة).
// - الاعتراف بها إيرادًا مرة واحدة في الشهر الذي حُفظ فيه الخيل (`recognizedIn`)، وهو مفتوح دائمًا (closePeriods يقفل ما قبله).
// - إقفال ذلك الشهر لاحقًا يحفظ السطر في تقريره كبقية أرقامه.
// دوال خالصة: الخادم (horse.save) يحفظ النتيجة على الخيل، ومعاينة النموذج تستعمل الدالة نفسها.
import type { Row, State } from "./domain";
import { money, statementHorizon, horseHasFeeBooking } from "./domain";
import { accountingView } from "./accounting-boundary";
import { ALL_OWNERS, horseAccount } from "./accounts";
import { billingStartDay } from "./boarding";
import { activeCharge, chargeReversals, isPrivateHorse, reversedCharge } from "./services";
import { businessDay } from "./dates";

export type PriorBoardingEntry = { month: string; recognizedIn: string; boarding?: number; services?: number };

/** رسالة المنع (عربية، لها مقابل في server-messages.ts). */
export const PRIOR_BOARDING_LOCKED =
  "رسوم إيواء هذا الخيل لشهر مقفل محسوبة في تقرير محفوظ؛ لا تبدأ رسوم الإيواء بعد ذلك الشهر";

/** إسطبلي (الجولة ٣١، م١٣): تعديل يغيّر رسوم شهر مقفل يحسبها تقرير محفوظ (تاريخ الدخول أو بداية الاحتساب). */
export const CLOSED_CLAIM_CHANGED =
  "هذا التعديل يغيّر رسوم شهر مقفل محسوبة في تقرير محفوظ؛ التقارير المقفلة لا تتغير";
/** إسطبلي (الجولة ٣١، م٣، حكم المدير): تحويل خيل إلى «ملك الإسطبل» يمحو كل بنود كشفه (حلّ موعدها أو لم يحل)، أو رسومًا في تقرير مقفل. */
export const PRIVATE_OUTSTANDING =
  "لهذا الخيل رسوم في كشف حسابه، وتحويله إلى «ملك الإسطبل» يمحوها؛ استخدم «إخراج الخيل» لإيقاف الإيواء مع حفظ مستحقاته، وسجّل دفعة بالمتبقي";
/** إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٤): حجز مفتوح برسوم على الخيل يمنع تحويله إلى «ملك الإسطبل». */
export const PRIVATE_FEE_BOOKING =
  "على هذا الخيل حجز برسوم لم يُسجَّل حضوره. قبل تحويله إلى «ملك الإسطبل»: سجّل الحضور، أو ألغِ الحجز المؤكد، أو ارفض الطلب المعلّق.";
export const PRIVATE_CLOSED_REPORT =
  "رسوم هذا الخيل محسوبة في تقرير شهر مقفل؛ استخدم «إخراج الخيل» بدل تحويله إلى «ملك الإسطبل»";

const boardingMonth = (x: { cycleKey?: string; dueDate: string }) => String(x.cycleKey || x.dueDate).slice(0, 7);

/** مجموع بنود الإيواء في الكشف لشهر دورة واحد (كدالة boardingRevenue في finance.ts، بلا استيراد دائري). */
export function boardingOfMonth(items: { kind: string; cycleKey?: string; dueDate: string; amount: number }[], month: string) {
  return money(items.filter((x) => x.kind === "boarding" && boardingMonth(x) === month).reduce((n, x) => n + x.amount, 0));
}

/** إسطبلي (الجولة ٣١، م٤): بند خدمة شهرية في الكشف لشهر (`service_<id>_<الشهر>`)، لا خدمة مسجلة حسب عدد المرات. */
const monthlyServiceOf = (x: { kind: string; id?: string }, month: string) =>
  x.kind === "service" && !!x.id && !x.id.startsWith("service_charge_") && x.id.endsWith("_" + month);
export function monthlyServicesOfMonth(items: { kind: string; id?: string; amount: number }[], month: string) {
  return money(items.filter((x) => monthlyServiceOf(x, month)).reduce((n, x) => n + x.amount, 0));
}
type Item = { kind: string; id?: string; cycleKey?: string; dueDate: string; amount: number };

/** صف الخيل في ملخص شهر مقفل محفوظ. */
const reportRow = (period: Row | undefined, horseId: string) =>
  ((period?.summary?.horses || []) as Row[]).find((r) => r.id === horseId);
/** الخدمات حسب عدد المرات المسجلة للخيل في شهر (لا تتغير بعد إقفاله). */
const perUseOfMonth = (h: Row, month: string) => money(((h.serviceCharges || []) as Row[])
  .filter((c) => (activeCharge(c) || reversedCharge(c)) && businessDay(c.date).slice(0, 7) === month).reduce((n, c) => n + Number(c.amount || 0), 0));
/**
 * إسطبلي (الجولة ٣١، ح-1، حكم المدير): ما حسبه تقرير الشهر المقفل المحفوظ لهذا الخيل، لكل نوع: الإيواء (`expected`) والخدمات
 * الشهرية (`serviceExpected` ناقص الخدمات حسب عدد المرات المسجلة في الشهر). كان: أي `serviceExpected` موجب يُعدّ خدمات شهرية،
 * فخدمة بالمرة (50) في نوفمبر تُخرج نوفمبر كله من «أشهر سابقة» عند حفظ لاحق.
 */
function reportedOf(period: Row, h: Row) {
  const row = reportRow(period, String(h.id));
  if (!row) return { boarding: 0, services: 0 };
  return { boarding: money(Number(row.expected || 0)),
    // إسطبلي (الجولة ٣٢، الإصلاح، R-6): وتُعاد إليه عكوس رسوم أشهر مقفلة أُلغيت في هذا الشهر (chargeReversals، طُرحت من serviceExpected
    // في finance.ts)؛ العكس ليس نقصًا في خدمات الشهر الشهرية، فلا يُنشئ ولا يغيّر سطر «أشهر سابقة».
    services: money(Math.max(0, Number(row.serviceExpected || 0) + chargeReversals(h, String(period.id)) - perUseOfMonth(h, String(period.id)))) };
}
/** ما اعتُرف به في سطر «أشهر سابقة» لكل نوع. المحفوظ منذ الجولة ٣١ يحمل المبلغين؛ وسجل أقدم (بلا مبلغين) يُقرأ كما اعترف به
 *  إصداره: الإيواء من الكشف، والخدمات من الكشف فقط إن كان تقرير شهر الاعتراف يحمل `priorServices` (الإصدار السابق لم يعترف بها). */
function recognizedOf(e: PriorBoardingEntry, items: Item[], periods: Map<string, Row>, horseId: string) {
  const legacyServices = !!periods.get(e.recognizedIn) && !("priorServices" in (reportRow(periods.get(e.recognizedIn), horseId) || {}));
  return {
    boarding: typeof e.boarding === "number" ? e.boarding : boardingOfMonth(items, e.month),
    services: typeof e.services === "number" ? e.services : legacyServices ? 0 : monthlyServicesOfMonth(items, e.month),
  };
}

/**
 * الأشهر المقفلة التي يطالب بها كشف الخيل ولم يحسبها تقريرها المحفوظ، ومبلغ كل نوع، وشهر الاعتراف بها.
 * `s` الحالة بعد حفظ الخيل (`h` فيها بقيمه الجديدة)، و`old` الخيل قبل الحفظ (أو null لخيل جديد).
 * إسطبلي (الجولة ٣١، ح-1، حكم المدير): الخطة لا تعتمد إلا على بنود الكشف وتقارير الأشهر المقفلة وما اعتُرف به في أشهر مقفلة،
 * فأي حفظ لا يغيّر مطالبة شهر مقفل (اسم، ملاحظات، دفعة، إلغاء دفعة) يعيدها كما هي. ولكل شهر ونوع:
 * - ما حسبه التقرير المقفل أو سطر «أشهر سابقة» في شهر صار مقفلًا («المحسوب») لا يتغير: تعديل يغيّر مطالبة نوع محسوب يُرفض
 *   (PRIOR_BOARDING_LOCKED إن خرج الشهر من الكشف، وإلا CLOSED_CLAIM_CHANGED).
 * - نوع لم يُحسب في الشهر المقفل: مطالبته كلها تُعترف في الشهر الحالي (المفتوح)، بمبلغها المحفوظ على السجل.
 */
export function priorBoardingPlan(s: State, old: Row | null, h: Row, today: string): { entries: PriorBoardingEntry[]; problem: string } {
  const view = accountingView(s);
  const current = today.slice(0, 7);
  const closed = view.financialPeriods.filter((p) => p.closed && p.id < current).map((p) => p as Row);
  const periods = new Map(closed.map((p) => [String(p.id), p]));
  const isPrivate = h.status === "private" || (h.status === "archived" && h.previousStatus === "private");
  // إسطبلي (الجولة ٣١، م١): بداية الاحتساب من الكشف والسندات معًا (billingStartDay مع السندات القديمة)، داخل horseAccount.
  const before = old ? horseAccount({ ...s, horses: s.horses.map((x) => (x.id === old.id ? old : x)) }, old, today, undefined, ALL_OWNERS).items : [];
  const after = isPrivate ? [] : horseAccount(s, h, today, undefined, ALL_OWNERS).items;
  const locked = ((old?.priorBoarding || []) as PriorBoardingEntry[]).filter((e) => periods.has(e.recognizedIn))
    .map((e) => ({ month: e.month, recognizedIn: e.recognizedIn, ...recognizedOf(e, before, periods, String(h.id)) }));
  const entries: PriorBoardingEntry[] = [...locked];
  for (const p of closed) {
    const m = String(p.id), report = reportedOf(p, h);
    const mine = locked.filter((e) => e.month === m);
    const countedB = money(report.boarding + mine.reduce((n, e) => n + e.boarding, 0));
    const countedS = money(report.services + mine.reduce((n, e) => n + e.services, 0));
    const cB = boardingOfMonth(after, m), cS = monthlyServicesOfMonth(after, m);
    if ((countedB > 0 && cB !== boardingOfMonth(before, m)) || (countedS > 0 && cS !== monthlyServicesOfMonth(before, m)))
      return { entries: locked, problem: cB + cS === 0 ? PRIOR_BOARDING_LOCKED : CLOSED_CLAIM_CHANGED };
    const boarding = countedB > 0 ? 0 : cB, services = countedS > 0 ? 0 : cS;
    if (boarding > 0 || services > 0) entries.push({ month: m, recognizedIn: current, boarding, services });
  }
  return { entries: entries.sort((a, b) => a.month.localeCompare(b.month) || a.recognizedIn.localeCompare(b.recognizedIn)), problem: "" };
}

/**
 * إسطبلي (الجولة ٣١، ح-2، حكم المدير): تقديم بداية الاحتساب في شهر مفتوح قبل أي دفعة مسموح (تصحيح متعمد من مالك الإسطبل، والكشف
 * والتقرير يسقطان معًا)، لكن لا بصمت: ما يُزيله من بنود حلّ موعدها (متأخرة أو مستحقة اليوم) ولم تُسدَّد، بمبلغه وأشهره. دالة واحدة
 * تعرضها معاينة النموذج قبل الحفظ ويطابقها الحفظ (الاختبار يقارنها بفرق الكشف بعد الحفظ). المصروف على المالك والخدمة المسجلة
 * لا يتبعان البداية فلا يسقطان.
 */
export function billingStartDrop(s: State, old: Row, h: Row, today: string): { amount: number; months: string[] } {
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، د-م٣ / Cx٢-٥): النقص الكلي في المستحق الذي حلّ موعده ولم يُسدَّد بين الكشف قبل الحفظ وبعده،
  // لكل نوع وشهر مطالبة: البند المحذوف والبند الذي نقص مبلغه (خدمة شهرية «بعدد أيام الإقامة» يبقى معرّفها وينقص مبلغها 310 ← 160).
  // كان: البنود التي اختفى معرّفها وحدها، فنقص بند باقٍ لم يظهر في التحذير.
  const stateWith = (x: Row) => ({ ...s, horses: s.horses.some((y) => y.id === x.id) ? s.horses.map((y) => (y.id === x.id ? x : y)) : [...s.horses, x] });
  const due = (x: Row) => {
    const out = new Map<string, number>();
    for (const i of horseAccount(stateWith(x), x, today, undefined, ALL_OWNERS).items)
      if (i.amount > 0 && i.remaining > 0 && i.dueDate <= today) {
        const key = i.kind + "|" + String(i.cycleKey || i.dueDate).slice(0, 7);
        out.set(key, (out.get(key) || 0) + Math.round(i.remaining * 100));
      }
    return out;
  };
  const before = due(old), after = due(h);
  let cents = 0;
  const months = new Set<string>();
  for (const [key, was] of before) {
    const lost = was - (after.get(key) || 0);
    if (lost > 0) { cents += lost; months.add(key.split("|")[1]); }
  }
  return { amount: cents / 100, months: [...months].sort() };
}

/** إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-١): بنود كشف المالك التي تقيسها قاعدة الموظف («الموظف يسجل، والتصحيح والإلغاء للمدير ونائبه»: لا
 *  يغيّر مبلغًا مسجّلًا في كشف). لكل بند مفتاح: الخيل والنوع والشهر للإيواء، والمعرّف للمصروف والخدمة والحجز و«رصيد سابق». ومعه مبلغه
 *  (بالهللات) ومالكه. البنود المسجّلة (مصروف على المالك، خدمة أو حجز مسجّل، «رصيد سابق») كلها أيًّا كان تاريخها (حتى statementHorizon)؛
 *  والإيواء والخدمة الشهرية للأشهر التي يعرضها كشف المالك وحدها (حتى نهاية الشهر الحالي)، فلا يدخل إيواء شهر لاحق لأن مصروفًا مدّ الأفق
 *  (د٧-ع٢ / Cx٧-٦). كان: مجموع كل مالك (ownerDueChange وownerDueTotals)، فرفع ديسمبر 160 ← 310 يعوّضه خفض يناير وفبراير (Cx٧-١). */
// إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع١، القاعدة ٣ والحكم A): ومعه ما حلّ موعده من البند اليوم (`dueCents`، موعده ≤ اليوم).
export type StatementSnapshot = Map<string, { cents: number; dueCents: number; owner: string }>;
export function statementSnapshot(s: State, horses: Row[], today: string): StatementSnapshot {
  const out: StatementSnapshot = new Map(), current = today.slice(0, 7);
  for (const h of horses)
    for (const i of horseAccount(s, h, today, statementHorizon(s, h, today), ALL_OWNERS).items) {
      const monthly = i.kind === "boarding" || (i.kind === "service" && !i.id.startsWith("service_charge_"));
      const month = i.kind === "boarding" ? boardingMonth(i) : monthly ? i.id.slice(-7) : "";
      if (monthly && month > current) continue;
      const key = h.id + "|" + (i.kind === "boarding" ? "boarding|" + month : i.id);
      const was = out.get(key);
      const cents = Math.round(i.amount * 100);
      out.set(key, { cents: (was?.cents || 0) + cents, dueCents: (was?.dueCents || 0) + (i.dueDate <= today ? cents : 0), owner: String(h.ownerId || "") });
    }
  return out;
}
/** أكبر فرق مطلق لبند واحد بين لقطتين (ر.س): بند تغيّر مبلغه (الفرق)، أو ظهر أو اختفى، أو انتقل إلى مالك آخر (مبلغه)، أو انتقل من «حلّ
 *  موعده» إلى «لم يحل» أو العكس (مبلغه). إسطبلي (الجولة ٣١، الإصلاح الحادي عشر، د٨-ع١): كان تغيّر الموعد وحده لا يُعدّ، فيجعل الموظف 600
 *  مستحقة اليوم غير مستحقة بتصحيح الدخول إلى ما بعد اليوم. وتغيّر الموعد في الجهة نفسها من اليوم لا يُعدّ (د٣-٥: 1 ← 11 ديسمبر، واليوم 20). */
export function statementChange(before: StatementSnapshot, after: StatementSnapshot): number {
  let most = 0;
  for (const key of new Set([...before.keys(), ...after.keys()])) {
    const b = before.get(key), x = after.get(key);
    const diff = !b || !x ? (b?.cents || x?.cents || 0)
      : b.owner !== x.owner ? Math.max(b.cents, x.cents)
      // إسطبلي (الجولة ٣٢، N-07، القاعدة ٣: «بالرقم نفسه الذي يعرضه التحذير»): الأكبر من الفرقين؛ كان فرق المبلغ أولًا ثم الموعد (`||`)،
      // فبند تغيّر مبلغه وموعده معًا يُرفض بفرق المبلغ (212.90) والتحذير يذكر ما حلّ موعده (600).
      : Math.max(Math.abs(x.cents - b.cents), Math.abs(x.dueCents - b.dueCents));
    most = Math.max(most, Math.abs(diff));
  }
  return most / 100;
}
/** تعديل خيل قائم: لقطة الخيل قبل الحفظ وبعده (الخيل كما سيُحفظ، والحالة نفسها). */
export function horseStatementChange(s: State, old: Row, h: Row, today: string): number {
  const stateWith = (x: Row) => ({ ...s, horses: s.horses.some((y) => y.id === x.id) ? s.horses.map((y) => (y.id === x.id ? x : y)) : [...s.horses, x] });
  return statementChange(statementSnapshot(stateWith(old), [old], today), statementSnapshot(stateWith(h), [h], today));
}

/** إسطبلي (الجولة ٣١، م٤): «خدمات عن أشهر سابقة»: الخدمات الشهرية التي يطالب بها الكشف عن الأشهر المقفلة نفسها في سطر «أشهر
 *  سابقة» (الخدمة الشهرية تتبع الإيواء)، تُعترف في الشهر نفسه سطرًا مستقلًا بجانب «رسوم إيواء عن أشهر سابقة». */
export function priorServicesRevenue(h: Row, items: Item[], month: string) {
  // إسطبلي (الجولة ٣١، ح-1): المبلغ المحفوظ على السجل (لكل نوع)، وسجل أقدم بلا مبلغ يُقرأ من الكشف كما كان.
  return money(((h.priorBoarding || []) as PriorBoardingEntry[]).filter((e) => e.recognizedIn === month)
    .reduce((n, e) => n + (typeof e.services === "number" ? e.services : monthlyServicesOfMonth(items, e.month)), 0));
}

/**
 * إسطبلي (الجولة ٣١، م٣): سبب منع تحويل الخيل إلى «ملك الإسطبل»، أو "" إن جاز. «ملك الإسطبل» لا بنود له في الكشف، فالتحويل كان
 * يمحو ما حلّ موعده (المتبقي) ودَين شهر في تقرير مقفل. البديل: سداد المتبقي، أو «إخراج الخيل» الذي يحفظ مستحقاته.
 */
// إسطبلي (الجولة ٣١، م٣، حكم المدير): أشد من «المتبقي»: يجوز التحويل فقط إن لم يكن في الكشف أي بند موجب (حلّ موعده أو مستحق اليوم أو
// لم يحل بعد) ولا إيراد له في تقرير مقفل، أي خيل أُدخل إيواءً خطأً ولم يُحسب عليه شيء. التحويل لا يصل إليه إلا قبل أول دفعة، فكل بند
// فيه غير مسدد، وشهر لم يحل موعده لا يختفي بصمت.
export function privateConversionProblem(s: State, h: Row, today: string) {
  if (isPrivateHorse(h)) return "";
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٣): كل بند مسجّل أيًّا كان تاريخه (حتى statementHorizon، كقفل المالك)؛ كان حتى نهاية الشهر وحده،
  // فمصروف على المالك بتاريخ يناير يسقط بصمت (300 ← 0).
  if (horseAccount(s, h, today, statementHorizon(s, h, today), ALL_OWNERS).items.some((x) => x.amount > 0)) return PRIVATE_OUTSTANDING;
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٤): حجز مفتوح برسوم (معلّق أو مؤكد) تتعذر رسومه على «ملك الإسطبل».
  if (horseHasFeeBooking(s, h)) return PRIVATE_FEE_BOOKING;
  const view = accountingView(s), current = today.slice(0, 7);
  const closed = view.financialPeriods.filter((p) => p.closed && p.id < current) as Row[];
  const closedIds = new Set(closed.map((p) => String(p.id)));
  if (closed.some((p) => Number(reportRow(p, h.id)?.revenue || 0) > 0 || Number(reportRow(p, h.id)?.expected || 0) > 0) ||
    ((h.priorBoarding || []) as PriorBoardingEntry[]).some((e) => closedIds.has(e.recognizedIn))) return PRIVATE_CLOSED_REPORT;
  return "";
}

/** «رسوم إيواء عن أشهر سابقة» لخيل في شهر: رسوم الأشهر المقفلة التي يُعترف بها في هذا الشهر، من بنود كشفه نفسها. */
export function priorBoardingRevenue(h: Row, items: { kind: string; cycleKey?: string; dueDate: string; amount: number }[], month: string) {
  return money(((h.priorBoarding || []) as PriorBoardingEntry[]).filter((e) => e.recognizedIn === month)
    .reduce((n, e) => n + (typeof e.boarding === "number" ? e.boarding : boardingOfMonth(items, e.month)), 0));
}
