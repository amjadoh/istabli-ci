// إسطبلي (D-134، الحكم 1): الحالة التي يُحسب منها الشهر، دالة واحدة للتقرير والمصروفات والتوقع والبطاقة والملفات.
// - شهر مقفل: لقطته وقت الإقفال، ومعها سداد مصروفاته المسجل بعده.
// - شهر مفتوح للتعديل: كما أُقفل، ومعه ما عُدّل وهو مفتوح. مصروف متكرر رُفع أو حُذف بعد الإقفال، أو خيل سُجّل بعده بتاريخ فيه، لا يغيّر رقمًا بمجرد فتح الشهر.
//   ما عُدّل وهو مفتوح يدخل لقطته وقت الأمر نفسه (keepMonthEdits)، فلا يحتاج الحساب إلى معرفة وقت كل تعديل.
import type { Row, State } from "./domain";
import { accountingView } from "./accounting-boundary";
import { stayDays } from "./boarding";
import { isPrivateHorse } from "./services";
import { movementDay } from "./stock-values";
import { purchasePriceAt } from "./purchase-correction";

/** إسطبلي (D-134، الحكم 6): شهر سابق محفوظ: مقفل، أو مفتوح للتعديل (لقطته باقية وحسابه منها). به تُعدّ «أشهر سابقة». */
export const savedMonth = (p: Record<string, any>) => !!(p.closed || p.reopened);
/** `absent`: خيل سُجّل بعد إقفال الشهر، فليس في تقريره إلا بمبلغ. */
type Presence = { month: string; days: number; private: boolean; absent?: boolean };
const presenceOf = (h: Row, month: string): Presence | undefined => (h.monthPresence as Presence | undefined)?.month === month ? h.monthPresence as Presence : undefined;
/** أيام وجود الخيل في الشهر لحصص التكلفة المشتركة (D-115). شهر مفتوح للتعديل: كما أُقفل، فخيل سُجّل بعده لا يأخذ من حصة غيره. */
export const presentDays = (h: Row, month: string) => presenceOf(h, month)?.days ?? stayDays(h, month);
/** «ملك الإسطبل» في ذلك الشهر، ولو صار إيواءً بعد إقفاله. */
export const privateInMonth = (h: Row, month: string) => presenceOf(h, month)?.private ?? isPrivateHorse(h);
export const absentFrom = (h: Row, month: string) => !!presenceOf(h, month)?.absent;
const presence = (h: Row | undefined, month: string): Presence => ({ month, days: h ? presentDays(h, month) : 0, private: !!h && privateInMonth(h, month), ...(!h || absentFrom(h, month) ? { absent: true } : {}) });

/** ما يحدد مبلغ مصروف متكرر في الشهر ومن يتحمله. علامات السداد من السجل الحالي. `monthOnly`: مبلغ اختير لهذا الشهر وحده (D-141، الحكم 2). */
const EXPENSE_TERMS = ["cost", "frequency", "startMonth", "accrualStartDate", "incurredAt", "allocationScope", "horseIds", "expenseKind", "expenseCategory", "chargedTo", "allocations", "mealTypeId"];
/** واسمه من تعريف شهره: لا يظهر اسم اليوم على مبلغ شهر محفوظ. تغييره وحده ليس تعديلًا للشهر. */
const SAVED_EXPENSE = [...EXPENSE_TERMS, "name", "monthOnly"];
const PRICE_TERMS = ["pricePerUnit", "autoFeedingFrom", "batchCostFrom", "legacyFeedPrice", "feedBatches"];
/** `row` بقيم `keys` من `from`؛ وما ليس في `from` يُحذف (اللقطة تُحفظ في Firestore، ولا تقبل undefined). */
function withTerms(row: Row, from: Row | undefined, keys: string[]): Row {
  const out = { ...row };
  for (const k of keys) if (from?.[k] === undefined) delete out[k]; else out[k] = from[k];
  return out;
}
const recurring = (e: Row) => e.frequency !== "once";
const byId = (rows: Row[] | undefined) => new Map((rows || []).map((x) => [x.id, x]));

