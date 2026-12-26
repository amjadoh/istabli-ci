import { accountingView, accountingStart } from './accounting-boundary';
import { money, nextMonth } from "./domain";
import type { State, Row } from "./domain";
import { businessDay, lastDayOf } from "./dates";
import { boardingAmount, boardingTerms, billingStartDay, stayDays } from "./boarding";
import { activeReceipt, receiptDay, receiptStands } from "./receipt-cash";
import { monthlyServiceLines, recordedCharges, chargeLabel, isPrivateHorse } from "./services";
import { OPENING_ITEM_ID } from "./stable-setup";
import { cashCategory } from "./finance";
import { expenseNameFor } from "./owner-transfer";

export type AccountItem = {
  id: string;
  /** إسطبلي (الجولة ٢٧): «opening» = «رصيد سابق»: مبلغ قديم إجمالي على الخيل، مستحق على المالك ولا يُعترف به إيرادًا. */
  kind: "boarding" | "expense" | "service" | "opening";
  dueDate: string;
  name: string;
  amount: number;
  paid: number;
  remaining: number;
  expenseId?: string;
  incurredAt?: string;
  /** إسطبلي (T-109، D-112): تاريخ الوقوع في شهر مقفل، يُعرض بجانب البند؛ والمبلغ في شهر تسجيله. */
  originalDate?: string;
  baseFee?: number;
  billingPolicy?: string;
  /** Stored cycle key (legacy anchor day). Receipts allocate by `boarding_<cycleKey>`. */
  cycleKey?: string;
  /** إسطبلي (D-134، الحكم 4): شهر إيراد البند: الإيواء بشهر دورته، والخدمة الشهرية بشهرها، وما سُجّل (خدمة، رسوم حجز، مصروف على المالك) بتاريخه. «رصيد سابق» بلا شهر. */
  month?: string;
  serviceId?: string;
  /** إسطبلي (الجولة ٣٠، م٧-١): خدمة شهرية موقوفة أيامًا في شهرها، واختيار الرسوم («full» أو «deduct» أو «mixed»). */
  pause?: { days: number; deducted: number; rule: string };
  /** إسطبلي (D-124): تاريخ بدء الخدمة الشهرية إن وقع في شهر البند. */
  startDate?: string;
  /** إسطبلي (T-123): أيام تقديم خدمة شهرية أُوقفت في شهر البند. */
  served?: { from: string; to: string }[];
  /** إسطبلي (D-108): وقت إنشاء البند، لترتيب بندين بنفس الموعد (الأقدم إنشاء أول). */
  createdAt?: string;
  /** إسطبلي (T-153): من يجوز أن يرى اسم المصروف من ملاك الخيل ("": لا أحد منهم). لا يصل جهاز أي مالك. */
  nameOwner?: string;
};
export const endOfMonth = lastDayOf;
const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
export type PaymentTiming = "start" | "end";
/** إسطبلي (الجولة ٢٦، ح-10): موعد الاستحقاق لشهر بعينه. تغيير الموعد يُحفظ بشهر سريانه في `timingHistory`،
 *  فلا تتغير مواعيد الأشهر السابقة. بلا شهر: الموعد الحالي للخيل. */
export const paymentTiming = (h: Row, month?: string): PaymentTiming => {
  const history = month ? ((h?.timingHistory || []) as Row[]).filter((x) => x.month <= month)
    .sort((a, b) => String(a.month).localeCompare(String(b.month))) : [];
  const value = history.length ? history[history.length - 1].timing : h?.paymentTiming;
  return value === "start" ? "start" : "end";
};
/** A boarding cycle covers its key's month; it is due on day 1 (paid in advance) or on the month's last day. */
/** إسطبلي (G-06، قرار أمجد ٢١ ديسمبر): مصروف على المالك وقع فعلًا حتى `day` ولم يحل موعد دفع شهره بعد. يُعرض ضمن «مستحق {الشهر}»
 *  من يوم وقوعه وبلا تاريخ استحقاق، ولا يكون «متأخر» إلا بعد موعد دفع الخيل (`dueDate` كما هو). */
export const incurredExpense = (x: Pick<AccountItem, "kind" | "incurredAt" | "dueDate">, day: string) =>
  x.kind === "expense" && !!x.incurredAt && x.incurredAt <= day && x.dueDate > day;
export function cycleDueDate(h: Row, key: string) {
  const month = key.slice(0, 7);
  if (paymentTiming(h, month) !== "start") return endOfMonth(month + "-01");
  // إسطبلي (الجولة ٢٦، ح-11): «أول كل شهر (مقدّمًا)» لخيل دخل بعد يوم 1: يستحق شهر الدخول يوم دخوله، لا قبله.
  const arrivals = [h.entryDate, ...((h.stayPeriods || []) as Row[]).map((p) => p.entryDate)]
    .map((d) => businessDay(d)).filter((d) => d && d.slice(0, 7) === month).sort();
  return arrivals.length && arrivals[0] > month + "-01" ? arrivals[0] : month + "-01";
}
/** A charge is due with its month's boarding: month end, or (paid in advance) the next cycle's day 1. */
export function chargeDueDate(h: Row, day: string) {
  if (paymentTiming(h, day.slice(0, 7)) === "end") return endOfMonth(day);
  return day.slice(8) === "01" ? day : nextMonth(day.slice(0, 7) + "-01");
}
export const isReceipt = activeReceipt;
/** إسطبلي (الجولة ٣١، م٢ وم٨): هل على الخيل أي سند قائم (كشف حساب، أو سند قديم من «income.collect» المتوقف)؟
 *  بعده تُقفل بداية الاحتساب وتاريخ الدخول و«رصيد سابق» (الخادم في horse.save، والنموذج يعرضها للقراءة). */
export const hasReceipts = (s: Pick<State, "income">, h: Row) =>
  !!h.accountVersion || s.income.some((r) => r.horseId === h.id && isReceipt(r));
/** إسطبلي (الجولة ٢٩، مراجعة ن-1): أكبر «دفعة مقدّمة» يقبلها تصحيح الدفعة: مقدّمة الدفعة الأصلية (ولا شيء لسند قديم).
 *  حدّ واحد للخادم (income.correct) ولمعاينة نموذج الدفعة. */
export const correctionAdvanceLimit = (original: Row, alreadyAdvance = 0) => Math.max(original.accountVersion ? Number(original.advanceAmount || 0) : 0, alreadyAdvance);
/** إسطبلي (مراجعة الجولة السادسة، D-120): ما صار مقدّمةً من الدفعة بعد تسجيلها (نقل ملكية أخذ أيامه المالك الجديد، أو خدمة أُلغيت): مقدّمة الدافع الآن ناقص
 *  مقدّمته بدونها. تصحيح طريقة الدفع بالمبلغ نفسه لا يحوّل شيئًا، وكان يُرفض. `before`: الكشف والدفعة قائمة، و`without`: بعد إخراجها. */
export const receiptAdvanceNow = (before: { credit: number }, without: { credit: number }) => Math.max(0, cents(before.credit) - cents(without.credit)) / 100;
/** إسطبلي (D-021، قرار أمجد ٢١ ديسمبر): كشف الخيل كله بكل ملاكه (الإيراد، وتجميد الدورات، والأقفال). */
export const ALL_OWNERS = "*";
/** فترات الملاك السابقين للخيل، تُحفظ عند نقل ملكيته (horse.save مع ownerTransfer).
 *  إسطبلي (T-091، خصوصية): مكانها مجموعة `ownerPeriods` (وثيقة بمعرّف الخيل، للإدارة والموظف)، لا وثيقة الخيل التي يقرؤها مالكه الجديد.
 *  `h.ownerPeriods` قراءة لوثائق قديمة فقط؛ أول أمر يقرأ الخيل ينقلها (migrateOwnerPeriods). */
export const ownerPeriodsOf = (s: { ownerPeriods?: Row[] } | undefined, h: Row) =>
  (((s?.ownerPeriods || []).find((x) => x.id === h?.id)?.periods || h?.ownerPeriods || []) as Row[]);
const PRIOR_OWNERS = "\u0000prior";
/** إسطبلي (D-129، قرار محمد بتفويض أمجد ٢٢ ديسمبر): «يبقى على القديم والجديد يبدأ من صفر من اليوم»: ما على المالك الجديد يُستحق يوم النقل لا قبله.
 *  بداية ملك صاحب كل فترة، والأخيرة للمالك الحالي؛ "" لمن لم يستلم بـ«يبقى». وفي «ينتقل» تنتقل المبالغ بمواعيدها كما كانت على من قبله. */
