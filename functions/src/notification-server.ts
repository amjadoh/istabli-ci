import { migrateOwnerPeriods } from "./owner-transfer";
import { createHash, randomUUID } from "node:crypto";
import { ledgerMarker } from "./ledger-refresh";
import {
  FieldPath,
  FieldValue,
  Timestamp,
  type Firestore,
  type QueryDocumentSnapshot,
  type Transaction,
} from "firebase-admin/firestore";
import { HttpsError } from "./localized-error";
import { onCall } from "firebase-functions/v2/https";
import { onSchedule } from "firebase-functions/v2/scheduler";
import {
  onDocumentWritten,
} from "firebase-functions/v2/firestore";
import { needs } from "./operate-needs";
import { listedItem } from "./inventory";
import { applyCommand, collections, ensure, MONTHLY_SCHEDULER, reportIsInterim, type State, type Collection } from "./domain";
import { expiredReopened, reopenDeadline } from "./periods";
import { storageCollection } from "./records";
import { storedRow, withoutSamePhotos } from "./stored-pack";
import { readSynchronizationState } from "./synchronization-state";
import { refreshCareLogs } from "./care-log";
import { consumeScheduledFeeding, hasPendingFeeding } from "./feeding-stock";
import { refreshScheduledServices } from "./scheduled-period";
import { previousFeedingDay, refreshFeedItemLabels } from "./feeding";
import {
  collectionDueAlerts,
  overdueOwners,
  reopenedCloseAlerts,
  stockAlert,
  eligibleStaff,
  eligibleAlertRecipient,
  riyadhClock,
  type StaffAlert,
  alertTexts,
  storedAlertText,
} from "./alerts";
import { appointmentDue } from "./push-events";
import { queueAppointment, retentionExpiry } from "./push-server";
import { resolveAccess } from "./access";
import { stableIdOf, stablePath, memberPath } from "./stables";
import { messageRecipient, validateManagementMessage } from "./management-message";
import { ensureSwitch } from "./switches-server";
import { safeName } from "./layer-text";

const digest = (s: string) =>
  createHash("sha256").update(s).digest("hex").slice(0, 40);
