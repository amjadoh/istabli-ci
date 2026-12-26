// إسطبلي (الجولة ٣٢، المسار F2): قواعد خالصة تستعملها App.tsx (بلا React ولا CSS)، فتُختبر مباشرة.
import { language, t } from "./i18n";
import { nextMonth, type Row, type State } from "../functions/src/domain";
import { accountingStart } from "../functions/src/accounting-boundary";
import { businessDay } from "../functions/src/dates";
import { serverMessages } from "../functions/src/server-messages";
import { ownerExpense } from "../functions/src/estimates";
import { EXPENSE_PER_HORSE, expenseHasTransferShare, expenseNeedsSplit, ownerOnDate } from "../functions/src/owner-transfer";
import { itemShares } from "../functions/src/service-commands";
import { holderNames } from "./ownership-pin";
import { isPrivateHorse } from "../functions/src/services";
import { requestsToReview } from "../functions/src/follow-up";
import { stableSetup } from "../functions/src/stable-setup";
import { displayNumber, displayPhone } from "./format";
import { listedRequests } from "./list-order";

/** شكل حقل النموذج كما تعرضه FormView في App.tsx (الأجزاء التي تحتاجها القواعد هنا). */
export type RuleField = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: [string, string][];
  min?: number;
  readOnly?: boolean;
  /** سطر تحت الحقل يتبع القيم الحالية (مثلًا سطر لكل خيار). */
  hintFor?: (v: Record<string, any>) => string;
  /** يُخفى الحقل حين يعيد true للقيم الحالية. */
  hidden?: (v: Record<string, any>) => boolean;
};

const same = (a: unknown, b: unknown) => {
  const plain = (x: unknown) => (x === undefined || x === null ? "" : x);
  return JSON.stringify(plain(a)) === JSON.stringify(plain(b));
};
/** إسطبلي (B-16): «مشتريات المخزون» في «نوع المصروف»: باب إلى تبويبها، لا مصروف يُحفظ من هذا النموذج. */
const STOCK_PURCHASE = "stock_purchase";
export const stockPurchaseChosen = (v: Record<string, any>) => v.expenseKind === STOCK_PURCHASE;
/** السطر تحت النوع يقول لماذا: كانت النافذة تختفي بلا كلمة. النص نفسه الذي يرد به الخادم على تسجيل شراء مصروفًا. */
export const stockPurchaseHint = (v: Record<string, any>) =>
  stockPurchaseChosen(v) ? serverMessages.recordStockPurchasesInExpensesUnderStockPurchasesTo[language] : "";
/** B-27 (الصف 102): هل في النموذج مدخلات لم تُحفظ؟ (مقارنة القيم الحالية بقيم الفتح.) اختيار «مشتريات المخزون» وحده ليس كتابة تُفقد. */
export function formDirty(values: Record<string, any>, initial: Record<string, any>): boolean {
  const keys = new Set([...Object.keys(values), ...Object.keys(initial)]);
  return [...keys].some((key) => !same(values[key], initial[key]) && !(key === "expenseKind" && stockPurchaseChosen(values)));
}

/** V-61: سؤال له خيار واحد ممكن لا يُعرض (تبقى قيمته). الخيار الفارغ («اختر…») ليس جوابًا، فيبقى الحقل ظاهرًا ليُطلب. */
export const singleChoice = (f: Pick<RuleField, "options" | "readOnly">) =>
  !f.readOnly && !!f.options && f.options.length === 1 && f.options[0][0] !== "";

/** B-05 (الصف 64): اختيار نوع المصروف يضبط على من هو؛ و«مصروفات على المالك» لمرة واحدة على خيل محددة، بلا خيل «ملك الإسطبل».
 *  إسطبلي (B-38): وما كان عليه التكرار والتوزيع قبلها يعود حين تُترك (`values`: قيم النموذج، و`beforeOwnerCharge` فيها لا يُرسل). كان يبقى «مرة واحدة» على خيل
 *  محددة، فيُحفظ راتب شهري مرة واحدة. وما يغيّره المستخدم بعد تركها لا يُمس، ومصروف محفوظ على المالك يُنقل إلى الإسطبل يبقى بتكراره وتوزيعه. */
