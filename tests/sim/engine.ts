// إسطبلي: محرّك محاكاة عشوائية ضخمة للحجوزات (طلبات الزيارة) وطلبات تسجيل الخيل.
// كل سيناريو: إسطبل مصطنع + أدوار مختلفة + وقت يتقدم (ويقفز لحدود حساسة) + سلسلة عمليات عشوائية
// (صحيحة وخاطئة ومتعمدة الخطأ). بعد كل عملية تُفحص قواعد لا يجوز أن تنكسر، بحسابات مستقلة عن كود التطبيق
// حيث أمكن (التوقيت بالرياض، الرسوم، العدادات، الصلاحيات، الأرصدة، انتقالات الحالة، التكرار الآمن).
// السيناريو قابل للإعادة بالضبط من رقم البذرة (seed).
import { isDeepStrictEqual } from "node:util";
import { applyCommand, emptyState, visibleState, type Actor, type Row, type State } from "../../functions/src/domain";
import {
  bookingPolicy, bookingPrice, generateSlots, slotDocId, visitorBalance, FREE_VISITOR_TEXT,
} from "../../functions/src/services";

// ---------- أدوات مستقلة (لا تعتمد على كود التطبيق) ----------
const H = 3600_000;
const riyadhDay = (ms: number) => new Date(ms + 3 * H).toISOString().slice(0, 10);
const startMs = (date: string, time: string) => Date.parse(`${date}T${time}:00Z`) - 3 * H;
const dayAdd = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * 86400_000).toISOString().slice(0, 10);
const dow = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();
const cents = (n: unknown) => Math.round(Number(n || 0) * 100);
const modelFee = (b: Row) => {
  const p = b.policy || {};
  if (!(cents(b.price) > 0) || !p.noShow || p.noShow === "none") return 0;
  if (p.noShow === "full") return cents(b.price);
  return Math.round((cents(b.price) * Number(p.percent || 0)) / 100);
};
const HOLDS = new Set(["pending", "confirmed", "attended", "no_show"]);
const OPEN = new Set(["pending", "confirmed"]);
const TERMINAL = new Set(["rejected", "cancelled", "late_cancelled", "attended", "no_show"]);
const isStaff = (a: Actor) => a.role === "admin" || a.role === "employee";
const ownerKeyOf = (a: Actor) => a.ownerRecordId || a.uid;

function rng(seed: number) {
  let t = seed >>> 0;
  const next = () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (a: number, b: number) => a + Math.floor(next() * (b - a + 1)),
    pick: <T,>(xs: readonly T[]): T => xs[Math.floor(next() * xs.length)],
    chance: (p: number) => next() < p,
    sample: <T,>(xs: readonly T[], k: number) => [...xs].sort(() => next() - 0.5).slice(0, k),
  };
}

export type Violation = { seed: number; step: number; action: string; rule: string; detail: string };
export type Stats = {
  scenarios: number; steps: number; attempts: Record<string, number>; successes: Record<string, number>;
  errors: Record<string, number>; finalStatuses: Record<string, number>; violations: Violation[];
  maxBookingsInScenario: number;
};
export const emptyStats = (): Stats => ({
  scenarios: 0, steps: 0, attempts: {}, successes: {}, errors: {}, finalStatuses: {}, violations: [], maxBookingsInScenario: 0,
});

const ACTORS = {
  admin: { uid: "sim_admin", role: "admin", displayName: "مدير المحاكاة" } as Actor,
  staff: { uid: "sim_staff", role: "employee", displayName: "موظف المحاكاة" } as Actor,
  owner1: { uid: "sim_owner1", role: "owner", displayName: "مالك ١", ownerRecordId: "o1" } as Actor,
  owner2: { uid: "sim_owner2", role: "owner", displayName: "مالك ٢", ownerRecordId: "o2" } as Actor,
  viewer3: { uid: "sim_viewer3", role: "viewer", displayName: "مشاهد ٣", ownerRecordId: "o3" } as Actor,
  visitor1: { uid: "sim_visitor1", role: "visitor", displayName: "زائر ١" } as Actor,
  visitor2: { uid: "sim_visitor2", role: "visitor", displayName: "زائر ٢" } as Actor,
  visitor3: { uid: "sim_visitor3", role: "visitor", displayName: "زائر ٣" } as Actor,
  disabled: { uid: "sim_disabled", role: "admin", displayName: "معطل", disabled: true } as Actor,
};
const OWNERS = [ACTORS.owner1, ACTORS.owner2, ACTORS.viewer3];
const VISITORS = [ACTORS.visitor1, ACTORS.visitor2, ACTORS.visitor3];
// إسطبلي (المرحلة ٣): الزائر يطلب إيواء خيله، وعند قبول طلبه يصير مالكاً في الإسطبل. صفته الحالية تُقرأ من وثيقة
// عضويته في الحالة (كما يفعل الخادم مع كل طلب)، لا من تعريفه الثابت هنا.
const OPEN_REQUESTS = ["pending", "reviewing", "awaiting_owner_approval"];
const liveActor = (s: State, a: Actor): Actor => {
  const member = (s.users || []).find((u) => u.id === a.uid);
  return member && member.role !== a.role ? { ...a, role: member.role } : a;
};
const PHONES = ["0551234567", "+966551234567", "00966 55 123 4567", "0509876543", "966509876543", "+15550001234", "12", "abc"];

