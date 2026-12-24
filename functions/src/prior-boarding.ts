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
import { chargesOfMonth, isPrivateHorse } from "./services";
import { savedMonth } from "./month-state";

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

type Item = { kind: string; id?: string; month?: string; cycleKey?: string; dueDate: string; amount: number };
type Claims = { boarding: number; services: number };
/** مجموع بنود الإيواء في الكشف لشهر واحد. */
export const boardingOfMonth = (items: Item[], month: string) =>
  money(items.filter((x) => x.kind === "boarding" && x.month === month).reduce((n, x) => n + x.amount, 0));
/** إسطبلي (الجولة ٣١، م٤): الخدمات الشهرية في الكشف لشهر، لا الخدمات المسجلة حسب عدد المرات. */
const monthlyServicesOfMonth = (items: Item[], month: string) =>
  money(items.filter((x) => x.kind === "service" && x.month === month && !x.id?.startsWith("service_charge_")).reduce((n, x) => n + x.amount, 0));
/** إسطبلي (D-134، الحكم 4): إيراد الخيل في شهر من بنود كشفه، بلا شرط أيام إقامته: شهر اختار المالك أنه «لا يُسترد»، وحجز سُجّل حضوره بعد الخروج، يدخلان كما يطالب بهما
 *  الكشف. ما أُلغي بعد إقفال شهره يُطرح في شهر إلغائه (chargesOfMonth)، ورسوم شهر مقفل سُجّلت بعده تدخل شهر تسجيلها. */
export function revenueOfMonth(h: Row, items: Item[], month: string) {
  if (isPrivateHorse(h)) return { boarding: 0, services: 0, priorBoarding: 0, priorServices: 0 };
  const own = claimsOfMonth(items, month), { prior, later } = priorClaims(h, items, month);
  return { boarding: money(own.boarding - later.boarding), services: money(own.services + chargesOfMonth(h, month) - later.services), priorBoarding: prior.boarding, priorServices: prior.services };
}
const claimsOfMonth = (items: Item[], month: string): Claims => ({ boarding: boardingOfMonth(items, month), services: monthlyServicesOfMonth(items, month) });

/** صف الخيل في ملخص شهر مقفل محفوظ. */
const reportRow = (period: Row | undefined, horseId: string) =>
  ((period?.summary?.horses || []) as Row[]).find((r) => r.id === horseId);
/**
 * إسطبلي (الجولة ٣١، ح-1، حكم المدير): ما حسبه تقرير الشهر المقفل المحفوظ لهذا الخيل، لكل نوع: الإيواء (`expected`) والخدمات
 * الشهرية (`serviceExpected` ناقص ما سُجّل فيه من خدمات ورسوم حجز). كان: أي `serviceExpected` موجب يُعدّ خدمات شهرية،
 * فخدمة بالمرة (50) في نوفمبر تُخرج نوفمبر كله من «أشهر سابقة» عند حفظ لاحق.
 */
