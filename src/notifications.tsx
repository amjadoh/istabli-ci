import { direction as interfaceDirection, language as interfaceLanguage } from "./i18n";
import { alertTextFor, currentAlerts, type AlertTexts } from "../functions/src/alerts";
import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import { useEffect, useMemo, useRef, useState } from "react";
import { recipientGroup } from "./recipient-groups";
import { chooseTemplate, EMPTY_MESSAGE, typeMessage, withTemplate } from "./message-draft";
import { LeaveAsk } from "./leave-ask";
import {
  collection,
  query,
  where,
  orderBy,
  limit,
  onSnapshot,
  doc,
  updateDoc,
} from "firebase/firestore";
import { httpsCallable } from "firebase/functions";
import { Bell, ClipboardList, Wallet, Package, AlertCircle, Download, MessageSquare, ShieldCheck, Search, Send, Eye, X } from "lucide-react";
import {
  getNotificationServices,
  layerHandles,
  staff,
  errorText,
  type Actor,
  type Row,
} from "./service";
import { androidPush, nativeNotifications, pushDeviceId, optedIn, rememberPush, changePushDevice, registerPush } from "./native-push";
import { displayDate, displayNumber } from "./format";
import { freshAlert } from "./push-navigation";
import { registerWindow, windowsSaved } from "./open-windows";
import { FeedbackReply } from "./feedback-reply";
import { messageRecipient } from "../functions/src/management-message";
/** صفحة وجهة التنبيه. أحداث الطلبات والحجوزات بأسماء وجهات إشعار الجوال نفسها (push-navigation). */
export type AlertPage = "income" | "inventory" | "update" | "feedback" | "notifications" | "bookings" | "schedule" | "requests" | "my_requests" | "public_page" | "members";
const ALERT_PAGES: readonly string[] = ["income", "inventory", "update", "feedback", "notifications", "bookings", "schedule", "requests", "my_requests", "public_page", "members"];
export type StaffAlert = {
  id: string;
  title: string;
  body: string;
  kind: string;
  /** اسم الحدث كما كتبه الخادم (push-server، keepInInbox). */
  event?: string;
  read: boolean;
  createdAt: string;
  page: AlertPage;
  horseId?: string;
  ownerKey?: string;
  mealTypeId?: string;
  /** إسطبلي (D-127): سؤال الزائر ورد الإسطبل عليه. */
  inquiry?: boolean;
  question?: string;
  answer?: string;
  channel?: "stable" | "beta";
  /** إسطبلي (الجولة ٢٩، D64): النصان المحفوظان مع التنبيه؛ يُعرض منهما نص لغة القارئ الحالية. */
  texts?: Partial<AlertTexts>;
};

