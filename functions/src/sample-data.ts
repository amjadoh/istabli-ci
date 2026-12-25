// إسطبلي: «جرّب ببيانات تجريبية». المدير الأساسي يملأ إسطبله ببيانات تجريبية واضحة (ملاك، خيل، أعلاف بمشترياتها،
// مصاريف، خدمات، خدمة حجز وحجوزات) ليرى التطبيق ممتلئاً، ثم يمسح بالضبط ما أُنشئ.
// كل البيانات تمر بأوامر التطبيق نفسها (applyCommand) في معاملتين، فتخضع لنفس التحقق والحسابات.
// ما أُنشئ يُحفظ في وثيقة للخادم وحده (stables/{sid}/sampleData/state). أي سجل منها عدّله المستخدم لاحقاً
// بأمر من التطبيق يُعلَّم (operate) ولا يُمسح؛ يُعاد عدد ما بقي.
// فترة مالية فارغة فتحتها صيانة فتح التطبيق (finance.rollover) قبل التعبئة سجل نظام لا سجل مستخدم: تكتب التعبئة
// فوقها بعد حفظ أصلها في وثيقة الحالة، والمسح يعيد الأصل كما كان ولا يحذفه.
import { isDeepStrictEqual } from "node:util";
import { FieldValue, Timestamp, type DocumentData, type Firestore, type Transaction } from "firebase-admin/firestore";
import { HttpsError } from "./localized-error";
import { onCall } from "firebase-functions/v2/https";
import { collections, emptyState, ensure, type Actor, type Collection, type Row, type State } from "./domain";
import { storageCollection, normalizeRecord } from "./records";
import { storedRow, unpackStored } from "./stored-pack";
import { PERIOD_SOURCES } from "./periods";
import { keepRemovedRecords } from "./month-state";
import { VISITOR_SERVICES } from "./visitor-services";
import { resolveAccess, type AccountIdentity } from "./access";
import { stableIdOf, stablePath, memberPath } from "./stables";

import { HOLDS_PLACE, slotDocId } from "./services";

export const SAMPLE_LABEL = "بيانات تجريبية";
export const samplePath = (stableId: string) => `stables/${stableId}/sampleData/state`;
/**
 * إسطبلي: أوامر الصيانة التي يرسلها التطبيق عند فتحه بلا فعل من المستخدم (src/service.ts). ما تغيّره في السجلات
 * التجريبية (خدمات مجدولة، استهلاك التغذية، إغلاق شهر) ليس تعديلاً من المستخدم، فلا يُعلَّم ولا يبقى بعد المسح.
 */
export const MAINTENANCE_ACTIONS = new Set(["finance.rollover"]);
/** إسطبلي: معرّف مهمة إغلاق الشهر المجدولة (closeMonthlyReports) في التقرير الذي تحفظه. */
const MONTHLY_SCHEDULER = "monthly-scheduler";
/** معرّفات أوامر البيانات التجريبية تبدأ بهذا (لا يُعلَّم ما تكتبه كتعديل من المستخدم). */
export const SAMPLE_PREFIX = "sample-";

export { fillState } from './sample-journal';
import { fillState, sampleNameGroup } from './sample-journal';

type Tracked = { c: Collection; id: string };
/** سجل نظام كتبت التعبئة فوقه: أصله المخزَّن كما قُرئ، ليعيده المسح. */
type Replaced = Tracked & { data: DocumentData };
const key = (t: Tracked) => `${t.c}/${t.id}`;
/**
 * إسطبلي: فترة مالية أساسها فارغ كله (لا خيل ولا تغذية ولا مصروفات ولا دخل ولا دفعات): تفتحها صيانة فتح التطبيق
 * في إسطبل بلا سجلات، فليست سجلاً أدخله المستخدم. أي فترة فيها سجل واحد تبقى سجل مستخدم وتمنع التعبئة فوقها.
 */
export const blankPeriod = (row: Row) =>
  !!row.basis && PERIOD_SOURCES.every((name) => Array.isArray(row.basis[name]) && row.basis[name].length === 0);
/** الحالة كما يقرؤها الخادم: كل مجموعات الإسطبل (بحد 4000 وثيقة لكل مجموعة)، ومعها الفترات المالية كما هي مخزَّنة. */
async function readState(db: Firestore, tx: Transaction, base: string) {
  const state = emptyState(), periods = new Map<string, DocumentData>();
  for (const name of collections) {
    const snap = await tx.get(db.collection(`${base}/${storageCollection(name)}`).limit(4001));
    ensure(snap.size <= 4000, "حجم السجلات يتجاوز حد التشغيل الحالي");
    state[name] = snap.docs.map((d) => normalizeRecord(name, d.id, d.data()));
    if (name === "financialPeriods") for (const d of snap.docs) periods.set(d.id, d.data());
  }
  return { state, periods };
}
function toStored(name: Collection, row: Row) {
  const { id: _id, ...value } = row;
  for (const field of ["createdAt", "updatedAt", "collectedAt"])
    if (typeof value[field] === "string") value[field] = Timestamp.fromDate(new Date(value[field]));
  if (name === "income") {
    value.dueDate = Timestamp.fromDate(new Date(value.dueDate));
    value.status = row.status || "collected";
  }
  return storedRow(name, value);
}

