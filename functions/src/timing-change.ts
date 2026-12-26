// إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع». يرسله مالك الخيل (أو وكيله) فقط حين يكون موعد استحقاق رسوم الإيواء
// في الإسطبل «يختاره مالك الخيل (أول الشهر أو آخره)»، ويوافق عليه مالك الإسطبل أو يرفضه. الموافقة تسري من أول شهر لم يحل
// موعده، بلا أثر رجعي، بمنطق تعديل الموعد من نموذج الخيل نفسه (الجولة ٢٦، ح-10).
import { ensure, nextMonth, OPEN_REQUEST, staff, type Actor, type Command, type Row, type State } from "./domain";
import { ALL_OWNERS, chargeDueDate, cycleDueDate, horseAccount, refreshAccountBalance } from "./accounts";
import { businessDay } from "./dates";
import { stableSetup } from "./stable-setup";
import { isPrivateHorse } from "./services";
import { LAYER_LIMITS } from "./layer-text";

export const TIMING_REQUEST = "timing_change";
export const timingActions = new Set(["timing.change.request", "timing.change.cancel", "timing.change.review"]);
/** أوامر جهة مالك الخيل (مالك أو وكيل). المراجعة لإدارة الإسطبل والموظف. */
export const ownerTimingActions = new Set(["timing.change.request", "timing.change.cancel"]);
/** سبب إغلاق الطلب تلقائيًا حين يحدد الإسطبل الموعد بنفسه. نص العرض في الواجهة (timingRequestClosedStableFixed). */
export const TIMING_CLOSED_STABLE_FIXED = "stable_timing_fixed";

type Timing = "start" | "end";
const ownerKey = (a: Actor) => a.ownerRecordId || a.uid;
const activeBoarding = (h: Row) => !isPrivateHorse(h) && ["boarding", "boarding_breeding"].includes(h.status);

/** إسطبلي (الجولة ٢٦، ح-10): تغيير موعد الاستحقاق يسري من أول دورة لم يحل موعدها ولم يُسدد منها شيء،
 *  فلا تتغير مواعيد الأشهر السابقة ولا ما ظهر منها «متأخرًا». يعيد سجل المواعيد الجديد وشهر السريان،
 *  أو لا شيء حين لا يلزم سجل (الموعد نفسه، أو لا بند في الكشف بعد فيسري الموعد على كل دوراته).
 *  إسطبلي (الجولة ٣١، م٦): أول شهر يسري عليه = الشهر التالي لآخر شهر فيه بند قائم في الكشف (إيواء أو خدمة أو مصروف على المالك)
 *  حلّ موعده، أو سُدّد منه شيء، أو يصير بالموعد الجديد مستحقًا اليوم أو قبله. كان يُحسب من بداية الإيواء وحدها، فخيل يبدأ
 *  إيواؤه الشهر القادم (أو عليه سند قديم) كان يؤخّر مصروفًا ظهر مستحقًا. «رصيد سابق» تاريخه ثابت فلا يتأثر. */