export function expenseKindPatch(kind: string, horseIds: string[] | undefined, horses: Row[], values: Record<string, any> = {}): Record<string, any> {
  if (kind !== "owner_charge") return { chargedTo: "stable", ...(values.beforeOwnerCharge ? { ...values.beforeOwnerCharge, beforeOwnerCharge: undefined } : {}) };
  const privateIds = new Set(horses.filter(isPrivateHorse).map((h) => h.id));
  return { chargedTo: "owner", frequency: "once", allocationScope: "selected", horseIds: (horseIds || []).filter((id) => !privateIds.has(id)),
    ...(values.expenseKind && values.expenseKind !== "owner_charge" ? { beforeOwnerCharge: { frequency: values.frequency, allocationScope: values.allocationScope } } : {}) };
}

export const EXPENSE_PAID_BY = ["stable", "unpaid", "owner_direct"] as const;
/** A-18 (الصف 108): حقول «مصروف على الخيل»: التاريخ، «على من؟» بسطر كل خيار، «من دفع قيمة الفاتورة…؟»، والمبلغ (يختفي مع «المالك دفعها مباشرة»). */
/** إسطبلي (G-10): سؤال «على أي مالك؟» لمصروف على المالك بتاريخ قبل نقل ملكية الخيل. `previous(v)`: اسم المالك وقت المصروف، أو "" فلا سؤال. */
export function expenseOwnerField(previous: (v: Record<string, any>) => string, current: (v: Record<string, any>) => string): RuleField {
  return {
    name: "billedOwner",
    label: t("expenseOwnerQuestion"),
    options: [["previous", t("expenseOwnerPrevious")], ["current", t("expenseOwnerCurrent")]],
    hidden: (v) => !previous(v),
    hintFor: (v) => previous(v) ? t("expenseOwnerHint", { previous: previous(v), current: current(v) }) : "",
  };
}
/** إسطبلي (G-10): الخيل المختارة لمصروف «على المالك» التي كانت يوم المصروف باسم مالك سابق (فيُسأل على أي مالك يُسجَّل).
 *  مراجعة: تعديل مصروف له حصة نقل محفوظة (`v.id`) لا يسأل: حصة النقل تبقى كما هي، والخادم يرفض الاختيار عليه. */