/** إسطبل مصطنع: ملاك وخيول (منها خاص ومؤرشف) وخدمات خيل وخدمات حجز عشوائية الإعداد. */
function setup(r: ReturnType<typeof rng>, now: string): State {
  let s = emptyState();
  s.owners = [{ id: "o1", displayName: "مالك ١" }, { id: "o2", displayName: "مالك ٢" }, { id: "o3", displayName: "مالك ٣" }];
  // إسطبلي (المرحلة ٣): وثائق عضوية الزوار (كما ينشئها الخادم عند الانضمام من الصفحة العامة).
  s.users = VISITORS.map((v) => ({ id: v.uid, displayName: v.displayName, role: "visitor", disabled: false }));
  const horse = (id: string, ownerId: string, status: string) => ({
    id, name: "خيل " + id, ownerId, ownerName: "مالك", status, entryDate: "2025-06-01", dueDate: "2025-07-01",
    paymentTiming: "start", boardingFee: 1500, feeding: [],
  });
  s.horses = [horse("h1", "o1", "boarding"), horse("h2", "o1", "boarding_breeding"), horse("h3", "o2", "boarding"),
    horse("h4", "o3", "boarding"), horse("hp", "o1", "private"), horse("ha", "o2", "archived")];
  const run = (data: Record<string, any>, requestId: string) => {
    s = applyCommand(s, ACTORS.admin, { action: "service.save", requestId, data }, now);
  };
  run({ kind: "horse", name: "التمشية", billing: "per_use", unit: "session", price: 50, inRegistration: true }, "sim_svc_walker");
  run({ kind: "horse", name: "المسبح الشهري", billing: "monthly", price: 400, inRegistration: true }, "sim_svc_poolm");
  const services = r.int(1, 3);
  for (let i = 0; i < services; i++) run(randomBookingService(r, "خدمة حجز " + (i + 1)), `sim_book_${i}`);
  return s;
}
function randomBookingService(r: ReturnType<typeof rng>, name: string) {
  const duration = r.pick([30, 60, 90] as const);
  const fromHour = r.int(0, 20);
  const from = `${String(fromHour).padStart(2, "0")}:${r.pick(["00", "30"])}`;
  const toHour = Math.min(23, fromHour + r.int(2, 10));
  const to = `${String(toHour).padStart(2, "0")}:${r.pick(["00", "30"])}`;
  const days = r.sample([0, 1, 2, 3, 4, 5, 6], r.int(1, 7)).sort();
  const noShow = r.pick(["none", "percent", "full"] as const);
  return {
    kind: "booking", name, description: "", duration, breakMinutes: r.pick([0, 0, 10, 15, 30]), days, from, to: to > from ? to : "23:30",
    capacity: r.int(1, 4), visitorPrice: r.pick([0, 75, 150, 199.99]), ownerFree: r.chance(0.3), ownerPrice: r.pick([0, 50, 100]),
    policy: { freeHours: r.pick([2, 6, 12, 24, 48]), noShow, percent: r.pick([25, 50, 75]) },
  };
}

/** يقفز الوقت أحياناً لحدود حساسة: بداية موعد، قبلها بدقيقة، حد مهلة الإلغاء، ومنتصف الليل بالرياض. */
function advance(r: ReturnType<typeof rng>, nowMs: number, s: State) {
  const roll = r.next();
  const open = (s.bookings || []).filter((b) => OPEN.has(b.status) || b.status === "confirmed");
  if (roll < 0.12 && open.length) {
    const b = r.pick(open);
    const start = startMs(b.date, b.time);
    const target = r.pick([start, start - 60_000, start + 60_000, start - Number(b.policy?.freeHours || 0) * H,
      start - Number(b.policy?.freeHours || 0) * H - 60_000, start - Number(b.policy?.freeHours || 0) * H + 60_000]);
    return Math.max(nowMs, target);
  }
  if (roll < 0.17) {
    const midnight = Date.parse(`${riyadhDay(nowMs + 86400_000)}T00:00:00Z`) - 3 * H;
    return r.pick([midnight - 60_000, midnight, midnight + 60_000]);
  }
  if (roll < 0.62) return nowMs + r.int(0, 30) * 60_000;
  if (roll < 0.86) return nowMs + r.int(1, 3) * H;
  if (roll < 0.96) return nowMs + r.int(3, 14) * H;
  return nowMs + r.int(1, 3) * 86400_000;
}

export type Cmd = { action: string; actor: Actor; id?: string; data: Record<string, any>; requestId: string };