function reportedOf(period: Row, h: Row): Claims {
  const row = reportRow(period, String(h.id));
  // إسطبلي (الجولة ٣٢، الإصلاح، R-6): وعكس رسوم شهر مقفل أُلغيت في هذا الشهر ليس نقصًا في خدماته الشهرية (chargesOfMonth يطرحه).
  return { boarding: money(Number(row?.expected || 0)), services: row?.serviceExpected === undefined ? 0 : money(Number(row.serviceExpected) - chargesOfMonth(h, String(period.id))) };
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
 * إسطبلي (D-134، الحكم 1): شهر فُتح للتعديل يبقى ما اعتُرف به من رسومه في شهر تسويته، وما زاد عليه أو نقص يدخل الشهر نفسه. وتعديل يغيّر مطالبته يعيدها إليه من شهر
 * تسوية ما زال مفتوحًا (كتصحيح الشراء، الحكم 3).
 */
export function priorBoardingPlan(s: State, old: Row | null, h: Row, today: string): { entries: PriorBoardingEntry[]; problem: string } {
  const view = accountingView(s);
  const current = today.slice(0, 7);
  const past = view.financialPeriods.filter((p) => savedMonth(p) && p.id < current) as Row[];
  const periods = new Map(past.map((p) => [String(p.id), p]));
  const isPrivate = h.status === "private" || (h.status === "archived" && h.previousStatus === "private");
  // إسطبلي (الجولة ٣١، م١): بداية الاحتساب من الكشف والسندات معًا (billingStartDay مع السندات القديمة)، داخل horseAccount.
  const before = old ? horseAccount({ ...s, horses: s.horses.map((x) => (x.id === old.id ? old : x)) }, old, today, undefined, ALL_OWNERS).items : [];
  const after = isPrivate ? [] : horseAccount(s, h, today, undefined, ALL_OWNERS).items;
  const saved = ((old?.priorBoarding || []) as PriorBoardingEntry[]).map((e) => ({ month: e.month, recognizedIn: e.recognizedIn, ...recognizedOf(e, before, periods, String(h.id)) }));
  // إسطبلي (مراجعة المحاسب، 2): ما اعتُرف به في شهر مقفل لا يتغير. وما اعتُرف به في شهر فُتح للتعديل يبقى فيه ما لم تتغير مطالبة شهره: فإن كان شهر المطالبة
  // مقفلًا تغيّر مبلغه مكانه، وإن كان مفتوحًا كذلك رجع إليه. كان يُعدّ مقفلًا، فتصحيح الدخول يترك شهرًا بالسالب (−1,500) ومكررًا في الثاني (3,000).
  const locked = saved.filter((e) => periods.get(e.recognizedIn)?.closed), entries: PriorBoardingEntry[] = [...locked];
  const movable = saved.filter((e) => e.recognizedIn !== current && !locked.includes(e)).map((e) => ({ ...e }));
  const sum = (list: typeof saved, month: string, kind: keyof Claims) => money(list.filter((e) => e.month === month).reduce((n, e) => n + e[kind], 0));
  for (const p of past) {
    const m = String(p.id), report = reportedOf(p, h), now = claimsOfMonth(after, m), was = claimsOfMonth(before, m), entry = { month: m, recognizedIn: current, boarding: 0, services: 0 };
    const settled = movable.filter((e) => e.month === m);
    for (const kind of ["boarding", "services"] as const) {
      const counted = p.closed && (report[kind] !== 0 || sum(locked, m, kind) !== 0), changed = now[kind] !== was[kind];
      if (counted && changed) return { entries: locked, problem: now.boarding + now.services === 0 ? PRIOR_BOARDING_LOCKED : CLOSED_CLAIM_CHANGED };
      if (changed) settled.forEach((e, i) => { e[kind] = p.closed && !i ? now[kind] : 0; });
      entry[kind] = p.closed && !counted ? money(now[kind] - sum(settled, m, kind)) : changed ? 0 : sum(saved.filter((e) => e.recognizedIn === current), m, kind);
    }
    if (entry.boarding !== 0 || entry.services !== 0) entries.push(entry);
  }
  entries.push(...movable.filter((e) => e.boarding !== 0 || e.services !== 0));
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
      const month = monthly ? i.month! : "";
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

/** «رسوم إيواء عن أشهر سابقة» و«خدمات عن أشهر سابقة» (الجولة ٣١، م٤) لخيل في شهر: `prior` ما اعتُرف به فيه عن أشهر قبله، و`later` ما اعتُرف به من رسومه هو في شهر بعده.
 *  المبلغ المحفوظ على السجل لكل نوع، وسجل أقدم بلا مبلغ يُقرأ من الكشف كما كان. */
function priorClaims(h: Row, items: Item[], month: string): { prior: Claims; later: Claims } {
  const of = (list: PriorBoardingEntry[]): Claims => ({
    boarding: money(list.reduce((n, e) => n + (e.boarding ?? boardingOfMonth(items, e.month)), 0)),
    services: money(list.reduce((n, e) => n + (e.services ?? monthlyServicesOfMonth(items, e.month)), 0)) });
  const all = (h.priorBoarding || []) as PriorBoardingEntry[];
  return { prior: of(all.filter((e) => e.recognizedIn === month)), later: of(all.filter((e) => e.month === month && e.recognizedIn !== month)) };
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
