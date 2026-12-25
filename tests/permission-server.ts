// إسطبلي (T-126): خادم كامل في الذاكرة لاختبارات الصلاحيات: وظائف functions/src/index.ts نفسها (operate، stableInvites، stablePage، manageMember…)
// فوق قاعدة بيانات وهمية تفرض ما يفرضه Firestore: القراءة قبل الكتابة في المعاملة، والإنشاء لا يستبدل، والفشل لا يكتب شيئًا.
import assert from "node:assert/strict";
import { getAuth } from "firebase-admin/auth";
import { getFirestore, FieldValue } from "firebase-admin/firestore";
import { emptyState, collections, type Role, type State } from "../functions/src/domain";
import { storageCollection, normalizeRecord } from "../functions/src/records";

type Data = Record<string, any>;
type Mock = { mock: { method: (object: any, name: string, fn: (...args: any[]) => any) => unknown } };
export const SID = "stable_alpha", OTHER = "stable_bravo";
/** الفئات الست كما في docs/PERMISSIONS.md، والزيادة: موظف ثانٍ. */
export const PEOPLE: Record<string, { role: Role; primary?: boolean; ownerRecordId?: string; name: string }> = {
  primary: { role: "admin", primary: true, name: "أمجد المالك" }, deputy: { role: "admin", name: "نائب الإسطبل" }, employee: { role: "employee", name: "سالم الموظف" },
  owner: { role: "owner", ownerRecordId: "o1", name: "فهد" }, viewer: { role: "viewer", ownerRecordId: "o1", name: "وكيل فهد" }, visitor: { role: "visitor", name: "زائر" },
  employee2: { role: "employee", name: "موظف ثانٍ" },
};
export const ROLES6 = ["primary", "deputy", "employee", "owner", "viewer", "visitor"] as const;