export function sampleDataFunction(db: Firestore, options: Record<string, unknown>, verify: (request: any) => Promise<{ identity: AccountIdentity }>) {
  return onCall({ ...options, timeoutSeconds: 120 }, async (request) => {
    const { identity } = await verify(request);
    const stableId = stableIdOf(request.data), base = stablePath(stableId), action = request.data?.action, uid = request.auth!.uid;
    try {
      ensure(["fill", "prepare", "finish", "clear", "status"].includes(action), "عملية غير معروفة");
      let cleared: {ok:boolean;active:boolean;removed:number;kept:number} | undefined;
      let continuation = request.data?.generation;
      for (;;) {
        const result = await db.runTransaction(async (tx) => {
          const me = await tx.get(db.doc(memberPath(stableId, uid)));
          resolveAccess(identity, me.exists ? me.data() : undefined);
          ensure(me.data()?.role === "admin", "البيانات التجريبية لمالك الإسطبل ونائبه فقط");
          const stateRef = db.doc(samplePath(stableId)), saved = await tx.get(stateRef);
          const record = saved.data() || {};
          const active = record.active === true;
          if (action === "status") return { ok: true, active, pending: !!record.pending, created: (record.created || []).length, edited: (record.edited || []).length };
          // After a long-running trial, daily movements written by the scheduler can exceed a single commit.
          // The meal ids belong to a cleared generation. The marker survives interruption and serializes retries.
          const cleanup = (record.cleanupMeals || []) as string[];
          if (cleanup.length) {
            const rows = await tx.get(db.collection(base+"/inventoryTransactions").where("mealTypeId","==",cleanup[0]).where("movementKind","==","feeding").limit(300));
            rows.docs.forEach(d => tx.delete(d.ref));
            const removed = Number(record.removed || 0)+rows.size;
            tx.update(stateRef,{cleanupMeals:rows.size<300 ? cleanup.slice(1) : cleanup,removed});
            return {cleanup:true,removed,kept:Number(record.keptAfterClear || 0)} as const;
          }
          if (cleared && action==="clear") return cleared;
          const settingsRef = db.doc(`${base}/settings/main`), settings = await tx.get(settingsRef);
          if (action === "fill" || action === "prepare" || action === "finish") {
            const pending = record.pending;
            if (action === "finish" || continuation !== undefined) {
              ensure(continuation === record.generation && (pending || active), "تغيرت حالة البيانات التجريبية");
              if (active) return {ok:true, active, created:record.created.length, writes:record.writes};
            }
            if (pending && action === "prepare") return {pending:true, generation:record.generation} as const;
            ensure(!active, "البيانات التجريبية موجودة؛ امسحها أولًا");
            ensure((await tx.get(db.collection(`${base}/horses`).limit(1))).empty, "في الإسطبل خيل مسجلة؛ البيانات التجريبية لإسطبل فارغ فقط");
            const { state: before, periods } = await readState(db, tx, base);
            // إسطبلي: الفترات الفارغة التي فتحتها الصيانة تُنحّى، فتُبنى البيانات التجريبية كما في إسطبل جديد تماماً.
            const system = new Map(before.financialPeriods.filter(blankPeriod).map((row) => [row.id, row]));
            before.financialPeriods = before.financialPeriods.filter((row) => !system.has(row.id));
            const actor = { ...me.data(), uid } as Actor;
            before.users = [normalizeRecord("users", uid, me.data()!)];
            const gen = Number(record.generation || 0) + (pending ? 0 : 1);
            const instant = pending?.instant || new Date().toISOString();
            const language = pending?.language || (request.data?.language === "en" ? "en" : "ar");
            const staged = new Set<string>((pending ? record.created : []).map((t:Tracked)=>t.id));
            const stagedRows = new Map(before.inventoryTransactions.filter(row=>staged.has(row.id)).map(row=>[row.id,row]));
            before.inventoryTransactions = before.inventoryTransactions.filter(row=>!staged.has(row.id));
            const nameGroup = sampleNameGroup(stableId,String(settings.data()?.stableName || ""),record.nameGroup);
            let after: State;
            try { after = fillState(before, actor, gen, instant, stableId, language, nameGroup); }
            catch (e) { throw new Error("تعذر تجهيز البيانات التجريبية: " + (e instanceof Error ? e.message : "")); }
            const created: Tracked[] = pending ? [...record.created] : [];
            const replaced: Replaced[] = [];
            // إسطبلي: هل كانت علامة الشريط موجودة في الإعدادات قبل التعبئة؟ ليعيدها المسح كما كانت (غائبة أو false).
            const flagAbsent = settings.exists && settings.data()?.sampleData === undefined;
            let writes = 0;
            for (const name of collections) {
              if (name === "users") continue;
              const old = new Map(before[name].map((r) => [r.id, r]));
              for (const row of after[name]) {
                const prior = old.get(row.id);
                if (prior && JSON.stringify(prior) === JSON.stringify(row)) continue;
                ensure(!prior, "توجد سجلات سابقة تتداخل مع فترة العرض؛ اختر إسطبلًا فارغًا");
                const original = name === "financialPeriods" ? system.get(row.id) : undefined;
                if (original && JSON.stringify(original) === JSON.stringify(row)) continue;
                const movement = name === "inventoryTransactions" && row.movementKind === "feeding";
                if (pending && staged.has(row.id) && movement) {
                  ensure(isDeepStrictEqual(stagedRows.get(row.id),normalizeRecord(name,row.id,toStored(name,row))), "تغيرت حركات التعبئة؛ امسح البيانات التجريبية وأعد المحاولة");
                  continue;
                }
                if (!pending && !movement) continue;
                ensure(++writes + (pending ? 3 : 1) <= 350, "البيانات التجريبية أكبر من حد العملية الواحدة");
                tx.set(db.doc(`${base}/${storageCollection(name)}/${row.id}`), toStored(name, row));
                created.push({ c: name, id: row.id });
                if (original) replaced.push({ c: name, id: row.id, data: periods.get(row.id)! });
              }
            }
            if (!pending) {
              tx.set(stateRef,{active:false,generation:gen,nameGroup,created,edited:[],flagAbsent,pending:{instant,language}});
              return {pending:true,generation:gen} as const;
            }
            const totalWrites=created.length+4;
            // إسطبلي: يُحفظ أصل ما كُتب فوقه ليعيده المسح كما كان.
            tx.set(stateRef, { writes:totalWrites, active: true, generation: gen, nameGroup, created, edited: [], replaced, flagAbsent, filledAt: new Date().toISOString(), filledBy: uid });
            tx.set(settingsRef, { sampleData: true }, { merge: true });
            const revision = "fill-"+gen;
            tx.set(db.doc(base+"/operationUpdates/ledger"), {revision,incomeRevision:revision,costsRevision:revision});
            return { ok: true, active: true, created: created.length, writes: totalWrites };
          }
          // clear
          ensure(active || record.pending, "لا توجد بيانات تجريبية");
          const created = (record.created || []) as Tracked[], edited = new Set<string>(record.edited || []);
          // إسطبلي: سجل نظام كان قبل التعبئة لا يُحذف أبداً: يُعاد أصله، وإن غيّره أمر لاحق من التطبيق بقي كما صار.
          const originals = new Map(((record.replaced || []) as Replaced[]).map((r) => [key(r), r.data]));
          const refs = created.map((t) => ({ t, ref: db.doc(`${base}/${storageCollection(t.c)}/${t.id}`) }));
          const docs = await Promise.all(refs.map(({ ref }) => tx.get(ref)));
          // سجل مالك ربطه المدير بحساب (دعوة) يُعامل كمعدَّل.
          const kept = new Set<string>();
          refs.forEach(({ t }, i) => {
            const data = docs[i].data();
            if (edited.has(key(t)) || (t.c === "owners" && data?.linkedUserId)) kept.add(key(t));
          });
          // ما يعتمد عليه سجل باقٍ يبقى معه (مالك الخيل الباقي، أعلافه ومشترياتها، تحصيله)، وما يشير إلى سجل باقٍ يبقى.
          const text = refs.map(({ t }, i) => JSON.stringify(unpackStored(t.c, docs[i].data() || {})));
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
          const docsByKey=new Map(refs.map(({t},i)=>[key(t),docs[i].data()]));
          const direct = removing.filter(({t}) => {
            if (t.c !== "inventoryTransactions") return true;
            const data = docsByKey.get(key(t));
            return data?.movementKind !== "feeding" || !removedMeals.has(String(data.mealTypeId));
          });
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
          // إسطبلي: ملخصات كتبتها الصيانة التلقائية بعد التعبئة (فترة شهر جديد من صيانة الفتح أو المزامنة المجدولة، وتقرير
          // إغلاق الشهر المجدول) ليست في قائمة ما أنشأته التعبئة. ما بُني منها على سجلات تجريبية تُمسح الآن وحدها يُمسح معها؛
          // وما فيه سجل باقٍ (حقيقي أو تجريبي عدّله المستخدم) لا يُمس.
          const gone = new Set(removing.map(({ t }) => key(t))), tracked = new Set(created.map(key));
          const periodDocs = (await tx.get(db.collection(`${base}/financialPeriods`).limit(500))).docs;
          const derived = periodDocs.filter((d) => {
            const { basis } = normalizeRecord("financialPeriods", d.id, d.data());
            if (tracked.has(`financialPeriods/${d.id}`) || !basis || !PERIOD_SOURCES.every((name) => Array.isArray(basis[name]))) return false;
            const rows = PERIOD_SOURCES.flatMap((name) => (basis[name] as Row[]).map((row) => `${name}/${row.id}`));
            return rows.length > 0 && rows.every((k) => gone.has(k));
          }).concat((await tx.get(db.collection(`${base}/financialReports`).limit(500))).docs.filter((d) => {
            const horses = d.data().summary?.horses;
            return !tracked.has(`financialReports/${d.id}`) && d.data().createdBy === MONTHLY_SCHEDULER
              && Array.isArray(horses) && horses.length > 0 && horses.every((h: Row) => gone.has(`horses/${h.id}`));
          }));
          // إسطبلي (D-140): فترة تبقى وفيها خيل تجريبي يُمسح الآن (شهر فيه سجل حقيقي): سجل خدماته ينتقل إلى لقطتها، فلا يتغير رقمها.
          const goneHorses = new Map(removing.filter(({ t }) => t.c === "horses").map(({ t }) => [t.id, normalizeRecord("horses", t.id, docsByKey.get(key(t))!)]));
          const leaving = new Set(derived.map((d) => d.ref.path)), periodFixes = periodDocs.flatMap((d) => {
            if (gone.has(`financialPeriods/${d.id}`) || leaving.has(d.ref.path)) return [];
            const basis = keepRemovedRecords(normalizeRecord("financialPeriods", d.id, d.data()).basis, goneHorses);
            return basis ? [{ ref: d.ref, row: storedRow("financialPeriods", { ...unpackStored("financialPeriods", d.data()), basis }) }] : [];
          });
          // إسطبلي (س5): نسخة الزائر من خدمة تجريبية (visitorServices) تُمسح معها، فلا يرى الزائر خدمة لم تعد موجودة.
          const copies = direct.filter(({ t }) => t.c === "services" && !originals.has(key(t))).map(({ t }) => db.doc(`${base}/${VISITOR_SERVICES}/${t.id}`));
          ensure(direct.length + derived.length + periodFixes.length + slotDocs.length + copies.length + 3 <= 350, "البيانات التجريبية أكبر من حد العملية الواحدة");
          for (const d of derived) tx.delete(d.ref);
          for (const { ref, row } of periodFixes) tx.set(ref, row);
          for (const ref of copies) tx.delete(ref);
          for (const { t, ref } of direct) {
            const original = originals.get(key(t));
            if (original) tx.set(ref, original); else tx.delete(ref);
          }
          slotDocs.forEach((d) => {
            if (!d.exists) return;
            const counts = { ...(d.data()!.counts || {}) };
            for (const [time, n] of Object.entries(slotFixes.get(d.id) || {})) counts[time] = Math.max(0, Number(counts[time] || 0) - n);
            tx.update(d.ref, { counts });
          });
          const cleanupMeals = [...removedMeals];
          tx.set(stateRef, { active: false, generation: Number(record.generation || 0), ...(record.nameGroup!==undefined ? {nameGroup:record.nameGroup} : {}), created: [], edited: [], clearedAt: new Date().toISOString(), keptAfterClear: kept.size, cleanupMeals, removed:direct.length + derived.length });
          if (settings.exists) {
            if (record.flagAbsent === true) tx.update(settingsRef, { sampleData: FieldValue.delete() });
            else tx.set(settingsRef, { sampleData: false }, { merge: true });
          }
          const revision = "clear-"+String(record.generation || 0);
          tx.set(db.doc(base+"/operationUpdates/ledger"), {revision,incomeRevision:revision,costsRevision:revision});
          const removed = direct.length + derived.length;
          return cleanupMeals.length ? {cleanup:true,removed,kept:kept.size} as const : {ok:true,active:false,removed,kept:kept.size};
        });
        if ("pending" in result && action==="fill") {
          continuation=result.generation;
          continue;
        }
        if (!("cleanup" in result)) return result;
        cleared = {ok:true,active:false,removed:result.removed!,kept:result.kept!};
      }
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
export function editedSampleKeys(record: Record<string, any> | undefined, requestId: string, changed: string[], action?: string): string[] {
  if (!record?.active || requestId.startsWith(SAMPLE_PREFIX) || (action !== undefined && MAINTENANCE_ACTIONS.has(action))) return [];
  const tracked = new Set(((record.created || []) as Tracked[]).map(key)), already = new Set<string>(record.edited || []);
  return [...new Set(changed.filter((k) => tracked.has(k) && !already.has(k)))];
}
