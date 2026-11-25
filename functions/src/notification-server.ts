import { createHash } from "node:crypto";
import {
  FieldPath,
  Timestamp,
  type Firestore,
  type QueryDocumentSnapshot,
  type Transaction,
} from "firebase-admin/firestore";
import { HttpsError, onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import {
  onDocumentCreated,
  onDocumentWritten,
} from "firebase-functions/v2/firestore";
import { emptyState, ensure, type State, type Collection } from "./domain";
import { normalizeRecord, storageCollection } from "./records";
import { consumeScheduledFeeding } from "./feeding-stock";
import { previousFeedingDay } from "./feeding";
import {
  collectionDueAlerts,
  stockAlert,
  eligibleStaff,
  eligibleAlertRecipient,
  allowedAlertKinds,
  deliveryDecision,
  pushCopy,
  riyadhClock,
  type StaffAlert,
} from "./alerts";
import { resolveAccess } from "./access";
import { stableIdOf, stablePath, memberPath } from "./stables";
import { messageRecipient, validateManagementMessage } from "./management-message";
import { sessionExpiresAt } from "./session-policy";

const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex").slice(0, 40);
/** عدد الإسطبلات في كل صفحة من صفحات المهام المجدولة. */
export const STABLE_PAGE = 50;
export function notificationFunctions(
  db: Firestore,
  databaseId: string,
  options: { region: string; maxInstances: number },
  verify: (request: any) => Promise<any>,
) {
  // إسطبلي: كل الدوال التالية تعمل داخل إسطبل واحد (base = stables/{stableId}) ولا تقرأ ولا تكتب خارجه.
  async function readState(tx: Transaction, base: string, names: Collection[]) {
    const state = emptyState();
    for (const name of names) {
      const snap = await tx.get(
        db.collection(`${base}/${storageCollection(name)}`).limit(4001),
      );
      ensure(snap.size <= 4000, "يلزم ترقية حجم السجلات قبل المزامنة");
      state[name] = snap.docs.map((d) => normalizeRecord(name, d.id, d.data()));
    }
    return state;
  }
  function saveChanges(
    tx: Transaction,
    base: string,
    before: State,
    after: State,
    names: Collection[],
  ) {
    let count = 0;
    for (const name of names) {
      const old = new Map(before[name].map((x) => [x.id, JSON.stringify(x)]));
      for (const row of after[name])
        if (old.get(row.id) !== JSON.stringify(row)) {
          count++;
          const { id, ...data } = row;
          for (const k of ["createdAt", "updatedAt"])
            if (typeof data[k] === "string")
              data[k] = Timestamp.fromDate(new Date(data[k]));
          tx.set(db.doc(`${base}/${storageCollection(name)}/${id}`), data);
        }
    }
    ensure(count <= 450, "حجم المزامنة يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية");
  }
  function createAlerts(
    tx: Transaction,
    base: string,
    alerts: StaffAlert[],
    users: State["users"],
    now: string,
  ) {
    // Event IDs are deterministic, and the event marker is written atomically with all recipient alerts.
    for (const alert of alerts)
      for (const u of users.filter((user) => eligibleAlertRecipient(alert, user))) {
        const id = digest(alert.key);
        tx.create(db.doc(`${base}/users/${u.id}/staffAlerts/${id}`), {
          ...alert,
          userId: u.id,
          read: false,
          createdAt: now,
          deliveryState: "pending",
        });
      }
  }
  /**
   * يمر على كل الإسطبلات صفحةً صفحة، ولكل إسطبل معاملته. فشل إسطبل لا يوقف الباقين:
   * يُسجَّل، ثم تفشل المهمة في آخرها فقط كي تعيد الجدولة المحاولة (الإسطبلات الناجحة لا تتكرر حركتها).
   */
  async function eachStable(task: string, work: (stableId: string) => Promise<void>) {
    const failed: string[] = [];
    let last: QueryDocumentSnapshot | undefined;
    for (;;) {
      let query = db.collection("stables").orderBy(FieldPath.documentId()).limit(STABLE_PAGE);
      if (last) query = query.startAfter(last);
      const page = await query.get();
      for (const stable of page.docs) {
        try {
          await work(stable.id);
        } catch (e) {
          failed.push(stable.id);
          console.error(`${task}: stable ${stable.id} failed:`, e instanceof Error ? e.message : e);
        }
      }
      if (page.size < STABLE_PAGE) break;
      last = page.docs[page.docs.length - 1];
    }
    if (failed.length) throw new Error(`${task}: تعذرت معالجة ${failed.length} إسطبل`);
  }
  async function evaluateInventory(stableId: string, mealId?: string) {
    const now = new Date().toISOString(),
      base = stablePath(stableId);
    await db.runTransaction(async (tx) => {
      const state = await readState(tx, base, ["mealTypes", "users"]);
      const meals = state.mealTypes.filter((m) => !mealId || m.id === mealId);
      const old = await Promise.all(
        meals.map((m) => tx.get(db.doc(`${base}/stockAlertState/${m.id}`))),
      );
      const events: StaffAlert[] = [];
      for (let i = 0; i < meals.length; i++) {
        const next = stockAlert(
          meals[i],
          old[i].exists ? (old[i].data() as any) : undefined,
        );
        if (JSON.stringify(old[i].data()) !== JSON.stringify(next.state))
          tx.set(old[i].ref, next.state);
        if (next.alert) events.push(next.alert);
      }
      ensure(
        events.length * state.users.filter(eligibleStaff).length +
          meals.length <=
          450,
        "حجم تنبيهات المخزون يحتاج تقسيمًا",
      );
      createAlerts(tx, base, events, state.users, now);
    });
  }
  async function sweepFeeding(stableId: string) {
    const now = new Date().toISOString(),
      today = riyadhClock(now).day,
      base = stablePath(stableId);
    await db.runTransaction(async (tx) => {
      const before = await readState(tx, base, [
        "horses",
        "mealTypes",
        "inventoryTransactions",
      ]);
      const after = consumeScheduledFeeding(
        before,
        previousFeedingDay(today),
        now,
      );
      saveChanges(tx, base, before, after, ["mealTypes", "inventoryTransactions"]);
    });
  }
  // رسالة من المدير الأساسي للإسطبل تصل إلى صندوق إشعارات أعضاء إسطبله المختارين داخل التطبيق.
  // (منقولة من الأثيل كما هي؛ أُزيل منها الإرسال الفوري لأجهزة أندرويد فقط.)
  // إسطبلي: أخطاء التحقق تصل للمدير بنصها العربي (كانت تظهر «INTERNAL») كما في operate و manageMember.
  const sendManagementMessage = onCall({ ...options, invoker: "public" }, async (request) => {
    try {
      return await sendManagement(request);
    } catch (e) {
      if (e instanceof HttpsError) throw e;
      throw new HttpsError("failed-precondition", e instanceof Error ? e.message : "تعذر إرسال الرسالة");
    }
  });
  async function sendManagement(request: any) {
    const { identity } = await verify(request),
      stableId = stableIdOf(request.data),
      base = stablePath(stableId),
      senderId = request.auth!.uid,
      senderRef = db.doc(memberPath(stableId, senderId)),
      membership = await senderRef.get();
    // إسطبلي: العضوية في الإسطبل المطلوب أولاً (نفس الرفض لغير العضو وللإسطبل غير الموجود)، ثم صفة المدير الأساسي فيه.
    resolveAccess(identity, membership.exists ? membership.data() : undefined);
    const input = validateManagementMessage(request.data, membership.data()),
      now = new Date().toISOString(),
      eventId = digest(`management_${senderId}_${input.requestId}`),
      eventRef = db.doc(`${base}/staffAlertEvents/${eventId}`);
    return db.runTransaction(async (tx) => {
      const [sender, existing, ...recipients] = await Promise.all([
        tx.get(senderRef),
        tx.get(eventRef),
        ...input.recipientIds.map((id) => tx.get(db.doc(memberPath(stableId, id)))),
      ]);
      resolveAccess(identity, sender.exists ? sender.data() : undefined);
      validateManagementMessage(request.data, sender.data());
      if (existing.exists)
        return {
          ok: true,
          recipients: Number(existing.data()?.recipientCount || 0),
          duplicate: true,
        };
      recipients.forEach((recipient) => {
        const user = { ...recipient.data(), id: recipient.id } as any;
        ensure(
          recipient.exists && messageRecipient(user),
          "أحد المستلمين غير نشط أو غير معتمد",
        );
      });
      tx.create(eventRef, {
        kind: "management_message",
        senderId,
        recipientIds: input.recipientIds,
        recipientCount: recipients.length,
        body: input.body,
        createdAt: now,
      });
      recipients.forEach((recipient) =>
        tx.create(db.doc(`${base}/users/${recipient.id}/staffAlerts/${eventId}`), {
          key: `management_${senderId}_${input.requestId}`,
          kind: "management_message",
          title: "رسالة من إدارة الإسطبل",
          body: input.body,
          page: "notifications",
          senderId,
          userId: recipient.id,
          read: false,
          createdAt: now,
          deliveryState: "pending",
        }),
      );
      return { ok: true, recipients: recipients.length, duplicate: false };
    });
  }
  const synchronizeFeeding = onSchedule(
    {
      ...options,
      schedule: "5 * * * *",
      timeZone: "Asia/Riyadh",
      retryCount: 3,
    },
    async () => {
      await eachStable("synchronizeFeeding", async (stableId) => {
        await sweepFeeding(stableId);
        await evaluateInventory(stableId);
      });
    },
  );
  const remindCollections = onSchedule(
    {
      ...options,
      schedule: "0 21 * * *",
      timeZone: "Asia/Riyadh",
      retryCount: 3,
    },
    async () => {
      const now = new Date().toISOString(),
        clock = riyadhClock(now);
      if (clock.hour < 21) return;
      await eachStable("remindCollections", (stableId) => db.runTransaction(async (tx) => {
        const base = stablePath(stableId);
        const state = await readState(tx, base, [
          "horses",
          "expenses",
          "income",
          "users",
        ]);
        const planned = collectionDueAlerts(state, clock.day);
        const markers = await Promise.all(
          planned.map((a) =>
            tx.get(db.doc(`${base}/staffAlertEvents/${digest(a.key)}`)),
          ),
        );
        const fresh = planned.filter((_, i) => !markers[i].exists);
        ensure(
          fresh.length * (state.users.filter(eligibleStaff).length + 1) <= 450,
          "حجم تنبيهات التحصيل يحتاج تقسيمًا",
        );
        fresh.forEach((a) =>
          tx.create(db.doc(`${base}/staffAlertEvents/${digest(a.key)}`), {
            createdAt: now,
            key: a.key,
          }),
        );
        createAlerts(tx, base, fresh, state.users, now);
      }));
    },
  );
  const inventoryAlert = onDocumentWritten(
    { ...options, database: databaseId, document: "stables/{stableId}/mealTypes/{mealId}" },
    async (event) => {
      if (event.data?.after.exists)
        await evaluateInventory(event.params.stableId, event.params.mealId);
    },
  );
  return { sendManagementMessage, synchronizeFeeding, remindCollections, inventoryAlert };
}
