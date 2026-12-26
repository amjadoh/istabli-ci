/** Shared, deterministic rules; the server is the authority for every write. */
import { activityDetail } from "./activity-detail";
import { feedingMeasure, feedAvailable, expenseFeedMeal, validateFeedingSchedule, addFeedingDays,
  previousFeedingDay, stockPrecision, feedingAtDate, feedingOnDate,
  feedingSkipped, horsePresentOn, refreshFeedItemLabels } from "./feeding";
import { consumeScheduledFeeding, hasPendingFeeding, reverseFeedingPortions } from "./feeding-stock";
import { serviceHistoryFull } from "./service-history";
import { dropSessionsAfterExit, missedSession, recordDueServices, returnSessions } from "./service-schedule";
import { priceUnpricedUse, unpricedUse } from "./unpriced-use";
import { correctedPurchaseStock, foldSettlements, latestBill } from "./purchase-correction";
import { monthlyExpense, ownerExpense as ownerBilledExpense } from "./estimates";
import {
  expensePaid,
  expensePlan,
  financialSummary, monthMovement,
  cashCategory,
  monthEnd,
  paymentPeriod,
  isSupplierBill,
  supplierBill,
  supplierPaid,
} from "./finance";
import { businessDay, happenedOn, purchasePeriod } from "./dates";
import { HIDDEN_CHARGE, hideSalaryNames, horseAccount, endOfMonth, planPayment, accountRevision, correctionAdvanceLimit, receiptAdvanceNow, cyclesOf, isReceipt, preserveAccountCharges, refreshAccountBalance, cycleDueDate, hasReceipts, ownerCopies, ALL_OWNERS, monthOwnership, ownerPeriodsOf, priorOwnerShares } from "./accounts";
import { careLogHorses, refreshCareLogs } from "./care-log";
import { ACCOUNTING_START_ACTIONS, bookingForNewOwner, ownerItemName, EXPENSE_OWNER_CHOICES, EXPENSE_OWNER_INVALID, EXPENSE_OWNER_NO_PREVIOUS, EXPENSE_PER_HORSE, belongsToOwner, expenseNeedsSplit, EXPENSE_OWNER_TRANSFER_FIXED, expenseHasTransferShare, assignExpenseOwner, ownerOnDate, OWNER_CHOICE_NEEDED, recordHandover, OWNER_TRANSFER_ADMIN, OWNER_TRANSFER_CHOICES, OWNER_TRANSFER_INVALID, OWNER_TRANSFER_REQUIRED, PREVIOUS_OWNER_UNKNOWN, previousOwnerOverpaid, previousOwnerPaymentLimit, ownerTransferNeed, ownerTransferPeriod, expenseReleased, nameOwnersOf, refreshTransferredAccounts, migrateOwnerPeriods, bookingsKeptByPrevious, type OwnerTransferChoice } from "./owner-transfer";
import { ownershipProblem, ownershipVersion } from "./owner-guard";
import { commandContent, RECEIPT_DIFFERENT, savedRef } from "./command-receipt";
import { needs as operateNeeds } from "./operate-needs";
import { keepMonthEdits, monthState, reopenedState, savedMonth } from "./month-state";
import {
  financialActions,
  closePeriods,
  expiredReopened,
  refreshPeriod,
  assertOpenFrom,
  assertOpenPeriod,
  assertCountedToday,
  assertShownMonth,
  inClosedMonth,
  basis as periodBasis,
} from "./periods";
import { boardingTerms, billingStartDay, earliestExit, staysOf, staysUntil } from "./boarding";
import { horseStatementChange, priorBoardingPlan, privateConversionProblem, statementChange, statementSnapshot } from "./prior-boarding";
import { horseFormRevision } from "./horse-revision";
import { addMonths, feeChangeBasis, feeFromProblem, nextBoardingHistory } from "./fee-change";
import { accountingStartProblem } from "./accounting-start-shift";
import { BOARDING_SERVICE_ID, bookingMovesWithHorse, isPrivateHorse, OPEN_BOOKING } from "./services";
import { archivedTwin, itemKey, listedItem, relist, similarItems } from "./inventory";
import { accountingStart } from './accounting-boundary';
import { prepaidExit, applyPrepaidExit, PREPAID_EXIT_CHOICES, PREPAID_EXIT_CHOOSE, PREPAID_EXIT_ADMIN } from "./prepaid-exit";
import { DUE_TIMINGS, BASES, stableSetup, openingBalanceAllowed, openingBalanceDate, type BoardingDueTiming } from "./stable-setup";
import {stockCents} from "./stock-values";
import { purchaseFeedBatch, initializeFeedBatches, batchStockValue, addCountedStock, validateBatchBalance, correctFeedBatch } from './feed-valuation';
import { takeFeedBatches, type FeedBatch, type FeedPortion } from './feed-batches';
import { applyTimingCommand, closeStaleTimingRequests, closeTimingRequests, ownerTimingActions, scheduleTimingChange, timingActions, TIMING_REQUEST } from "./timing-change";
import { applyServiceCommand, changedBookingCharge, chargeHolder, itemShares, markMovedMoney, serviceActions, bookerActions, askedServices, requestedServices, reviewedServices, subscriptionsFromRequest, OWNER_BOOKING_VIA_WHATSAPP, cancelBookingsAfterExit, cancelPendingOnTransfer, FEE_WAIVE_STAFF } from "./service-commands";
import { LAYER_LIMITS, recordPhone, cleanWhatsapp, cleanText, safeName, safePhone } from "./layer-text";
import { amountText } from "./amount-text";
import { changedService, changedServiceText, firstAmountChanged } from "./boarding-offer";
import { STAFF_STATEMENT_ACTIONS, STABLE_DETAIL_FIELDS, SETTINGS_STAFF_FIELDS, fixedItems, fixedItemsChange, staffOwnerBilledProblem, staffPurchaseProblem } from "./staff-rules";
import { can, stopped, stoppedText, why, type SwitchOpener } from "./switches";
export type Role = "admin" | "employee" | "owner" | "viewer" | "visitor";
export type Row = { id: string; [key: string]: any };
export const collections = [
  "users",
  "owners",
  "horses",
  "registrationRequests",
  "mealTypes",
  "inventoryTransactions",
  "expenses",
  "expensePayments",
  "financialReports",
  "financialPeriods",
  "income",
  "activities",
  "settings",
  "services",
  "bookings",
  "bookingSlots",
  "visitorAccounts",
  // إسطبلي (T-091): فترات الملاك السابقين لكل خيل (وثيقة بمعرّف الخيل)، للإدارة والموظف فقط؛ مالك الخيل الجديد لا يقرؤها.
  "ownerPeriods",
] as const;
export type Collection = (typeof collections)[number];
export type State = Record<Collection, Row[]> & { closedMonths?: string[]; openMonths?: string[]; staffMonths?: Row[]; /** أشهر محفوظة عليها مصروف متكرر غير مسدد، بمعرّفاتها وحدها (unpaidSavedMonths). */ unpaidMonths?: string[]; /** إيصالات الأوامر ببصمة محتواها (command-receipt.ts). في الخادم مجموعة لا يقرؤها أحد، ولا تُقرأ هنا. */ commandReceipts?: Row[] };
export type Actor = {
  uid: string;
  role: Role;
  displayName: string;
  disabled?: boolean;
  ownerRecordId?: string;
  photoURL?: string;
  /** مالك الإسطبل (منشئه). النائب admin بلا primary. */
  primary?: boolean;
  /** إسطبلي (D-130): مفاتيحه بوضعها الفعلي، يحمّلها الخادم مع كل أمر. الغائب = الافتراضي (switches.ts). */
  switches?: Readonly<Record<string, boolean>>;
  /** ومن يقدر يفتح كل مفتاح منها، لرسالة الإيقاف. */
  switchOpeners?: Readonly<Record<string, SwitchOpener>>;
  dataReady?: boolean;
  /** Last app tour version this member finished or skipped (stored on their profile). */
  tourVersion?: number;
};
export type Command = {
  clientVersionCode?: number;
  action: string;
  id?: string;
  data?: Record<string, any>;
  requestId: string;
};
export const emptyState = (): State => ({
  users: [],
  owners: [],
  horses: [],
  registrationRequests: [],
  mealTypes: [],
  inventoryTransactions: [],
  expenses: [],
  expensePayments: [],
  financialReports: [],
  financialPeriods: [],
  income: [],
  activities: [],
  settings: [],
  services: [],
  bookings: [],
  bookingSlots: [],
  visitorAccounts: [],
  ownerPeriods: [],
});
export const staff = (a: Actor) => a.role === "admin" || a.role === "employee";
/** حالات طلب التسجيل التي ما زالت مفتوحة (لم تُقبل ولم تُرفض). */
export const OPEN_REQUEST = ["pending", "reviewing", "awaiting_owner_approval"];
/** إسطبلي (الجولة ٣١): الأمر القديم «income.collect» متوقف؛ كل دفعة من «كشف الحساب والدفعات» (income.pay). */
export const INCOME_COLLECT_RETIRED = "طريقة تسجيل الدفعة هذه متوقفة؛ سجّل الدفعة من «كشف الحساب والدفعات» في بطاقة الخيل";
/** إسطبلي (الجولة ٣١، م٩): «رصيد سابق» لمالك الإسطبل ونائبه وحدهما. */
export const OPENING_BALANCE_ADMIN_ONLY = "يسجّل «رصيد سابق» أو يعدّله مالك الإسطبل أو نائبه فقط";
/** إسطبلي (الجولة ٣١، الإصلاح الثالث، د-ح١ / د-م١، حكم المدير): «رصيد سابق» و«الاحتساب من شهر الدخول» لا يجتمعان. حفظ يُبقي رصيدًا
 *  محفوظًا وبداية الاحتساب في شهر الدخول (أو قبل تاريخ الرصيد) يُرفض، ما لم يصفّر الحفظ نفسه الرصيد صراحةً من مالك الإسطبل أو نائبه.
 *  لها مقابل في server-messages.ts (رسالة بقيمة: المبلغ). */
export const openingBlocksStart = (amount: number, employee: boolean) => employee
  ? `على هذا الخيل «رصيد سابق» ${amountText(amount)} ر.س. اطلب من مالك الإسطبل أو نائبه تصفيره أولًا، ثم غيّر بداية الاحتساب.`
  : `على هذا الخيل «رصيد سابق» ${amountText(amount)} ر.س. صفّر الرصيد السابق أولًا، ثم غيّر بداية الاحتساب.`;
/** إسطبلي (الجولة ٣١، متابعة أحكام المدير): «رصيد سابق» مقفل لأن على الخيل دفعات قائمة: الرفض باقٍ، والرسالة لا تطلب التصفير (لا يمكن)
 *  بل إبقاء البداية أو إلغاء الدفعات أولًا. */
export const openingLockedBlocksStart = (amount: number, employee: boolean) => employee
  ? `على هذا الخيل «رصيد سابق» ${amountText(amount)} ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو اطلب من مالك الإسطبل أو نائبه إلغاء الدفعات ثم تصفيره.`
  : `على هذا الخيل «رصيد سابق» ${amountText(amount)} ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو ألغِ الدفعات أولًا ثم صفّر الرصيد السابق.`;
/** إسطبلي (الجولة ٣١، متابعة أحكام المدير، القيد الإضافي المعتمد): بداية احتساب بعد شهر الدخول لكن لا بعد تاريخ «رصيد سابق»: الرصيد
 *  يغطي شهرًا صار محسوبًا (تكرار الدين). رسالة مستقلة تذكر تاريخ الرصيد. */
export const openingBeforeDate = (amount: number, date: string, employee: boolean) =>
  `على هذا الخيل «رصيد سابق حتى ${date}» ${amountText(amount)} ر.س. اختر بداية احتساب بعد هذا التاريخ، أو ${employee ? "اطلب من مالك الإسطبل أو نائبه تصفيره أولًا" : "صفّر الرصيد السابق أولًا"}.`;
/** إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير A): «الموظف يسجل، والتصحيح والإلغاء للمدير ونائبه». تعديل خيل قائم يغيّر، لأي مالك،
 *  مجموع ما حلّ موعده (زيادةً أو نقصًا أو نقلًا بين مالكين) لمالك الإسطبل ونائبه وحدهما. المبلغ أكبر فرق مطلق لمالك (horseStatementChange، بندًا ببند منذ الإصلاح العاشر).
 *  حلّ محل «هذا التعديل يُزيل مبلغًا حلّ موعده» (الإصلاح الثالث، النقص وحده). */
// إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-١): المقياس صار كل بنود الكشف (حلّ موعدها أو لم يحل)، فتغيّر النص: «مبلغًا مسجّلًا في كشف الحساب».
export const employeeChangesDue = (amount: number) =>
  `هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (${amountText(amount)} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
/** إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير D / Cx٣-٣): الإنشاء لا يستبدل خيلًا قائمًا. */
/** إسطبلي (D-108): رسائل التوزيع اليدوي للدفعة. */
export const PAYMENT_ITEMS_INVALID = "اختر بنودًا عليها متبقٍ من كشف هذا الخيل لتوزيع الدفعة عليها";
export const PAYMENT_ITEMS_EXCEEDED = "المبلغ يتجاوز متبقي البنود المحددة";
/** إسطبلي (D-011): فتح الشهر المقفل للتعديل وإقفاله. */
export const MONTH_EDIT_ADMIN = "تعديل الشهر المقفل لمالك الإسطبل أو نائبه";
export const MONTH_NOT_CLOSED = "الشهر غير مقفل";
export const MONTH_NOT_REOPENED = "الشهر غير مفتوح للتعديل";
export const EXPENSE_KEEPS_KIND = "لهذا المصروف أشهر محفوظة، فلا يتغير تكراره ولا كونه راتبًا. احذف هذا المصروف وسجّل مصروفًا جديدًا.";
export const EXPENSE_START_PAID = "سُجّل سداد لهذا المصروف في شهر تتغير تكلفته بهذا التاريخ. ألغِ السداد أولًا، ثم غيّر بداية الاحتساب.";
export const MONTHLY_SCHEDULER = "monthly-scheduler";
/** إسطبلي (G-02): الإقفال التلقائي لشهر مفتوح للتعديل لا يسبق نهاية مهلته. */
export const MONTH_AUTO_RECLOSE_EARLY = "لم تنتهِ مهلة تعديل هذا الشهر بعد";
/** تقرير انحفظ قبل ما ينتهي شهره (نسخة مؤقتة يستبدلها الإقفال التلقائي). */
export const reportIsInterim = (r: Record<string, any>, month: string) => {
  if (r.interim) return true;
  // وثيقة Firestore الخام تحفظ وقت الحفظ Timestamp (seconds أو _seconds)، والحالة المقروءة نص ISO.
  const at = r.createdAt, seconds = typeof at === "object" && at ? Number(at.seconds ?? at._seconds) : NaN;
  const day = businessDay(Number.isFinite(seconds) ? new Date(seconds * 1000).toISOString() : at);
  return !!day && day.slice(0, 7) <= month;
};
/** أرقام الشهر في سجل التعديل كما يكتبها التقرير (`movement`): الإيرادات ومنها الزوار وما على المالك، والتكاليف، والدفعات المستلمة. إسطبلي (مراجعة المحاسب، 4): كانت من
 *  الملخص وحده، فحضور زائرة بـ200 يُسجَّل «لم يتغير أي مبلغ». */
export const monthFigures = (f: Record<string, any> | undefined, movement: Record<string, any> = f?.movement || {}) => f ? { revenue: Number(movement.revenue ?? f.revenue ?? 0), total: Number(movement.cost ?? f.total ?? 0),
  collected: money(Number(f.collected || 0) + Number(movement.visitorCash || 0)), outstanding: Number(f.outstanding || 0), stockValue: f.stockValue ?? null } : null;
/** إسطبلي (D-125): رسائل تاريخ رجوع الخيل. */
export const RETURN_DATE_REQUIRED = "حدد تاريخ رجوع الخيل إلى الإسطبل";
export const RETURN_DATE_RANGE = "تاريخ الرجوع يجب أن يكون بين تاريخ الخروج واليوم";
/** إسطبلي (D-139): أسباب خروج الخيل بترتيبها في القائمة («وخلي وفاه اخر شئ قبل سبب اخر»). القيم محفوظة في السجل، فلا تتغير. الواجهة تقرأ القائمة نفسها. */
export const EXIT_REASONS = ["customer_request", "sale", "transfer", "death", "other"] as const;
export const EXIT_BEFORE_RETURN = "رجع الخيل إلى الإسطبل بعد هذا التاريخ. اختر تاريخ خروج في يوم رجوعه أو بعده";
/** إسطبلي (D-139): شراء آجل: مستحق للمورد حتى يُسجَّل سداده (expense.pay). */
export const PURCHASE_SUPPLIER_REQUIRED = "اكتب اسم المورد؛ المبلغ مستحق له حتى تسجّل سداده";
export const PURCHASE_BELOW_PAID = "المبلغ الصحيح أقل من المسدد للمورد؛ ألغِ السداد أولًا ثم صحّح الشراء";
export const PURCHASE_FROM_STOCK = "هذا شراء مخزون؛ يُصحَّح من «مشتريات المخزون»";
export const HORSE_FORM_SAVED = "حُفظ هذا الخيل في محاولة سابقة؛ أغلق النموذج وراجع قائمة الخيل قبل أي تعديل";
export const HORSE_ID_EXISTS = "يوجد خيل بهذا المعرّف؛ افتح الخيل وعدّله بدل إضافته من جديد";
/** إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٦): معرّف عملية يساوي معرّف وثيقة قائمة (الرسالة القائمة actionIdAlreadyUsed). */
export const REQUEST_ID_IN_USE = "معرف عملية مستخدم";
/** إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير E / Cx٣-٤): نموذج قديم لا يكتب فوق تعديل أحدث. */
export const HORSE_CHANGED_SINCE_OPENED = "تغيّرت بيانات هذا الخيل بعد فتح النموذج. أغلق النموذج وافتحه من جديد ثم عدّل.";
/** إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٢ / Cx٥-٣): تصحيح قرار خدمة مسجل يغيّر مبلغًا مسجلًا: لمالك الإسطبل ونائبه. */
export const serviceCorrectionChangesAmount = (amount: number) =>
  `تصحيح هذه الخدمة يغيّر مبلغًا مسجّلًا (${amountText(amount)} ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.`;
/** إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١ / Cx٥-٢): تغيير مالك خيل له بنود في كشفه تصحيح. */
export const HORSE_OWNER_LOCKED_STAFF = "تغيير مالك خيل له بنود في كشف الحساب أو حجز برسوم لمالك الإسطبل أو نائبه.";
/** هل للخيل أي بند في كشف حسابه (مسدد، أو حلّ موعده، أو لم يحل): إيواء، وخدمة، ومصروفات على المالك، و«رصيد سابق».
 *  إسطبلي (الجولة ٣١، الإصلاح الثامن، الحكم ١): يقرأ كل بند مسجل على الخيل أيًّا كان تاريخه: الكشف حتى ما بعد آخر تاريخ مسجل
 *  (مصروف على المالك، وخدمة مسجلة، و«رصيد سابق»)، لا حتى نهاية الشهر وحده. كان: مصروف 5 يناير يفلت في 10 ديسمبر. */
export function horseHasStatementItems(s: State, h: Row, today: string) {
  return horseAccount(s, h, today, statementHorizon(s, h, today), ALL_OWNERS).items.length > 0;
}
/** إسطبلي (الجولة ٣١، الإصلاح التاسع، حكم المدير على البند ٥ من الإصلاح الثامن): كشف الخيل كله يتبع الخيل إلى مالكه الحالي، فرسوم حجز
 *  مؤكد تقع عند الحضور على من يملك الخيل حينها. لذلك قفل المالك للموظف يعدّ أيضًا حجزًا مؤكدًا برسوم (> 0) على الخيل. لا يُعدّ: الملغي،
 *  والطلب الذي لم يُؤكد، والحجز بلا رسوم، والحجز الذي سُجّل حضوره (رسومه بند في الكشف، يعدّه horseHasStatementItems). */
// إسطبلي (الجولة ٣١، الإصلاح العاشر، د٧-ع١): والطلب المعلّق برسوم أيضًا (OPEN_BOOKING)؛ كان المؤكد وحده، فيغيّر الموظف المالك والطلب معلّق.
export const horseHasFeeBooking = (s: State, h: Row) => ((s as Partial<State>).bookings || []).some((b) =>
  b.who === "owner" && b.horseId === h.id && OPEN_BOOKING.includes(b.status) && Math.round(Number(b.price || 0) * 100) > 0);
/** إسطبلي (الجولة ٣١، الإصلاح التاسع): شرط قفل المالك للموظف، دالة واحدة للخادم (horse.save) ونموذج الخيل (horseOwnerLock). */
export const horseOwnerLockedForStaff = (s: State, h: Row, today: string) => horseHasStatementItems(s, h, today) || horseHasFeeBooking(s, h);
/** إسطبلي (الجولة ٣١، الإصلاح الثامن): آخر يوم يقرؤه كشف الخيل كاملًا (كل بند مسجّل، حلّ موعده أو لم يحل): نهاية هذا الشهر، أو نهاية الشهر
 *  الذي يلي آخر بند مسجّل بتاريخ بعده. يستعمله قفل المالك (horseHasStatementItems) وقاعدة الموظف (statementSnapshot، للبنود المسجلة). */
export function statementHorizon(s: State, h: Row, today: string) {
  const dates = [today,
    // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٦): مصروف على المالك وحده (ما يدخل كشفه)؛ كان كل مصروف يذكر الخيل، ومنه ما على الإسطبل.
    ...s.expenses.filter((e) => Number(e.allocations?.[h.id] || 0) > 0).map((e) => String(e.incurredAt || e.createdAt || "").slice(0, 10)),
    ...((h.accountExtras || []) as Row[]).map((x) => String(x.incurredAt || x.dueDate || "").slice(0, 10)),
    ...((h.serviceCharges || []) as Row[]).map((c) => String(c.date || "").slice(0, 10)),
    String(h.openingBalance?.dueDate || "").slice(0, 10)].filter((x) => /^\d{4}-\d{2}-\d{2}$/.test(x)).sort();
  // بنود بتاريخ بعد هذا الشهر تُقرأ حتى نهاية الشهر الذي يلي آخرها (موعد بند «أول كل شهر» قد يقع أول الشهر التالي)؛ وبلا ذلك حتى نهاية الشهر.
  const latest = dates[dates.length - 1];
  return latest.slice(0, 7) > today.slice(0, 7) ? endOfMonth(nextMonth(latest)) : endOfMonth(today);
}
/** «أقرب استحقاق» في بطاقة الخيل: أول موعد لبند متبقٍ على مالكه الحالي (إيواء أو خدمة أو مصروف أو «رصيد سابق»)، وإلا موعد دورة الإيواء القادمة. */
export function earliestDue(s: State, h: Row, today: string) {
  const open = horseAccount(s, h, today, statementHorizon(s, h, today)).items.filter((x) => x.remaining > 0).map((x) => x.dueDate).sort()[0];
  return open || (h.dueDate ? cycleDueDate(h, h.dueDate) : "");
}
/** إسطبلي (الجولة ٣١، الإصلاح الخامس، حكم المدير ٨ / Cx٤-١): «الموظف يسجل، والتصحيح والإلغاء للمدير ونائبه» في المصروفات. */
/** إسطبلي (العطل 8، D-032). */
export const EXPENSE_AMOUNT_STAFF = "تعديل مبلغ مصروف مسجّل أو شهره أو تكراره لمالك الإسطبل أو نائبه.";
export const EXPENSE_OWNER_BILLED_STAFF = "تعديل بند «مصروفات على المالك» أو تغيير من يتحمل المصروف بعد تسجيله لمالك الإسطبل أو نائبه.";
export const EXPENSE_HAS_PAYMENTS = "المصروف مرتبط بسجلات سداد ولا يمكن حذفه";
export const EXPENSE_IN_CLOSED_MONTH = "المصروف محسوب في شهر مقفل ولا يمكن إلغاؤه";
/** إسطبلي (D-132): سبب منع حذف مصروف له سجلات سداد، أو "" (الخادم، وزر «إلغاء المصروف»). يُلغى إن أُلغي سداده كله ولم يدخل تقرير شهر مقفل، بقواعد التقرير نفسها (expensePlan): خطة علف مستبعدة منه لا تمنع. المتكرر قد يكون في أكثر من شهر. */
export function expenseCancelProblem(s: State, e: Row) {
  const payments = s.expensePayments.filter((p) => p.expenseId === e.id);
  if (!payments.length) return "";
  if (payments.some((p) => p.status !== "void")) return EXPENSE_HAS_PAYMENTS;
  return s.financialPeriods.some((p) => p.closed && expensePlan(s, e, String(p.id)) > 0) ? EXPENSE_IN_CLOSED_MONTH : "";
}
/** إسطبلي (D-141): مصروف متكرر دخل شهرًا محفوظًا: لا يتغير تكراره ولا كونه راتبًا، فلا يصير للسجل الواحد تعريفان. شرط expense.save، وقفل الخانتين في النموذج. */
export const expenseHasSavedMonth = (s: Pick<State, "financialPeriods">, id: string) => s.financialPeriods.some((p) => savedMonth(p) && ((p.basis?.expenses || []) as Row[]).some((x) => x.id === id && x.frequency !== "once"));
/** سداد المصروف القائم في أشهر تتبع تعريفه الحالي أو المفتوح للتعديل. شهر مقفل أو اختير مبلغه وحده لا يتغير بتغيير البداية. */
const paidOpenMonths = (s: State, id: string) => [...new Set(s.expensePayments.filter((p) => p.expenseId === id && p.status !== "void").map((p) => String(p.period)))].flatMap((month) => {
  const p = s.financialPeriods.find((x) => x.id === month && savedMonth(x)), saved = ((p?.basis?.expenses || []) as Row[]).find((x) => x.id === id);
  return p?.closed || saved?.monthOnly ? [] : [{ month, saved }];
});
/** بداية احتساب تغيّر تكلفة شهر عليه سداد؟ يُخفى زرها إن كان على المصروف سداد في شهر مفتوح: أي تاريخ بعده يغيّره. */
export const expenseStartLocked = (s: State, e: Row) => paidOpenMonths(s, e.id).length > 0;
/** إسطبلي (T-132 ب): على المصروف دفعة مسجّلة من المالك (ولو أُلغيت): لا يُعدَّل ولا يُحذف. شرط expense.save وexpense.delete، وشرط الزرين. */
export const expenseHasReceipt = (e: Row) => !!e.collectedHorseIds?.length || !!e.lockedForReceipts;
/** بند «مصروفات على المالك» كما يعرضه نموذج المصروف: تعريف الحساب نفسه (T-132 ب). */
export { ownerExpense as ownerBilledExpense } from "./estimates";
/** إسطبلي (العطل 68، D-131): صُرف من الصنف بلا سعر. */
export const MEAL_USE_UNPRICED = "صُرف من هذا الصنف بلا سعر، فلا يُحذف قبل تحديد سعر ما صُرف. يحدده مالك الإسطبل أو نائبه من صفحة الصنف.";
export const ITEM_ARCHIVED = "حُذف هذا الصنف. سجّله من جديد باسمه، أو سجّل شراءه، قبل إضافة كمية إليه.";
export const ITEM_NAME_ARCHIVED = "هذا اسم صنف محذوف له مشتريات سابقة. لاستعماله، أضفه صنفًا جديدًا بالاسم والوحدة نفسيهما.";
export const STOCK_USE_PRICED = "لا يوجد صرف بلا سعر من هذا الصنف. راجع آخر تحديث";
/** «تأكيد المتوفر» أو إضافة كمية لصنف لم يُشترَ بعد: السعر المكتوب (أو «بدون تكلفة») يُحفظ معها، فما يُصرف منها له قيمة. كانت الكمية تُضاف بلا سعر ولا
 *  سؤال فيختفي صافي الشهر بعد أول صرف. طلب بلا هذا الحقل (نسخة أقدم): كما كان. وما كان في المخزن بلا سعر يعتمده مالك الإسطبل أو نائبه وحدهما (P-055). */
function startPricedStock(s: State, meal: Row, d: Record<string, any>, a: Actor, now: string) {
  if (meal.feedBatches || Number(meal.pricePerUnit) > 0 || !["price", "none"].includes(d.costMode)) return;
  initializeFeedBatches(meal, now, s.inventoryTransactions);
  if (d.costMode !== "price") return;
  const unit = num(d.unitPrice, "سعر الوحدة", 0.01);
  if (can(a, "stockValue")) for (const b of (meal.feedBatches as FeedBatch[]).filter((x) => x.unvalued && x.remaining > 0)) {
    const value = Math.round(b.remaining * unit * 100);
    b.valueCents += value; b.remainingCents += value; delete b.unvalued;
  }
  meal.pricePerUnit = unit;
}
/** إسطبلي (الجولة ٣١، الإصلاح الثالث، د-م٢): تجهيز الفترات الذي يسبق كل أمر مالي (الخدمات المجدولة المستحقة، وإقفال الأشهر المنقضية).
 *  دالة واحدة يستعملها الخادم قبل الأمر، ومعاينة النموذج على نسخة من حالته، فتجري المعاينة والحفظ على الحالة نفسها. */
export function prepareFinancialCommand(s: State, now: string) {
  recordDueServices(s, now);
  closePeriods(s, businessDay(now));
  return s;
}
/** إسطبلي (الجولة ٣١، م١٣، حكم المدير): تصحيح تاريخ الدخول بعد أول دفعة يُقبل فقط إن بقي الكشف كما هو. */
export const ENTRY_DATE_PAID_MONTH = "تصحيح تاريخ الدخول يغيّر رسوم شهر عليه دفعة مسجلة؛ رسوم الأشهر المدفوعة لا تتغير";
export function ensure(value: unknown, message: string): asserts value {
  if (!value) throw new Error(message);
}
const text = (v: unknown, max = 500) =>
  String(v ?? "")
    .trim()
    .slice(0, max);
const required = (v: unknown, label: string) => {
  const s = text(v);
  ensure(s, `أكمل ${label}`);
  return s;
};
// إسطبلي: صورة الخيل صورة مرفوعة من التطبيق (data:) فقط؛ رابط خارجي كان يجعل متصفح كل من يرى الخيل يطلب
// مضيفاً غريباً (تتبع وعنوان IP). رابط قديم محفوظ يبقى كما هو ما لم يُغيَّر.
export function horsePhoto(value: unknown, old?: unknown) {
  const image = String(value || "").trim();
  if (image && image === String(old || "").trim() && /^https:\/\/[^\s]+$/.test(image)) return image;
  ensure(
    image.length <= 260000 &&
      (!image ||
        /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(image)),
    "صورة الخيل غير صالحة أو حجمها كبير",
  );
  return image;
}
const num = (v: unknown, label: string, min = 0) => {
  const n = Number(v);
  ensure(
    v !== "" &&
      v !== null &&
      v !== undefined &&
      Number.isFinite(n) &&
      n >= min &&
      n <= 1e9,
    `قيمة ${label} غير صحيحة`,
  );
  return n;
};
export const money = (n: number) =>
  Math.round((n + Number.EPSILON) * 100) / 100;
export function date(value: unknown) {
  const s = String(value ?? "");
  // إسطبلي: تاريخ مستحيل مثل الشهر ١٣ كان يُسقط الأمر بخطأ داخلي (RangeError) بدل هذه الرسالة.
  const t = /^\d{4}-\d{2}-\d{2}$/.test(s) ? Date.parse(s + "T12:00:00Z") : NaN;
  ensure(Number.isFinite(t) && new Date(t).toISOString().slice(0, 10) === s, "التاريخ غير صحيح");
  return s;
}
/** إسطبلي (الجولة ٢٦): شهر بداية الاحتساب في عرض الإيواء: فارغ = شهر الدخول، وإلا شهر لا يسبق الشهر الحالي. */
export function reviewBillingStart(value: unknown, today: string) {
  if (value === undefined || value === null || value === "") return "";
  ensure(typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value), "حدد شهر بداية احتساب رسوم الإيواء");
  ensure(value >= today.slice(0, 7), "بداية احتساب رسوم الإيواء لا تسبق شهر دخول الخيل");
  return value;
}
/** إسطبلي (C-21، P-087): رقم نسخة عرض الإيواء: 1 كما أُرسل أول مرة، ويزيد مع كل تعديل. ما عرضته الشاشة يُرسل معها، فلا يُقبل عرض تغيّر بعد فتحه ولا يُكتب فوق تعديل غيره. */
export const offerVersion = (r: Row) => Number(r.offerVersion || 1);
/** إسطبلي (الجولة ٢٧): موعد الاستحقاق الذي يثبّته العرض: ما في الطلب، أو موعد الإسطبل الثابت لطلب قديم بلا موعد.
 * وطلب قديم بلا موعد في إسطبل صار «يختاره مالك الخيل»: يحدد مالك الإسطبل الموعد في العرض صراحة (إصلاح البند ٥)، ولا يُفترض «آخر كل شهر» بصمت. */
export function reviewTiming(r: Row, s: State, chosen?: unknown, offer = true): "start" | "end" | "" {
  if (["start", "end"].includes(r.paymentTiming)) return r.paymentTiming;
  const timing = stableSetup(s).dueTiming;
  if (timing === "owner_choice" && offer) {
    ensure(chosen === "start" || chosen === "end", "اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر");
    return chosen;
  }
  return timing === "start" || timing === "end" ? timing : "";
}
/** أول دورة للخيل المقبول: يوم الدخول، أو أول الشهر الذي حدده العرض إن كان بعد شهر الدخول. */
export function acceptedBillingStart(month: unknown, today: string) {
  return typeof month === "string" && /^\d{4}-\d{2}$/.test(month) && month > today.slice(0, 7) ? month + "-01" : today;
}
export function nextMonth(value: string) {
  date(value);
  const [y, m, d] = value.split("-").map(Number);
  const last = new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m, Math.min(d, last))).toISOString().slice(0, 10);
}
/** إسطبلي (الجولة ٣١، الإصلاح الثامن): المجموعة التي ينشئ فيها الأمر وثيقة بمعرّف العملية (جدول «أوامر الإنشاء» في التقرير).
 *  الحفظ بمعرّف (`c.id`) تعديل لا إنشاء. والمعرّفات المشتقة (`_purchase` وغيرها) محروسة في أوامرها، والبنود المتداخلة ليست وثائق. */
/** إسطبلي (الجولة ٣٢، A-18): «من دفع» مصروف الخيل، ورسائله. */
export const EXPENSE_PAID_BY = ["stable", "unpaid", "owner_direct"];
export const EXPENSE_PAID_BY_CHOOSE = "حدد من دفع المصروف";
export const EXPENSE_PAID_BY_SCOPE = "تحديد من دفع المصروف متاح لمصروف تشغيل لمرة واحدة على خيل محددة";
/** إسطبلي (العطل 43، D-131): مصروف بلا مبلغ لا يُحفظ؛ يُستثنى ما دفعه المالك مباشرة (يُسجَّل للعلم بتكلفة صفر)، وسجل قديم مبلغه صفر. */
export const EXPENSE_COST_REQUIRED = "أدخل مبلغ المصروف، ويكون أكبر من صفر";
export const EXPENSE_OWNER_DIRECT_COST = "دفع المالك هذا المصروف مباشرة، فلا تُسجَّل له تكلفة على الإسطبل؛ اجعل التكلفة صفرًا";
const CREATE_COLLECTION: Record<string, Collection> = {
  "horse.save": "horses", "expense.save": "expenses", "owner.save": "owners", "meal.save": "mealTypes", "service.save": "services",
  "request.create": "registrationRequests", "service.add.request": "registrationRequests", "timing.change.request": "registrationRequests",
  "booking.create": "bookings", "income.pay": "income", "expense.pay": "expensePayments",
  "stock.purchase": "inventoryTransactions", "stock.move": "inventoryTransactions", "stock.reconcile": "inventoryTransactions",
  "stock.value": "inventoryTransactions",
};
const SAVE_ACTIONS = new Set(["horse.save", "expense.save", "owner.save", "meal.save", "service.save"]);
export function createdCollection(c: Pick<Command, "action" | "id">): Collection | undefined {
  if (SAVE_ACTIONS.has(c.action) && c.id) return undefined;
  return CREATE_COLLECTION[c.action];
}
/** إسطبلي (D-138، 1): تصحيح دفعة أو إلغاؤها، ولها تسوية من تصحيح سابق كان شهرها مقفلًا وقته. للتسوية طرفان: عكس الدفعة القديمة (`reversalAt`)، والمصححة مسجلة يوم التصحيح
 *  (`cashRecognitionAt`). ما كان منهما في شهر مفتوح يعود إلى شهر الدفعة إن كان مفتوحًا، ويبقى أثره. ويعيد هل بقي منها شيء في شهر مقفل: فيبقى الشهر كما أُقفل، والفرق
 *  في الشهر الحالي. كانت 1,000 ثم 700 ثم 900 تصير 1,900 في شهرها. */
function foldReceipts(s: State, r: Row, now: string) {
  const shut = (at: unknown) => s.financialPeriods.some((p) => p.closed && p.id === businessDay(at).slice(0, 7)), root = r.correctionRootId || r.id;
  let kept = !!r.cashRecognitionAt && shut(r.cashRecognitionAt);
  const fold = (x: Row, side: "reversalAt" | "cashRecognitionAt") => { x.settlementCancelled = { ...x.settlementCancelled, [side]: x[side], at: now }; delete x[side]; };
  for (const x of s.income) {
    if (x.id === r.id || (x.correctionRootId || x.id) !== root) continue;
    if (x.cashRecognitionAt && shut(x.cashRecognitionAt)) kept = true;
    else if (x.cashRecognitionAt && !shut(x.collectedAt)) fold(x, "cashRecognitionAt");
    if (!x.reversalAt) continue;
    if (shut(x.reversalAt) || shut(x.cashRecognitionAt || x.collectedAt)) kept = true;
    else fold(x, "reversalAt");
  }
  return kept;
}
/** رجوع خيل مؤرشف يوم `day`: إقامة جديدة، ومواعيد خدماته المجدولة منذه. للأمر نفسه، ولقياس أثره على نسخة قبل الحفظ (حارس الموظف، ونموذج الاستعادة). */
export function restoreHorse(s: State, h: Row, day: string, now: string) {
  const stays = h.stayPeriods?.length ? h.stayPeriods : [{ ...staysOf(h)[0], exitDate: businessDay(h.exitDate) }];
  // سبب الخروج السابق يبقى مع فترته.
  if (stays.length && h.exitReason) stays[stays.length - 1] = { ...stays[stays.length - 1], exitReason: h.exitReason, ...(h.exitNote ? { exitNote: h.exitNote } : {}) };
  Object.assign(h, { stayPeriods: [...stays, { entryDate: day }], status: h.previousStatus || "boarding", exitDate: null, exitReason: null, exitNote: "", updatedAt: now });
  // إسطبلي (الجولة ٢٦، ح-4): الحالة السابقة تخص الأرشيف فقط؛ بقاؤها بعد الاستعادة كان يستبعد الخيل من الرئيسية والسداد.
  delete h.previousStatus;
  returnSessions(s, h, day, now);
}
/** خروج خيل أو رجوعه يغيّر مطالبة شهر اعتُرف به في شهر بعده («أشهر سابقة»): تتبعه خطته كحفظ الخيل (مراجعة المحاسب، 2). */
function keepPriorBoarding(s: State, was: Row, h: Row, today: string) {
  if (!h.priorBoarding?.length) return;
  const plan = priorBoardingPlan(s, was, h, today);
  ensure(!plan.problem, plan.problem);
  if (plan.entries.length) h.priorBoarding = plan.entries; else delete h.priorBoarding;
}
function find(s: State, c: Collection, id?: string) {
  const r = s[c].find((x) => x.id === id);
  ensure(r, "السجل غير موجود");
  return r;
}
/** سجل مالك: من نموذجه (owner.save)، أو مع الخيل في الأمر نفسه (horse.save). */
function saveOwner(s: State, id: string, d: Row | Record<string, any>, old: Row | null, now: string) {
  const email = text(d.email, 200).toLowerCase();
  ensure(!email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email), "البريد غير صحيح");
  put(s, "owners", { ...old, id, displayName: required(d.displayName, "اسم المالك").slice(0, 100), phoneNumber: recordPhone(d.phoneNumber, old?.phoneNumber), email,
    notes: text(d.notes), createdAt: old?.createdAt ?? now, updatedAt: now });
}
function put(s: State, c: Collection, row: Row) {
  const n = s[c].findIndex((x) => x.id === row.id);
  if (n < 0) s[c].push(row);
  else s[c][n] = row;
}
export function shares(cost: number, ids: string[]) {
  const cents = Math.round(cost * 100),
    base = Math.floor(cents / ids.length);
  return Object.fromEntries(
    ids.map((id, i) => [id, (base + (i < cents % ids.length ? 1 : 0)) / 100]),
  );
}
export function bill(s: State, h: Row) {
  const extras = s.expenses.filter(
    (e) =>
      e.frequency === "once" &&
      e.allocations &&
      e.allocations[h.id] !== undefined &&
      !e.collectedHorseIds?.includes(h.id),
  );
  return {
    extras,
    // إسطبلي (مراجعة الجولة ٣٠، ن-2): رسوم شهر الدورة السارية من سجل الرسوم، لا آخر رسوم متفق عليها (قد تسري من شهر قادم، ق-3).
    fee: cycleFee(h),
    amount: money(
      cycleFee(h) +
        extras.reduce((n, e) => n + e.allocations[h.id], 0),
    ),
  };
}
const cycleFee = (h: Row) => Number(boardingTerms(h, businessDay(h.dueDate).slice(0, 7)).fee || 0);
// حصة الخيل وحدها تُقرأ من ملفه؛ وثائق المصروفات محجوبة عن المالك.
function syncOwnerCharge(s: State, expenseId: string) {
  const expense = s.expenses.find(e => e.id === expenseId);
  for (const h of s.horses) {
    const extras: Row[] = h.accountExtras || [], others = extras.filter(x => x.expenseId !== expenseId);
    if (expense?.allocations?.[h.id] || others.length < extras.length) h.accountExtras = ownerCopies(s, { ...h, accountExtras: others });
  }
}
export function employeeLedger(s: State) {
  const expenses = s.expenses.filter(e => cashCategory(e) !== "salary");
  const visible = new Set(expenses.map(e => e.id));
  const expensePayments = s.expensePayments.filter(p => visible.has(p.expenseId) && p.cashCategory !== "salary" && cashCategory(p) !== "salary");
  // A one-off charge billed to a horse remains collectible even when its source is private.
  // Project only the liability, never the payroll definition or its disbursements.
  const charges = s.expenses.filter(e => !visible.has(e.id) && e.frequency === "once" && Object.keys(e.allocations || {}).length).map(e => ({
    id:e.id, name:HIDDEN_CHARGE, accountChargeOnly:true, frequency:"once",
    allocations:e.allocations, incurredAt:e.incurredAt || e.createdAt, ...(e.originalDate ? {originalDate:e.originalDate} : {}), collectedHorseIds:e.collectedHorseIds || [],
  }));
  return { expenses:[...expenses,...charges], expensePayments, income: hideSalaryNames(s.income, s.expenses) };
}
/** شهر محفوظ واحد كما يصل للموظف (T-132 ب، D-134): اللقطة التي حُسب منها، فتعطيه الدوال نفسها رقم مالك الإسطبل. بلا رواتب ولا ملخص ولا صافي ولا سجل
 *  تعديل (P-047، P-048)، ومصروف راتب محمّل على خيل يبقى مبلغه بلا اسمه. سجل خدمات الخيل ليس فيها، ويصل مع الخيل نفسه (withServiceRecords، D-140).
 *  `payments`: سداد مصروفاته من السجل الحي، ولو حُذف المصروف بعد إقفاله (P-046). شهر غير محفوظ أو بلا لقطة: null. */
export function employeeMonth(p: Row | undefined, payments: Row[] = []): Row | null {
  const basis = p && savedMonth(p) ? p.basis as Record<string, any> | undefined : undefined;
  if (!p || !basis?.horses || !basis.expenses || !basis.mealTypes) return null;
  const { expenses } = employeeLedger({ ...emptyState(), expenses: basis.expenses }), allowed = new Set(expenses.filter((e) => !(e as Row).accountChargeOnly).map((e) => String(e.id)));
  return { id: String(p.id), closed: p.closed === true, reopened: p.closed !== true,
    payments: payments.filter((x) => allowed.has(String(x.expenseId)) && paymentPeriod(x) === String(p.id) && x.cashCategory !== "salary" && cashCategory(x) !== "salary"),
    basis: { ...(basis.accountingStart === undefined ? {} : { accountingStart: basis.accountingStart }), horses: hideSalaryNames(basis.horses, basis.expenses), mealTypes: basis.mealTypes,
      income: hideSalaryNames(basis.income || [], basis.expenses), expenses } };
}
export function visibleState({ commandReceipts: _own, ...s }: State, a: Actor): State {
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، B): الموظف يعرف أي الأشهر مقفلة (المعرّفات وحدها، بلا أي رقم من التقارير)، لتطابق معاينة
  // «أشهر سابقة» عند تسجيل خيل جديد ما يحفظه الخادم. على الخادم تُشتق من الفترات، وفي التطبيق تصل من كشف التشغيل (ensureProfile).
  if (a.role === "employee") return { ...s, ...employeeLedger(s), financialPeriods: [], financialReports: [], users: s.users.filter(u => !u.disabled),
    closedMonths: s.financialPeriods.length ? s.financialPeriods.filter((p) => p.closed).map((p) => String(p.id)).sort() : s.closedMonths || [],
    // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٣): والأشهر المفتوحة (المعرّفات وحدها)، ليقفل تجهيز المعاينة ما انقضى منها كما يقفله الخادم.
    openMonths: s.financialPeriods.length ? s.financialPeriods.filter((p) => !p.closed).map((p) => String(p.id)).sort() : s.openMonths || [],
    // إسطبلي (T-132 ب): والأشهر المحفوظة بلا رواتب ولا ملخص. في التطبيق يصل ما يُعرض منها من الخادم (employeeMonth).
    staffMonths: s.financialPeriods.length ? s.financialPeriods.map((p) => employeeMonth(p, s.expensePayments) || { id: String(p.id) }) : s.staffMonths || [] };
  if (staff(a))
    return {
      ...s,
      users: a.role === "admin" ? s.users : s.users.filter((u) => !u.disabled),
    };
  const services = (s.services || []).filter((x) => x.active !== false);
  const bookingSlots = s.bookingSlots || [];
  // إسطبلي: حجوزات العضو كزائر وحساب الزائر الخاص به يتبعان حسابه هو مهما صارت صفته
  // (زائر قُبل طلب إيوائه فصار مالكاً يبقى يرى زياراته السابقة ورصيدها). حجوزات غيره لا تظهر أبداً.
  const ownVisit = (b: Row) => b.who === "visitor" && b.visitorId === a.uid;
  const visitorAccounts = (s.visitorAccounts || []).filter((x) => x.visitorId === a.uid);
  if (a.role === "visitor")
    return {
      ...emptyState(),
      users: s.users.filter((u) => u.id === a.uid),
      settings: s.settings,
      services: services.filter((x) => x.kind === "booking"),
      bookingSlots,
      bookings: (s.bookings || []).filter(ownVisit),
      // إسطبلي: الزائر يتابع طلبات إيواء خيله هو فقط.
      registrationRequests: s.registrationRequests.filter((r) => r.ownerId === a.uid),
      visitorAccounts,
    };
  return {
    ...emptyState(),
    services,
    bookingSlots,
    // إسطبلي (الجولة ٣٢، N-09، حكم المدير): حجز الخيل يتبع الخيل لا من أنشأه: يراه مالك الخيل الحالي وحده (في «حجوزاتي» وكشف الحساب).
    // إسطبلي (T-153): الحجز لمن كُتب باسمه (`ownerId`)، كقاعدة القراءة. ما ينتقل مع الخيل يُكتب باسم الجديد في horse.save، وما بقي باسم السابق يراه السابق:
    // جهازه لا يصله الخيل ولا فتراته، فكان الشرط عليهما يُخفي عنه حجوزاته هو.
    bookings: (s.bookings || []).filter((b) => (b.who === "owner" && b.ownerId === (a.ownerRecordId || a.uid)) || ownVisit(b)),
    visitorAccounts,
    users: s.users.filter((u) => u.id === a.uid),
    horses: s.horses.filter((h) => h.ownerId === (a.ownerRecordId || a.uid)),
    registrationRequests: s.registrationRequests.filter(
      (r) => r.ownerId === (a.ownerRecordId || a.uid),
    ),
    income: s.income.filter((i) => i.ownerId === (a.ownerRecordId || a.uid)),
    activities: s.activities.filter(
      (l) => l.ownerId === (a.ownerRecordId || a.uid),
    ),
    settings: s.settings,
  };
}
/** إسطبلي (D-032، D-130): الرواتب لمن له «الرواتب وصافي الشهر والتقارير». مقفل على الموظف دائمًا. */
const noSalary = (a: Actor, ...records: (Row | Record<string, any> | null | undefined)[]) => ensure(can(a, "financeReports") || records.every((x) => !x || cashCategory(x) !== "salary"), why(a, "financeReports", "الرواتب لمالك الإسطبل فقط"));
/** إسطبلي (D-130): من لا يرى الرواتب تصل جهازه مصروفات كشف التشغيل، فبصمة الكشف تُحسب منها كما حسبها جهازه. */
const ledgerFor = (a: Actor, s: State): State => can(a, "financeReports") ? s : { ...s, ...employeeLedger(s) };
/** إسطبلي: الأوامر المتاحة لغير الإدارة (مالك، مشاهد، زائر). يُفحص في الخادم قبل قراءة أي مجموعة. */
const MEMBER_ACTIONS = ["request.create", "request.accept", "profile.save"];
export function assertActionAllowed(a: Pick<Actor, "role" | "primary" | "switches" | "switchOpeners">, action: string, data?: Record<string, any>) {
  // إسطبلي (D-130): أمر أُوقف بمفتاح يُرفض قبل قراءة أي مجموعة. المتوقف افتراضيًا يُرفض في موضعه برسالته.
  const off = stopped(a, action, data);
  if (off) ensure(false, stoppedText(a, off));
  // إسطبلي (D-127، D-147): صاحب الطلب يسحبه وهو بانتظار المراجعة: مالك الخيل ووكيله، والزائر لطلب إيوائه.
  if (action === "request.withdraw") {
    ensure(!staff(a as Actor), "سحب الطلب لصاحبه؛ يمكنك رفضه من «الطلبات»");
    return;
  }
  if (action === "service.add.request" || action === "service.add.respond") {
    ensure(a.role === "owner" || a.role === "viewer", "هذه العملية متاحة لمالك الخيل ووكيل المالك");
    return;
  }
  // إسطبلي (D-139، P-086): صورة الخيل من مالكه أو وكيله. الإدارة والموظف يغيّرونها من «تعديل» (P-003).
  if (action === "horse.photo") {
    ensure(a.role === "owner" || a.role === "viewer", "هذه العملية متاحة لمالك الخيل ووكيل المالك");
    return;
  }
  // إسطبلي (D-128، P-017): مالك الإسطبل ونائبه، والموظف كذلك.
  if (action === "service.add.review") {
    ensure(staff(a as Actor), "هذه العملية متاحة للإدارة والموظف فقط");
    return;
  }
  // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» يرسله ويلغيه مالك الخيل أو وكيله، ويراجعه مالك الإسطبل ونائبه والموظف (D-128، P-020).
  if (ownerTimingActions.has(action)) {
    ensure(a.role === "owner" || a.role === "viewer", "هذه العملية متاحة لمالك الخيل ووكيل المالك");
    return;
  }
  if (action === "timing.change.review") {
    ensure(staff(a as Actor), "هذه العملية متاحة للإدارة والموظف فقط");
    return;
  }
  // إسطبلي (الجولة ٣٢، C-39، الصف 174): مالك الخيل ووكيله لا ينشئان حجزًا؛ يُرفض قبل قراءة أي مجموعة.
  if (action === "booking.create") ensure(a.role !== "owner" && a.role !== "viewer", OWNER_BOOKING_VIA_WHATSAPP);
  // إسطبلي (الجولة ٣٢، C-01، ثم D-128، P-031): «إلغاء رسوم عدم الحضور» لإدارة الإسطبل والموظف، قبل أي قراءة. إلغاء الموظف يصل مالك الإسطبل ونائبه.
  if (action === "booking.fee.waive") ensure(staff(a as Actor), FEE_WAIVE_STAFF);
  // إسطبلي (الجولة ٢٧): «جهّز إسطبلك» يُرفض للموظف قبل قراءة الإعدادات والدفعات.
  if (a.role === "employee") ensure(!["finance.snapshot","finance.reopen","finance.reclose","finance.setup","expense.salary.settle-history","stable.setup"].includes(action) || (can(a, "stableSetup") && ["finance.setup","stable.setup"].includes(action)), "هذه العملية لمالك الإسطبل فقط");
  if (!MEMBER_ACTIONS.includes(action) && !bookerActions.has(action))
    ensure(staff(a as Actor), "هذه العملية متاحة للإدارة والموظف فقط");
  // إسطبلي (المرحلة ٣): الزائر المنضم من الصفحة العامة يطلب إيواء خيله بنموذج التسجيل نفسه ويوافق على عرضه.
  ensure(a.role !== "visitor" || bookerActions.has(action) || MEMBER_ACTIONS.includes(action),
    "هذه العملية غير متاحة لحساب الزائر");
}
export function applyCommand(
  input: State,
  actor: Actor,
  c: Command,
  now = new Date().toISOString(),
): State {
  ensure(!actor.disabled, "الحساب معطل");
  ensure(typeof c.requestId === "string" && /^[a-zA-Z0-9_-]{6,100}$/.test(c.requestId), "معرف العملية غير صحيح");
  // إسطبلي: الاسم المخزّن في العضوية يُنسخ إلى سجلات يراها غيره؛ نص نظيف دائماً مهما كان المخزّن.
  const a: Actor = { ...actor, displayName: safeName(actor.displayName, "عضو") };
  let s = structuredClone(input);
  for (const name of ["services", "bookings", "bookingSlots", "visitorAccounts"] as const) s[name] ||= [];
  const
    d = c.data ?? {},
    today = businessDay(now);
  let ownerId: string | undefined;
  const revived = c.action === "meal.save" && !c.id ? archivedTwin(s.mealTypes, c.data?.name, c.data?.unit) : undefined;
  const id = c.id || revived?.id || c.requestId;
  // The activity document is also the idempotency receipt, created in the same transaction.
  // إسطبلي (T-157): ومعه بصمة محتواه (index.ts يقارنها من مجموعتها). محتوى آخر بالمعرّف نفسه لا يُكتب ولا يُقال عنه «تم».
  const content = commandContent(c);
  if (s.activities.some((x) => x.id === c.requestId && x.performedBy === a.uid)) {
    const saved = s.commandReceipts?.find((x) => x.id === c.requestId);
    ensure(!saved || saved.content === content, RECEIPT_DIFFERENT);
    return s;
  }
  assertActionAllowed(a, c.action, d);
  // إسطبلي (T-153): داخل المعاملة وقبل أي تعديل.
  const moved = ownershipProblem(s, a, c);
  ensure(!moved, moved);
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٦ / Cx٥-١، مبدأ الحكم D): كل إنشاء بمعرّف العملية (خيل، ومصروف، ومالك، وصنف، وطلب، وحجز،
  // ودفعة، وحركة مخزون…) لا يقع على وثيقة قائمة في أي مجموعة؛ كان `put` يستبدلها (مصروف شراء يصير «بيطري» على المالك، 0 ← 300).
  // والمعرّفات المشتقة (`_purchase` و`_payment` و`_adjustment` و`request_`) محروسة في أوامرها من قبل.
  // إسطبلي (الجولة ٣١، الإصلاح الثامن، Cx٦-٥ وCx٦-٦): الحارس لأوامر الإنشاء وحدها، وفي المجموعة التي يكتب فيها الأمر وحدها؛ فلا يكشف
  // وجود وثيقة في مجموعة أخرى لا يراها العضو (حساب زائر آخر)، ولا يرفض أمرًا لا ينشئ وثيقة (إلغاء دفعة بمعرّف «2026-12»).
  const creates = createdCollection(c);
  if (creates) ensure(!(s[creates] || []).some((x) => x.id === c.requestId), creates === "horses" ? HORSE_ID_EXISTS : REQUEST_ID_IN_USE);
  if (staff(a) && (financialActions.has(c.action) || c.action === "stock.move")) {
    s = consumeScheduledFeeding(s, previousFeedingDay(today), now);
    const changing = c.action === "meal.save" && d.itemKind && s.mealTypes.find(m=>m.id === id);
    if (changing && d.itemKind !== (changing.itemKind || "feed") && changing.autoFeedingFrom <= previousFeedingDay(today))
      ensure(changing.autoFeedingThrough >= previousFeedingDay(today), "لهذا الصنف صرف مجدول لم يُسجَّل بعد. حاول بعد اكتمال تسجيله.");
    ensure(!hasPendingFeeding(s, previousFeedingDay(today)),
      "جارٍ تحديث استهلاك المخزون للفترة السابقة؛ أعد المحاولة بعد اكتمال المزامنة");
  }
  if (financialActions.has(c.action)) prepareFinancialCommand(s, now);
  // إسطبلي (D-011، مراجعة الدفعة): الشهر اللي فتحه مالك الإسطبل أو نائبه للتصحيح يبقى مقفل على الموظف: أوامره تعامله مثل أي شهر مقفل.
  const reopenedForAdmin = new Set(a.role === "employee" ? s.financialPeriods.filter((p) => !p.closed && p.reopened).map((p) => String(p.id)) : []);
  for (const p of s.financialPeriods) if (reopenedForAdmin.has(String(p.id))) p.closed = true;
  const stockMeal=c.action.startsWith("stock.") ? s.mealTypes.find(m=>m.id===(c.action==="stock.purchase.correct" ? s.inventoryTransactions.find(t=>t.id===id)?.mealTypeId : id)) : undefined;
  const beforeStock=stockMeal && stockCents(stockMeal);
  // إسطبلي (D-128): الموظف يوافق على الخدمات ويحدد أسعارها ويوقفها، بلا تغيير مبلغ حلّ موعده أو سُدّد منه شيء في كشف الخيل.
  const guardedHorse = a.role === "employee" && STAFF_STATEMENT_ACTIONS.has(c.action)
    ? s.horses.find((h) => h.id === (["service.add.review", "timing.change.review"].includes(c.action) ? s.registrationRequests.find((r) => r.id === id)?.horseId : id)) : undefined;
  const guardedItems = guardedHorse && fixedItems(s, guardedHorse, today);
  switch (c.action) {
    case 'finance.setup': {
      ensure(can(a, 'stableSetup'), 'تهيئة الحسابات لمالك الإسطبل فقط');
      const earliest=s.horses.filter(h=>!isPrivateHorse(h) && h.entryDate).map(h=>date(h.entryDate)).sort()[0];
      ensure(earliest && earliest===d.expectedStartDate,'تغير تاريخ أول خيل؛ راجع التهيئة');
      const settings=s.settings[0]||(s.settings[0]={id:'general'});
      ensure(!settings.accountingStartDate || settings.accountingStartDate===earliest,'بداية الحسابات مثبتة ولا تُغيّر تلقائيًا');
      settings.accountingStartDate=earliest;settings.inventoryPurchasesFromExpenses=true;
      settings.accountingConfiguredAt=now;
      if(d.accrualPaymentId){
        const p=find(s,'expensePayments',d.accrualPaymentId),e=find(s,'expenses',p.expenseId);
        noSalary(a,e,{...p,expenseCategory:p.cashCategory}); // قبل أي مقارنة: ردّ المبلغ الغلط لا يدل على الراتب (D-143، 7)
        ensure(cashCategory(e)==='salary' && p.paidAt===d.expectedPaymentDate && p.amount===d.expectedPaymentAmount,'سجل بداية الراتب تغير');
        ensure(!p.status || p.status==='paid' || p.classification==='accrual_start','السداد سبق تعديله');
        if(p.classification!=='accrual_start'){
          p.originalPayment=structuredClone(p);p.status='void';p.classification='accrual_start';
          p.changeReason='هذا التاريخ بداية احتساب الراتب وليس عملية سداد، بتأكيد مالك الإسطبل';p.updatedAt=now;p.updatedBy=a.uid;
          e.accrualStartDate=date(p.paidAt);e.startMonth=e.accrualStartDate.slice(0,7);
        }
      }
      break;
    }
    case "stable.setup": {
      // إسطبلي (الجولة ٢٧): «جهّز إسطبلك»: موعد استحقاق رسوم الإيواء، وأساس احتسابها، ومتى تبدأ الحسابات.
      ensure(can(a, "stableSetup"), "تجهيز الإسطبل لمالك الإسطبل فقط");
      // إسطبلي (D-148، أحكام المراجعة، 12): النموذج يرسل ما غيّره المستخدم وحده، وما لم يصل يبقى كما هو الآن. والأسعار في المعاملة نفسها: يُحفظ الكل أو لا شيء.
      const { boardingDueTiming = stableSetup(s).dueTiming, boardingBasis = stableSetup(s).basis, boardingPrices } = d;
      ensure(DUE_TIMINGS.includes(boardingDueTiming), "حدد موعد استحقاق رسوم الإيواء");
      ensure((BASES as readonly string[]).includes(boardingBasis), "حدد أساس احتساب رسوم الإيواء");
      const doc = s.settings.find((x) => x.accountingStartDate) || s.settings.find((x) => x.id === "main") ||
        (s.settings.push({ id: "main" }), s.settings[s.settings.length - 1]);
      Object.assign(doc, { boardingDueTiming: boardingDueTiming as BoardingDueTiming, boardingBasis, setupAt: now, updatedAt: now });
      // إسطبلي (D-143، 9): السعر بمفتاح «إضافة الخدمات وتحديد أسعارها» من أي شاشة حُفظ.
      if (boardingPrices) ensure(can(a, "servicesEdit"), stoppedText(a, "servicesEdit"));
      if (boardingPrices) applyServiceCommand(s, a, { ...c, action: "service.save", id: BOARDING_SERVICE_ID, data: { kind: "horse", price: boardingPrices.price, breedingPrice: boardingPrices.breedingPrice } }, now, today);
      // إسطبلي (الجولة ٢٩، ق-4): موعد ثابت للإسطبل يُغلق «طلبات تغيير موعد الدفع» المفتوحة بسبب واضح.
      closeTimingRequests(s, now);
      const startMonth = d.accountingStartMonth === undefined || d.accountingStartMonth === "" ? "" : String(d.accountingStartMonth);
      if (startMonth) {
        ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(startMonth), "حدد الشهر الذي تبدأ منه الحسابات");
        ensure(startMonth <= today.slice(0, 7), "لا تبدأ الحسابات من شهر قادم");
        const current = accountingStart(s);
        // الشهر نفسه: تبقى البداية المحفوظة بيومها (قد تكون من التهيئة القديمة).
        if (!current || current.slice(0, 7) !== startMonth) {
          const start = startMonth + "-01";
          // إسطبلي (الجولة ٣٠، ق-5، approved-decisions.md:131): الإرجاع مسموح دائمًا (والنموذج يبيّن قبل الحفظ كم يصير متأخرًا على
          // كل مالك)، والتقديم ممنوع بعد أول دفعة مسجلة (تخرج من الحساب كأنها لم تُستلم)، أو بعد شهر مقفل، أو بعد أول شهر إيواء
          // محسوب. القواعد في accountingStartProblem، والنموذج يعرض النتيجة نفسها قبل الحفظ.
          const problem = accountingStartProblem(s, startMonth, today).problem;
          ensure(!problem, problem);
          for (const row of s.settings) if (row !== doc) delete row.accountingStartDate;
          Object.assign(doc, { accountingStartDate: start, inventoryPurchasesFromExpenses: true, accountingConfiguredAt: now });
        }
      }
      break;
    }
    case 'expense.start': {
      ensure(can(a, 'expensesAmend'), 'تعديل بداية الاحتساب لمالك الإسطبل فقط');
      const e=find(s,'expenses',id);
      noSalary(a, e);
      ensure(e.frequency!=='once','المصروف غير متكرر');
      const start=date(d.startDate);ensure(start<=today,'لا يمكن بدء الاحتساب بتاريخ مستقبلي');
      const reason=required(d.reason,'سبب تعديل بداية الاحتساب');
      const books={accountingStartDate:accountingStart(s)},next={...e,...books,accrualStartDate:start,startMonth:start.slice(0,7)};
      ensure(paidOpenMonths(s,e.id).every(({month,saved})=>monthlyExpense({...(saved||e),...books},month)===monthlyExpense(next,month)),EXPENSE_START_PAID);
      e.accrualHistory=[...(e.accrualHistory||[]),{previousStartDate:e.accrualStartDate||e.startMonth||'',startDate:start,reason,at:now,by:a.uid}];
      e.accrualStartDate=start;e.startMonth=start.slice(0,7);e.updatedAt=now;
      break;
    }
    case 'expense.salary.settle-history': {
      ensure(a.role==='admin','تسجيل السداد التاريخي لمالك الإسطبل فقط');
      const e=find(s,'expenses',id),start=accountingStart(s);ensure(start && cashCategory(e)==='salary' && e.frequency==='monthly','حدد الراتب الشهري وبداية الحسابات');
      const through=required(d.through,'آخر شهر تم سداده');monthlyExpense({id:'validate',cost:0},through);
      ensure(through<=today.slice(0,7),'آخر شهر يتجاوز التاريخ الحالي');
      let period=[start.slice(0,7),e.startMonth||start.slice(0,7)].sort().pop()!,count=0;
      while(period<=through){
        ensure(count++<120,'الفترة أطول من الحد المسموح');
        const remaining=money(expensePlan(s,e,period)-expensePaid(s,id,period));
        if(remaining>0){
          const paidAt=[monthEnd(period),start,e.accrualStartDate||start].sort().pop()!; // إسطبلي: آخر يوم في شهر الفترة بدل يوم 27
          ensure(paidAt<=today,'تاريخ سداد مستقبلي');assertOpenPeriod(s,paidAt);
          const pid='salary-history-'+id+'-'+period;ensure(!s.expensePayments.some(p=>p.id===pid),'يوجد سداد تاريخي معدل لهذه الفترة؛ راجع السجل');
          s.expensePayments.push({id:pid,expenseId:id,expenseName:e.name,amount:remaining,period,paidAt,status:'paid',cashCategory:'salary',expenseKind:'operating',notes:required(d.reason,'سبب التسجيل التاريخي'),performedBy:a.uid,createdAt:now,historicalSettlement:true});
        }
        period=nextMonth(period+'-01').slice(0,7);
      }
      e.lockedForPayments=true;
      break;
    }
    case "finance.rollover":
      for (const e of s.expenses) syncOwnerCharge(s, e.id);
      break;
    case "owner.save": {
      saveOwner(s, id, d, c.id ? find(s, "owners", id) : null, now);
      // Keep current horse labels in sync; collected receipts retain their historical name.
      for (const h of s.horses.filter((h) => h.ownerId === id)) {
        h.ownerName = s.owners.find((o) => o.id === id)!.displayName;
        h.updatedAt = now;
      }
      ownerId = id;
      break;
    }
    case "request.create": {
      ensure(!staff(a), "استخدم إضافة خيل من صفحة الخيل");
      ensure(
        ["boarding", "boarding_breeding"].includes(d.requestType),
        "حدد نوع الطلب",
      );
      // إسطبلي: الزائر حساب انضم بنفسه من الصفحة العامة؛ له ثلاثة طلبات مفتوحة على الأكثر في الإسطبل الواحد.
      if (a.role === "visitor")
        ensure(
          s.registrationRequests.filter((r) => r.ownerId === a.uid && OPEN_REQUEST.includes(r.status)).length < LAYER_LIMITS.openRequestsPerVisitor,
          "لديك ثلاثة طلبات مفتوحة في هذا الإسطبل؛ انتظر الرد على أحدها قبل طلب جديد",
        );
      else
        ensure(
          s.registrationRequests.filter((r) => r.ownerId === (a.ownerRecordId || a.uid) && OPEN_REQUEST.includes(r.status)).length < LAYER_LIMITS.openRequestsPerOwner,
          "لديك عشرة طلبات مفتوحة في هذا الإسطبل؛ انتظر الرد عليها قبل طلب جديد",
        );
      // إسطبلي (الجولة ٢٧): «موعد استحقاق رسوم الإيواء». موعد الإسطبل الثابت يُحفظ في الطلب كما رآه طالب الإيواء،
      // و«يختاره مالك الخيل» يُلزمه باختيار أحد الموعدين. الاختيار يثبت في العرض وعلى الخيل عند القبول.
      const stableTiming = stableSetup(s).dueTiming;
      if (stableTiming === "owner_choice")
        ensure(["start", "end"].includes(d.paymentTiming), "اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر");
      const requestTiming = stableTiming === "owner_choice" ? d.paymentTiming : stableTiming;
      s.registrationRequests.push({
        id: c.requestId,
        ...(requestTiming ? { paymentTiming: requestTiming, ...(stableTiming === "owner_choice" ? { paymentTimingByOwner: true } : {}) } : {}),
        ownerId: a.ownerRecordId || a.uid,
        applicantId: a.uid,
        ...(d.waitlist === true ? {waitlist:true} : {}),
        ownerName: s.owners.find(o => o.id === (a.ownerRecordId || a.uid))?.displayName || a.displayName,
        horseName: required(d.horseName, "اسم الخيل").slice(0, 100),
        age: required(d.age, "العمر").slice(0, 30),
        registrationNum: text(d.registrationNum),
        notes: text(d.notes),
        requestType: d.requestType,
        ...askedServices(s, d),
        status: "pending",
        createdAt: now,
        updatedAt: now,
      });
      ownerId = a.ownerRecordId || a.uid;
      break;
    }
    case "request.review": {
      const r = find(s, "registrationRequests", id);
      ensure(r.requestType!=="service_add","افتح طلب إضافة الخدمة لمراجعته");
      ensure(r.requestType!==TIMING_REQUEST,"افتح طلب تغيير موعد الدفع لمراجعته");
      // إسطبلي (C-21): `expectedOffer` تعديل عرض أُرسل ولم يرد عليه صاحبه، وبدونه مراجعة أولى (شاشة قديمة لا تعدّل عرضًا أرسله غيرها).
      const revise = d.expectedOffer !== undefined;
      // إسطبلي (D-142): عرض أُرسل من قبل (يُعدَّل الآن، أو أعادته خدمة تغيّرت) يبدأ من شروطه المحفوظة كلها.
      const sent = !!r.reviewedAt, first = !sent, kept = <T,>(sentValue: unknown, value: () => T) => sentValue === undefined && sent ? {} : value();
      // إسطبلي (P-087): عرض أُرسل يعدّله مالك الإسطبل أو نائبه، ومنه ما أعادته خدمة تغيّرت. ومراجعة الطلب وإرسال عرضه أول مرة للموظف كذلك (P-014).
      ensure(a.role === "admin" || !(revise || (sent && r.status === "reviewing")), "تعديل عرض أُرسل لمالك الإسطبل أو نائبه");
      if (revise) {
        ensure(r.status === "awaiting_owner_approval", "رُدّ على هذا العرض، فلا يمكن تعديله. راجع آخر تحديث");
        ensure(d.status === "awaiting_owner_approval", "حالة الطلب غير صحيحة");
        ensure(Number(d.expectedOffer) === offerVersion(r), "عُدّل هذا العرض بعد فتحه. راجع العرض الحالي ثم عدّله");
      } else ensure(["pending", "reviewing"].includes(r.status), "تمت مراجعة الطلب بالفعل");
      ensure(
        ["awaiting_owner_approval", "rejected"].includes(d.status),
        "حالة الطلب غير صحيحة",
      );
      // إسطبلي: العرض للمالك يحتاج رسوماً مكتوبة؛ الحقل الفارغ كان يُرسل عرضاً بصفر.
      ensure(d.status === "rejected" || (d.boardingFee !== "" && d.boardingFee !== null && d.boardingFee !== undefined), "اكتب رسوم الإيواء الشهرية");
      const offerTiming = reviewTiming(r, s, d.paymentTiming, d.status === "awaiting_owner_approval");
      Object.assign(r, {
        status: d.status,
        ...(sent ? { offerVersion: offerVersion(r) + 1 } : {}),
        boardingFee: d.status === "rejected" && (d.boardingFee === "" || d.boardingFee == null) ? 0 : money(num(d.boardingFee, "رسوم الإيواء")), // إسطبلي: المبالغ بالهللة
        // إسطبلي: ختم المراجعة من الخادم؛ القبول يرفض أي طلب لم تراجعه الإدارة عبر هذا الأمر.
        reviewedBy: a.uid,
        reviewedAt: now,
        requested: requestedServices(r),
        ...(d.services !== undefined && d.status !== "rejected" ? { services: reviewedServices(s, d.services, r, sent ? r.services : []) } : {}),
        // إسطبلي (الجولة ٢٦): بداية احتساب رسوم الإيواء في العرض: شهر الدخول (الافتراضي) أو شهر لاحق يحدده الإسطبل.
        ...kept(d.billingStartMonth, () => ({ billingStartMonth: reviewBillingStart(d.billingStartMonth, today) })),
        // إسطبلي (الجولة ٢٧): العرض يثبّت موعد الاستحقاق: ما اختاره مالك الخيل أو ما رآه في طلبه، ولا يغيّره مالك الإسطبل.
        // طلب قديم بلا موعد يأخذ موعد الإسطبل الثابت إن وُجد. وأساس الاحتساب من تجهيز الإسطبل إن حُدد.
        ...(offerTiming ? { paymentTiming: offerTiming } : {}),
        ...(first && stableSetup(s).basis ? { billingPolicy: stableSetup(s).basis } : {}),
        ...kept(d.supervisorNotes, () => ({ supervisorNotes: text(d.supervisorNotes) })),
        updatedAt: now,
      });
      if (d.status === "awaiting_owner_approval" && d.services === undefined) { const x = changedService(s, (r.services || []) as Row[]); ensure(!x, x ? changedServiceText(x) : ""); }
      delete r.returned;
      ownerId = r.ownerId;
      break;
    }
    case "request.withdraw": {
      const r = s.registrationRequests.find((x) => x.id === id && x.ownerId === (a.ownerRecordId || a.uid));
      ensure(r, "الطلب غير موجود ضمن طلباتك");
      // D-147، P-018: الزائر يسحب طلب الإيواء الذي أرسله هو؛ لا طلب خدمة، ولا طلبًا أرسله وكيله حين كان مالك خيل.
      if (a.role === "visitor") ensure(["boarding", "boarding_breeding"].includes(r.requestType) && r.applicantId === a.uid, "يمكنك سحب طلب الإيواء الذي أرسلته فقط");
      // «تغيير موعد الدفع» له إلغاؤه (timing.change.cancel). وما راجعه الإسطبل أو أرسل عرضه يُرد عليه ولا يُسحب.
      ensure(r.requestType !== TIMING_REQUEST, "افتح طلب تغيير موعد الدفع لإلغائه");
      ensure(r.status === "pending", "لا يمكن سحب الطلب بعد مراجعته. راجع آخر تحديث");
      Object.assign(r, { status: "cancelled", withdrawnByOwner: true, updatedAt: now });
      ownerId = r.ownerId;
      break;
    }
    case "request.accept": {
      const r = find(s, "registrationRequests", id);
      ensure(
        r.ownerId === (a.ownerRecordId || a.uid),
        "يمكنك الموافقة على طلبك فقط",
      );
      ensure(
        r.status === "awaiting_owner_approval",
        "الطلب ليس بانتظار موافقتك",
      );
      // إسطبلي: لا يُقبل إلا طلب راجعته الإدارة عبر request.review (ختم الخادم)، بنوع إيواء ورسوم صحيحة.
      ensure(typeof r.reviewedBy === "string" && r.reviewedBy && typeof r.reviewedAt === "string", "الطلب لم تراجعه إدارة الإسطبل بعد");
      ensure(["boarding", "boarding_breeding"].includes(r.requestType), "نوع الطلب غير صحيح");
      // إسطبلي (C-21، D-142): الرد على العرض الذي رآه صاحب الطلب: رقم نسخته إلزامي في القبول والرفض.
      ensure(d.expectedOffer !== undefined, "حدّث الصفحة ثم راجع العرض قبل الرد عليه");
      ensure(Number(d.expectedOffer) === offerVersion(r), "عدّل الإسطبل هذا العرض. راجع العرض الجديد قبل الرد عليه");
      if (d.decision === "decline") {
        Object.assign(r, {status:"rejected", declinedByOwner:true, updatedAt:now});
        ownerId = r.ownerId;
        break;
      }
      ensure(d.decision === undefined || d.decision === "accept", "اختر الموافقة أو الرفض");
      const fee = Number(r.boardingFee);
      ensure(typeof r.boardingFee === "number" && Number.isFinite(fee) && fee >= 0 && fee <= 1e9 && Math.abs(fee * 100 - Math.round(fee * 100)) < 1e-6,
        "رسوم الطلب غير صحيحة");
      // إسطبلي (D-142): أول رسوم حُسبت على اليوم الذي عُرضت فيه. بعد منتصف الليل قد تتغير هي أو موعدها، فلا تُقبل قبل أن تُعرض.
      ensure(typeof d.expectedDay === "string" && /^\d{4}-\d{2}-\d{2}$/.test(d.expectedDay), "حدّث الصفحة ثم راجع العرض قبل الرد عليه");
      ensure(!firstAmountChanged(r, d.expectedDay, today), "تغيّر اليوم فتغيّرت أول الرسوم أو موعدها. راجع العرض ثم وافق عليه");
      // خدمة أُوقفت أو تغيّرت أيامها بعد إرسال العرض: يعود إلى الإسطبل ليراجعه، ولا يُسجَّل الخيل.
      const changed = changedService(s, (r.services || []) as Row[]);
      if (changed) {
        Object.assign(r, { status: "reviewing", returned: { name: changed.name, change: changed.change }, updatedAt: now });
        ownerId = r.ownerId;
        break;
      }
      const hid = "request_" + r.id;
      ensure(!s.horses.some((h) => h.id === hid), "الخيل مسجل بالفعل");
      s.horses.push({
        id: hid,
        name: r.horseName,
        ownerId: r.ownerId,
        ownerName: r.ownerName,
        registrationNum: r.registrationNum,
        status: r.requestType,
        boardingFee: r.boardingFee,
        entryDate: today,
        // إسطبلي (الجولة ٢٦): الإيواء من يوم الدخول (قرار ٢٧ نوفمبر)، أو من الشهر الذي حدده الإسطبل في العرض إن كان بعده.
        dueDate: acceptedBillingStart(r.billingStartMonth, today),
        // إسطبلي (الجولة ٢٧): الموعد المثبت في العرض (اختيار مالك الخيل أو موعد الإسطبل) وأساس الاحتساب يُنسخان إلى الخيل.
        ...(["start", "end"].includes(r.paymentTiming) ? { paymentTiming: r.paymentTiming } : {}),
        ...((BASES as readonly string[]).includes(r.billingPolicy) ? { billingPolicy: r.billingPolicy } : {}),
        feeding: [],
        ...(r.services?.length ? { services: subscriptionsFromRequest(r, today.slice(0, 7),now) } : {}),
        notes: r.notes,
        createdAt: now,
        updatedAt: now,
      });
      Object.assign(r, { status: "approved", horseId: hid, updatedAt: now });
      // إسطبلي: الزائر الذي قُبل طلب إيوائه يصير مالك خيل في هذا الإسطبل (هويته كمالك = حسابه، كالمالك بلا سجل).
      if (a.role === "visitor") {
        const me = s.users.find((u) => u.id === a.uid);
        ensure(me && me.role === "visitor", "الحساب غير متاح");
        me.role = "owner";
        // إسطبلي: له سجل مالك باسم حسابه (يظهر في «سجل الملاك» بخيله وتحصيله)، كما في قبول دعوة المالك.
        if (!s.owners.some((o) => o.id === a.uid))
          s.owners.push({
            id: a.uid, displayName: a.displayName, phoneNumber: safePhone(me.phoneNumber), email: String(me.email || ""),
            notes: "", linkedUserId: a.uid, createdAt: now, updatedAt: now,
          });
        me.ownerRecordId = a.uid;
        // جولة المالك تُعرض له (جولة الزائر لا تكفي).
        me.tourVersion = 0;
      }
      ownerId = a.ownerRecordId || a.uid;
      break;
    }
    case "horse.save": {
      const old = c.id ? find(s, "horses", id) : null;
      // نموذج خيل جديد له معرّف واحد طوال فتحه: محاولة حُفظت وضاع ردها ثم عُدّل النموذج (أي حقل، ولو المالك) لا تضيف خيلًا ثانيًا.
      const formId = old ? old.formId : typeof d.formId === "string" && /^[a-zA-Z0-9_-]{6,100}$/.test(d.formId) ? d.formId : undefined;
      if (!old && formId) ensure(!s.horses.some((x) => x.formId === formId), HORSE_FORM_SAVED);
      // إسطبلي (A-11، D-139): «تسجيل مالك جديد» من نموذج الخيل: السجلان معًا أو لا شيء. محاولة سابقة حُفظت وضاع ردها، ثم عُدّل النموذج: لا خيل ثانٍ ولا تعديل يضيع بصمت.
      if (d.newOwner) {
        ensure(typeof d.newOwner === "object" && d.newOwner.id === d.ownerId && typeof d.ownerId === "string" && /^[a-zA-Z0-9_-]{6,100}$/.test(d.ownerId), "بيانات المالك الجديد غير صحيحة");
        ensure(![...s.owners, ...s.users].some((x) => x.id === d.ownerId), HORSE_FORM_SAVED);
        // إسطبلي (D-130، P-012): مالك جديد من نموذج الخيل بمفتاح «إضافة ملاك الخيل وتعديل بياناتهم» نفسه.
        ensure(can(a, "ownersEdit"), stoppedText(a, "ownersEdit"));
        saveOwner(s, d.ownerId, d.newOwner, null, now);
      }
      // إسطبلي (الجولة ٣١، الإصلاح الرابع، D): الإنشاء (بلا معرّف خيل) لا يقع على معرّف قائم في الإسطبل، أيًّا كان الفاعل؛ كان `put`
      // بمعرّف العملية يستبدل الخيل القائم (الاسم والرسوم، والمستحق 600 ← 0). والتعديل يمر بقواعد التعديل كلها.
      ensure(!!old || !s.horses.some((x) => x.id === id), HORSE_ID_EXISTS);
      // إسطبلي (الجولة ٣١، الإصلاح الرابع E، والخامس الحكم ١): نموذج التعديل يحمل بصمة حقوله حين فُتح (horseFormRevision)؛ إن تغيّر
      // حقل منها بعدها يُرفض. كانت `updatedAt`، فيمنع تسجيلُ خدمة مجدولة حفظَ الخيل يومها ولو أُعيد فتح النموذج.
      if (old && d.expectedRevision !== undefined)
        ensure(String(d.expectedRevision ?? "") === horseFormRevision(old), HORSE_CHANGED_SINCE_OPENED);
      ensure(!old || old.status !== "archived", "استعد الخيل قبل تعديله");
      // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١ / Cx٥-٢): الموظف يحدد المالك عند الإنشاء، ويغيّره فقط ما دام الخيل بلا أي بند في كشفه.
      if (old && !can(a, "horsesWithBalance") && String(d.ownerId ?? "") !== String(old.ownerId ?? ""))
        // إسطبلي (الجولة ٣١، الإصلاح التاسع): ولا حجز مؤكد برسوم على الخيل (horseOwnerLockedForStaff).
        ensure(!horseOwnerLockedForStaff(s, old, today), why(a, "horsesWithBalance", HORSE_OWNER_LOCKED_STAFF));
      // إسطبلي (العطل 1 من تجربة الجوال، ٢٢ ديسمبر): خيل «ملك الإسطبل» بلا مالك خيل ولا رسوم إيواء. كان المالك والرسوم إلزاميين فلا يُحفظ.
      const stableOwned = d.status === "private", noOwner = stableOwned && !String(d.ownerId ?? "").trim();
      const owner: Row = noOwner ? { id: "", displayName: "" }
        : s.owners.find((o) => o.id === d.ownerId) || find(s, "users", d.ownerId);
      ensure(!owner.disabled && !owner.deleted, "سجل المالك معطل أو محذوف");
      // إسطبلي (D-021، قرار أمجد ٢١ ديسمبر، T-091): نقل الملكية لمالك جديد. لو على الخيل مبلغ أو حجز برسوم، مالك الإسطبل أو نائبه
      // يختار: «move» المبلغ ينتقل للجديد، أو «keep» يبقى على القديم والجديد يبدأ من صفر من اليوم. الحجوزات الجاية تتبع نفس الاختيار.
      // فترة المالك القديم (حصته من كل بند) تنحسب من الكشف قبل أي تعديل وتنحفظ على الخيل بعد الحفظ.
      const ownerChanged = !!old && !noOwner && String(old.ownerId ?? "") !== String(owner.id);
      let transferChoice: OwnerTransferChoice | undefined, transferPeriod: ReturnType<typeof ownerTransferPeriod> = null;
      if (ownerChanged) {
        const need = ownerTransferNeed(s, old!, today, now);
        const asked = d.ownerTransfer;
        if (need.needed) {
          ensure(can(a, "horsesWithBalance"), why(a, "horsesWithBalance", OWNER_TRANSFER_ADMIN));
          ensure(OWNER_TRANSFER_CHOICES.includes(asked), OWNER_TRANSFER_REQUIRED);
        } else ensure(asked === undefined || asked === null || asked === "" || OWNER_TRANSFER_CHOICES.includes(asked), OWNER_TRANSFER_INVALID);
        // بدون مبلغ ولا حجز برسوم ولا دفع مقدّم: الاختياران نفس النتيجة (اللي دفعه القديم يبقى له)، فيمشي «move».
        transferChoice = OWNER_TRANSFER_CHOICES.includes(asked) ? asked : "move";
        // موعد حلّ ولم يُسجَّل لاكتمال السجل: يُسجَّل بعد النقل على المالك الجديد وهو على القديم.
        ensure(!missedSession(old!, now), serviceHistoryFull(old!.name));
        transferPeriod = ownerTransferPeriod(s, old!, transferChoice!, today, now, a, c.requestId, !need.needed && !OWNER_TRANSFER_CHOICES.includes(asked), String(owner.id));
      }
      // إسطبلي (الجولة ٢٩، ح-15): تاريخ الدخول يُحفظ في سجل الخيل ولا يغيّر حساب شهر مقفل (r26-items.md:10)، فخيل جديد
      // دخل في شهر مقفل يُقبل. يبقى المنع على «بداية احتساب رسوم الإيواء» (أدناه)، والتغذية الآلية لا تعود لأيام سُجّلت
      // (تبدأ من آخر يوم سُجّل صرفه، والأمر لا يُقبل وفيه صرف متأخر)، فلا يتغير مخزون شهر مقفل ولا تقريره.
      if (!old) date(d.entryDate);
      ensure(
        ["boarding", "boarding_breeding", "private"].includes(d.status),
        "حالة الخيل غير صحيحة",
      );
      const feeding = (d.feeding ?? []).map((f: any) => {
        const meal = find(s, "mealTypes", f.mealTypeId);
        ensure(listedItem(meal), "السجل غير موجود");
        if (meal.archived) relist(meal);
        // Existing links stay; a new link needs a purchased (priced) item.
        ensure(feedAvailable(meal) || old?.feeding?.some((x: any) => x.mealTypeId === f.mealTypeId),
          `الصنف «${meal.name}» غير متوفر؛ سجّل أول شراء له ثم أضفه لتغذية الخيل`);
        const frequency = f.frequency || "daily";
        ensure(["daily", "weekly", "monthly"].includes(frequency), "حدد تكرار التغذية");
        if (frequency === "weekly") ensure(Number.isInteger(f.weekday) && f.weekday >= 0 && f.weekday <= 6, "اختر يوم الأسبوع");
        const timesPerMonth =
          frequency === "monthly"
            ? num(f.timesPerMonth, "عدد مرات التغذية بالشهر", 1)
            : 0;
        ensure(
          Number.isInteger(timesPerMonth) && timesPerMonth <= 1000,
          "عدد مرات التغذية يجب أن يكون عددًا صحيحًا لا يتجاوز 1000",
        );
        const schedule = frequency === "monthly"
          ? validateFeedingSchedule(f.schedule, timesPerMonth) : undefined;
        return {
          mealTypeId: f.mealTypeId,
          quantity: num(f.quantity, "كمية التغذية", 0.001),
          frequency,
          ...(frequency === "weekly" ? { weekday: f.weekday } : {}),
          ...(frequency === "monthly" ? { timesPerMonth } : {}),
          ...(schedule ? { schedule } : {}),
        };
      });
      ensure(feeding.length <= 20, "الحد الأقصى 20 نوع تغذية");
      ensure(new Set(feeding.map((f: any) => f.mealTypeId)).size === feeding.length,
        "لا يمكن تكرار صنف التغذية لنفس الخيل");
      let feedingHistory = old?.feedingHistory;
      const historicalFeeding = feedingHistory?.length || feeding.some((f: any) => f.schedule || f.frequency === "weekly") ||
        feeding.some((f: any) => s.mealTypes.some(m => m.id === f.mealTypeId && m.autoFeedingFrom));
      if (historicalFeeding && JSON.stringify(feeding) !== JSON.stringify(old?.feeding || [])) {
        feedingHistory = [...(old?.feedingHistory || (old ? [{ from: "0000-00-00", feeding: structuredClone(old.feeding || []), createdAt: old.createdAt || now }] : [])),
          { from: today, feeding: structuredClone(feeding), createdAt: now, requestId: c.requestId }];
        ensure(feedingHistory.length <= 1000, "سجل برامج التغذية يحتاج ترحيلًا قبل التعديل");
      }
      // إسطبلي (الجولة ٣١، م٢ وم٨): خيل عليه أي سند قائم (ومنه سند قديم من «income.collect» المتوقف، بلا كشف حساب) يُعامل كخيل
      // له كشف: لا تتغير بداية احتسابه ولا تاريخ دخوله ولا مالكه ولا «رصيد سابق»، ولا يُحوَّل إلى «ملك الإسطبل». كان القفل على
      // accountVersion وحده، فالسند القديم يترك dueDate على الدورة التالية فيكرر تعديل البداية مطالبة شهر مسدد ويغيّر تاريخ الرصيد.
      const receipted = !!old && hasReceipts(s, old);
      if (receipted) {
        ensure(
          d.status !== "private",
          "الخيل مرتبط بكشف حساب؛ استخدم إخراج الخيل لإيقاف الإيواء مع حفظ مستحقاته",
        );
        ensure(
          d.dueDate === old.dueDate,
          "موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات",
        );
        // إسطبلي (D-021): تغيير مالك خيل عليه دفعات صار نقل ملكية (ownerTransfer أدناه)؛ كان يُرفض «لا يمكن تغيير المالك مباشرة».
      }
      // إسطبلي (الجولة ٣١، م٣): لا يُحوَّل إلى «ملك الإسطبل» خيل عليه مبلغ متبقٍ أو له رسوم في تقرير مقفل؛ سداد المتبقي أو «إخراج الخيل».
      if (old && d.status === "private" && old.status !== "private") {
        const problem = privateConversionProblem(s, old, today);
        ensure(!problem, problem);
      }
      if (old?.accountVersion) {
        old.accountCycles = cyclesOf(old, horseAccount(s, old, today, undefined, ALL_OWNERS).items, (x) => boardingTerms(old, x.dueDate.slice(0, 7)));
      }
      const paymentTiming = d.paymentTiming || old?.paymentTiming || "end";
      ensure(
        ["start", "end"].includes(paymentTiming),
        "حدد موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر",
      );
      // إسطبلي (الجولة ٢٦، ح-10): تغيير موعد الاستحقاق يسري من أول دورة لم يحل موعدها ولم يُسدد منها شيء،
      // فلا تتغير مواعيد الأشهر السابقة ولا ما ظهر منها «متأخرًا».
      // إسطبلي (الجولة ٢٩): المنطق نفسه يخدم موافقة «طلب تغيير موعد الدفع» (scheduleTimingChange).
      const timingHistory = (old && scheduleTimingChange(s, old, paymentTiming as "start" | "end", today)?.timingHistory) ||
        old?.timingHistory as { month: string; timing: string }[] | undefined;
      const billingPolicy =
        d.billingPolicy || old?.billingPolicy || "full_month";
      ensure(
        ["full_month", "per_day"].includes(billingPolicy),
        "حدد أساس احتساب رسوم الإيواء",
      );
      // إسطبلي (الجولة ٣١، م١٣ / ن-2، حكم المدير): «تاريخ دخول الخيل» حقل سجل يُصحَّح في الاتجاهين، ولو في شهر مقفل ولو بعد أول دفعة،
      // إن بقيت بنود الكشف (المفتاح والمبلغ والموعد) والتقارير المقفلة كما هي (المقارنة بعد الحفظ أدناه). وإن تغيّر شيء: قبل أول دفعة
      // تسري القواعد القائمة (سطر ق-1 للأشهر المقفلة، وCLOSED_CLAIM_CHANGED)، وبعدها يُرفض (ENTRY_DATE_PAID_MONTH).
      // كان: يُرفض أي تغيير بعد أول دفعة («تاريخ الدخول مرتبط بكشف الحساب ولا يمكن تغييره»).
      // إسطبلي (الجولة ٢٦): بداية الاحتساب لا تسبق شهر الدخول.
      // إسطبلي (الجولة ٣٠، ق-1): وتجوز في شهر مقفل: التقرير المقفل يبقى كما هو، ورسوم أشهره المقفلة تُعترف في الشهر الحالي
      // سطرًا مستقلًا «رسوم إيواء عن أشهر سابقة» (priorBoardingPlan بعد الحفظ أدناه). كان: «تقع في شهر مقفل أو قبله».
      const billingStart = d.status === "private" ? "" : date(d.dueDate);
      // إسطبلي (الجولة ٣١، م-4، حكم المدير): الاحتساب لا يبدأ قبل وصول الخيل، بدفعات أو بدونها. بعد أول دفعة يكتب
      // refreshAccountBalance في dueDate أول دورة لم تُسدَّد، فالبداية الفعلية تُقرأ من billingStartDay (المرساة والسندات). كان: تُقارن
      // dueDate المخزنة، فقُبل تاريخ دخول في يناير لخيل مدفوع عن نوفمبر وديسمبر.
      const effectiveStart = billingStart && receipted ? billingStartDay(old!, s.income) : billingStart;
      if (effectiveStart && (!old || billingStart !== old.dueDate || date(d.entryDate) !== old.entryDate))
        ensure(effectiveStart.slice(0, 7) >= date(d.entryDate).slice(0, 7),
          "بداية احتساب رسوم الإيواء لا تسبق شهر دخول الخيل");
      // إسطبلي (الجولة ٢٧): «رصيد سابق» اختياري: مبلغ قديم إجمالي على الخيل، سطر واحد في كشفه بتاريخ آخر يوم قبل بداية
      // الاحتساب. يجوز فقط لخيل تبدأ رسوم إيوائه بعد شهر دخوله، ويثبت بعد تسجيل أول دفعة. لا يُعترف به إيرادًا في أي شهر
      // (ق-1 ينتظر أمجد)، فهو مستحق على المالك فقط، ودفعته تدخل «الدفعات المستلمة» يوم استلامها.
      const openingInput = d.openingAmount;
      // حقل غائب من الطلب يُبقي القيمة المحفوظة (نماذج لا تعرض الحقل لا تمسحه).
      // إسطبلي (الجولة ٣١، الإصلاح الثالث، د-ح١، حكم المدير): والحقل الفارغ كذلك «لم يُرسل»: يبقى المبلغ والتاريخ المحفوظان. المحو صفر
      // صريح من مالك الإسطبل أو نائبه. كان: "" يمحو، فحقل أخفاه تصحيح تاريخ الدخول محا 450 بصمت.
      const openingGiven = !(openingInput === undefined || openingInput === null || String(openingInput).trim() === "");
      const openingAmount = !openingGiven
        ? money(Number(old?.openingBalance?.amount || 0))
        : money(num(openingInput, "الرصيد السابق"));
      // إسطبلي (الجولة ٢٧، إصلاح البند ٩): أقصى «رصيد سابق» = أقصى الدفعة (مليون ريال)، فيمكن سداده بدفعة واحدة.
      ensure(openingAmount <= 1000000, "قيمة الرصيد السابق غير صحيحة");
      let openingBalance = old?.openingBalance as { amount: number; dueDate: string } | undefined;
      const savedOpening = money(Number(old?.openingBalance?.amount || 0));
      // إسطبلي (الجولة ٣١، م٨): يُقفل «رصيد سابق» متى وُجد على الخيل أي سند قائم (لا accountVersion وحده)، ويبقى بتاريخه المخزَّن.
      if (receipted)
        ensure(openingAmount === savedOpening,
          "الرصيد السابق مرتبط بكشف الحساب بعد تسجيل الدفعات ولا يتغير");
      else if (d.status === "private" || !openingAmount) openingBalance = undefined;
      // إسطبلي (الجولة ٣١، م٨، وم-1 بحكم المدير): مبلغ لم يتغير صراحةً: يبقى الرصيد المحفوظ بمبلغه وتاريخه، أيًّا كان من يحفظ
      // وأيًّا كان ما تغيّر معه (ومنه بداية الاحتساب). كان: تغيير البداية يعيد تأريخه، فخرجت 450 من المتأخر بحفظ الموظف.
      else if (old?.openingBalance && openingAmount === savedOpening) openingBalance = old.openingBalance;
      else {
        ensure(openingBalanceAllowed(date(d.entryDate), billingStart),
          "الرصيد السابق لخيل تبدأ رسوم إيوائه بعد شهر دخوله فقط");
        openingBalance = { amount: openingAmount, dueDate: openingBalanceDate(billingStart) };
      }
      // إسطبلي (الجولة ٣١، م٩): الموظف لا ينشئ «رصيد سابق» ولا يعدّله ولا يمحوه (أي توسعة للموظف تنتظر اعتماد أمجد)؛ يحفظ بقية الخيل.
      // إسطبلي (الجولة ٣١، م-1): المبلغ والتاريخ ووجود الرصيد معًا.
      if (!can(a, "horsesWithBalance"))
        ensure(money(Number(openingBalance?.amount || 0)) === savedOpening && !!openingBalance === !!old?.openingBalance &&
          String(openingBalance?.dueDate || "") === String(old?.openingBalance?.dueDate || ""), why(a, "horsesWithBalance", OPENING_BALANCE_ADMIN_ONLY));
      // إسطبلي (الجولة ٣١، الإصلاح الثالث، د-ح١ / د-م١، حكم المدير): رصيد محفوظ باقٍ وبداية الاحتساب صارت في شهر الدخول، أو لم تعد بعد
      // تاريخ الرصيد (فيغطي أشهرًا صارت محسوبة): يُرفض الحفظ أيًّا كان ما تغيّر (تاريخ الدخول، البداية…). كان يُقبل فيبقى الرصيد فوق
      // إيواء سبتمبر وأكتوبر (تكرار الدين).
      if (openingBalance && d.status !== "private" && (!old || billingStart !== old.dueDate || date(d.entryDate) !== old.entryDate) &&
        (!openingBalanceAllowed(date(d.entryDate), effectiveStart) || String(openingBalance.dueDate) >= effectiveStart)) {
        const amount = money(Number(openingBalance.amount)), employee = !can(a, "horsesWithBalance");
        // إسطبلي (الجولة ٣١، متابعة أحكام المدير): بعد الدفعات الرصيد مقفل فلا يُطلب تصفيره؛ والبداية قبل تاريخ الرصيد رسالتها تذكر التاريخ.
        ensure(false, receipted ? openingLockedBlocksStart(amount, employee)
          : !openingBalanceAllowed(date(d.entryDate), effectiveStart) ? openingBlocksStart(amount, employee)
            : openingBeforeDate(amount, String(openingBalance.dueDate), employee));
      }
      const month = today.slice(0, 7), boardingFee = money(num(stableOwned && (d.boardingFee === "" || d.boardingFee == null) ? old?.boardingFee ?? 0 : d.boardingFee, "الرسوم")); // إسطبلي: المبالغ بالهللة
      // إسطبلي (الجولة ٣٠، ق-3، approved-decisions.md:130): «تسري الرسوم الجديدة من شهر». تغيير رسوم خيل قائم يسري افتراضيًا
      // من الشهر القادم، والشهر الحالي فقط إن لم يُسدَّد من رسوم إيوائه شيء ولم يحل موعدها (feeFromProblem). وسجل الرسوم يبقي
      // السعر القديم لما قبل شهر السريان. خيل جديد، أو «ملك الإسطبل» يُحوَّل إلى إيواء (لا رسوم متفق عليها قبله)، من الشهر الحالي كما كان.
      let boardingHistory: { month: string; fee: number; policy: string }[] = [{ month, fee: boardingFee, policy: billingPolicy }];
      if (old) {
        // إسطبلي (الجولة ٣١، م٧): تغيير أساس الاحتساب وحده يخضع لقيد ق-3 نفسه (لا يسري على شهر حلّ موعده أو سُدّد منه شيء).
        const changed = Math.round(boardingFee * 100) !== Math.round(Number(old.boardingFee || 0) * 100) ||
          billingPolicy !== (old.billingPolicy || "full_month");
        // إسطبلي (مراجعة الجولة ٣٠، ن-3): خيل حُسبت رسومه ثم صار «ملك الإسطبل» يحفظ بدايته (previousBillingStart)، فإرجاعه إيواءً
        // تنطبق عليه قاعدة ق-3 نفسها، ويُحكم على الشهر الحالي بدوراته المحسوبة من بدايته؛ لا التفاف بحفظتين.
        const basis = feeChangeBasis(s, old, d.status, billingStart), wasBilled = basis.billed;
        // إسطبلي (D-130، P-004): مفتاح «تغيير رسوم الإيواء». رسوم خيل جديد من «إضافة الخيل»، ومثله أول رسوم لخيل كان «ملك الإسطبل» ولم تُحسب عليه رسوم (D-143).
        if (changed && (old.status !== "private" || wasBilled)) ensure(can(a, "boardingFees"), stoppedText(a, "boardingFees"));
        const asked = d.feeFromMonth === undefined || d.feeFromMonth === null || d.feeFromMonth === "" ? undefined : d.feeFromMonth;
        const from = !changed || !wasBilled ? month : asked ?? addMonths(month, 1);
        if (changed && wasBilled) {
          const problem = feeFromProblem(basis.state, basis.horse, from, today);
          ensure(!problem, problem);
        }
        boardingHistory = nextBoardingHistory(old, boardingFee, billingPolicy, from, today);
        // خيل له كشف: دورة الشهر الحالي مجمّدة أعلاه بالرسوم السابقة؛ إن سرت الجديدة منه (ولا دفعة عليه) تُحسب بها.
        if (changed && wasBilled && from === month && old.accountVersion)
          old.accountCycles = ((old.accountCycles || []) as Row[]).filter((c) => String(c.dueDate).slice(0, 7) !== month);
      }
      // إسطبلي (الجولة ٢٦، ح-4): لا تبقى «الحالة السابقة» من أرشيف قديم على خيل غير مؤرشف.
      const { previousStatus: _archivedStatus, openingBalance: _oldOpening, ...current } = old || ({} as Row);
      const handedOver = !!old && String(old.ownerId ?? "") !== String(owner.id ?? "");
      put(s, "horses", {
        ...current,
        ...(formId ? { formId } : {}),
        ...(openingBalance ? { openingBalance } : {}),
        billingPolicy,
        paymentTiming,
        ...(timingHistory ? { timingHistory } : {}),
        ...(d.status === "private" && old && old.status !== "private" && old.dueDate ? { previousBillingStart: old.dueDate } : {}),
        boardingHistory,
        id,
        name: required(d.name, "اسم الخيل"),
        ownerId: owner.id,
        ownerName: owner.displayName,
        registrationNum: text(d.registrationNum),
        entryDate: date(d.entryDate),
        // إسطبلي (الجولة ٢٦، ح-2): بداية الاحتساب اختيار مالك الإسطبل في الطريقتين؛ لا يُستبدل بتاريخ الدخول في «بعدد أيام الإقامة».
        dueDate: d.status === "private" ? "" : billingStart,
        status: d.status,
        boardingFee,
        feeding,
        ...(feedingHistory ? { feedingHistory } : {}),
        notes: text(d.notes),
        photoURL: horsePhoto(d.photoURL ?? old?.photoURL ?? "", old?.photoURL),
        createdAt: old?.createdAt ?? now,
        // إسطبلي (D-148): يوم صار الخيل لمالكه الحالي، لبطاقة خدماته (ownerCharges). ومن سبقه في مجموعة ownerPeriods التي لا يقرؤها.
        // `chargesBefore`: ما كان في سجل خدماته وقت البيع، بعدده لا بوقته. و`ownershipVersion` رقم نسخة الملكية (owner-guard.ts).
        ...(handedOver ? { ownerSince: today, chargesBefore: (old!.serviceCharges || []).length, ownershipVersion: ownershipVersion(s, old!) + 1 } : {}),
        updatedAt: now,
      });
      refreshFeedItemLabels([find(s, "horses", id)], s.mealTypes);
      // إسطبلي (الجولة ٣٠، ق-1): رسوم الأشهر المقفلة التي صار الكشف يطالب بها تُعترف في الشهر الحالي، والمعترف بها في شهر
      // مقفل تبقى. ونقل البداية إلى ما بعد شهر مقفل حُسبت رسومه يُرفض (يُسقط من الكشف مبلغًا في تقرير محفوظ).
      {
        const saved = find(s, "horses", id);
        // إسطبلي (الجولة ٣١، م١٣، وم-3 بحكم المدير): أثر تصحيح تاريخ الدخول وحده (الحفظ نفسه بتاريخ الدخول القديم مقابل الجديد).
        // يُرفض فقط إن غيّر مطالبة شهر عليه تخصيص دفعة (ENTRY_DATE_PAID_MONTH)؛ والأشهر المقفلة يحرسها priorBoardingPlan أدناه
        // (CLOSED_CLAIM_CHANGED). تغيير محصور في أشهر مفتوحة غير مدفوعة يُقبل. كان: أي تغيير في الكشف بعد أول دفعة يُرفض.
        if (old && saved.entryDate !== old.entryDate && receipted) {
          const unchanged = { ...saved, entryDate: old.entryDate };
          const monthOf = (x: { cycleKey?: string; dueDate: string }) => String(x.cycleKey || x.dueDate).slice(0, 7);
          const before = horseAccount({ ...s, horses: s.horses.map((x) => (x.id === id ? unchanged : x)) }, unchanged, today, undefined, ALL_OWNERS).items;
          const after = horseAccount(s, saved, today, undefined, ALL_OWNERS).items;
          const claim = (items: typeof after, m: string) => money(items.filter((x) => monthOf(x) === m).reduce((n, x) => n + x.amount, 0));
          const paidMonths = [...new Set(before.filter((x) => x.paid > 0).map(monthOf))];
          ensure(paidMonths.every((m) => claim(before, m) === claim(after, m)), ENTRY_DATE_PAID_MONTH);
        }
        const plan = priorBoardingPlan(s, old, saved, today);
        ensure(!plan.problem, plan.problem);
        // إسطبلي (الجولة ٣١، الإصلاح الرابع، حكم المدير A، يحل محل قاعدة الإصلاح الثالث ٤): الموظف لا يحفظ تعديلًا لخيل قائم يغيّر،
        // لأي مالك، مجموع ما حلّ موعده: زيادةً أو نقصًا أو نقلًا. كان: النقص وحده (billingStartDrop على الخيل)، فتغيير المالك (600) وتصحيح
        // الدخول (160 ← 310) يمران.
        // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-١): المقارنة بندًا ببند (horseStatementChange)، لا مجموع المالك.
        if (old && a.role === "employee") {
          // إسطبلي (D-130): من فُتح له «نقل خيل عليه مبلغ» يتغيّر كشفه بالنقل و«رصيد سابق» وحدهما؛ أي زيادة ثانية في الحفظ نفسه تُرفض كما كانت.
          const base = can(a, "horsesWithBalance") ? { ...old, ownerId: saved.ownerId, openingBalance: saved.openingBalance } : old;
          const change = horseStatementChange(s, base, saved, today);
          ensure(change <= 0, employeeChangesDue(change));
        }
        if (plan.entries.length) saved.priorBoarding = plan.entries;
        else delete saved.priorBoarding;
        // إسطبلي (T-091، خصوصية): فترات الملاك السابقين (الاسم والمعرّف والحصص) لا تُحفظ على وثيقة الخيل التي يقرؤها مالكه الجديد،
        // بل في مجموعة ownerPeriods. على الخيل مجموع ما أُخذ من كل بند فقط (priorOwnerShares) ليحسب المالك الحالي كشفه.
        if (handedOver) recordHandover(s, saved, old!, today, now);
        if (ownerChanged) {
          const row = s.ownerPeriods.find((x) => x.id === id)!, all = [...row.periods, ...(transferPeriod ? [transferPeriod] : [])] as Row[];
          row.periods = all;
          const prior = priorOwnerShares(all, String(saved.ownerId ?? ""));
          if (prior) saved.priorOwnerShares = prior; else delete saved.priorOwnerShares;
          // إسطبلي (T-153، P-008): نسخة المصروفات على وثيقة الخيل بأسمائها كما يراها مالكه الجديد.
          if (saved.accountExtras) saved.accountExtras = ownerCopies(s, saved);
        } else if (old?.priorOwnerShares) saved.priorOwnerShares = old.priorOwnerShares;
      }
      // إسطبلي (الجولة ٣٢، N-09، حكم المدير): الحجوزات المؤكدة لهذا الخيل تنتقل مع الخيل إلى مالكه الجديد (يراها في «حجوزاتي»، ورسومها
      // على كشفه). الطلب المعلّق يبقى باسم من طلبه فلا يُؤكَّد (BOOKING_OWNER_CHANGED)، ولا يراه أحد المالكين؛ الإدارة ترفضه.
      // إسطبلي (D-021): «keep» الحجوزات تبقى باسم المالك القديم ورسومها عليه (bookingIds في فترته)؛ «move» تنتقل كما كانت.
      if (ownerChanged || (noOwner && old?.ownerId)) cancelPendingOnTransfer(s, id!, String(old!.ownerId ?? ""), a, now);
      // إسطبلي (T-091): الحجز الباقي باسم المالك القديم يُعلَّم (keptWithOwner)، فيلغيه صاحبه ويغيّر موعده ويُشعَر به هو.
      if (ownerChanged && transferChoice === "keep" && transferPeriod)
        for (const b of s.bookings || [])
          if (transferPeriod.bookingIds.includes(String(b.id)) && OPEN_BOOKING.includes(b.status)) Object.assign(b, { keptWithOwner: true, updatedAt: now });
      const keptByPrevious = ownerChanged ? bookingsKeptByPrevious(s, old!) : new Set<string>();
      if (ownerChanged && transferChoice === "move")
        s.bookings = (s.bookings || []).map((b) =>
          // إسطبلي (T-153، D-021 «حكم محمد 26 ديس»): القادم وحده ينتقل، بلا بيانات صاحبه السابق. ما فات يبقى باسمه، ومبلغه يتبع الاختيار، وإلغاؤه بلا إشعار له
          // إن صار المبلغ على غيره (moneyMoved). كان (الجولة ٣٢، R-1/R-2) كل حجز أمواله على كشف الخيل ينتقل.
          // إسطبلي (T-036): عدد التنبيه في النموذج يعدّ الحجوزات الجاية برسوم (ownerTransferNeed في owner-transfer.ts).
          // إسطبلي (T-091، مراجعة): حجز بقي باسم مالك أسبق («keep» في نقل سابق) لا ينتقل: يبقى له ورسومه على كشفه.
          b.horseId === id && bookingMovesWithHorse(b, now) && !keptByPrevious.has(String(b.id)) ? bookingForNewOwner(s, find(s, "horses", id), b, now) : b);
      // إسطبلي (T-157): حجز فات وبقي باسم صاحبه ومبلغه انتقل: علامة بلا اسم، فلا تقول «حجوزاتي» إن الرسوم عليه.
      if (ownerChanged) markMovedMoney(s, find(s, "horses", id), today);
      // إسطبلي (الجولة ٢٩، مراجعة ن-4): طلب تغيير الموعد المفتوح يُغلق إن تغيّر موعد الخيل أو حالته أو مالكه.
      closeStaleTimingRequests(s, id, now);
      ownerId = owner.id;
      break;
    }
    case "horse.checkout": {
      const h = find(s, "horses", id);
      ensure(h.status !== "archived", "الخيل مؤرشف");
      ensure(EXIT_REASONS.includes(d.exitReason), "حدد سبب الخروج");
      // «سبب آخر» يُكتب؛ وبقية الأسباب بلا نص، فلا يبقى نص كُتب ثم تغيّر السبب.
      const exitNote = d.exitReason === "other" ? required(d.exitNote, "سبب الخروج") : "";
      const exit = date(d.exitDate);
      ensure(
        exit <= today && (!h.entryDate || exit >= h.entryDate),
        "الخروج يجب أن يكون بين الدخول واليوم",
      );
      ensure(exit >= earliestExit(h), EXIT_BEFORE_RETURN);
      assertOpenFrom(s, exit);
      // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٢): إخراج بتاريخ اليوم تسجيل؛ وبتاريخ سابق من الموظف يمر بحارس الحكم A: إن غيّر لأي مالك
      // مجموع ما حلّ موعده يُرفض بالرسالة نفسها (كان: 600 ← 38.71).
      // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-١): بندًا ببند (statementSnapshot) على هذا الخيل، لا مجموع كل مالك.
      const dueBefore = a.role === "employee" && exit < today ? statementSnapshot(s, [h], today) : null;
      // إسطبلي (D-107): دافع رسوم شهر الخروج مقدّمًا: مالك الإسطبل أو نائبه يختار كل مرة.
      const prepaid = prepaidExit(s, h, exit, today);
      if (prepaid) {
        ensure(can(a, "horsesWithBalance"), why(a, "horsesWithBalance", PREPAID_EXIT_ADMIN));
        ensure(PREPAID_EXIT_CHOICES.includes(d.prepaidExit), PREPAID_EXIT_CHOOSE);
      }
      const was = structuredClone(h);
      reverseFeedingPortions(s, h, day => day > exit, c.requestId, now,
        "تصحيح استهلاك بعد تاريخ خروج الخيل");
      ensure(!h.stayPeriods?.at(-1)?.exitDate, "فترة الإقامة مغلقة بالفعل");
      h.stayPeriods = staysUntil(h, exit);
      dropSessionsAfterExit(h, exit, now);
      if (prepaid) applyPrepaidExit(h, prepaid, d.prepaidExit, a.uid, now);
      h.previousStatus = h.status;
      Object.assign(h, {
        status: "archived",
        exitDate: date(d.exitDate),
        exitReason: d.exitReason,
        exitNote,
        updatedAt: now,
        // ما عاد من التغذية بهذا الخروج وحده (returnedByExit).
        exitRequestId: c.requestId,
      });
      keepPriorBoarding(s, was, h, today);
      closeStaleTimingRequests(s, h.id, now);
      // إسطبلي (الجولة ٣٢، N-08، الصف 4): حجوزاته المؤكدة بعد تاريخ الخروج تُلغى بلا رسوم ويُبلَّغ أصحابها.
      // إسطبلي (الجولة ٣٣): المؤكدة والمعلّقة في يوم الخروج أو بعده، بلا حضور مسجّل (حكم المدير ومراجعة ٥ و٦).
      cancelBookingsAfterExit(s, h, exit, a, now);
      if (dueBefore) { const change = statementChange(dueBefore, statementSnapshot(s, [h], today)); ensure(change <= 0, employeeChangesDue(change)); }
      ownerId = h.ownerId;
      break;
    }
    case "horse.restore": {
      const h = find(s, "horses", id);
      ensure(h.status === "archived", "الخيل غير مؤرشف");
      ensure(
        today >= businessDay(h.exitDate),
        "تاريخ الخروج المسجل بعد اليوم؛ صحح التاريخ قبل الاستعادة",
      );
      // إسطبلي (D-125، ٢٢ ديسمبر): الاستعادة تسأل عن تاريخ الرجوع كالدخول والخروج. كان اليوم دائمًا، فخيل أُخرج بالخطأ أمس يضيع يومه من الحساب.
      ensure(d.entryDate, RETURN_DATE_REQUIRED);
      const back = date(d.entryDate);
      ensure(back >= businessDay(h.exitDate) && back <= today, RETURN_DATE_RANGE);
      assertOpenFrom(s, back);
      // كالإخراج: رجوع بتاريخ اليوم تسجيل؛ وبتاريخ سابق من الموظف لا يغيّر مبلغًا في الكشف عمّا لو رجع اليوم.
      if (a.role === "employee" && back < today) {
        const view = (day: string) => { const copy = structuredClone(s), x = find(copy, "horses", id); restoreHorse(copy, x, day, now); return statementSnapshot(copy, [x], today); };
        const change = statementChange(view(today), view(back));
        ensure(change <= 0, employeeChangesDue(change));
      }
      const was = structuredClone(h);
      restoreHorse(s, h, back, now);
      keepPriorBoarding(s, was, h, today);
      ownerId = h.ownerId;
      break;
    }
    case "horse.photo": {
      // الصورة وحدها: لا اسم ولا رسوم ولا تغذية، مهما أُرسل في الطلب.
      const h = s.horses.find((x) => x.id === id && String(x.ownerId || "") === (a.ownerRecordId || a.uid));
      ensure(h, "الخيل غير موجود ضمن الخيل المسجلة");
      ensure(h.status !== "archived", "الخيل مؤرشف");
      ensure(typeof d.photoURL === "string", "صورة الخيل غير صالحة أو حجمها كبير");
      h.photoURL = horsePhoto(d.photoURL, h.photoURL);
      // حقلا الصورة القديمان: لا يبقيان خلف صورة أُزيلت.
      delete h.imageURL; delete h.imageUrl;
      h.updatedAt = now;
      ownerId = h.ownerId;
      break;
    }
    case "meal.save": {
      const old = c.id || revived ? find(s, "mealTypes", id) : null;
      if (revived) relist(old!);
      else ensure(archivedTwin(s.mealTypes.filter((m) => m.id !== id), d.name, d.unit) === undefined, ITEM_NAME_ARCHIVED);
      const name = required(d.name, "اسم الصنف");
      ensure(
        !s.mealTypes.some(
          (m) =>
            m.id !== id && listedItem(m) &&
            itemKey(m.name) === itemKey(name) &&
            itemKey(m.unit) === itemKey(d.unit),
        ),
        "هذا الصنف موجود؛ استخدم «المالية» ثم «مشتريات المخزون» ثم «شراء» باسم الصنف",
      );
      const similar = similarItems(s.mealTypes.filter(listedItem), name, id);
      ensure(
        !similar.length || d.confirmSimilar === true,
        `يوجد صنف مشابه: ${similar.map((m) => m.name).join("، ")}. راجع الأصناف أو أكد أنه صنف مختلف`,
      );
      const itemKind = d.itemKind ?? old?.itemKind ?? "feed";
      ensure(["feed","supply"].includes(itemKind), "اختر التغذية أو المستلزمات");
      if (old && itemKind !== (old.itemKind || "feed")) {
        const usesItem = (plans: Record<string,any>[] = []) => plans.some(f => f.mealTypeId === id);
        const linked = s.horses.filter(h => usesItem(h.feeding) || usesItem(feedingAtDate(h,today)) ||
          h.feedingHistory?.some((v:Row) => v.from > today && usesItem(v.feeding)));
        ensure(!linked.length, "هذا الصنف مرتبط ببرامج تغذية الخيل: " + linked.map(h=>h.name).join("، ") + ". أزله منها أولًا، ثم غيّر التصنيف.");
        ensure(!s.inventoryTransactions.some(t => t.mealTypeId === id && !t.itemKind && t.type === "remove"),
          "راجع تصنيف حركات الصرف القديمة لهذا الصنف قبل تغيير التصنيف.");
      }
      ensure(old || d.currentStock==null || Number(d.currentStock)===0,"سجّل الصنف أولًا، ثم أضف الكمية من الشراء أو الجرد.");
      const measure = feedingMeasure({ ...old, ...d });
      if (old?.autoFeedingFrom || old?.feedBatches) {
        const oldMeasure = feedingMeasure(old);
        ensure(d.unit === old.unit && measure.unit === oldMeasure.unit && measure.unitsPerPurchaseUnit === oldMeasure.unitsPerPurchaseUnit,
          "لا يمكن تغيير وحدة صنف مرتبط بدفعات أو صرف تلقائي؛ أنشئ صنفًا مستقلًا للوحدة الجديدة");
      }
      put(s, "mealTypes", {
        ...old,
        id,
        name,
        itemKind,
        unit: required(d.unit, "الوحدة"),
        // Prices come from purchases; a new item starts without one. Legacy
        // items without purchase lots keep their earlier editable price.
        pricePerUnit: !old ? 0 : old.feedBatches ? old.pricePerUnit : num(d.pricePerUnit ?? old.pricePerUnit ?? 0, "سعر الوحدة"),
        feedingUnit: d.feedingUnit
          ? required(d.feedingUnit, "وحدة التغذية")
          : measure.unit,
        feedingUnitsPerPurchaseUnit: num(
          d.feedingUnitsPerPurchaseUnit ?? measure.unitsPerPurchaseUnit,
          "عدد وحدات التغذية في وحدة الشراء",
          0.001,
        ),
        minThreshold: num(d.minThreshold, "حد التنبيه"),
        currentStock: old?.currentStock ?? 0,
      });
      refreshFeedItemLabels(s.horses.filter((h) => h.feeding?.some((f: Row) => f.mealTypeId === id)), s.mealTypes);
      break;
    }
    case "stock.purchase": {
      const m = find(s, "mealTypes", id),
        amount = num(d.amount, "كمية الشراء", 0.01);
      if (m.archived) relist(m);
      const total = money(num(d.total, "إجمالي المبلغ المدفوع", 0.01)),
        paidAt = date(d.paidAt);
      ensure(total <= 1000000, "قيمة الشراء تتجاوز حد العملية");
      ensure(paidAt <= today, "لا يمكن تسجيل شراء بتاريخ مستقبلي");
      assertOpenPeriod(s, paidAt);
      // إسطبلي (D-139): «شراء آجل». نسخة أقدم من التطبيق لا ترسل `payment`: مدفوع كما كان. `paidAt` تاريخ الشراء في الحالتين.
      const later = d.payment === "later";
      ensure(d.payment === undefined || later || d.payment === "now", "حدد هل دُفعت الفاتورة وقت الشراء");
      // إسطبلي (D-134، الحكم 5): شهر الشراء شهر تاريخه؛ «الفترة» التي ترسلها نسخة أقدم من التطبيق لا تُقرأ.
      const costPeriod = purchasePeriod(paidAt);
      ensure(!accountingStart(s) || paidAt >= accountingStart(s), "تاريخ السداد يسبق بداية الحسابات");
      ensure(
        later || ["bank", "cash", "card", "other"].includes(d.method),
        "حدد طريقة الدفع",
      );
      const expenseId = c.requestId + "_purchase",
        paymentId = c.requestId + "_payment";
      ensure(
        !s.expenses.some((e) => e.id === expenseId) &&
          !s.expensePayments.some((p) => p.id === paymentId),
        "عملية الشراء مسجلة بالفعل",
      );
      const supplier=text(d.supplier), invoiceNumber=text(d.invoiceNumber);
      ensure(!invoiceNumber || supplier, 'حدد المورد مع رقم الفاتورة');
      ensure(!later || supplier, PURCHASE_SUPPLIER_REQUIRED);
      ensure(!invoiceNumber || !s.inventoryTransactions.some(t=>t.movementKind==='purchase' &&
        itemKey(t.supplier||'')===itemKey(supplier) && itemKey(t.invoiceNumber||'')===itemKey(invoiceNumber)), 'هذه الفاتورة مسجلة للمورد بالفعل');
      ensure(invoiceNumber || d.confirmSimilar===true || !s.inventoryTransactions.some(t=>t.movementKind==='purchase' &&
        t.mealTypeId===id && t.paidAt===paidAt && t.amount===amount && t.total===total),
        'يوجد شراء بنفس الصنف والكمية والمبلغ والتاريخ؛ راجع السجل أو أكد أنه شراء مستقل');
      const shortageValuation=purchaseFeedBatch(m,c.requestId,amount,total,now,s.inventoryTransactions);
      m.currentStock = stockPrecision(Number(m.currentStock || 0) + amount);
      // Latest purchase rate is used only for the open month's estimate; the invoice keeps its exact total.
      const priceBefore = m.pricePerUnit;
      m.pricePerUnit = Number((total / amount).toFixed(8));
      const purchase = {
        stockTransactionId: c.requestId,
        mealTypeId: m.id,
        mealName: m.name,
        quantity: amount,
        unit: m.unit,
        unitPrice: m.pricePerUnit,
      };
      s.expenses.push({
        id: expenseId,
        name: "شراء " + m.name,
        cost: total,
        frequency: "once",
        expenseKind: "feed_purchase",
        expenseCategory: "other",
        allocationScope: "all_active",
        chargedTo: "stable",
        horseIds: [],
        allocations: {},
        collectedHorseIds: [],
        incurredAt: paidAt,
        costPeriod,
        lockedForPayments: true,
        ...purchase,
        ...(later ? { payLater: true, supplier, ...(invoiceNumber ? { invoiceNumber } : {}) } : {}),
        createdAt: now,
        updatedAt: now,
      });
      if (!later) s.expensePayments.push({
        id: paymentId,
        expenseId,
        expenseName: "شراء " + m.name,
        amount: total,
        period: costPeriod,
        paidAt,
        expenseKind: "feed_purchase",
        cashCategory: "inventory",
        status: "paid",
        method: d.method,
        notes: text(d.notes),
        stockTransactionId: c.requestId,
        performedBy: a.uid,
        createdAt: now,
      });
      s.inventoryTransactions.push({
        id: c.requestId,
        mealTypeId: m.id,
        mealName: m.name,
        type: "add",
        movementKind: "purchase",
        supplier, invoiceNumber,
        ...(shortageValuation ? {shortageValuation} : {}),
        costPeriod,
        amount,
        total,
        paidAt,
        ...(later ? { payLater: true } : { method: d.method, paymentId }),
        expenseId,
        unitPrice: m.pricePerUnit,
        unit: m.unit,
        reason: text(d.notes) || (later ? "شراء آجل" : "شراء مدفوع"),
        balance: m.currentStock,
        performedBy: a.uid,
        createdAt: now,
      });
      // فاتورة بتاريخ أقدم من آخر فاتورة: سعر الصنف يبقى سعر الأحدث بتاريخها (latestBill).
      if (latestBill(s, m.id)?.id !== c.requestId) m.pricePerUnit = priceBefore;
      break;
    }
    case "stock.purchase.correct": {
      const original = find(s, "inventoryTransactions", id);
      ensure(original.movementKind === "purchase", "اختر عملية الشراء الأصلية من سجل المخزون");
      // إسطبلي (D-128، P-053): الموظف يصحّح شراءً سجّله هو في اليوم نفسه، وفي شهر مفتوح (فلا تسوية من الموظف).
      if (a.role === "employee") { const problem = staffPurchaseProblem(s, a, original, now); ensure(!problem, problem); }
      const currentId = original.latestCorrectionId || original.id;
      ensure(d.expectedCorrectionId === currentId, "تغيرت عملية الشراء؛ افتح سجل الحركات من جديد");
      const previous = find(s, "inventoryTransactions", currentId);
      const oldQuantity = Number(previous.correctedQuantity ?? original.amount);
      const oldTotal = Number(previous.correctedTotal ?? original.total);
      const amount = num(d.amount, "كمية الشراء الصحيحة", 0.01);
      const total = money(num(d.total, "إجمالي المبلغ الصحيح", 0.01));
      ensure(total <= 1000000, "قيمة الشراء تتجاوز حد العملية");
      const reason = required(d.reason, "سبب تصحيح الشراء");
      ensure(amount !== oldQuantity || total !== oldTotal, "لم تتغير الكمية أو المبلغ");
      const meal = find(s, "mealTypes", original.mealTypeId);
      ensure(meal.unit === original.unit, "تغيرت وحدة الصنف؛ راجع وحدة الشراء قبل التصحيح");
      const expense = find(s, "expenses", original.expenseId);
      // إسطبلي (D-139): شراء آجل: لا سداد معه، وسداد المورد منفصل (expense.pay).
      const later = original.payLater === true, payment = later ? undefined : find(s, "expensePayments", original.paymentId);
      ensure(expense.stockTransactionId === id && (!payment || (payment.stockTransactionId === id && payment.status === "paid")), "روابط الشراء والسداد تحتاج مراجعة؛ لم يُحفظ التصحيح");
      // قاعدة واحدة وشهره مفتوح أو مقفل (D-134): المبلغ الصحيح لا ينزل تحت ما سُدّد للمورد فعلًا، فلا يُسجَّل استرداد نقدي لم يؤكده أحد.
      ensure(!later || total >= supplierPaid(s, expense.id), PURCHASE_BELOW_PAID);
      ensure(!s.inventoryTransactions.some(t => t.id === c.requestId), "معرف التصحيح مستخدم");
      // An actual physical count supersedes every earlier quantity movement.
      const { reconciled, quantityDelta, stockDelta, balance } = correctedPurchaseStock(s, original, amount);
      ensure(balance >= 0, "التصحيح يجعل المتوفر سالبًا؛ اجرد المخزون أولًا ثم صحح الشراء");
      const delta = money(total - oldTotal);
      const originalPeriod = purchasePeriod(original.paidAt);
      const closed = s.financialPeriods.some(p => p.id === originalPeriod && p.closed);
      const record: Row = { id:c.requestId, mealTypeId:meal.id, mealName:meal.name,
        movementKind:"purchase_correction", type:stockDelta < 0 ? "remove" : "add", amount:Math.abs(stockDelta),
        stockDelta, quantityDelta, correctedQuantity:amount, correctedTotal:total,
        previousQuantity:oldQuantity, previousTotal:oldTotal, originalPurchaseId:id, previousCorrectionId:currentId,
        reason, performedBy:a.uid, createdAt:now, paidAt:original.paidAt, unit:original.unit,
        balance, settlementPeriod:closed ? today.slice(0,7) : originalPeriod,
        stockCountPreserved:reconciled, cashDelta:delta, closedPeriodSettlement:closed,
        previousExpense:structuredClone(expense), ...(payment ? {previousPayment:structuredClone(payment)} : {}) };
      const batchCorrection=correctFeedBatch(s,meal,id,amount,total,stockDelta,c.requestId,today);
      if(batchCorrection)record.batchCorrection=batchCorrection;
      if (closed && delta !== 0) {
        const expenseId=c.requestId+"_adjustment", paymentId=c.requestId+"_payment";
        ensure(!s.expenses.some(e=>e.id===expenseId)&&!s.expensePayments.some(p=>p.id===paymentId),"التسوية مسجلة بالفعل");
        s.expenses.push({id:expenseId,name:"تسوية شراء "+meal.name,cost:delta,frequency:"once",
          incurredAt:today,expenseKind:"feed_purchase",expenseCategory:"other",allocationScope:"all_active",
          chargedTo:"stable",horseIds:[],allocations:{},collectedHorseIds:[],lockedForPayments:true,
          stockTransactionId:id,purchaseAdjustment:true,mealTypeId:meal.id,createdAt:now,updatedAt:now});
        // شراء آجل: لم يتحرك نقد، فلا سداد مع التسوية؛ الباقي للمورد من إجمالي الفاتورة الصحيح (supplierBill).
        if (later) s.expenses.at(-1)!.payLater = true;
        else s.expensePayments.push({id:paymentId,expenseId,expenseName:"تسوية شراء "+meal.name,amount:delta,
          paidAt:today,period:today.slice(0,7),status:"paid",method:payment!.method,expenseKind:"feed_purchase",
          cashCategory:"inventory",stockTransactionId:id,purchaseAdjustment:true,notes:reason,performedBy:a.uid,createdAt:now});
        record.adjustmentExpenseId=expenseId;if (!later) record.adjustmentPaymentId=paymentId;
      } else if (!closed) {
        expense.cost=money(total-foldSettlements(s,original,originalPeriod,{uid:a.uid,at:now,correctionId:c.requestId,reason}));
        expense.quantity=amount;expense.unitPrice=Number((total/amount).toFixed(8));expense.updatedAt=now;
        // شراء آجل: فاتورته وحدها تتغير، فيتغير المستحق للمورد ولا يتغير «المدفوع».
        if (payment) { payment.amount=expense.cost;payment.correctedAt=now;payment.correctionId=c.requestId; }
      }
      meal.currentStock=balance;
      if(latestBill(s,meal.id)?.id===id) meal.pricePerUnit=Number((total/amount).toFixed(8));
      original.latestCorrectionId=c.requestId;
      s.inventoryTransactions.push(record);
      break;
    }
    case "stock.reconcile": {
      const meal = find(s, "mealTypes", id);
      ensure(listedItem(meal), ITEM_ARCHIVED);
      const actual = num(d.actualQuantity, "الكمية الفعلية");
      const reason = required(d.reason, "سبب فرق الجرد");
      const activating = !meal.autoFeedingFrom;
      ensure(!activating || d.activate === true,
        "أكد تفعيل الصرف التلقائي من المتوفر فعليًا");
      const before = Number(meal.currentStock || 0), delta = stockPrecision(actual - before);
      startPricedStock(s, meal, d, a, now);
      // إسطبلي (مراجعة الجولة السادسة): جرد يرفع رصيدًا سالبًا: صرف ذلك العجز سُجّل بآخر سعر شراء، فما تبيّن أنه لم يُصرف يُعاد بالسعر نفسه ولا يُسأل عنه.
      // كان «بلا سعر»، وسعر آخر يُدخل له يترك فرقًا في الصافي (3.8 كيس بـ41.67: يُعاد 158.33 لا 37.96).
      const shortage = before < 0 && actual > before ? stockPrecision(Math.min(0, actual) - before) : 0, shortagePrice = Number(meal.pricePerUnit) || 0;
      const shortageCents = Math.round(before * shortagePrice * 100) - Math.round(Math.min(0, actual) * shortagePrice * 100);
      const beforeValue = batchStockValue(meal);
      let lost: FeedPortion[] = [];
      if(meal.feedBatches) {
        if(delta>0)addCountedStock(meal,c.requestId,stockPrecision(Math.max(0,actual)-Math.max(0,before)),now,d);
        else if(delta<0){const taken=takeFeedBatches(meal.feedBatches,Math.min(-delta,Math.max(0,before)),now);meal.feedBatches=taken.batches;lost=taken.portions;}
      }
      meal.currentStock = stockPrecision(actual);
      meal.autoFeedingFrom = meal.autoFeedingFrom || addFeedingDays(today, 1);
      // This count is an actual quantity now; the already elapsed part of today must not be deducted again.
      meal.autoFeedingThrough = today;
      meal.stockReconciledAt = now;
      for (const horse of s.horses.filter(h => h.feeding?.some((f: any) => f.mealTypeId === id)))
        if (!horse.feedingHistory?.length)
          horse.feedingHistory = [{ from: "0000-00-00", feeding: structuredClone(horse.feeding || []), createdAt: now }];
      s.inventoryTransactions.push({ id: c.requestId, mealTypeId: id, mealName: meal.name, unit: meal.unit,
        itemKind: meal.itemKind || "feed", type: delta < 0 ? "remove" : "add", movementKind: activating ? "feeding_activation" : "reconciliation",
        ...(meal.feedBatches ? { countCostCents: Math.round((beforeValue.value-batchStockValue(meal).value)*100) + (shortage ? shortageCents : 0),
          countUnpriced: beforeValue.unvalued !== batchStockValue(meal).unvalued || shortage > 0 && !shortagePrice,
          countUnpricedQuantity: stockPrecision(batchStockValue(meal).unvalued - beforeValue.unvalued + (shortagePrice ? 0 : shortage)) } :
          meal.pricePerUnit > 0 || !delta ? { countCostCents: Math.round(-delta * (meal.pricePerUnit || 0)*100) } : {}),
        // إسطبلي (مراجعة المحاسب، 11): ما نقص من كل دفعة شراء، ليتبعه تصحيح سعرها في شهر الجرد كالصرف اليدوي (correctFeedBatch).
        ...(lost.length ? { batchPortions: lost } : {}),
        amount: Math.abs(delta), delta, previousBalance: before, balance: meal.currentStock,
        reason, actualQuantity: actual, performedBy: a.uid, createdAt: now });
      break;
    }
    case "feeding.skip": {
      const horse = find(s, "horses", id);
      const day = date(d.date), mealTypeId = required(d.mealTypeId, "صنف التغذية");
      assertOpenPeriod(s, day);
      ensure(day.slice(0, 7) === today.slice(0, 7), "اختر موعدًا من الشهر الحالي");
      ensure(horsePresentOn(horse, day), "الخيل غير موجود بالإسطبل في هذا الموعد");
      const plan = feedingAtDate(horse, day).find(f => f.mealTypeId === mealTypeId);
      ensure(plan && feedingOnDate(plan, day), "لا توجد وجبة مجدولة لهذا الصنف في الموعد المحدد");
      ensure(!feedingSkipped(horse, mealTypeId, day), "تم تخطي هذه الوجبة بالفعل");
      const reason = required(d.reason, "سبب تخطي الوجبة");
      horse.feedingSkips = [...(horse.feedingSkips || []),
        { id: c.requestId, date: day, mealTypeId, reason, performedBy: a.uid, createdAt: now }];
      ensure(horse.feedingSkips.length <= 1000, "سجل استثناءات التغذية يحتاج ترحيلًا قبل المتابعة");
      reverseFeedingPortions(s, horse, date => date === day, c.requestId, now, reason, mealTypeId);
      break;
    }
    case "meal.delete":
      ensure(
        !s.horses.some((h) => h.feeding?.some((f: any) => f.mealTypeId === id)),
        "الصنف مرتبط بتغذية خيل",
      );
      ensure(
        find(s, "mealTypes", id).currentStock === 0,
        "يجب تصفير المتوفر من الصنف بحركة موثقة قبل الحذف",
      );
      // إسطبلي (العطل 68): بعد الحذف لا يبقى للصنف صفحة يُحدَّد منها سعر ما صُرف، فيبقى صافي الشهر غير مكتمل.
      ensure(!unpricedUse(s).some((x) => x.id === id), MEAL_USE_UNPRICED);
      // إسطبلي (T-132 ب، P-051): صنف له حركات يُؤرشف: يختفي من القوائم، ويبقى اسمه للأشهر السابقة وتصحيح مشترياته. بلا حركات يُحذف.
      if (s.inventoryTransactions.some((t) => t.mealTypeId === id)) Object.assign(find(s, "mealTypes", id), { archived: true, archivedAt: now, archivedBy: a.uid });
      else s.mealTypes = s.mealTypes.filter((x) => x.id !== id);
      break;
    case "stock.move": {
      const m = find(s, "mealTypes", id),
        amount = num(d.amount, "الكمية", 0.01);
      ensure(listedItem(m), ITEM_ARCHIVED);
      ensure(["add", "remove"].includes(d.type), "حدد نوع الحركة");
      const balance = stockPrecision(
        m.currentStock + (d.type === "add" ? amount : -amount),
      );
      ensure(balance >= 0, "الكمية تتجاوز المتوفر");
      if (d.type === "add") startPricedStock(s, m, d, a, now);
      let issue: Row | undefined;
      if (d.type === "remove") {
        const valuation = m.feedBatches ? takeFeedBatches(m.feedBatches, amount, now) : undefined;
        if (valuation) m.feedBatches = valuation.batches;
        issue = { id: c.requestId, itemKind: m.itemKind || "feed", movementKind: "manual_issue",
          batchCostCents: valuation?.valueCents ?? Math.round(amount * Number(m.pricePerUnit || 0) * 100),
          uncostedQuantity: valuation?.uncosted ?? (m.pricePerUnit > 0 ? 0 : amount),
          batchPortions: valuation?.portions ?? [] };
      } else if (m.feedBatches) {
        addCountedStock(m,c.requestId,stockPrecision(Math.max(0,balance)-Math.max(0,m.currentStock)),now,d);
      }
      m.currentStock = balance;
      s.inventoryTransactions.push({
        id: c.requestId,
        mealTypeId: id,
        mealName: m.name,
        unit: m.unit,
        ...issue,
        type: d.type,
        amount,
        reason: text(d.reason),
        balance,
        performedBy: a.uid,
        createdAt: now,
      });
      break;
    }
    case 'stock.value': {
      ensure(can(a, 'stockValue'), 'اعتماد قيمة المخزون القديم لمالك الإسطبل فقط');
      // إسطبلي (العطل 68، P-055): سعر ما صُرف بلا سعر في الأشهر المفتوحة، ولو حُذف الصنف. الكمية لا تتغيّر، وما في المخزن يُعتمد بأمره أدناه.
      if (d.consumed === true) {
        const item = unpricedUse(s).find((x) => x.id === id);
        ensure(item, STOCK_USE_PRICED);
        ensure(item.quantity === Number(d.expectedQuantity), 'تغيرت الكمية؛ افتح الاعتماد من جديد');
        const unitPrice = num(d.unitPrice, 'سعر الوحدة', .01), reason = required(d.reason, 'مرجع قيمة المخزون');
        const quantity = priceUnpricedUse(s, id!, unitPrice), meal = s.mealTypes.find((m) => m.id === id);
        if (meal && !(Number(meal.pricePerUnit) > 0)) meal.pricePerUnit = unitPrice;
        s.inventoryTransactions.push({ id: c.requestId, mealTypeId: id, mealName: item.name, movementKind: 'use_valuation', type: 'add', amount: 0, balance: Number(meal?.currentStock || 0),
          stockDeltaCents: 0, quantity, unitPrice, total: money(quantity * unitPrice), reason, performedBy: a.uid, createdAt: now });
        break;
      }
      const meal=find(s,'mealTypes',id);
      initializeFeedBatches(meal,now,s.inventoryTransactions);
      const batch=(meal.feedBatches as FeedBatch[]).find(b=>b.id===d.batchId && b.unvalued);
      ensure(batch && batch.remaining>0,'اختر مخزونًا غير مسعر');
      ensure(batch.remaining===num(d.expectedQuantity,'الكمية المعروضة'),'تغيرت الكمية؛ افتح الاعتماد من جديد');
      const quantity=num(d.quantity ?? batch.remaining,'كمية الدفعة القديمة',.00000001);
      ensure(quantity===stockPrecision(quantity),'دقة الكمية تتجاوز ثماني منازل عشرية');
      ensure(quantity<=batch.remaining,'الكمية تتجاوز المخزون غير المسعر');
      const receivedAt=date(d.receivedAt || today);
      ensure(receivedAt<=today,'تاريخ المخزون القديم لا يكون مستقبليًا');
      const total=money(num(d.total,'قيمة المتبقي',.01));
      const reason=required(d.reason,'مرجع قيمة المخزون');
      // Split only the remaining stock. Previously consumed, unvalued portions stay flagged.
      batch.quantity=stockPrecision(batch.quantity-quantity);batch.remaining=stockPrecision(batch.remaining-quantity);
      meal.feedBatches=(meal.feedBatches as FeedBatch[]).filter(b=>b.quantity>0);
      meal.feedBatches.push({id:c.requestId,receivedAt:receivedAt+'T00:00:00+03:00',quantity,remaining:quantity,valueCents:Math.round(total*100),remainingCents:Math.round(total*100)});
      s.inventoryTransactions.push({id:c.requestId,mealTypeId:id,mealName:meal.name,movementKind:'opening_valuation',type:'add',amount:0,balance:meal.currentStock,batchId:c.requestId,quantity,total,reason,performedBy:a.uid,createdAt:now});
      break;
    }
    case "expense.save": {
      const old = c.id ? find(s, "expenses", id) : null;
      ensure(!old?.payLater, PURCHASE_FROM_STOCK);
      noSalary(a, old, d);
      ensure(
        !old || !s.expensePayments.some((p) => p.expenseId === id),
        "المصروف مرتبط بسداد؛ أنشئ مصروفًا جديدًا للتغييرات",
      );
      // إسطبلي (T-132 ب، P-043): مصروف متكرر وشهر مفتوح للتعديل. «month»: مبلغ ذلك الشهر وحده، في لقطته، والسجل وبقية الأشهر كما هي.
      // «now»: السجل من الآن، والأشهر المفتوحة للتعديل كما هي (keepMonthEdits لا يلمسها، آخر الدالة).
      if (d.monthScope === "month") {
        // إسطبلي (D-130): مبلغ مصروف (P-043) في شهر فُتح للتعديل (P-049): المفتاحان معًا.
        for (const key of ["monthReopen", "expensesAmend"] as const) ensure(can(a, key), why(a, key, MONTH_EDIT_ADMIN));
        const month = required(d.month, "الشهر"), p = s.financialPeriods.find((x) => x.id === month);
        ensure(p && !p.closed && p.reopened && p.basis?.expenses, MONTH_NOT_REOPENED);
        const saved = (p!.basis.expenses as Row[]).find((x) => x.id === id);
        ensure(old && saved && saved.frequency !== "once", "المصروف غير متكرر");
        // هذا الفرع يخرج قبل حرّاس الأمر تحته، فدفعة مسجّلة من المالك تمنع هنا أيضًا (D-132)، في السجل أو في لقطة الشهر.
        ensure(!expenseHasReceipt(old!) && !expenseHasReceipt(saved!), "لا يمكن تعديل مصروف استُلم جزء منه");
        const cost = money(num(d.cost, "التكلفة", 0.01));
        p!.basis = { ...p!.basis, expenses: (p!.basis.expenses as Row[]).map((x) => x.id === id ? { ...x, cost, monthOnly: true, updatedAt: now } : x) };
        break;
      }
      if (old?.frequency === "once")
        assertOpenPeriod(s, businessDay(old.incurredAt || old.createdAt));
      const savedDay = old?.frequency === "once" ? businessDay(old.incurredAt || old.createdAt) : "";
      const given = d.frequency === "once" ? date(d.incurredAt || old?.incurredAt || businessDay(old?.createdAt) || today) : "";
      // إسطبلي (T-109، D-112): تاريخ في شهر مقفل يُحتسب اليوم ومعه تاريخه الأصلي. وتعديل لا يغيّر التاريخ يُبقي الاثنين؛ وتاريخ في شهر مفتوح يُحتسب فيه بلا تاريخ أصلي.
      const unchangedDay = !!given && given === savedDay;
      // إسطبلي (D-148، أحكام المراجعة، 10): كل مصروف جديد لمرة واحدة، وكل تاريخ يتغيّر، ولو كان شهره مفتوحًا للتعديل: لا كشف يعرض ما قبل البداية. وسجل قديم لم يتغيّر تاريخه يُعدَّل.
      ensure(!given || unchangedDay || !accountingStart(s) || given >= accountingStart(s), "التاريخ قبل بداية الحسابات");
      const forgotten = !!given && inClosedMonth(s, given);
      if (forgotten) assertCountedToday(s, given, today, d.countedMonth);
      const incurredAt = forgotten ? today : given, originalDate = forgotten ? given : old?.originalDate && unchangedDay ? String(old.originalDate) : "";
      if (given) assertShownMonth(incurredAt, d.countedMonth);
      ensure(
        !old || !expenseHasReceipt(old),
        "لا يمكن تعديل مصروف استُلم جزء منه",
      );
      ensure(
        ["once", "daily", "weekly", "monthly"].includes(d.frequency),
        "حدد التكرار",
      );
      const allocationScope =
        d.allocationScope || (d.horseIds?.length ? "selected" : "all_active");
      ensure(
        ["all_active", "selected"].includes(allocationScope),
        "حدد طريقة توزيع المصروف",
      );
      const ids =
        allocationScope === "all_active"
          ? []
          : [...new Set<string>(d.horseIds ?? [])];
      ensure(
        allocationScope !== "selected" || ids.length,
        "اختر الخيل المرتبطة بالمصروف",
      );
      ids.forEach((i) => find(s, "horses", i));
      ensure(!old || old.frequency === "once" || !expenseHasSavedMonth(s, id!) || (d.frequency === old.frequency &&
        (cashCategory({ ...old, ...d, expenseCategory: d.expenseCategory || old.expenseCategory }) === "salary") === (cashCategory(old) === "salary")), EXPENSE_KEEPS_KIND);
      const cost = money(num(d.cost, "التكلفة")); // إسطبلي: المبالغ بالهللة
      const expenseCategory =
        d.expenseCategory ||
        old?.expenseCategory ||
        (cashCategory({ ...d, expenseKind: "operating" }) === "salary"
          ? "salary"
          : "other");
      ensure(
        ["salary", "other"].includes(expenseCategory),
        "حدد تصنيف المصروف",
      );
      const matchedFeed = expenseFeedMeal(d, s.mealTypes);
      ensure(old || (d.expenseKind!=='feed_purchase' && !s.mealTypes.some(m=>
        [itemKey(m.name),itemKey('شراء '+m.name)].includes(itemKey(d.name)))),
        'شراء المخزون يسجل من مشتريات المخزون في المصروفات، لمنع تكرار الفاتورة');
      const expenseKind =
        d.expenseKind || (matchedFeed ? "feed_purchase" : "operating");
      ensure(
        ["operating", "feed_purchase"].includes(expenseKind),
        "حدد نوع المصروف",
      );
      ensure(
        expenseKind !== "feed_purchase" || matchedFeed,
        "اختر صنف التغذية المرتبط بالمشتريات",
      );
      const chargedTo =
        d.chargedTo ||
        (d.frequency === "once" && ids.length && expenseKind === "operating"
          ? "owner"
          : "stable");
      // إسطبلي (D-141): مصروف لمرة واحدة شهره تاريخ وقوعه وحده. كان شهر البداية المخفي في النموذج يجعل فاتورة نوفمبر المسجلة من ديسمبر صفرًا.
      const startMonth = d.frequency === "once" ? "" : d.startMonth || old?.startMonth || "";
      if (startMonth) monthlyExpense({ id: "validation", cost: 0 }, startMonth);
      ensure(["stable", "owner"].includes(chargedTo), "حدد من يتحمل المصروف");
      // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٨): بعد تسجيل المصروف لا يغيّر الموظف من يتحمله (الإسطبل ↔ المالك)، ولا يعدّل بند
      // «مصروفات على المالك» (المبلغ والخيل والتاريخ). حذفه لمالك الإسطبل أصلًا (expense.delete). مصروف الإسطبل يبقى كما هو.
      // إسطبلي (D-128، P-044): إلا فاتورة «على المالك» سجّلها هو في اليوم نفسه بلا دفعة عليها؛ وتبقى «على المالك» بعد التعديل.
      const limited = !can(a, "expensesAmend"), billedByStaff = limited && !!old && ownerBilledExpense(old);
      if (billedByStaff) {
        ensure(chargedTo === "owner" && d.paidBy !== "owner_direct", why(a, "expensesAmend", EXPENSE_OWNER_BILLED_STAFF));
        const problem = staffOwnerBilledProblem(s, a, old!, now);
        ensure(!problem, why(a, "expensesAmend", problem));
        // تصفير المبلغ حذف باسم آخر، والحذف لمالك الإسطبل ونائبه (P-045).
        ensure(cost > 0 || Number(old!.cost || 0) === 0, why(a, "expensesAmend", "حذف المصروف لمالك الإسطبل فقط"));
      } else if (limited && old) ensure(chargedTo !== "owner", why(a, "expensesAmend", EXPENSE_OWNER_BILLED_STAFF));
      // إسطبلي (العطل 8، D-032 بنص أمجد ٢١ ديسمبر: «وما يقدر يغيّر مبلغ مسجّل»): مصروف الإسطبل المسجّل كذلك لا يغيّر الموظف مبلغه، ولا ما يغيّر
      // حساب المبلغ على الأشهر (التكرار وشهر البداية والتاريخ). الاسم والتوزيع يعدّلهما كما كان.
      // إسطبلي (D-148، أحكام المراجعة، 4): التاريخ كما كُتب يُقارن بيوم الوقوع المحفوظ (الأصلي إن وُجد)، قبل تحويله إلى يوم التسجيل.
      if (limited && old && !billedByStaff)
        ensure(Math.round(cost * 100) === Math.round(Number(old.cost || 0) * 100) && d.frequency === old.frequency &&
          (d.frequency === "once" || startMonth === String(old.startMonth || "")) && (d.frequency !== "once" || unchangedDay || (given.slice(0, 7) === happenedOn(old).slice(0, 7) && incurredAt.slice(0, 7) === savedDay.slice(0, 7))),
          why(a, "expensesAmend", EXPENSE_AMOUNT_STAFF));
      ensure(
        chargedTo !== "owner" ||
          ids.every((i) => {
            const horse = find(s, "horses", i);
            return !isPrivateHorse(horse);
          }),
        "مصروفات خيل «ملك الإسطبل» على الإسطبل ولا تُضاف على المالك",
      );
      ensure(
        chargedTo !== "owner" ||
          (d.frequency === "once" && ids.length && expenseKind === "operating"),
        "بند «مصروفات على المالك» يجب أن يكون تشغيلًا لمرة واحدة على خيل محددة",
      );
      // إسطبلي (الجولة ٣٢، A-18): «من دفع» لمصروف خيل من صفحة الخيل: «الإسطبل» (المصروف ومعه سداده كاملًا بتاريخه)، و«غير مسدد» (كما كان)،
      // و«المالك مباشرة» (يُسجَّل للخيل بتكلفة صفر على الإسطبل، بلا توزيع ولا بند على المالك). بلا الحقل: كما كان.
      const paidBy = d.paidBy === undefined || d.paidBy === null || d.paidBy === "" ? "" : String(d.paidBy);
      ensure(!paidBy || EXPENSE_PAID_BY.includes(paidBy), EXPENSE_PAID_BY_CHOOSE);
      ensure(!paidBy || (d.frequency === "once" && allocationScope === "selected" && ids.length > 0 && expenseKind === "operating"),
        EXPENSE_PAID_BY_SCOPE);
      if (paidBy === "owner_direct") ensure(cost === 0, EXPENSE_OWNER_DIRECT_COST);
      else ensure(cost > 0 || (!!old && Number(old.cost || 0) === 0), EXPENSE_COST_REQUIRED);
      const finalChargedTo = paidBy === "owner_direct" ? "stable" : chargedTo;
      // إسطبلي (G-10، قرار أمجد ٢١ ديسمبر): مصروف «على المالك» بتاريخ قبل نقل ملكية الخيل: الموظف أو مالك الإسطبل يختار من يتحمله.
      // إسطبلي (D-021، حكم 26 ديسمبر، 5): ما كان على مالك سابق باختيار (D-121) ثم انتقل مع بيعه: حسمه البيع، فلا يعيده التعديل إليه.
      // إسطبلي (T-157، حكم محمد 26 ديسمبر): الاختيار محفوظ للمصروف كله، فتعديل لم يغيّر التاريخ ولا الخيل ولا الاختيار لا يعيد توزيع أصحابه. كان تصحيح 100 إلى 120 على خيلين ينقل حصة أحدهما.
      // وتغيير التاريخ أو الخيل على مصروف لأكثر من خيل ولأحدها مالك سابق، أو تسجيله وأكثر من واحد له مالك سابق: لا اختيار واحد يصح عليها كلها.
      const happened = originalDate || incurredAt, sameHorses = !!old && [...ids].sort().join() === [...(old.horseIds || [])].sort().join(), billedBefore = !!old && ownerBilledExpense(old);
      const sameOwners = billedBefore && finalChargedTo === "owner" && unchangedDay && sameHorses && (!d.billedOwner || d.billedOwner === old!.billedOwner
        || (d.billedOwner === "current" && !old!.billedOwner && !expenseHasTransferShare(s, id!))); // نموذج نسخة قديمة يرسل «المالك الحالي» لما لم يُسأل عنه.
      ensure(finalChargedTo !== "owner" || sameOwners || !expenseNeedsSplit(s, ids, happened, billedBefore && !(unchangedDay && sameHorses) ? old! : undefined), EXPENSE_PER_HORSE);
      const released = !!old && (sameOwners || expenseReleased(s, id!));
      const ownerChoiceRaw = sameOwners ? "" : d.billedOwner === undefined ? (released ? "" : old?.billedOwner) : released && d.billedOwner === old!.billedOwner ? "" : d.billedOwner;
      const ownerChoice = ownerChoiceRaw === undefined || ownerChoiceRaw === null || ownerChoiceRaw === "" ? "" : String(ownerChoiceRaw);
      ensure(!ownerChoice || EXPENSE_OWNER_CHOICES.includes(ownerChoice), EXPENSE_OWNER_INVALID);
      // إسطبلي (G-10، مراجعة): مصروف له حصة نقل محفوظة (كان مسجلًا وقت النقل) لا يُختار عليه مالك: حصة النقل تبقى كما هي.
      ensure(!ownerChoice || !old || !expenseHasTransferShare(s, id!), EXPENSE_OWNER_TRANSFER_FIXED);
      if (ownerChoice === "previous") {
        const incurred = originalDate || incurredAt;
        ensure(finalChargedTo === "owner" && ids.some((i) => ownerOnDate(s, find(s, "horses", i), incurred)), EXPENSE_OWNER_NO_PREVIOUS);
      }
      // إسطبلي (D-148، أحكام المراجعة، 7): سجل لم يتغيّر تاريخه ولا خيله، وما حُفظت حصته وقت النقل: محسوم من قبل، فلا يُسأل عنه.
      ensure(finalChargedTo !== "owner" || ownerChoice || sameOwners || (!!old && expenseHasTransferShare(s, id!)) || !ids.some((i) => ownerOnDate(s, find(s, "horses", i), originalDate || incurredAt) &&
        !(unchangedDay && old && ownerBilledExpense(old) && old.billedOwner !== "previous" && (old.horseIds || []).includes(i))), OWNER_CHOICE_NEEDED);
      const name = required(d.name, "اسم المصروف"), toPrevious = ownerChoice === "previous" || (released && old!.billedOwner === "previous");
      put(s, "expenses", {
        id,
        name,
        cost,
        frequency: d.frequency,
        allocationScope,
        expenseKind,
        expenseCategory,
        chargedTo: finalChargedTo,
        ...(paidBy ? { paidBy } : {}),
        ...(toPrevious ? { billedOwner: "previous" } : {}),
        // إسطبلي (T-153): صاحب الاسم مع نصه (nameOwnersOf)، ومن كان الخيل باسمه عند التسجيل (سجل العلاج). خيل أُضيف بالتعديل يأخذ حاله الآن.
        ...(d.frequency === "once" && ids.length ? {
          nameOwners: { ...nameOwnersOf(s, ids, happened, toPrevious), ...(old && old.name === name ? Object.fromEntries(Object.entries(old.nameOwners || {}).filter(([i]) => ids.includes(i))) : {}) },
          recordedFor: Object.fromEntries(ids.map((i) => [i, old?.recordedFor?.[i] ?? String(find(s, "horses", i).ownerId ?? "")])),
        } : {}),
        startMonth,
        // إسطبلي (D-141): بداية الاحتساب بيومها تبقى ما بقي شهرها، وسجل تغييراتها يبقى دائمًا. كان تعديل الاسم وحده يجعل 400 (من 16 نوفمبر) 800.
        ...(old?.accrualStartDate && d.frequency !== "once" && startMonth === String(old.accrualStartDate).slice(0, 7) ? { accrualStartDate: old.accrualStartDate } : {}),
        ...(old?.accrualHistory ? { accrualHistory: old.accrualHistory } : {}),
        incurredAt,
        ...(originalDate ? { originalDate } : {}),
        ...(matchedFeed ? { mealTypeId: matchedFeed.id } : {}),
        horseIds: ids,
        allocations: finalChargedTo === "owner" ? shares(cost, ids) : {},
        collectedHorseIds: [],
        createdAt: old?.createdAt ?? now,
        // إسطبلي (D-128، P-044): من سجّله، من حسابه لا من الطلب. لا يتغيّر بأي تعديل، وسجل قديم بلا هوية يبقى بلا هوية.
        ...(!old ? { createdBy: a.uid } : old.createdBy ? { createdBy: old.createdBy } : {}),
        // ومن عدّله غير مسجّله: بعد تعديل المالك أو نائبه لا يعدّله الموظف (كتصحيح الشراء، P-053). ويبقى العلم مع كل تعديل.
        ...(old && old.createdBy !== a.uid ? { editedByOther: a.uid } : old?.editedByOther ? { editedByOther: old.editedByOther } : {}),
        updatedAt: now,
      });
      if (paidBy === "stable" && cost > 0) {
        // سداد كامل بتاريخ المصروف، كـ«سداد المصروف» (expense.pay): شهر مفتوح، لا مستقبل، ولا قبل بداية الحسابات.
        const saved = find(s, "expenses", id);
        const paidAt = saved.incurredAt as string;
        ensure(paidAt <= today, "لا يمكن تسجيل سداد بتاريخ مستقبلي");
        ensure(!accountingStart(s) || paidAt >= accountingStart(s), "تاريخ السداد يسبق بداية الحسابات");
        assertOpenPeriod(s, paidAt);
        const paymentId = c.requestId + "_payment";
        ensure(!s.expensePayments.some((p) => p.id === paymentId), REQUEST_ID_IN_USE);
        saved.lockedForPayments = true;
        s.expensePayments.push({
          id: paymentId, expenseId: id, expenseName: saved.name, amount: cost, period: paidAt.slice(0, 7), paidAt,
          expenseKind: "operating", cashCategory: cashCategory(saved), status: "paid", notes: "", performedBy: a.uid, createdAt: now,
        });
      }
      syncOwnerCharge(s, id);
      if (!released) assignExpenseOwner(s, find(s, "expenses", id), ownerChoice, now);
      // إسطبلي (T-157، P-008): اسم تغيّر بعد البيع: صاحبه من عليه المبلغ كله لحظة كتابته، إن كان المصروف من أيامه. مقسوم أو على غيره: لا أحد. كان فهد يقرأ مصروفه «قبل انتقاله إليك».
      if (old && old.name !== name && finalChargedTo === "owner") {
        const saved = find(s, "expenses", id);
        for (const i of ids) if ((old.horseIds || []).includes(i)) {
          const h = find(s, "horses", i), holders = itemShares(s, h, "expense_" + id, today);
          if (holders.length) saved.nameOwners[i] = holders.length === 1 && belongsToOwner(s, h, happenedOn(saved), saved.createdAt, holders[0].id, saved.recordedFor?.[i]) ? holders[0].id : "";
        }
        syncOwnerCharge(s, id!); // نسخته على وثيقة الخيل باسمه الذي يراه مالكها الآن.
      }
      break;
    }
    case "expense.delete":
      assignExpenseOwner(s, { id: id! }, "", now);
      ensure(can(a, "expensesAmend"), "حذف المصروف لمالك الإسطبل فقط");
      noSalary(a, find(s, "expenses", id));
      ensure(!find(s, "expenses", id).payLater, PURCHASE_FROM_STOCK);
      if (find(s, "expenses", id).frequency === "once")
        assertOpenPeriod(
          s,
          businessDay(
            find(s, "expenses", id).incurredAt ||
              find(s, "expenses", id).createdAt,
          ),
        );
      {
        // إسطبلي (D-132، حكم محمد): مصروف أُلغي سداده كله (سُدّد بالخطأ) يُلغى: يخرج من المصروفات فيسقط من الصافي وكل تقرير وتصدير، ويبقى أثره: سطر «إلغاء مصروف» في
        // سجل العمليات، وسداده الملغى باسمه ومبلغه وسببه ومعه علم الإلغاء. كان يبقى في التكاليف بلا تعديل ولا حذف.
        const problem = expenseCancelProblem(s, find(s, "expenses", id));
        ensure(!problem, problem);
      }
      ensure(
        !expenseHasReceipt(find(s, "expenses", id)),
        "المصروف مرتبط بدفعة مستلمة ولا يمكن حذفه",
      );
      for (const p of s.expensePayments) if (p.expenseId === id) Object.assign(p, { expenseCancelledAt: now, expenseCancelledBy: a.uid });
      s.expenses = s.expenses.filter((e) => e.id !== id);
      syncOwnerCharge(s, id);
      break;
    case "expense.pay": {
      const period = required(d.period, "شهر المصروف");
      // إسطبلي (T-132 ب، P-046): الشهر المفتوح للتعديل مقفل على أوامر الموظف، لكن مبلغ المصروف فيه ما يراه مالك الإسطبل الآن. كان مصروف أُضيف وهو مفتوح غير موجود عند الموظف.
      const view = reopenedForAdmin.has(period) ? { ...s, financialPeriods: s.financialPeriods.map((p) => p.id === period ? { ...p, closed: false } : p) } : s;
      const definitions = monthState(view, period);
      const live = s.expenses.find((x) => x.id === id), bill = live && isSupplierBill(live) ? supplierBill(s, live) : undefined;
      const e = bill ? bill.bill : find(definitions, "expenses", id);
      noSalary(a, e);
      ensure(!e.payLater || (bill && bill.period === period), PURCHASE_FROM_STOCK);
      const meal = expenseFeedMeal(e, definitions.mealTypes);
      ensure(
        !(
          meal &&
          e.frequency !== "once" &&
          definitions.expenses.some(
            (x) =>
              x.stockTransactionId &&
              x.mealTypeId === meal.id &&
              businessDay(x.incurredAt).slice(0, 7) === d.period,
          )
        ),
        "شراء هذا الصنف يسجل ويسدد من المخزون؛ لا تسدد خطة الشراء مرة أخرى",
      );
      // شراء آجل: من إجمالي الفاتورة الصحيح الآن، لا من لقطة شهرها المفتوح للتعديل.
      const remaining = bill ? bill.remaining : money(expensePlan(view, e, period) - expensePaid(view, e.id, period));
      ensure(remaining > 0, "تم سداد هذا المصروف بالكامل لهذه الفترة");
      ensure(
        remaining === Number(d.expectedRemaining),
        "تغير المبلغ المتبقي؛ حدّث الشاشة قبل السداد",
      );
      const amount = money(num(d.amount, "المبلغ المدفوع", 0.01));
      ensure(
        amount <= remaining,
        "المبلغ يتجاوز المتبقي لهذه الفترة؛ سجل التكلفة الإضافية كمصروف مستقل",
      );
      const paidAt = date(d.paidAt);
      ensure(!accountingStart(s)||paidAt>=accountingStart(s),'تاريخ السداد يسبق بداية الحسابات');
      assertOpenPeriod(s, paidAt);
      ensure(paidAt <= today, "لا يمكن تسجيل سداد بتاريخ مستقبلي");
      const currentExpense = s.expenses.find((x) => x.id === id);
      if (currentExpense) currentExpense.lockedForPayments = true;
      s.expensePayments.push({
        id: c.requestId,
        expenseId: e.id,
        expenseName: e.name,
        amount,
        period,
        paidAt,
        expenseKind: meal ? "feed_purchase" : e.expenseKind || "operating",
        cashCategory: cashCategory({
          ...e,
          expenseKind: meal ? "feed_purchase" : e.expenseKind,
        }),
        status: "paid",
        notes: text(d.notes),
        performedBy: a.uid,
        createdAt: now,
      });
      break;
    }
    case "expense.payment.void": {
      ensure(can(a, "expensesAmend"), "إلغاء السداد لمالك الإسطبل فقط");
      const p = find(s, "expensePayments", id);
      // تصنيف السداد نفسه، ومصروفه إن بقي.
      noSalary(a, { ...p, expenseCategory: p.cashCategory }, s.expenses.find((x) => x.id === p.expenseId));
      ensure(
        !p.stockTransactionId,
        "سداد شراء المخزون مرتبط بفاتورته وحركته؛ لا يلغى من سداد المصروفات",
      );
      assertOpenPeriod(s, businessDay(p.paidAt));
      ensure(p.status !== "void", "تم إلغاء السداد سابقًا");
      p.status = "void";
      p.voidReason = required(d.reason, "سبب الإلغاء");
      p.voidedAt = now;
      p.voidedBy = a.uid;
      break;
    }
    // إسطبلي (D-011، قرار أمجد ٢١ ديسمبر): الشهر يتقفل لحاله في نهايته. مالك الإسطبل أو نائبه يفتحه للتعديل لو انحسب شي غلط،
    // بسبب مكتوب، وبعد التعديل يقفله، وكل فتح وإقفال ينسجل في الشهر نفسه (`edits`) بالأرقام قبل وبعد.
    case "finance.reopen": {
      ensure(can(a, "monthReopen"), MONTH_EDIT_ADMIN);
      const month = required(d.month, "الشهر");
      monthlyExpense({ id: "validation", cost: 0 }, month);
      const p = s.financialPeriods.find((x) => x.id === month);
      ensure(p?.closed, MONTH_NOT_CLOSED);
      const reason = required(d.reason, "سبب التعديل"), before = monthFigures(p!.summary, monthMovement(s, month, p!.summary as ReturnType<typeof financialSummary>));
      Object.assign(p!, { closed: false, reopened: true, reopenedAt: now, reopenedBy: a.uid,
        edits: [...(p!.edits || []), { kind: "reopen", at: now, by: a.uid, byName: a.displayName, reason, before }] });
      break;
    }
    case "finance.reclose": {
      ensure(can(a, "monthReopen"), MONTH_EDIT_ADMIN);
      const month = required(d.month, "الشهر");
      monthlyExpense({ id: "validation", cost: 0 }, month);
      const p = s.financialPeriods.find((x) => x.id === month);
      ensure(p && !p.closed && p.reopened, MONTH_NOT_REOPENED);
      // إسطبلي (G-02، قرار أمجد ٢١ ديسمبر): الإقفال التلقائي من المهمة المجدولة وحدها، وبعد انتهاء المهلة (نهاية الشهر الذي يلي شهر الفتح).
      const auto = d.auto === true;
      if (auto) ensure(a.uid === MONTHLY_SCHEDULER && expiredReopened([p!], today).length === 1, MONTH_AUTO_RECLOSE_EARLY);
      const summary = structuredClone(financialSummary(s, month, today)), movement = monthMovement(s, month, summary);
      const before = p!.edits?.filter((x: Row) => x.kind === "reopen").at(-1)?.before || null;
      // إسطبلي (D-129): باسم صاحب الخيل في ذلك الشهر، في التقرير ولقطته، ولو انتقلت ملكيته بعده. وبتعريفات الشهر نفسها التي حُسب منها (D-134).
      Object.assign(p!, { closed: true, reopened: false, summary, basis: periodBasis(monthOwnership(reopenedState(s, month), month)), reclosedAt: now,
        edits: [...(p!.edits || []), { kind: "reclose", at: now, by: a.uid, byName: a.displayName, ...(auto ? { auto: true } : {}), before, after: monthFigures(summary, movement) }] });
      const report = s.financialReports.find((r) => r.id === month);
      if (report) {
        report.previousVersions = [...(report.previousVersions || []), { summary: report.summary, createdAt: report.createdAt, replacedAt: now, replacedBy: a.uid }].slice(-5);
        Object.assign(report, { summary: JSON.parse(JSON.stringify({ ...summary, movement })), updatedAt: now, updatedBy: a.uid });
        // نسخ التقرير السابقة كاملة ما اتسعت لها الوثيقة، والأقدم بأرقامه الرئيسية: إعادة الإقفال لا تُرفض بسبب سجلها (كانت الرابعة تُرفض لإسطبل بـ40 خيلًا).
        for (const version of report.previousVersions) if (new TextEncoder().encode(JSON.stringify(report)).length > 800000) version.summary = monthFigures(version.summary);
        ensure(new TextEncoder().encode(JSON.stringify(report)).length < 900000, "التقرير أكبر من حد الحفظ؛ استخدم تصدير Excel");
      }
      break;
    }
    case "finance.snapshot": {
      ensure(can(a, "financeReports"), "حفظ التقرير المالي لمالك الإسطبل فقط");
      const month = required(d.month, "الشهر");
      monthlyExpense({ id: "validation", cost: 0 }, month);
      // إسطبلي (D-011): حفظ التقرير ما يقفل الشهر. تقرير انحفظ قبل نهاية شهره نسخة مؤقتة، والإقفال التلقائي أول الشهر الجاي
      // (monthly-scheduler) يحفظ النسخة النهائية مكانها ويبقي المؤقتة في سجلها.
      const existing = s.financialReports.find((r) => r.id === month);
      const replacing = !!existing && a.uid === MONTHLY_SCHEDULER && reportIsInterim(existing, month);
      ensure(!existing || replacing, "يوجد تقرير محفوظ لهذا الشهر");
      if (replacing) s.financialReports = s.financialReports.filter((r) => r.id !== month);
      const summary=financialSummary(s,month,today);
      const summaryText = JSON.stringify({...summary,movement:monthMovement(s,month,summary)});
      ensure(
        new TextEncoder().encode(summaryText).length < 750000,
        "التقرير أكبر من حد الحفظ؛ استخدم تصدير Excel",
      );
      s.financialReports.push({
        id: month,
        month,
        summary: JSON.parse(summaryText),
        basis: "month_configuration_and_stays",
        createdAt: now,
        createdBy: a.uid,
        ...(today.slice(0, 7) <= month ? { interim: true } : {}),
        ...(replacing ? { previousVersions: [{ summary: existing!.summary, createdAt: existing!.createdAt, createdBy: existing!.createdBy, interim: true }] } : {}),
      });
      break;
    }
    case "income.void": {
      ensure(can(a, "paymentsCorrect"), "إلغاء دفعة المالك لمالك الإسطبل فقط");
      const receipt = find(s, "income", id);
      ensure(isReceipt(receipt), "الدفعة ملغاة أو سبق تصحيحها");
      const h = find(s, "horses", receipt.horseId);
      ensure(d.expectedRevision === accountRevision(ledgerFor(a, s), h), "تغير كشف الحساب؛ حدّث الشاشة قبل إلغاء الدفعة");
      const reason = required(d.reason, "سبب الإلغاء");
      preserveAccountCharges(s, h, today);
      receipt.status = "void";
      receipt.receiptAuditLocked = true;
      receipt.changeReason = reason;
      receipt.changedAt = now;
      receipt.changedBy = a.uid;
      receipt.changedByName = a.displayName;
      if (s.financialPeriods.some(p => p.closed && p.id === businessDay(receipt.cashRecognitionAt || receipt.collectedAt).slice(0, 7)))
        receipt.reversalAt = today + "T09:00:00.000Z";
      foldReceipts(s, receipt, now);
      refreshAccountBalance(s, h, today, now);
      ownerId = receipt.ownerId || h.ownerId;
      break;
    }
    case "income.correct":
    case "income.pay": {
      const correcting = c.action === "income.correct";
      if (correcting) ensure(can(a, "paymentsCorrect"), "تصحيح دفعة المالك لمالك الإسطبل فقط");
      const original = correcting ? find(s, "income", id) : undefined;
      if (original) ensure(isReceipt(original), "الدفعة ملغاة أو سبق تصحيحها");
      const h = find(s, "horses", original?.horseId || id);
      ensure(
        // إسطبلي (الجولة ٢٦، ح-4): خيل كان «ملك الإسطبل» ثم استُعيد وصار «إيواء» يُقبل سداده.
        ["boarding", "boarding_breeding", "archived"].includes(h.status) &&
          !isPrivateHorse(h),
        "الخيل غير مشمول بالدفعات المستلمة",
      );
      ensure(
        d.expectedRevision === accountRevision(ledgerFor(a, s), h),
        "تغير كشف الحساب؛ حدّث الشاشة قبل تسجيل الدفعة",
      );
      ensure(
        ["partial", "monthly", "arrears"].includes(d.paymentType),
        "حدد نوع الدفعة",
      );
      const paidAt = date(d.paidAt);
      const targetClosed = s.financialPeriods.some(p => p.closed && p.id === paidAt.slice(0, 7));
      if (!correcting) assertOpenPeriod(s, paidAt);
      ensure(paidAt <= today, "لا يمكن تسجيل دفعة بتاريخ مستقبلي");
      ensure(
        !h.entryDate || paidAt >= h.entryDate,
        "تاريخ استلام الدفعة يسبق دخول الخيل",
      );
      // إسطبلي (الجولة ٢٦، ح-5): دفعة قبل بداية الحسابات كانت تُقبل ثم تختفي من الكشف.
      ensure(!accountingStart(s) || paidAt >= accountingStart(s), "تاريخ استلام الدفعة يسبق بداية الحسابات في الإسطبل");
      const amount = money(num(d.amount, "المبلغ المستلم", 0.01));
      ensure(amount >= 0.01 && amount <= 1000000, "المبلغ يجب أن يكون بين 0.01 و1,000,000.00 ر.س");
      ensure(!s.income.some(r => r.id === c.requestId), "معرف الدفعة مستخدم سابقًا");
      ensure(
        ["bank", "cash", "card", "other"].includes(d.method),
        "حدد طريقة استلام الدفعة",
      );
      ensure(
        Array.isArray(d.periods || []) && (d.periods || []).length <= 120,
        "الأشهر المحددة غير صحيحة",
      );
      const payer = String(original ? original.ownerId ?? h.ownerId : d.payerId || h.ownerId);
      const accountBefore = original ? horseAccount(s, h, today, undefined, payer) : null;
      let settledBefore = false;
      if (original) {
        const reason = required(d.reason, "سبب التصحيح");
        preserveAccountCharges(s, h, today);
        original.status = "replaced";
        original.receiptAuditLocked = true;
        original.changeReason = reason;
        original.changedAt = now;
        original.changedBy = a.uid;
        original.changedByName = a.displayName;
        original.replacedBy = c.requestId;
        if (s.financialPeriods.some(p => p.closed && p.id === businessDay(original.cashRecognitionAt || original.collectedAt).slice(0, 7)))
          original.reversalAt = today + "T09:00:00.000Z";
        settledBefore = foldReceipts(s, original, now);
      }
      // إسطبلي (D-021): دفعة المالك السابق لخيل منتقل تروح لبنود فترته بس، ودفعة الحالي لبنوده (D-108 الأقدم أول داخل كل كشف).
      const payerPeriod = payer === String(h.ownerId) ? undefined : ownerPeriodsOf(s, h).find((p) => String(p.ownerId) === payer);
      ensure(payer === String(h.ownerId) || !!payerPeriod, PREVIOUS_OWNER_UNKNOWN);
      const plan = planPayment(s, h, { ...d, amount }, today, payer, original);
      // إسطبلي (D-131، حكم الجولة السادسة 3): المالك السابق لا يدفع أكثر مما بقي عليه من الخيل المنتقل: لا مستحقات قادمة له تغطيها الزيادة.
      // وتصحيح دفعة سُجّلت قبل الحكم يُقبل ما لم يزد مبلغها.
      if (payerPeriod) {
        const limit = previousOwnerPaymentLimit(plan.account.outstanding, original);
        ensure(amount <= limit, previousOwnerOverpaid(limit));
      }
      if (d.paymentType === "monthly" && !correcting)
        ensure(
          !plan.account.items.some((x) => x.remaining > 0 && x.dueDate.slice(0, 7) < paidAt.slice(0, 7)),
          "على المالك متأخر؛ اختر «سداد المتأخر» وحدد الأشهر مع الشهر الحالي",
        );
      if (d.paymentType === "monthly" && !correcting)
        ensure(
          plan.selectedBalance > 0 && amount === plan.selectedBalance,
          "المبلغ يجب أن يساوي المتبقي من مستحق الشهر المحدد من تاريخ استلام الدفعة",
        );
      const firstMonth = plan.account.items.find((x) => x.kind === "boarding")?.dueDate.slice(0, 7);
      // A payment dated before the statement's first month used to turn silently into advance credit.
      ensure(
        !firstMonth || paidAt.slice(0, 7) >= firstMonth || original?.paidAt === paidAt || (d.periods?.length && plan.advance === 0),
        `تاريخ استلام الدفعة قبل أول شهر في كشف الحساب (${firstMonth})؛ اختر الشهر الذي تخصه الدفعة`,
      );
      if (original) {
        // A correction must not silently turn paid months into advance credit.
        const before = correctionAdvanceLimit(original, receiptAdvanceNow(accountBefore!, plan.account));
        ensure(
          plan.advance <= before + 0.001,
          "سيحوّل التصحيح المبلغ إلى دفعة مقدّمة لأن مستحق الشهر تم سداده أو خارج كشف الحساب؛ اختر «سداد المتأخر» وحدد الشهر الذي تخصه الدفعة",
        );
      }
      // إسطبلي (D-108): التوزيع اليدوي لبنود يختارها الموظف وقت تسجيل الدفعة (سداد جزئي بس)، بدون دفعة مقدّمة من الاختيار.
      if (d.itemIds !== undefined) {
        ensure(!correcting && d.paymentType === "partial" && Array.isArray(d.itemIds) && d.itemIds.length > 0 && d.itemIds.length <= 200 &&
          d.itemIds.every((x: unknown) => typeof x === "string" && plan.account.items.some((i) => i.id === x && i.remaining > 0)),
          PAYMENT_ITEMS_INVALID);
        ensure(amount <= plan.selectedBalance, PAYMENT_ITEMS_EXCEEDED);
      }
      if (d.paymentType === "arrears") {
        ensure(
          d.periods?.length &&
            d.periods.every(
              (m: any) =>
                typeof m === "string" &&
                /^\d{4}-(0[1-9]|1[0-2])$/.test(m) &&
                m <= (correcting ? today : paidAt).slice(0, 7),
            ),
          "اختر أشهرًا متأخرة أو شهر تاريخ استلام الدفعة",
        );
        ensure(
          correcting || (plan.selectedBalance > 0 && amount <= plan.selectedBalance),
          "المبلغ يتجاوز متبقي الأشهر المحددة",
        );
      }
      ensure(h.accountAnchor || h.dueDate, "حدد موعد الاستحقاق الأول للخيل");
      h.accountAnchor = h.accountAnchor || h.dueDate;
      h.accountVersion = 1;
      h.accountCycles = cyclesOf(h, horseAccount(s, h, today, undefined, ALL_OWNERS).items, (x) => boardingTerms(h, x.dueDate.slice(0, 7)));
      // إسطبلي (T-153، P-008): السند يقرؤه الدافع: مصروف سُجّل والخيل لغيره باسم محايد.
      const lines = new Map(plan.account.items.map((x) => [x.id, x])), payerId = String((payerPeriod ? payer : h.ownerId) ?? "");
      const allocations = plan.allocations.map((x): Record<string, any> => { const item = lines.get(String(x.id)); return item ? { ...x, name: ownerItemName(s, h, item, payerId) } : x; });
      s.income.push({
        id: c.requestId,
        horseId: h.id,
        horseName: h.name,
        ownerId: payerPeriod ? payer : h.ownerId,
        ownerName: (payerPeriod ? payerPeriod.ownerName : h.ownerName) || "",
        amount,
        accountVersion: 1,
        paymentType: d.paymentType,
        ...(d.itemIds ? { manualAllocation: true } : {}),
        allocations,
        advanceAmount: plan.advance,
        boardingFee: money(
          plan.allocations
            .filter((x) => x.kind === "boarding")
            .reduce((n, x) => n + x.amount, 0),
        ),
        expenseShares: allocations
          .filter((x) => x.kind === "expense")
          .map((x) => ({
            expenseId: x.expenseId,
            name: x.name,
            amount: x.amount,
          })),
        dueDate: plan.allocations[0]?.dueDate || paidAt,
        collectedAt: paidAt + "T09:00:00.000Z",
        paidAt,
        method: d.method,
        notes: text(d.notes),
        status: "collected",
        month: Number(paidAt.slice(5, 7)),
        year: Number(paidAt.slice(0, 4)),
        createdAt: now,
        performedBy: a.uid,
        ...(original ? {
          correctsReceiptId: original.id,
          correctionRootId: original.correctionRootId || original.id,
          changeReason: original.changeReason,
          receiptAuditLocked: true,
          ...(targetClosed || settledBefore ? { cashRecognitionAt: today + "T09:00:00.000Z" } : {}),
        } : {}),
      });
      const after = horseAccount(s, h, today, undefined, ALL_OWNERS);
      for (const item of after.items.filter((x) => x.kind === "expense")) {
        const e = s.expenses.find((e) => e.id === item.expenseId);
        if (!e) continue;
        if (item.paid > 0) e.lockedForReceipts = true;
        if (item.remaining === 0)
          e.collectedHorseIds = [
            ...new Set([...(e.collectedHorseIds || []), h.id]),
          ];
      }
      h.accountExtras = ownerCopies(s, h);
      const unpaid = after.items.find(
        (x) => x.kind === "boarding" && x.remaining > 0,
      );
      const last =
        after.items.filter((x) => x.kind === "boarding").at(-1)?.cycleKey ||
        h.accountAnchor;
      h.dueDate = unpaid?.cycleKey || nextMonth(last);
      h.updatedAt = now;
      refreshAccountBalance(s, h, today, now);
      ownerId = payerPeriod ? payer : h.ownerId;
      break;
    }
    case "income.collect": {
      // إسطبلي (الجولة ٣١، م١ وم٢ وم٥ وم٨): الأمر القديم «income.collect» متوقف. الواجهة لا ترسله، وكل دفعة تُسجَّل بـ«income.pay»
      // من «كشف الحساب والدفعات». كان يقبل سندًا بالرسم الكامل لدورة محسوبة بالأيام، ويقدّم بداية الاحتساب فيُسقط إيراد ق-1،
      // ويغيّر تاريخ «رصيد سابق». السندات القديمة المحفوظة تبقى مقروءة في الكشف كما هي. الخيل يُقرأ أولًا: معرّف خيل من إسطبل
      // آخر يبقى ردّه «غير موجود» كبقية الأوامر (فحص العزل).
      find(s, "horses", id);
      ensure(false, INCOME_COLLECT_RETIRED);
      break;
    }
    case "profile.save": {
      const u = find(s, "users", a.uid);
      u.displayName = safeName(d.displayName);
      ensure(u.displayName, "أكمل الاسم");
      u.phoneNumber = recordPhone(d.phoneNumber, u.phoneNumber);
      ownerId = a.uid;
      break;
    }
    case "settings.save":
      // إسطبلي (D-128، P-064): والموظف، بقائمة حقول صريحة؛ حقل زائد (بداية الحسابات، موعد الاستحقاق…) يُرفض كله.
      if (a.role === "employee") ensure(Object.keys(d).every((key) => (STABLE_DETAIL_FIELDS as readonly string[]).includes(key)), SETTINGS_STAFF_FIELDS);
      put(s, "settings", {
        ...s.settings.find(x=>x.id==="main"),
        id: "main",
        // إسطبلي: نفس قيود اسم الإسطبل عند الإنشاء (بلا رموز اتجاه مخفية، حتى 60 حرفًا).
        stableName: cleanText(d.stableName, "اسم الإسطبل", 2, 60),
        phone: text(d.phone),
        address: text(d.address),
        // إسطبلي (المرحلة ٣): المدينة والحي ورقم واتساب من نفس شاشة بيانات الإسطبل. المدينة لا تُفرَّغ بعد كتابتها.
        ...(d.city !== undefined ? { city: required(text(d.city, LAYER_LIMITS.cityMax), "المدينة") } : {}),
        ...(d.district !== undefined ? { district: text(d.district, LAYER_LIMITS.districtMax) } : {}),
        ...(d.whatsapp !== undefined ? { whatsapp: cleanWhatsapp(d.whatsapp) } : {}),
        updatedAt: now,
      });
      break;
    default:
      if (timingActions.has(c.action)) { ownerId = applyTimingCommand(s, a, c, now, today); break; }
      ensure(serviceActions.has(c.action), "عملية غير معروفة");
      ownerId = applyServiceCommand(s, a, c, now, today);
  }
  if (guardedItems) {
    const change = fixedItemsChange(guardedItems, s, find(s, "horses", guardedHorse!.id), today);
    ensure(change <= 0, employeeChangesDue(change));
  }
  if(stockMeal) {
    const movement=s.inventoryTransactions.find(t=>t.id===c.requestId);
    const after=stockCents(stockMeal);
    if(movement) movement.stockDeltaCents=beforeStock==null || after==null ? null : after-beforeStock;
  }
  for(const meal of s.mealTypes)validateBatchBalance(meal);
  for (const p of s.financialPeriods) if (reopenedForAdmin.has(String(p.id))) p.closed = false;
  // إسطبلي (T-132 ب): «من الآن» لا يغيّر شهرًا مفتوحًا للتعديل.
  keepMonthEdits(input, s, c.action === "expense.save" && d.monthScope === "now" ? new Set(s.financialPeriods.map((p) => String(p.id))) : reopenedForAdmin, c.action);
  if (financialActions.has(c.action)||["finance.setup","expense.start","expense.salary.settle-history"].includes(c.action)) refreshPeriod(s, today);
  // إسطبلي (D-021): كشف كل مالك سابق لخيل تغيّر في هالأمر يتحدّث في سجل نشاطه (يقراه من التطبيق). بس للأوامر اللي تقرأ الخيل والدفعات،
  // عشان الكشف ينحسب من الدفعات كلها مو من جزء منها.
  // إسطبلي (T-091، خصوصية): الأوامر التي تقرأ الخيل تقرأ معه مجموعة ownerPeriods (operate-needs)، فتُنقل إليها فترات الوثائق القديمة.
  if (operateNeeds[c.action]?.includes("horses") && operateNeeds[c.action]?.includes("ownerPeriods")) migrateOwnerPeriods(s);
  // إسطبلي (T-148، P-090): سجل العلاج على وثيقة الخيل يتبع مصروفاته، ونقل الملكية يُسقط منه ما سبق المالك الجديد.
  if (["expense.save", "expense.delete", "horse.save"].includes(c.action)) refreshCareLogs(s, careLogHorses(s, c.action, id!));
  if (operateNeeds[c.action]?.includes("horses") && operateNeeds[c.action]?.includes("income")) refreshTransferredAccounts(input, s, today, now, ACCOUNTING_START_ACTIONS.includes(c.action));
  const detail = activityDetail(input, s, c);
  // إسطبلي (T-153، P-008): سطر خدمة على خيل انتقل يُكتب لصاحب مبلغها، ولو كان المالك السابق. ومقسوم بينه وبين الحالي: بلا مبلغ. ومثله مبلغ حجز سُجّل أو أُلغي.
  const billed = ["service.performance", "service.record.cancel"].includes(c.action) ? { horseId: id!, chargeId: String(d.chargeId) }
    : ["booking.attendance", "booking.fee.waive"].includes(c.action) ? changedBookingCharge(input, s, id!) : undefined;
  if (billed) {
    const line = chargeHolder(input, s, billed.horseId, billed.chargeId, today);
    ownerId = line.ownerId;
    if (line.divided) delete detail.amount;
  }
  s.activities.push({
    id: c.requestId,
    action: c.action,
    performedBy: a.uid,
    performedByName: a.displayName,
    ...(ownerId ? { ownerId } : {}),
    ...detail,
    createdAt: now,
  });
  const record = savedRef(c), returned = ["request.accept", "service.add.respond"].includes(c.action) && !!s.registrationRequests.find((r) => r.id === c.id)?.returned;
  s.commandReceipts = [...(s.commandReceipts || []), { id: c.requestId, content, ...(record ? { record } : {}), ...(returned ? { returned } : {}) }];
  return s;
}
