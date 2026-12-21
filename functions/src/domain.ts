/** Shared, deterministic rules; the server is the authority for every write. */
import { feedingMeasure, feedAvailable, expenseFeedMeal, validateFeedingSchedule, addFeedingDays,
  previousFeedingDay, stockPrecision, feedingAtDate, feedingOnDate,
  feedingSkipped, horsePresentOn } from "./feeding";
import { consumeScheduledFeeding, hasPendingFeeding, reverseFeedingPortions } from "./feeding-stock";
import { recordDueServices } from "./service-schedule";
import { monthlyExpense } from "./estimates";
import {
  expensePaid,
  expensePlan,
  expensePeriodState,
  financialSummary, monthMovement,
  cashCategory,
  monthEnd,
} from "./finance";
import { businessDay, purchasePeriod } from "./dates";
import { horseAccount, planPayment, accountRevision, isReceipt, preserveAccountCharges, refreshAccountBalance, cycleDueDate } from "./accounts";
import {
  financialActions,
  closePeriods,
  refreshPeriod,
  assertOpenPeriod,
} from "./periods";
import { boardingTerms } from "./boarding";
import { isPrivateHorse } from "./services";
import { itemKey, similarItems } from "./inventory";
import { accountingStart } from './accounting-boundary';
import {stockCents} from "./stock-values";
import { purchaseFeedBatch, initializeFeedBatches, batchStockValue, addCountedStock, validateBatchBalance, correctFeedBatch } from './feed-valuation';
import { takeFeedBatches, type FeedBatch } from './feed-batches';
import { applyServiceCommand, serviceActions, bookerActions, requestedServices, reviewedServices, subscriptionsFromRequest } from "./service-commands";
import { LAYER_LIMITS, cleanWhatsapp, cleanText, safeName, safePhone } from "./layer-text";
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
] as const;
export type Collection = (typeof collections)[number];
export type State = Record<Collection, Row[]> & { historyReview?: { month: string; needed: boolean } };
export type Actor = {
  uid: string;
  role: Role;
  displayName: string;
  disabled?: boolean;
  ownerRecordId?: string;
  photoURL?: string;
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
});
export const staff = (a: Actor) => a.role === "admin" || a.role === "employee";
/** حالات طلب التسجيل التي ما زالت مفتوحة (لم تُقبل ولم تُرفض). */
export const OPEN_REQUEST = ["pending", "reviewing", "awaiting_owner_approval"];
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
function find(s: State, c: Collection, id?: string) {
  const r = s[c].find((x) => x.id === id);
  ensure(r, "السجل غير موجود");
  return r;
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
    amount: money(
      Number(h.boardingFee || 0) +
        extras.reduce((n, e) => n + e.allocations[h.id], 0),
    ),
  };
}
// حصة الخيل وحدها تُقرأ من ملفه؛ وثائق المصروفات محجوبة عن المالك.
function syncOwnerCharge(s: State, expenseId: string) {
  const expense = s.expenses.find(e => e.id === expenseId);
  for (const h of s.horses) {
    const amount = expense?.allocations?.[h.id];
    const extras: Row[] = h.accountExtras || [];
    if (!amount && !extras.some(x => x.expenseId === expenseId)) continue;
    const rest = extras.filter(x => x.expenseId !== expenseId);
    const legacySettled = !h.accountVersion && expense?.collectedHorseIds?.includes(h.id) &&
      !s.income.some(r => r.horseId === h.id && isReceipt(r) && !r.accountVersion &&
        r.expenseShares?.some((x: Row) => x.expenseId === expenseId));
    if (amount && expense?.frequency === "once" && !legacySettled) rest.push({
      id: "expense_" + expenseId, expenseId, amount, incurredAt: businessDay(expense.incurredAt || expense.createdAt), dueDate: businessDay(expense.incurredAt || expense.createdAt),
      name: cashCategory(expense) === "salary" ? "مبلغ محمّل على حساب الخيل" : expense.name,
    });
    h.accountExtras = rest;
  }
}
export function employeeLedger(s: State) {
  const expenses = s.expenses.filter(e => cashCategory(e) !== "salary");
  const visible = new Set(expenses.map(e => e.id));
  const expensePayments = s.expensePayments.filter(p => visible.has(p.expenseId) && p.cashCategory !== "salary" && cashCategory(p) !== "salary");
  // A one-off charge billed to a horse remains collectible even when its source is private.
  // Project only the liability, never the payroll definition or its disbursements.
  const charges = s.expenses.filter(e => !visible.has(e.id) && e.frequency === "once" && Object.keys(e.allocations || {}).length).map(e => ({
    id:e.id, name:"مبلغ محمّل على حساب الخيل", accountChargeOnly:true, frequency:"once",
    allocations:e.allocations, incurredAt:e.incurredAt || e.createdAt, collectedHorseIds:e.collectedHorseIds || [],
  }));
  return { expenses:[...expenses,...charges], expensePayments, income: s.income };
}
export function visibleState(s: State, a: Actor): State {
  if (a.role === "employee") return { ...s, ...employeeLedger(s), financialPeriods: [], financialReports: [], users: s.users.filter(u => !u.disabled) };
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
/** إسطبلي: الأوامر المتاحة لغير الإدارة (مالك، مشاهد، زائر). يُفحص في الخادم قبل قراءة أي مجموعة. */
const MEMBER_ACTIONS = ["request.create", "request.accept", "profile.save"];
export function assertActionAllowed(a: Pick<Actor, "role">, action: string) {
  if (action === "service.add.request" || action === "service.add.respond") {
    ensure(a.role === "owner" || a.role === "viewer", "هذه العملية متاحة لمالك الخيل ووكيل المالك");
    return;
  }
  if (action === "service.add.review") {
    ensure(a.role === "admin", "هذا الإجراء غير متاح إلا لمالك الإسطبل");
    return;
  }
  if (a.role === "employee") ensure(!["finance.snapshot","finance.setup","finance.freeze-history","expense.salary.settle-history"].includes(action), "هذه العملية لمالك الإسطبل فقط");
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
  const id = c.id || c.requestId;
  // The activity document is also the idempotency receipt, created in the same transaction.
  if (s.activities.some((x) => x.id === c.requestId && x.performedBy === a.uid))
    return s;
  assertActionAllowed(a, c.action);
  if (staff(a) && (financialActions.has(c.action) || c.action === "stock.move")) {
    s = consumeScheduledFeeding(s, previousFeedingDay(today), now);
    const changing = c.action === "meal.save" && d.itemKind && s.mealTypes.find(m=>m.id === id);
    if (changing && d.itemKind !== (changing.itemKind || "feed") && changing.autoFeedingFrom <= previousFeedingDay(today))
      ensure(changing.autoFeedingThrough >= previousFeedingDay(today), "لهذا الصنف صرف مجدول لم يُسجَّل بعد. حاول بعد اكتمال تسجيله.");
    ensure(!hasPendingFeeding(s, previousFeedingDay(today)),
      "جارٍ تحديث استهلاك المخزون للفترة السابقة؛ أعد المحاولة بعد اكتمال المزامنة");
  }
  if (financialActions.has(c.action)) {recordDueServices(s,now);closePeriods(s, today);}
  const stockMeal=c.action.startsWith("stock.") ? s.mealTypes.find(m=>m.id===(c.action==="stock.purchase.correct" ? s.inventoryTransactions.find(t=>t.id===id)?.mealTypeId : id)) : undefined;
  const beforeStock=stockMeal && stockCents(stockMeal);
  switch (c.action) {
    case 'finance.setup': {
      ensure(a.role==='admin','تهيئة الحسابات لمالك الإسطبل فقط');
      const earliest=s.horses.filter(h=>!isPrivateHorse(h) && h.entryDate).map(h=>date(h.entryDate)).sort()[0];
      ensure(earliest && earliest===d.expectedStartDate,'تغير تاريخ أول خيل؛ راجع التهيئة');
      const settings=s.settings[0]||(s.settings[0]={id:'general'});
      ensure(!settings.accountingStartDate || settings.accountingStartDate===earliest,'بداية الحسابات مثبتة ولا تُغيّر تلقائيًا');
      settings.accountingStartDate=earliest;settings.inventoryPurchasesFromExpenses=true;
      settings.accountingConfiguredAt=now;
      if(d.accrualPaymentId){
        const p=find(s,'expensePayments',d.accrualPaymentId),e=find(s,'expenses',p.expenseId);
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
    case 'finance.freeze-history': {
      ensure(a.role==='admin','تثبيت السجل الافتتاحي لمالك الإسطبل فقط');
      const start=accountingStart(s);ensure(start,'حدد بداية الحسابات أولًا');
      refreshPeriod(s,today);
      const current=s.financialPeriods.find(p=>p.id===today.slice(0,7))!;
      const oldIds=new Set(s.financialPeriods.filter(p=>p.closed).map(p=>p.id));
      const first=start.slice(0,7);
      if(first<today.slice(0,7)&&!oldIds.has(first))s.financialPeriods.push({id:first,closed:false,basis:structuredClone(current.basis),createdAt:now,basisStartedAt:start});
      closePeriods(s,today);
      for(const p of s.financialPeriods)if(p.closed&&!oldIds.has(p.id)){p.source='opening_history';p.reconstructedAt=now;p.reconstructionNote='تقرير افتتاحي مثبت من البيانات المسجلة المتاحة، دون اختلاق عمليات دفع أو استهلاك تاريخية';}
      break;
    }
    case 'expense.start': {
      ensure(a.role==='admin','تعديل بداية الاحتساب لمالك الإسطبل فقط');
      const e=find(s,'expenses',id);ensure(e.frequency!=='once','المصروف غير متكرر');
      const start=date(d.startDate);ensure(start<=today,'لا يمكن بدء الاحتساب بتاريخ مستقبلي');
      const reason=required(d.reason,'سبب تعديل بداية الاحتساب');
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
      const old = c.id ? find(s, "owners", id) : null;
      const email = text(d.email, 200).toLowerCase();
      ensure(
        !email || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
        "البريد غير صحيح",
      );
      put(s, "owners", {
        ...old,
        id,
        displayName: required(d.displayName, "اسم المالك").slice(0, 100),
        phoneNumber: text(d.phoneNumber, 30),
        email,
        notes: text(d.notes),
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      });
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
      s.registrationRequests.push({
        id: c.requestId,
        ownerId: a.ownerRecordId || a.uid,
        applicantId: a.uid,
        ...(d.waitlist === true ? {waitlist:true} : {}),
        ownerName: s.owners.find(o => o.id === (a.ownerRecordId || a.uid))?.displayName || a.displayName,
        horseName: required(d.horseName, "اسم الخيل").slice(0, 100),
        age: required(d.age, "العمر").slice(0, 30),
        registrationNum: text(d.registrationNum),
        notes: text(d.notes),
        requestType: d.requestType,
        services: requestedServices(s, d.services),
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
      ensure(
        ["pending", "reviewing"].includes(r.status),
        "تمت مراجعة الطلب بالفعل",
      );
      ensure(
        ["awaiting_owner_approval", "rejected"].includes(d.status),
        "حالة الطلب غير صحيحة",
      );
      // إسطبلي: العرض للمالك يحتاج رسوماً مكتوبة؛ الحقل الفارغ كان يُرسل عرضاً بصفر.
      ensure(d.status === "rejected" || (d.boardingFee !== "" && d.boardingFee !== null && d.boardingFee !== undefined), "اكتب رسوم الإيواء الشهرية");
      Object.assign(r, {
        status: d.status,
        boardingFee: d.status === "rejected" && (d.boardingFee === "" || d.boardingFee == null) ? 0 : money(num(d.boardingFee, "رسوم الإيواء")), // إسطبلي: المبالغ بالهللة
        // إسطبلي: ختم المراجعة من الخادم؛ القبول يرفض أي طلب لم تراجعه الإدارة عبر هذا الأمر.
        reviewedBy: a.uid,
        reviewedAt: now,
        ...(d.services !== undefined ? { services: reviewedServices(s, d.services) } : {}),
        // إسطبلي (الجولة ٢٦): بداية احتساب رسوم الإيواء في العرض: شهر الدخول (الافتراضي) أو شهر لاحق يحدده الإسطبل.
        billingStartMonth: reviewBillingStart(d.billingStartMonth, today),
        supervisorNotes: text(d.supervisorNotes),
        updatedAt: now,
      });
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
      if (d.decision === "decline") {
        Object.assign(r, {status:"rejected", declinedByOwner:true, updatedAt:now});
        ownerId = r.ownerId;
        break;
      }
      ensure(d.decision === undefined || d.decision === "accept", "اختر الموافقة أو الرفض");
      const fee = Number(r.boardingFee);
      ensure(typeof r.boardingFee === "number" && Number.isFinite(fee) && fee >= 0 && fee <= 1e9 && Math.abs(fee * 100 - Math.round(fee * 100)) < 1e-6,
        "رسوم الطلب غير صحيحة");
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
      ensure(!old || old.status !== "archived", "استعد الخيل قبل تعديله");
      const owner =
        s.owners.find((o) => o.id === d.ownerId) || find(s, "users", d.ownerId);
      ensure(!owner.disabled && !owner.deleted, "سجل المالك معطل أو محذوف");
      if (!old) assertOpenPeriod(s, date(d.entryDate));
      ensure(
        ["boarding", "boarding_breeding", "private"].includes(d.status),
        "حالة الخيل غير صحيحة",
      );
      const feeding = (d.feeding ?? []).map((f: any) => {
        const meal = find(s, "mealTypes", f.mealTypeId);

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
      if (old?.accountVersion) {
        ensure(
          d.status !== "private",
          "الخيل مرتبط بكشف حساب؛ استخدم إخراج الخيل لإيقاف الإيواء مع حفظ مستحقاته",
        );
        ensure(
          d.dueDate === old.dueDate,
          "موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات",
        );
        ensure(
          d.ownerId === old.ownerId,
          "الخيل مرتبط بكشف حساب؛ لا يمكن تغيير المالك مباشرة",
        );
        old.accountCycles = horseAccount(s, old, today)
          .items.filter((x) => x.kind === "boarding")
          .map((x) => ({
            dueDate: x.cycleKey || x.dueDate,
            amount: x.amount,
            baseFee: x.baseFee ?? boardingTerms(old, x.dueDate.slice(0, 7)).fee,
            billingPolicy:
              x.billingPolicy ||
              boardingTerms(old, x.dueDate.slice(0, 7)).policy,
          }));
      }
      const paymentTiming = d.paymentTiming || old?.paymentTiming || "end";
      ensure(
        ["start", "end"].includes(paymentTiming),
        "حدد موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر",
      );
      // إسطبلي (الجولة ٢٦، ح-10): تغيير موعد الاستحقاق يسري من أول دورة لم يحل موعدها ولم يُسدد منها شيء،
      // فلا تتغير مواعيد الأشهر السابقة ولا ما ظهر منها «متأخرًا».
      let timingHistory = old?.timingHistory as { month: string; timing: string }[] | undefined;
      const oldTiming = old?.paymentTiming === "start" ? "start" : "end";
      const firstCycle = old?.dueDate ? businessDay(old.accountAnchor || old.dueDate).slice(0, 7) : "";
      if (old && firstCycle && oldTiming !== paymentTiming && firstCycle <= today.slice(0, 7)) {
        const thisMonth = today.slice(0, 7);
        const cycle = horseAccount(s, old, today).items
          .find((x) => x.kind === "boarding" && String(x.cycleKey || "").slice(0, 7) === thisMonth);
        const newDue = cycleDueDate({ ...old, paymentTiming, timingHistory: undefined }, thisMonth + "-01");
        const from = cycle && cycle.paid === 0 && cycle.dueDate > today && newDue > today
          ? thisMonth : nextMonth(thisMonth + "-01").slice(0, 7);
        timingHistory = [...(timingHistory || [{ month: "0000-00", timing: oldTiming }]).filter((x) => x.month < from),
          { month: from, timing: paymentTiming }];
      }
      const billingPolicy =
        d.billingPolicy || old?.billingPolicy || "full_month";
      ensure(
        ["full_month", "per_day"].includes(billingPolicy),
        "حدد أساس احتساب رسوم الإيواء",
      );
      if (old && d.entryDate !== old.entryDate) {
        assertOpenPeriod(s, old.entryDate);
        ensure(
          !old.accountVersion,
          "تاريخ الدخول مرتبط بكشف الحساب ولا يمكن تغييره",
        );
      }
      // إسطبلي (الجولة ٢٦): بداية الاحتساب لا تسبق شهر الدخول، ولا تقع في شهر مقفل أو قبله
      // (إيراد الأشهر المقفلة محفوظ، وما يُطالب به عنها ينتظر قرار أمجد).
      const billingStart = d.status === "private" ? "" : date(d.dueDate);
      if (billingStart && (!old || billingStart !== old.dueDate || date(d.entryDate) !== old.entryDate)) {
        ensure(billingStart.slice(0, 7) >= date(d.entryDate).slice(0, 7),
          "بداية احتساب رسوم الإيواء لا تسبق شهر دخول الخيل");
        if (billingStart !== old?.dueDate) ensure(!s.financialPeriods.some((p) => p.closed && p.id >= billingStart.slice(0, 7)),
          "بداية احتساب رسوم الإيواء تقع في شهر مقفل أو قبله؛ اختر شهرًا بعد آخر شهر مقفل");
      }
      const month = today.slice(0, 7),
        history = [...(old?.boardingHistory || [])];
      if (old && !history.length)
        history.push({
          month: "0000-00",
          fee: old.boardingFee || 0,
          policy: old.billingPolicy || "full_month",
        });
      const boardingHistory = history.filter((x) => x.month !== month);
      boardingHistory.push({
        month,
        fee: money(num(d.boardingFee, "الرسوم")), // إسطبلي: المبالغ بالهللة
        policy: billingPolicy,
      });
      // إسطبلي (الجولة ٢٦، ح-4): لا تبقى «الحالة السابقة» من أرشيف قديم على خيل غير مؤرشف.
      const { previousStatus: _archivedStatus, ...current } = old || ({} as Row);
      put(s, "horses", {
        ...current,
        billingPolicy,
        paymentTiming,
        ...(timingHistory ? { timingHistory } : {}),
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
        boardingFee: money(num(d.boardingFee, "الرسوم")), // إسطبلي: المبالغ بالهللة
        feeding,
        ...(feedingHistory ? { feedingHistory } : {}),
        notes: text(d.notes),
        photoURL: horsePhoto(d.photoURL ?? old?.photoURL ?? "", old?.photoURL),
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      });
      ownerId = owner.id;
      break;
    }
    case "horse.checkout": {
      const h = find(s, "horses", id);
      ensure(h.status !== "archived", "الخيل مؤرشف");
      ensure(
        ["customer_request", "death"].includes(d.exitReason),
        "حدد سبب الخروج",
      );
      const exit = date(d.exitDate);
      ensure(
        exit <= today && (!h.entryDate || exit >= h.entryDate),
        "الخروج يجب أن يكون بين الدخول واليوم",
      );
      assertOpenPeriod(s, exit);
      reverseFeedingPortions(s, h, day => day > exit, c.requestId, now,
        "تصحيح استهلاك بعد تاريخ خروج الخيل");
      const stays = h.stayPeriods || [{ entryDate: h.entryDate || exit }];
      ensure(!stays[stays.length - 1].exitDate, "فترة الإقامة مغلقة بالفعل");
      stays[stays.length - 1].exitDate = exit;
      h.stayPeriods = stays;
      h.previousStatus = h.status;
      Object.assign(h, {
        status: "archived",
        exitDate: date(d.exitDate),
        exitReason: d.exitReason,
        updatedAt: now,
      });
      ownerId = h.ownerId;
      break;
    }
    case "horse.restore": {
      const h = find(s, "horses", id);
      ensure(h.status === "archived", "الخيل غير مؤرشف");
      const stays = h.stayPeriods || [
        {
          entryDate: h.entryDate || businessDay(h.exitDate),
          exitDate: businessDay(h.exitDate),
        },
      ];
      ensure(
        today >= businessDay(h.exitDate),
        "تاريخ الخروج المسجل بعد اليوم؛ صحح التاريخ قبل الاستعادة",
      );
      stays.push({ entryDate: today });
      h.stayPeriods = stays;
      Object.assign(h, {
        status: h.previousStatus || "boarding",
        exitDate: null,
        exitReason: null,
        updatedAt: now,
      });
      // إسطبلي (الجولة ٢٦، ح-4): الحالة السابقة تخص الأرشيف فقط؛ بقاؤها بعد الاستعادة كان يستبعد الخيل من الرئيسية والسداد.
      delete h.previousStatus;
      ownerId = h.ownerId;
      break;
    }
    case "meal.save": {
      const old = c.id ? find(s, "mealTypes", id) : null;
      const name = required(d.name, "اسم الصنف");
      ensure(
        !s.mealTypes.some(
          (m) =>
            m.id !== id &&
            itemKey(m.name) === itemKey(name) &&
            itemKey(m.unit) === itemKey(d.unit),
        ),
        "هذا الصنف موجود؛ استخدم «المالية» ثم «مشتريات المخزون» ثم «شراء» باسم الصنف",
      );
      const similar = similarItems(s.mealTypes, name, id);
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
        ensure(!linked.length, "هذا الصنف مرتبط ببرامج هذه الخيول: " + linked.map(h=>h.name).join("، ") + ". أزله منها أولًا، ثم غيّر التصنيف.");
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
      break;
    }
    case "stock.purchase": {
      const m = find(s, "mealTypes", id),
        amount = num(d.amount, "كمية الشراء", 0.01);
      const total = money(num(d.total, "إجمالي المبلغ المدفوع", 0.01)),
        paidAt = date(d.paidAt);
      ensure(total <= 1000000, "قيمة الشراء تتجاوز حد العملية");
      ensure(paidAt <= today, "لا يمكن تسجيل شراء بتاريخ مستقبلي");
      assertOpenPeriod(s, paidAt);
      const costPeriod = String(d.costPeriod || purchasePeriod(paidAt));
      ensure(/^\d{4}-(0[1-9]|1[0-2])$/.test(costPeriod), "حدد الفترة التي يخصها الشراء");
      assertOpenPeriod(s, costPeriod + "-01");
      ensure(!accountingStart(s) || costPeriod >= accountingStart(s).slice(0, 7), "الفترة تسبق بداية الحسابات");
      ensure(
        ["bank", "cash", "card", "other"].includes(d.method),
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
      ensure(!invoiceNumber || !s.inventoryTransactions.some(t=>t.movementKind==='purchase' &&
        itemKey(t.supplier||'')===itemKey(supplier) && itemKey(t.invoiceNumber||'')===itemKey(invoiceNumber)), 'هذه الفاتورة مسجلة للمورد بالفعل');
      ensure(invoiceNumber || d.confirmSimilar===true || !s.inventoryTransactions.some(t=>t.movementKind==='purchase' &&
        t.mealTypeId===id && t.paidAt===paidAt && t.amount===amount && t.total===total),
        'يوجد شراء بنفس الصنف والكمية والمبلغ والتاريخ؛ راجع السجل أو أكد أنه شراء مستقل');
      const shortageValuation=purchaseFeedBatch(m,c.requestId,amount,total,now,s.inventoryTransactions);
      m.currentStock = stockPrecision(Number(m.currentStock || 0) + amount);
      // Latest purchase rate is used only for the open month's estimate; the invoice keeps its exact total.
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
        createdAt: now,
        updatedAt: now,
      });
      s.expensePayments.push({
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
        method: d.method,
        expenseId,
        paymentId,
        unitPrice: m.pricePerUnit,
        unit: m.unit,
        reason: text(d.notes) || "شراء مدفوع",
        balance: m.currentStock,
        performedBy: a.uid,
        createdAt: now,
      });
      break;
    }
    case "stock.purchase.correct": {
      ensure(a.role === "admin", "تصحيح عملية الشراء لمالك الإسطبل فقط");
      const original = find(s, "inventoryTransactions", id);
      ensure(original.movementKind === "purchase", "اختر عملية الشراء الأصلية من سجل المخزون");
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
      const payment = find(s, "expensePayments", original.paymentId);
      ensure(expense.stockTransactionId === id && payment.stockTransactionId === id && payment.status === "paid", "روابط الشراء والسداد تحتاج مراجعة؛ لم يُحفظ التصحيح");
      ensure(!s.inventoryTransactions.some(t => t.id === c.requestId), "معرف التصحيح مستخدم");
      // An actual physical count supersedes every earlier quantity movement.
      const reconciled = s.inventoryTransactions.some(t => t.mealTypeId === meal.id &&
        ["reconciliation", "feeding_activation"].includes(t.movementKind) && t.createdAt >= original.createdAt);
      const quantityDelta = stockPrecision(amount - oldQuantity);
      const stockDelta = reconciled ? 0 : quantityDelta;
      const balance = stockPrecision(Number(meal.currentStock || 0) + stockDelta);
      ensure(balance >= 0, "التصحيح يجعل المتوفر سالبًا؛ اجرد المخزون أولًا ثم صحح الشراء");
      const delta = money(total - oldTotal);
      const originalPeriod = expense.costPeriod || businessDay(original.paidAt).slice(0,7);
      const closed = s.financialPeriods.some(p => [originalPeriod, businessDay(original.paidAt).slice(0,7)].includes(p.id) && p.closed);
      const record: Row = { id:c.requestId, mealTypeId:meal.id, mealName:meal.name,
        movementKind:"purchase_correction", type:stockDelta < 0 ? "remove" : "add", amount:Math.abs(stockDelta),
        stockDelta, quantityDelta, correctedQuantity:amount, correctedTotal:total,
        previousQuantity:oldQuantity, previousTotal:oldTotal, originalPurchaseId:id, previousCorrectionId:currentId,
        reason, performedBy:a.uid, createdAt:now, paidAt:original.paidAt, unit:original.unit,
        balance, settlementPeriod:closed ? today.slice(0,7) : originalPeriod,
        stockCountPreserved:reconciled, cashDelta:delta, closedPeriodSettlement:closed,
        previousExpense:structuredClone(expense), previousPayment:structuredClone(payment) };
      const batchCorrection=correctFeedBatch(s,meal,id,amount,total,stockDelta,c.requestId,today);
      if(batchCorrection)record.batchCorrection=batchCorrection;
      if (closed && delta !== 0) {
        const expenseId=c.requestId+"_adjustment", paymentId=c.requestId+"_payment";
        ensure(!s.expenses.some(e=>e.id===expenseId)&&!s.expensePayments.some(p=>p.id===paymentId),"التسوية مسجلة بالفعل");
        s.expenses.push({id:expenseId,name:"تسوية شراء "+meal.name,cost:delta,frequency:"once",
          incurredAt:today,expenseKind:"feed_purchase",expenseCategory:"other",allocationScope:"all_active",
          chargedTo:"stable",horseIds:[],allocations:{},collectedHorseIds:[],lockedForPayments:true,
          stockTransactionId:id,purchaseAdjustment:true,mealTypeId:meal.id,createdAt:now,updatedAt:now});
        s.expensePayments.push({id:paymentId,expenseId,expenseName:"تسوية شراء "+meal.name,amount:delta,
          paidAt:today,period:today.slice(0,7),status:"paid",method:payment.method,expenseKind:"feed_purchase",
          cashCategory:"inventory",stockTransactionId:id,purchaseAdjustment:true,notes:reason,performedBy:a.uid,createdAt:now});
        record.adjustmentExpenseId=expenseId;record.adjustmentPaymentId=paymentId;
      } else if (!closed) {
        expense.cost=total;expense.quantity=amount;expense.unitPrice=Number((total/amount).toFixed(8));expense.updatedAt=now;
        payment.amount=total;payment.correctedAt=now;payment.correctionId=c.requestId;
      }
      meal.currentStock=balance;
      const latest = s.inventoryTransactions.filter(t=>t.mealTypeId===meal.id&&t.movementKind==="purchase")
        .sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt))||b.id.localeCompare(a.id))[0];
      if(latest?.id===id) meal.pricePerUnit=Number((total/amount).toFixed(8));
      original.latestCorrectionId=c.requestId;
      s.inventoryTransactions.push(record);
      break;
    }
    case "stock.reconcile": {
      const meal = find(s, "mealTypes", id);
      const actual = num(d.actualQuantity, "الكمية الفعلية");
      const reason = required(d.reason, "سبب فرق الجرد");
      const activating = !meal.autoFeedingFrom;
      ensure(!activating || d.activate === true,
        "أكد تفعيل الصرف التلقائي من المتوفر فعليًا");
      const before = Number(meal.currentStock || 0), delta = stockPrecision(actual - before);
      const beforeValue = batchStockValue(meal);
      if(meal.feedBatches) {
        if(delta>0)addCountedStock(meal,c.requestId,stockPrecision(Math.max(0,actual)-Math.max(0,before)),now,d);
        else if(delta<0)meal.feedBatches=takeFeedBatches(meal.feedBatches,Math.min(-delta,Math.max(0,before)),now).batches;
      }
      meal.currentStock = stockPrecision(actual);
      meal.autoFeedingFrom = meal.autoFeedingFrom || addFeedingDays(today, 1);
      // This count is an actual quantity now; the already elapsed part of today must not be deducted again.
      meal.autoFeedingThrough = today;
      meal.stockReconciledAt = now;
      for (const horse of s.horses.filter(h => h.feeding?.some((f: any) => f.mealTypeId === id)))
        if (!horse.feedingHistory?.length)
          horse.feedingHistory = [{ from: "0000-00-00", feeding: structuredClone(horse.feeding || []), createdAt: now }];
      s.inventoryTransactions.push({ id: c.requestId, mealTypeId: id, mealName: meal.name,
        itemKind: meal.itemKind || "feed", type: delta < 0 ? "remove" : "add", movementKind: activating ? "feeding_activation" : "reconciliation",
        ...(meal.feedBatches ? { countCostCents: Math.round((beforeValue.value-batchStockValue(meal).value)*100),
          countUnpriced: beforeValue.unvalued !== batchStockValue(meal).unvalued || before < 0 && actual > before } :
          meal.pricePerUnit > 0 || !delta ? { countCostCents: Math.round(-delta * (meal.pricePerUnit || 0)*100) } : {}),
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
      s.mealTypes = s.mealTypes.filter((x) => x.id !== id);
      break;
    case "stock.move": {
      const m = find(s, "mealTypes", id),
        amount = num(d.amount, "الكمية", 0.01);
      ensure(["add", "remove"].includes(d.type), "حدد نوع الحركة");
      const balance = stockPrecision(
        m.currentStock + (d.type === "add" ? amount : -amount),
      );
      ensure(balance >= 0, "الكمية تتجاوز المتوفر");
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
      ensure(a.role==='admin','اعتماد قيمة المخزون القديم لمالك الإسطبل فقط');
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
      if (a.role === "employee") ensure((!old || cashCategory(old) !== "salary") && cashCategory(d) !== "salary", "الرواتب لمالك الإسطبل فقط");
      if (old?.frequency === "once")
        assertOpenPeriod(s, businessDay(old.incurredAt || old.createdAt));
      if (d.frequency === "once")
        assertOpenPeriod(
          s,
          date(
            d.incurredAt ||
              old?.incurredAt ||
              businessDay(old?.createdAt) ||
              today,
          ),
        );
      ensure(
        !old || !s.expensePayments.some((p) => p.expenseId === id),
        "المصروف مرتبط بسداد؛ أنشئ مصروفًا جديدًا للتغييرات",
      );
      ensure(
        !old?.collectedHorseIds?.length && !old?.lockedForReceipts,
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
      const startMonth = d.startMonth || old?.startMonth || "";
      if (startMonth) monthlyExpense({ id: "validation", cost: 0 }, startMonth);
      ensure(["stable", "owner"].includes(chargedTo), "حدد من يتحمل المصروف");
      ensure(
        chargedTo !== "owner" ||
          ids.every((i) => {
            const horse = find(s, "horses", i);
            return !isPrivateHorse(horse);
          }),
        "مصروفات الخيل الملك الخاص على الإسطبل ولا تُضاف على المالك",
      );
      ensure(
        chargedTo !== "owner" ||
          (d.frequency === "once" && ids.length && expenseKind === "operating"),
        "بند «مصروفات على المالك» يجب أن يكون تشغيلًا لمرة واحدة على خيل محددة",
      );
      put(s, "expenses", {
        id,
        name: required(d.name, "اسم المصروف"),
        cost,
        frequency: d.frequency,
        allocationScope,
        expenseKind,
        expenseCategory,
        chargedTo,
        startMonth,
        incurredAt:
          d.frequency === "once"
            ? date(
                d.incurredAt ||
                  old?.incurredAt ||
                  businessDay(old?.createdAt) ||
                  today,
              )
            : "",
        ...(matchedFeed ? { mealTypeId: matchedFeed.id } : {}),
        horseIds: ids,
        allocations: chargedTo === "owner" ? shares(cost, ids) : {},
        collectedHorseIds: [],
        createdAt: old?.createdAt ?? now,
        updatedAt: now,
      });
      syncOwnerCharge(s, id);
      break;
    }
    case "expense.delete":
      ensure(a.role === "admin", "حذف المصروف لمالك الإسطبل فقط");
      if (find(s, "expenses", id).frequency === "once")
        assertOpenPeriod(
          s,
          businessDay(
            find(s, "expenses", id).incurredAt ||
              find(s, "expenses", id).createdAt,
          ),
        );
      ensure(
        !s.expensePayments.some((p) => p.expenseId === id),
        "المصروف مرتبط بسجلات سداد ولا يمكن حذفه",
      );
      ensure(
        !find(s, "expenses", id).collectedHorseIds?.length &&
          !find(s, "expenses", id).lockedForReceipts,
        "المصروف مرتبط بدفعة مستلمة ولا يمكن حذفه",
      );
      s.expenses = s.expenses.filter((e) => e.id !== id);
      syncOwnerCharge(s, id);
      break;
    case "expense.pay": {
      const period = required(d.period, "شهر المصروف");
      const definitions = expensePeriodState(s, period);
      const e = find(definitions, "expenses", id);
      if (a.role === "employee") ensure(cashCategory(e) !== "salary", "الرواتب لمالك الإسطبل فقط");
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
        "شراء هذا الصنف يسجل ويسدد من المخزون؛ لا تسدد خطة الشراء مرة ثانية",
      );
      const planned = expensePlan(s, e, period);
      const remaining = money(planned - expensePaid(s, e.id, period));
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
      ensure(a.role === "admin", "إلغاء السداد لمالك الإسطبل فقط");
      const p = find(s, "expensePayments", id);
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
    case "finance.snapshot": {
      ensure(a.role === "admin", "حفظ التقرير المالي لمالك الإسطبل فقط");
      const month = required(d.month, "الشهر");
      monthlyExpense({ id: "validation", cost: 0 }, month);
      ensure(
        !s.financialReports.some((r) => r.id === month),
        "يوجد تقرير محفوظ لهذا الشهر",
      );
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
      });
      break;
    }
    case "income.void": {
      ensure(a.role === "admin", "إلغاء دفعة المالك لمالك الإسطبل فقط");
      const receipt = find(s, "income", id);
      ensure(isReceipt(receipt), "الدفعة ملغاة أو سبق تصحيحها");
      const h = find(s, "horses", receipt.horseId);
      ensure(d.expectedRevision === accountRevision(s, h), "تغير كشف الحساب؛ حدّث الشاشة قبل إلغاء الدفعة");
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
      refreshAccountBalance(s, h, today, now);
      ownerId = h.ownerId;
      break;
    }
    case "income.correct":
    case "income.pay": {
      const correcting = c.action === "income.correct";
      if (correcting) ensure(a.role === "admin", "تصحيح دفعة المالك لمالك الإسطبل فقط");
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
        d.expectedRevision === accountRevision(a.role === "employee" ? { ...s, ...employeeLedger(s) } : s, h),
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
      ensure(amount >= 0.01 && amount <= 1000000, "المبلغ يجب أن يكون بين هللة ومليون ريال");
      ensure(!s.income.some(r => r.id === c.requestId), "معرف الدفعة مستخدم سابقًا");
      ensure(
        ["bank", "cash", "card", "other"].includes(d.method),
        "حدد طريقة استلام الدفعة",
      );
      ensure(
        Array.isArray(d.periods || []) && (d.periods || []).length <= 120,
        "الأشهر المحددة غير صحيحة",
      );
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
      }
      const plan = planPayment(s, h, { ...d, amount }, today);
      if (d.paymentType === "monthly" && !correcting)
        ensure(
          !plan.account.items.some((x) => x.remaining > 0 && x.dueDate.slice(0, 7) < paidAt.slice(0, 7)),
          "على المالك متأخرات؛ اختر «سداد المتأخر» وحدد الأشهر مع الشهر الحالي",
        );
      if (d.paymentType === "monthly" && !correcting)
        ensure(
          plan.selectedBalance > 0 && amount === plan.selectedBalance,
          "المبلغ يجب أن يساوي المتبقي من مستحق الشهر المحدد من تاريخ استلام الدفعة",
        );
      const firstMonth = plan.account.items.find((x) => x.kind === "boarding")?.dueDate.slice(0, 7);
      // A payment dated before the statement's first month used to turn silently into advance credit.
      ensure(
        !firstMonth || paidAt.slice(0, 7) >= firstMonth || (d.periods?.length && plan.advance === 0),
        `تاريخ استلام الدفعة قبل أول شهر في كشف الحساب (${firstMonth})؛ اختر الشهر الذي تخصه الدفعة`,
      );
      if (original) {
        // A correction must not silently turn paid months into advance credit.
        const before = original.accountVersion ? Number(original.advanceAmount || 0) : 0;
        ensure(
          plan.advance <= before + 0.001,
          "سيحوّل التصحيح المبلغ إلى دفعة مقدّمة لأن مستحق الشهر تم سداده أو خارج كشف الحساب؛ اختر «سداد المتأخر» وحدد الشهر الذي تخصه الدفعة",
        );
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
      h.accountCycles = plan.account.items
        .filter((x) => x.kind === "boarding")
        .map((x) => ({
          dueDate: x.cycleKey || x.dueDate,
          amount: x.amount,
          baseFee: x.baseFee ?? boardingTerms(h, x.dueDate.slice(0, 7)).fee,
          billingPolicy:
            x.billingPolicy || boardingTerms(h, x.dueDate.slice(0, 7)).policy,
        }));
      s.income.push({
        id: c.requestId,
        horseId: h.id,
        horseName: h.name,
        ownerId: h.ownerId,
        ownerName: h.ownerName || "",
        amount,
        accountVersion: 1,
        paymentType: d.paymentType,
        allocations: plan.allocations,
        advanceAmount: plan.advance,
        boardingFee: money(
          plan.allocations
            .filter((x) => x.kind === "boarding")
            .reduce((n, x) => n + x.amount, 0),
        ),
        expenseShares: plan.allocations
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
          ...(targetClosed ? { cashRecognitionAt: today + "T09:00:00.000Z" } : {}),
        } : {}),
      });
      const after = horseAccount(s, h, today);
      for (const item of after.items.filter((x) => x.kind === "expense")) {
        const e = s.expenses.find((e) => e.id === item.expenseId);
        if (!e) continue;
        if (item.paid > 0) e.lockedForReceipts = true;
        if (item.remaining === 0)
          e.collectedHorseIds = [
            ...new Set([...(e.collectedHorseIds || []), h.id]),
          ];
      }
      h.accountExtras = after.items
        .filter((x) => x.kind === "expense")
        .map((x) => ({
          id: x.id,
          expenseId: x.expenseId,
          ...(x.incurredAt ? {incurredAt:x.incurredAt} : {}),
          dueDate: x.dueDate,
          name: x.name,
          amount: x.amount,
        }));
      const unpaid = after.items.find(
        (x) => x.kind === "boarding" && x.remaining > 0,
      );
      const last =
        after.items.filter((x) => x.kind === "boarding").at(-1)?.cycleKey ||
        h.accountAnchor;
      h.dueDate = unpaid?.cycleKey || nextMonth(last);
      h.updatedAt = now;
      refreshAccountBalance(s, h, today, now);
      ownerId = h.ownerId;
      break;
    }
    case "income.collect": {
      const h = find(s, "horses", id);
      ensure(
        !h.accountVersion,
        "هذا الخيل يستخدم كشف الحساب الجديد؛ حدّث التطبيق لتسجيل الدفعات",
      );
      ensure(
        h.billingPolicy !== "per_day",
        "الخيل يحتسب بالأيام؛ استخدم كشف الحساب الجديد لتسجيل الدفعة",
      );
      ensure(
        ["boarding", "boarding_breeding"].includes(h.status),
        "الخيل غير مشمول بالدفعات المستلمة",
      );
      ensure(
        h.dueDate === d.expectedDueDate,
        "تغير موعد الاستحقاق؛ حدث الشاشة قبل الدفعات المستلمة",
      );
      date(h.dueDate);
      const invoiceId = h.id + "_" + h.dueDate;
      ensure(
        !s.income.some((i) => i.id === invoiceId),
        "استُلمت دفعة هذه الدورة سابقًا",
      );
      const b = bill(s, h);
      ensure(
        b.amount === Number(d.expectedAmount),
        "تغير المبلغ؛ راجع تفاصيل الدفعات المستلمة",
      );
      s.income.push({
        id: invoiceId,
        horseId: h.id,
        horseName: h.name,
        ownerId: h.ownerId,
        ownerName: h.ownerName,
        amount: b.amount,
        boardingFee: h.boardingFee,
        expenseShares: b.extras.map((e) => ({
          expenseId: e.id,
          name: e.name,
          amount: e.allocations[h.id],
        })),
        status: "collected",
        dueDate: h.dueDate,
        collectedAt: now,
        month: Number(today.slice(5, 7)),
        year: Number(today.slice(0, 4)),
        createdAt: now,
        performedBy: a.uid,
      });
      b.extras.forEach(
        (e) => (e.collectedHorseIds = [...(e.collectedHorseIds ?? []), h.id]),
      );
      h.dueDate = nextMonth(h.dueDate);
      h.updatedAt = now;
      ownerId = h.ownerId;
      break;
    }
    case "profile.save": {
      const u = find(s, "users", a.uid);
      u.displayName = safeName(d.displayName);
      ensure(u.displayName, "أكمل الاسم");
      u.phoneNumber = safePhone(d.phoneNumber);
      ownerId = a.uid;
      break;
    }
    case "settings.save":
      ensure(a.role === "admin", "الإعدادات لمالك الإسطبل فقط");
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
      ensure(serviceActions.has(c.action), "عملية غير معروفة");
      ownerId = applyServiceCommand(s, a, c, now, today);
  }
  if(stockMeal) {
    const movement=s.inventoryTransactions.find(t=>t.id===c.requestId);
    const after=stockCents(stockMeal);
    if(movement) movement.stockDeltaCents=beforeStock==null || after==null ? null : after-beforeStock;
  }
  for(const meal of s.mealTypes)validateBatchBalance(meal);
  if (financialActions.has(c.action)||["finance.setup","expense.start","expense.salary.settle-history"].includes(c.action)) refreshPeriod(s, today);
  s.activities.push({
    id: c.requestId,
    action: c.action,
    performedBy: a.uid,
    performedByName: a.displayName,
    ...(ownerId ? { ownerId } : {}),
    createdAt: now,
  });
  return s;
}