const ownershipStarts = (periods: Row[]) => periods.reduce<string[]>((starts, p) => [...starts, p.choice === "keep" ? String(p.from || "") : starts.at(-1)!], [""]);
/** إسطبلي (D-132): موعد جزء من بند بعد نقل «ينتقل» إن خالف موعد البند: `start` أول هللة فيه. */
type DueRange = { id: string; start: number; amount: number; due: string };
type PriorShares = { items: { id: string; amount: number }[]; bookingIds: string[]; own?: { id: string; amount: number; start: number; dueFrom?: string; /** ما لغيره قبله من البند بعد استبعاد من يتحمل باقيه، إن خالف `start`. */ rank?: number }[]; dueFrom?: string; dues?: DueRange[] };
const boardingMonth = (id: string) => /^boarding_\d{4}-\d{2}/.exec(id)?.[0];
/** معرّف الإيواء فيه يوم بداية الاحتساب؛ لو عُدّلت بعد النقل في الشهر نفسه تبقى الحصة المحفوظة على شهرها (كانت تسقط عن السابق وتقع على الحالي). */
export function itemMatcher(ids: Iterable<string>) {
  const known = new Set(ids);
  return (id: unknown) => { const key = String(id), month = boardingMonth(key); return !month || known.has(key) ? key : [...known].find((x) => x.startsWith(month)) || key; };
}
/** إسطبلي (D-132، مراجعة): معرّف واحد لإيواء الشهر في كل الفترات (آخرها)، فتُجمع حصصه ومواضعه. كانت بداية احتساب عُدّلت بين نقلين تجعله بندين، فتستبدل حصة أخرى ويزيد
 *  مجموع الملاك على كشف الخيل (4,000 بدل 3,000). شهر له بندا إيواء في فترة واحدة (سجل قديم) يبقى بمعرّفيه. */
function unifiedPeriods(periods: Row[]): Row[] {
  const last = new Map<string, string>(), apart = new Set<string>();
  for (const p of periods) {
    const seen = new Set<string>();
    for (const x of (p.items || []) as Row[]) {
      const month = boardingMonth(String(x.id));
      if (!month) continue;
      if (seen.has(month)) apart.add(month);
      seen.add(month); last.set(month, String(x.id));
    }
    for (const x of [...(p.dues || []), ...(p.released?.items || [])] as Row[]) { const month = boardingMonth(String(x.id)); if (month) last.set(month, String(x.id)); }
  }
  const rename = (x: Row) => { const month = boardingMonth(String(x.id)); return month && !apart.has(month) ? { ...x, id: last.get(month)! } : x; };
  return withoutReleased(periods.map((p) => ({ ...p, items: ((p.items || []) as Row[]).map(rename), ...(p.dues ? { dues: (p.dues as Row[]).map(rename) } : {}),
    ...(p.released ? { released: { ...p.released, items: ((p.released.items || []) as Row[]).map(rename) } } : {}) })));
}
/** إسطبلي (T-153، D-021 حكم 26 ديسمبر، 5): مالك رجع إليه الخيل ثم باعه بـ«ينتقل»: ما لم يسدده من ملكه السابق، والبنود الباقية باسمه منه، انتقلت (`released` في فترة هذا البيع)،
 *  فتُطرح من فتراته قبله، والأحدث أولًا. تُطرح عند القراءة والمحفوظ كما هو: شهر قبل البيع يُقرأ بفتراته وحدها (monthOwnership) فيبقى على من كان عليه.
 *  `to`: بند يتحمل باقيه مالك ثالث (`bookingIds` في فترته)، فما انتقل منه حصة محفوظة للمشتري وحدها. */
function withoutReleased(periods: Row[]): Row[] {
  if (!periods.some((p) => p.released)) return periods;
  const out: Row[] = [];
  for (const saved of periods) {
    // المطروح لا يبقى في الناتج، فلا يُطرح مرتين لو مرّ من هنا ثانية (priorOwnerShares).
    const { released, ...rest } = saved, p = rest as Row, own = out.filter((x) => String(x.ownerId) === String(p.ownerId)).reverse(), gone = new Set(((released?.bookingIds || []) as unknown[]).map(String));
    out.push(p);
    if (!released) continue;
    for (const x of own) x.bookingIds = ((x.bookingIds || []) as unknown[]).map(String).filter((id) => !gone.has(id));
    const bought: Row[] = [];
    for (const moved of (released.items || []) as Row[]) {
      let left = cents(moved.amount);
      for (const x of own) x.items = (x.items as Row[]).map((y) => {
        const cut = y.id === moved.id ? Math.min(left, cents(y.amount)) : 0;
        left -= cut;
        return cut ? { ...y, amount: (cents(y.amount) - cut) / 100 } : y;
      });
      if (moved.to !== undefined) bought.push({ id: moved.id, dueDate: moved.dueDate, amount: moved.bought } as unknown as Row);
    }
    if (bought.length) out.push({ ownerId: String((released.items as Row[]).find((x) => x.to !== undefined)!.to), from: p.from, choice: "move", items: bought, bookingIds: [] } as unknown as Row);
  }
  return out;
}
/** إسطبلي (D-021، حكم 26 ديسمبر، 7): من يتحمل ما يتغيّر من البند بعد البيع (تصحيح مبلغه، أو تسجيله من جديد): من حُفظ معرّفه في فترته، وإلا المالك الحالي. له البند بعد حصص غيره
 *  المحفوظة، فالزيادة عليه والنقص منه أولًا. المعرّف: `expense_…` للمصروف، ومعرّف السجل للخدمة والموعد، ومعرّف الحجز لرسومه. */
const bearerId = (itemId: string) => itemId.replace(/^service_charge_/, "");
const bearersOf = (periods: Row[]) => new Map(periods.flatMap((p) => ((p.bookingIds || []) as unknown[]).map((id) => [String(id), String(p.ownerId)] as [string, string])));
/** فترات الملاك كما تُقسم بها المبالغ الآن. */
export const standingPeriods = (s: { ownerPeriods?: Row[] } | undefined, h: Row) => unifiedPeriods(ownerPeriodsOf(s, h));
/** مواعيد ما بعد كل نقل «ينتقل» كما كانت على المالك المنقول منه (`dues` في فترته): آخر نقل يحدد ما بعد حصص من قبله، و«يبقى» يبدأ موعده من يومه. */
function dueRanges(periods: Row[]): DueRange[] {
  const passed = new Map<string, number>(), ranges = new Map<string, { from: number; to: number; due: string }[]>();
  const cutAt = (id: string, at: number) => ranges.set(id, (ranges.get(id) || []).map((r) => ({ ...r, to: Math.min(r.to, at) })).filter((r) => r.to > r.from));
  for (const p of periods) {
    for (const x of (p.items || []) as Row[]) passed.set(String(x.id), (passed.get(String(x.id)) || 0) + cents(x.amount));
    if (p.choice === "keep") for (const id of ranges.keys()) cutAt(id, passed.get(id) || 0);
    for (const x of (p.dues || []) as Row[]) {
      const id = String(x.id);
      let at = passed.get(id) || 0;
      cutAt(id, at);
      for (const part of x.parts as Row[]) { ranges.get(id)!.push({ from: at, to: at + cents(part.amount), due: String(part.due) }); at += cents(part.amount); }
    }
  }
  return [...ranges].flatMap(([id, rows]) => rows.map((r) => ({ id, start: r.from / 100, amount: (r.to - r.from) / 100, due: r.due })));
}
/** ما يُحفظ على وثيقة الخيل للمالك الحالي: مجموع ما أخذه الملاك السابقون من كل بند، والحجوزات التي بقيت رسومها عليهم. بلا اسم ولا معرّف.
 *  إسطبلي (D-129): ومعه حصصه هو من فترة سابقة له على الخيل (أ ← ب ← أ) لأنها تبقى بموعدها، و`dueFrom` يوم استلامه الخيل بـ«يبقى». */