export function scheduleTimingChange(s: State, old: Row, timing: Timing, today: string) {
  const oldTiming: Timing = old.paymentTiming === "start" ? "start" : "end";
  if (oldTiming === timing) return undefined;
  const changed = { ...old, paymentTiming: timing, timingHistory: undefined };
  const charges = new Map(((old.serviceCharges || []) as Row[]).map((c) => ["service_charge_" + c.id, businessDay(c.date)]));
  const fixed: string[] = [];
  for (const item of horseAccount(s, old, today, undefined, ALL_OWNERS).items) {
    if (item.kind === "opening") continue;
    // شهر البند الذي يحدد موعده: شهر الدورة للإيواء والخدمة الشهرية، ويوم المصروف أو الخدمة المسجلة لغيرهما.
    const day = item.kind === "boarding" ? String(item.cycleKey || item.dueDate)
      : item.id.startsWith("service_charge_") ? charges.get(item.id) || item.dueDate
      : item.kind === "service" ? item.id.slice(-7) + "-01"
      : String(item.incurredAt || item.dueDate);
    const monthly = item.kind === "boarding" || (item.kind === "service" && !item.id.startsWith("service_charge_"));
    const newDue = monthly ? cycleDueDate(changed, day.slice(0, 7) + "-01") : chargeDueDate(changed, day);
    if (item.paid > 0 || item.dueDate <= today || newDue <= today) fixed.push(day.slice(0, 7));
  }
  const last = fixed.sort().pop(), thisMonth = today.slice(0, 7);
  const firstCycle = old.dueDate ? businessDay(old.accountAnchor || old.dueDate).slice(0, 7) : "";
  if (!last && (!firstCycle || firstCycle > thisMonth)) {
    // إسطبلي (الجولة ٢٩، مراجعة م-1): لا بند ثابت ولم تبدأ دوراته، فالموعد الجديد يسري على كل الدورات. وإن كان للخيل سجل مواعيد
    // قديم فهو يحدد الاستحقاق قبل `paymentTiming` (accounts.ts)، فيُستبدل بسطر واحد بالموعد الجديد، وإلا بقي الموعد القديم فعليًا.
    return old.timingHistory ? { from: firstCycle || thisMonth, timingHistory: [{ month: "0000-00", timing }] } : undefined;
  }
  const from = last ? nextMonth(last + "-01").slice(0, 7) : thisMonth;
  const timingHistory = [...((old.timingHistory as { month: string; timing: string }[] | undefined) || [{ month: "0000-00", timing: oldTiming }])
    .filter((x) => x.month < from), { month: from, timing }];
  return { from, timingHistory };
}

/** إسطبلي (الجولة ٢٩، مراجعة ن-4): سبب إغلاق الطلب تلقائيًا حين يتغير موعد الخيل أو حالته أو مالكه بعد إرسال الطلب
 *  (timingChangeClosedHorseChanged)، فلا يبقى معلقًا ولا يُضطر مالك الإسطبل إلى «رفض» طلب نُفّذ أو لم يعد له محل. */
export const TIMING_CLOSED_HORSE_CHANGED = "horse_changed";
export function closeStaleTimingRequests(s: State, horseId: string, now: string) {
  const h = s.horses.find((x) => x.id === horseId);
  for (const r of s.registrationRequests) {
    if (r.requestType !== TIMING_REQUEST || r.status !== "pending" || r.horseId !== horseId) continue;
    if (h && h.ownerId === r.ownerId && activeBoarding(h) && (h.paymentTiming === "start" ? "start" : "end") === r.fromTiming) continue;
    Object.assign(r, { status: "closed", closedReason: TIMING_CLOSED_HORSE_CHANGED, updatedAt: now });
  }
}

/** يغلق طلبات تغيير الموعد المفتوحة حين يصير موعد الإسطبل ثابتًا (أول كل شهر أو آخره). */
export function closeTimingRequests(s: State, now: string) {
  if (stableSetup(s).dueTiming === "owner_choice") return;
  for (const r of s.registrationRequests)
    if (r.requestType === TIMING_REQUEST && r.status === "pending")
      Object.assign(r, { status: "closed", closedReason: TIMING_CLOSED_STABLE_FIXED, updatedAt: now });
}