function generate(r: ReturnType<typeof rng>, s: State, nowMs: number, step: number, seed: number): Cmd {
  const requestId = `sim_${seed}_${step}`;
  const today = riyadhDay(nowMs);
  const bookingServices = s.services.filter((x) => x.kind === "booking");
  const bookings = s.bookings || [];
  const roll = r.next();
  const anyActor = () => r.pick(Object.values(ACTORS));
  const someBooking = (pred: (b: Row) => boolean = () => true) => {
    const pool = bookings.filter(pred);
    return pool.length && r.chance(0.9) ? r.pick(pool) : r.pick(bookings.length ? bookings : [{ id: "missing_booking" } as Row]);
  };
  // إسطبلي: صاحب حجز الخيل قد يكون زائراً رُقّي لمالك (هويته كمالك = حسابه).
  const ownerOfBooking = (b: Row) => b.who === "owner" ? [...OWNERS, ...VISITORS].find((o) => ownerKeyOf(o) === b.ownerId) : VISITORS.find((v) => v.uid === b.visitorId);
  // إسطبلي: زائر رُقّي لمالك وما زالت له زيارات قائمة: نجرّب كثيراً أن يلغيها أو يغيّر موعدها بصفته الجديدة
  // (الحالة نادرة في السيناريو العشوائي، فلو تُركت للصدفة لما جُرّبت). لا يُسحب رقم عشوائي إلا إن وُجدت الحالة.
  const promotedVisits = bookings.filter((b) => b.who === "visitor" && OPEN.has(b.status)
    && VISITORS.some((v) => v.uid === b.visitorId && liveActor(s, v).role !== "visitor"));
  if (promotedVisits.length && r.chance(0.3)) {
    const b = r.pick(promotedVisits), actor = VISITORS.find((v) => v.uid === b.visitorId)!;
    if (r.chance(0.5)) {
      const hours = (startMs(b.date, b.time) - nowMs) / H;
      const fee = b.status === "confirmed" && hours < Number(b.policy?.freeHours || 0) ? modelFee(b) / 100 : 0;
      return { action: "booking.cancel", actor, id: b.id, data: { expectedFee: fee, reason: "إلغاء" }, requestId };
    }
    const svc = s.services.find((x) => x.id === b.serviceId);
    const slots = svc ? generateSlots(svc as any) : [];
    const working = Array.from({ length: 30 }, (_, i) => dayAdd(today, i)).filter((d) => (svc?.days || []).includes(dow(d)));
    return { action: "booking.move", actor, id: b.id, requestId, data: { date: working.length ? r.pick(working) : today, time: slots.length ? r.pick(slots) : "16:00" } };
  }
  if (roll < 0.30 && bookingServices.length) {
    // ---------- إنشاء حجز ----------
    const svc = r.chance(0.95) ? r.pick(bookingServices) : r.pick(s.services);
    const working = Array.from({ length: 30 }, (_, i) => dayAdd(today, i)).filter((d) => (svc.days || []).includes(dow(d)));
    const date = working.length && r.chance(0.88) ? r.pick(working.slice(0, r.chance(0.7) ? 4 : 30)) : dayAdd(today, r.pick([-1, 0, 5, 30, 31, -2]));
    const slots = generateSlots(svc as any);
    const time = slots.length && r.chance(0.93) ? r.pick(slots) : r.pick(["03:17", "25:00", "16:45", "00:00", "23:30"]);
    const kind = r.next();
    let actor: Actor, who: "owner" | "visitor";
    const data: Record<string, any> = { serviceId: svc.id, date, time, acceptPolicy: r.chance(0.96) };
    if (kind < 0.4) {
      actor = r.pick(VISITORS);
      // إسطبلي: زائر رُقّي لمالك يحجز بعدها بخيله (بصفته الحالية)، وزياراته السابقة تبقى باسمه.
      if (liveActor(s, actor).role === "visitor") who = "visitor";
      else {
        who = "owner";
        const own = s.horses.filter((h) => h.ownerId === actor.uid && h.status !== "archived");
        data.horseId = own.length && r.chance(0.9) ? r.pick(own).id : r.pick(s.horses).id;
      }
    }
    else if (kind < 0.7) {
      actor = r.pick(OWNERS); who = "owner";
      const own = s.horses.filter((h) => h.ownerId === ownerKeyOf(actor) && h.status !== "archived");
      data.horseId = own.length && r.chance(0.85) ? r.pick(own).id : r.pick(s.horses).id;
    }
    else {
      actor = r.chance(0.5) ? ACTORS.admin : ACTORS.staff;
      who = r.chance(0.5) ? "visitor" : "owner";
      data.who = who;
      if (who === "owner") data.horseId = r.pick(s.horses).id;
      else if (s.visitorAccounts?.length && r.chance(0.4)) data.visitorId = r.pick(s.visitorAccounts).id;
      else { data.visitorName = r.pick(["زائر هاتفي", "", "ضيف"]); data.visitorPhone = r.pick(PHONES); }
    }
    if (r.chance(0.02)) actor = ACTORS.disabled;
    const price = svc.kind === "booking" ? bookingPrice(svc, who) : 0;
    data.expectedPrice = r.chance(0.94) ? price : price + 10;
    data.expectedPolicy = svc.kind === "booking" && r.chance(0.95) ? bookingPolicy(svc, price, who).text : FREE_VISITOR_TEXT + " قديم";
    return { action: "booking.create", actor, data, requestId };
  }
  if (roll < 0.42) {
    // ---------- مراجعة ----------
    const b = someBooking((x) => x.status === "pending");
    const actor = r.chance(0.85) ? r.pick([ACTORS.admin, ACTORS.staff]) : anyActor();
    return { action: "booking.review", actor, id: b.id, data: { decision: r.chance(0.97) ? r.pick(["confirm", "confirm", "reject"]) : "maybe", reason: "سبب" }, requestId };
  }
  if (roll < 0.54) {
    // ---------- إلغاء ----------
    const b = someBooking((x) => OPEN.has(x.status));
    const booker = ownerOfBooking(b);
    const actor = r.chance(0.55) && booker ? booker : r.chance(0.6) ? r.pick([ACTORS.admin, ACTORS.staff]) : anyActor();
    const hours = (startMs(b.date, b.time) - nowMs) / H;
    const fee = !isStaff(actor) && b.status === "confirmed" && hours < Number(b.policy?.freeHours || 0) ? modelFee(b) / 100 : 0;
    return { action: "booking.cancel", actor, id: b.id, data: { expectedFee: r.chance(0.92) ? fee : fee + 5, reason: "إلغاء" }, requestId };
  }
  if (roll < 0.64) {
    // ---------- تغيير الموعد ----------
    const b = someBooking((x) => OPEN.has(x.status));
    const booker = ownerOfBooking(b);
    const actor = r.chance(0.5) && booker ? booker : r.chance(0.7) ? r.pick([ACTORS.admin, ACTORS.staff]) : anyActor();
    const svc = s.services.find((x) => x.id === b.serviceId);
    const slots = svc ? generateSlots(svc as any) : [];
    const data = { date: dayAdd(today, r.int(-1, 30)), time: slots.length ? r.pick(slots) : "16:00" };
    return { action: "booking.move", actor, id: b.id, data, requestId };
  }
  if (roll < 0.74) {
    // ---------- الحضور ----------
    const b = someBooking((x) => x.status === "confirmed");
    const actor = r.chance(0.9) ? r.pick([ACTORS.admin, ACTORS.staff]) : anyActor();
    return { action: "booking.attendance", actor, id: b.id, data: { attended: r.chance(0.97) ? r.chance(0.6) : "yes" }, requestId };
  }
  if (roll < 0.80 && s.visitorAccounts?.length) {
    // ---------- دفعة زائر ----------
    const acc = r.pick(s.visitorAccounts);
    const balance = visitorBalance(acc).balance;
    const amount = r.pick([balance, Math.round(balance * 50) / 100, balance + 1, 0, -5, 0.01]);
    const actor = r.chance(0.9) ? r.pick([ACTORS.admin, ACTORS.staff]) : anyActor();
    return { action: "visitor.payment", actor, id: acc.id, data: { amount, method: r.chance(0.95) ? r.pick(["cash", "transfer"]) : "card" }, requestId };
  }
  if (roll < 0.83 && s.visitorAccounts?.length) {
    // ---------- إلغاء دفعة زائر ----------
    const acc = r.pick(s.visitorAccounts);
    const payments = (acc.payments || []) as Row[];
    const actor = r.chance(0.8) ? ACTORS.admin : anyActor();
    return { action: "visitor.payment.void", actor, id: acc.id, data: { paymentId: payments.length ? r.pick(payments).id : "none", reason: r.chance(0.9) ? "خطأ" : "" }, requestId };
  }
  if (roll < 0.88 && bookingServices.length) {
    // ---------- تعديل خدمة الحجز ----------
    const svc = r.pick(bookingServices);
    const base = { ...svc } as Record<string, any>;
    const change = r.next();
    const data: Record<string, any> = {
      kind: "booking", name: base.name, description: base.description, duration: base.duration, breakMinutes: base.breakMinutes,
      days: base.days, from: base.from, to: base.to, capacity: base.capacity, visitorPrice: base.visitorPrice,
      ownerFree: base.ownerFree, ownerPrice: base.ownerPrice, policy: base.policy, active: base.active !== false,
    };
    if (change < 0.25) data.visitorPrice = r.pick([0, 50, 120, 150]);
    else if (change < 0.45) data.capacity = r.int(1, 4);
    else if (change < 0.6) data.days = r.sample([0, 1, 2, 3, 4, 5, 6], r.int(1, 7)).sort();
    else if (change < 0.72) Object.assign(data, randomBookingService(r, base.name));
    else if (change < 0.85) data.policy = { freeHours: r.pick([2, 6, 12, 24, 48]), noShow: r.pick(["none", "percent", "full"]), percent: r.pick([25, 50, 75]) };
    else if (change < 0.93 || !data.active) data.active = !data.active || r.chance(0.7);
    else data.active = false;
    const actor = r.chance(0.9) ? ACTORS.admin : r.pick([ACTORS.staff, ACTORS.owner1, ACTORS.visitor1]);
    return { action: "service.save", actor, id: svc.id, data, requestId };
  }
  if (roll < 0.92) {
    // ---------- طلب تسجيل خيل ----------
    // إسطبلي (المرحلة ٣): الزوار يطلبون الإيواء أيضاً (كانوا يُرفضون)، فيُجرَّبون هنا بكثرة.
    const actor = r.chance(0.55) ? r.pick(OWNERS) : r.chance(0.75) ? r.pick(VISITORS) : r.pick([ACTORS.admin, ACTORS.staff]);
    const services = r.chance(0.5) ? r.sample(["sim_svc_walker", "sim_svc_poolm"], r.int(0, 2)) : r.chance(0.1) ? ["missing"] : undefined;
    return {
      action: "request.create", actor, requestId, data: {
        horseName: r.chance(0.95) ? r.pick(["الأصيل", "ريح", "نجمة"]) : "", age: r.chance(0.95) ? `${r.int(1, 20)} سنوات` : "",
        requestType: r.chance(0.95) ? r.pick(["boarding", "boarding_breeding"]) : "sale", services, notes: "طلب",
      },
    };
  }
  if (roll < 0.96) {
    // ---------- مراجعة طلب التسجيل ----------
    const reqs = s.registrationRequests || [];
    const req = reqs.length ? r.pick(reqs) : ({ id: "missing_request" } as Row);
    const actor = r.chance(0.85) ? r.pick([ACTORS.admin, ACTORS.staff]) : anyActor();
    const services = r.chance(0.5) ? r.sample(["sim_svc_walker", "sim_svc_poolm"], r.int(0, 2)).map((id) => ({ serviceId: id, price: r.pick([0, 60, 450]), times: r.pick([2, 4]) })) : undefined;
    return {
      action: "request.review", actor, id: req.id, requestId,
      data: { status: r.chance(0.95) ? r.pick(["awaiting_owner_approval", "awaiting_owner_approval", "rejected"]) : "approved", boardingFee: r.pick([1200, 1500, 0, -1]), services, supervisorNotes: "ملاحظة" },
    };
  }
  // ---------- موافقة المالك على الطلب ----------
  const reqs = s.registrationRequests || [];
  const req = reqs.length ? r.pick(reqs) : ({ id: "missing_request" } as Row);
  const own = [...OWNERS, ...VISITORS].find((o) => ownerKeyOf(o) === req.ownerId);
  const actor = r.chance(0.7) && own ? own : anyActor();
  return { action: "request.accept", actor, id: req.id, data: { expectedOffer: Number(req.offerVersion || 1), expectedDay: today }, requestId };
}