export function useStaffNotifications(
  actor: Actor | null,
  onOpen: (target: {
    page: AlertPage;
    horseId?: string;
    ownerKey?: string;
    mealTypeId?: string;
     channel?: "stable" | "beta";
  }) => void,
  accountUid = "",
  /** أصناف المخزون الحالية: تنبيه النفاد أو الانخفاض يختفي بعد الشراء (D-125). */
  meals?: Row[],
  /** إسطبلي (D-127): تنبيه جديد وصل والتطبيق مفتوح. */
  onArrive?: (alert: StaffAlert) => void,
) {
  const [stored, setAlerts] = useState<StaffAlert[]>([]),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const alerts = useMemo(() => currentAlerts(stored, meals), [stored, meals]);
  const callback = useRef(onOpen);
  callback.current = onOpen;
  const arrive = useRef(onArrive);
  arrive.current = onArrive;
  const uid = actor?.uid || accountUid, isStaff = !!actor && staff(actor);
  const services = getNotificationServices();
  const deviceFunctions = androidPush && uid ? layerHandles().functions : null;
  const deviceScope = services ? {stableId:services.stableId} : {scope:"account"};
  async function open(alert: StaffAlert) {
    if (!uid || !services) return;
    await updateDoc(doc(services.db, ...services.path("users", uid, "staffAlerts", alert.id)), {
      read: true,
    }).catch(() => {});
    // الرد أو حل البلاغ يُقرأ في صفحة «الإشعارات» نفسها.
    const page = alert.kind === "feedback_resolved" ? "notifications" : alert.page;
    if (ALERT_PAGES.includes(page))
      callback.current({
        page,
        horseId: alert.horseId,
        ownerKey: alert.ownerKey,
        mealTypeId: alert.mealTypeId,
         channel: alert.channel,
      });
  }
  useEffect(() => {
    setAlerts([]);
    setError("");
    if (!uid || !services) return;
    let alive=true, seen: Set<string> | null = null;
    const unsub = onSnapshot(
      query(
        collection(services.db, ...services.path("users", uid, "staffAlerts")),
        ...(actor?.role === "admin" ? [] : [where("kind", "in", ["app_update", "management_message", "feedback_resolved", "request_update", ...(isStaff ? ["stock_low", "stock_empty", "collection_due", "staff_request", ...(actor?.switches?.messages ? ["app_feedback"] : [])] : [])])]),
        orderBy("createdAt", "desc"),
        limit(100),
      ),
      (snap) => {
        if (!alive) return;
        const rows = snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StaffAlert);
        setAlerts(rows);
        const fresh = freshAlert(seen, rows, Date.now());
        // نسخة محفوظة على الجهاز لا تُعد قراءة أولى: ما يليها من الخادم ليس «وصل الآن».
        if (seen || !snap.metadata.fromCache) seen = new Set(rows.map((x) => x.id));
        if (fresh) arrive.current?.(fresh);
      },
      (e) => {
        if (alive) setError(errorText(e));
      },
    );
    return () => { alive=false; unsub(); };
  }, [uid,isStaff,actor?.role,actor?.switches?.messages,services?.db,services?.stableId]);

  const activeRegistration=useRef(0);
  useEffect(()=>{
    setEnabled(false);
    setBusy(false);
    if (!androidPush || !deviceFunctions || !uid) return;
    let alive=true;
    const registration=nativeNotifications.addListener("registration",async token=>{
      if(!alive || !optedIn(uid)) return;
      try {
        await changePushDevice(async () => {
          if (alive && optedIn(uid))
            await httpsCallable(deviceFunctions,"updatePushDevice")({...deviceScope,deviceId:pushDeviceId(),token:token.value});
        });
        if(alive && optedIn(uid)) { setEnabled(true);setBusy(false); }
      } catch(e) { if(alive){setEnabled(false);setError(errorText(e));setBusy(false);} }
    });
    const failure=nativeNotifications.addListener("registrationError",()=>{
      if(alive){setEnabled(false);setBusy(false);setError(t("unableToEnableNotificationsCheckYourConnection"));}
    });
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void Promise.all([registration,failure]).then(() => registerPush(uid, () => alive)).catch(e => { if (alive) setError(errorText(e)); });
    };
    refresh();
    document.addEventListener("visibilitychange", refresh);
    return ()=>{document.removeEventListener("visibilitychange", refresh);alive=false;activeRegistration.current++;void Promise.all([registration,failure]).then(handles=>Promise.all(handles.map(h=>h.remove()))).catch(()=>{});};
  },[uid,services?.stableId,deviceFunctions]);
  async function enable() {
    if(!androidPush || !deviceFunctions || !uid) return;
    const seq=++activeRegistration.current;
    setBusy(true);setError("");
    try {
      const access=await nativeNotifications.requestPermissions();
      if(seq!==activeRegistration.current)return;
      if(access.receive!=="granted") throw new Error(t("allowNotificationsInDeviceSettingsAndTry"));
      rememberPush(uid,true);
      await nativeNotifications.register();
    } catch(e){if(seq===activeRegistration.current){rememberPush(uid,false);setError(errorText(e));}}
    finally {if(seq===activeRegistration.current)setBusy(false);}
  }
  async function disable() {
    if(!deviceFunctions)return;
    ++activeRegistration.current;
    setBusy(true);setError("");
    try{
      await changePushDevice(async () => {
        await httpsCallable(deviceFunctions,"updatePushDevice")({...deviceScope,action:"remove",deviceId:pushDeviceId()});
        rememberPush(uid,false);setEnabled(false);
        // حُذف الجهاز من الخادم فلا يصله شيء، ولو تعذّر إلغاء الرمز نفسه.
        await nativeNotifications.unregister().catch(() => {});
      });
    }catch(e){setError(errorText(e));}finally{setBusy(false);}
  }
  return {
    isStaff,
    alerts,
    unread: alerts.filter((x) => !x.read).length,
    enabled,
    busy,
    error,
    enable,
    disable,
    open,
  };
}
const roleNames: Record<string, string> = {
  admin: t("stableOwner2"),
  employee: t("staffMember2"),
  owner: t("horseOwner2"),
  viewer: t("ownerSAgent"),
  visitor: t("visitor2"),
};
/** إسطبلي (C-26): ترتيب «عضو محدد» في أزرار المجموعات: من اختير بيده، لا مجموعة كاملة. */
const HAND_PICKED = 4;
function ManagementMessageComposer({ users, lateOwners }: { users: Row[]; lateOwners:string[] }) {
  const recipients = useMemo(
      // إسطبلي: المجموعات والمعاينة مبنية على نفس قائمة المستلمين المقبولين في الخادم.
      () => users.filter(messageRecipient),
      [users],
    ),
    [picked, setSelected] = useState<string[]>([]),
    [group, setGroup] = useState<number | null>(null),
    selected=recipients.filter(u=>picked.includes(u.id)).map(u=>u.id),
    [history,setHistory]=useState<Row[]|null>(null),
    [loadingHistory,setLoadingHistory]=useState(false),
    [draft, setDraft] = useState(EMPTY_MESSAGE),
    { body } = draft,
    [search, setSearch] = useState(""),
    [pickerOpen, setPickerOpen] = useState(false),
    [previewOpen, setPreviewOpen] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    requestId = useRef(crypto.randomUUID()),
    dialog = useRef<HTMLDialogElement>(null),
    services = getNotificationServices(),
    filtered = recipients.filter((u) =>
      `${u.displayName || ""} ${u.email || ""} ${roleNames[u.role] || ""}`
        .toLowerCase()
        .includes(search.trim().toLowerCase()),
    ),
    ready = selected.length > 0 && body.trim().length > 0;
  useEffect(() => {
    const node = dialog.current;
    if (!node) return;
    if (previewOpen && !node.open) node.showModal();
    if (!previewOpen && node.open) node.close();
  }, [previewOpen]);
  // إسطبلي (العطل 60): المعاينة نافذة: رجوع الجوال يغلقها وتبقى الرسالة.
  useEffect(() => previewOpen ? registerWindow({ close: () => { if (busy) return false; setPreviewOpen(false); return true; } }) : undefined, [previewOpen, busy]);
  const toggle = (id: string) => {
    setGroup(HAND_PICKED);
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
  };
  async function showHistory(){
    if (!services || loadingHistory) return;
    setLoadingHistory(true);setError("");
    try{
      const result=await httpsCallable<{action:string;stableId:string},{items:Row[]}>(services.functions,"sendManagementMessage")({action:"history",stableId:services.stableId});
      setHistory(result.data.items);
    }catch(e){setError(errorText(e));}finally{setLoadingHistory(false);}
  }
  async function sendMessage() {
    if (!ready || !services) return;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const response = await httpsCallable(
        services.functions,
        "sendManagementMessage",
      )({ recipientIds: selected, body: body.trim(), requestId: requestId.current, stableId: services.stableId });
      const count = Number((response.data as any)?.recipients || selected.length);
      setPreviewOpen(false);
      setHistory(null);
      windowsSaved();
      setNotice(t("notificationsText3", {value1: displayNumber(count)}));
      setSelected([]);
      setGroup(null);
      setDraft(EMPTY_MESSAGE);
      requestId.current = crypto.randomUUID();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card management-message-composer" data-typed-form="">
      {/* إسطبلي (الجولة ٢٩، D64): العنوان لا ينكسر حرفًا حرفًا بجانب الشارة؛ إن ضاق السطر تنزل الشارة تحته. */}
      <div className="spread heading-with-pill">
        <h2>{t("sendNotification2")}</h2>
        <span className="pill primary-only"><ShieldCheck size={15}/> {t("stableOwnerAndDeputyStableOwner")}</span>
      </div>
      <div className="field">
        <span>{t("recipients2")}</span><div className="tabs" role="group" aria-label={t("recipients2")}>
          {[t("allMembers"),t("allOwners2"),t("ownersOverdue2"),t("staff"),t("specificMember")].map((label,i)=><button type="button" key={label} aria-pressed={group===i} className={group===i?"selected":undefined} onClick={()=>{
            setGroup(i);
            if(i===HAND_PICKED){if(group!==HAND_PICKED)setSelected([]);setPickerOpen(true);return;}
            // إسطبلي (الجولة ٣٢، C-05): «كل الملاك» و«عليهم مستحقات متأخرة» تشملان وكيل المالك (recipientGroup).
            setSelected(recipientGroup(recipients,(["all","owners","late","staff"] as const)[i],lateOwners));
          }}>{label}</button>)}
        </div>
        <button
          className="recipient-picker-button"
          type="button"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((value) => !value)}
        >
          <span>{selected.length || (group !== null && group !== HAND_PICKED) ? t("notificationsText2", {value1: displayNumber(selected.length)}) : t("selectOneOrMorePeople")}</span>
          <Search size={17}/>
        </button>
      </div>
      {pickerOpen && (
        <div className="recipient-picker">
          <label className="recipient-search">
            <Search size={16}/>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t("searchByNameEmailOrMembershipType")}/>
          </label>
          <label className="recipient-option all">
            <input
              type="checkbox"
              checked={recipients.length > 0 && selected.length === recipients.length}
              onChange={(e) => { setGroup(e.target.checked ? 0 : HAND_PICKED); setSelected(e.target.checked ? recipients.map((u) => u.id) : []); }}
            />
            <span><b>{t("selectAllActiveMembers")}</b><small>{t("requiresExplicitSelection")}</small></span>
          </label>
          {filtered.map((u) => (
            <label className="recipient-option" key={u.id}>
              <input type="checkbox" checked={selected.includes(u.id)} onChange={() => toggle(u.id)}/>
              <span><b>{u.displayName || u.email}</b><small>{roleNames[u.role] || u.role} · {u.email}</small></span>
            </label>
          ))}
          {!filtered.length && <p className="muted small">{t("noMatches")}</p>}
        </div>
      )}
      {!!selected.length && (
        <div className="recipient-chips" aria-live="polite">
          {recipients.filter((u) => selected.includes(u.id)).map((u) => (
            <span key={u.id}>{u.displayName || u.email}<button type="button" aria-label={t("notificationsText1", {value1: u.displayName || u.email})} onClick={() => toggle(u.id)}><X size={13}/></button></span>
          ))}
        </div>
      )}
      <label className="field">{t("messageType")}<select value={draft.asked ?? draft.template} onChange={e=>setDraft(chooseTemplate(draft,e.target.value))}>
        <option value="">{t("chooseAMessageToEdit")}</option><option value={t("announcementFromStableManagement")}>{t("announcement")}</option>
        <option value={t("pleaseReviewYourHorseSAccountStatement")}>{t("paymentReminder")}</option>
        <option value={t("thereIsAnUpdateAboutYourHorse")}>{t("horseAlert")}</option>
      </select></label>
      {draft.asked !== null && <LeaveAsk onKeep={() => setDraft({ ...draft, asked: null })} onDiscard={() => setDraft(withTemplate(draft.asked!))}/>}
      <span className="field-label">{t("notificationTitle")}</span>
      <div className="management-message-title"><ShieldCheck size={17}/> {t("messageFromStableManagement")}</div>
      <label className="field">
        <span>{t("message")}</span>
        <textarea maxLength={500} value={body} onChange={(e) => {setDraft(typeMessage(draft,e.target.value));setNotice("");setError("");}} placeholder={t("examplePleaseUpdateYourHorseSDetails")}/>
      </label>
      <p className="muted small message-length">{displayNumber(body.length)} / {displayNumber(500)}</p>
      <div className="message-actions">
        <button className="button outline" type="button" disabled={!ready || busy} onClick={() => setPreviewOpen(true)}><Eye size={17}/> {t("preview")}</button>
        <button className="button gold" type="button" disabled={!ready || busy} onClick={() => setPreviewOpen(true)}><Send size={17}/> {t("sendNotification")}</button>
      </div>
      {!ready && <p className="muted small">{t("messageNeedsRecipientsAndText")}</p>}
      <button type="button" className="text-link" disabled={loadingHistory} onClick={()=>void showHistory()}>{t("previouslySent")}</button>
      {history && <section aria-label={t("previouslySent")}>{history.length ? history.map(row=><p key={row.id}><bdi dir="auto">{row.body}</bdi><small> · {displayDate(row.createdAt)} {t("recipients")} {displayNumber(row.recipientCount)}</small></p>):<p>{t("noNotificationsSentYet")}</p>}</section>}
      {notice && <p className="notice success" role="status">{notice}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <dialog aria-labelledby="management-message-preview-title" ref={dialog} onCancel={(e) => {e.preventDefault();setPreviewOpen(false);}}>
        <div className="modal-heading"><h2 id="management-message-preview-title">{t("notificationPreview")}</h2><button className="icon-button" type="button" aria-label={t("close")} onClick={() => setPreviewOpen(false)}><X/></button></div>
        <div className="modal-body">
          <div className="management-message-preview"><Bell size={20}/><span><b>{t("messageFromStableManagement")}</b><span>{body.trim()}</span></span></div>
          <p className="muted">{t("willBeSentTo")} {displayNumber(selected.length)}: {recipients.filter((u) => selected.includes(u.id)).map((u) => u.displayName || u.email).join(t("label"))}</p>
          <div className="message-actions">
            <button className="button outline" type="button" disabled={busy} onClick={() => setPreviewOpen(false)}>{t("edit")}</button>
            <button className="button gold" type="button" disabled={busy} onClick={() => void sendMessage()}><Send size={17}/>{busy ? t("sending") : t("confirmSend")}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
export function NotificationsPanel({
  notifications: n,
  canCompose = false,
  users = [], lateOwners=[], readOnly = false, membership = "",
}: {
  notifications: ReturnType<typeof useStaffNotifications>;
  canCompose?: boolean;
  users?: Row[]; lateOwners?:string[];
  membership?: string;
  /** إسطبلي (أمر أمجد ٥ ديسمبر): «تبديل المستخدم» للقراءة فقط، فلا يُعرض زر إشعارات الجهاز (يكتب تسجيل الجهاز في الخادم) أثناء العرض. */
  readOnly?: boolean;
}) {
  const [answer, setAnswer] = useState<StaffAlert | null>(null);
  // إسطبلي (D-127): شارة الصفحة بعضوية صاحبها (كانت «مالك الإسطبل والموظف» للنائب كذلك).
  const ownRole = membership || t("yourAccount");
  return (
    <section className="notification-page" dir={interfaceDirection}>
      {canCompose && <ManagementMessageComposer users={users} lateOwners={lateOwners}/>}
      <div className="card">
        <div className="spread heading-with-pill">
          <h2>{t("yourAlerts")}</h2>
          <span className="pill">{ownRole}</span>
        </div>
        {n.isStaff && (
          <p className="muted small">
            {FINANCE.today} · {displayNumber(9)} {t("pmSaudiTime")}
          </p>
        )}
        {androidPush && !readOnly && (
          <button
            className="button gold"
            disabled={n.busy}
            onClick={() => void (n.enabled ? n.disable() : n.enable())}
          >
            <Bell size={18} />
            {n.enabled
              ? t("turnOffNotificationsOnThisDevice")
              : t("enableNotificationsOnThisDevice")}
          </button>
        )}
        {n.error && (
          <p className="notice error" role="alert">
            {n.error}
          </p>
        )}
      </div>
      <div className="card">
        <h2>{t("notifications")}</h2>
        {!n.alerts.length && <p className="muted">{t("noNotificationsYet")}</p>}
        {n.alerts.map((a) => { const text = alertTextFor(a, interfaceLanguage === "en" ? "en" : "ar"); return (
          <button
            className={`notification-row ${a.read ? "" : "unread"}`}
            key={a.id}
            onClick={() => { void n.open(a); if (a.kind === "feedback_resolved") setAnswer(a); }}
          >
            {a.kind === "feedback_resolved" ? (
              <ShieldCheck size={20} />
            ) : a.event?.startsWith("payment_") ? (
              <Wallet size={20} />
            ) : ["request_update", "staff_request", "invite_used"].includes(a.kind) ? (
              <ClipboardList size={20} />
            ) : a.kind === "management_message" ? (
              <MessageSquare size={20} />
            ) : a.kind === "app_update" ? (
              <Download size={20} />
            ) : a.kind === "collection_due" ? (
              <Wallet size={20} />
            ) : a.kind === "stock_low" ? (
              <Package size={20} />
            ) : (
              <AlertCircle size={20} />
            )}
            <span>
              <b>{text.title}</b>
              <span><bdi dir="auto">{text.body}</bdi></span>
              <small>{displayDate(a.createdAt)}</small>
            </span>
          </button>
        ); })}
      </div>
      {/* إسطبلي (D-127، العطل 12): الضغط على الرد يفتح السؤال ونص الرد كاملًا. */}
      {answer && <FeedbackReply alert={answer} close={() => setAnswer(null)}/>}
    </section>
  );
}