type ExpenseBooks = Pick<State, "horses" | "ownerPeriods"> & Partial<Pick<State, "expenses">>;
export function expensePreviousOwners(s: ExpenseBooks, v: Record<string, any>) {
  // إسطبلي (T-157، حكم محمد 26 ديسمبر): تعديل لم يغيّر التاريخ ولا الخيل لا يسأل: كل حصة على من هي عليه. ومصروف لا يكفيه اختيار واحد: لا سؤال، بل رسالته (expenseSplitProblem).
  if (v.expenseKind !== "owner_charge" || (v.id && expenseHasTransferShare(s, String(v.id))) || sameExpenseOwners(s, v) || expenseSplitProblem(s, v)) return [];
  return ((v.horseIds || []) as string[]).flatMap((horseId) => {
    // إسطبلي (T-109): تعديل لا يغيّر التاريخ: مالك الخيل من تاريخه الأصلي، كالخادم.
    const h = s.horses.find((x) => x.id === horseId), previous = h && ownerOnDate(s, h, expenseHappened(v));
    return h && previous ? [{ previous: previous.name, current: String(h.ownerName || "") }] : [];
  });
}
const expenseHappened = (v: Record<string, any>) => String((v.originalDate && v.incurredAt === v.countedAt ? v.originalDate : v.incurredAt) || "");
/** تعديل مصروف على المالك لم يتغيّر تاريخه ولا خيله (`countedAt`: التاريخ وقت فتح النموذج): كالخادم. */
function sameExpenseOwners(s: Partial<Pick<State, "expenses">>, v: Record<string, any>) {
  const old = v.id ? (s.expenses || []).find((x) => x.id === v.id) : undefined, set = (ids: unknown) => [...((ids || []) as string[])].sort().join();
  return !!old && ownerExpense(old) && v.incurredAt === v.countedAt && set(old.horseIds) === set(v.horseIds) ? old : undefined;
}
/** سبب رفض الخادم مصروفًا على المالك لأكثر من خيل ولبعضها مالك سابق، أو "": بشرطه نفسه (expenseNeedsSplit). */
export function expenseSplitProblem(s: ExpenseBooks, v: Record<string, any>): string {
  if (v.expenseKind !== "owner_charge" || sameExpenseOwners(s, v)) return "";
  const old = v.id ? (s.expenses || []).find((x) => x.id === v.id) : undefined;
  return expenseNeedsSplit(s, (v.horseIds || []) as string[], expenseHappened(v), old && ownerExpense(old) ? old : undefined) ? EXPENSE_PER_HORSE : "";
}
/** إسطبلي (T-157): الخيل التي يحرسها رقم ملكيتها في هذا المصروف (owner-guard.ts)، ومن يُسجَّل عليه. null: لا يلمس حساب مالك. تعديل لم يغيّر التاريخ ولا الخيل: على من هو عليه الآن. */
export function expenseOwners(s: State, v: Record<string, any>, old?: Row): { ids: string[]; holder: string } | null {
  const mine = v.expenseKind === "owner_charge", before = old && (ownerExpense(old) || old.paidBy === "owner_direct") ? (old.horseIds || []) as string[] : [];
  const ids = [...new Set([...(mine ? (v.horseIds || []) as string[] : []), ...before])];
  if (!ids.length) return null;
  if (!mine) return { ids, holder: t("stable") };
  const kept = sameExpenseOwners(s, v), today = businessDay(new Date().toISOString());
  const now = kept ? s.horses.filter((h) => ids.includes(h.id)).flatMap((h) => itemShares(s, h, "expense_" + kept.id, today).map((x) => x.name)) : [];
  return { ids, holder: now.length ? new Intl.ListFormat(language).format([...new Set(now)]) : holderNames(s, (v.horseIds || []) as string[], expenseHappened(v), v.billedOwner) };
}
export const horseExpenseOwners = (horseId: string) => (s: State, v: Record<string, any>) => v.chargedTo !== "owner" && v.paidBy !== "owner_direct" ? null
  : { ids: [horseId], holder: holderNames(s, [horseId], String(v.incurredAt || ""), v.paidBy === "owner_direct" ? "current" : v.billedOwner) };
