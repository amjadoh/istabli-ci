import { FINANCE } from "../functions/src/finance-terms";
import { useEffect, useMemo, useRef, useState } from "react";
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
import { Bell, Wallet, Package, AlertCircle, Download, MessageSquare, ShieldCheck, Search, Send, Eye, X } from "lucide-react";
import {
  getNotificationServices,
  layerHandles,
  staff,
  errorText,
  type Actor,
  type Row,
} from "./service";
import { androidPush, nativeNotifications, pushDeviceId, optedIn, rememberPush, changePushDevice, detachPreviousPushAccount } from "./native-push";
import { displayDate, displayNumber } from "./format";
import { messageRecipient } from "../functions/src/management-message";
export type StaffAlert = {
  id: string;
  title: string;
  body: string;
  kind: string;
  read: boolean;
  createdAt: string;
  page: "income" | "inventory" | "update" | "feedback" | "notifications";
  horseId?: string;
  mealTypeId?: string;
  channel?: "stable" | "beta";
};

export function useStaffNotifications(
  actor: Actor | null,
  onOpen: (target: {
    page: "income" | "inventory" | "update" | "feedback" | "notifications";
    horseId?: string;
    mealTypeId?: string;
     channel?: "stable" | "beta";
  }) => void,
  accountUid = "",
) {
  const [alerts, setAlerts] = useState<StaffAlert[]>([]),
    [enabled, setEnabled] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const callback = useRef(onOpen);
  callback.current = onOpen;
  const uid = actor?.uid || accountUid, isStaff = !!actor && staff(actor);
  const services = getNotificationServices();
  const deviceFunctions = androidPush && uid ? layerHandles().functions : null;
  const deviceScope = services ? {stableId:services.stableId} : {scope:"account"};
  async function open(alert: StaffAlert) {
    if (!uid || !services) return;
    await updateDoc(doc(services.db, ...services.path("users", uid, "staffAlerts", alert.id)), {
      read: true,
    }).catch(() => {});
    if (["income", "inventory", "update", "feedback", "notifications"].includes(alert.page))
      callback.current({
        page: alert.page,
        horseId: alert.horseId,
        mealTypeId: alert.mealTypeId,
         channel: alert.channel,
      });
  }
  useEffect(() => {
    setAlerts([]);
    setError("");
    if (!uid || !services) return;
    let alive=true;
    const unsub = onSnapshot(
      query(
        collection(services.db, ...services.path("users", uid, "staffAlerts")),
        ...(actor?.role === "admin" ? [] : [where("kind", "in", ["app_update", "management_message", "feedback_resolved", ...(isStaff ? ["stock_low", "stock_empty", "collection_due"] : [])])]),
        orderBy("createdAt", "desc"),
        limit(100),
      ),
      (snap) => {
        if (alive)
          setAlerts(
            snap.docs.map((d) => ({ id: d.id, ...d.data() }) as StaffAlert),
          );
      },
      (e) => {
        if (alive) setError(errorText(e));
      },
    );
    return () => { alive=false; unsub(); };
  }, [uid,isStaff,actor?.role,services?.db,services?.stableId]);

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
      if(alive){setEnabled(false);setBusy(false);setError("تعذّر تفعيل الإشعارات. تحقق من اتصالك وأعد المحاولة");}
    });
    const refresh = () => {
      if (document.visibilityState !== "visible") return;
      void Promise.all([registration,failure]).then(async () => {
        if (!alive) return;
        await changePushDevice(async()=>{if (alive) await detachPreviousPushAccount(uid);});
        if (alive && optedIn(uid) && (await nativeNotifications.checkPermissions()).receive === "granted")
          await nativeNotifications.register();
      }).catch(e => { if (alive) setError(errorText(e)); });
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
      if(access.receive!=="granted") throw new Error("اسمح بالإشعارات من إعدادات الجهاز ثم أعد المحاولة");
      rememberPush(uid);
      await nativeNotifications.register();
    } catch(e){if(seq===activeRegistration.current){rememberPush("");setError(errorText(e));}}
    finally {if(seq===activeRegistration.current)setBusy(false);}
  }
  async function disable() {
    if(!deviceFunctions)return;
    ++activeRegistration.current;
    setBusy(true);setError("");
    try{
      await changePushDevice(async () => {
        await httpsCallable(deviceFunctions,"updatePushDevice")({...deviceScope,action:"remove",deviceId:pushDeviceId()});
        rememberPush("");setEnabled(false);
        await nativeNotifications.unregister();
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
  admin: "مدير",
  employee: "موظف",
  owner: "مالك خيل",
  viewer: "مشاهد",
  visitor: "زائر",
};
function ManagementMessageComposer({ users, lateOwners }: { users: Row[]; lateOwners:string[] }) {
  const recipients = useMemo(
      // إسطبلي: المجموعات والمعاينة مبنية على نفس قائمة المستلمين المقبولين في الخادم.
      () => users.filter(messageRecipient),
      [users],
    ),
    [picked, setSelected] = useState<string[]>([]),
    selected=recipients.filter(u=>picked.includes(u.id)).map(u=>u.id),
    [history,setHistory]=useState<Row[]|null>(null),
    [loadingHistory,setLoadingHistory]=useState(false),
    [body, setBody] = useState(""),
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
  const toggle = (id: string) =>
    setSelected((current) =>
      current.includes(id)
        ? current.filter((value) => value !== id)
        : [...current, id],
    );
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
      setNotice(`تمت إضافة الرسالة إلى إشعارات ${displayNumber(count)} من الأعضاء`);
      setSelected([]);
      setBody("");
      requestId.current = crypto.randomUUID();
    } catch (e) {
      setError(errorText(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="card management-message-composer">
      <div className="spread">
        <h2>إرسال إشعار</h2>
        <span className="pill primary-only"><ShieldCheck size={15}/> المدير ونائبه</span>
      </div>
      <div className="field">
        <span>المستلمون</span><div className="tabs">
          {["كل الأعضاء","كل الملاك","الملاك المتأخرون","الموظفون","مالك محدد"].map((label,i)=><button type="button" key={label} onClick={()=>{
            if(i===4){setSelected([]);setPickerOpen(true);return;}
            setSelected(recipients.filter(u=>i===0 || (i===1 && u.role==="owner") || (i===2 && u.role==="owner" && lateOwners.includes(u.ownerRecordId||u.id)) || (i===3 && u.role==="employee")).map(u=>u.id));
          }}>{label}</button>)}
        </div>
        <button
          className="recipient-picker-button"
          type="button"
          aria-expanded={pickerOpen}
          onClick={() => setPickerOpen((value) => !value)}
        >
          <span>{selected.length ? `تم اختيار ${displayNumber(selected.length)} من الأعضاء` : "اختر شخصًا أو أكثر"}</span>
          <Search size={17}/>
        </button>
      </div>
      {pickerOpen && (
        <div className="recipient-picker">
          <label className="recipient-search">
            <Search size={16}/>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="ابحث بالاسم أو البريد أو الصفة"/>
          </label>
          <label className="recipient-option all">
            <input
              type="checkbox"
              checked={recipients.length > 0 && selected.length === recipients.length}
              onChange={(e) => setSelected(e.target.checked ? recipients.map((u) => u.id) : [])}
            />
            <span><b>تحديد جميع الأعضاء النشطين</b><small>اختيار صريح، وليس افتراضيًا</small></span>
          </label>
          {filtered.map((u) => (
            <label className="recipient-option" key={u.id}>
              <input type="checkbox" checked={selected.includes(u.id)} onChange={() => toggle(u.id)}/>
              <span><b>{u.displayName || u.email}</b><small>{roleNames[u.role] || u.role} · {u.email}</small></span>
            </label>
          ))}
          {!filtered.length && <p className="muted small">لا توجد نتائج مطابقة</p>}
        </div>
      )}
      {!!selected.length && (
        <div className="recipient-chips" aria-live="polite">
          {recipients.filter((u) => selected.includes(u.id)).map((u) => (
            <span key={u.id}>{u.displayName || u.email}<button type="button" aria-label={`إزالة ${u.displayName || u.email}`} onClick={() => toggle(u.id)}><X size={13}/></button></span>
          ))}
        </div>
      )}
      <label className="field">نوع الرسالة<select defaultValue="" onChange={e=>setBody(e.target.value)}>
        <option value="">اختر نصًا لتعديله</option><option value="تعميم من إدارة الإسطبل: ">تعميم</option>
        <option value="نرجو مراجعة كشف حساب خيلك والمبلغ المستحق.">تذكير بالسداد</option>
        <option value="لديك تحديث بشأن خيلك. يرجى التواصل مع إدارة الإسطبل.">تنبيه عن خيل</option>
      </select></label>
      <span className="field-label">عنوان الإشعار</span>
      <div className="management-message-title"><ShieldCheck size={17}/> رسالة من إدارة الإسطبل</div>
      <label className="field">
        <span>نص الرسالة</span>
        <textarea maxLength={500} value={body} onChange={(e) => {setBody(e.target.value);setNotice("");setError("");}} placeholder="مثال: نرجو تحديث بيانات الخيل قبل نهاية اليوم."/>
      </label>
      <p className="muted small message-length">{displayNumber(body.length)} / {displayNumber(500)}</p>
      <div className="message-actions">
        <button className="button outline" type="button" disabled={!ready || busy} onClick={() => setPreviewOpen(true)}><Eye size={17}/> معاينة</button>
        <button className="button gold" type="button" disabled={!ready || busy} onClick={() => setPreviewOpen(true)}><Send size={17}/> إرسال الإشعار</button>
      </div>
      <button type="button" className="text-link" disabled={loadingHistory} onClick={()=>void showHistory()}>المرسل سابقًا</button>
      {history && <section aria-label="المرسل سابقًا">{history.length ? history.map(row=><p key={row.id}>{row.body}<small> · {displayDate(row.createdAt)} · عدد المستلمين {displayNumber(row.recipientCount)}</small></p>):<p>لا توجد إشعارات مرسلة بعد.</p>}</section>}
      {notice && <p className="notice success" role="status">{notice}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
      <dialog aria-labelledby="management-message-preview-title" ref={dialog} onCancel={(e) => {e.preventDefault();setPreviewOpen(false);}}>
        <div className="modal-heading"><h2 id="management-message-preview-title">معاينة الإشعار</h2><button className="icon-button" type="button" aria-label="إغلاق" onClick={() => setPreviewOpen(false)}><X/></button></div>
        <div className="modal-body">
          <div className="management-message-preview"><Bell size={20}/><span><b>رسالة من إدارة الإسطبل</b><span>{body.trim()}</span></span></div>
          <p className="muted">سيُرسل إلى {displayNumber(selected.length)}: {recipients.filter((u) => selected.includes(u.id)).map((u) => u.displayName || u.email).join("، ")}</p>
          <div className="message-actions">
            <button className="button outline" type="button" disabled={busy} onClick={() => setPreviewOpen(false)}>تعديل</button>
            <button className="button gold" type="button" disabled={busy} onClick={() => void sendMessage()}><Send size={17}/>{busy ? "جارٍ الإرسال…" : "تأكيد الإرسال"}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
export function NotificationsPanel({
  notifications: n,
  canCompose = false,
  users = [], lateOwners=[],
}: {
  notifications: ReturnType<typeof useStaffNotifications>;
  canCompose?: boolean;
  users?: Row[]; lateOwners?:string[];
}) {
  return (
    <section className="notification-page" dir="rtl">
      {canCompose && <ManagementMessageComposer users={users} lateOwners={lateOwners}/>}
      <div className="card">
        <div className="spread">
          <h2>تنبيهاتك</h2>
          <span className="pill">{n.isStaff ? "المدير والموظف" : "حسابك"}</span>
        </div>
        {n.isStaff && (
          <p className="muted small">
            {FINANCE.today} · {displayNumber(9)} مساءً بتوقيت السعودية
          </p>
        )}
        {androidPush && (
          <button
            className="button gold"
            disabled={n.busy}
            onClick={() => void (n.enabled ? n.disable() : n.enable())}
          >
            <Bell size={18} />
            {n.enabled
              ? "إيقاف إشعارات هذا الجهاز"
              : "تفعيل إشعارات هذا الجهاز"}
          </button>
        )}
        {n.error && (
          <p className="notice error" role="alert">
            {n.error}
          </p>
        )}
      </div>
      <div className="card">
        <h2>الإشعارات</h2>
        {!n.alerts.length && <p className="muted">لا توجد إشعارات حتى الآن</p>}
        {n.alerts.map((a) => (
          <button
            className={`notification-row ${a.read ? "" : "unread"}`}
            key={a.id}
            onClick={() => void n.open(a)}
          >
            {a.kind === "feedback_resolved" ? (
              <ShieldCheck size={20} />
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
              <b>{a.title}</b>
              <span>{a.body}</span>
              <small>{displayDate(a.createdAt)}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