export function priorOwnerShares(periods: Row[], currentOwner: string): PriorShares | undefined {
  periods = unifiedPeriods(periods);
  const items = new Map<string, number>(), bookingIds = new Set<string>();
  const starts = ownershipStarts(periods), dueFrom = starts.at(-1)!;
  // `start`: ما أخذته الفترات قبلها من البند، فتقع الحصة على أيامها هي (أ ← ب ← ج ← ب).
  const passed = new Map<string, number>(), ranked = new Map<string, number>(), bearers = bearersOf(periods);
  const own = periods.flatMap((p, i) => ((p.items || []) as Row[]).flatMap((x) => {
    const id = String(x.id), start = passed.get(id) || 0, rank = ranked.get(id) || 0;
    passed.set(id, start + cents(x.amount));
    if (bearers.get(bearerId(id)) !== String(p.ownerId)) ranked.set(id, rank + cents(x.amount));
    return String(p.ownerId) !== currentOwner || !cents(x.amount) ? [] : [{ id, amount: Number(x.amount), start: start / 100, ...(starts[i] ? { dueFrom: starts[i] } : {}), ...(rank !== start ? { rank: rank / 100 } : {}) }];
  }));
  for (const p of periods) {
    if (String(p.ownerId) === currentOwner) continue;
    for (const x of (p.items || []) as Row[]) if (cents(x.amount)) items.set(String(x.id), (items.get(String(x.id)) || 0) + cents(x.amount));
    for (const b of (p.bookingIds || []) as string[]) bookingIds.add(String(b));
  }
  const dues = dueRanges(periods);
  if (!items.size && !bookingIds.size && !dueFrom && !dues.length) return undefined;
  return { items: [...items].map(([id, c]) => ({ id, amount: c / 100 })), bookingIds: [...bookingIds], ...(own.length ? { own } : {}), ...(dueFrom ? { dueFrom } : {}), ...(dues.length ? { dues } : {}) };
}
/** الفترات التي يُقسم بها الكشف: الحقيقية لمن يقرؤها، وإلا ملخص وثيقة الخيل (يكفي لكشف المالك الحالي وحده). */
const accountPeriods = (s: { ownerPeriods?: Row[] }, h: Row) => {
  const real = ownerPeriodsOf(s, h);
  if (real.length || !h?.priorOwnerShares) return unifiedPeriods(real);
  return [{ ownerId: PRIOR_OWNERS, items: h.priorOwnerShares.items || [], bookingIds: h.priorOwnerShares.bookingIds || [] }] as unknown as Row[];
};
/** إسطبلي (D-021): كشوف الخيل باسم أصحابها: المالك الحالي (`key` فاضي = كشفه) وكل مالك سابق له فترة على الخيل.
 *  الشاشات اللي تجمع المستحقات (الرئيسية، النظرة الشهرية، المتابعة، حذف الحساب) تمر عليها كلها، فما يختفي مبلغ بقي على المالك القديم. */
export const ownerViews = (s: { ownerPeriods?: Row[] } | undefined, h: Row) => [{ id: String(h.ownerId ?? ""), name: String(h.ownerName || ""), key: undefined as string | undefined },
  ...[...new Map(ownerPeriodsOf(s, h).filter((p) => String(p.ownerId) !== String(h.ownerId ?? ""))
    .map((p) => [String(p.ownerId), String(p.ownerName || "")])).entries()].map(([id, name]) => ({ id, name, key: id as string | undefined }))];
/** إسطبلي (D-129، بطلب أمجد ٢٢ ديسمبر): تقرير شهر أُقفل ثم فُتح للتعديل يبقى باسم صاحب الخيل في نهاية ذلك الشهر (من لقطته)، ولو انتقل الخيل بعده.
 *  للعرض والحساب فقط: يعيد الخيل بمالكه وقتها وبالفترات التي سبقته، ودفعة سُجّلت بعد النقل بتاريخ داخل الشهر تُحسب على بنوده. */
export function monthOwnership(s: State, month: string): State {
  const then = (s.financialPeriods || []).find((p) => p.id === month && (p.closed || p.reopened))?.basis?.horses as Row[] | undefined;
  if (!then) return s;
  const end = endOfMonth(month + "-01"), was = new Map(then.map((h) => [h.id, h])), later = new Map<string, Set<string>>();
  const horses = s.horses.map((h) => {
    const periods = ownerPeriodsOf(s, h), kept = periods.filter((p) => String(p.from) <= end);
    // إسطبلي (مراجعة المحاسب، 12): خيل سُجّل بعد إقفال الشهر ليس في لقطته: صاحبه وقتها صاحب أول فترة انتهت بعد نهايته. كان يُقرأ باسم مالكه اليوم، فتختفي مقدّمة من كان له.
    const old = was.get(h.id) || periods.find((p) => String(p.from) > end);
    if (!old || (String(old.ownerId ?? "") === String(h.ownerId ?? "") && kept.length === periods.length)) return h;
    later.set(h.id, new Set([String(old.ownerId ?? ""), ...kept.map((p) => String(p.ownerId))]));
    const { priorOwnerShares: _shares, ownerPeriods: _periods, ...rest } = h, shares = priorOwnerShares(kept, String(old.ownerId ?? ""));
    return { ...rest, ownerId: old.ownerId, ownerName: old.ownerName, ...(shares ? { priorOwnerShares: shares } : {}) } as Row;
  });
  if (!later.size) return s;
  const owner = new Map(horses.map((h) => [h.id, h]));
  return { ...s, horses,
    ownerPeriods: (s.ownerPeriods || []).map((x) => later.has(x.id) ? { ...x, periods: ((x.periods || []) as Row[]).filter((p) => String(p.from) <= end) } : x),
    income: s.income.map((r) => later.has(r.horseId) && r.ownerId && !later.get(r.horseId)!.has(String(r.ownerId)) && businessDay(r.collectedAt) <= end
      ? { ...r, ownerId: owner.get(r.horseId)!.ownerId } : r) };
}
/** إسطبلي (D-129): بند له موعدان (خدمة أُوقفت ثم رجعت في شهرها، أو خيل رجع لمالكه الأول) يظهر جزأين: الأقدم موعدًا بمعرّف البند نفسه، وما بعده
 *  بالمعرّف ومعه «/2» («/» لا يقبلها أي معرّف وثيقة، فلا يصادف معرّف خدمة أخرى). فالدفعة المسجلة على البند تبقى عليه، وما زاد منها على الجزء الأول يغطي بقية أجزائه قبل أي بند آخر. */
const partId = (id: string, n: number) => n < 2 ? id : id.startsWith("service_") ? id.replace(/_([^_]*)$/, `/${n}_$1`) : id.replace("_", `/${n}_`);
export const wholeItemId = (id: string) => id.replace(/\/\d+(?=_)/, "");
/** البنود بلا تجزئة بالمواعيد: لحصص نقل الملكية، المحفوظة لكل بند. */
export function wholeItems(items: AccountItem[]): AccountItem[] {
  const out = new Map<string, AccountItem>();
  for (const x of items) {
    const id = wholeItemId(x.id), was = out.get(id);
    if (!was) out.set(id, { ...x, id });
    else for (const key of ["amount", "paid", "remaining"] as const) was[key] = (cents(was[key]) + cents(x[key])) / 100;
  }
  return [...out.values()];
}
type DuePart = { cents: number; dueDate: string; fields: Partial<AccountItem> };
/** جزء من مبلغ البند لصاحب الكشف: من أي هللة يبدأ، وأقرب يوم يُستحق فيه. */
type Piece = { start: number; cents: number; dueFrom: string; /** موعده كما انتقل (D-132)، بدل موعد البند. */ due?: string };
/** أجزاء بند لصاحب الكشف بمواعيدها (الأقدم أول)، وما اتفق موعده جزء واحد. */
function dueParts(item: AccountItem, schedule: DuePart[], pieces: Piece[]): AccountItem[] {
  const parts: DuePart[] = [];
  for (const piece of pieces) {
    let at = 0;
    for (const chunk of schedule) {
      const from = Math.max(at, piece.start), to = Math.min(at + chunk.cents, piece.start + piece.cents);
      at += chunk.cents;
      if (to <= from) continue;
      // شهر قبل شهر النقل وقع على المالك الجديد بإجراء لاحق (إرجاع بداية الحسابات مثلًا) ليس من حصة النقل: يبقى بموعده.
      const due = piece.due || chunk.dueDate, inTransferMonth = due.slice(0, 7) === piece.dueFrom.slice(0, 7);
      const dueDate = inTransferMonth && due < piece.dueFrom ? piece.dueFrom : due, same = parts.find((x) => x.dueDate === dueDate);
      if (!same) parts.push({ cents: to - from, dueDate, fields: chunk.fields });
      else {
        same.cents += to - from;
        if (same.fields !== chunk.fields) same.fields = { ...same.fields, served: [...(same.fields.served || []), ...(chunk.fields.served || [])] };
      }
    }
  }
  parts.sort((a, b) => a.dueDate.localeCompare(b.dueDate));
  if (parts.length === 1) return [{ ...item, amount: parts[0].cents / 100, dueDate: parts[0].dueDate }];
  const { served: _served, startDate: _start, pause: _pause, ...rest } = item;
  return parts.map((x, i) => ({ ...(schedule.length > 1 ? rest : item), ...x.fields, id: partId(item.id, i + 1), amount: x.cents / 100, dueDate: x.dueDate }));
}
/** معرّف الحجز اللي انسجلت منه رسوم خدمة على الخيل (حضور، عدم حضور، إلغاء متأخر)، والموعد المجدول بمعرّفه هو (`bookingIds` في فترة المالك)، وكذلك
 *  خدمة سُجّلت بيد على المالك السابق (D-121). */
