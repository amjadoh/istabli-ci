// إسطبلي (D-130، T-129): قراءة المفاتيح مع كل أمر، وحفظ تغييرها. الحساب نفسه في switches.ts.
import { Timestamp, type Firestore, type Transaction } from "firebase-admin/firestore";
import { onCall } from "firebase-functions/v2/https";
import { HttpsError } from "./localized-error";
import { ensure } from "./domain";
import { activeMember, resolveAccess, type AccountIdentity } from "./access";
import { memberPath, stableIdOf, stablePath } from "./stables";
import { safeName } from "./layer-text";
import { STOPPED_PLATFORM, SWITCH_GROUPS, SWITCH_KEYS, can, memberOpeners, memberSwitches, switchCell, switchGroup, switchOn, switchOwner, why, withChanges, type SwitchChange, type SwitchDoc, type SwitchGroup, type SwitchKey, type SwitchValues } from "./switches";

export const PLATFORM_SWITCHES = "platformPublic/switches";
export const switchesPath = (stableId: string) => `${stablePath(stableId)}/switches/main`;
export const SWITCHES_MANAGERS = "التحكم بالأعضاء لمالك الإسطبل ونائبه فقط";
export const SWITCHES_CHANGED = "تغيّرت المفاتيح من جهاز آخر؛ راجعها ثم احفظ";
export const SWITCH_NOT_YOURS = "هذا المفتاح لا يتغيّر من حسابك";
export const SWITCH_NOT_HELD = "لا يمكنك تغيير مفتاح متوقف عن حسابك";
export const SWITCH_INVALID = "المفتاح المطلوب غير معروف";
const REQUEST_ID = /^[a-zA-Z0-9_-]{6,100}$/;
type Row = Record<string, any>;
export const SWITCHES_STABLES = "تغيّر عدد الإسطبلات بعد فتح هذه الشاشة. راجع التنبيه، ثم أوقف المفتاح.";
const saved = (data: Row | undefined): Required<SwitchDoc> => ({ version: Number(data?.version) || 0, values: (data?.values || {}) as SwitchValues });
const read = async (tx: Transaction, db: Firestore, path: string) => { const snap = await tx.get(db.doc(path)); return saved(snap.exists ? snap.data() : undefined); };

/** المفاتيح داخل معاملة الأمر نفسه: وثيقتان، والغائبة = الافتراضي. تُستدعى قبل أي كتابة. */
export async function loadSwitches(tx: Transaction, db: Firestore, stableId: string, member: Row | undefined) {
  const general = await read(tx, db, PLATFORM_SWITCHES), stable = await read(tx, db, switchesPath(stableId));
  const who = { role: String(member?.role || ""), primary: member?.primary };
  return { general, stable, on: memberSwitches(who, general, stable), openers: memberOpeners(who, general, stable) };
}
/** عضو يريد أمرًا خارج operate. المتوقف افتراضيًا يُرفض برسالته المعتادة، والذي أوقفه أحد برسالة الإيقاف. */
export async function ensureSwitch(tx: Transaction, db: Firestore, stableId: string, member: Row, key: SwitchKey, message: string) {
  const { on, openers } = await loadSwitches(tx, db, stableId, member), me = { role: String(member.role), primary: member.primary, switches: on, switchOpeners: openers };
  ensure(can(me, key), why(me, key, message));
}
/** من له صندوق البلاغات الآن (P-070): إدارة الإسطبل، وموظف فُتح له «إرسال الإشعارات والرد على البلاغات». لهم وحدهم تنبيه البلاغ. تُقرأ قبل أي كتابة. */
export async function inboxMembers(tx: Transaction, db: Firestore, stableId: string) {
  const users = db.collection(`${stablePath(stableId)}/users`), team = (await Promise.all(["admin", "employee"].map((role) => tx.get(users.where("role", "==", role))))).flatMap((group) => group.docs);
  const { general, stable } = await loadSwitches(tx, db, stableId, undefined);
  return team.filter((m) => activeMember(m.data()) && switchOn("messages", switchGroup(m.data() as { role: string }), general, stable));
}
/** «إنشاء إسطبل خاص به» (P-075): حساب بلا عضوية يتبع مالك الإسطبل، ومن له أكثر من عضوية تكفيه واحدة مفتوحة. */
export async function ensureStableCreate(tx: Transaction, db: Firestore, uid: string) {
  const general = await read(tx, db, PLATFORM_SWITCHES);
  const mine = (await tx.get(db.collection(`users/${uid}/memberships`).where("disabled", "==", false).limit(20))).docs.map((d) => switchGroup(d.data() as { role: string }));
  ensure((mine.length ? mine : (["primary"] as SwitchGroup[])).some((group) => switchOn("stableCreate", group, general)), STOPPED_PLATFORM);
}
export function readChanges(raw: unknown): SwitchChange[] {
  ensure(Array.isArray(raw) && raw.length > 0 && raw.length <= 200, SWITCH_INVALID);
  const seen = new Set<string>();
  return (raw as any[]).map((x) => {
    const id = `${x?.group}.${x?.key}`;
    ensure((SWITCH_GROUPS as readonly string[]).includes(String(x?.group)) && (SWITCH_KEYS as readonly string[]).includes(String(x?.key)) && typeof x?.on === "boolean" && !seen.has(id), SWITCH_INVALID);
    seen.add(id);
    return { group: x.group as SwitchGroup, key: x.key as SwitchKey, on: x.on as boolean };
  });
}
/** سطر السجل: تغيير واحد باسمه، أو «رجوع/أكثر من بند» بعدده. */
const logRow = (changes: readonly SwitchChange[], by: string, at: string) => changes.length === 1
  ? { at, by, group: changes[0].group, key: changes[0].key, on: changes[0].on, count: 1 } : { at, by, group: "", key: "", on: null, count: changes.length };

