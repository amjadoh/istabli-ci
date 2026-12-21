/**
 * Server commands for services and bookings. Called from applyCommand inside
 * the same Firestore transaction, so a booking, its place in the slot and any
 * charge it creates are saved together or not at all.
 */
import { ensure, date, money, staff, type Actor, type Collection, type Command, type Row, type State } from "./domain";
import {readSchedule,agreedSchedule} from "./service-schedule";
import { assertOpenPeriod } from "./periods";
import { LAYER_LIMITS, riyadhDay, safeName } from "./layer-text";
import { refreshAccountBalance } from "./accounts";
import { accountingStart } from "./accounting-boundary";
import { horsePresentOn } from "./feeding";
import {
  BOARDING_SERVICE_ID, SERVICE_UNITS, SESSION_DURATIONS, BOOKING_WINDOW_DAYS, MAX_SERVICE_CHARGES,
  OPEN_BOOKING, addDays, bookingFee, bookingPolicy, bookingPrice, cents, generateSlots,
  ownsBooking, isLateCancellation, isPrivateHorse, lineTotal, perUsePrice, slotDocId, slotStart,
  subscriptionPrice, upcomingServiceBookings, validTime, visitorBalance, weekday, normalizePhone, overlaps,
} from "./services";

export const serviceActions = new Set([
  "service.add.request", "service.add.review", "service.add.respond","service.performance",
  "service.save",
  "horse.services.save",
  "service.record",
  "service.record.cancel",
  "booking.create",
  "booking.review",
  "booking.cancel",
  "booking.move",
  "booking.attendance",
  "visitor.payment",
  "visitor.payment.void",
]);
/** Commands open to owners and visitors; every other service command is for staff. */
export const bookerActions = new Set(["booking.create", "booking.cancel", "booking.move","service.add.request","service.add.respond"]);

const text = (v: unknown, max = 500) => String(v ?? "").trim().slice(0, max);
const required = (v: unknown, label: string, max = 100) => {
  const s = text(v, max);
  ensure(s, `أكمل ${label}`);
  return s;
};
const amount = (v: unknown, label: string) => {
  const n = Number(v);
  ensure(v !== "" && v !== null && v !== undefined && Number.isFinite(n) && n >= 0 && n <= 1000000,
    `قيمة ${label} غير صحيحة`);
  return money(n);
};
const integer = (v: unknown, label: string, min: number, max: number) => {
  const n = Number(v);
  ensure(Number.isInteger(n) && n >= min && n <= max, `قيمة ${label} غير صحيحة`);
  return n;
};
function find(s: State, c: Collection, id?: string) {
  const r = (s[c] || []).find((x) => x.id === id);
  ensure(r, "السجل غير موجود");
  return r;
}
const ownerKey = (a: Actor) => a.ownerRecordId || a.uid;
const isBooker = (a: Actor) => a.role === "owner" || a.role === "viewer" || a.role === "visitor";
export { ownsBooking } from "./services";
/** رسالة منع الحجز لمن عليه رسوم عدم حضور أو إلغاء متأخر غير مسددة في حسابه كزائر. */
const blockedText = (mine: boolean, unpaidFees: number) =>
  `على ${mine ? "حسابك" : "حساب الزائر"} رسوم عدم حضور أو إلغاء متأخر غير مسددة بقيمة ${unpaidFees} ر.س، ويمكن الحجز بعد سدادها في الإسطبل`;
const sameName = (a: unknown, b: unknown) => String(a).trim().toLowerCase() === String(b).trim().toLowerCase();

/** Horse charge from a per-use service or an owner booking; a closed month is never changed. */
function chargeHorse(s: State, h: Row, charge: Row, today: string, now: string) {
  ensure(!isPrivateHorse(h), "الخيل ملك الإسطبل ولا يُحتسب عليه سداد");
  const charges = [...(h.serviceCharges || [])];
  ensure(charges.length < MAX_SERVICE_CHARGES, "سجل خدمات الخيل يحتاج ترحيلًا قبل الإضافة");
  ensure(!charges.some((c: Row) => c.id === charge.id), "الخدمة مسجلة سابقًا");
  charges.push(charge);
  h.serviceCharges = charges;
  h.updatedAt = now;
  if (h.accountVersion) refreshAccountBalance(s, h, today, now);
}
const chargeDay = (s: State, day: string, today: string) =>
  s.financialPeriods.some((p) => p.id === day.slice(0, 7) && p.closed) ? today : day;