/** يتحقق من القواعد بعد كل عملية ناجحة. يعيد قائمة المخالفات (فارغة = سليم). */
export function check(prev: State, next: State, cmd: Cmd, nowMs: number): string[] {
  const out: string[] = [];
  const a = cmd.actor;
  const now = new Date(nowMs).toISOString();
  const today = riyadhDay(nowMs);
  const bookings = next.bookings || [];
  const prevById = new Map((prev.bookings || []).map((b) => [b.id, b]));
  // ١) الصلاحيات (نموذج مستقل)
  if (a.disabled) out.push("حساب معطل نفّذ عملية");
  const bookerOnly = new Set(["booking.create", "booking.cancel", "booking.move"]);
  // إسطبلي (المرحلة ٣): للزائر أيضاً طلب إيواء خيله والموافقة على عرضه (كان ممنوعاً من كل ما عدا الحجز).
  if (a.role === "visitor" && !bookerOnly.has(cmd.action) && !["request.create", "request.accept"].includes(cmd.action)) out.push("الزائر نفّذ عملية غير متاحة له");
  if ((a.role === "owner" || a.role === "viewer") && !bookerOnly.has(cmd.action) && !["request.create", "request.accept"].includes(cmd.action))
    out.push("المالك نفّذ عملية إدارية");
  if (["booking.review", "booking.attendance", "visitor.payment"].includes(cmd.action) && !isStaff(a)) out.push("غير الموظف نفّذ " + cmd.action);
  // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل ووكيله لا ينشئان حجزًا (ينسّقان عبر واتساب)؛ الإدارة تحجز لخيلهما.
  if (cmd.action === "booking.create" && (a.role === "owner" || a.role === "viewer")) out.push("مالك الخيل أنشأ حجزًا");
  // D-128 (P-021): الخدمات صارت للموظف كذلك؛ إلغاء دفعة الزائر (P-037) بقي لمالك الإسطبل ونائبه.
  if (cmd.action === "service.save" && !isStaff(a)) out.push("غير الموظف نفّذ " + cmd.action);
  if (cmd.action === "visitor.payment.void" && a.role !== "admin") out.push("غير المدير نفّذ " + cmd.action);
  if (["booking.cancel", "booking.move"].includes(cmd.action) && !isStaff(a)) {
    const b = prevById.get(cmd.id!);
    // إسطبلي: حجز الزائر لمن حجزه بحسابه مهما صارت صفته (زائر رُقّي لمالك يبقى يدير زياراته السابقة)؛
    // كان النموذج يشترط أن يكون صاحبه ما زال زائراً. حجز الخيل لمالكه كما كان، ولا يديره زائر.
    const mine = b && (b.who === "owner" ? (a.role !== "visitor" && b.ownerId === ownerKeyOf(a)) : b.visitorId === a.uid);
    if (!mine) out.push("شخص غيّر حجز غيره");
  }
  // إسطبلي: ما يراه كل حساب من الحجوزات وحسابات الزوار. الزائر (ولو رُقّي لمالك) يرى كل زياراته هو وحسابه كزائر،
  // ولا يرى زيارة غيره ولا حساب غيره؛ والمالك الذي لم يكن زائراً لا يرى أي زيارة ولا أي حساب زائر.
  const ids = (rows: Row[]) => rows.map((x) => x.id).sort().join(",");
  for (const v of VISITORS) {
    const me = liveActor(next, v), seen = visibleState(next, me);
    if (ids(seen.bookings.filter((b) => b.who === "visitor")) !== ids(bookings.filter((b) => b.who === "visitor" && b.visitorId === v.uid)))
      out.push(`${v.uid} (${me.role}) لا يرى زياراته هو بالضبط`);
    if (seen.bookings.some((b) => b.who === "owner" && (me.role === "visitor" || b.ownerId !== v.uid))) out.push(`${v.uid} رأى حجز خيل ليس له`);
    if (ids(seen.visitorAccounts || []) !== ids((next.visitorAccounts || []).filter((x) => x.id === v.uid))) out.push(`${v.uid} لا يرى حساب الزائر الخاص به بالضبط`);
  }
  for (const o of OWNERS) {
    const seen = visibleState(next, o);
    if (seen.bookings.some((b) => b.who !== "owner" || b.ownerId !== ownerKeyOf(o)) || (seen.visitorAccounts || []).length) out.push(`${o.uid} رأى زيارة أو حساب زائر ليس له`);
  }
  if (cmd.action === "request.create" && isStaff(a)) out.push("طلب تسجيل من الإدارة");
  // إسطبلي (المرحلة ٣): للزائر ثلاثة طلبات مفتوحة على الأكثر، وطلبه باسمه هو.
  if (cmd.action === "request.create" && a.role === "visitor") {
    const mine = next.registrationRequests.filter((x) => x.ownerId === a.uid);
    if (mine.filter((x) => OPEN_REQUESTS.includes(x.status)).length > 3) out.push("زائر له أكثر من ثلاثة طلبات مفتوحة");
    if (!mine.some((x) => x.id === cmd.requestId)) out.push("طلب الزائر لم يُسجَّل باسمه");
  }
  // الصفة لا تتغير إلا في حالة واحدة: زائر وافق على عرض طلبه فصار مالكاً.
  const roleBefore = new Map((prev.users || []).map((u) => [u.id, u.role]));
  for (const u of next.users || []) {
    const before = roleBefore.get(u.id);
    if (before === u.role) continue;
    if (!(cmd.action === "request.accept" && u.id === a.uid && before === "visitor" && u.role === "owner")) out.push(`تغيّرت صفة ${u.id}: ${before}→${u.role}`);
  }
  if (cmd.action === "request.accept" && a.role === "visitor" && (next.users || []).find((u) => u.id === a.uid)?.role !== "owner")
    out.push("الزائر لم يصر مالكاً بعد قبول طلبه");
  // ٢) العدادات = عدد الحجوزات التي تحجز مكاناً، لكل موعد
  const expected = new Map<string, number>();
  for (const b of bookings) if (HOLDS.has(b.status)) {
    const key = `${slotDocId(b.serviceId, b.date)}|${b.time}`;
    expected.set(key, (expected.get(key) || 0) + 1);
  }
  const actual = new Map<string, number>();
  for (const doc of next.bookingSlots || []) for (const [t, n] of Object.entries(doc.counts || {})) if (Number(n)) actual.set(`${doc.id}|${t}`, Number(n));
  for (const key of new Set([...expected.keys(), ...actual.keys()]))
    if ((expected.get(key) || 0) !== (actual.get(key) || 0)) out.push(`عداد ${key}: المتوقع ${expected.get(key) || 0} والمسجل ${actual.get(key) || 0}`);
  for (const doc of next.bookingSlots || []) for (const [t, n] of Object.entries(doc.counts || {})) if (Number(n) < 0) out.push(`عداد سالب ${doc.id} ${t}`);
  // ٣) لا تداخل لحجزين مفتوحين لنفس الشخص أو نفس الخيل
  const open = bookings.filter((b) => OPEN.has(b.status));
  for (let i = 0; i < open.length; i++) for (let j = i + 1; j < open.length; j++) {
    const x = open[i], y = open[j];
    const same = x.who === y.who && (x.who === "owner" ? x.horseId === y.horseId : x.visitorId === y.visitorId);
    if (!same) continue;
    const xs = startMs(x.date, x.time), ys = startMs(y.date, y.time);
    if (xs < ys + Number(y.duration) * 60_000 && ys < xs + Number(x.duration) * 60_000)
      out.push(`حجزان متداخلان لنفس ${x.who === "owner" ? "الخيل" : "الزائر"}: ${x.id} و ${y.id}`);
  }
  // ٤) ثوابت الحجز وانتقالات الحالة والرسوم
  const allowed: Record<string, string[]> = {
    pending: ["pending", "confirmed", "rejected", "cancelled"],
    confirmed: ["confirmed", "pending", "cancelled", "late_cancelled", "attended", "no_show"],
  };
  for (const b of bookings) {
    const old = prevById.get(b.id);
    if (old) {
      for (const k of ["price", "policy", "serviceId", "who", "visitorId", "horseId", "createdAt", "createdBy"])
        if (!isDeepStrictEqual(old[k], b[k])) out.push(`تغيّر ${k} في الحجز ${b.id}`);
      if ((old.date !== b.date || old.time !== b.time) && !(cmd.action === "booking.move" && cmd.id === b.id)) out.push(`تغيّر موعد ${b.id} بغير أمر التغيير`);
      if (TERMINAL.has(old.status) && old.status !== b.status) out.push(`حالة نهائية تغيّرت ${old.status}→${b.status}`);
      if (allowed[old.status] && !allowed[old.status].includes(b.status)) out.push(`انتقال غير مسموح ${old.status}→${b.status}`);
      if (old.status !== b.status && cmd.id !== b.id) out.push(`حالة حجز آخر تغيّرت ${b.id}`);
    } else if (!["pending", "confirmed"].includes(b.status)) out.push(`حجز جديد بحالة ${b.status}`);
    const fee = modelFee(b);
    const want = b.status === "attended" ? cents(b.price) : b.status === "no_show" || b.status === "late_cancelled" ? fee : 0;
    if (cents(b.charged) !== want) out.push(`المحتسب على ${b.id} (${b.status}) ${b.charged} والمتوقع ${want / 100}`);
    const lines = b.who === "owner"
      ? ((next.horses.find((h) => h.id === b.horseId)?.serviceCharges || []) as Row[]).filter((c) => c.bookingId === b.id && !c.cancelled)
      : (((next.visitorAccounts || []).find((v) => v.id === b.visitorId)?.charges || []) as Row[]).filter((c) => c.bookingId === b.id && !c.void);
    const sum = lines.reduce((n, c) => n + cents(c.amount), 0);
    if (sum !== cents(b.charged)) out.push(`بنود الحساب للحجز ${b.id} = ${sum / 100} وليس ${b.charged}`);
  }
  const target = bookings.find((b) => b.id === (cmd.action === "booking.create" ? cmd.requestId : cmd.id));
  const before = cmd.id ? prevById.get(cmd.id) : undefined;
  if (cmd.action === "booking.create" && target) {
    const svc = prev.services.find((x) => x.id === target.serviceId)!;
    if (!(startMs(target.date, target.time) > nowMs)) out.push("حجز موعد بدأ أو انتهى");
    if (target.date < today || target.date > dayAdd(today, 29)) out.push(`حجز خارج نافذة ٣٠ يوماً ${target.date} (اليوم ${today})`);
    if (!svc.days.includes(dow(target.date))) out.push("حجز في يوم لا عمل فيه");
    if (!generateSlots(svc as any).includes(target.time)) out.push("حجز في وقت ليس من المواعيد");
    const n = bookings.filter((b) => HOLDS.has(b.status) && b.serviceId === target.serviceId && b.date === target.date && b.time === target.time).length;
    if (n > Number(svc.capacity)) out.push(`تجاوز السعة: ${n} > ${svc.capacity}`);
    if (target.who === "visitor") {
      const acc = (prev.visitorAccounts || []).find((v) => v.id === target.visitorId);
      if (visitorBalance(acc).blocked) out.push("زائر عليه رسوم غير مسددة حجز موعداً");
    }
    // إسطبلي: رسوم الزائر غير المسددة تتبعه بعد ترقيته؛ لا يحجز بخيله بنفسه حتى يسددها (الإدارة تحجز له بقرارها).
    if (target.who === "owner" && !isStaff(a) && visitorBalance((prev.visitorAccounts || []).find((v) => v.id === a.uid)).blocked)
      out.push("مالك عليه رسوم زائر غير مسددة حجز موعداً بخيله");
    if (target.who === "owner") {
      const h = prev.horses.find((x) => x.id === target.horseId);
      if (!h || h.status === "archived") out.push("حجز لخيل مؤرشف أو غير موجود");
      if (!isStaff(a) && h?.ownerId !== ownerKeyOf(a)) out.push("مالك حجز لخيل غيره");
    }
    if (target.status !== (isStaff(a) ? "confirmed" : "pending")) out.push(`حالة الحجز الجديد ${target.status}`);
  }
  if (cmd.action === "booking.move" && target && before) {
    const svc = next.services.find((x) => x.id === target.serviceId)!;
    if (!(startMs(before.date, before.time) > nowMs)) out.push("غُيّر موعد بدأ");
    if (!(startMs(target.date, target.time) > nowMs)) out.push("نُقل لموعد بدأ");
    const n = bookings.filter((b) => HOLDS.has(b.status) && b.serviceId === target.serviceId && b.date === target.date && b.time === target.time).length;
    if (n > Number(svc.capacity)) out.push(`تجاوز السعة بعد التغيير: ${n} > ${svc.capacity}`);
    if (!isStaff(a) && before.status === "confirmed" && (startMs(before.date, before.time) - nowMs) / H < Number(before.policy?.freeHours || 0))
      out.push("صاحب الحجز غيّر الموعد بعد انتهاء المهلة المجانية");
    if (target.status !== (isStaff(a) ? before.status : "pending")) out.push(`حالة بعد التغيير ${target.status}`);
  }
  if (cmd.action === "booking.cancel" && target && before) {
    const hours = (startMs(before.date, before.time) - nowMs) / H;
    const late = !isStaff(a) && before.status === "confirmed" && hours < Number(before.policy?.freeHours || 0) && modelFee(before) > 0;
    const want = late ? "late_cancelled" : "cancelled";
    if (target.status !== want) out.push(`إلغاء: الحالة ${target.status} والمتوقع ${want} (قبل الموعد ${hours.toFixed(2)} ساعة)`);
    if (!(startMs(before.date, before.time) > nowMs)) out.push("أُلغي حجز بدأ");
  }
  if (cmd.action === "booking.attendance" && target && before) {
    if (before.status !== "confirmed") out.push("حضور لحجز غير مؤكد");
    if (startMs(before.date, before.time) > nowMs) out.push("سُجّل الحضور أو الغياب قبل بداية الموعد");
  }
  if (cmd.action === "booking.review" && target && before && cmd.data.decision === "confirm" && !(startMs(before.date, before.time) > nowMs))
    out.push("تأكيد حجز بعد بداية موعده");
  // ٥) حسابات الزوار
  for (const acc of next.visitorAccounts || []) {
    const bal = visitorBalance(acc);
    for (const v of [bal.charged, bal.paid, bal.balance]) if (!Number.isFinite(v) || cents(v) / 100 !== v) out.push(`مبلغ غير سليم في حساب ${acc.id}: ${v}`);
    if (cents(bal.paid) > cents(bal.charged)) out.push(`المدفوع أكثر من المستحق في ${acc.id}`);
  }
  if (cmd.action === "visitor.payment") {
    const acc = (prev.visitorAccounts || []).find((v) => v.id === cmd.id);
    if (!(cents(cmd.data.amount) > 0) || cents(cmd.data.amount) > cents(visitorBalance(acc).balance)) out.push(`دفعة غير سليمة ${cmd.data.amount}`);
  }
  // ٦) طلبات تسجيل الخيل
  const prevReq = new Map((prev.registrationRequests || []).map((x) => [x.id, x]));
  for (const req of next.registrationRequests || []) {
    const old = prevReq.get(req.id);
    if (!old) { if (req.status !== "pending") out.push("طلب جديد بحالة " + req.status); continue; }
    const ok: Record<string, string[]> = { pending: ["pending", "awaiting_owner_approval", "rejected"], reviewing: ["reviewing", "awaiting_owner_approval", "rejected"], awaiting_owner_approval: ["awaiting_owner_approval", "approved"], rejected: ["rejected"], approved: ["approved"] };
    if (ok[old.status] && !ok[old.status].includes(req.status)) out.push(`طلب ${old.status}→${req.status}`);
    if (old.status !== req.status && req.status === "approved") {
      const created = next.horses.filter((h) => h.id === "request_" + req.id);
      if (created.length !== 1) out.push("الموافقة لم تنشئ خيلاً واحداً");
      else {
        const h = created[0];
        if (h.ownerId !== req.ownerId || h.status !== req.requestType || cents(h.boardingFee) !== cents(req.boardingFee)) out.push("بيانات الخيل من الطلب غير مطابقة");
        if (isStaff(a) || ownerKeyOf(a) !== req.ownerId) out.push("وافق على الطلب غير صاحبه");
      }
    }
  }
  if (next.horses.length !== prev.horses.length + (cmd.action === "request.accept" ? 1 : 0)) out.push("تغيّر عدد الخيول بغير موافقة على طلب");
  void now;
  return out;
}