export function memberSwitchFunctions(db: Firestore, options: Record<string, any>, verify: (request: any) => Promise<{ identity: AccountIdentity }>) {
  /** مالك الإسطبل ونائبه: save (changes, expectedVersion, requestId). القراءة من الوثيقتين مباشرة، والعام من platformAdmin. */
  const save = onCall(options, async (request) => {
    const { identity } = await verify(request);
    const stableId = stableIdOf(request.data), uid = request.auth!.uid, { action, requestId, expectedVersion } = request.data ?? {};
    if (action !== "save") throw new HttpsError("invalid-argument", "عملية غير معروفة");
    if (typeof requestId !== "string" || !REQUEST_ID.test(requestId)) throw new HttpsError("invalid-argument", "معرف الطلب غير صحيح");
    try {
      return await db.runTransaction(async (tx) => {
        const me = await tx.get(db.doc(memberPath(stableId, uid)));
        resolveAccess(identity, me.exists ? me.data() : undefined);
        const caller = me.data()!, mine = switchGroup(caller as { role: string });
        ensure(caller.role === "admin", SWITCHES_MANAGERS);
        const { stable, on, openers } = await loadSwitches(tx, db, stableId, caller);
        // إسطبلي (D-143): الشاشة داخل «الأعضاء». من توقفت عنه «إدارة الأعضاء والموظفين» لا يغيّر مفتاحًا، ولو نادى الخادم مباشرة.
        ensure(on.membersManage, why({ role: String(caller.role), primary: caller.primary, switches: on, switchOpeners: openers }, "membersManage", SWITCHES_MANAGERS));
        const log = await tx.get(db.doc(`${stablePath(stableId)}/switchLog/${requestId}`));
        if (log.exists) return { ok: true, version: stable.version, values: stable.values };
        ensure(Number(expectedVersion) === stable.version, SWITCHES_CHANGED);
        // مالك الإسطبل يتحكم في النائب ومن تحته، والنائب في الموظف ومالك الخيل ووكيله. وما أحد يغيّر ما لا يملكه هو الآن.
        const under: SwitchGroup[] = mine === "primary" ? ["deputy", "employee", "owner", "viewer"] : ["employee", "owner", "viewer"];
        const changes = readChanges(request.data?.changes);
        for (const c of changes) {
          ensure(under.includes(c.group) && switchOwner(c.key, c.group) === "stable", SWITCH_NOT_YOURS);
          ensure(!switchCell(c.key, mine) || on[c.key], SWITCH_NOT_HELD);
        }
        const values = withChanges(stable.values, changes), version = stable.version + 1, at = new Date().toISOString(), name = safeName(caller.displayName, "عضو");
        tx.set(db.doc(switchesPath(stableId)), { version, values, updatedAt: at });
        tx.create(log.ref, { ...logRow(changes, name, at), byUid: uid });
        // «سجل العمليات» يقرؤه الموظف كذلك: اسم من غيّر وحده.
        tx.create(db.doc(`${stablePath(stableId)}/activities/switches_${requestId}`), { action: "switches.save", performedBy: uid, performedByName: name, createdAt: Timestamp.now() });
        return { ok: true, version, values };
      });
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "تعذر حفظ المفاتيح");
    }
  });
  return { memberSwitches: save };
}

/** أوامر مدير المنصة (من platformAdmin بعد فحص بريده). stables = عدد الإسطبلات لتنبيه الإيقاف العام. */
export function platformSwitches(db: Firestore, count: (query: FirebaseFirestore.Query) => Promise<number>) {
  const state = async (stableId?: string) => {
    const [general, stables, own] = await Promise.all([db.doc(PLATFORM_SWITCHES).get(), count(db.collection("stables")),
      stableId ? db.doc(switchesPath(stableId)).get() : Promise.resolve(undefined)]);
    return { ...saved(general.data()), stables, ...(own ? { stable: saved(own.data()).values } : {}) };
  };
  return {
    /** المفاتيح العامة، ومعها مفاتيح إسطبل يختاره للعرض بس. */
    async switches(data: any) { return state(data?.stableId === undefined ? undefined : stableIdOf(data)); },
    async switchesSave(data: any, uid: string) {
      const requestId = String(data?.requestId || "");
      if (!REQUEST_ID.test(requestId)) throw new HttpsError("invalid-argument", "معرف الطلب غير صحيح");
      const changes = readChanges(data?.changes);
      for (const c of changes) ensure(switchOwner(c.key, c.group) === "platform", SWITCH_NOT_YOURS);
      // D-130: لا إيقاف عام إلا بعدد الإسطبلات الذي رآه المدير في التنبيه.
      if (changes.some((c) => !c.on)) ensure(Number(data?.confirmedStables) === await count(db.collection("stables")), SWITCHES_STABLES);
      await db.runTransaction(async (tx) => {
        const general = await read(tx, db, PLATFORM_SWITCHES), log = await tx.get(db.doc(`platformSwitchLog/${requestId}`));
        if (log.exists) return;
        ensure(Number(data?.expectedVersion) === general.version, SWITCHES_CHANGED);
        const at = new Date().toISOString();
        // الوثيقة عامة القراءة: لا هوية فيها. من غيّر في سجل المنصة، للخادم وحده.
        tx.set(db.doc(PLATFORM_SWITCHES), { version: general.version + 1, values: withChanges(general.values, changes), updatedAt: at });
        tx.create(log.ref, { ...logRow(changes, "إدارة المنصة", at), byUid: uid });
      });
      return state();
    },
  };
}
