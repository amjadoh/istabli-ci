// إسطبلي: «جرّب ببيانات تجريبية». المدير الأساسي يملأ إسطبله ببيانات تجريبية واضحة (ملاك، خيل، أعلاف بمشترياتها،
// مصاريف، خدمات، خدمة حجز وحجوزات) ليرى التطبيق ممتلئاً، ثم يمسح بالضبط ما أُنشئ.
// كل البيانات تمر بأوامر التطبيق نفسها (applyCommand) في معاملة واحدة، فتخضع لنفس التحقق والحسابات.
// ما أُنشئ يُحفظ في وثيقة للخادم وحده (stables/{sid}/sampleData/state). أي سجل منها عدّله المستخدم لاحقاً
// بأمر من التطبيق يُعلَّم (operate) ولا يُمسح؛ يُعاد عدد ما بقي.
import { Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { applyCommand, collections, emptyState, ensure, nextMonth, type Actor, type Collection, type Command, type Row, type State } from "./domain";
import { storageCollection, normalizeRecord } from "./records";
import { resolveAccess, type AccountIdentity } from "./access";
import { stableIdOf, stablePath, memberPath } from "./stables";
import { businessDay } from "./dates";
import { bookingPolicy, bookingPrice, HOLDS_PLACE, slotDocId } from "./services";

export const SAMPLE_LABEL = "بيانات تجريبية";
export const samplePath = (stableId: string) => `stables/${stableId}/sampleData/state`;
/** معرّفات أوامر البيانات التجريبية تبدأ بهذا (لا يُعلَّم ما تكتبه كتعديل من المستخدم). */
export const SAMPLE_PREFIX = "sample-";

const shift = (today: string, offset: number) => {
  const [y, m, d] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + offset)).toISOString().slice(0, 10);
};
const previousMonth = (today: string) => {
  const [y, m] = today.split("-").map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
};

/**
 * أوامر البيانات التجريبية (نفس بيانات scripts/seed.ts، مختلَقة كلها). gen رقم الجيل: كل تعبئة بمعرّفات جديدة
 * (إيصالات الأوامر السابقة تبقى إن عُدّلت سجلاتها، فلا تتصادم). services تُعطى بعد إنشائها لحساب سعر الحجز.
 */