/** لقطات مركّزة على الحدود: إلغاء/تغيير صاحب الحجز عند حد المهلة المجانية ±دقيقة، والحضور عند بداية الموعد ±دقيقة. */
function focused(r: ReturnType<typeof rng>, s: State, nowMs: number, step: number, seed: number): { cmd: Cmd; nowMs: number } | null {
  const roll = r.next();
  if (roll > 0.12) return null;
  const requestId = `sim_${seed}_${step}`;
  const confirmed = (s.bookings || []).filter((b) => b.status === "confirmed");
  if (!confirmed.length) return null;
  const b = r.pick(confirmed);
  const start = startMs(b.date, b.time);
  const booker = b.who === "owner" ? [...OWNERS, ...VISITORS].find((o) => ownerKeyOf(o) === b.ownerId) : VISITORS.find((v) => v.uid === b.visitorId);
  if (roll < 0.05 && booker) {
    const at = start - Number(b.policy?.freeHours || 0) * H + r.pick([-60_000, 0, 60_000]);
    if (at < nowMs || at >= start) return null;
    const late = (start - at) / H < Number(b.policy?.freeHours || 0);
    return { nowMs: at, cmd: { action: "booking.cancel", actor: booker, id: b.id, requestId, data: { expectedFee: late ? modelFee(b) / 100 : 0 } } };
  }
  if (roll < 0.09) {
    const at = start + r.pick([-60_000, 0, 60_000, 30 * 60_000]);
    if (at < nowMs) return null;
    return { nowMs: at, cmd: { action: "booking.attendance", actor: r.pick([ACTORS.admin, ACTORS.staff]), id: b.id, requestId, data: { attended: r.chance(0.5) } } };
  }
  if (booker) {
    const at = start - Number(b.policy?.freeHours || 0) * H + r.pick([-60_000, 60_000]);
    if (at < nowMs || at >= start) return null;
    const svc = s.services.find((x) => x.id === b.serviceId);
    const slots = svc ? generateSlots(svc as any) : [];
    if (!slots.length) return null;
    return { nowMs: at, cmd: { action: "booking.move", actor: booker, id: b.id, requestId, data: { date: dayAdd(riyadhDay(at), r.int(0, 6)), time: r.pick(slots) } } };
  }
  return null;
}