export async function permissionServer(t: Mock) {
  process.env.GCLOUD_PROJECT = "demo-stables";
  process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: "demo-stables" });
  process.env.PLATFORM_ADMIN_EMAILS = "chief@example.test";
  const api = await import("../functions/src/index");
  /** مسارات ما قُرئ داخل المعاملات، بالترتيب (tests/layers.test.ts وswitches-review.test.ts). */
  const reads: string[] = [];
  const rows = new Map<string, Data>(), db = getFirestore();
  const plain = (v: any): any => v && typeof v.toDate === "function" ? v.toDate().toISOString() : Buffer.isBuffer(v) ? v : Array.isArray(v) ? v.map(plain)
    : v && typeof v === "object" && Object.getPrototypeOf(v) === Object.prototype ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, plain(x)])) : v;
  const snap = (path: string) => ({ id: path.split("/").at(-1)!, ref: doc(path), exists: rows.has(path), data: () => rows.get(path), get: (key: string) => rows.get(path)?.[key] });
  const doc = (path: string): any => ({ path, id: path.split("/").at(-1), get: async () => snap(path), collection: (key: string) => collection(path + "/" + key),
    set: async (v: Data) => void rows.set(path, v), delete: async () => void rows.delete(path) });
  const query = (base: string, filters: [string, string, any][] = []): any => ({ base, filters,
    where: (f: string, op: string, v: any) => query(base, [...filters, [f, op, v]]), limit: () => query(base, filters), orderBy: () => query(base, filters), select: () => query(base, filters),
    startAfter: () => query(base, filters), get: async () => list(base, filters), count: () => ({ get: async () => ({ data: () => ({ count: list(base, filters).size }) }) }) });
  const list = (base: string, filters: [string, string, any][]) => {
    const docs = [...rows.keys()].filter((p) => p.slice(0, p.lastIndexOf("/")) === base && filters.every(([f, op, v]) => {
      const x = rows.get(p)?.[f];
      return op === "==" ? x === v : op === "in" ? v.includes(x) : op === "!=" ? x !== v : op === ">=" ? x >= v : op === "<=" ? x <= v : assert.fail(op);
    })).map(snap);
    return { docs, size: docs.length, empty: !docs.length };
  };
  let serial = 0;
  const collection = (base: string): any => ({ ...query(base), doc: (id: string) => doc(base + "/" + id), add: async (v: Data) => void rows.set(`${base}/auto_${++serial}`, v) });
  const merged = (path: string, v: Data) => {
    const next = { ...rows.get(path), ...v };
    for (const [k, x] of Object.entries(v)) if (x instanceof FieldValue) { if (x.isEqual(FieldValue.delete())) delete next[k]; else next[k] = rows.get(path)?.[k]; }
    return next;
  };
  t.mock.method(db, "doc", doc);
  t.mock.method(db, "collection", collection);
  t.mock.method(db, "runTransaction", async (fn: any) => {
    const writes: (() => void)[] = [], created = new Set<string>();
    const result = await fn({
      get: async (r: any) => { assert.equal(writes.length, 0, "القراءة قبل الكتابة في المعاملة"); reads.push(r.path || r.base); return r.path ? snap(r.path) : list(r.base, r.filters); },
      set: (r: any, v: Data, o?: Data) => void writes.push(() => rows.set(r.path, o?.merge ? merged(r.path, v) : v)),
      create: (r: any, v: Data) => { assert.ok(!rows.has(r.path) && !created.has(r.path), "الوثيقة موجودة: " + r.path); created.add(r.path); writes.push(() => rows.set(r.path, v)); },
      update: (r: any, v: Data) => { assert.ok(rows.has(r.path), "تحديث وثيقة غير موجودة: " + r.path); writes.push(() => rows.set(r.path, merged(r.path, v))); },
      delete: (r: any) => void writes.push(() => rows.delete(r.path)),
    });
    writes.forEach((write) => write());
    return result;
  });
  const uidOf = (who: string) => who, emailOf = (who: string) => who + "@example.test";
  t.mock.method(getAuth(), "getUser", async (uid: string) => ({ uid, email: emailOf(uid), displayName: PEOPLE[uid]?.name || uid, emailVerified: true, providerData: [{ providerId: "google.com" }] }));
  const auth = (who: string) => ({ uid: uidOf(who), token: { auth_time: Math.floor(Date.now() / 1000), email: emailOf(who), email_verified: true, firebase: { sign_in_provider: "google.com" } } });
  const memberRow = (who: string) => { const p = PEOPLE[who]; return { uid: who, email: emailOf(who), displayName: p.name, phoneNumber: "", role: p.role, disabled: false, membershipApproved: true,
    ...(p.primary ? { primary: true } : {}), ...(p.ownerRecordId ? { ownerRecordId: p.ownerRecordId } : {}), createdAt: "2026-11-01T09:00:00.000Z" }; };
  /** يبدأ من حالة: إسطبل باسمه وأعضائه، وإسطبل آخر فيه مالك آخر. */
  const load = (state: State) => {
    rows.clear();
    for (const [sid, name] of [[SID, "إسطبل ألفا"], [OTHER, "إسطبل برافو"]]) rows.set(`stables/${sid}`, { name, city: "الرياض", district: "", status: "active", createdAt: "2026-11-01" });
    rows.set(`stables/${OTHER}/users/stranger`, { ...memberRow("primary"), uid: "stranger", email: emailOf("stranger") });
    for (const who of Object.keys(PEOPLE)) rows.set(`stables/${SID}/users/${who}`, memberRow(who));
    for (const name of collections) if (name !== "users") for (const { id, ...row } of structuredClone(state[name])) rows.set(`stables/${SID}/${storageCollection(name)}/${id}`, row);
  };
  /** الحالة المحفوظة كما يقرؤها الخادم. */
  const read = (): State => {
    const s = emptyState();
    for (const name of collections) s[name] = list(`stables/${SID}/${storageCollection(name)}`, []).docs.map((d) => normalizeRecord(name, d.id, d.data()!));
    return s;
  };
  let n = 0;
  const operate = (who: string, action: string, data: Data = {}, id?: string, at = "2026-12-10T09:00:00.000Z", requestId = `perm_${++n}_req`) =>
    api.operateRequest({ auth: auth(who), data: { stableId: SID, action, id, data, requestId } } as any, at);
  const call = (who: string, fn: "stableInvites" | "inviteAccept" | "stableImage" | "stablePage" | "stableTerms" | "manageMember" | "platformAdmin" | "sendManagementMessage" | "createStable" | "appFeedback" | "sampleData" | "ensureProfile" | "memberSwitches" | "reportProblem", data: Data = {}) =>
    (api[fn] as any).run({ auth: auth(who), data: { stableId: SID, ...data } });
  const dump = () => JSON.stringify([...rows].map(([k, v]) => [k, plain(v)]).sort());
  const alerts = (who: string, sid = SID) => list(`stables/${sid}/users/${who}/staffAlerts`, []).docs.map((d) => ({ id: d.id, ...d.data()! }) as Data);
  return { rows, reads, load, read, operate, call, dump, alerts, api };
}
/** PNG صغير صالح (ترويسة PNG)، لصور الإسطبل. */
export const png = (mark = 0) => "data:image/png;base64," + Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, mark]).toString("base64");
