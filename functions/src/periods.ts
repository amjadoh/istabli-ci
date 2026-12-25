import type { State, Row } from "./domain";
import { ensure } from "./domain";
import { accountingStart } from "./accounting-boundary";
import {movementDay, stockWindow} from "./stock-values";
import { financialSummary } from "./finance";
import { businessDay, lastDayOf } from "./dates";
import { FINANCIAL_ACTIONS } from "./financial-actions";
import { withServiceRecords } from "./month-state";
import { fitsStored } from "./stored-pack";

export const financialActions = new Set<string>(FINANCIAL_ACTIONS);
/** ما تحفظه لقطة الشهر. يقرؤه فحص الفترة الفارغة ومسح البيانات التجريبية (sample-data.ts). */
export const PERIOD_SOURCES = [
  "horses",
  "mealTypes",
  "expenses",
  "income",
] as const;
export const followingMonth = (m: string) =>
  new Date(Date.UTC(Number(m.slice(0, 4)), Number(m.slice(5, 7)), 1))
    .toISOString()
    .slice(0, 7);
/** لقطة الشهر: السجلات التي حُسب منها، وبداية الحسابات وقتها. إسطبلي (D-140): سجل خدمات الخيل ليس فيها: محفوظ في وثيقة الخيل، وتعيده القراءة منها (withServiceRecords).
 *  وسجل العلاج (careLog) كذلك. كانت كل لقطة تنسخ سجل الإسطبل كله من أول يوم فتكبر حتى يُرفض كل أمر مالي. وسداد المصروفات كذلك: يُقرأ من الحالة الحية دائمًا. */
export function basis(s: State) {
  return structuredClone(
    Object.fromEntries([
      ["accountingStart", accountingStart(s)],
      ...PERIOD_SOURCES.map((name) => [
        name,
        s[name].map((row) => {
          const copy = { ...row };
          for (const key of ["photoURL", "imageUrl", "imageURL", "serviceCharges", "careLog"])
            delete copy[key];
          return copy;
        }),
      ]),
    ]),
  );
}
/** إسطبلي (G-02، قرار أمجد ٢١ ديسمبر): شهر فُتح للتعديل يُقفل تلقائيًا في نهاية الشهر الذي يلي شهر فتحه.
 *  تعيد آخر يوم يبقى فيه مفتوحًا (مثال: فُتح 3 نوفمبر = يبقى حتى 31 ديسمبر)، أو نصًا فارغًا لشهر غير مفتوح للتعديل. */
export function reopenDeadline(p: Row) {
  const opened = businessDay(p.reopenedAt);
  if (p.closed || !p.reopened || !/^\d{4}-\d{2}-\d{2}$/.test(opened)) return "";
  return lastDayOf(followingMonth(opened.slice(0, 7)));
}
/** الأشهر المفتوحة للتعديل التي انتهت مهلتها قبل اليوم. */
export const expiredReopened = (periods: Row[], today: string) =>
  periods.filter((p) => { const last = reopenDeadline(p); return !!last && last < today; }).map((p) => String(p.id)).sort();
