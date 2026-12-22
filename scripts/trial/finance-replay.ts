import { marketingJournal } from "../marketing-journal";
// معالج operate الحقيقي بمعاملة Firestore وهوية Auth على المحاكي فقط.
import { createRequire } from "node:module";
import { getAuth } from "firebase/auth";
import { collection, getDocsFromServer, query, where } from "firebase/firestore";
import { ports, PROJECT, type Client } from "../emulator-client";
import { collections, emptyState, type State } from "../../functions/src/domain";
import { businessDay } from "../../functions/src/dates";
import { normalizeRecord, storageCollection } from "../../functions/src/records";
import { FinanceBook } from "../../tests/sim/finance-book";
import { journal } from "../../tests/sim/finance-events";
import { calendar, command, Reconciliation } from "../../tests/sim/finance-reconcile";
function historicalHandler() {
  if (PROJECT !== "demo-stables")
    throw Error("التجربة للمحاكي المحلي فقط");
  for (const [key, value] of Object.entries({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:" + ports.firestore.port,
    FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:" + ports.auth.port, GCLOUD_PROJECT: PROJECT })) {
    if (process.env[key] && process.env[key] !== value)
      throw Error("إعداد المحاكي مختلف: " + key);
    process.env[key] = value;
  }
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: PROJECT });
  return createRequire(import.meta.url)("../../functions/lib/index.js").operateRequest;
}
export async function readLedger(c: Client) {
  const s = emptyState();
  for (const name of collections) {
    const docs = await getDocsFromServer(collection(c.db, c.path(storageCollection(name))));
    s[name] = docs.docs.map(d => normalizeRecord(name, d.id, d.data()));
  }
  return s;
}
export async function replay(first: string, through: string, seed: number, manager: Client, owner: Client, rayyan = false, months = 3, employee?: Client, deputy?: Client, marketing = false) {
  const execute = historicalHandler(), cutoff = new Date().toISOString();
  let state = await readLedger(manager);
  const origin = state.activities.find(a => a.id === "seed-owner-khalid");
  if (origin) first = businessDay(origin.createdAt).slice(0, 7);
  else if (state.horses.length || state.income.length || state.expenses.length || state.financialPeriods.length)
    throw Error("توجد حسابات سابقة في الإسطبل؛ يلزم إسطبل عرض فارغ لتجهيز السجل المالي التجريبي");
  const events = (marketing ? marketingJournal(first,owner.uid,rayyan) : journal(first, seed, owner.uid, rayyan, months)).filter(e => e.at <= cutoff);
  const book = new FinanceBook(first), audit = new Reconciliation(manager.stableId, book);
  const auth = async (c: Client) => {
    const user = getAuth(c.db.app).currentUser!;
    return { uid: user.uid, token: (await user.getIdTokenResult()).claims };
  };
  const actors = { manager: await auth(manager), owner: await auth(owner) };
  // عند استئناف التجهيز تُستعاد نسخة اليوم محلياً من الأحداث، ولا يعاد إرسال طلب سبق حفظه.
  // المطابقة اليومية من الخادم تتطلب إسطبلاً جديداً. يُفحص الوضع النهائي أيضاً بعد الاستئناف.
  const already = new Set(state.activities.map(a => a.id));
  const existing = events.filter(e => already.has(e.requestId));
  const last = existing.at(-1);
  if (last && events.slice(0, events.indexOf(last)).some(e => !already.has(e.requestId)))
    throw Error("سجل تجهيز متقطع؛ راجع بيانات العرض");
  async function verifyReaders(day: string, event: string) {
    if (deputy)
      audit.verify(await readLedger(deputy), day, "قراءة النائب · " + event);
    const own = emptyState();
    for (const name of ["horses", "income"] as const) {
      const docs = await getDocsFromServer(query(collection(owner.db, owner.path(storageCollection(name))), where("ownerId", "==", owner.uid)));
      own[name] = docs.docs.map(d => normalizeRecord(name, d.id, d.data()));
    }
    audit.verifyAccounts(own, day, event, owner.uid);
    if (employee) {
      const ledger = await employee.call("ensureProfile", { view: "employeeLedger" });
      const staff = emptyState();
      Object.assign(staff, ledger);
      const horses = await getDocsFromServer(collection(employee.db, employee.path("horses")));
      staff.horses = horses.docs.map(d => normalizeRecord("horses", d.id, d.data()));
      audit.verifyAccounts(staff, day, event);
    }
  }
  for (const day of calendar(first, through)) {
    if (day.endsWith("-01") && (!last || day > last.day))
      audit.checkOpening(state, day);
    for (const entry of events.filter(e => e.day === day)) {
      if (!already.has(entry.requestId)) {
        const c = command(state, entry);
        try {
          await execute({ auth: entry.by ? actors.owner : actors.manager, data: { ...c, stableId: manager.stableId } }, entry.at);
        }
        catch (error) {
          throw Error(manager.stableId + " · " + day + " · " + entry.requestId + " · " + error);
        }
        state = await readLedger(manager);
      }
      book.post(entry);
      if (entry === last) {
        audit.verify(state, day, "آخر حركة محفوظة · "+entry.requestId);
        if (audit.failures.size) throw Error([...audit.failures.values()].join("\n"));
      }
      if (!already.has(entry.requestId)) {
        audit.verify(state, day, entry.requestId);
        await verifyReaders(day, entry.requestId);
      }
    }
    if (!last || day >= last.day) {
      // أخذ قراءة يومية مستقلة، حتى الأيام التي لم تسجّل فيها حركة.
      state = await readLedger(manager);
      audit.verify(state, day, "نهاية اليوم");
      await verifyReaders(day, "نهاية اليوم");
    }
  }
  if (audit.failures.size)
    throw Error([...audit.failures.values()].join("\n"));
  return { state, checks: audit.checks };
}