/**
 * إسطبلي: في بعض السيناريوهات يبدأ أحد الزوار وله زيارات محجوزة (بعضها مؤكد) ثم يُقبل طلب إيوائه من أول السيناريو،
 * فيقضي بقية السيناريو مالكاً له زيارات سابقة كزائر: يلغيها ويغيّر موعدها ويحجز بخيله، وتُفحص القواعد بعد كل عملية.
 * كل الخطوات عبر أوامر التطبيق نفسها؛ ما يُرفض منها (موعد انتهى مثلاً) يُتجاوز.
 */
function promoteEarly(r: ReturnType<typeof rng>, start: State, nowMs: number, seed: number): State {
  let s = start;
  const now = new Date(nowMs).toISOString(), today = riyadhDay(nowMs);
  const v = r.pick(VISITORS);
  const attempt = (actor: Actor, action: string, requestId: string, data: Record<string, any>, id?: string) => {
    try { s = applyCommand(s, liveActor(s, actor), { action, requestId, id, data }, now); return true; } catch { return false; }
  };
  const services = s.services.filter((x) => x.kind === "booking");
  for (let i = 0; i < 4 && services.length; i++) {
    const svc = r.pick(services), slots = generateSlots(svc as any);
    const working = Array.from({ length: 30 }, (_, k) => dayAdd(today, k)).filter((d) => (svc.days || []).includes(dow(d)));
    if (!working.length || !slots.length) continue;
    const price = bookingPrice(svc, "visitor"), id = `sim_${seed}_early_${i}`;
    const booked = attempt(v, "booking.create", id, {
      serviceId: svc.id, date: r.pick(working.slice(0, 6)), time: r.pick(slots), acceptPolicy: true,
      expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, "visitor").text,
    });
    if (booked && r.chance(0.6)) attempt(ACTORS.admin, "booking.review", `sim_${seed}_early_ok_${i}`, { decision: "confirm" }, id);
  }
  const request = `sim_${seed}_early_req`;
  if (attempt(v, "request.create", request, { horseName: "خيل الزائر", age: "5", requestType: "boarding", services: [], notes: "" })
    && attempt(ACTORS.admin, "request.review", `sim_${seed}_early_rev`, { status: "awaiting_owner_approval", boardingFee: 1500, supervisorNotes: "" }, request))
    attempt(v, "request.accept", `sim_${seed}_early_acc`, { expectedOffer: 1, expectedDay: today }, request);
  return s;
}