/** عدد الإسطبلات في كل صفحة من صفحات المهام المجدولة. */
export const STABLE_PAGE = 50;
/** أقصى عدد لمعاملات مزامنة التغذية قبل إغلاق الشهر (سبعة أيام في كل معاملة: قرابة سنة). */
export const FEEDING_CATCH_UP_ROUNDS = 60;
export function notificationFunctions(
  db: Firestore,
  databaseId: string,
  options: { region: string; maxInstances: number },
  verify: (request: any) => Promise<any>,
) {
  // إسطبلي: كل الدوال التالية تعمل داخل إسطبل واحد (base = stables/{stableId}) ولا تقرأ ولا تكتب خارجه.
  const readState = readSynchronizationState.bind(null, db);
  function saveChanges(
    tx: Transaction,
    base: string,
    before: State,
    after: State,
    names: readonly Collection[],
  ) {
    let count = 0;
    const changed: string[] = [];
    for (const name of names) {
      const old = new Map(before[name].map((x) => [x.id, JSON.stringify(x)]));
      for (const row of after[name])
        if (old.get(row.id) !== JSON.stringify(row)) {
          count++; changed.push(`${name}/${row.id}`);
          const { id, ...data } = row;
          for (const k of ["createdAt", "updatedAt"])
            if (typeof data[k] === "string")
              data[k] = Timestamp.fromDate(new Date(data[k]));
          const ref = db.doc(`${base}/${storageCollection(name)}/${id}`), stored = storedRow(name, data), part = withoutSamePhotos(name, before[name].find((x) => x.id === id), stored);
          if (part) tx.update(ref, { ...part.fields, ...Object.fromEntries(part.removed.map((k) => [k, FieldValue.delete()])) });
          else tx.set(ref, stored);
        }
    }
    ensure(count <= 450, "حجم المزامنة يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية");
    // إسطبلي (D-141): إقفال شهر أو إعادة إقفاله من المهمة المجدولة يجدد كشف الموظف، كأوامر الأعضاء (index.ts): كان يبقى على أرقام ما قبل الإقفال.
    const marker = ledgerMarker(changed, randomUUID(), riyadhClock(new Date().toISOString()).day.slice(0, 7));
    if (marker) tx.set(db.doc(`${base}/operationUpdates/ledger`), marker, { merge: true });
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
        const {english,...original}=alert;
        // إسطبلي (الجولة ٢٩، D64): يُحفظ النصان، والقارئ يرى نص لغته الحالية.
        const localizedAlert={...original,...(english ? storedAlertText(alertTexts(original,english),u.language) : {})};
        const id = digest(alert.key);
        tx.create(db.doc(`${base}/users/${u.id}/staffAlerts/${id}`), {
          ...localizedAlert,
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
      const meals = state.mealTypes.filter((m) => listedItem(m) && (!mealId || m.id === mealId));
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
  /** يسجّل صرف التغذية المجدول حتى أمس، سبعة أيام على الأكثر في المعاملة. يعيد true إن بقي صرف لم يُسجَّل بعد. */
  async function sweepFeeding(stableId: string): Promise<boolean> {
    const now = new Date().toISOString(),
      today = riyadhClock(now).day,
      base = stablePath(stableId);
    return db.runTransaction(async (tx) => {
      const before = await readState(tx, base, [
        "horses",
        "mealTypes",
        "inventoryTransactions",
        "ownerPeriods",
      ]);
      const scheduled=before.horses.some(h=>h.services?.some((sub:{schedule?:unknown})=>sub.schedule));
      if(scheduled){
        const extra:Collection[]=["expenses","expensePayments","income","financialPeriods","settings","visitorAccounts"];
        const loaded=await readState(tx,base,extra);
        for(const name of extra)before[name]=loaded[name];
      }
      // إسطبلي (T-148): خيل حُفظ قبل «سجل العلاج والزيارات»: تُقرأ المصروفات مرة واحدة لكتابته، ثم لا تُقرأ لهذا الغرض بعدها.
      const careMissing = before.horses.some((h) => !Array.isArray(h.careLog));
      if (careMissing && !scheduled) before.expenses = (await readState(tx, base, ["expenses"])).expenses;
      const after = consumeScheduledFeeding(
        before,
        previousFeedingDay(today),
        now,
      );
      const updates:Collection[]=["mealTypes","inventoryTransactions"];
      if (scheduled && refreshScheduledServices(before, after, now)) {
        updates.push("horses", "expenses", "financialPeriods");
      }
      // إسطبلي (D-127): خيل حُفظ برنامجها قبل أن تُكتب أسماء الأصناف على وثيقتها. خمسون في المرة، فلا يتجاوز إسطبل كبير حد المعاملة.
      if (refreshFeedItemLabels(after.horses, after.mealTypes, 50) && !updates.includes("horses")) updates.push("horses");
      // إسطبلي (العطل 37، D-129 وD-131): خيل نُقل قبل حفظ يوم الاستلام على وثيقته: كان مالكه الجديد يرى موعدًا غير ما تراه الإدارة حتى أول عملية عليه.
      migrateOwnerPeriods(after);
      if (careMissing) refreshCareLogs(after, after.horses.filter((h) => !Array.isArray(h.careLog)), 50);
      for (const name of ["horses", "ownerPeriods"] as const) if (!updates.includes(name) && JSON.stringify(after[name]) !== JSON.stringify(before[name])) updates.push(name);
      saveChanges(tx,base,before,after,updates);
      return hasPendingFeeding(after, previousFeedingDay(today));
    });
  }
  /**
   * إسطبلي (الجولة ٢٩): إغلاق الشهر يُرفض إن تأخر الصرف المجدول لصنف أكثر من سبعة أيام (domain.ts، hasPendingFeeding)،
   * لأن كل معاملة تسجل سبعة أيام على الأكثر. فقبل معاملة الإغلاق نكرر المزامنة حتى يكتمل الصرف حتى أمس.
   * الحد الأعلى للتكرار يمنع حلقة بلا نهاية إن تعذر التقدم؛ حينها يُرفض الإغلاق برسالته المعتادة وتعيده الجدولة.
   */
  async function catchUpFeeding(stableId: string, rounds = FEEDING_CATCH_UP_ROUNDS) {
    for (let round = 0; round < rounds; round++)
      if (!(await sweepFeeding(stableId))) return;
  }
  // رسائل الإدارة تُحفظ في صناديق المستلمين المختارين. مشغّل staffAlertPush يتولى إرسال إشعار الجهاز.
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
    // إسطبلي: العضوية في الإسطبل المطلوب أولاً (نفس الرفض لغير العضو وللإسطبل غير الموجود)، ثم صفة المدير أو نائبه فيه.
    resolveAccess(identity, membership.exists ? membership.data() : undefined);
    if(request.data.action==="history") return db.runTransaction(async tx=>{
      const sender=await tx.get(senderRef);
      const only="سجل الإشعارات لمالك الإسطبل ونائبه فقط";
      ensure(["admin","employee"].includes(resolveAccess(identity,sender.data())),only);
      await ensureSwitch(tx,db,stableId,sender.data()!,"messages",only);
      const sent=await tx.get(db.collection(base+"/staffAlertEvents").where("kind","==","management_message").orderBy("createdAt","desc").limit(50));
      return {items:sent.docs.map(doc=>{
        const row=doc.data();
        return {id:doc.id,body:String(row.body||""),createdAt:String(row.createdAt||""),recipientCount:Number(row.recipientCount||0)};
      })};
    });
    const input = validateManagementMessage(request.data, membership.data(), ["admin", "employee"].includes(String(membership.data()?.role))),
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
      // إسطبلي (D-130، P-069): العضوية من جديد والمفتاح، قبل أي كتابة.
      validateManagementMessage(request.data, sender.data(), ["admin", "employee"].includes(String(sender.data()?.role)));
      await ensureSwitch(tx, db, stableId, sender.data()!, "messages", "إرسال رسائل الإدارة متاح لمالك الإسطبل ونائبه فقط");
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
      // إسطبلي (D-127): الإرسال في «سجل العمليات» بعدد المستلمين، بلا نص الرسالة ولا أسمائهم (السجل يقرؤه الموظف).
      tx.create(db.doc(`${base}/activities/message_${eventId.slice(0, 24)}`), { action: "message.send", performedBy: senderId,
        performedByName: safeName(sender.data()?.displayName, "عضو"), recipientCount: recipients.length, createdAt: Timestamp.fromDate(new Date(now)) });
      recipients.forEach((recipient) =>
        tx.create(db.doc(`${base}/users/${recipient.id}/staffAlerts/${eventId}`), {
          key: `management_${senderId}_${input.requestId}`,
          kind: "management_message",
          ...storedAlertText(alertTexts({ title: "رسالة من إدارة الإسطبل", body: input.body },
            { title: "Message from stable management", body: input.body }), (recipient.data() as any)?.language),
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
  async function queueAppointments(sid: string) {
    const now = Date.now(), base = stablePath(sid);
    const today = riyadhClock(new Date(now).toISOString()).day;
    const end = riyadhClock(new Date(now + 7200000).toISOString()).day;
    const bookings = await db.collection(base + "/bookings").where("date", ">=", today).where("date", "<=", end).get();
    for (const snapshot of bookings.docs) {
      if (!appointmentDue(snapshot.data(),now)) continue;
      await queueAppointment(db,sid,snapshot.ref);
    }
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
        await queueAppointments(stableId);
      });
    },
  );
  // إسطبلي (G-02، قرار أمجد ٢١ ديسمبر): شهر فُتح للتعديل ونُسي يُقفل تلقائيًا في نهاية الشهر الذي يلي شهر فتحه، وقبلها بيومين تنبيه لمالك الإسطبل ونائبه.
  const monthScheduler = { uid: MONTHLY_SCHEDULER, role: "admin" as const, displayName: "إقفال تلقائي" };
  async function reopenedMonths(stableId: string) {
    const found = await db.collection(`${stablePath(stableId)}/${storageCollection("financialPeriods")}`).where("reopened", "==", true).get();
    return found.docs.map((d) => ({ ...(d.data() as Record<string, unknown>), id: d.id }));
  }
  async function recloseExpiredMonths(stableId: string, now: string) {
    const base = stablePath(stableId), today = riyadhClock(now).day;
    const months = expiredReopened(await reopenedMonths(stableId), today);
    if (!months.length) return;
    await catchUpFeeding(stableId);
    for (const month of months)
      await db.runTransaction(async (tx) => {
        const state = await readState(tx, base, needs["finance.reclose"]);
        const period = state.financialPeriods.find((x) => x.id === month);
        if (!period || !expiredReopened([period], today).length) return;
        const next = applyCommand(state, monthScheduler,
          { action: "finance.reclose", requestId: "auto-reclose-" + month + "-" + reopenDeadline(period), data: { month, auto: true } }, now);
        saveChanges(tx, base, state, next, collections);
      });
  }
  async function alertReopenedMonths(stableId: string, now: string) {
    const base = stablePath(stableId);
    const planned = reopenedCloseAlerts(await reopenedMonths(stableId), riyadhClock(now).day);
    await sendAlerts(base, planned, now);
  }
  /** تنبيهات الإدارة مرة واحدة لكل حدث، على دفعات: إسطبل بـ100 خيل تستحق أول الشهر وخمسة أعضاء يتجاوز حد المعاملة الواحدة، وكانت تُرفض كلها ومعها إقفال الشهر المنتهي. */
  async function sendAlerts(base: string, planned: StaffAlert[], now: string) {
    if (!planned.length) return;
    const staff = (await db.collection(base + "/users").get()).docs.filter((doc) => eligibleStaff({ ...doc.data(), id: doc.id } as State["users"][number])).length;
    const size = Math.max(1, Math.floor(400 / (staff + 1)));
    for (let from = 0; from < planned.length; from += size) await db.runTransaction(async (tx) => {
      const part = planned.slice(from, from + size), markers = await Promise.all(part.map((a) => tx.get(db.doc(`${base}/staffAlertEvents/${digest(a.key)}`))));
      const fresh = part.filter((_, i) => !markers[i].exists);
      if (!fresh.length) return;
      const state = await readState(tx, base, ["users"]);
      fresh.forEach((a) => tx.create(db.doc(`${base}/staffAlertEvents/${digest(a.key)}`), { createdAt: now, key: a.key }));
      createAlerts(tx, base, fresh, state.users, now);
    });
  }
  const closeMonthlyReports = onSchedule(
    { ...options, schedule: "0 0 1 * *", timeZone: "Asia/Riyadh", retryCount: 3 },
    async event => {
      const now = event.scheduleTime;
      const first = riyadhClock(now).day.slice(0, 7) + "-01T12:00:00Z";
      const month = new Date(Date.parse(first) - 86400000).toISOString().slice(0, 7);
      await eachStable("closeMonthlyReports", async stableId => {
        await closeMonth(stableId);
        await recloseExpiredMonths(stableId, now);
      });
      async function closeMonth(stableId: string) {
        const base = stablePath(stableId);
        // إسطبلي (D-011): تقرير حفظه مالك الإسطبل قبل نهاية الشهر نسخة مؤقتة، والإقفال التلقائي يحفظ النهائية مكانها.
        const final = (doc: { exists: boolean; data: () => any }) => doc.exists && !reportIsInterim(doc.data() || {}, month);
        if (final(await db.doc(base + "/financialReports/" + month).get())) return;
        await catchUpFeeding(stableId);
        await db.runTransaction(async tx => {
          if (final(await tx.get(db.doc(base + "/financialReports/" + month)))) return;
          const state = await readState(tx, base, needs["finance.snapshot"]);
          const next = applyCommand(state, { uid: MONTHLY_SCHEDULER, role: "admin", displayName: "إغلاق الشهر" },
            { action: "finance.snapshot", requestId: "close-month-" + month, data: { month } }, now);
          saveChanges(tx, base, state, next, collections);
        });
      }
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
      // تذكير الملاك المتأخرين (150 في المعاملة، والباقي في التي بعدها)، ومعه تنبيهات الإدارة بما يستحق اليوم.
      const remind = (stableId: string) => db.runTransaction(async (tx) => {
        const base = stablePath(stableId);
        const state = await readState(tx, base, [
          "horses",
          "expenses",
          "income",
          "settings",
        ]);
        const owners = overdueOwners(state, clock.day);
        const queue = db.collection(base+"/pushReminders");
        const weekAgo = new Date(Date.parse(clock.day)-7*86400000).toISOString().slice(0,10);
        const cooling = await tx.get(queue.where("lastArrearsDay",">",weekAgo));
        const settled = cooling.docs.filter(doc=>!owners.has(doc.data().ownerId)).slice(0,100);
        for (const doc of cooling.docs) owners.delete(doc.data().ownerId);
        const reminders = await Promise.all([...owners].slice(0,150).map(async ownerId => {
          const lastRef=db.doc(base+"/pushReminders/"+digest("arrears-clock:"+ownerId));
          const ref=db.doc(base+"/pushReminders/"+digest("arrears:"+ownerId+":"+clock.day));
          return {ownerId,lastRef,ref,ready:!(await tx.get(ref)).exists};
        }));
        // Existing receipts predate expireAt. Sweep a bounded page of each old format on Sunday.
        const legacy = [];
        if (new Date(clock.day).getUTCDay() === 0) {
          const cutoff = Date.parse(now) - 90*86400000;
          const old = await Promise.all([
            tx.get(db.collection(base+"/pushDeliveries").where("startedAt","<",cutoff).limit(25)),
            tx.get(queue.where("expiresAt","<",Timestamp.fromMillis(cutoff)).limit(25)),
          ]);
          legacy.push(...old.flatMap(group=>group.docs));
        }
        const writeCount = settled.length + 2 * reminders.filter(r=>r.ready).length;
        ensure(writeCount <= 450,"حجم تنبيهات الدفعات المستلمة يحتاج تقسيمًا");
        for (const doc of legacy.slice(0,450-writeCount)) tx.delete(doc.ref);
        for (const doc of settled) tx.delete(doc.ref);
        for (const r of reminders) if (r.ready) {
          const expireAt=retentionExpiry(Date.parse(now));
          tx.set(r.lastRef,{ownerId:r.ownerId,lastArrearsDay:clock.day,expireAt});
          tx.create(r.ref,{event:{kind:"arrears",stableId,ownerId:r.ownerId},expireAt,
            expiresAt:Timestamp.fromMillis(Date.parse(now)+7200000)});
        }
        return { due: collectionDueAlerts(state, clock.day), more: owners.size > 150 };
      });
      const evening = async (stableId: string) => {
        let turn = await remind(stableId);
        while (turn.more) turn = await remind(stableId);
        await sendAlerts(stablePath(stableId), turn.due, now);
      };
      // كل خطوة لحالها: تعثر تذكير أو تنبيه لا يوقف إقفال الشهر المنتهي ولا الذي بعده، وتُعاد المهمة لما تعثر. ولا تذكير بعد منتصف الليل.
      await eachStable("remindCollections", async (stableId) => {
        const steps = [() => recloseExpiredMonths(stableId, now), ...(clock.hour < 21 ? [] : [() => alertReopenedMonths(stableId, now), () => evening(stableId)])];
        const failures: unknown[] = [];
        for (const step of steps) await step().catch((error: unknown) => failures.push(error));
        if (failures.length) throw failures[0];
      });
    },
  );
  const inventoryAlert = onDocumentWritten(
    { ...options, database: databaseId, document: "stables/{stableId}/mealTypes/{mealId}" },
    async (event) => {
      if (event.data?.after.exists)
        await evaluateInventory(event.params.stableId, event.params.mealId);
    },
  );
  return { sendManagementMessage, closeMonthlyReports, synchronizeFeeding, remindCollections, inventoryAlert };
}