/** يعيد معرّف مالك الخيل صاحب الطلب. */
export function applyTimingCommand(s: State, a: Actor, c: Command, now: string, today: string): string | undefined {
  const d = c.data ?? {};
  switch (c.action) {
    case "timing.change.request": {
      ensure(a.role === "owner" || a.role === "viewer", "هذه العملية متاحة لمالك الخيل ووكيل المالك");
      const h = s.horses.find((x) => x.id === c.id && x.ownerId === ownerKey(a));
      ensure(h, "الخيل غير موجود ضمن الخيل المسجلة");
      ensure(activeBoarding(h), "اختر خيل إيواء نشطًا");
      ensure(stableSetup(s).dueTiming === "owner_choice", "يحدد الإسطبل موعد استحقاق رسوم الإيواء؛ لا يُرسل طلب تغيير موعد الدفع");
      const from: Timing = h.paymentTiming === "start" ? "start" : "end";
      ensure(d.timing === "start" || d.timing === "end", "اختر موعد الدفع المطلوب: أول كل شهر أو آخر كل شهر");
      ensure(d.timing !== from, "هذا هو موعد الدفع الحالي للخيل");
      ensure(!s.registrationRequests.some((r) => r.requestType === TIMING_REQUEST && r.horseId === h.id && r.status === "pending"),
        "يوجد طلب تغيير موعد الدفع لهذا الخيل بانتظار المراجعة");
      ensure(s.registrationRequests.filter((r) => r.ownerId === h.ownerId && OPEN_REQUEST.includes(r.status)).length < LAYER_LIMITS.openRequestsPerOwner,
        "اكتمل عدد الطلبات المفتوحة");
      const note = String(d.note ?? "").trim().slice(0, 200);
      s.registrationRequests.push({
        id: c.requestId, requestType: TIMING_REQUEST, horseId: h.id, horseName: h.name, ownerId: h.ownerId,
        ownerName: h.ownerName || a.displayName, applicantId: a.uid, fromTiming: from, toTiming: d.timing,
        ...(note ? { notes: note } : {}), status: "pending", createdAt: now, updatedAt: now,
      });
      return h.ownerId;
    }
    case "timing.change.cancel": {
      ensure(a.role === "owner" || a.role === "viewer", "هذه العملية متاحة لمالك الخيل ووكيل المالك");
      const r = s.registrationRequests.find((x) => x.id === c.id && x.requestType === TIMING_REQUEST && x.ownerId === ownerKey(a));
      ensure(r, "طلب تغيير موعد الدفع غير موجود");
      ensure(r.status === "pending", "تغيرت حالة الطلب. راجع آخر تحديث");
      Object.assign(r, { status: "cancelled", cancelledBy: a.uid, updatedAt: now });
      return r.ownerId;
    }
    case "timing.change.review": {
      // إسطبلي (D-128، P-020): والموظف كذلك. الموعد الجديد يسري من أول شهر لم يحل موعده، فلا يتغيّر مبلغ مستحق.
      ensure(staff(a), "هذه العملية متاحة للإدارة والموظف فقط");
      const r = s.registrationRequests.find((x) => x.id === c.id && x.requestType === TIMING_REQUEST);
      ensure(r, "طلب تغيير موعد الدفع غير موجود");
      ensure(r.status === "pending", "تغيرت حالة الطلب. راجع آخر تحديث");
      ensure(d.decision === "approve" || d.decision === "reject", "اختر إجراءً للطلب");
      if (d.decision === "reject") {
        Object.assign(r, { status: "rejected", decisionBy: a.uid, updatedAt: now });
        return r.ownerId;
      }
      ensure(stableSetup(s).dueTiming === "owner_choice", "يحدد الإسطبل موعد استحقاق رسوم الإيواء؛ لا يُقبل طلب تغيير موعد الدفع");
      const h = s.horses.find((x) => x.id === r.horseId);
      ensure(h && h.ownerId === r.ownerId && activeBoarding(h), "تعذر تغيير الموعد بعد تغير بيانات الخيل");
      ensure((h.paymentTiming === "start" ? "start" : "end") === r.fromTiming, "تغيّر موعد الدفع لهذا الخيل بعد إرسال الطلب");
      const change = scheduleTimingChange(s, h, r.toTiming, today);
      const effectiveMonth = change?.from || [String(businessDay(h.accountAnchor || h.dueDate || today)).slice(0, 7), today.slice(0, 7)].sort().pop()!;
      h.paymentTiming = r.toTiming;
      if (change) h.timingHistory = change.timingHistory;
      h.updatedAt = now;
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      Object.assign(r, { status: "approved", effectiveMonth, decisionBy: a.uid, updatedAt: now });
      return r.ownerId;
    }
  }
  ensure(false, "عملية غير معروفة");
}
