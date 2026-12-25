// إسطبلي (D-130، T-129): مفاتيح «التحكم بالأعضاء». جدول واحد يقرؤه الخادم والشاشة، وتطابقه firestore.rules في ما يُقرأ مباشرة.
// المصدر: docs/PERMISSIONS.md، قسم «المفاتيح» (tests/switches.test.ts يقارنهما). المحفوظ هو الفرق عن الافتراضي وحده:
//   العام:   platformPublic/switches       { version, values: { primary: { publicPage: false } }, updatedAt }         يكتبه مدير المنصة (مالك الإسطبل، والزائر، وقسم «عام في التطبيق»).
//   الإسطبل: stables/{sid}/switches/main   { version, values: { employee: { paymentsRecord: false } }, updatedAt }   يكتبه مالك الإسطبل ونائبه (النائب، والموظف، ومالك الخيل، ووكيله).
// الإيقاف يمنع الأمر الجديد، ولا يحذف شيئًا.
/** primary مالك الإسطبل، deputy نائبه، employee الموظف، owner مالك الخيل، viewer وكيله، visitor الزائر. */
export type SwitchGroup = "primary" | "deputy" | "employee" | "owner" | "viewer" | "visitor";
export type SwitchSection = "horses" | "requests" | "bookings" | "payments" | "expenses" | "stock" | "members" | "general";
/** 1 يبدأ شغّالًا، 0 يبدأ متوقفًا ويشغّله من يتحكم فيه، "L" مقفل دائمًا. الغائب: لا يخص الفئة. */
export type SwitchStart = 1 | 0 | "L";
export type SwitchDef = { section: SwitchSection; groups: Partial<Record<SwitchGroup, SwitchStart>>; permissions: readonly number[]; needs?: "requestsReview" };
export const SWITCH_GROUPS: readonly SwitchGroup[] = ["primary", "deputy", "employee", "owner", "viewer", "visitor"];
const TEAM = { primary: 1, deputy: 1, employee: 1 } as const, MANAGERS = { primary: 1, deputy: 1, employee: 0 } as const;
const MANAGERS_ONLY = { primary: 1, deputy: 1, employee: "L" } as const, OWNER_SIDE = { owner: 1, viewer: 1 } as const;
const row = (section: SwitchSection, groups: SwitchDef["groups"], permissions: readonly number[], needs?: "requestsReview"): SwitchDef => ({ section, groups, permissions, ...(needs ? { needs } : {}) });
// ٣٤ مفتاحًا: ٣٣ في النموذج المعتمد، وhorsePhoto من خطة 04 (P-086). needs: يتوقف مع مفتاح مالك الإسطبل (طلب مالك الخيل بلا من يراجعه).
// الحقوق الثابتة الأربعة (كشفه P-033، بلاغه P-071، مغادرته P-063، حسابه P-073 وP-074) ليست مفاتيح: لا يوقفها أحد.
const TABLE = {
  horsesEdit: row("horses", TEAM, [2, 3, 7]), boardingFees: row("horses", TEAM, [4]), horsesExit: row("horses", TEAM, [9, 11]),
  horsesWithBalance: row("horses", MANAGERS, [5, 6, 10]), ownersEdit: row("horses", TEAM, [12]), horsePhoto: row("horses", OWNER_SIDE, [86]),
  requestsReview: row("requests", TEAM, [14, 17, 20]), servicesEdit: row("requests", TEAM, [21, 22]), servicesRecord: row("requests", TEAM, [23, 24, 25]),
  boardingRequest: row("requests", OWNER_SIDE, [13, 15], "requestsReview"), serviceRequest: row("requests", OWNER_SIDE, [16, 18], "requestsReview"), timingRequest: row("requests", OWNER_SIDE, [19], "requestsReview"),
  bookingsManage: row("bookings", TEAM, [26, 27, 28, 29, 30]), bookingFeeWaive: row("bookings", TEAM, [31, 85]),
  visitBooking: row("bookings", { visitor: 1 }, [26, 28, 29]), visitBoarding: row("bookings", { visitor: 1 }, [13, 15]),
  paymentsRecord: row("payments", TEAM, [34, 36]), paymentsCorrect: row("payments", MANAGERS, [35, 37]), statementsView: row("payments", TEAM, [8, 32, 39]),
  statementsExport: row("payments", { ...TEAM, ...OWNER_SIDE }, [38]),
  expensesRecord: row("expenses", TEAM, [40, 41, 42, 44, 46]), expensesAmend: row("expenses", MANAGERS, [43, 45]),
  financeReports: row("expenses", MANAGERS_ONLY, [47, 48]), monthReopen: row("expenses", MANAGERS_ONLY, [49]),
  stockManage: row("stock", TEAM, [50, 51, 52, 53, 54, 56]), stockValue: row("stock", MANAGERS, [55]),
  invites: row("members", TEAM, [58]), membersManage: row("members", MANAGERS, [57, 59]), stableDetails: row("members", TEAM, [64]), stableSetup: row("members", MANAGERS, [65, 66]),
  publicPage: row("members", MANAGERS, [67]), messages: row("members", MANAGERS, [69, 70]), activityLog: row("members", { ...TEAM, ...OWNER_SIDE }, [72]),
  stableCreate: row("general", { ...TEAM, ...OWNER_SIDE, visitor: 1 }, [75]),
};
export type SwitchKey = keyof typeof TABLE;
export type SwitchValues = Partial<Record<SwitchGroup, Partial<Record<SwitchKey, boolean>>>>;
export type SwitchDoc = { version?: number; values?: SwitchValues };
export type SwitchChange = { group: SwitchGroup; key: SwitchKey; on: boolean };
export const SWITCHES: Readonly<Record<SwitchKey, SwitchDef>> = TABLE;
export const SWITCH_KEYS = Object.keys(TABLE) as SwitchKey[];
const startOf = (key: SwitchKey, group: SwitchGroup) => SWITCHES[key].groups[group];
/** هل يخص المفتاح هذه الفئة؟ ولو بدأ متوقفًا أو كان مقفلًا. */
export const switchCell = (key: SwitchKey, group: SwitchGroup) => startOf(key, group) !== undefined;
export const switchDefault = (key: SwitchKey, group: SwitchGroup) => startOf(key, group) === 1;
/** من يغيّره: "platform" مدير المنصة (مالك الإسطبل، والزائر، وقسم «عام في التطبيق»)، "stable" مالك الإسطبل أو نائبه، null مقفل دائمًا أو لا يخص الفئة. */
export function switchOwner(key: SwitchKey, group: SwitchGroup): "platform" | "stable" | null {
  const start = startOf(key, group);
  if (start !== 1 && start !== 0) return null;
  return group === "primary" || group === "visitor" || SWITCHES[key].section === "general" ? "platform" : "stable";
}
const chosen = (key: SwitchKey, group: SwitchGroup, doc?: SwitchDoc) => { const value = doc?.values?.[group]?.[key]; return typeof value === "boolean" ? value : switchDefault(key, group); };
/** المسموح فعليًا: العام ∩ الإسطبل ∩ ما يملكه من أعطى. الحساب الوحيد في المشروع كله. وثيقة غائبة = الافتراضي. */
export function switchOn(key: SwitchKey, group: SwitchGroup, general?: SwitchDoc, stable?: SwitchDoc): boolean {
  const owner = switchOwner(key, group), needs = SWITCHES[key].needs;
  if (!owner) return false;
  if (owner === "platform") return chosen(key, group, general);
  if (switchCell(key, "primary") && !chosen(key, "primary", general)) return false;
  if (needs && !chosen(needs, "primary", general)) return false;
  if (group === "viewer" && !chosen(key, "owner", stable)) return false;
  return chosen(key, group, stable);
}