export const chargeBookingId = (c: Row) => String(c?.bookingId || (c?.source === "scheduled" || c?.billedOwner === "previous" ? c.id : "") || "");
/** إسطبلي (D-148، أحكام المراجعة، 1): سجل الخدمات كما يراه مالك الخيل ووكيله: بنوده هو بحصته منها. ما بقي على مالك سابق أو سُجّل عليه لا يظهر، وكذلك ملغى أو مجاني سُجّل قبل أن يصير الخيل له، ولو في اليوم نفسه (`chargesBefore`).
 *  للعرض وحده: وثيقة الخيل نفسها فيها السجل كله، وفصله مهمة تمنع الإطلاق (docs/TASKS.md). */
export function ownerCharges(h: Row): Row[] {
  const prior = h.priorOwnerShares as PriorShares | undefined, kept = new Set(prior?.bookingIds), taken = new Map(prior?.items.map((x) => [x.id, cents(x.amount)]));
  return ((h.serviceCharges || []) as Row[]).flatMap((c, i) => {
    const id = "service_charge_" + c.id, held = kept.has(chargeBookingId(c)) || kept.has(String(c.id)), all = cents(c.amount);
    const own = held ? (prior!.own || []).filter((x) => x.id === id).reduce((n, x) => n + cents(x.amount), 0) : all - (taken.get(id) || 0);
    if ((held && own <= 0) || (all > 0 && own <= 0)) return [];
    if ((c.cancelled || (!all && !c.pending)) && (i < Number(h.chargesBefore || 0) || String(c.originalDate || c.date) < String(h.ownerSince || ""))) return [];
    return [own === all ? c : { ...c, amount: own / 100 }];
  });
}
/** إسطبلي (D-134، الحكم 4): «مصروفات على المالك» لخيل، بحصته من كل مصروف وتاريخه، من بداية الحسابات (الجولة ٢٦، ح-9). دالة واحدة للكشف ولاستردادها في تقرير الشهر.
 *  حصة الخيل في ملفه (`accountExtras`) لمالكه الذي لا يقرأ وثائق المصروفات. `settled`: حُصّلت في السجل القديم قبل الكشف، فليست بندًا فيه. */
export function billedExpenses(s: State, h: Row, receipts = s.income.filter((r) => r.horseId === h.id && activeReceipt(r))): Row[] {
  if (isPrivateHorse(h)) return [];
  const start = accountingStart(s);
  return chargedExpenses(s, h, receipts).filter((x) => x.incurredAt && x.incurredAt >= start);
}
/** اسم بند راتب محمّل على خيل، حيثما وصل غير الإدارة (P-047): الكشف، والسند، وفترات الملكية، وسجل النشاط، وملف الخيل. المبلغ مطالبة قائمة فيبقى. */
export const HIDDEN_CHARGE = "مبلغ محمّل على حساب الخيل";
export const chargeName = (e: Record<string, any>) => cashCategory(e) === "salary" ? HIDDEN_CHARGE : String(e.name || "");
type Shares = { salaries: Set<string>; known: Set<string> };
const sharesOf = (expenses: Row[]): Shares => ({ salaries: new Set(expenses.filter((e) => cashCategory(e) === "salary").map((e) => String(e.id))), known: new Set(expenses.map((e) => String(e.id))) });
/** سجلات حُفظت قبل التعمية، قبل إرسالها للموظف: توزيع السندات، ونسخ الخيل ولقطته. مصروف لا تصل وثيقته يُعرف من اسمه. */
export function hideSalaryNames(rows: Row[], expenses: Row[]): Row[] {
  const { salaries, known } = sharesOf(expenses);
  const hide = (list: unknown) => (list as Row[]).map((x) => x.expenseId && (known.has(String(x.expenseId)) ? salaries.has(String(x.expenseId)) : chargeName({ name: x.name }) === HIDDEN_CHARGE) ? { ...x, name: HIDDEN_CHARGE } : x);
  const clean = (r: Row): Row => ({ ...r, ...Object.fromEntries(["allocations", "expenseShares", "accountExtras", "items"].filter((k) => Array.isArray(r[k])).map((k) => [k, hide(r[k])])),
    ...(Array.isArray(r.ownerPeriods) ? { ownerPeriods: (r.ownerPeriods as Row[]).map(clean) } : {}), ...(r.priorOwnerShares ? { priorOwnerShares: clean(r.priorOwnerShares as Row) } : {}) });
  return rows.map(clean);
}
/** كل مصروف على مالك الخيل: من وثائق المصروفات، وما لا تصل وثيقته من النسخة المحفوظة في ملف الخيل. */
function chargedExpenses(s: State, h: Row, receipts: Row[]): Row[] {
  const known = new Set(s.expenses.map((e) => String(e.id)));
  const rows = s.expenses.filter((e) => e.frequency === "once" && Number(e.allocations?.[h.id] || 0)).map((e): Row => ({
    id: "expense_" + e.id, expenseId: e.id, name: chargeName(e), amount: money(Number(e.allocations[h.id])), incurredAt: businessDay(e.incurredAt || e.createdAt), ...(e.originalDate ? { originalDate: String(e.originalDate) } : {}), ...(e.createdAt ? { createdAt: String(e.createdAt) } : {}), ...(e.nameOwners?.[h.id] !== undefined ? { nameOwner: String(e.nameOwners[h.id]) } : {}),
    settled: !h.accountVersion && !!e.collectedHorseIds?.includes(h.id) && !receipts.some((r) => !r.accountVersion && r.expenseShares?.some((x: Row) => x.expenseId === e.id)) }));
  const kept = ((h.accountExtras || []) as Row[]).filter((x) => !known.has(String(x.expenseId))).map((x): Row => ({ ...x, incurredAt: businessDay(x.incurredAt || x.dueDate) }));
  return [...rows, ...kept];
}
/** نسخة المالك من مصروفاته (`accountExtras` في ملف الخيل)، فهو لا يقرأ وثائق المصروفات. كلها أيًّا كان تاريخها. إسطبلي (الدفتر المستقل، ٢٤ ديسمبر): كانت كل دفعة تعيد بناءها من بنود
 *  الكشف حتى نهاية الشهر، فعلاج بتاريخ 1 فبراير سُجّل في يناير يسقط من شاشة المالك وحده بعد أول دفعة، والإدارة تراه عليه.
 *  إسطبلي (T-153، P-008): الاسم كما يجوز لمالكه الحالي أن يراه (expenseNameFor): جهازه لا تصله فترات الملاك، فشاشته وملفه يعرضان الاسم المكتوب هنا كما هو. */
export function ownerCopies(s: State, h: Row): Row[] {
  return chargedExpenses(s, h, s.income.filter((r) => r.horseId === h.id && activeReceipt(r))).filter((x) => !x.settled)
    .map(({ settled: _settled, nameOwner, ...x }): Row => ({ ...x, name: expenseNameFor(s, h, { ...x, nameOwner } as unknown as Row, String(h.ownerId ?? "")), dueDate: x.incurredAt }) as Row);
}
/** An unpaid legacy dueDate is the opening boundary, never a guessed entry-date debt.
 *  إسطبلي (D-021): `owner` يحدد صاحب الكشف لخيل انتقلت ملكيته: بدونه المالك الحالي، ومعرّف مالك سابق يرجّع بنود فترته
 *  ودفعاته هو بس، و`ALL_OWNERS` الخيل كله. خيل بدون فترات ملاك سابقين: الثلاثة نفس الكشف بالضبط. */
