import {receptionLabel} from "../functions/src/layer-text";
import { ReportKindSelect } from "./report-kind";
import type { ReportKind } from "../functions/src/layer-text";
// إسطبلي (المرحلة ٣): شاشات ما قبل الدخول للإسطبل.
// اختيارات الترحيب، دليل الإسطبلات (بلا تسجيل دخول)، صفحة الإسطبل العامة، قبول الدعوة، «عن إسطبلي»، و«إرسال بلاغ أو اقتراح».
// لا تُعرض هنا أي بيانات داخلية لإسطبل: كل ما يُقرأ من النسخة العامة التي يكتبها الخادم عند اعتماد المشرف.
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarCheck, ChevronLeft, Copy, ImagePlus, MapPin, MessageCircle, Package, ReceiptText, Search, ShieldCheck, Smartphone, Store, Trash2, UsersRound, X } from "lucide-react";
import { BRAND, brandAccentStyle } from "./brand";
import { DEMO_ACCOUNTS } from "./demo-accounts";
import { biometricLogin, deviceLoginAccount, errorText, forgetDeviceLogin, loginDemo, logout, selectStable, type StableMembership } from "./service";
import { SignInPanel } from "./sign-in-ui";
import { BiometricLoginOption, useBiometricStatus } from "./session-renew-ui";
import {
  askPublicStable, acceptInvite, aboutTransparency, getPublicStable, joinAsVisitor, listPublicCities, listPublicStables, previewInvite, publicImage,
  reportMemberships, reportProblem, type PublicStable,
} from "./layer-service";
import {
  INVITE_ROLE_LABELS, isInAppBrowser, monogram, publicPageLink, safeHttps, shareOrigin, sharePageMessage, whatsappChatUrl,
  whatsappShareUrl, type Route,
  isCurrentOwnerStable,
} from "./layer-links";
import { afterEnter, navigate, startIntent } from "./router";
import { IMAGE_ACCEPT, resizeImage } from "./image-resize";
import { displayAmount, displayDate, displayNumber } from "./format";
import { TermsConsent, TermsPublic, NO_TERMS, type Consent } from "./terms-ui";
import "./layers.css";

export type LayerSession = { uid: string; email: string; signedIn: boolean; restoring: boolean; membershipsReady: boolean; current?:string|null; disabledStableIds?: string[]; stables: StableMembership[] };

/** شعار الإسطبل، أو حرفه الأول إن لم يرفع شعاراً. زخرفي: اسم الإسطبل مكتوب بجانبه دائماً. */
export function StableAvatar({ name, logo, size = "" }: { name: string; logo?: string; size?: "" | "small" | "large" }) {
  return (
    <span className={`stable-avatar ${size}`} aria-hidden="true">
      {logo ? <img src={logo} alt="" /> : monogram(name) || "إ"}
    </span>
  );
}
/** اختيار صورة وتصغيرها في المتصفح. يعيد data URL جاهزاً للإرسال، أو null عند الإزالة. */
export function ImagePick({ label, value, maxSide, hint, onChange, onError }: {
  label: string; value: string; maxSide: number; hint?: string; onChange: (image: string | null) => void; onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="image-pick">
      <label>
        <ImagePlus size={16} />
        {busy ? "جارٍ تجهيز الصورة…" : value ? `تغيير ${label}` : `إضافة ${label}`}
        <input
          type="file" accept={IMAGE_ACCEPT} aria-label={label} disabled={busy}
          onChange={async (event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (!file) return;
            setBusy(true);
            try { onChange(await resizeImage(file, maxSide)); onError(""); }
            catch (e) { onError(errorText(e)); }
            finally { setBusy(false); }
          }}
        />
      </label>
      {value && <button type="button" onClick={() => onChange(null)}><Trash2 size={15} /> إزالة</button>}
      {hint && <small>{hint}</small>}
    </div>
  );
}
export function Sheet({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); return () => ref.current?.close(); }, []);
  return (
    <dialog ref={ref} dir="rtl" aria-label={title} onCancel={(event) => { event.preventDefault(); close(); }}>
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-button" onClick={close} aria-label="إغلاق"><X /></button>
      </div>
      <div className="modal-body">{children}</div>
    </dialog>
  );
}
/** الدخول من شاشات ما قبل الدخول (شاشة الدخول الواحدة في sign-in-ui.tsx). يبقى المستخدم في نفس المسار بعد الدخول. */
export function LoginDialog({ close, reason }: { close: (signedIn: boolean) => void; reason?: string }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const enter = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError("");
    try { await fn(); close(true); } catch (e) { setError(errorText(e)); setBusy(false); }
  };
  // تطبيق أندرويد فقط: الدخول بالبصمة للحساب المحفوظ على الجهاز (حسابات Google). في المتصفح لا حساب ولا بصمة فلا يظهر شيء.
  const biometric = useBiometricStatus();
  const [deviceAccount, setDeviceAccount] = useState(deviceLoginAccount);
  const [working, setWorking] = useState(false);
  const otherAccount = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try { await forgetDeviceLogin(); } finally { setDeviceAccount(null); setBusy(false); }
  };
  return (
    <Sheet title="تسجيل الدخول" close={() => { if (!busy && !working) close(false); }}>
      <SignInPanel
        intro={reason || "سجّل دخولك للمتابعة."}
        disabled={busy} notice={error} onBusy={setWorking} onDone={() => close(true)}
        onDemo={(account) => loginDemo(account)}
        biometric={deviceAccount && biometric.biometric && (
          <BiometricLoginOption account={deviceAccount} busy={busy || working} onLogin={() => void enter(biometricLogin)} onOther={() => void otherAccount()} />
        )}
      />
    </Sheet>
  );
}