export function sampleCommands(gen: number, today: string, services: () => Row[]): (() => Command)[] {
  const P = `${SAMPLE_PREFIX}${gen}-`, day = (n: number) => shift(today, n);
  const cmd = (action: string, step: string, data: Record<string, any>, id?: string) => () => ({ action, requestId: P + step, ...(id ? { id } : {}), data });
  const list: (() => Command)[] = [];
  const owners: Record<string, string> = {};
  for (const [key, name, phone] of [
    ["fahad", "عبدالله الحربي (تجريبي)", "0552222222"],
    ["khalid", "تركي السبيعي (تجريبي)", "0554444444"],
    ["sara", "منيرة الشهري (تجريبي)", "0555555555"],
    ["majed", "بدر المطيري (تجريبي)", "0556666666"],
  ] as const) {
    list.push(cmd("owner.save", `owner-${key}`, { displayName: name, phoneNumber: phone, notes: SAMPLE_LABEL }));
    owners[key] = P + `owner-${key}`;
  }
  for (const [key, name, unit, price, amount, threshold] of [
    ["barley", "شعير", "كيس 40 كجم", 65, 50, 8],
    ["alfalfa", "برسيم", "بالة", 38, 120, 15],
    ["pellets", "مركزات", "كيس 25 كجم", 90, 30, 5],
  ] as const) {
    list.push(cmd("meal.save", `feed-${key}`, { name: `${name} (تجريبي)`, unit, minThreshold: threshold, currentStock: 0 }));
    list.push(cmd("stock.purchase", `purchase-${key}`, {
      amount, total: amount * price, paidAt: day(-20), method: "cash", supplier: "مورد تجريبي", invoiceNumber: `SAMPLE-${key}`,
    }, P + `feed-${key}`));
  }
  const feeding = (barley: number, alfalfa: number, pellets = 0) => [
    { mealTypeId: P + "feed-barley", quantity: barley },
    { mealTypeId: P + "feed-alfalfa", quantity: alfalfa },
    ...(pellets ? [{ mealTypeId: P + "feed-pellets", quantity: pellets }] : []),
  ];
  const horses: [string, string, string, string, number, number, ReturnType<typeof feeding>][] = [
    ["rayah", "برق", "fahad", "boarding", 1500, -120, feeding(3, 0.3, 2)],
    ["najmah", "سهم", "fahad", "boarding_breeding", 1800, -90, feeding(3, 0.3)],
    ["fares", "ريم", "khalid", "boarding", 1500, -75, feeding(3, 0.3, 2)],
    ["wadha", "شهاب", "sara", "boarding", 1600, -60, feeding(2.5, 0.3)],
    ["saqr", "نسيم", "majed", "boarding", 1500, -45, feeding(3, 0.25, 1.5)],
    ["ghaith", "ضياء", "khalid", "boarding", 1400, -30, feeding(3, 0.3)],
  ];
  for (const [key, name, owner, status, fee, entry, feed] of horses)
    list.push(cmd("horse.save", `horse-${key}`, {
      name: `${name} (تجريبي)`, ownerId: owners[owner], status, boardingFee: fee, entryDate: day(entry), dueDate: nextMonth(day(entry)),
      feeding: feed, notes: SAMPLE_LABEL,
    }));
  for (const [key, name, cost, category] of [
    ["salary", "راتب العامل (تجريبي)", 2000, "salary"],
    ["power", "الكهرباء والماء (تجريبي)", 650, "other"],
  ] as const)
    list.push(cmd("expense.save", `expense-${key}`, { name, cost, frequency: "monthly", startMonth: day(-120).slice(0, 7), expenseCategory: category }));
  list.push(cmd("expense.pay", "pay-salary", { amount: 2000, expectedRemaining: 2000, paidAt: day(-5), period: previousMonth(today) }, P + "expense-salary"));
  for (const [key, name, price] of [["walker", "التمشية الآلية (تجريبي)", 50], ["pool", "المسبح (تجريبي)", 80], ["shoe", "الحذوة (تجريبي)", 150]] as const)
    list.push(cmd("service.save", `svc-${key}`, { kind: "horse", name, billing: "per_use", unit: "session", price }));
  list.push(cmd("service.record", "use-walker", { serviceId: P + "svc-walker", horseId: P + "horse-rayah", date: day(-3), quantity: 1, expectedUnitPrice: 50 }));
  list.push(cmd("service.record", "use-shoe", { serviceId: P + "svc-shoe", horseId: P + "horse-fares", date: day(-10), quantity: 1, expectedUnitPrice: 150 }));
  list.push(cmd("service.save", "svc-riding", {
    kind: "booking", name: "ركوب الخيل (تجريبي)", description: "جلسة ركوب مع مدرب للمبتدئين",
    duration: 60, breakMinutes: 0, days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "21:00",
    capacity: 3, visitorPrice: 150, ownerFree: false, ownerPrice: 100,
    policy: { freeHours: 12, noShow: "percent", percent: 50 },
  }));
  const riding = () => services().find((x) => x.id === P + "svc-riding")!;
  const ownerBooking = (step: string, horse: string, offset: number, time: string) => () => {
    const svc = riding(), price = bookingPrice(svc, "owner");
    return cmd("booking.create", step, {
      serviceId: svc.id, horseId: P + `horse-${horse}`, date: day(offset), time, acceptPolicy: true,
      expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, "owner").text,
    })();
  };
  list.push(ownerBooking("booking-1", "rayah", 2, "17:00"));
  list.push(ownerBooking("booking-2", "wadha", 3, "18:00"));
  list.push(() => {
    const svc = riding(), price = bookingPrice(svc, "visitor");
    return cmd("booking.create", "booking-3", {
      serviceId: svc.id, who: "visitor", visitorName: "زائر تجريبي", visitorPhone: "0500000000", date: day(4), time: "17:00",
      acceptPolicy: true, expectedPrice: price, expectedPolicy: bookingPolicy(svc, price, "visitor").text,
    })();
  });
  return list;
}

/** يطبّق أوامر البيانات التجريبية على حالة الإسطبل في الذاكرة. يعيد الحالة الجديدة. */
export function fillState(state: State, actor: Actor, gen: number, now = new Date().toISOString()): State {
  let s = state;
  const today = businessDay(now);
  for (const next of sampleCommands(gen, today, () => s.services)) s = applyCommand(s, actor, next(), now);
  return s;
}

type Tracked = { c: Collection; id: string };
const key = (t: Tracked) => `${t.c}/${t.id}`;
/** الحالة كما يقرؤها الخادم: كل مجموعات الإسطبل (بحد 4000 وثيقة لكل مجموعة). */
async function readState(db: Firestore, tx: Transaction, base: string) {
  const state = emptyState();
  for (const name of collections) {
    const snap = await tx.get(db.collection(`${base}/${storageCollection(name)}`).limit(4001));
    ensure(snap.size <= 4000, "حجم السجلات يتجاوز حد التشغيل الحالي");
    state[name] = snap.docs.map((d) => normalizeRecord(name, d.id, d.data()));
  }
  return state;
}
function toStored(name: Collection, row: Row) {
  const { id: _id, ...value } = row;
  for (const field of ["createdAt", "updatedAt", "collectedAt"])
    if (typeof value[field] === "string") value[field] = Timestamp.fromDate(new Date(value[field]));
  if (name === "income") {
    value.dueDate = Timestamp.fromDate(new Date(value.dueDate));
    value.status = row.status || "collected";
  }
  return value;
}