export function horseAccount(
  s: State,
  h: Row,
  asOf: string,
  horizon = endOfMonth(asOf),
  owner?: string,
  /** شهر البطاقة: ما بعده ليس من بنودها ولا يأخذ من الدفعات. بلا قيمة: كل ما حتى `horizon`. */
  within = "",
) {
  s=accountingView(s); h=s.horses.find(x=>x.id===h.id)||h;
  // إسطبلي (D-134، الحكم 1): الكشف كما كان يوم `asOf`: دفعة أُلغيت بعد إقفال شهرها قائمة قبل يوم إلغائها.
  const receipts = s.income.filter((i) => i.horseId === h.id && receiptStands(i, asOf));
  const periods = accountPeriods(s, h);
  // مالك غير الحالي بدون فترة على الخيل: ما له بنود فيه (مثلاً نُقل الخيل منه وما كان دفع شي).
  const viewer = owner === ALL_OWNERS || (!periods.length && (owner === undefined || String(owner) === String(h.ownerId ?? ""))) ? undefined
    : String(owner ?? h.ownerId ?? "");
  // إسطبلي (D-021، مراجعة النقل): كشف مالك سابق يُقرأ حتى آخر بند محفوظ له، فبند ما عاد يطلع في الكشف (انحذف أو انلغى أو تنازل
  // عنه مالك الإسطبل) يسقط عنه بدل ما يبقى عليه بمبلغه المحفوظ.
  if (viewer !== undefined && viewer !== String(h.ownerId ?? ""))
    for (const p of periods.filter((p) => String(p.ownerId) === viewer))
      for (const x of (p.items || []) as Row[]) {
        const end = endOfMonth(String(x.cycleKey || x.dueDate || "").slice(0, 10));
        if (/^\d{4}-\d{2}-\d{2}$/.test(end) && end > horizon) horizon = end;
      }
  const items = new Map<string, AccountItem>();
  const add = (item: AccountItem) => {
    if (!items.has(item.id)) items.set(item.id, item);
  };
  const privateHorse =
    h.status === "private" ||
    (h.status === "archived" && h.previousStatus === "private");
  const stop =
    h.status === "archived" && h.exitDate
      ? [horizon, businessDay(h.exitDate)].sort()[0]
      : horizon;
  const frozen = new Map<string, Row>(
    (h.accountCycles || []).map((c: Row) => [c.dueDate, c]),
  );
  let cursor = businessDay(h.accountAnchor || h.dueDate),
    count = 0;
  // مفتاح دورة الإيواء اليومي قد يقع بعد الخروج في الشهر نفسه.
  // إسطبلي (الجولة ٢٦، ح-6): شهر الخروج يُحسب بشهره لا بيوم دورته الخفي: «الشهر كاملًا» يطالب به كاملًا، و«بعدد أيام الإقامة» بأيامه.
  const withinStay = (key: string) => key <= stop || (key <= horizon &&
    key.slice(0, 7) === stop.slice(0, 7) &&
    businessDay(h.accountAnchor || h.dueDate).slice(0, 7) <= stop.slice(0, 7));
  // شهر أول خروج وما بعده إن لم يُقم فيه ولا يومًا: خيل طلع 1/11 ورجع 8/12 لا يُطالب بنوفمبر، ومن طلع 20/12 ورجع 21/2 لا يُطالب بيناير
  // ولو حفظت دفعة دورته (مراجعة المحاسب، 5: كان شهر الخروج وحده).
  const firstExit = [h.status === "archived" ? stop : "", ...((h.stayPeriods || []) as Row[]).map((x) => businessDay(x.exitDate))].filter(Boolean).sort()[0]?.slice(0, 7) || "9999-12";
  const noExitMonthStay = (key: string, value: Row) => key.slice(0, 7) >= firstExit &&
    !stayDays(h, key.slice(0, 7)) && value.prepaidExit !== "keep";
  while (
    !privateHorse &&
    /^\d{4}-\d{2}-\d{2}$/.test(cursor) &&
    withinStay(cursor) &&
    count++ < 1200
  ) {
    const value = frozen.get(cursor);
    // إسطبلي (الجولة ٢٦، ح-6): شهر لا إقامة فيه (غياب بين خروج واستعادة، أو قبل بداية الحسابات) لا يظهر بندًا صفريًا.
    if (!value && !stayDays(h, cursor.slice(0, 7))) { cursor = nextMonth(cursor); continue; }
    // إسطبلي (D-106، مراجعة الدفعة): خيل طلع أول يوم في الشهر ما له ولا يوم فيه، فدورته المجمّدة (بأي دفعة قبل الخروج) ما تنحسب،
    // إلا لو مالك الإسطبل اختار «ما يرجع شي» (D-107). والمدفوع عليها يصير دفعة مقدّمة مثل أي دورة بعد الخروج.
    if (value && noExitMonthStay(cursor, value)) { cursor = nextMonth(cursor); continue; }
    add({
      id: "boarding_" + cursor,
      kind: "boarding",
      cycleKey: cursor,
      month: cursor.slice(0, 7),
      dueDate: cycleDueDate(h, cursor),
      name: "إيواء " + cursor.slice(0, 7),
      amount:
        value?.billingPolicy === "per_day"
          ? boardingAmount(h, cursor.slice(0, 7), value.baseFee, "per_day")
          : money(
              Number(value?.amount ?? boardingAmount(h, cursor.slice(0, 7))),
            ),
      baseFee:
        value?.baseFee ??
        value?.amount ??
        boardingTerms(h, cursor.slice(0, 7)).fee,
      billingPolicy:
        value?.billingPolicy || boardingTerms(h, cursor.slice(0, 7)).policy,
      paid: 0,
      remaining: 0,
    });
    cursor = nextMonth(cursor);
  }
  // إسطبلي (الجولة ٢٧): «رصيد سابق» سطر واحد بتاريخ آخر يوم قبل بداية الاحتساب، فيدخل «المتأخر» ويُسدَّد من «سداد المتأخر».
  // لا يُقيَّد بالخروج ولا ببداية الحسابات: هو دين قائم على المالك. ولا يدخل إيراد أي شهر (بلا `month`).
  const opening = h.openingBalance as Row | undefined;
  if (!privateHorse && opening && Number(opening.amount) > 0 && /^\d{4}-\d{2}-\d{2}$/.test(opening.dueDate || "") && opening.dueDate <= horizon)
    add({ id: OPENING_ITEM_ID, kind: "opening", dueDate: opening.dueDate, name: "رصيد سابق حتى " + opening.dueDate,
      amount: money(Number(opening.amount)), paid: 0, remaining: 0 });
  // Legacy receipts retain their original fee and expense snapshots, including historical cutoffs.
  for (const [dueDate, value] of privateHorse ? [] : frozen)
    if (withinStay(dueDate) && !noExitMonthStay(dueDate, value)) add({
      id: "boarding_" + dueDate, kind: "boarding", cycleKey: dueDate, month: dueDate.slice(0, 7), dueDate: cycleDueDate(h, dueDate),
      name: "إيواء " + dueDate.slice(0, 7),
      amount: value.billingPolicy === "per_day"
        ? boardingAmount(h, dueDate.slice(0, 7), value.baseFee, "per_day") : money(Number(value.amount)),
      baseFee: value.baseFee ?? value.amount, billingPolicy: value.billingPolicy || "full_month",
      paid: 0, remaining: 0,
    });
  for (const r of receipts.filter((r) => !privateHorse && !r.accountVersion)) {
    const d = businessDay(r.dueDate);
    if (d && d <= stop && !noExitMonthStay(d, {} as Row))
      add({
        id: "boarding_" + d,
        kind: "boarding",
        cycleKey: d,
        month: d.slice(0, 7),
        dueDate: cycleDueDate(h, d),
        name: "إيواء " + d.slice(0, 7),
        amount: money(
          Number(
            r.boardingFee ??
              Number(r.amount || 0) -
                (r.expenseShares || []).reduce(
                  (n: number, x: any) => n + Number(x.amount || 0),
                  0,
                ),
          ),
        ),
        paid: 0,
        remaining: 0,
      });
  }
  // إسطبلي (الجولة ٢٦، ح-9): لا يُطالب المالك بمصروف أو خدمة تاريخها قبل بداية الحسابات في الإسطبل.
  const booksStart = accountingStart(s);
  for (const { settled, ...x } of billedExpenses(s, h, receipts).filter((x) => x.incurredAt <= horizon))
    if (!settled) add({ ...x, dueDate: chargeDueDate(h, x.incurredAt), month: x.incurredAt.slice(0, 7), kind: "expense", paid: 0, remaining: 0 } as AccountItem);
  // Services join the same account: monthly ones fall due with the month's boarding, per-use ones like a charge.
  const schedules = new Map<string, DuePart[]>();
  for (const line of monthlyServiceLines(h, stop, billingStartDay(h, receipts))) {
    const due = (notBefore?: string) => [cycleDueDate(h, line.month + "-01"), notBefore || ""].sort()[1];
    if (line.parts) schedules.set(`service_${line.serviceId}_${line.month}`, line.parts.map(({ amount, notDueBefore, ...fields }) => ({ cents: cents(amount), dueDate: due(notDueBefore), fields })));
    add({ id: `service_${line.serviceId}_${line.month}`, kind: "service", serviceId: line.serviceId, month: line.month,
      // إسطبلي (D-124): لا تُستحق قبل بدء الخدمة ولا قبل يوم تسجيلها، فلا تظهر متأخرة يوم الموافقة.
      dueDate: due(line.notDueBefore), name: `${line.name} ${line.month}`,
      amount: line.amount, paid: 0, remaining: 0, ...(line.pause ? { pause: line.pause } : {}), ...(line.startDate ? { startDate: line.startDate } : {}), ...(line.served ? { served: line.served } : {}) });
  }
  const charges = recordedCharges(h, horizon, asOf);
  for (const c of charges.filter((c) => !booksStart || businessDay(c.date) >= booksStart))
    add({ id: `service_charge_${c.id}`, kind: "service", serviceId: c.serviceId, month: businessDay(c.date).slice(0, 7),
      dueDate: chargeDueDate(h, c.date), name: chargeLabel(c), amount: money(Number(c.amount)), paid: 0, remaining: 0,
      ...(c.originalDate ? { originalDate: String(c.originalDate) } : {}), createdAt: String(c.createdAt || c.recordedAt || c.date) });
  // إسطبلي (D-134، الحكم 1): رسوم شهر مقفل سُجّلت بعده («أشهر سابقة»، prior-boarding.ts) ليست في كشف يوم يسبق شهر تسجيلها.
  for (const e of ((h.priorBoarding || []) as Row[]).filter((e) => String(e.recognizedIn) > asOf.slice(0, 7)))
    for (const kind of ["boarding", "service"] as const) {
      let later = kind === "service" ? cents(e.services) : e.boarding === undefined ? Infinity : cents(e.boarding);
      for (const item of [...items.values()].filter((x) => x.kind === kind && x.month === e.month && !x.id.startsWith("service_charge_"))) {
        const part = Math.min(later, cents(item.amount));
        later -= part; item.amount = (cents(item.amount) - part) / 100;
        if (part && !item.amount) items.delete(item.id);
      }
    }
  // إسطبلي (D-021): لكل مالك بنوده: المالك السابق حصته المحفوظة وقت النقل (ورسوم حجوزاته اللي بقت باسمه)، والحالي الباقي.
  const pieces = viewer === undefined ? undefined : ownerPieces(h, periods, items, viewer, charges);
  const lines = [...items.values()];
  items.clear();
  for (const item of lines) {
    // كشف المالك السابق يُقرأ إلى آخر بنوده (أعلاه)، فكان بند ديسمبر يُنقص مقدّمته في بطاقة نوفمبر المفتوح للتعديل: 3,259.59 والصحيح 3,319.59.
    if (within && (item.month || item.dueDate).slice(0, 7) > within) continue;
    const mine = pieces ? pieces.get(item.id) : [{ start: 0, cents: cents(item.amount), dueFrom: "" }];
    if (!mine) continue;
    const parts = cents(item.amount) > 0 ? dueParts(item, schedules.get(item.id) || [{ cents: cents(item.amount), dueDate: item.dueDate, fields: {} }], mine) : [item];
    for (const part of parts) items.set(part.id, part);
  }
  const payers = viewer === undefined ? receipts : receipts.filter((r) => String(r.ownerId ?? h.ownerId ?? "") === viewer);
  const paid = new Map<string, number>();
  let credit = 0;
  for (const r of payers.filter((r) => receiptDay(r) <= asOf)) {
    if (r.accountVersion) {
      let allocated = 0;
      for (const x of r.allocations || []) {
        // إسطبلي (D-129): دفعة على جزء لم يعد مستقلًا تبقى على بندها.
        const id = items.has(x.id) ? x.id : wholeItemId(String(x.id));
        paid.set(id, (paid.get(id) || 0) + cents(x.amount));
        // A cycle beyond checkout or beyond this report's horizon is still prepaid credit.
        if (items.has(id)) allocated += cents(x.amount);
      }
      credit += Math.max(0, cents(r.amount) - allocated);
    } else {
      const id = "boarding_" + businessDay(r.dueDate),
        item = items.get(id),
        value = cents(r.boardingFee ?? item?.amount ?? r.amount);
      // إسطبلي: تحصيل قديم لشهر غير ظاهر في الكشف (شهر قادم بعد أفق الكشف، أو بعد خروج الخيل) يُحسب رصيداً
      // دائناً كما في التحصيل الجديد، بدل أن يختفي من الكشف فيظهر المبلغ مستحقاً وهو مدفوع.
      if (item) paid.set(id, (paid.get(id) || 0) + value);
      // الخيل الخاص لا بنود إيواء ولا مصروفات له أصلاً، فتحصيلاته القديمة لا تصير رصيداً.
      else if (!privateHorse) credit += value;
      for (const x of r.expenseShares || []) {
        const key = "expense_" + x.expenseId;
        if (items.has(key)) paid.set(key, (paid.get(key) || 0) + cents(x.amount));
        else if (!privateHorse) credit += cents(x.amount);
      }
    }
  }
  // إسطبلي (D-108، قرار أمجد ٢١ ديسمبر): الدفعة للأقدم أول. بندين بنفس الموعد: الأقدم إنشاء أول، وبعده المعرّف (ترتيب ثابت).
  // الإيواء والخدمة الشهرية ينشآن أول شهرهما، والمصروف والخدمة المسجلة وقت تسجيلها.
  const created = (x: AccountItem) => String(x.createdAt || (x.cycleKey ? x.cycleKey.slice(0, 7) + "-01" : "") ||
    (/_(\d{4}-\d{2})$/.exec(x.id)?.[1] ? /_(\d{4}-\d{2})$/.exec(x.id)![1] + "-01" : "") || x.incurredAt || x.dueDate);
  const rows = [...items.values()].sort(
    (a, b) => a.dueDate.localeCompare(b.dueDate) || created(a).localeCompare(created(b)) || a.id.localeCompare(b.id),
  );
  // إسطبلي (D-129): ما زاد من دفعات البند على أحد أجزائه يغطي بقية أجزائه (الأقدم أول) قبل أن يصير دفعة مقدّمة.
  for (const row of rows.filter((x) => wholeItemId(x.id) !== x.id)) {
    const all = rows.filter((x) => wholeItemId(x.id) === wholeItemId(row.id));
    for (const from of all) for (const to of all) {
      const move = Math.min((paid.get(from.id) || 0) - cents(from.amount), cents(to.amount) - (paid.get(to.id) || 0));
      if (move > 0) { paid.set(from.id, paid.get(from.id)! - move); paid.set(to.id, (paid.get(to.id) || 0) + move); }
    }
  }
  credit += rows.reduce(
    (n, row) => n + Math.max(0, (paid.get(row.id) || 0) - cents(row.amount)),
    0,
  );
  for (const row of rows) {
    const amount = cents(row.amount),
      recorded = Math.min(amount, paid.get(row.id) || 0),
      use = Math.min(credit, Math.max(0, amount - recorded));
    credit -= use;
    row.paid = (recorded + use) / 100;
    row.remaining = (amount - recorded - use) / 100;
  }
  return {
    items: rows,
    receipts: payers
      .filter((r) => receiptDay(r) <= asOf)
      .sort((a, b) =>
        String(b.collectedAt).localeCompare(String(a.collectedAt)),
      ),
    outstanding: money(rows.reduce((n, x) => n + x.remaining, 0)),
    arrears: money(
      rows
        .filter((x) => x.dueDate < asOf.slice(0, 7) + "-01")
        .reduce((n, x) => n + x.remaining, 0),
    ),
    dueNow: money(
      rows
        .filter(
          (x) => x.dueDate >= asOf.slice(0, 7) + "-01" && x.dueDate <= asOf,
        )
        .reduce((n, x) => n + x.remaining, 0),
    ),
    upcoming: money(
      rows.filter((x) => x.dueDate > asOf).reduce((n, x) => n + x.remaining, 0),
    ),
    credit: credit / 100,
    charged: money(rows.reduce((n, x) => n + x.amount, 0)),
    paid: money(
      payers
        .filter((r) => receiptDay(r) <= asOf)
        .reduce((n, r) => n + Number(r.amount), 0),
    ),
  };
}
/** إسطبلي (D-021): يقسم بنود الخيل بين ملاكه. حصة المالك السابق مبلغ ثابت لكل بند (`items` في فترته)، ورسوم حجز بقي باسمه
 *  (`bookingIds`) له بعد ما حُفظ منها لغيره (D-138، 6: ما سدده مالك أسبق لا يُطلب ممن بعده). المالك الحالي له البند ناقص حصص الملاك السابقين. بند ما بقى لصاحب الكشف منه شي ما يطلع له.
 *  إسطبلي (D-129): يعيد لكل بند باقٍ أجزاء صاحب الكشف منه بترتيب الأيام (الفترة الأقدم لها أول المبلغ، والحالي آخره) وأقرب موعد لكل جزء. */