/** إطار شاشات ما قبل الدخول: رأس بهوية إسطبلي وزر الدخول أو الحساب. */
function LayerShell({ theme, session, onLogin, children, navigation }: { navigation?:ReactNode; theme: string; session: LayerSession; onLogin: () => void; children: ReactNode }) {
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir="rtl">
      <header>
        <button type="button" className="brand layer-brand" onClick={() => navigate("/")} aria-label={`${BRAND.name}، الصفحة الرئيسية`}>
          <img src="/brand/seal-256.png" alt="" />
          <div><b>{BRAND.name}</b><small>{BRAND.latinName}</small></div>
        </button>
        {session.signedIn ? (
          <button type="button" className="header-login" onClick={() => navigate("/")}>حسابي <ChevronLeft size={16} /></button>
        ) : session.restoring ? null : (
          <button type="button" className="header-login" onClick={onLogin}>تسجيل الدخول</button>
        )}
      </header>
      <main><div className="content layer">{children}</div></main>
      {navigation}
    </div>
  );
}
const BackLink = ({ to, label }: { to: string; label: string }) => (
  <button type="button" className="text-link layer-back" onClick={() => navigate(to)}><ArrowRight size={15} /> {label}</button>
);
function PublicLogo({ stable, size = "" }: { stable: PublicStable; size?: "" | "small" | "large" }) {
  const [logo, setLogo] = useState("");
  useEffect(() => {
    let alive = true;
    setLogo("");
    void publicImage(stable.id, "logo", stable.logo).then((url) => { if (alive) setLogo(url); });
    return () => { alive = false; };
  }, [stable.id, stable.logo]);
  return <StableAvatar name={stable.name} logo={logo} size={size} />;
}
const place = (stable: { city: string; district: string }) => [stable.city, stable.district].filter(Boolean).join(" · ");
async function copyText(text: string) {
  try { await navigator.clipboard.writeText(text); return true; } catch { return false; }
}
/** زر نسخ يقول ما حدث، ويعرض النص لنسخه يدوياً إن منع المتصفح النسخ. */
export function CopyButton({ text, label = "نسخ الرابط" }: { text: string; label?: string }) {
  const [state, setState] = useState<"" | "done" | "manual">("");
  return (
    <>
      <button type="button" className="button outline" onClick={async () => setState((await copyText(text)) ? "done" : "manual")}>
        <Copy size={16} /> {state === "done" ? "تم النسخ" : label}
      </button>
      {state === "manual" && <p className="link-box" aria-label="الرابط للنسخ اليدوي">{text}</p>}
    </>
  );
}
export const WhatsappShare = ({ text, phone, label = "مشاركة واتساب" }: { text: string; phone?: string; label?: string }) => (
  <a className="button outline" href={whatsappShareUrl(text, phone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> {label}</a>
);

// إسطبلي: حالة الدليل (كلمة البحث، ما حُمّل، موضع التمرير) تبقى عند الرجوع من صفحة إسطبل. في الذاكرة فقط.
const directoryFilters = {service:"",openOnly:false};
const directoryMemory: { city: string; typed: string; search: string; items: PublicStable[] | null; next: unknown | null; scroll: number } =
  { city: "", typed: "", search: "", items: null, next: null, scroll: 0 };
/** دليل الإسطبلات: الصفحة المشتركة بين الإسطبلات. تُتصفح بلا تسجيل دخول، وبصفحات محدودة. */
function Directory({ onReport, memberships=[], current }: { onReport: () => void; memberships?:StableMembership[]; current?:string|null }) {
  const restored = useRef(directoryMemory.items !== null);
  const [typed, setTyped] = useState(directoryMemory.typed), [search, setSearch] = useState(directoryMemory.search);
  const [items, setItems] = useState<PublicStable[] | null>(directoryMemory.items), [next, setNext] = useState<unknown | null>(directoryMemory.next);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [city, setCity] = useState(directoryMemory.city);
  const [service,setService] = useState(directoryFilters.service), [openOnly,setOpenOnly] = useState(directoryFilters.openOnly);
  useEffect(()=>{Object.assign(directoryFilters,{service,openOnly});},[service,openOnly]);
  const shown = items?.filter(s=>(!openOnly || s.reception==="open") && (!service.trim() || (s.services.some(x=>x.name.includes(service.trim())) || (s.boardingPrice!=null && "الإيواء".includes(service.trim())))));
  const [cities, setCities] = useState<string[]>([]), [cityError, setCityError] = useState(false);
  const [attempt, retryCities] = useState(0);
  useEffect(() => {
    let active = true;
    setCityError(false);
    listPublicCities().then(names => {
      if (!active) return;
      setCities(names);
      if (directoryMemory.city && !names.includes(directoryMemory.city)) setCity("");
    }).catch(() => { if (active) setCityError(true); });
    return () => { active = false; };
  }, [attempt]);
  const formRef = useRef<HTMLFormElement>(null);
  const turn = useRef(0);
  const load = async (term: string, after?: unknown) => {
    const mine = ++turn.current;
    setBusy(true); setError("");
    try {
      const page = await listPublicStables(term, after, city);
      if (mine !== turn.current) return;
      setItems((old) => (after && old ? [...old, ...page.items] : page.items));
      setNext(page.next);
    } catch (e) {
      if (mine === turn.current) setError(after ? "تعذر تحميل المزيد. حاول مرة أخرى" : "تعذر تحميل الإسطبلات. تحقق من اتصالك ثم أعد المحاولة");
    } finally { if (mine === turn.current) setBusy(false); }
  };
  useEffect(() => {
    // العودة للدليل: ما حُمّل يُعرض كما كان دون تحميل جديد، ثم يعود موضع التمرير.
    if (restored.current) { restored.current = false; const y = directoryMemory.scroll; requestAnimationFrame(() => formRef.current?.closest("main")?.scrollTo(0, y)); return; }
    void load(search);
  }, [search, city]);
  useEffect(() => { Object.assign(directoryMemory, { typed, search, city, items, next }); }, [typed, search, city, items, next]);
  useEffect(() => {
    const main = formRef.current?.closest("main");
    const remember = () => { if (main) directoryMemory.scroll = main.scrollTop; };
    main?.addEventListener("scroll", remember, { passive: true });
    return () => main?.removeEventListener("scroll", remember);
  }, []);
  // إسطبلي: البحث بنفس الكلمة (أو بخانة فارغة) يعيد التحميل؛ كان يمسح القائمة ويبقى «جارٍ التحميل…» للأبد.
  const submit = () => {
    const term = typed.trim();
    if (term === search) void load(term);
    else { setItems(null); setSearch(term); }
  };
  return (
    <>
      <BackLink to="/" label="الرئيسية" />
      <p className="eyebrow">{BRAND.name}</p>
      <h1>الإسطبلات</h1>
      <form ref={formRef} className="directory-search" role="search" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <input type="search" aria-label="ابحث باسم الإسطبل أو المدينة" placeholder="ابحث باسم الإسطبل أو المدينة" value={typed} maxLength={40}
          onChange={(event) => { setTyped(event.target.value); if (!event.target.value.trim() && search) { setItems(null); setSearch(""); } }} />
        <button type="submit" aria-label="بحث"><Search size={18} /></button>
      </form>
      <div className="city-chips" role="group" aria-label="المدينة">
        {["", ...cities].map(name => <button type="button" key={name} aria-pressed={name === city}
          onClick={() => { if (name !== city) { setItems(null); setNext(null); setCity(name); } }}>{name || "الكل"}</button>)}
      </div>
      <label className="field"><span>الخدمة</span><input type="search" value={service} onChange={e=>setService(e.target.value)} placeholder="ابحث باسم الخدمة"/></label>
      <label className="check-row"><input type="checkbox" checked={openOnly} onChange={e=>setOpenOnly(e.target.checked)}/>فيه أماكن للإيواء</label>
      {cityError && <button className="text-link" onClick={() => retryCities(n => n + 1)}>تعذر تحميل المدن. أعد المحاولة</button>}
      <p className="muted small">مرتبة حسب المدينة ثم الاسم.</p>
      {error && <p className="notice" role="alert">{error} <button type="button" className="text-link" onClick={() => void load(search)}>إعادة المحاولة</button></p>}
      {items === null && !error && <p className="empty-state" role="status">جارٍ التحميل…</p>}
      {shown && shown.length === 0 && !next && (search || city || service || openOnly ? (
        <p className="empty-state"><b>لا نتائج</b>جرّب اسمًا آخر أو اسم المدينة.</p>
      ) : (
        <div className="empty-state">
          <b>لا إسطبلات منشورة بعد</b>أول الإسطبلات في الطريق. عندك إسطبل؟ سجّله وانشر صفحته.
          <button type="button" className="button gold" onClick={() => { startIntent.set("stable"); navigate("/"); }}>سجّل إسطبلك</button>
        </div>
      ))}
      {shown && shown.length > 0 && (
        <ul className="directory-list" aria-label="الإسطبلات المنشورة">
          {shown.map((stable) => (
            <li key={stable.id}>
              <button type="button" className="directory-card" data-stable={stable.id} onClick={() => navigate(`/s/${stable.id}`)}>
                <PublicLogo stable={stable} />
                <span>
                  <b><bdi dir="auto">{stable.name}</bdi></b>
                  <small>{place(stable)}</small>
                  {isCurrentOwnerStable(stable.id,current,memberships) && <span className="pill">إسطبلك</span>}
                  <small>{receptionLabel(stable.reception)} {stable.receptionDate && displayDate(stable.receptionDate)}</small>
                  {stable.description && <span>{stable.description}</span>}
                  {stable.boardingPrice!=null && <small>الإيواء · {displayAmount(stable.boardingPrice)} ر.س شهريًا</small>}
                  {stable.services.map(x=><small key={x.name}>{x.name} · {displayAmount(x.visitorPrice)} ر.س</small>)}
                  {stable.badges.length > 0 && <span className="badges">{stable.badges.map((badge) => <span className="pill" key={badge}>{badge}</span>)}</span>}
                </span>
              </button>
              {safeHttps(stable.mapUrl || "") && <a className="action-link" href={safeHttps(stable.mapUrl || "")} target="_blank" rel="noopener noreferrer">الموقع على الخريطة</a>}
            </li>
          ))}
        </ul>
      )}
      {items && next != null && (
        <button type="button" className="button outline" disabled={busy} onClick={() => void load(search, next)}>{busy ? "جارٍ التحميل…" : "عرض المزيد"}</button>
      )}
      <button className="text-link" onClick={onReport}>إرسال بلاغ أو اقتراح</button>
    </>
  );
}

/** «إرسال بلاغ أو اقتراح»: يصل لإدارة المنصة برقم متابعة. معرّف البلاغ يولّده المتصفح مرة واحدة فلا يتكرر عند إعادة المحاولة. */
type ReportTarget = { label: string; destination: "platform" | "stable"; stableId?: string };
function reportTargets(memberships: StableMembership[], pageId?: string): ReportTarget[] {
  const current = memberships.find(m => m.id === pageId);
  if (memberships.length) return (current ? [current] : memberships).map(m => ({
    label: m.role === "admin" ? (memberships.length > 1 && !current ? "إدارة المنصة · " + m.name : "إدارة المنصة") : "إدارة " + m.name,
    destination: m.role === "admin" ? "platform" : "stable", stableId: m.id,
  }));
  return [{ label: "إدارة المنصة", destination: "platform" },
    ...(pageId ? [{ label: "إدارة هذا الإسطبل", destination: "stable" as const, stableId: pageId }] : [])];
}
const targetKey = (t: ReportTarget) => t.destination + ":" + (t.stableId || "");

export function ReportSheet({ close, memberships }: { close: () => void; memberships: StableMembership[] }) {
  return <ReportForm targets={reportTargets(memberships)} close={close} memberPhoto />;
}

function PublicReportSheet({ session, pageId, close }: { session: LayerSession; pageId?: string; close: () => void }) {
  const { stables, membershipsReady } = session;
  const [checked, setChecked] = useState<{ index: StableMembership[]; pageId?: string; targets: ReportTarget[] }>();
  const [issue, setIssue] = useState("");
  useEffect(() => {
    if (!membershipsReady) return;
    let alive = true;
    setIssue("");
    // إذا ظهرت عضويات في الفهرس نتحقق من وثائق العضو نفسه قبل عرض الجهات.
    const lookup = stables.length ? reportMemberships(pageId) : Promise.resolve({ members:stables, pageStatus:"none" as const });
    lookup.then(({ members, pageStatus }) => {
      if (!alive) return;
      members = [...members].sort((x,y) => x.name.localeCompare(y.name,"ar") || x.id.localeCompare(y.id));
      const targets = reportTargets(members, pageStatus === "blocked" ? undefined : pageId);
      if (pageStatus === "former" && members.length && pageId) targets.push({ destination:"stable", stableId:pageId, label:"إدارة هذا الإسطبل" });
      setChecked({index:stables, pageId, targets});
    }).catch(e => { if (alive) setIssue(errorText(e)); });
    return () => { alive = false; };
  }, [membershipsReady, stables, pageId]);
  if (!checked || issue) return <Sheet title="إرسال بلاغ أو اقتراح" close={close}>
    {issue ? <p role="alert">{issue} أغلق النموذج وأعد المحاولة.</p> : <p role="status">جارٍ التحقق من عضوياتك…</p>}
    <button type="button" className="button gold" disabled>أرسل البلاغ</button>
  </Sheet>;
  return <ReportForm targets={checked.targets} ready={membershipsReady && checked.index === stables && checked.pageId === pageId} close={close} />;
}

function ReportForm({ targets, close, ready = true, memberPhoto=false }: { targets: ReportTarget[]; close: () => void; ready?: boolean; memberPhoto?:boolean }) {
  const [photo,setPhoto]=useState<string|null>(null);
  const [selection, selectTarget] = useState(() => targets.length === 1 ? targetKey(targets[0]) : "");
  const target = targets.find(t => targetKey(t) === selection);
  const [kind, setKind] = useState<ReportKind | "">("");
  const requestId = useRef(crypto.randomUUID());
  const [text, setText] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState(""), [receipt, setReceipt] = useState<{ tracking: string; label: string } | null>(null);
  const send = async () => {
    if (busy || !ready || !target) return;
    if (!kind) { setError("اختر نوع البلاغ"); return; }
    if (text.trim().length < 5) { setError("اكتب ما حدث وماذا كنت تحاول أن تفعل"); return; }
    setBusy(true); setError("");
    try {
      const { tracking } = await reportProblem(requestId.current, text.trim(), location.pathname, kind, target.destination, target.stableId, memberPhoto && target.destination==="stable" ? photo || undefined : undefined);
      setReceipt({ tracking, label: target.label });
    }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <Sheet title="إرسال بلاغ أو اقتراح" close={() => { if (!busy) close(); }}>
      {receipt ? (
        <>
          <p><b>وصل بلاغك</b></p>
          <p className="tracking" aria-label="رقم المتابعة">{receipt.tracking}</p>
          <p className="muted">وصل إلى {receipt.label}. احتفظ برقم المتابعة.</p>
          <button type="button" className="button gold" onClick={close}>تم</button>
        </>
      ) : (
        <>
          <fieldset disabled={busy || !ready} className="report-fields">
          <ReportKindSelect value={kind} onChange={setKind} />
          {memberPhoto && target?.destination==="stable" && <ImagePick label="إرفاق صورة" maxSide={1024} value={photo || ""} onChange={setPhoto} onError={setError}/>}
          {targets.length > 1 || !target ? <label className="field"><span>الجهة المستلمة</span>
            <select value={target ? selection : ""} onChange={e => selectTarget(e.target.value)}>
              <option value="" disabled>اختر الجهة المستلمة</option>
              {targets.map(t => <option key={targetKey(t)} value={targetKey(t)}>{t.label}</option>)}
            </select></label> : <p className="muted">الجهة المستلمة · {target.label}</p>}
          <label className="field">
            <span>{kind === "suggestion" ? "ما اقتراحك؟" : kind==="note" ? "ما ملاحظتك؟" : "ماذا حدث؟"}</span>
            <textarea value={text} maxLength={1000} placeholder={kind === "suggestion" ? "اكتب اقتراحك" : "صف المشكلة باختصار"} onChange={(event) => setText(event.target.value)} />
          </label>
          </fieldset>
          {error && <p className="notice" role="alert">{error}</p>}
          <button type="button" className="button gold" disabled={busy || !ready || !target} onClick={() => void send()}>{busy ? "جارٍ الإرسال…" : "أرسل البلاغ"}</button>
        </>
      )}
    </Sheet>
  );
}

/** صفحة الإسطبل العامة: معلوماته المعتمدة، خدمات الحجز للاطلاع، وأزرار الزيارة وطلب الإيواء والتواصل. */
function PublicStablePage({ id, session, requireLogin, onReport }: { onReport: () => void; id: string; session: LayerSession; requireLogin: (reason: string, then: () => void) => void }) {
  const [stable, setStable] = useState<PublicStable | null | undefined>(undefined);
  const [ask,setAsk]=useState(false),[question,setQuestion]=useState(""),[tracking,setTracking]=useState("");
  const questionId=useRef(crypto.randomUUID());
  const [cover, setCover] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setStable(undefined); setCover(""); setError("");
    getPublicStable(id).then((found) => {
      if (!alive) return;
      setStable(found);
      if (found?.cover) void publicImage(id, "cover", found.cover).then((url) => { if (alive) setCover(url); });
    }).catch(() => { if (alive) { setStable(null); setError("تعذر تحميل الصفحة. تحقق من اتصالك ثم أعد المحاولة"); } });
    return () => { alive = false; };
  }, [id]);
  if (stable === undefined) return <p className="empty-state" role="status">جارٍ التحميل…</p>;
  if (!stable)
    return (
      <div className="empty-state">
        <b>{error ? "تعذر فتح الصفحة" : "هذه الصفحة غير منشورة"}</b>
        {error || "قد يكون الإسطبل سحب صفحته. تصفح الإسطبلات المنشورة."}
        <button type="button" className="button gold" onClick={() => navigate("/stables")}>تصفح الإسطبلات</button>
      </div>
    );
  const membership = session.stables.find((x) => x.id === id);
  const currentOwner = isCurrentOwnerStable(id,session.current,session.stables);
  const link = publicPageLink(shareOrigin(), id), website = safeHttps(stable.website), mapUrl = safeHttps(stable.mapUrl || "");
  // الدخول للإسطبل: من له عضوية يفتحه كما هو؛ وغيره ينضم زائراً (بعد تسجيل الدخول) ثم يُفتح له.
  const enter = (then: "" | "request" | "wait" | "book") => {
    const run = async () => {
      if (busy) return;
      setBusy(true); setError("");
      try {
        afterEnter.set(then, id);
        if (membership) selectStable(id); else await joinAsVisitor(id);
        navigate("/");
      } catch (e) { afterEnter.set(""); setError(errorText(e)); }
      finally { setBusy(false); }
    };
    if (session.signedIn) void run();
    else requireLogin(then === "wait" || then === "request" ? "سجّل دخولك لترسل طلب إيواء خيلك لهذا الإسطبل." : "سجّل دخولك لتحجز زيارتك في هذا الإسطبل.", () => void run());
  };
  const canBook = stable.services.length > 0 && (!membership || ["visitor", "owner", "viewer"].includes(membership.role));
  const canRequest = !membership || ["visitor","owner"].includes(membership.role);
  return (
    <>
      {cover && <img className="public-cover" src={cover} alt={`صورة ${stable.name}`} />}
      {!cover && <BackLink to="/stables" label="الإسطبلات" />}
      <div className={`public-head ${cover ? "over-cover" : ""}`}>
        <PublicLogo stable={stable} size="large" />
        <div>
          <h1><bdi dir="auto">{stable.name}</bdi></h1>
          <p className="muted">{place(stable)}</p>
          {stable.badges.length > 0 && <div className="badges">{stable.badges.map((badge) => <span className="pill" key={badge}>{badge}</span>)}</div>}
        </div>
      </div>
      {cover && <BackLink to="/stables" label="الإسطبلات" />}
      <p className="public-description">{stable.description}</p>
      {currentOwner && <span className="pill">إسطبلك</span>}
      {stable.boardingPrice!=null && <p>الإيواء · {displayAmount(stable.boardingPrice)} ر.س شهريًا</p>}
      <p>{receptionLabel(stable.reception)} {stable.receptionDate && displayDate(stable.receptionDate)}</p>
      {error && <p className="notice" role="alert">{error}</p>}
      <section className="card" aria-label="خدمات الحجز">
        <h2>الخدمات</h2>
        {stable.services.length ? (
          <ul className="service-list">
            {stable.services.map((service) => (
              <li key={service.name}>
                <span><bdi dir="auto">{service.name}</bdi><small>{service.duration ? `${displayNumber(service.duration)} دقيقة` : ""}</small></span>
                <b>{service.visitorPrice > 0 ? `${displayAmount(service.visitorPrice)} ر.س` : "مجانًا"}</b>
              </li>
            ))}
          </ul>
        ) : <p className="muted">لم يضف الإسطبل خدمات حجز بعد.{stable.whatsapp || website ? " تواصل معه مباشرة." : ""}</p>}
        {stable.services.length > 0 && <p className="muted small">الأسعار للاطلاع، والحجز بعد الانضمام كزائر.</p>}
      </section>
      <section className="card public-actions" aria-label="زيارة الإسطبل والتواصل">
        <button type="button" className="button gold" disabled={busy} onClick={() => enter(canBook ? "book" : "")}>
          {/* إسطبلي: الزر لا يعد بحجز حين لا خدمات حجز. */}
          {busy ? "لحظة…" : canBook ? "احجز زيارتك" : membership ? "ادخل الإسطبل" : "انضم كزائر"}
        </button>
        {canRequest && <button type="button" className="button outline" disabled={busy || (stable.reception==="full" && !currentOwner)} onClick={() => enter(!currentOwner && stable.reception==="wait"?"wait":"request")}>{currentOwner?"＋ تسجيل خيل جديد هنا":stable.reception==="wait"?"انضم لقائمة الانتظار":stable.reception==="full"?"مكتمل حاليًا":"اطلب إيواء خيلك"}</button>}
        <button type="button" className="button outline" onClick={()=>{setError("");if(tracking){setTracking("");setQuestion("");questionId.current=crypto.randomUUID();}setAsk(true);}}>اسأل الإسطبل</button>
        {ask && <Sheet title={"اسأل "+stable.name} close={()=>{if(!busy)setAsk(false);}}>
          {tracking ? <p role="status">وصل استفسارك إلى إدارة الإسطبل. رقم المتابعة {tracking}</p> : <>
            <label className="field">استفسارك<textarea value={question} maxLength={1000} onChange={e=>setQuestion(e.target.value)}/></label>
            <button className="button" disabled={busy || question.trim().length<5} onClick={()=>{
              const send=async()=>{setBusy(true);setError("");try{
                const answer=await askPublicStable(id,questionId.current,question.trim());setTracking(answer.tracking);
              }catch(e){setError(errorText(e));}finally{setBusy(false);}};
              if(session.signedIn) void send();else requireLogin("سجّل دخولك لترسل استفسارك إلى الإسطبل.",()=>void send());
            }}>إرسال داخل التطبيق</button>
            {stable.whatsapp && <a className="button outline" href={whatsappShareUrl(question,stable.whatsapp)} target="_blank" rel="noopener noreferrer">اسأل عبر واتساب</a>}
            <p className="muted">عند الإرسال عبر واتساب يظهر رقمك للإسطبل.</p>
            {error && <p role="alert">{error}</p>}
          </>}
        </Sheet>}
        {stable.whatsapp && (
          <a className="button outline" href={whatsappChatUrl(stable.whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> تواصل عبر واتساب</a>
        )}
        {mapUrl && <a className="action-link" href={mapUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} /> الموقع على الخريطة</a>}
        {website && <a className="action-link" href={website} target="_blank" rel="noopener noreferrer">موقع الإسطبل</a>}
      </section>
      <section className="card" aria-label="مشاركة الصفحة">
        <h2>شارك الصفحة</h2>
        <CopyButton text={link} />
        <WhatsappShare text={sharePageMessage(stable.name, link)} />
      </section>
      <p className="center">
        <button type="button" className="text-link" onClick={onReport}>إرسال بلاغ أو اقتراح</button>
      </p>
      <TermsPublic stableId={id} />
    </>
  );
}

/** فتح رابط دعوة: قبل الدخول يظهر اسم الإسطبل فقط، وبعد الدخول شاشة تأكيد ثم الانضمام. المعاينة لا تستهلك الدعوة. */
function InviteScreen({ token, session, onLogin }: { token: string; session: LayerSession; onLogin: (reason: string) => void }) {
  const [preview, setPreview] = useState<{ valid: boolean; stableName?: string; role?: string; terms?: { text: string; version: number } } | null>(null);
  const [consent, setConsent] = useState<Consent>(NO_TERMS);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [reentry, setReentry] = useState<"" | "trying" | "no">("");
  useEffect(() => {
    let alive = true;
    setPreview(null); setFailed(false);
    // إسطبلي: تعذر الاتصال ليس «رابطاً غير صالح»: رسالة اتصال وزر إعادة المحاولة.
    previewInvite(token).then((result) => { if (alive) setPreview(result); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
  }, [token, attempt]);
  // إسطبلي: من قبل الدعوة نفسها سابقاً ثم فتح رابطها من جديد وهو مسجل الدخول: يدخل إسطبله (الخادم يقبلها له وحده بلا تكرار).
  useEffect(() => {
    if (!preview || preview.valid || !session.signedIn || reentry) return;
    setReentry("trying");
    acceptInvite(token).then(() => navigate("/", true)).catch(() => setReentry("no"));
  }, [preview, session.signedIn]);
  if (failed)
    return (
      <div className="empty-state">
        <b>تعذر فتح الدعوة</b>تحقق من اتصالك بالإنترنت ثم أعد المحاولة.
        <button type="button" className="button gold" onClick={() => setAttempt((n) => n + 1)}>إعادة المحاولة</button>
      </div>
    );
  if (!preview || reentry === "trying") return <p className="empty-state" role="status">جارٍ فتح الدعوة…</p>;
  if (!preview.valid)
    return (
      <div className="empty-state">
        <b>هذا الرابط لم يعد صالحًا</b>الدعوة استُخدمت أو انتهت مدتها أو ألغاها الإسطبل. اطلب من إسطبلك رابطًا جديدًا.
        {session.signedIn && session.stables.length > 0
          ? <button type="button" className="button gold" onClick={() => navigate("/")}>ادخل إسطبلك</button>
          : <button type="button" className="button gold" onClick={() => navigate("/")}>الصفحة الرئيسية</button>}
      </div>
    );
  const role = INVITE_ROLE_LABELS[preview.role || ""] || "عضو";
  // إسطبلي: مالك الخيل يوافق على شروط الإيواء قبل قبول الدعوة.
  const ownerTerms = preview.role === "owner" && !!preview.terms;
  const accept = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try { await acceptInvite(token, ownerTerms ? consent.version : 0); navigate("/", true); }
    catch (e) { setError(errorText(e)); setBusy(false); }
  };
  return (
    <div className="invite-hero">
      <StableAvatar name={preview.stableName || ""} size="large" />
      <p className="eyebrow">دعوة عبر {BRAND.name}</p>
      <h1><bdi dir="auto">{preview.stableName}</bdi></h1>
      <p>يدعوك هذا الإسطبل للانضمام إليه: <b>{role}</b>.</p>
      {session.signedIn ? (
        <>
          <p className="muted">ستنضم بحسابك <bdi dir="ltr" className="ltr">{session.email}</bdi></p>
          {error && <p className="notice" role="alert">{error}</p>}
          {ownerTerms && <TermsConsent kind="boarding" given={preview.terms} onChange={setConsent} />}
          <button type="button" className="button gold" disabled={busy || (ownerTerms && !consent.ready)} onClick={() => void accept()}>{busy ? "جارٍ الانضمام…" : "قبول الدعوة والدخول"}</button>
          <button type="button" className="text-link" disabled={busy} onClick={() => void logout()}>الدخول بحساب آخر</button>
        </>
      ) : (
        <>
          <p className="muted">سجّل دخولك، ثم أكّد الانضمام.</p>
          <button type="button" className="button gold" disabled={session.restoring} onClick={() => onLogin("سجّل دخولك لقبول دعوة الإسطبل.")}>تسجيل الدخول للمتابعة</button>
          {isInAppBrowser(navigator.userAgent, Capacitor.isNativePlatform()) && <p className="notice">فتحت الرابط من داخل تطبيق آخر؟ إذا ما اشتغل الدخول افتحه في Safari أو Chrome.</p>}
        </>
      )}
    </div>
  );
}

function AboutPage({ onReport }: { onReport: () => void }) {
  const [line, setLine] = useState("");
  useEffect(() => { let alive = true; void aboutTransparency().then((text) => { if (alive) setLine(text); }); return () => { alive = false; }; }, []);
  return (
    <>
      <BackLink to="/" label="الرئيسية" />
      <img className="welcome-seal" src="/brand/seal-512.png" alt={`ختم ${BRAND.name}`} />
      <h1>عن {BRAND.name}</h1>
      <p className="muted">{BRAND.tagline}</p>
      <section className="card">
        <p>مالك الإسطبل يدير خيله وملاكه وحساباته وخدماته في مساحة خاصة بإسطبله، لا يراها إسطبل آخر.</p>
        <p>مالك الخيل يتابع خيله وحسابه برابط دعوة من إسطبله، أو يطلب إيواء خيله من صفحة الإسطبل.</p>
        <p>والزائر يتصفح الإسطبلات وخدماتها ويحجز زيارته.</p>
      </section>
      <section className="card" aria-label="الشفافية">
        <h2>الشفافية</h2>
        <p className="public-description">{line || "…"}</p>
      </section>
      <button type="button" className="button outline" onClick={onReport}>إرسال بلاغ أو اقتراح</button>
      <p className="muted small center">الصور من ويكيميديا كومنز (ملك عام و CC0)، ومنها صور للمصوّر OliverSeitz.</p>
    </>
  );
}

/** كل مسارات ما قبل الدخول. platform تُمرَّر من التطبيق كي لا تُحمَّل لوحة المشرف إلا لمن يفتحها. */
export function LayerRoutes({ route, theme, session, platform, navigation }: { navigation?:ReactNode; route: Exclude<Route, { name: "home" }>; theme: string; session: LayerSession; platform: ReactNode }) {
  const [reportAt, setReportAt] = useState<string>(() => history.state?.reportAt || "");
  const [loginReason, setLoginReason] = useState<string | null>(null);
  // ما طلبه الزائر قبل تسجيل الدخول يُنفَّذ مرة واحدة بعد أن يدخل (في نفس الصفحة).
  const pending = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (session.signedIn && pending.current) { const run = pending.current; pending.current = null; run(); }
  }, [session.signedIn]);
  const requireLogin = (reason: string, then: () => void) => { pending.current = then; setLoginReason(reason); };
  // من أغلق نافذة الدخول بلا دخول يُنسى ما طلبه، فلا يُنفَّذ لاحقاً من غير قصد.
  const closeReport = () => {
    history.replaceState({ ...history.state, reportAt: "" }, "");
    setReportAt("");
  };
  const openReport = () => {
    history.replaceState({ ...history.state, reportAt: location.pathname }, "");
    setReportAt(location.pathname);
    if (!session.signedIn) setLoginReason("سجّل دخولك لإرسال البلاغ.");
  };
  const close = (signedIn: boolean) => {
    setLoginReason(null);
    if (!signedIn) { pending.current = null; closeReport(); }
  };
  return (
    <LayerShell navigation={navigation} theme={theme} session={session} onLogin={() => { pending.current = null; setLoginReason(""); }}>
      {route.name === "stables" && <Directory onReport={openReport} memberships={session.stables} current={session.current}/>}
      {reportAt === location.pathname && session.signedIn && <PublicReportSheet key={session.uid + ":" + reportAt} session={session} pageId={route.name === "stable" && !session.disabledStableIds?.includes(route.id) ? route.id : undefined} close={closeReport} />}
      {route.name === "stable" && <PublicStablePage onReport={openReport} key={route.id} id={route.id} session={session} requireLogin={requireLogin} />}
      {route.name === "invite" && <InviteScreen key={route.token} token={route.token} session={session} onLogin={(reason) => { pending.current = null; setLoginReason(reason); }} />}
      {route.name === "about" && <AboutPage onReport={openReport} />}
      {route.name === "platform" && (session.signedIn ? platform : (
        <div className="invite-hero">
          <img className="welcome-seal" src="/brand/seal-512.png" alt={`ختم ${BRAND.name}`} />
          <h1>إدارة المنصة</h1>
          <p className="muted">هذه الصفحة لإدارة {BRAND.name}. سجّل دخولك بحساب المشرف.</p>
          <button type="button" className="button gold" disabled={session.restoring} onClick={() => setLoginReason("سجّل دخولك بحساب مشرف المنصة.")}>تسجيل الدخول</button>
        </div>
      ))}
      {loginReason !== null && !session.signedIn && <LoginDialog reason={loginReason || undefined} close={close} />}
    </LayerShell>
  );
}