/** أيام التنبيه قبل الإقفال التلقائي لشهر مفتوح للتعديل (G-02: «تنبيه قبلها بيومين»). */
export const REOPEN_ALERT_DAYS = 2;
export function closePeriods(s: State, today: string) {
  const month = today.slice(0, 7);
  // إسطبلي (D-011): شهر فتحه مالك الإسطبل أو نائبه للتعديل يبقى مفتوح لين يقفله هو (finance.reclose).
  const reopened = new Set(s.financialPeriods.filter((p) => !p.closed && p.reopened).map((p) => String(p.id)));
  const open = s.financialPeriods
    .filter((p) => !p.closed && !p.reopened && p.id < month)
    .sort((a, b) => a.id.localeCompare(b.id));
  for (const p of open) {
    const previous = { ...s, ...withServiceRecords(s, p.basis), financialPeriods: [], inventoryTransactions:s.inventoryTransactions } as State;
    previous.mealTypes=previous.mealTypes.map(m=>m.batchCostFrom ? {...m,
      autoFeedingThrough:s.mealTypes.find(x=>x.id===m.id)?.autoFeedingThrough || m.autoFeedingThrough} : m);
    // سعر صنف أُضيف بسعره بعد آخر لقطة في الشهر (إضافة للمتوفر، لا تجدّد اللقطة): كان ملف الشهر المقفل يكتبه صفرًا وقيمته 30 (مراجعة المحاسب، 3). وصنف لم يدخل منه شيء
    // حتى نهاية الشهر لا سعر له فيه.
    const pricedItems = (through: string) => (p.basis?.mealTypes as Row[] | undefined)?.map((m) => {
      const price = Number(s.mealTypes.find((x) => x.id === m.id)?.pricePerUnit) || 0;
      return Number(m.pricePerUnit) > 0 || !price || !s.inventoryTransactions.some((t) => t.mealTypeId === m.id && t.type === "add" && movementDay(t).slice(0, 7) <= through) ? m : { ...m, pricePerUnit: price };
    });
    let cursor = p.id,
      count = 0;
    while (cursor < month && count++ < 120) {
      if (!reopened.has(cursor) && !s.financialPeriods.some((x) => x.id === cursor && x.closed)) {
        const summary = structuredClone(financialSummary(previous, cursor, today));
        Object.assign(summary,stockWindow(s,cursor));
        const closed = {
          id: cursor,
          closed: true,
          summary,
          // إسطبلي (مراجعة المحاسب، 3): وبداية الحسابات التي حُسب بها. إرجاعها آخر الشهر بلا أمر مالي بعده كان يترك اللقطة بالقديمة: التقرير 2,000 والبطاقة 1,000.
          basis: { ...p.basis, ...(p.basis?.mealTypes ? { mealTypes: pricedItems(cursor) } : {}), accountingStart: accountingStart(s) },
          createdAt: today + "T09:00:00.000Z",
          source: "automatic",
          basisStartedAt: p.basisStartedAt || p.createdAt,
        };
        ensure(
          fitsStored("financialPeriods", closed),
          "حجم الشهر المقفل يحتاج ترقية التخزين؛ لم تُحفظ العملية",
        );
        s.financialPeriods = s.financialPeriods.filter((x) => x.id !== cursor);
        s.financialPeriods.push(closed);
      }
      cursor = followingMonth(cursor);
    }
    ensure(cursor === month, "تحتاج الفترات القديمة إلى ترحيل قبل المتابعة");
  }
}
export function refreshPeriod(s: State, today: string) {
  const month = today.slice(0, 7),
    old = s.financialPeriods.find((p) => p.id === month);
  ensure(!old?.closed, "الشهر مقفل ولا يقبل تعديلًا");
  for (const h of s.horses)
    if (!h.boardingHistory?.length)
      h.boardingHistory = [
        {
          month: "0000-00",
          fee: Number(h.boardingFee || 0),
          policy: h.billingPolicy || "full_month",
        },
      ];
  const data = basis(s);
  const p: Row = {
    id: month,
    closed: false,
    basis: data,
    createdAt: old?.createdAt || today + "T09:00:00.000Z",
    updatedAt: today + "T09:00:00.000Z",
    basisStartedAt: old?.basisStartedAt || today,
  };
  // إسطبلي (T-147): الحد على الوثيقة كما تُحفظ (مضغوطة)، لا على اللقطة قبلها. كان 1,480 سجل خدمة في الإسطبل كله يوقف كل أمر مالي.
  ensure(fitsStored("financialPeriods", p), "حجم أساس الحساب الشهري يحتاج ترقية التخزين؛ لم تُحفظ العملية");
  s.financialPeriods = s.financialPeriods.filter((x) => x.id !== month);
  s.financialPeriods.push(p);
}
/** قالبها في server-messages.ts (laterMonthClosed). */
export const laterMonthClosed = (month: string) => `شهر ${month.slice(5)}/${month.slice(0, 4)} بعد هذا التاريخ محفوظ ومقفل؛ يلزم فتحه للتعديل أولًا`;
/** خروج خيل أو رجوعه بتاريخ `day`: شهره وكل شهر بعده إلى اليوم مفتوح، وإلا أسقط من الكشف أو أضاف إليه ما ليس في تقرير مقفل (D-125، D-134). */
/** مبلغ تاريخه في هذا الشهر يغيّر تقريرًا مقفلًا: الشهر نفسه، أو شهر بعده (المتبقي يتراكم). فُتح أكتوبر للتعديل ونوفمبر مقفل: كذلك. */
export const settledMonth = (s: Pick<State, "financialPeriods">, month: string) => s.financialPeriods.some((p) => p.closed && String(p.id) >= month);
export function assertOpenFrom(s: State, day: string) {
  const problem = openFromProblem(s, day);
  ensure(!problem, problem);
}
/** يوم في شهر مقفل؟ شرط الخادم (assertOpenPeriod) وشرط الأزرار، فلا يظهر زر يرفضه (T-132 ب). */
export const inClosedMonth = (s: Pick<State, "financialPeriods">, day: string) => s.financialPeriods.some((p) => p.id === day.slice(0, 7) && p.closed);
/** الأشهر كما ستكون قبل تنفيذ الأمر التالي: ما انقضى ولم يُفتح للتعديل يُقفل أولًا (closePeriods). به تُقاس الأزرار، فلا يظهر أول الشهر زر يرفضه الخادم. */
export function afterClosing<T extends Pick<State, "financialPeriods">>(s: T, today: string): T {
  const current = today.slice(0, 7), first = s.financialPeriods.filter((p) => !p.closed && !p.reopened && p.id < current).map((p) => String(p.id)).sort()[0];
  if (!first) return s;
  const kept = s.financialPeriods.filter((p) => p.closed || p.reopened || p.id >= current), known = new Set(kept.map((p) => p.id)), closing: Row[] = [];
  for (let m = first; m < current; m = followingMonth(m)) if (!known.has(m)) closing.push({ ...s.financialPeriods.find((p) => p.id === m), id: m, closed: true });
  return { ...s, financialPeriods: [...kept, ...closing] };
}
export const DAY_IN_CLOSED_MONTH = "هذا الشهر محفوظ ومقفل؛ اختر تاريخًا في شهر مفتوح";
/** سبب رفض تعديل يغيّر الأشهر من `day` إلى اليوم (assertOpenFrom)، أو "". */
export function openFromProblem(s: Pick<State, "financialPeriods">, day: string) {
  if (inClosedMonth(s, day)) return DAY_IN_CLOSED_MONTH;
  const later = s.financialPeriods.filter((p) => p.closed && String(p.id) > day.slice(0, 7)).map((p) => String(p.id)).sort()[0];
  return later ? laterMonthClosed(later) : "";
}
export function assertOpenPeriod(s: State, day: string) {
  ensure(!inClosedMonth(s, day), DAY_IN_CLOSED_MONTH);
}
/** إسطبلي (T-109، D-112): ما نُسي وتاريخه في شهر مقفل يُحتسب اليوم، ويبقى تاريخه الأصلي معه للعرض وحده. `shown`: شهر الاحتساب كما قرأه المستخدم قبل الحفظ.
 *  بلا عرضه (نسخة تطبيق أقدم)، أو إن تغيّر الشهر والنموذج مفتوح: يُرفض كما كان، فلا يُحتسب مبلغ في شهر لم يُعرض. */
export function assertCountedToday(s: State, day: string, today: string, shown: unknown) {
  const problem = openFromProblem(s, day);
  ensure(shown === today.slice(0, 7), problem || DAY_IN_CLOSED_MONTH);
  assertOpenPeriod(s, today);
}
/** شهر الاحتساب المعروض يُقارن بالفعلي دائمًا: شهر فُتح للتعديل من جلسة ثانية والنموذج مفتوح يغيّره كذلك. بلا قيمة: لم يُعرض شيء. */
export const COUNTED_MONTH_CHANGED = "تغيّر شهر الاحتساب المعروض في النموذج؛ راجع الشهر ثم احفظ.";
export const assertShownMonth = (day: string, shown: unknown) => ensure(!shown || shown === day.slice(0, 7), COUNTED_MONTH_CHANGED);