/* ---------- صاحب الأمر ---------- */
type Member = { role: string; primary?: unknown };
/** فئة العضو: مالك الإسطبل يحمل primary، ومن دونه من الإدارة نائب. */
export const switchGroup = (member: Member): SwitchGroup => member.role === "admin" ? (member.primary === true ? "primary" : "deputy")
  : member.role === "employee" ? "employee" : member.role === "owner" ? "owner" : member.role === "viewer" ? "viewer" : "visitor";
/** كل مفاتيح العضو بوضعها الفعلي، تُحمَّل على صاحب الأمر (Actor.switches). */
export const memberSwitches = (member: Member, general?: SwitchDoc, stable?: SwitchDoc) =>
  Object.fromEntries(SWITCH_KEYS.map((key) => [key, switchOn(key, switchGroup(member), general, stable)])) as Record<SwitchKey, boolean>;
type Subject = Member & { switches?: Readonly<Record<string, boolean>> };
/** هل يقدر؟ بلا مفاتيح محمّلة (المهام المجدولة، ومعاينات النماذج، والاختبارات): الجداول الافتراضية لفئته. */
export const can = (a: Subject, key: SwitchKey) => a.switches ? a.switches[key] === true : switchDefault(key, switchGroup(a));
export const STOPPED_STABLE = "هذا الإجراء متوقف لك الآن. راجع مالك الإسطبل.";
export const STOPPED_PLATFORM = "هذا الإجراء متوقف الآن من إدارة المنصة.";
export const stoppedText = (group: SwitchGroup) => group === "primary" || group === "visitor" ? STOPPED_PLATFORM : STOPPED_STABLE;
/** سبب الرفض: من يبدأ شغّالًا له ثم أُوقف يعرف أنه أُوقف، وغيره رسالته المعتادة. */
export const why = (a: Subject, key: SwitchKey, message: string) => switchDefault(key, switchGroup(a)) ? stoppedText(switchGroup(a)) : message;