function ownerPieces(h: Row, periods: Row[], items: Map<string, AccountItem>, viewer: string, charges: Row[]) {
  const shared = periods.some((p) => p.ownerId === PRIOR_OWNERS) ? h.priorOwnerShares as PriorShares : undefined;
  const { pieces, itemId } = ownedPieces(h, periods, items, viewer, charges, shared), ranges = shared ? shared.dues || [] : dueRanges(periods);
  // الموعد المحفوظ هو موعده على من قبله بعينه، فلا يؤخّره يوم «يبقى» أقدم (`dueFrom`).
  // إسطبلي (D-132): ما دفعه القديم مقدّمًا عن أيام من يوم النقل يُستحق على من بعده من يوم النقل، ولا يظهر متأخرًا قبله؛ وغير المسدد ينتقل بموعده.
  for (const x of ranges) {
    const id = itemId(x.id), from = cents(x.start), to = from + cents(x.amount), rows = pieces.get(id);
    if (rows) pieces.set(id, rows.flatMap((p) => {
      const end = p.start + p.cents, a = Math.max(p.start, from), b = Math.min(end, to);
      return b <= a ? [p] : [{ ...p, cents: a - p.start }, { ...p, start: a, cents: b - a, due: x.due, dueFrom: "" }, { ...p, start: b, cents: end - b }].filter((y) => y.cents > 0);
    }));
  }
  return pieces;
}
function ownedPieces(h: Row, periods: Row[], items: Map<string, AccountItem>, viewer: string, charges: Row[], shared?: PriorShares) {
  const current = String(h.ownerId ?? ""), out = new Map<string, Piece[]>();
  const itemId = itemMatcher(items.keys());
  const bearers = bearersOf(periods), chargeOwner = new Map<string, string>();
  for (const id of items.keys()) if (bearers.has(bearerId(id))) chargeOwner.set(id, bearers.get(bearerId(id))!);
  for (const c of charges) if (bearers.has(chargeBookingId(c))) chargeOwner.set(`service_charge_${c.id}`, bearers.get(chargeBookingId(c))!);
  if (viewer === current) {
    // كشف المالك الحالي من الملخص وحده، فيطابق ما تراه الإدارة (من الفترات) ما يراه هو (من وثيقة خيله).
    const shares = shared || priorOwnerShares(periods, current);
    const taken = new Map<string, number>();
    for (const x of shares?.items || []) taken.set(itemId(x.id), (taken.get(itemId(x.id)) || 0) + cents(x.amount));
    for (const [id, item] of items) {
      const other = chargeOwner.get(id), total = cents(item.amount), prior = taken.get(id) || 0;
      const own = (shares?.own || []).filter((x) => itemId(x.id) === id);
      if (other && other !== current) {
        // باقيه على غيره: له حصصه المحفوظة وحدها، والأقدم أولًا إن نقص البند عنها.
        const held = own.map((x) => ({ start: cents(x.start), cents: Math.min(cents(x.amount), Math.max(0, total - cents(x.rank ?? x.start))), dueFrom: x.dueFrom || "" })).filter((x) => x.cents > 0)
          .map((x) => ({ ...x, start: Math.min(x.start, total - x.cents) }));
        if (held.length) out.set(id, held);
        continue;
      }
      if (prior && total <= prior) continue;
      const pieces: Piece[] = [];
      let left = total - prior;
      for (const x of own) {
        const part = Math.min(left, cents(x.amount));
        if (part > 0) pieces.push({ start: Math.min(cents(x.start), total - part), cents: part, dueFrom: x.dueFrom || "" });
        left -= part;
      }
      if (left || !pieces.length) pieces.push({ start: total - left, cents: left, dueFrom: shares?.dueFrom || "" });
      out.set(id, pieces);
    }
    return { pieces: out, itemId };
  }
  // حصص الملاك السابقين بترتيب فتراتهم، وبعدها ما بقي لمن يتحمل باقي البند. البند اللي نقص بعد النقل (تنازل عن رسوم، تعديل مصروف) ما يتجاوز مجموع حصصه مبلغه الحالي:
  // الأقدم فترة ياخذ حصته أول. كان: الحصة المحفوظة تبقى كاملة، فمجموع الملاك يزيد على كشف الخيل.
  const starts = ownershipStarts(periods), taken = new Map<string, number>(), passed = new Map<string, number>(), dueFrom = new Map<string, string>();
  periods.forEach((p, i) => {
    const who = String(p.ownerId);
    for (const x of (p.items || []) as Row[]) {
      const id = itemId(x.id), item = items.get(id);
      if (!item) continue;
      const total = cents(item.amount), before = passed.get(id) || 0;
      passed.set(id, before + cents(x.amount));
      if (who === (chargeOwner.get(id) ?? current)) { if (who === viewer && !dueFrom.has(id)) dueFrom.set(id, starts[i]); continue; }
      const part = Math.min(cents(x.amount), Math.max(0, total - (taken.get(id) || 0)));
      taken.set(id, (taken.get(id) || 0) + part);
      if (who === viewer && part > 0) out.set(id, [...(out.get(id) || []), { start: Math.min(before, total - part), cents: part, dueFrom: starts[i] }]);
    }
  });
  for (const [id, item] of items) if (chargeOwner.get(id) === viewer) {
    const total = cents(item.amount), others = taken.get(id) || 0;
    if (total > others) out.set(id, [{ start: others, cents: total - others, dueFrom: dueFrom.get(id) || "" }]);
  }
  return { pieces: out, itemId };
}
export function accountRevision(s: State, h: Row) {
  const canonical = (value: any): any =>
    Array.isArray(value)
      ? value.map(canonical)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((k) => [k, canonical(value[k])]),
          )
        : value;
  const source = JSON.stringify(
    canonical([
      h,
      s.income
        .filter((i) => i.horseId === h.id)
        .sort((a, b) => a.id.localeCompare(b.id)),
      s.expenses
        .filter((e) => e.allocations?.[h.id])
        .sort((a, b) => a.id.localeCompare(b.id)),
      // إسطبلي (الجولة ٣١، م١٢): بداية الحسابات تغيّر بنود الكشف، فتغييرها بين المعاينة والحفظ يرفض الدفعة بالبصمة القديمة.
      accountingStart(s),
    ]),
  );
  let hash = 2166136261;
  for (let i = 0; i < source.length; i++)
    hash = Math.imul(hash ^ source.charCodeAt(i), 16777619);
  return (hash >>> 0).toString(16);
}
/** إسطبلي (مراجعة الجولة السادسة، D-107): دورات الإيواء المحفوظة من بنود الكشف، مكان واحد لكل من يعيد بناءها (دفعة، وتصحيح، وإلغاء، وحفظ الخيل).
 *  اختيار مالك الإسطبل على شهر الخروج يبقى على دورته: «لا يُسترد شيء» كان يضيع مع إلغاء السند فيسقط الشهر من الكشف (3,000 بدل 6,000)، و«دفعة مقدّمة» لخيل
 *  طلع يوم 1 (لا بند له) كانت تضيع مع أي دفعة، فلو رجع في الشهر نفسه حُسب كاملًا لا بأيامه. */