function visitorAccount(s: State, id: string) {
  return (s.visitorAccounts || []).find((x) => x.id === id);
}
function changeSlot(s: State, b: Row, delta: 1 | -1, now: string) {
  const id = slotDocId(b.serviceId, b.date);
  let doc = s.bookingSlots.find((x) => x.id === id);
  if (!doc) {
    // إسطبلي: إنقاص عداد يوم غير محمّل لا يمنع رفض أو إلغاء طلب قديم (العداد لا ينزل تحت الصفر أصلاً).
    if (delta < 0) return;
    doc = { id, serviceId: b.serviceId, date: b.date, counts: {} };
    s.bookingSlots.push(doc);
  }
  const next = Math.max(0, Number(doc.counts?.[b.time] || 0) + delta);
  doc.counts = { ...(doc.counts || {}), [b.time]: next };
  doc.updatedAt = now;
}
function setStatus(b: Row, status: string, a: Actor, now: string, extra: Record<string, any> = {}) {
  Object.assign(b, extra, { status, updatedAt: now });
  b.history = [...(b.history || []), { status, at: now, by: a.uid, byName: a.displayName }];
}
/** Visitor charges (sessions and fees) go to the visitor account, separate from horses. */
function chargeVisitor(s: State, b: Row, kind: "session" | "no_show" | "late_cancel", value: number, today: string, now: string) {
  if (!(value > 0)) return;
  const account = visitorAccount(s, b.visitorId);
  ensure(account, "حساب الزائر غير موجود");
  const name = kind === "session" ? b.serviceName
    : kind === "no_show" ? `رسوم عدم حضور: ${b.serviceName}` : `رسوم إلغاء متأخر: ${b.serviceName}`;
  const id = `${kind}_${b.id}`;
  ensure(!(account.charges || []).some((c: Row) => c.id === id), "الرسوم مسجلة سابقًا");
  account.charges = [...(account.charges || []), {
    id, bookingId: b.id, kind, name, amount: value, date: kind === "session" ? b.date : today,
    bookingDate: b.date, bookingTime: b.time, createdAt: now,
  }];
  account.updatedAt = now;
}
function chargeOwner(s: State, b: Row, kind: "session" | "no_show" | "late_cancel", value: number, a: Actor, today: string, now: string) {
  if (!(value > 0)) return;
  const h = find(s, "horses", b.horseId);
  const day = chargeDay(s, kind === "late_cancel" ? today : b.date, today);
  const name = kind === "session" ? b.serviceName
    : kind === "no_show" ? `رسوم عدم حضور: ${b.serviceName}` : `رسوم إلغاء متأخر: ${b.serviceName}`;
  chargeHorse(s, h, {
    id: `booking_${kind}_${b.id}`, source: "booking", bookingId: b.id, serviceId: b.serviceId,
    name, unit: "session", quantity: 1, unitPrice: value, amount: value, date: day,
    createdAt: now, createdBy: a.uid, createdByName: a.displayName,
  }, today, now);
}
function charge(s: State, b: Row, kind: "session" | "no_show" | "late_cancel", value: number, a: Actor, today: string, now: string) {
  b.charged = money(Number(b.charged || 0) + value);
  if (b.who === "owner") chargeOwner(s, b, kind, value, a, today, now);
  else chargeVisitor(s, b, kind, value, today, now);
}

function validateBookingService(d: Record<string, any>) {
  const duration = Number(d.duration);
  ensure((SESSION_DURATIONS as readonly number[]).includes(duration), "اختر مدة الجلسة");
  const breakMinutes = integer(d.breakMinutes ?? 0, "الاستراحة بين الجلسات", 0, 120);
  ensure(Array.isArray(d.days) && d.days.length > 0, "اختر أيام العمل");
  const days = [...new Set(d.days.map((x: unknown) => integer(x, "يوم العمل", 0, 6)))].sort() as number[];
  ensure(validTime(d.from) && validTime(d.to) && d.from < d.to, "حدد ساعات العمل: من الساعة وإلى الساعة");
  const slots = generateSlots({ from: d.from, to: d.to, duration, breakMinutes });
  ensure(slots.length > 0, "ساعات العمل أقصر من مدة الجلسة");
  const capacity = integer(d.capacity, "عدد الأشخاص في الموعد", 1, 200);
  const visitorPrice = amount(d.visitorPrice, "سعر الزائر");
  const ownerFree = d.ownerFree === true;
  const ownerPrice = ownerFree ? 0 : amount(d.ownerPrice, "سعر مالك الخيل");
  const p = d.policy || {};
  const freeHours = integer(p.freeHours, "مهلة الإلغاء المجاني", 0, 168);
  ensure(["none", "percent", "full"].includes(p.noShow), "حدد رسوم عدم الحضور أو الإلغاء المتأخر");
  const percent = p.noShow === "percent" ? integer(p.percent, "النسبة", 1, 100) : 0;
  return {
    duration, breakMinutes, days, from: d.from, to: d.to, capacity, visitorPrice, ownerFree, ownerPrice,
    policy: { freeHours, noShow: p.noShow, percent },
  };
}