export function runScenario(seed: number, steps: number, stats: Stats) {
  const r = rng(seed);
  let nowMs = Date.parse("2026-01-01T00:00:00Z") + r.int(0, 540) * 86400_000 + r.int(0, 1439) * 60_000;
  let s = setup(r, new Date(nowMs).toISOString());
  if (r.chance(0.15)) s = promoteEarly(r, s, nowMs, seed);
  const done: { cmd: Cmd; nowMs: number }[] = [];
  stats.scenarios++;
  for (let step = 0; step < steps; step++) {
    nowMs = advance(r, nowMs, s);
    let cmd: Cmd;
    let replay = false;
    const focus = focused(r, s, nowMs, step, seed);
    if (done.length && r.chance(0.03)) { cmd = r.pick(done).cmd; replay = true; } // إعادة نفس الطلب
    else if (focus) { cmd = focus.cmd; nowMs = focus.nowMs; }
    else cmd = generate(r, s, nowMs, step, seed);
    // الصفة الحالية من وثيقة العضوية (زائر رُقّي لمالك يعمل بعدها مالكاً)؛ الطلب المعاد يبقى كما أُرسل.
    if (!replay) cmd = { ...cmd, actor: liveActor(s, cmd.actor) };
    const key = replay ? "replay" : cmd.action;
    stats.steps++;
    stats.attempts[key] = (stats.attempts[key] || 0) + 1;
    let next: State;
    try {
      next = applyCommand(s, cmd.actor, { action: cmd.action, requestId: cmd.requestId, id: cmd.id, data: cmd.data }, new Date(nowMs).toISOString());
    } catch (e) {
      const message = (e as Error).message.replace(/[\d.]+/g, "#").slice(0, 70);
      stats.errors[`${cmd.action}: ${message}`] = (stats.errors[`${cmd.action}: ${message}`] || 0) + 1;
      if (replay) stats.violations.push({ seed, step, action: key, rule: "إعادة نفس الطلب رُفضت", detail: (e as Error).message });
      continue;
    }
    stats.successes[key] = (stats.successes[key] || 0) + 1;
    // إسطبلي (المرحلة ٣): نعدّ طلبات الزوار وترقياتهم لنتأكد أن المحاكاة جرّبتها فعلاً.
    if (!replay && cmd.actor.role === "visitor" && ["request.create", "request.accept"].includes(cmd.action))
      stats.successes[cmd.action + ".visitor"] = (stats.successes[cmd.action + ".visitor"] || 0) + 1;
    // إسطبلي: نعدّ ما فعله الزائر بعد ترقيته لمالك (إلغاء زيارة سابقة، تغيير موعدها، حجز بخيله) لنتأكد أن المحاكاة جرّبته.
    if (!replay && cmd.actor.role === "owner" && VISITORS.some((v) => v.uid === cmd.actor.uid)) {
      const visit = (s.bookings || []).find((b) => b.id === cmd.id)?.who === "visitor";
      const key = cmd.action === "booking.create" ? "booking.create.promoted"
        : visit && ["booking.cancel", "booking.move"].includes(cmd.action) ? cmd.action + ".promotedVisit" : "";
      if (key) stats.successes[key] = (stats.successes[key] || 0) + 1;
    }
    if (replay) {
      if (!isDeepStrictEqual(next, s)) stats.violations.push({ seed, step, action: key, rule: "إعادة نفس الطلب غيّرت البيانات", detail: cmd.action });
      continue;
    }
    for (const rule of check(s, next, cmd, nowMs))
      stats.violations.push({ seed, step, action: cmd.action, rule, detail: JSON.stringify({ actor: cmd.actor.uid, id: cmd.id, data: cmd.data, now: new Date(nowMs).toISOString() }) });
    s = next;
    done.push({ cmd, nowMs });
  }
  for (const b of s.bookings || []) stats.finalStatuses[b.status] = (stats.finalStatuses[b.status] || 0) + 1;
  stats.maxBookingsInScenario = Math.max(stats.maxBookingsInScenario, (s.bookings || []).length);
  return s;
}