export const cyclesOf = (h: Row, items: AccountItem[], fallback = (x: AccountItem) => ({ fee: Number(x.amount), policy: "full_month" })) => {
  const saved = new Map(((h.accountCycles || []) as Row[]).map((c) => [String(c.dueDate), c]));
  const cycles: Record<string, any>[] = items.filter((x) => x.kind === "boarding").map((x) => {
    const dueDate = x.cycleKey || x.dueDate, old = saved.get(dueDate), exit = old?.prepaidExit;
    return { dueDate, amount: x.amount, baseFee: x.baseFee ?? fallback(x).fee, billingPolicy: x.billingPolicy || fallback(x).policy, ...(exit ? { prepaidExit: exit } : {}), ...(old?.keptServices ? { keptServices: old.keptServices } : {}) };
  });
  const chosen = [...saved.values()].filter((c) => c.prepaidExit && !cycles.some((x) => x.dueDate === c.dueDate));
  return chosen.length ? [...cycles, ...chosen].sort((a, b) => String(a.dueDate).localeCompare(String(b.dueDate))) : cycles;
};
/** Preserve legacy charges before removing a receipt; never infer debt from entry date. */
export function preserveAccountCharges(s: State, h: Row, today: string) {
  const account = horseAccount(s, h, today, undefined, ALL_OWNERS);
  h.accountAnchor ||= h.dueDate;
  h.accountVersion = 1;
  h.accountCycles = cyclesOf(h, account.items);
  h.accountExtras = ownerCopies(s, h);
}
export function refreshAccountBalance(s: State, h: Row, today: string, now: string) {
  const after = horseAccount(s, h, today, undefined, ALL_OWNERS);
  for (const item of after.items.filter(x => x.kind === "expense")) {
    const e = s.expenses.find(e => e.id === item.expenseId);
    if (!e) continue;
    // Keep audit locks once money has ever been allocated to an expense.
    if (item.paid > 0) e.lockedForReceipts = true;
    e.collectedHorseIds = [...new Set([
      ...(e.collectedHorseIds || []).filter((id: string) => id !== h.id),
      ...(item.remaining === 0 ? [h.id] : []),
    ])];
  }
  const boarding = after.items.filter(x => x.kind === "boarding");
  // h.dueDate keeps the stored cycle key; the visible due date comes from cycleDueDate.
  h.dueDate = boarding.find(x => x.remaining > 0)?.cycleKey || nextMonth(boarding.at(-1)?.cycleKey || h.accountAnchor);
  h.updatedAt = now;
}
/** تصحيح لا يغيّر مبلغ الدفعة ولا نوعها ولا أشهرها (طريقة الدفع أو التاريخ أو الملاحظة) يُبقي توزيعها الأصلي على بنوده، ما دامت تتسع له.
 *  كان يعيد التوزيع على الأقدم، فتنتقل دفعة اختار الموظف بندها إلى بند آخر. `undefined`: يُعاد التوزيع. */