/** Returns the owner (or visitor) the activity belongs to. */
export function applyServiceCommand(s: State, a: Actor, c: Command, now: string, today: string): string | undefined {
  const d = c.data ?? {};
  const id = c.id || c.requestId;
  if (!bookerActions.has(c.action)) ensure(staff(a), "هذه العملية متاحة للإدارة والموظف فقط");
  switch (c.action) {
    case "service.add.request": {
      const h=s.horses.find(h=>h.id===id && (a.role==="owner" || a.role==="viewer") && h.ownerId===ownerKey(a));
      ensure(h,"الخيل غير موجود ضمن خيلك");
      ensure(!isPrivateHorse(h) && h.status!=="archived","اختر خيل إيواء نشطًا");
      const svc=find(s,"services",d.serviceId);
      ensure(svc.kind==="horse" && svc.id!==BOARDING_SERVICE_ID && svc.active!==false,"اختر خدمة خيل نشطة");
      const price=amount(d.expectedPrice,"السعر");
      ensure(JSON.stringify(readSchedule(d.expectedSchedule))===JSON.stringify(readSchedule(svc.schedule)),"تغيّر جدول الخدمة. راجع المواعيد وأعد الطلب");
      ensure(price===Number(svc.price),"تغيّر سعر الخدمة. راجع السعر وأرسل الطلب مرة أخرى");
      ensure(!(h.services || []).some((e:Row)=>e.serviceId===svc.id && subscriptionPrice(e,today.slice(0,7))!==null),"الخدمة مفعّلة لهذا الخيل");
      const open=s.registrationRequests.filter(r=>r.ownerId===h.ownerId && ["pending","reviewing","awaiting_owner_approval"].includes(r.status));
      ensure(open.length<LAYER_LIMITS.openRequestsPerOwner,"اكتمل عدد الطلبات المفتوحة");
      ensure(!open.some(r=>r.horseId===h.id && r.serviceId===svc.id),"يوجد طلب مفتوح لهذه الخدمة");
      s.registrationRequests.push({id:c.requestId,requestType:"service_add",horseId:h.id,horseName:h.name,ownerId:h.ownerId,ownerName:h.ownerName || a.displayName,
        applicantId:a.uid,serviceId:svc.id,serviceName:svc.name,billing:svc.billing,unit:svc.unit||"",requestedPrice:price,
        ...(svc.schedule?{schedule:readSchedule(svc.schedule)}:{}),frequency:text(d.frequency,100),notes:text(d.notes,200),status:"pending",createdAt:now,updatedAt:now});
      return h.ownerId;
    }
    case "service.add.review":
    case "service.add.respond": {
      const r=find(s,"registrationRequests",id);
      ensure(r.requestType==="service_add","طلب إضافة الخدمة غير موجود");
      const review=c.action==="service.add.review";
      ensure(review?a.role==="admin":(a.role==="owner" || a.role==="viewer") && r.ownerId===ownerKey(a),"هذا الإجراء غير متاح لحسابك");
      ensure(r.status===(review?"pending":"awaiting_owner_approval"),"تغيرت حالة الطلب. راجع آخر تحديث");
      ensure(["reject",review?"offer":"accept",...(review?["approve"]:[])].includes(d.decision),"اختر إجراءً للطلب");
      if(d.decision==="reject"){
        Object.assign(r,{status:"rejected",updatedAt:now,decisionBy:a.uid});return r.ownerId;
      }
      const h=find(s,"horses",r.horseId),svc=find(s,"services",r.serviceId);
      ensure(h.ownerId===r.ownerId && !isPrivateHorse(h) && h.status!=="archived","تعذر التفعيل بعد تغير بيانات الخيل");
      ensure(svc.active!==false && svc.kind==="horse" && svc.billing===r.billing && (svc.unit||"")===r.unit,"تغيرت الخدمة. أرسل طلبًا جديدًا");
      const price=amount(review?d.price:r.offeredPrice,"سعر الخدمة");
      if(d.decision==="offer"){
        Object.assign(r,{status:"awaiting_owner_approval",offeredPrice:price,reviewedBy:a.uid,updatedAt:now});return r.ownerId;
      }
      ensure(price===(review?r.requestedPrice:d.expectedPrice),"راجع السعر واطلب موافقة المالك على العرض المعدل");
      const month=today.slice(0,7);
      const list=((h.services||[]) as Row[]).map(e=>({...e}));
      const entry=list.find(e=>e.serviceId===svc.id);
      ensure(!entry || subscriptionPrice(entry,month)===null,"الخدمة مفعّلة لهذا الخيل");
      if(entry) entry.history=[...entry.history.filter((p:Row)=>p.month!==month),{month,price}];
      else list.push({serviceId:svc.id,name:svc.name,billing:svc.billing,unit:svc.unit||"",history:[{month,price}]} as unknown as Row);
      const accepted=list.find(e=>e.serviceId===svc.id)!;
      delete accepted.scheduleEndsAt;delete accepted.schedule;delete accepted.nextServiceDay;
      Object.assign(accepted,agreedSchedule(r.schedule,now));
      h.services=list;h.updatedAt=now;
      if(h.accountVersion) refreshAccountBalance(s,h,today,now);
      Object.assign(r,{status:"approved",agreedPrice:price,decisionBy:a.uid,updatedAt:now});
      return r.ownerId;
    }
    case "service.save": {
      ensure(a.role === "admin", "إضافة الخدمات وتعديلها لمالك الإسطبل فقط");
      const old = s.services.find((x) => x.id === id);
      const boarding = id === BOARDING_SERVICE_ID;
      const kind = boarding ? "horse" : old?.kind || d.kind;
      ensure(["horse", "booking"].includes(kind), "حدد نوع الخدمة");
      ensure(!old || !d.kind || d.kind === old.kind, "لا يمكن تغيير نوع الخدمة بعد إضافتها");
      // إسطبلي: اسم خدمة الحجز يُنسخ إلى الصفحة العامة؛ بلا رموز مخفية وبطول محدد.
      const name = boarding ? "الإيواء" : safeName(d.name, "", LAYER_LIMITS.serviceNameMax);
      ensure(name, "أكمل اسم الخدمة");
      ensure(!s.services.some((x) => x.id !== id && sameName(x.name, name)), "توجد خدمة بنفس الاسم");
      const base: Row = {
        ...old, id, kind, name,
        description: text(d.description, 300),
        active: boarding ? true : d.active !== false,
        createdAt: old?.createdAt ?? now, createdBy: old?.createdBy ?? a.uid, updatedAt: now,
      };
      if (kind === "horse") {
        const billing = boarding ? "monthly" : old?.billing || d.billing;
        ensure(["monthly", "per_use"].includes(billing), "حدد احتساب الخدمة: شهرية ثابتة أو حسب عدد المرات");
        ensure(!old || !d.billing || d.billing === old.billing, "لا يمكن تغيير احتساب الخدمة بعد إضافة الخدمة؛ أضف خدمة جديدة");
        const unit = billing === "per_use" ? d.unit || "session" : "";
        ensure(billing !== "per_use" || Object.hasOwn(SERVICE_UNITS, unit), "حدد الوحدة");
        const price = amount(d.price, "السعر");
        const priceHistory = [...(old?.priceHistory || [])];
        if (!old || Number(old.price) !== price) priceHistory.push({ price, at: now, by: a.uid });
        Object.assign(base, {
          ...(boarding?{}:{schedule:d.schedule===undefined?old?.schedule||null:readSchedule(d.schedule)}),
          billing, unit, price, priceHistory: priceHistory.slice(-200),
          inRegistration: boarding ? true : d.inRegistration === true,
          ...(boarding ? { system: true } : {}),
        });
      } else {
        Object.assign(base, validateBookingService(d));
        // إسطبلي (قرار أمجد 2026-11-27): إيقاف خدمة حجز يلغي حجوزاتها القائمة القادمة، ويظهر الإلغاء وسببه لأصحابها،
        // ويُعيد أماكنها. لا رسوم على إلغاء من الإسطبل. يشترط تأكيداً صريحاً من المدير حتى لا يُلغى شيء دون علمه.
        if (old && old.active !== false && base.active === false) {
          const open = upcomingServiceBookings(s.bookings, id, Date.parse(now));
          const n = open.length, count = n === 1 ? "حجزًا واحدًا قائمًا" : n === 2 ? "حجزين قائمين" : `${n} حجوزات قائمة`;
          ensure(!n || d.confirmCancelBookings === true, `إيقاف الخدمة يلغي ${count}؛ أكّد الإيقاف لإلغائها`);
          if (n || d.expectedBookingIds !== undefined) {
            const reviewed = Array.isArray(d.expectedBookingIds) ? new Set(d.expectedBookingIds) : undefined;
            ensure(reviewed && reviewed.size === n && open.every(b => reviewed.has(b.id)),
              "تغيّرت الحجوزات أو لم تُراجع؛ راجع الحجوزات القادمة وأكّد الإيقاف مرة أخرى");
          }
          for (const b of open) {
            setStatus(b, "cancelled", a, now, { cancelledByStaff: true, serviceStopped: true, cancelReason: "أوقف الإسطبل هذه الخدمة" });
            changeSlot(s, b, -1, now);
          }
        }
        // إسطبلي: تعديل الأيام أو الساعات أو المدة لا يُيتِّم حجوزات قائمة (كانت تختفي من جدول الإدارة،
        // أو يتداخل حجز قديم مع موعد جديد رغم اكتمال السعة).
        if (old) {
          const grid = new Set(generateSlots(base as any));
          const stranded = s.bookings
            .filter((b) => b.serviceId === id && OPEN_BOOKING.includes(b.status) && slotStart(b.date, b.time) > Date.parse(now)
              && (!base.days.includes(weekday(b.date)) || !grid.has(b.time) || Number(b.duration) !== Number(base.duration)))
            .sort((x, y) => `${x.date}${x.time}`.localeCompare(`${y.date}${y.time}`));
          // إسطبلي: العدد بصيغة المفرد والمثنى والجمع.
          const n = stranded.length, count = n === 1 ? "حجز قائم لا يناسب" : n === 2 ? "حجزان قائمان لا يناسبان" : `${n} حجوزات قائمة لا تناسب`;
          ensure(!n,
            `يوجد ${count} الجدول الجديد (أقربها ${stranded[0]?.date} ${stranded[0]?.time}). غيّر موعدها أو ألغها أولاً، أو أبقِ الأيام والساعات والمدة كما هي.`);
        }
      }
      // إسطبلي: ما يقرؤه الزائر (القواعد تسمح له بهذه الوثائق وحدها): خدمات الحجز المفعّلة، وخدمات الخيل المعروضة
      // في نموذج طلب الإيواء. الخدمات الموقوفة وخدمات الخيل الأخرى لا تصله.
      base.visitorVisible = base.active !== false && (kind === "booking" || base.inRegistration === true);
      if(kind==="horse" && old?.active!==false && base.active===false){
        for(const h of s.horses)for(const sub of h.services||[])if(sub.serviceId===id && sub.schedule && !sub.scheduleEndsAt)sub.scheduleEndsAt=now;
      }
      const n = s.services.findIndex((x) => x.id === id);
      if (n < 0) s.services.push(base);
      else s.services[n] = base;
      return undefined;
    }
    case "horse.services.save": {
      ensure(a.role === "admin", "تحديد خدمات الخيل وأسعارها لمالك الإسطبل فقط");
      const h = find(s, "horses", id);
      ensure(h.status !== "archived", "استعد الخيل قبل تعديل خدماته");
      ensure(Array.isArray(d.services) && d.services.length <= 30, "قائمة الخدمات غير صحيحة");
      ensure(!d.services.length || !isPrivateHorse(h), "الخيل ملك الإسطبل ولا يُحتسب عليه سداد");
      const month = today.slice(0, 7);
      const wanted = new Map<string, number>();
      for (const x of d.services) {
        const svc = find(s, "services", x.serviceId);
        ensure(svc.kind === "horse" && svc.id !== BOARDING_SERVICE_ID, "اختر خدمة من خدمات الخيل");
        ensure(!wanted.has(svc.id), "لا يمكن تكرار الخدمة");
        wanted.set(svc.id, amount(x.price, "سعر " + svc.name));
      }
      const entries = ((h.services || []) as Row[]).map((e) => ({ ...e, history: [...(e.history || [])] }) as Row);
      const setPrice = (e: Row, price: number | null) => {
        if (subscriptionPrice(e, month) === price) return;
        e.history = [...e.history.filter((x: Row) => x.month !== month), { month, price }]
          .sort((x: Row, y: Row) => x.month.localeCompare(y.month));
      };
      for (const e of entries) {
        if(!wanted.has(e.serviceId) && e.schedule){delete e.schedule;delete e.nextServiceDay;delete e.scheduleEndsAt;}
        setPrice(e, wanted.has(e.serviceId) ? wanted.get(e.serviceId)! : null);
      }
      for (const [serviceId, price] of wanted) {
        if (entries.some((e) => e.serviceId === serviceId)) continue;
        const svc = find(s, "services", serviceId);
        ensure(svc.active !== false, `الخدمة «${svc.name}» موقوفة`);
        entries.push({ serviceId, name: svc.name, billing: svc.billing, unit: svc.unit || "", history: [{ month, price }] } as unknown as Row);
      }
      h.services = entries.filter((e) => e.history.length);
      h.updatedAt = now;
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      return h.ownerId;
    }
    case "service.performance": {
      const h=find(s,"horses",id),record=((h.serviceCharges||[]) as Row[]).find(r=>r.id===d.chargeId && r.source==="scheduled");
      ensure(record,"موعد الخدمة غير موجود");assertOpenPeriod(s,record.date);
      ensure(Number.isInteger(d.version) && d.version===record.version,"تغيّرت الخدمة؛ راجع حالتها");
      ensure(d.decision==="done" || d.decision==="skip","اختر تمت أو لم تتم");
      const skipped=d.decision==="skip",quantity=skipped?0:integer(d.quantity??1,"الكمية",1,100);
      const reason=skipped || !record.pending ? required(d.reason,"سبب التصحيح",200) : text(d.reason,200);
      record.history=[...(record.history||[]),{version:record.version,pending:record.pending,cancelled:!!record.cancelled,quantity:record.quantity,amount:record.amount,at:now,by:a.uid,reason}];
      ensure(record.history.length<=50,"اكتمل سجل تصحيحات هذا الموعد");
      Object.assign(record,{pending:false,cancelled:skipped,quantity,amount:record.billing==="per_use"?lineTotal(record.unitPrice,quantity):0,reason,version:record.version+1,updatedAt:now});
      h.updatedAt=now;if(h.accountVersion)refreshAccountBalance(s,h,today,now);
      return h.ownerId;
    }
    case "service.record": {
      const svc = find(s, "services", d.serviceId);
      ensure(svc.kind === "horse" && svc.billing === "per_use", "اختر خدمة تُحتسب حسب عدد المرات");
      ensure(svc.active !== false, "الخدمة موقوفة");
      const h = find(s, "horses", d.horseId);
      ensure(["boarding", "boarding_breeding"].includes(h.status), "الخيل غير مشمول بالدفعات المستلمة");
      const day = date(d.date);
      ensure(!(h.services||[]).some((e:Row)=>e.serviceId===svc.id && e.schedule),"افتح موعد الخدمة المجدولة لتسجيل التنفيذ أو تصحيحه");
      ensure(day <= today, "لا يمكن تسجيل خدمة بتاريخ مستقبلي");
      const start = accountingStart(s);
      ensure(!start || day >= start, "التاريخ قبل بداية الحسابات");
      assertOpenPeriod(s, day);
      ensure(horsePresentOn(h, day), "الخيل لم يكن في الإسطبل بهذا التاريخ");
      const quantity = integer(d.quantity, "الكمية", 1, 100);
      const unitPrice = perUsePrice(h, svc, day.slice(0, 7));
      ensure(cents(d.expectedUnitPrice) === cents(unitPrice), "تغيّر سعر الخدمة؛ راجع المبلغ قبل التسجيل");
      chargeHorse(s, h, {
        id: c.requestId, source: "record", serviceId: svc.id, name: svc.name, unit: svc.unit,
        quantity, unitPrice, amount: lineTotal(unitPrice, quantity), date: day, notes: text(d.notes, 200),
        createdAt: now, createdBy: a.uid, createdByName: a.displayName,
      }, today, now);
      return h.ownerId;
    }
    case "service.record.cancel": {
      ensure(a.role === "admin", "إلغاء الخدمات المسجلة لمالك الإسطبل فقط");
      const h = find(s, "horses", id);
      const charges = ((h.serviceCharges || []) as Row[]).map((x) => ({ ...x }));
      const target = charges.find((x) => x.id === d.chargeId);
      ensure(target, "السجل غير موجود");
      ensure(target.source!=="scheduled","صحّح حالة الخدمة من جدول التنفيذ");
      ensure(!target.cancelled, "الخدمة ملغاة سابقًا");
      assertOpenPeriod(s, target.date);
      Object.assign(target, {
        cancelled: true, cancelledAt: now, cancelledBy: a.uid, cancelledByName: a.displayName,
        cancelReason: required(d.reason, "سبب الإلغاء", 200),
      });
      h.serviceCharges = charges;
      h.updatedAt = now;
      if (h.accountVersion) refreshAccountBalance(s, h, today, now);
      return h.ownerId;
    }
    case "booking.create": {
      const svc = find(s, "services", d.serviceId);
      ensure(svc.kind === "booking" && svc.active !== false, "الخدمة غير متاحة للحجز");
      const day = date(d.date);
      ensure(day >= today && day <= addDays(today, BOOKING_WINDOW_DAYS - 1), `اختر يومًا خلال ${BOOKING_WINDOW_DAYS} يومًا`);
      ensure(svc.days.includes(weekday(day)), "لا يوجد عمل في هذا اليوم");
      ensure(generateSlots(svc as any).includes(d.time), "الموعد غير متاح");
      ensure(slotStart(day, d.time) > Date.parse(now), "انتهى وقت هذا الموعد");
      ensure(d.acceptPolicy === true, "اطّلع على سياسة الحجز ووافق عليها");
      let who: "owner" | "visitor", booker: Record<string, any>;
      if (a.role === "visitor" || (staff(a) && d.who === "visitor")) {
        who = "visitor";
        let visitorId: string, name: string, phone = "";
        if (a.role === "visitor") {
          visitorId = a.uid;
          name = a.displayName || "زائر";
        } else if (d.visitorId) {
          const acc = find(s, "visitorAccounts", d.visitorId);
          visitorId = acc.id;
          name = acc.displayName;
          phone = acc.phone || "";
        } else {
          name = required(d.visitorName, "اسم الزائر");
          phone = normalizePhone(required(d.visitorPhone, "جوال الزائر", 30));
          ensure(/^\d{8,15}$/.test(phone), "رقم الجوال غير صحيح");
          visitorId = "guest_" + phone;
        }
        let acc = visitorAccount(s, visitorId);
        if (!acc) {
          acc = { id: visitorId, visitorId, displayName: name, phone, charges: [], payments: [], createdAt: now, updatedAt: now };
          s.visitorAccounts.push(acc);
        }
        const balance = visitorBalance(acc);
        ensure(!balance.blocked, blockedText(a.role === "visitor", balance.unpaidFees));
        // إسطبلي: الزائر حساب Google ينضم بنقرة؛ حدود تمنع حساباً واحداً من حجز كل المواعيد أو إغراق الإسطبل بالحجوزات.
        if (a.role === "visitor") {
          const own = s.bookings.filter((b) => b.who === "visitor" && b.visitorId === visitorId);
          ensure(own.filter((b) => OPEN_BOOKING.includes(b.status)).length < LAYER_LIMITS.openBookingsPerVisitor,
            `لديك ${LAYER_LIMITS.openBookingsPerVisitor} حجوزات قائمة في هذا الإسطبل؛ انتظر موعدها أو ألغِ أحدها قبل حجز جديد`);
          ensure(own.filter((b) => OPEN_BOOKING.includes(b.status) && b.date === day).length < LAYER_LIMITS.openBookingsPerVisitorPerDate,
            "لديك حجزان قائمان في هذا اليوم؛ اختر يومًا آخر");
          ensure(own.filter((b) => riyadhDay(Date.parse(String(b.createdAt || ""))) === today).length < LAYER_LIMITS.bookingsPerVisitorPerDay,
            "وصلت حد الحجوزات اليومي في هذا الإسطبل؛ حاول غدًا");
        }
        booker = { visitorId, visitorName: acc.displayName || name };
      } else {
        ensure(staff(a) || isBooker(a), "الحجز غير متاح لهذا الحساب");
        // إسطبلي: رسوم الزائر غير المسددة تتبع صاحبها بعد أن يصير مالكاً؛ لا يحجز بخيله حتى يسددها.
        if (!staff(a)) {
          const asVisitor = visitorBalance(visitorAccount(s, a.uid));
          ensure(!asVisitor.blocked, blockedText(true, asVisitor.unpaidFees));
        }
        who = "owner";
        const h = find(s, "horses", d.horseId);
        ensure(staff(a) || h.ownerId === ownerKey(a), "اختر خيلًا من خيولك");
        ensure(h.status !== "archived", "الخيل خارج الإسطبل");
        booker = { ownerId: h.ownerId, ownerName: h.ownerName || "", horseId: h.id, horseName: h.name };
      }
      const price = bookingPrice(svc, who);
      ensure(cents(d.expectedPrice) === cents(price), "تغيّر سعر الخدمة؛ راجع الحجز قبل التأكيد");
      if (who === "owner" && price > 0)
        ensure(!isPrivateHorse(find(s, "horses", booker.horseId)), "الخيل ملك الإسطبل؛ لا يمكن احتساب رسوم الحجز عليه");
      // إسطبلي: الموافقة كانت على سياسة معينة؛ إن تغيّرت قبل التأكيد تُطلب الموافقة من جديد.
      const policy = bookingPolicy(svc, price, who);
      ensure(String(d.expectedPolicy ?? "") === policy.text, "تغيّرت سياسة الحجز؛ راجعها ووافق عليها من جديد");
      const mine = (b: Row) => who === "owner" ? b.horseId === booker.horseId : b.visitorId === booker.visitorId;
      ensure(!s.bookings.some((b) => b.serviceId === svc.id && b.date === day && b.time === d.time &&
        OPEN_BOOKING.includes(b.status) && mine(b)), "لديك حجز في هذا الموعد");
      // إسطبلي: لا يُحجز للشخص نفسه (أو للخيل نفسه) موعدان يتداخلان في الوقت، ولو بخدمتين مختلفتين.
      const wanted = { date: day, time: d.time, duration: svc.duration };
      ensure(!s.bookings.some((b) => OPEN_BOOKING.includes(b.status) && mine(b) && overlaps(b as any, wanted)),
        who === "owner" ? "للخيل حجز آخر يتداخل مع هذا الموعد" : "لديك حجز آخر يتداخل مع هذا الموعد");
      const slot = s.bookingSlots.find((x) => x.id === slotDocId(svc.id, day));
      ensure(Number(slot?.counts?.[d.time] || 0) < Number(svc.capacity), "اكتمل هذا الموعد؛ اختر موعدًا آخر");
      const b: Row = {
        id: c.requestId, serviceId: svc.id, serviceName: svc.name, date: day, time: d.time,
        duration: svc.duration, who, ...booker, price, policy,
        policyAcceptedAt: now, charged: 0, status: "", createdAt: now, createdBy: a.uid,
        createdByName: a.displayName, createdByStaff: staff(a), history: [],
      };
      setStatus(b, staff(a) ? "confirmed" : "pending", a, now);
      s.bookings.push(b);
      changeSlot(s, b, 1, now);
      return who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.review": {
      const b = find(s, "bookings", id);
      ensure(b.status === "pending", "تمت مراجعة الحجز سابقًا");
      ensure(["confirm", "reject"].includes(d.decision), "حدد القرار");
      if (d.decision === "confirm") {
        ensure(slotStart(b.date, b.time) > Date.parse(now), "انتهى وقت الموعد؛ لا يمكن تأكيده");
        setStatus(b, "confirmed", a, now);
      } else {
        setStatus(b, "rejected", a, now, { rejectReason: text(d.reason, 200) });
        changeSlot(s, b, -1, now);
      }
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.cancel": {
      const b = find(s, "bookings", id);
      ensure(staff(a) || ownsBooking(a, b), "يمكنك إلغاء حجوزاتك فقط");
      ensure(OPEN_BOOKING.includes(b.status), "لا يمكن إلغاء هذا الحجز");
      ensure(slotStart(b.date, b.time) > Date.parse(now), "بدأ الموعد؛ تُسجَّل الإدارة الحضور أو عدمه");
      // A cancellation by the stable never carries a fee; a pending request is not yet a commitment.
      const fee = !staff(a) && b.status === "confirmed" && isLateCancellation(b, now) ? bookingFee(b) : 0;
      ensure(cents(d.expectedFee ?? 0) === cents(fee), "تغيّرت رسوم الإلغاء؛ راجع التفاصيل قبل التأكيد");
      if (fee > 0) {
        setStatus(b, "late_cancelled", a, now, { fee, cancelledByStaff: false });
        charge(s, b, "late_cancel", fee, a, today, now);
      } else
        setStatus(b, "cancelled", a, now, { cancelledByStaff: staff(a), cancelReason: text(d.reason, 200) });
      changeSlot(s, b, -1, now);
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.move": {
      // إسطبلي: تغيير موعد حجز قائم بنفس الخدمة والسعر والسياسة. الموظف دائماً، وصاحب الحجز قبل انتهاء مهلة
      // الإلغاء المجاني (فلا يصير التعديل طريقاً للتهرب من رسوم الإلغاء المتأخر). تعديل صاحب الحجز يعيده للمراجعة.
      const b = find(s, "bookings", id);
      ensure(staff(a) || ownsBooking(a, b), "يمكنك تعديل حجوزاتك فقط");
      // الزائر الذي عليه رسوم غير مسددة لا يحجز ولا يغيّر موعده بنفسه حتى يسددها؛ الموظف يغيّره عادي.
      if (!staff(a) && b.who === "visitor")
        ensure(!visitorBalance(visitorAccount(s, b.visitorId)).blocked,
          "عليك رسوم عدم حضور أو إلغاء متأخر غير مسددة، ويمكن تغيير الموعد بعد سدادها في الإسطبل");
      ensure(OPEN_BOOKING.includes(b.status), "لا يمكن تعديل هذا الحجز");
      ensure(slotStart(b.date, b.time) > Date.parse(now), "بدأ الموعد؛ لا يمكن تغييره");
      if (!staff(a) && b.status === "confirmed")
        ensure(!isLateCancellation(b, now), "انتهت مهلة التعديل المجاني؛ تواصل مع الإسطبل لتغيير الموعد");
      const svc = find(s, "services", b.serviceId);
      ensure(svc.kind === "booking" && svc.active !== false, "الخدمة غير متاحة للحجز");
      const day = date(d.date);
      ensure(day >= today && day <= addDays(today, BOOKING_WINDOW_DAYS - 1), `اختر يومًا خلال ${BOOKING_WINDOW_DAYS} يومًا`);
      ensure(svc.days.includes(weekday(day)), "لا يوجد عمل في هذا اليوم");
      ensure(generateSlots(svc as any).includes(d.time), "الموعد غير متاح");
      ensure(slotStart(day, d.time) > Date.parse(now), "انتهى وقت هذا الموعد");
      ensure(day !== b.date || d.time !== b.time, "اختر موعدًا مختلفًا");
      const mine = (x: Row) => x.id !== b.id && OPEN_BOOKING.includes(x.status) &&
        (b.who === "owner" ? x.horseId === b.horseId : x.visitorId === b.visitorId);
      const wanted = { date: day, time: d.time, duration: b.duration };
      ensure(!s.bookings.some((x) => mine(x) && overlaps(x as any, wanted)),
        b.who === "owner" ? "للخيل حجز آخر يتداخل مع هذا الموعد" : "لصاحب الحجز حجز آخر يتداخل مع هذا الموعد");
      const slot = s.bookingSlots.find((x) => x.id === slotDocId(svc.id, day));
      ensure(Number(slot?.counts?.[d.time] || 0) < Number(svc.capacity), "اكتمل هذا الموعد؛ اختر موعدًا آخر");
      const from = { date: b.date, time: b.time };
      changeSlot(s, b, -1, now);
      Object.assign(b, { date: day, time: d.time });
      changeSlot(s, b, 1, now);
      const status = staff(a) ? b.status : "pending";
      setStatus(b, status, a, now, { movedAt: now, lastMoveByStaff: staff(a), moves: Number(b.moves || 0) + 1 });
      b.history[b.history.length - 1] = { ...b.history[b.history.length - 1], movedFrom: `${from.date} ${from.time}`, movedTo: `${day} ${d.time}` };
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "booking.attendance": {
      const b = find(s, "bookings", id);
      ensure(b.status === "confirmed", "سجّل الحضور للحجوزات المؤكدة فقط");
      ensure(b.date <= today, "لم يحن موعد الحجز بعد");
      // إسطبلي: الحضور أو عدمه بعد بداية الموعد فقط (كان يُسمح من أول اليوم فتُفرض رسوم عدم حضور قبل الموعد).
      ensure(slotStart(b.date, b.time) <= Date.parse(now), "لم يبدأ الموعد بعد؛ سجّل الحضور عند بدايته");
      ensure(typeof d.attended === "boolean", "حدد هل حضر");
      if (d.attended) {
        setStatus(b, "attended", a, now);
        charge(s, b, "session", Number(b.price || 0), a, today, now);
      } else {
        const fee = bookingFee(b);
        setStatus(b, "no_show", a, now, { fee });
        charge(s, b, "no_show", fee, a, today, now);
      }
      return b.who === "owner" ? b.ownerId : b.visitorId;
    }
    case "visitor.payment": {
      const acc = find(s, "visitorAccounts", id);
      const value = amount(d.amount, "المبلغ");
      ensure(value > 0, "أدخل مبلغ الدفعة");
      const balance = visitorBalance(acc);
      ensure(cents(value) <= cents(balance.balance), `المبلغ يتجاوز المستحق (${balance.balance} ر.س)`);
      ensure(["cash", "transfer", "card", "other"].includes(d.method), "اختر طريقة الدفع");
      const paidAt = date(d.paidAt || today);
      ensure(paidAt <= today, "لا يمكن تسجيل دفعة بتاريخ مستقبلي");
      assertOpenPeriod(s,paidAt);
      ensure(paidAt >= accountingStart(s), "اختر تاريخًا بعد بدء الحسابات");
      ensure((acc.payments || []).length < 2000, "سجل دفعات الزائر يحتاج ترحيلًا");
      acc.payments = [...(acc.payments || []), {
        id: c.requestId, amount: value, method: d.method, paidAt, notes: text(d.notes, 200),
        createdAt: now, createdBy: a.uid, createdByName: a.displayName,
      }];
      acc.updatedAt = now;
      return acc.visitorId;
    }
    case "visitor.payment.void": {
      ensure(a.role === "admin", "إلغاء دفعات الزوار لمالك الإسطبل فقط");
      const acc = find(s, "visitorAccounts", id);
      const payments = ((acc.payments || []) as Row[]).map((p) => ({ ...p }));
      const p = payments.find((x) => x.id === d.paymentId);
      ensure(p && !p.void, "الدفعة غير موجودة أو ملغاة");
      if(s.financialPeriods.some(period=>period.closed && period.id===p.paidAt.slice(0,7))) p.reversalDate=today;
      Object.assign(p, { void: true, voidReason: required(d.reason, "سبب الإلغاء", 200), voidedAt: now, voidedBy: a.uid });
      acc.payments = payments;
      acc.updatedAt = now;
      return acc.visitorId;
    }
  }
  throw new Error("عملية غير معروفة");
}

/* -------- Registration requests: the services an owner asks for -------- */

/** Services an owner may pick in a registration request (boarding is always included). */
export const registrationServices = (s: State) =>
  (s.services || []).filter((x) => x.kind === "horse" && x.active !== false && x.inRegistration && x.id !== BOARDING_SERVICE_ID);

export function requestedServices(s: State, ids: unknown) {
  ensure(ids === undefined || (Array.isArray(ids) && ids.length <= 30), "قائمة الخدمات غير صحيحة");
  const list = registrationServices(s);
  return [...new Set((ids as string[]) || [])].map((serviceId) => {
    const svc = list.find((x) => x.id === serviceId);
    ensure(svc, "إحدى الخدمات المختارة غير متاحة");
    return { serviceId: svc.id, name: svc.name, billing: svc.billing, unit: svc.unit || "", price: Number(svc.price), ...(svc.schedule?{schedule:readSchedule(svc.schedule)}:{}) };
  });
}
/** Prices the manager sets for this horse when reviewing the request. */
export function reviewedServices(s: State, value: unknown) {
  ensure(value === undefined || (Array.isArray(value) && value.length <= 30), "قائمة الخدمات غير صحيحة");
  const seen = new Set<string>();
  return ((value as Row[]) || []).map((x) => {
    const svc = (s.services || []).find((y) => y.id === x.serviceId);
    ensure(svc && svc.kind === "horse" && svc.id !== BOARDING_SERVICE_ID, "إحدى الخدمات غير موجودة");
    ensure(!seen.has(svc.id), "لا يمكن تكرار الخدمة");
    seen.add(svc.id);
    return { serviceId: svc.id, name: svc.name, billing: svc.billing, unit: svc.unit || "", price: amount(x.price, "سعر " + svc.name), ...(svc.schedule?{schedule:readSchedule(svc.schedule)}:{}) };
  });
}
/** Subscriptions a newly registered horse starts with, from the prices the owner approved. */
export const subscriptionsFromRequest = (r: Row, month: string, instant?:string) =>
  ((r.services || []) as Row[]).map((x) => ({
    serviceId: x.serviceId, name: x.name, billing: x.billing, unit: x.unit || "", history: [{ month, price: Number(x.price) }], ...(instant?agreedSchedule(x.schedule,instant):{}),
  }));