/** `previousOwner` و`currentOwner` من الحالة الحية: قد يُنقل الخيل والنموذج مفتوح. */
export function horseExpenseFields(horse: Row, previousOwner: (day: string) => string = () => "", currentOwner = () => String(horse.ownerName || "")): RuleField[] {
  const stableOwned = isPrivateHorse(horse);
  const previous = (v: Record<string, any>) => v.chargedTo === "owner" && v.paidBy !== "owner_direct" ? previousOwner(String(v.incurredAt || "")) : "";
  return [
    { name: "name", label: t("expenseName"), required: true },
    { name: "incurredAt", label: t("expenseDate"), type: "date", required: true },
    {
      name: "chargedTo",
      label: t("chargedToQuestion"),
      // «ملك الإسطبل»: خيار واحد (الإسطبل)، فلا يُعرض السؤال (V-61).
      options: stableOwned ? [["stable", t("stable")]] : [["stable", t("stable")], ["owner", t("ownerBilledExpenses")]],
      hintFor: (v) => v.paidBy === "owner_direct" ? "" : v.chargedTo === "owner" ? t("ownerPaysWithAccount") : t("stableCoversIt"),
    },
    {
      name: "paidBy",
      label: t("whoPaidInvoice"),
      // خيل «ملك الإسطبل» بلا مالك آخر يدفع عنه.
      options: [["stable", t("stablePaidIt")], ["unpaid", t("notPaidYet")], ...(stableOwned ? [] : [["owner_direct", t("ownerPaidDirectly")] as [string, string]])],
      hintFor: (v) => v.paidBy === "owner_direct" ? t("infoOnlyNoCharge") : "",
    },
    expenseOwnerField(previous, currentOwner),
    { name: "cost", label: t("costSar"), type: "number", min: 0.01, required: true, hidden: (v) => v.paidBy === "owner_direct" },
  ];
}
export const horseExpenseValues = (day: string) => ({ name: "", incurredAt: day, chargedTo: "stable", paidBy: "unpaid", billedOwner: "previous", cost: "" });
/** طلب `expense.save` لمصروف الخيل بعقد الخادم: «المالك دفعها مباشرة» تكلفته صفر وعلى الإسطبل (للمعلومية فقط). */
export function horseExpensePayload(horseId: string, d: Record<string, any>, previousOwner: (day: string) => string = () => "") {
  const paidBy = (EXPENSE_PAID_BY as readonly string[]).includes(d.paidBy) ? d.paidBy as string : "unpaid";
  const direct = paidBy === "owner_direct";
  return {
    name: d.name,
    cost: direct ? 0 : Number(d.cost),
    frequency: "once",
    allocationScope: "selected",
    horseIds: [horseId],
    expenseKind: "operating",
    chargedTo: !direct && d.chargedTo === "owner" ? "owner" : "stable",
    incurredAt: d.incurredAt,
    ...(d.countedMonth ? { countedMonth: d.countedMonth } : {}),
    paidBy,
    // إسطبلي (G-10): الاختيار يُرسل فقط حين كان للخيل مالك آخر يوم المصروف والمصروف على المالك.
    ...(!direct && d.chargedTo === "owner" && previousOwner(String(d.incurredAt || "")) ? { billedOwner: d.billedOwner === "current" ? "current" : "previous" } : {}),
  };
}
/** مصروف «المالك دفعها مباشرة»: يُعرض في القوائم بلفظه لا «0.00 ر.س»، وفي شهر تاريخه وحده. */
export const ownerPaidDirect = (e: Row) => e.paidBy === "owner_direct";

/** E-24 (جدول النصوص، الصف 12): رسالة النجاح بعد أوامر شاشات الخدمات والطلبات؛ الافتراضي «تم». "" = لا رسالة (الشاشة تعرض نتيجتها). */
export function actionDoneText(action: string, data?: Record<string, any>): string {
  if (action === "booking.create") return "";
  if (action === "booking.cancel") return t("doneBookingCanceled");
  // إسطبلي (الجولة ٣٢، C-01): «أُلغيت الرسوم» بعد «إلغاء رسوم عدم الحضور».
  if (action === "booking.fee.waive") return t(data?.undo ? "undoAttendanceDone" : "waiveFeeDone");
  if (action === "request.create") return t("doneRequestSent");
  if (action === "request.withdraw") return t("requestWithdrawnDone");
  if (action === "request.accept") return t(data?.decision === "decline" ? "doneOfferDeclined" : "doneHorseRegistered");
  if (action === "request.review" && data?.status === "awaiting_owner_approval") return t(data.expectedOffer === undefined ? "doneOfferSent" : "doneOfferRevised");
  return t("done2");
}

/** C-14 وV-14: عدد «الطلبات» واحد في كل مكان (شريحة الرئيسية، «حسابي»، سجل العمليات): ما ينتظر الفريق من طلبات وحجوزات. */
export const requestsCount = (state: Pick<State, "registrationRequests" | "bookings">, role: string | undefined) =>
  requestsToReview(state.registrationRequests, role).length + (state.bookings || []).filter((b) => b.status === "pending").length;