function keptAllocations(items: AccountItem[], original: Row, data: Record<string, any>, amount: number) {
  const saved = (original.allocations || []) as Row[], months = (list: unknown[]) => [...new Set(list.map(String))].sort().join();
  if (!original.accountVersion || cents(amount) !== cents(original.amount) || data.paymentType !== original.paymentType ||
    (data.paymentType === "arrears" && months(data.periods || []) !== months(saved.map((x) => String(x.dueDate).slice(0, 7))))) return undefined;
  const room = new Map(items.map((x) => [x.id, cents(x.remaining)])), out: Row[] = [];
  for (const x of saved) {
    const id = room.has(String(x.id)) ? String(x.id) : wholeItemId(String(x.id)), left = (room.get(id) || 0) - cents(x.amount);
    if (left < 0) return undefined;
    room.set(id, left); out.push({ ...x, id });
  }
  return out;
}
/** بنود التوزيع اليدوي (D-108)، أو undefined لو التوزيع تلقائي على الأقدم أول. */
export function manualItems(data: Record<string, any>) {
  return Array.isArray(data.itemIds) && data.itemIds.length ? new Set<string>(data.itemIds.map(String)) : undefined;
}
export function planPayment(
  s: State,
  h: Row,
  data: Record<string, any>,
  today: string,
  /** إسطبلي (D-021): المالك اللي يدفع (الحالي بدونه). دفعة المالك السابق تروح لبنود فترته بس. */
  payer?: string,
  /** الدفعة الأصلية في التصحيح (و`s` بعد إخراجها من الكشف). */
  original?: Row,
) {
  const account = horseAccount(s, h, today, undefined, payer);
  const month = String(data.paidAt || "").slice(0, 7),
    mode = data.paymentType;
  const selected = new Set<string>(data.periods || []);
  // إسطبلي (D-108، قرار أمجد ٢١ ديسمبر): الدفعة تروح للأقدم أول تلقائي (البنود مرتبة بموعدها)، والموظف يقدر يغيّر التوزيع
  // بيده وقت تسجيل الدفعة: `itemIds` بنود الكشف اللي يختارها (مثلاً «هذي حق علاج الشهر هذا»)، وتنسدد بترتيبها في الكشف.
  const chosen = manualItems(data);
  const targets = account.items.filter(
    (x) =>
      x.remaining > 0 &&
      (chosen
        ? chosen.has(x.id)
        : mode === "monthly"
        ? x.dueDate.slice(0, 7) === month
        : mode === "arrears"
          ? selected.has(x.dueDate.slice(0, 7))
          : x.dueDate.slice(0, 7) <= month),
  );
  const selectedBalance = money(targets.reduce((n, x) => n + x.remaining, 0));
  const amount = money(Number(data.amount)),
    allocations: Record<string, any>[] = [];
  let left = cents(amount);
  const allocate = (x: AccountItem) => {
    const part = Math.min(Math.max(0, left), cents(x.remaining));
    if (part)
      allocations.push({
        id: x.id,
        kind: x.kind,
        dueDate: x.dueDate,
        name: x.name,
        ...(x.expenseId ? { expenseId: x.expenseId } : {}),
        amount: part / 100,
      });
    left -= part;
  };
  targets.forEach(allocate);
  // إسطبلي (العطل 42 و47، D-131): ما زاد عن بنود شهر الاستلام في «سداد جزئي» يغطي ما سُجّل على الخيل ولم يحل موعده (خدمة موعدها أول الشهر
  // التالي، أو فاتورة «على المالك»)، كما يحسبه الكشف، فيُحفظ على بنده. و«دفعة مقدّمة» ما زاد عن كل البنود المسجلة (D-114): رقم واحد في المعاينة والسند
  // والكشف. كان السند يقول 2,900.00 والكشف 2,584.50، وفاتورة سُدّدت تأخذ دفعتَها خدمةٌ سُجّلت بعدها.
  if (!chosen && mode === "partial") for (const x of account.items.filter((x) => x.remaining > 0 && !targets.includes(x))) allocate(x);
  const kept = original && keptAllocations(account.items, original, data, amount);
  if (kept) {
    allocations.splice(0, allocations.length, ...kept); left = cents(amount) - kept.reduce((n, x) => n + cents(x.amount), 0);
    // وتصحيح سند حُفظ قبل خدمات سُجّلت بعده: ما زاد عن توزيعه يغطيها كذلك، فتبقى المقدّمة رقمًا واحدًا (2,584.50 لا 2,900.00).
    if (!chosen && mode === "partial") for (const x of account.items) {
      const used = kept.reduce((n, k) => n + (k.id === x.id ? cents(k.amount) : 0), 0);
      allocate({ ...x, remaining: (cents(x.remaining) - used) / 100 });
    }
  }
  return {
    account,
    amount,
    selectedBalance,
    allocations,
    advance: Math.max(0, left) / 100,
    remaining: money(Math.max(0, account.outstanding - amount)),
  };
}