export function sampleDataFunction(db: Firestore, options: Record<string, unknown>, verify: (request: any) => Promise<{ identity: AccountIdentity }>) {
  return onCall({ ...options, timeoutSeconds: 120 }, async (request) => {
    const { identity } = await verify(request);
    const stableId = stableIdOf(request.data), base = stablePath(stableId), action = request.data?.action, uid = request.auth!.uid;
    try {
      ensure(["fill", "clear", "status"].includes(action), "عملية غير معروفة");
      return await db.runTransaction(async (tx) => {
        const me = await tx.get(db.doc(memberPath(stableId, uid)));
        resolveAccess(identity, me.exists ? me.data() : undefined);
        ensure(me.data()?.role === "admin", "البيانات التجريبية للمدير ونائبه فقط");
        const stateRef = db.doc(samplePath(stableId)), saved = await tx.get(stateRef);
        const record = saved.data() || {};
        const active = record.active === true;
        if (action === "status") return { ok: true, active, created: (record.created || []).length, edited: (record.edited || []).length };
        const settingsRef = db.doc(`${base}/settings/main`), settings = await tx.get(settingsRef);
        if (action === "fill") {
          ensure(!active, "البيانات التجريبية موجودة؛ امسحها أولًا");
          ensure((await tx.get(db.collection(`${base}/horses`).limit(1))).empty, "في الإسطبل خيل مسجلة؛ البيانات التجريبية لإسطبل فارغ فقط");
          const before = await readState(db, tx, base);
          const actor = { ...me.data(), uid } as Actor;
          before.users = [normalizeRecord("users", uid, me.data()!)];
          const gen = Number(record.generation || 0) + 1;
          let after: State;
          try { after = fillState(before, actor, gen); }
          catch (e) { throw new Error("تعذر تجهيز البيانات التجريبية: " + (e instanceof Error ? e.message : "")); }
          const created: Tracked[] = [];
          let writes = 0;
          for (const name of collections) {
            if (name === "users") continue;
            const old = new Map(before[name].map((r) => [r.id, r]));
            for (const row of after[name]) {
              const prior = old.get(row.id);
              if (prior && JSON.stringify(prior) === JSON.stringify(row)) continue;
              ensure(++writes <= 450, "البيانات التجريبية أكبر من حد العملية الواحدة");
              tx.set(db.doc(`${base}/${storageCollection(name)}/${row.id}`), toStored(name, row));
              if (!prior) created.push({ c: name, id: row.id });
            }
          }
          tx.set(stateRef, { active: true, generation: gen, created, edited: [], filledAt: new Date().toISOString(), filledBy: uid });
          tx.set(settingsRef, { sampleData: true }, { merge: true });
          const revision = "fill-"+gen;
          tx.set(db.doc(base+"/operationUpdates/ledger"), {revision,incomeRevision:revision,costsRevision:revision});
          return { ok: true, active: true, created: created.length };
        }
        // clear
        ensure(active, "لا توجد بيانات تجريبية");
        const created = (record.created || []) as Tracked[], edited = new Set<string>(record.edited || []);
        const refs = created.map((t) => ({ t, ref: db.doc(`${base}/${storageCollection(t.c)}/${t.id}`) }));
        const docs = await Promise.all(refs.map(({ ref }) => tx.get(ref)));
        // سجل مالك ربطه المدير بحساب (دعوة) يُعامل كمعدَّل.
        const kept = new Set<string>();
        refs.forEach(({ t }, i) => {
          const data = docs[i].data();
          if (edited.has(key(t)) || (t.c === "owners" && data?.linkedUserId)) kept.add(key(t));
        });
        // ما يعتمد عليه سجل باقٍ يبقى معه (مالك الخيل الباقي، أعلافه ومشترياتها، تحصيله)، وما يشير إلى سجل باقٍ يبقى.
        const text = refs.map((_, i) => JSON.stringify(docs[i].data() || {}));
        const NEEDED: Collection[] = ["owners", "mealTypes", "services", "expenses"];
        const SUMMARIES: Collection[] = ["financialPeriods", "financialReports", "settings", "activities"];
        const FOLLOWS: Collection[] = ["inventoryTransactions", "expenses", "expensePayments", "income", "bookings", "bookingSlots", "visitorAccounts"];
        for (let changed = true; changed;) {
          changed = false;
          refs.forEach(({ t }, i) => {
            if (kept.has(key(t)) || !docs[i].exists) return;
            // ملخصات الفترات والتقارير تذكر كل السجلات؛ لا تُبقي غيرها.
            const keptIndexes = refs.map((r, j) => (kept.has(key(r.t)) && !SUMMARIES.includes(r.t.c) ? j : -1)).filter((j) => j >= 0);
            const neededByKept = NEEDED.includes(t.c) && keptIndexes.some((j) => text[j].includes(`"${t.id}"`));
            const pointsToKept = FOLLOWS.includes(t.c) && keptIndexes.some((j) => text[i].includes(`"${refs[j].t.id}"`));
            if (neededByKept || pointsToKept) { kept.add(key(t)); changed = true; }
          });
        }
        const removing = refs.filter(({ t }, i) => docs[i].exists && !kept.has(key(t)));
        const removedMeals = new Set(removing.filter(({ t }) => t.c === "mealTypes").map(({ t }) => t.id));
        // حركات الاستهلاك اليومي التي كتبها الخادم على أعلاف تجريبية تُمسح معها.
        const feedingMoves = removedMeals.size
          ? (await tx.get(db.collection(`${base}/inventoryTransactions`).where("movementKind", "==", "feeding").limit(2000))).docs
            .filter((d) => removedMeals.has(String(d.data().mealTypeId || "")) && !kept.has(`inventoryTransactions/${d.id}`))
          : [];
        // حجز تجريبي يُمسح وعداد يومه باقٍ (حجز حقيقي في اليوم نفسه): يُنقص مكانه من العداد.
        const removedSlots = new Set(removing.filter(({ t }) => t.c === "bookingSlots").map(({ t }) => t.id));
        const slotFixes = new Map<string, Record<string, number>>();
        removing.forEach(({ t }) => {
          if (t.c !== "bookings") return;
          const b = docs[refs.findIndex((r) => key(r.t) === key(t))].data()!;
          const slot = slotDocId(String(b.serviceId), String(b.date));
          if (removedSlots.has(slot) || !HOLDS_PLACE.includes(b.status)) return;
          const counts = slotFixes.get(slot) || {};
          counts[b.time] = (counts[b.time] || 0) + 1;
          slotFixes.set(slot, counts);
        });
        const slotDocs = await Promise.all([...slotFixes.keys()].map((id) => tx.get(db.doc(`${base}/bookingSlots/${id}`))));
        ensure(removing.length + feedingMoves.length + slotDocs.length <= 480, "البيانات التجريبية أكبر من حد العملية الواحدة");
        for (const { ref } of removing) tx.delete(ref);
        for (const d of feedingMoves) tx.delete(d.ref);
        slotDocs.forEach((d) => {
          if (!d.exists) return;
          const counts = { ...(d.data()!.counts || {}) };
          for (const [time, n] of Object.entries(slotFixes.get(d.id) || {})) counts[time] = Math.max(0, Number(counts[time] || 0) - n);
          tx.update(d.ref, { counts });
        });
        tx.set(stateRef, { active: false, generation: Number(record.generation || 0), created: [], edited: [], clearedAt: new Date().toISOString(), keptAfterClear: kept.size });
        if (settings.exists) tx.set(settingsRef, { sampleData: false }, { merge: true });
        const revision = "clear-"+String(record.generation || 0);
        tx.set(db.doc(base+"/operationUpdates/ledger"), {revision,incomeRevision:revision,costsRevision:revision});
        return { ok: true, active: false, removed: removing.length + feedingMoves.length, kept: kept.size };
      });
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "تعذر تنفيذ العملية");
    }
  });
}

/**
 * إسطبلي: يُستدعى من operate داخل معاملته: سجلات تجريبية غيّرها أمر من المستخدم تُعلَّم فلا يمسحها «مسح البيانات التجريبية».
 * يعيد قائمة المفاتيح الجديدة المعلّمة (أو لا شيء).
 */
export function editedSampleKeys(record: Record<string, any> | undefined, requestId: string, changed: string[]): string[] {
  if (!record?.active || requestId.startsWith(SAMPLE_PREFIX)) return [];
  const tracked = new Set(((record.created || []) as Tracked[]).map(key)), already = new Set<string>(record.edited || []);
  return [...new Set(changed.filter((k) => tracked.has(k) && !already.has(k)))];
}