/** C-14: صفحة «الطلبات» عند الفريق فارغة حين لا حجز معلّق ولا طلب من أي نوع يُعرض فيها. */
export const requestsPageEmpty = (state: Pick<State, "registrationRequests" | "bookings">) =>
  !(state.bookings || []).some((b) => b.status === "pending") && !listedRequests(state.registrationRequests).length;

/** V-17 (الصف 178): اسم المالك الذي يعمل عنه وكيل المالك («وكيل عن {name}»)؛ "" لغير الوكيل. */
export function agentOwnerName(state: Pick<State, "owners" | "horses">, actor: { role?: string; ownerRecordId?: string } | null | undefined): string {
  if (actor?.role !== "viewer" || !actor.ownerRecordId) return "";
  return state.owners.find((o) => o.id === actor.ownerRecordId)?.displayName
    || state.horses.find((h) => h.ownerId === actor.ownerRecordId)?.ownerName || "";
}
/** إسطبلي (العطل 1): حقول المالك والإيواء في نموذج الخيل لا تُعرض لخيل «ملك الإسطبل». */
export const stableOwnedHorse = (v: Record<string, any>) => v.status === "private";
/** إسطبلي (العطل 10): خطأ الاتصال والمزامنة المعروض فوق الشاشة يزول وحده حين يزول سببه. كان يُنسخ إلى خطأ الشاشة ولا يُمسح بعد وصول
 *  البيانات، فيغطي الجرس والقائمة حتى يُغلق باليد. خطأ عملية (غير خطأ الاتصال) يبقى كما هو. */
export const screenError = (shown: string, previousIssue: string, issue: string) => issue || (previousIssue && shown === previousIssue ? "" : shown);
/** إسطبلي (الجولة الخامسة، البند 16): خطأ العملية يخص نافذته: يزول حين تُغلق أو تُفتح أخرى، فلا يغطي الجرس بعدها ولا يظهر خطأ خيل في نموذج
 *  خيل آخر. خطأ الاتصال (`issue`) يبقى ما بقي سببه. وخطأ يصل بعد إغلاق النافذة يظهر لأنه لم يُر بعد. */
export const errorAfterWindowChange = (shown: string, issue: string) => shown && shown === issue ? shown : "";
/** إسطبلي (B-30): مدى الشهر المعروض. الدفعات والتقارير وغيرها: من بداية الحسابات إلى الشهر الحالي؛ والخيل والمصروفات: ومعها الشهر القادم للتخطيط. كان منتقي المصروفات بلا
 *  حد، وينتقل شهره البعيد إلى بقية الصفحات. ومصروف لمرة واحدة سُجّل بتاريخ خارج المدى يبقى شهره فيه، فيُوصل إليه ليُصحَّح. */
export function monthRange(page: string, s: Pick<State, "settings" | "expenses">, today: string) {
  const start = accountingStart(s).slice(0, 7), planning = page === "horses" || page === "expenses";
  const dated = page === "expenses" ? s.expenses.filter((e) => e.frequency === "once").map((e) => businessDay(e.incurredAt || e.createdAt).slice(0, 7)).filter(Boolean) : [];
  return { min: start && [start, ...dated].sort()[0], max: [planning ? nextMonth(today).slice(0, 7) : today.slice(0, 7), ...dated].sort().pop()! };
}
/** الشهر المختار كما تعرضه الصفحة: خارج مداها يُعرض أقرب حد، ويبقى الاختيار للصفحة التي اختير فيها. */
export const monthInRange = (month: string, { min, max }: { min: string; max: string }) => month > max ? max : min && month < min ? min : month;
/** إسطبلي (العطل 13): من يظهر له «سجل العمليات»: كل عضو تسمح له القواعد بقراءته (الزائر لا). */
export const showsActivityLog = (role: string | undefined) => role !== "visitor";