/** الشهر المفتوح للتعديل بتعريفاته هو (الحالة الخام، بلا حدّ بداية الحسابات). شهر غيره، أو بلا لقطة: كما هي. */
export function reopenedState(s: State, month: string): State {
  const basis = s.financialPeriods?.find((p) => p.id === month && !p.closed && p.reopened)?.basis as Partial<State> | undefined;
  if (!basis?.horses || !basis.expenses || !basis.mealTypes) return s;
  const then = byId(accountingView({ ...s, ...basis } as State).horses), plans = byId(basis.expenses.filter(recurring)), meals = byId(basis.mealTypes);
  const horses = s.horses.map((h): Row => {
    const was = then.get(h.id);
    return { ...withTerms(h, was, ["openingBalance"]), ...(was ? { feeding: was.feeding || [] } : {}), monthPresence: presence(was, month) };
  });
  const expenses = s.expenses.flatMap((e): Row[] => {
    const plan = plans.get(e.id);
    plans.delete(e.id);
    return plan ? [withTerms(e, plan, SAVED_EXPENSE)] : recurring(e) ? [] : [e];
  });
  // سعر الشهر من آخر شراء حتى نهايته وتصحيحه، وإلا سعره وقت الإقفال.
  const priced = (m: Row): Row => ({ ...m, pricePerUnit: purchasePriceAt(s, m.id, month) ?? m.pricePerUnit });
  const mealTypes = s.mealTypes.map((m) => { const was = meals.get(m.id); meals.delete(m.id); return was ? priced(withTerms(m, was, PRICE_TERMS)) : m; });
  return { ...s, horses, expenses: [...expenses, ...plans.values()], mealTypes: [...mealTypes, ...[...meals.values()].map(priced)] };
}
/** لقطة الشهر ومعها سجل خدمات كل خيل من وثيقته الحية، حتى `through`. وخيل مُسحت وثيقته مع البيانات التجريبية: سجله محفوظ في اللقطة وقت المسح (keepRemovedRecords). شهر مقفل لا يُضاف إليه ولا يُعدَّل فيه، وما أُلغي بعده له reversalDate، فالحي هو ما كان وقت الإقفال. */
export function withServiceRecords(s: Pick<State, "horses">, basis: Row | undefined, through = "9999-12"): Row | undefined {
  if (!basis?.horses) return basis;
  const live = byId(s.horses);
  return { ...basis, horses: (basis.horses as Row[]).map((h) => {
    const { serviceCharges: own, ...row } = h, all = ((live.has(h.id) ? live.get(h.id)!.serviceCharges : own) || []) as Row[], mine = all.filter((c) => String(c.date || "").slice(0, 7) <= through);
    return mine.length ? { ...row, serviceCharges: mine.length === all.length ? all : mine } : row;
  }) };
}
/** قبل حذف وثائق خيل: لقطة تبقى وفيها أحدها تحفظ سجل خدماته، وإلا تغيّر رقم شهر مقفل. تعيد undefined إن لم يتغير شيء. */
export function keepRemovedRecords(basis: Row | undefined, removed: Map<string, Row>): Row | undefined {
  if (!(basis?.horses as Row[] | undefined)?.some((h) => removed.get(h.id)?.serviceCharges?.length)) return undefined;
  return { ...basis!, horses: (basis!.horses as Row[]).map((h) => removed.get(h.id)?.serviceCharges?.length ? { ...h, serviceCharges: removed.get(h.id)!.serviceCharges } : h) };
}
/** الموظف تصله الأشهر المحفوظة وحدها بلقطاتها (staffMonths، employeeMonth في domain.ts): الحالة التي يحسب منها أرقام تلك الأشهر، كمالك الإسطبل. */
export function withStaffMonths(s: State): State {
  const saved = s.financialPeriods?.length ? [] : (s.staffMonths || []).filter((p) => p.basis);
  if (!saved.length) return s;
  // وسداد مصروف حُذف بعد إقفال شهره يصل مع الشهر، لا مع المصروفات الحالية.
  const known = new Set(s.expensePayments.map((p) => p.id)), paid = saved.flatMap((p) => (p.payments || []) as Row[]).filter((p) => !known.has(p.id));
  return { ...s, financialPeriods: saved, ...(paid.length ? { expensePayments: [...s.expensePayments, ...paid] } : {}) };
}
export function monthState(input: State, month: string): State {
  const s = accountingView(input), basis = withServiceRecords(s, s.financialPeriods?.find((p) => p.id === month && p.closed)?.basis, month);
  // Historic definitions stay frozen; later settlements remain visible in the payable ledger.
  // وبداية الحسابات وقت إقفاله: تغييرها بعده لا يغيّر بطاقة شهر مقفل (لقطة أقدم لا تحملها: البداية الحالية).
  if (basis) return accountingView({ ...s, ...basis, expensePayments: s.expensePayments, settings: basis.accountingStart === undefined ? s.settings
    : s.settings.map((x) => x.accountingStartDate ? { ...x, accountingStartDate: basis.accountingStart } : x) } as State);
  const open = reopenedState(s, month);
  return open === s ? s : accountingView(open);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const values = (x: Row | undefined, keys: string[]) => x && keys.map((k) => x[k] ?? null);
/** أوامر تعدّل سعر الصنف نفسه. وغيرها (شراء، إضافة، جرد) يغيّر سعر الشهر المفتوح إن كانت حركته فيه وحدها: شراء ديسمبر بسعر جديد لا يعيد تسعير نوفمبر المفتوح. */
const PRICE_EDITS = new Set(["meal.save", "stock.value"]);
/** بعد كل أمر: ما غيّره في تعريفات شهر مفتوح للتعديل يدخل لقطته. `locked` أشهر هي مقفلة على صاحب الأمر (الموظف). */
export function keepMonthEdits(before: State, after: State, locked: Set<string>, action: string) {
  const known = new Set(before.inventoryTransactions.map((t) => t.id)), moved = after.inventoryTransactions.filter((t) => !known.has(t.id));
  for (const p of after.financialPeriods.filter((x) => !x.closed && x.reopened && x.basis?.horses && !locked.has(x.id) && before.financialPeriods.some((y) => y.id === x.id && !y.closed))) {
    // نسخة: شهران أُقفلا معًا يشتركان في لقطة واحدة في الذاكرة، فلا يصل تعديل المفتوح إلى المقفل.
    const month = String(p.id), basis = (p.basis = { ...p.basis }) as Record<"horses" | "expenses" | "mealTypes", Row[]>;
    const edit = (name: keyof typeof basis, changed: (was: Row | undefined, now: Row | undefined) => boolean, kept: (now: Row, saved: Row | undefined, was: Row | undefined) => Row) => {
      const was = byId(before[name]), now = byId(after[name]), rows = byId(basis[name]);
      const ids = [...new Set([...was.keys(), ...now.keys()])].filter((id) => changed(was.get(id), now.get(id)));
      for (const id of ids) if (now.has(id)) rows.set(id, structuredClone(kept(now.get(id)!, rows.get(id), was.get(id)))); else rows.delete(id);
      if (ids.length) basis[name] = [...rows.values()];
    };
    edit("expenses", (was, now) => [was, now].some((e) => e && recurring(e)) && !same(values(was, EXPENSE_TERMS), values(now, EXPENSE_TERMS)), (now, saved) => saved?.monthOnly ? saved : now);
    edit("mealTypes", (was, now) => !same(values(was, PRICE_TERMS.slice(0, 4)), values(now, PRICE_TERMS.slice(0, 4))) && (PRICE_EDITS.has(action) || moved.some((t) => t.mealTypeId === now?.id && movementDay(t).startsWith(month))), (now, saved) => saved ? withTerms(saved, now, PRICE_TERMS) : now);
    // وجود الخيل في هذا الشهر ورصيده السابق وحدهما: خروج في شهر بعده لا يغيّر شهره. والتقرير يبقى باسم صاحب الخيل فيه (D-129).
    const stay = (h: Row | undefined) => ({ ...presence(h, month), absent: false });
    edit("horses", (was, now) => !same(stay(was), stay(now)) || !same(was?.openingBalance, now?.openingBalance), (now, saved, was) => {
      const { photoURL: _photo, imageUrl: _url, imageURL: _image, serviceCharges: _records, careLog: _care, ...bare } = now;
      const row = { ...bare, ...(saved ? { ownerId: saved.ownerId ?? "", ownerName: saved.ownerName ?? "" } : {}), ...(same(stay(was), stay(now)) ? { monthPresence: presence(saved, month) } : {}) } as Row;
      return same(was?.openingBalance, now.openingBalance) ? withTerms(row, saved, ["openingBalance"]) : row;
    });
  }
}