/** بلا مفتاح: حق ثابت (P-073)، وصيانة الفتح التلقائية، وسحب صاحب الطلب لطلبه (لا يضر أحدًا، ولا يبقى معلّقًا بعد إيقاف مفتاحه). */
export const FREE_ACTIONS: readonly string[] = ["profile.save", "finance.rollover", "request.withdraw", "timing.change.cancel"];
/** أمر الخادم ← مفتاحه. كل أمر في operate-needs.ts له سطر هنا، أو في FREE_ACTIONS، أو في BY_BOOKER (اختبار). */
export const ACTION_SWITCHES: Record<string, SwitchKey> = {
  "horse.save": "horsesEdit", "horse.checkout": "horsesExit", "horse.restore": "horsesExit", "owner.save": "ownersEdit", "horse.photo": "horsePhoto",
  "request.review": "requestsReview", "service.add.review": "requestsReview", "timing.change.review": "requestsReview",
  "service.save": "servicesEdit", "horse.services.save": "servicesEdit", "horse.service.pause": "servicesEdit", "horse.service.resume": "servicesEdit",
  "service.record": "servicesRecord", "service.record.cancel": "servicesRecord", "service.performance": "servicesRecord",
  "service.add.request": "serviceRequest", "service.add.respond": "serviceRequest", "timing.change.request": "timingRequest",
  "booking.review": "bookingsManage", "booking.attendance": "bookingsManage", "booking.fee.waive": "bookingFeeWaive",
  "income.collect": "paymentsRecord", "income.pay": "paymentsRecord", "visitor.payment": "paymentsRecord",
  "income.correct": "paymentsCorrect", "income.void": "paymentsCorrect", "visitor.payment.void": "paymentsCorrect",
  "expense.save": "expensesRecord", "expense.pay": "expensesRecord",
  "expense.start": "expensesAmend", "expense.delete": "expensesAmend", "expense.payment.void": "expensesAmend", // expense.start: شهر بداية المصروف (P-043)
  "finance.snapshot": "financeReports", "expense.salary.settle-history": "financeReports", "finance.reopen": "monthReopen", "finance.reclose": "monthReopen",
  "meal.save": "stockManage", "meal.delete": "stockManage", "stock.move": "stockManage", "stock.purchase": "stockManage", "stock.purchase.correct": "stockManage", "stock.reconcile": "stockManage", "feeding.skip": "stockManage",
  "stock.value": "stockValue", "settings.save": "stableDetails", "stable.setup": "stableSetup", "finance.setup": "stableSetup",
};
/** أمر واحد لأكثر من فئة: مفتاحه حسب صاحبه. إلغاء صاحب الحجز لحجزه القائم بلا مفتاح (الزائر، ومالك الخيل لحجز قديم باسمه: P-028): الإيقاف يمنع الجديد، ومن لا يقدر يلغي تُحسب عليه رسوم عدم الحضور. */
export const BY_BOOKER: Record<string, Partial<Record<SwitchGroup, SwitchKey>>> = {
  "booking.create": { visitor: "visitBooking", primary: "bookingsManage", deputy: "bookingsManage", employee: "bookingsManage" },
  "booking.cancel": { primary: "bookingsManage", deputy: "bookingsManage", employee: "bookingsManage" },
  "booking.move": { visitor: "visitBooking", primary: "bookingsManage", deputy: "bookingsManage", employee: "bookingsManage" },
  "request.create": { visitor: "visitBoarding", owner: "boardingRequest", viewer: "boardingRequest" },
  "request.accept": { visitor: "visitBoarding", owner: "boardingRequest", viewer: "boardingRequest" },
};
export const actionSwitch = (action: string, group: SwitchGroup): SwitchKey | undefined => action in BY_BOOKER ? BY_BOOKER[action][group] : ACTION_SWITCHES[action];
/** هل أوقف أحد هذا الأمر عن صاحبه؟ المتوقف افتراضيًا ليس من هنا: يُرفض في موضعه برسالته المعتادة. */
export function stopped(a: Subject, action: string) {
  const group = switchGroup(a), key = actionSwitch(action, group);
  return !!a.switches && !!key && !can(a, key) && switchDefault(key, group);
}
/** يطبّق التغييرات ويحفظ الفرق عن الافتراضي وحده. فئة رجعت كلها للافتراضي تُحذف. */
export function withChanges(values: SwitchValues | undefined, changes: readonly SwitchChange[]): SwitchValues {
  const next: SwitchValues = { ...values };
  for (const { group, key, on } of changes) {
    const rows = { ...next[group] };
    if (on === switchDefault(key, group)) delete rows[key]; else rows[key] = on;
    if (Object.keys(rows).length) next[group] = rows; else delete next[group];
  }
  return next;
}