const plainName = (name: unknown) => String(name ?? "").trim().replace(/\s+/g, " ");
/** إسطبلي (D-131): خيل حالي بالاسم نفسه للمالك نفسه (أو لملك الإسطبل)، لتنبيه يمكن تجاوزه. تعديل خيل لا يغيّر اسمه ولا مالكه لا ينبّه. */
export function sameNamedHorse(horses: Row[], values: Record<string, any>, id?: string): Row | undefined {
  const same = (x: Row) => plainName(x.name) === plainName(values.name) &&
    (values.status === "private" ? x.status === "private" : x.status !== "private" && !!values.ownerId && x.ownerId === values.ownerId);
  const before = id ? horses.find((x) => x.id === id) : undefined;
  return !plainName(values.name) || (before && same(before)) ? undefined : horses.find((x) => x.id !== id && x.status !== "archived" && same(x));
}
/** إسطبلي (D-132، حكم محمد): مالك آخر بالاسم نفسه: يُسأل «هل هو شخص آخر؟» ولا يُمنع. تعديل مالك لم يتغيّر اسمه لا يُسأل عنه. */
export function sameNamedOwner(owners: Row[], values: Record<string, any>, id?: string): Row | undefined {
  const name = plainName(values.displayName), before = id ? owners.find((x) => x.id === id) : undefined;
  return !name || (before && plainName(before.displayName) === name) ? undefined
    : owners.find((x) => x.id !== id && !x.deleted && !x.disabled && plainName(x.displayName) === name);
}
/** سؤال «هل هو شخص آخر؟» بنصه، لنموذج المالك وللمالك المضاف من نموذج الخيل (A-11). "" بلا سؤال. */
export const sameOwnerText = (other: Row | undefined) => !other ? ""
  : t(other.phoneNumber ? "sameOwnerNamePhoneAsk" : "sameOwnerNameAsk", { name: String(other.displayName), phone: displayPhone(other.phoneNumber) });
/** إسطبلي (D-132، حكم محمد): خيل إيواء برسوم 0 يُسأل عنه «بدون رسوم؟» قبل الحفظ ولا يُمنع. خيل محفوظ بلا رسوم من قبل لا يُسأل عنه مرة ثانية. */
export const boardsWithoutFee = (values: Record<string, any>, saved?: Row) => values.status !== "private" && String(values.boardingFee ?? "").trim() !== "" && Number(values.boardingFee) === 0 &&
  !(saved && saved.status !== "private" && Number(saved.boardingFee || 0) === 0);
/** إسطبلي (العطل 57): العمر كما كُتب في طلب الإيواء («5 سنوات»)، والرقم وحده بتنسيق الأرقام. */
export const shownAge = (age: unknown) => {
  const text = plainName(age);
  return !text ? "—" : Number.isFinite(Number(text)) ? displayNumber(Number(text)) : text;
};
/** إسطبلي (العطل 38، D-043): أول خيل في إسطبل لم يُجهَّز يمر على «جهّز إسطبلك». التجهيز لمالك الإسطبل ونائبه (P-065)، فالموظف يضيف كما كان. */
export const setupBeforeHorse = (state: Pick<State, "horses" | "settings">, admin: boolean) => admin && !state.horses.length && !stableSetup(state).dueTiming;
/** إسطبلي (مراجعة الجولة السادسة): محرر الشروط بعد حفظ نوع: نصه كما حُفظ، ومسودة النوع الآخر كما كُتبت (كانت تُستبدل بالمحفوظ فتضيع). */
export const termsDraftAfterSave = <K extends string>(draft: Record<K, string>, saved: Record<NoInfer<K>, { text: string }>, kind: NoInfer<K>) => ({ ...draft, [kind]: saved[kind].text });
