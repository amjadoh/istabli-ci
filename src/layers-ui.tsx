import { DarkHeader } from "./dark-header";
import { LegalLinks, LegalPage } from "./legal-pages";
import { BrandSiteLogo } from "./brand-logo";
import { KnowledgePage } from "./knowledge";
import { BrandHomeLink, followSiteLink, SiteBar, SiteFooter } from "./public-site";
import { systemLabel } from "./i18n";
import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
import {BADGES_VISIBLE,receptionLabel} from "../functions/src/layer-text";
import { reportTargets, type ReportTarget } from "./report-targets";
import { ReportKindSelect } from "./report-kind";
import { useGuardedWindow, type CloseWindow } from "./report-dialog";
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
  deleteOwnAccount, askPublicStable, acceptInvite, aboutTransparency, getPublicStable, joinAsVisitor, visitorAllowed, listPublicCities, listPublicStables, previewInvite, publicImage,
  reportMemberships, reportProblem, type PublicStable,
} from "./layer-service";
import {
  INVITE_ROLE_LABELS, isInAppBrowser, publicPageLink, safeHttps, shareOrigin, sharePageMessage, whatsappChatUrl,
  whatsappShareUrl, type Route,
  isCurrentOwnerStable,
} from "./layer-links";
import { afterEnter, navigate, startIntent } from "./router";
import { openInvite } from "./app-link";
import { IMAGE_ACCEPT, resizeImage } from "./image-resize";
import { displayAmount, displayDate, displayNumber } from "./format";
import { TermsConsent, TermsPublic, NO_TERMS, type Consent } from "./terms-ui";
import { StableAvatar } from "./stable-avatar";
import "./layers.css";
import { ConstructionBanner } from "./construction-banner";

export type LayerSession = { uid: string; email: string; signedIn: boolean; restoring: boolean; membershipsReady: boolean; current?:string|null; disabledStableIds?: string[]; stables: StableMembership[] };

/** اختيار صورة وتصغيرها في المتصفح. يعيد data URL جاهزاً للإرسال، أو null عند الإزالة. */
export function ImagePick({ label, value, maxSide, hint, onChange, onError }: {
  label: string; value: string; maxSide: number; hint?: string; onChange: (image: string | null) => void; onError: (message: string) => void;
}) {
  const [busy, setBusy] = useState(false);
  return (
    <div className="image-pick">
      <label>
        <ImagePlus size={16} />
        {busy ? t("preparingPhoto") : value ? t("layersuiText3", {value1: label}) : t("layersuiText2", {value1: label})}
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
      {value && <button type="button" onClick={() => onChange(null)}><Trash2 size={15} /> {t("remove")}</button>}
      {hint && <small>{hint}</small>}
    </div>
  );
}
export function Sheet({ title, close, children, guard = true }: { title: string; close: CloseWindow; children: ReactNode; /** false: نافذة الدخول؛ لا تسأل عن المكتوب. */ guard?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); return () => ref.current?.close(); }, []);
  const { ask, request } = useGuardedWindow(ref, close, guard);
  return (
    <dialog ref={ref} dir={interfaceDirection} aria-label={title} onCancel={(event) => { event.preventDefault(); request(); }}>
      <div className="modal-heading">
        <h2>{title}</h2>
        <button className="icon-button" onClick={request} aria-label={t("close")}><X /></button>
      </div>
      <div className="modal-body">{ask}{children}</div>
    </dialog>
  );
}
/** الدخول من شاشات ما قبل الدخول (شاشة الدخول الواحدة في sign-in-ui.tsx). يبقى المستخدم في نفس المسار بعد الدخول. */
export function LoginDialog({ close, reason, register = false }: { close: (signedIn: boolean) => void; reason?: string; /** فُتحت من «سجّل إسطبلك». */ register?: boolean }) {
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
  // إسطبلي (الجولة ٣٣، D-02): «سجّل إسطبلك» (نية «إسطبل» بلا سبب دخول آخر) يفتح «إنشاء حساب جديد» وملاحظة «أنشئ حسابك أولًا، ثم أنشئ إسطبلك».
  // (الجولة ٣٣ الإصلاح): الوضع من الزر الذي فتح النافذة لا من نية محفوظة، فزر «تسجيل الدخول» يفتح وضع الدخول دائمًا.
  const [registerFirst] = useState(() => !reason && register);
  return (
    <Sheet title={t("signIn2")} guard={false} close={() => { if (busy || working) return false; close(false); }}>
      <SignInPanel
        initialMode={registerFirst ? "register" : "signin"} registerNote={registerFirst ? t("createAccountThenStable") : undefined}
        intro={reason || t("signInToContinue2")}
        disabled={busy} notice={error} onBusy={setWorking} onDone={() => close(true)}
        onDemo={(account) => loginDemo(account)}
        biometric={deviceAccount && biometric.biometric && (
          <BiometricLoginOption account={deviceAccount} busy={busy || working} onLogin={() => void enter(biometricLogin)} onOther={() => void otherAccount()} />
        )}
      />
    </Sheet>
  );
}

/** إسطبلي (العطل 11): قسم «حسابي» في صفحة «إدارة المنصة». زر «حسابي» في الرأس ينتقل إليه إن كانت مفتوحة، بدل أن يعيد فتح الصفحة نفسها. */
export const PLATFORM_ACCOUNT = "platform-account";
export const openMyAccount = (page: { getElementById: (id: string) => { scrollIntoView: (o?: ScrollIntoViewOptions) => void } | null } = document) => {
  const own = page.getElementById(PLATFORM_ACCOUNT);
  if (own) own.scrollIntoView({ behavior: "smooth", block: "start" }); else navigate("/");
};
/** إطار شاشات ما قبل الدخول: رأس بهوية إسطبلي وزر الدخول أو الحساب. */
function LayerShell({ theme, session, onLogin, onStart, children, navigation, site = "", mobile = false, onHome, onAccount, account, accountMenu, page }: { /** سرج (D-144): جرس العضو وإسطبله وقائمته كرأس التطبيق؛ من لم يفتح إسطبلًا يبقى له «حسابي». */ account?: ReactNode; accountMenu?: ReactNode; navigation?:ReactNode; /** إسطبلي (D-144): الصفحة التي هي تبويب في الشريط (الدليل): لها رأس الصفحات بالصورة والعنوان. */ page?: string; theme: string; session: LayerSession; onLogin: () => void; onStart: () => void; children: ReactNode; site?: string | null; mobile?: boolean; onHome?: () => void; onAccount?: () => void }) {
  // إسطبلي: site ليس null في المتصفح قبل الدخول فقط (الموقع): روابط الرأس أو قائمة ☰ على الجوال، والتذييل الغني في آخر كل صفحة عامة.
  // التطبيق الأصلي وما بعد الدخول كما هما.
  const visitor = site !== null && !session.signedIn && !session.restoring;
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir={interfaceDirection}>
      {!session.signedIn && <ConstructionBanner />}
      <DarkHeader />
      <header>
        <div className="brand">
          {/* إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار مقصوص»): الشعار المعتمد الكامل وحده (كانت العلامة المقصوصة وبجانبها
              «إسطبلي» و«STABLY» نصًا، والاسمان داخل الشعار الكامل فلا يتكرران). وبطلبه ٣ ديسمبر صار رابطًا (BrandHomeLink) كرأس التطبيق:
              الزائر إلى ‎/‎ كرابط «الرئيسية» في الموقع، والداخل إلى أول تبويب في شريطه (onHome من App). اسمه للقارئ الصوتي في aria-label. */}
          <BrandHomeLink onHome={session.signedIn ? onHome : undefined} />
        </div>
        {visitor ? <SiteBar current={site || ""} mobile={mobile} onLogin={onLogin} onStart={onStart} /> : account ? account : session.signedIn ? (
          <button type="button" className="header-login" onClick={() => (onAccount || openMyAccount)()}>{t("myAccount")} <ChevronLeft size={16} /></button>
        ) : session.restoring ? null : (
          <button type="button" className="header-login" onClick={onLogin}>{t("signIn2")}</button>
        )}
      </header>
      {accountMenu}
      <main><div className="content layer" data-page={page}>{children}</div>{visitor && <SiteFooter mobile={mobile} />}</main>
      {navigation}
    </div>
  );
}
const BackLink = ({ to, label }: { to: string; label: string }) => (
  <button type="button" className="text-link layer-back" onClick={() => navigate(to)}><ArrowRight size={15} /> {label}</button>
);
export function PublicLogo({ stable, size = "" }: { stable: PublicStable; size?: "" | "small" | "large" }) {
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
export function CopyButton({ text, label = t("copyLink") }: { text: string; label?: string }) {
  const [state, setState] = useState<"" | "done" | "manual">("");
  return (
    <>
      <button type="button" className="button outline" onClick={async () => setState((await copyText(text)) ? "done" : "manual")}>
        <Copy size={16} /> {state === "done" ? t("copied") : label}
      </button>
      {state === "manual" && <p className="link-box" aria-label={t("linkToCopyManually")}>{text}</p>}
    </>
  );
}
export const WhatsappShare = ({ text, phone, label = t("shareViaWhatsapp") }: { text: string; phone?: string; label?: string }) => (
  <a className="button outline" href={whatsappShareUrl(text, phone)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> {label}</a>
);

// إسطبلي: حالة الدليل (كلمة البحث، ما حُمّل، موضع التمرير) تبقى عند الرجوع من صفحة إسطبل. في الذاكرة فقط.
const directoryFilters = {service:"",openOnly:false};
const directoryMemory: { city: string; typed: string; search: string; items: PublicStable[] | null; next: unknown | null; scroll: number } =
  { city: "", typed: "", search: "", items: null, next: null, scroll: 0 };
/** دليل الإسطبلات: الصفحة المشتركة بين الإسطبلات. تُتصفح بلا تسجيل دخول، وبصفحات محدودة. */
function Directory({ onReport, onStart, memberships=[], current, isTab = false }: { /** سرج (T-141): الدليل تبويب في شريط هذا المستخدم، فلا يحتاج «الرئيسية» ليرجع. */ isTab?: boolean; onReport: () => void; /** «سجّل إسطبلك»: نافذة الدخول بنية «إسطبل». */ onStart: () => void; memberships?:StableMembership[]; current?:string|null }) {
  const restored = useRef(directoryMemory.items !== null);
  const [typed, setTyped] = useState(directoryMemory.typed), [search, setSearch] = useState(directoryMemory.search);
  const [items, setItems] = useState<PublicStable[] | null>(directoryMemory.items), [next, setNext] = useState<unknown | null>(directoryMemory.next);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const [city, setCity] = useState(directoryMemory.city);
  const [service,setService] = useState(directoryFilters.service), [openOnly,setOpenOnly] = useState(directoryFilters.openOnly);
  useEffect(()=>{Object.assign(directoryFilters,{service,openOnly});},[service,openOnly]);
  const shown = items?.filter(s=>(!openOnly || s.reception==="open") && (!service.trim() || (s.services.some(x=>x.name.includes(service.trim())) || (s.boardingPrice!=null && t("boarding2").includes(service.trim())))));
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
      if (mine === turn.current) setError(after ? t("unableToLoadMoreTryAgain") : t("unableToLoadStablesCheckYourConnection"));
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
      {!isTab && <BackLink to="/" label={t("home")} />}
      <div className="section-heading"><div>
        <p className="eyebrow"><bdi dir="auto">{BRAND.name}</bdi></p>
        <h1 className="is-long">{t("stableDirectory")}</h1>
      </div></div>
      <form ref={formRef} className="directory-search" role="search" onSubmit={(event) => { event.preventDefault(); submit(); }}>
        <input type="search" aria-label={t("searchByStableNameOrCity")} placeholder={t("searchByStableNameOrCity")} value={typed} maxLength={40}
          onChange={(event) => { setTyped(event.target.value); if (!event.target.value.trim() && search) { setItems(null); setSearch(""); } }} />
        <button type="submit" aria-label={t("search2")}><Search size={18} /></button>
      </form>
      <div className="city-chips" role="group" aria-label={t("city")}>
        {["", ...cities].map(name => <button type="button" key={name} aria-pressed={name === city}
          onClick={() => { if (name !== city) { setItems(null); setNext(null); setCity(name); } }}>{name || t("all")}</button>)}
      </div>
      <label className="field"><span>{t("service")}</span><input type="search" value={service} onChange={e=>setService(e.target.value)} placeholder={t("searchByServiceName")}/></label>
      <label className="check-row"><input type="checkbox" checked={openOnly} onChange={e=>setOpenOnly(e.target.checked)}/>{t("boardingSpacesAvailable")}</label>
      {cityError && <button className="text-link" onClick={() => retryCities(n => n + 1)}>{t("unableToLoadCitiesTryAgain")}</button>}
      <p className="muted small">{t("sortedByCityThenName")}</p>
      {error && <p className="notice error" role="alert">{error} <button type="button" className="text-link" onClick={() => void load(search)}>{t("retry")}</button></p>}
      {items === null && !error && <p className="empty-state" role="status">{t("loading")}</p>}
      {shown && shown.length === 0 && !next && (search || city || service || openOnly ? (
        <p className="empty-state"><b>{t("noResults")}</b>{service.trim() || openOnly ? t("noResultsWithFilters", { spaces: t("boardingSpacesAvailable") }) : t("tryADifferentNameOrCity")}</p>
      ) : (
        <div className="empty-state">
          <b>{t("noPublishedStablesYet")}</b>{t("haveAStableRegisterItAndPublish")}
          {/* إسطبلي (الجولة ٣٣، D-02): «سجّل إسطبلك» يفتح نافذة الدخول بنية «إسطبل» (كان ينتقل إلى ‎/‎ فلا يفتح شيئًا). */}
          <button type="button" className="button gold" onClick={onStart}>{t("registerYourStable")}</button>
        </div>
      ))}
      {/* إسطبلي (الجولة ٣٣، D-04): الفلتران على ما حُمّل وحده؛ إن لم يطابق شيء وهناك صفحة تالية يُقال ذلك بدل قائمة فارغة صامتة. */}
      {shown && shown.length === 0 && next != null && <p className="empty-state" role="status">{t("noMatchesShownYet", { more: t("showMore") })}</p>}
      {shown && shown.length > 0 && (
        <ul className="directory-list" aria-label={t("publishedStables")}>
          {shown.map((stable) => (
            <li key={stable.id}>
              <a className="directory-card" href={`/s/${stable.id}`} data-stable={stable.id} onClick={followSiteLink}>
                <PublicLogo stable={stable} />
                <span>
                  <b><bdi dir="auto">{stable.name}</bdi></b>
                  <small>{place(stable)}</small>
                  {isCurrentOwnerStable(stable.id,current,memberships) && <span className="pill">{t("yourStable")}</span>}
                  <small>{systemLabel(receptionLabel(stable.reception))} {stable.receptionDate && t("receptionSince", {date: displayDate(stable.receptionDate)})}</small>
                  {stable.description && <span><bdi dir="auto">{stable.description}</bdi></span>}
                  {stable.boardingPrice!=null && <small>{t("boarding4")} {displayAmount(stable.boardingPrice)} {t("sarMonthly")}</small>}
                  {stable.services.map(x=><small key={x.name}><bdi dir="auto">{x.name}</bdi> · {displayAmount(x.visitorPrice)}{t("sar2")}</small>)}
                  {BADGES_VISIBLE && stable.badges.length > 0 && <span className="badges">{stable.badges.map((badge) => <span className="pill" key={badge}>{badge}</span>)}</span>}
                </span>
              </a>
              {safeHttps(stable.mapUrl || "") && <a className="action-link" href={safeHttps(stable.mapUrl || "")} target="_blank" rel="noopener noreferrer">{t("viewOnMap")}</a>}
            </li>
          ))}
        </ul>
      )}
      {items && next != null && (
        <button type="button" className="button outline" disabled={busy} onClick={() => void load(search, next)}>{busy ? t("loading") : t("showMore")}</button>
      )}
      <button className="text-link" onClick={onReport}>{t("sendAReportOrSuggestion")}</button>
    </>
  );
}

/** «إرسال بلاغ أو ملاحظة»: يصل لإدارة المنصة برقم متابعة. معرّف البلاغ يولّده المتصفح مرة واحدة فلا يتكرر عند إعادة المحاولة. */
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
      if (pageStatus === "former" && members.length && pageId) targets.push({ destination:"stable", stableId:pageId, label:t("thisStableSManagement") });
      setChecked({index:stables, pageId, targets});
    }).catch(e => { if (alive) setIssue(errorText(e)); });
    return () => { alive = false; };
  }, [membershipsReady, stables, pageId]);
  if (!checked || issue) return <Sheet title={t("sendAReportOrSuggestion")} close={close}>
    {issue ? <p className="notice error" role="alert">{issue} {t("closeTheFormAndTryAgain")}</p> : <p role="status">{t("checkingYourMemberships")}</p>}
    <button type="button" className="button gold" disabled>{t("sendReport")}</button>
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
    if (!kind) { setError(t("chooseReportType")); return; }
    if (text.trim().length < 5) { setError(t("describeWhatHappenedAndWhatYouWere")); return; }
    setBusy(true); setError("");
    try {
      const { tracking } = await reportProblem(requestId.current, text.trim(), location.pathname, kind, target.destination, target.stableId, memberPhoto && target.destination==="stable" ? photo || undefined : undefined);
      setReceipt({ tracking, label: target.label });
    }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <Sheet title={t("sendAReportOrSuggestion")} close={() => { if (busy) return false; close(); }}>
      {receipt ? (
        <>
          <p><b>{t("reportReceived")}</b></p>
          <p className="tracking" aria-label={t("trackingNumber")}>{receipt.tracking}</p>
          <p className="muted">{t("deliveredTo")} {receipt.label}{t("keepYourTrackingNumber")}</p>
          <button type="button" className="button gold" onClick={close}>{t("done2")}</button>
        </>
      ) : (
        <>
          <fieldset disabled={busy || !ready} className="report-fields">
          <ReportKindSelect value={kind} onChange={setKind} />
          {memberPhoto && target?.destination==="stable" && <ImagePick label={t("attachImage")} maxSide={1024} value={photo || ""} onChange={setPhoto} onError={setError}/>}
          {targets.length > 1 || !target ? <label className="field"><span>{t("recipient2")}</span>
            <select value={target ? selection : ""} onChange={e => selectTarget(e.target.value)}>
              <option value="" disabled>{t("chooseARecipient")}</option>
              {targets.map(t => <option key={targetKey(t)} value={targetKey(t)}>{t.label}</option>)}
            </select>{targets.some(x => x.destination === "platform") && targets.some(x => x.destination === "stable") && <small className="muted">{t("reportRecipientHint")}</small>}</label> : <p className="muted">{t("recipient")} {target.label}</p>}
          <label className="field">
            <span>{kind === "suggestion" ? t("whatDoYouSuggest") : kind==="note" ? t("whatDidYouNotice") : t("whatHappened")}</span>
            <textarea value={text} maxLength={1000} placeholder={kind === "suggestion" ? t("enterYourSuggestion") : t("brieflyDescribeTheIssue")} onChange={(event) => setText(event.target.value)} />
          </label>
          </fieldset>
          {error && <p className="notice error" role="alert">{error}</p>}
          <button type="button" className="button gold" disabled={busy || !ready || !target} onClick={() => void send()}>{busy ? t("sending") : t("sendReport")}</button>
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
  const [allowed, setAllowed] = useState({ booking: true, boarding: true });
  const [cover, setCover] = useState(""), [busy, setBusy] = useState(false), [error, setError] = useState("");
  useEffect(() => {
    let alive = true;
    setStable(undefined); setCover(""); setError("");
    Promise.all([getPublicStable(id), visitorAllowed()]).then(([found, open]) => {
      if (!alive) return;
      setAllowed(open);
      setStable(found);
      if (found?.cover) void publicImage(id, "cover", found.cover).then((url) => { if (alive) setCover(url); });
    }).catch(() => { if (alive) { setStable(null); setError(t("unableToLoadPageCheckYourConnection")); } });
    return () => { alive = false; };
  }, [id]);
  if (stable === undefined) return <p className="empty-state" role="status">{t("loading")}</p>;
  if (!stable)
    return (
      <><div className="section-heading"><div><h1 className="is-long">{error ? t("unableToOpenPage") : t("thisPageIsUnpublished")}</h1></div></div><div className="empty-state">
        {error || t("theStableMayHaveWithdrawnItsPage")}
        <button type="button" className="button gold" onClick={() => navigate("/stables")}>{t("browseStables")}</button>
      </div></>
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
    else requireLogin(then === "wait" || then === "request" ? t("signInToRequestBoardingAtThis") : t("signInToBookAVisitAt"), () => void run());
  };
  // إسطبلي (D-130): زر يوقفه مفتاح الزائر لا يظهر له ولا لمن سينضم زائرًا.
  const asVisitor = !membership || membership.role === "visitor";
  const canBook = stable.services.length > 0 && (!asVisitor || allowed.booking) && (!membership || ["visitor", "owner", "viewer"].includes(membership.role));
  const canRequest = asVisitor ? allowed.boarding : ["owner","viewer"].includes(membership!.role);
  return (
    <>
      {cover && <img className="public-cover" src={cover} alt={t("financeuiText7", {value1: stable.name})} />}
      {!cover && <BackLink to="/stables" label={t("stableDirectory")} />}
      <div className={`public-head ${cover ? "over-cover" : "section-heading"}`}>
        <PublicLogo stable={stable} size="large" />
        <div>
          <h1><bdi dir="auto">{stable.name}</bdi></h1>
          <p className="muted">{place(stable)}</p>
          {BADGES_VISIBLE && stable.badges.length > 0 && <div className="badges">{stable.badges.map((badge) => <span className="pill" key={badge}>{badge}</span>)}</div>}
        </div>
      </div>
      {cover && <BackLink to="/stables" label={t("stableDirectory")} />}
      <p className="public-description" dir="auto">{stable.description}</p>
      {currentOwner && <span className="pill">{t("yourStable")}</span>}
      {stable.boardingPrice!=null && <p>{t("boarding4")} {displayAmount(stable.boardingPrice)} {t("sarMonthly")}</p>}
      {/* إسطبلي (الجولة ٣٢، N-01): التاريخ بعد حالة الاستقبال له تسمية: «· منذ {التاريخ}». */}
      <p>{systemLabel(receptionLabel(stable.reception))} {stable.receptionDate && t("receptionSince", {date: displayDate(stable.receptionDate)})}</p>
      {error && <p className="notice error" role="alert">{error}</p>}
      <section className="card" aria-label={t("bookableServices")}>
        <h2>{t("services")}</h2>
        {stable.services.length ? (
          <ul className="service-list">
            {stable.services.map((service) => (
              <li key={service.name}>
                <span><bdi dir="auto">{service.name}</bdi><small>{service.duration ? t("servicesuiText13", {value1: displayNumber(service.duration)}) : ""}</small></span>
                <b>{service.visitorPrice > 0 ? t("AppText11", {value1: displayAmount(service.visitorPrice)}) : t("free3")}</b>
              </li>
            ))}
          </ul>
        ) : <p className="muted">{t("theStableHasYetToAddBookable")}{stable.whatsapp || website ? t("contactTheStableDirectly") : ""}</p>}
        {canBook && <p className="muted small">{t("viewPricesHereJoinAsAVisitor")}</p>}
      </section>
      <section className="card public-actions" aria-label={t("stableVisitsAndContact")}>
        <button type="button" className="button gold" disabled={busy} onClick={() => enter(canBook ? "book" : "")}>
          {/* إسطبلي: الزر لا يعد بحجز حين لا خدمات حجز. */}
          {busy ? t("oneMoment") : canBook ? t("bookYourVisit") : membership ? t("enterStable") : t("joinAsAVisitor")}
        </button>
        {canRequest && <button type="button" className="button outline" disabled={busy || (stable.reception==="full" && !currentOwner)} onClick={() => enter(!currentOwner && stable.reception==="wait"?"wait":"request")}>{currentOwner?t("registerANewHorseHere"):stable.reception==="wait"?t("joinWaitingList2"):stable.reception==="full"?t("currentlyFull"):t("requestBoarding2")}</button>}
        <button type="button" className="button outline" onClick={()=>{setError("");if(tracking){setTracking("");setQuestion("");questionId.current=crypto.randomUUID();}setAsk(true);}}>{t("askTheStable")}</button>
        {ask && <Sheet title={t("ask")+stable.name} close={()=>{if(busy)return false;setAsk(false);}}>
          {tracking ? <><p role="status">{t("theStableReceivedYourQuestionTrackingNumber")} {tracking}</p><p className="muted">{membership ? t("questionReplyArrives") : t("questionReplyNeedsJoin")}</p></> : <>
            <label className="field">{t("yourQuestion")}<textarea value={question} maxLength={1000} onChange={e=>setQuestion(e.target.value)}/>{question.trim().length<5 && <small className="muted">{t("signinuiText2",{value1:displayNumber(5)})}</small>}</label>
            <button className="button" disabled={busy || question.trim().length<5} onClick={()=>{
              const send=async()=>{setBusy(true);setError("");try{
                const answer=await askPublicStable(id,questionId.current,question.trim());setTracking(answer.tracking);
              }catch(e){setError(errorText(e));}finally{setBusy(false);}};
              if(session.signedIn) void send();else requireLogin(t("signInToSendTheStableYour"),()=>void send());
            }}>{t("sendInTheApp")}</button>
            {stable.whatsapp && <a className="button outline" href={whatsappShareUrl(question,stable.whatsapp)} target="_blank" rel="noopener noreferrer">{t("askOnWhatsapp")}</a>}
            {stable.whatsapp && <p className="muted">{t("theStableWillSeeYourNumberWhen")}</p>}
            {error && <p className="notice error" role="alert">{error}</p>}
          </>}
        </Sheet>}
        {stable.whatsapp && (
          <a className="button outline" href={whatsappChatUrl(stable.whatsapp)} target="_blank" rel="noopener noreferrer"><MessageCircle size={16} /> {t("contactViaWhatsapp")}</a>
        )}
        {mapUrl && <a className="action-link" href={mapUrl} target="_blank" rel="noopener noreferrer"><MapPin size={16} /> {t("viewOnMap")}</a>}
        {/* إسطبلي (الجولة ٣٣، D-08): رابط الموقع الإلكتروني «الموقع الإلكتروني» (كان «موقع الإسطبل»، وهو اسم الخريطة في الإنشاء). */}
        {website && <a className="action-link" href={website} target="_blank" rel="noopener noreferrer">{t("stableWebsite")}</a>}
      </section>
      <section className="card" aria-label={t("sharePage")}>
        <h2>{t("shareThisPage")}</h2>
        <CopyButton text={link} />
        <WhatsappShare text={sharePageMessage(stable.name, link)} />
      </section>
      <p className="center">
        <button type="button" className="text-link" onClick={onReport}>{t("sendAReportOrSuggestion")}</button>
      </p>
      <TermsPublic stableId={id} />
    </>
  );
}

/** فتح رابط دعوة: قبل الدخول يظهر اسم الإسطبل فقط، وبعد الدخول شاشة تأكيد ثم الانضمام. المعاينة لا تستهلك الدعوة. */
function InviteScreen({ token, session, onLogin }: { token: string; session: LayerSession; onLogin: (reason: string) => void }) {
  const [preview, setPreview] = useState<{ valid: boolean; otherAccount?: boolean; stableName?: string; logo?: string; role?: string; terms?: { text: string; version: number } } | null>(null);
  const [consent, setConsent] = useState<Consent>(NO_TERMS);
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [failed, setFailed] = useState(false), [attempt, setAttempt] = useState(0);
  const [reentry, setReentry] = useState<"" | "trying" | "no">("");
  useEffect(() => {
    let alive = true;
    setPreview(null); setFailed(false);
    // إسطبلي: تعذر الاتصال ليس «رابطاً غير صالح»: رسالة اتصال وزر إعادة المحاولة.
    // إسطبلي (العطل 69): ودعوة قال الخادم إنها غير صالحة تُنسى، فلا تعود مع كل فتح للتطبيق (openInvite).
    previewInvite(token).then((result) => { if (!alive) return; if (!result.valid) openInvite.clear(); setPreview(result); }).catch(() => { if (alive) setFailed(true); });
    return () => { alive = false; };
    // الدخول بحساب (أو تبديله) يعيد الفحص: هل الدعوة لهذا البريد؟
  }, [token, attempt, session.uid]);
  // إسطبلي: من قبل الدعوة نفسها سابقاً ثم فتح رابطها من جديد وهو مسجل الدخول: يدخل إسطبله (الخادم يقبلها له وحده بلا تكرار).
  useEffect(() => {
    if (!preview || preview.valid || !session.signedIn || reentry) return;
    setReentry("trying");
    acceptInvite(token).then(() => navigate("/", true)).catch(() => setReentry("no"));
  }, [preview, session.signedIn]);
  if (failed)
    return (
      <><div className="section-heading"><div><h1 className="is-long">{t("unableToOpenInvitation")}</h1></div></div><div className="empty-state">
        {t("checkYourInternetConnectionAndTryAgain")}
        <button type="button" className="button gold" onClick={() => setAttempt((n) => n + 1)}>{t("retry")}</button>
      </div></>
    );
  if (!preview || reentry === "trying") return <p className="empty-state" role="status">{t("openingInvitation")}</p>;
  if (!preview.valid)
    return (
      <><div className="section-heading"><div><h1 className="is-long">{t("thisLinkIsNoLongerValid")}</h1></div></div><div className="empty-state">
        {t("theInvitationWasUsedExpiredOrCancelled")}
        {session.signedIn && session.stables.length > 0
          ? <button type="button" className="button gold" onClick={() => navigate("/")}>{t("enterYourStable")}</button>
          : <button type="button" className="button gold" onClick={() => navigate("/")}>{t("homePage")}</button>}
      </div></>
    );
  const role = INVITE_ROLE_LABELS[preview.role || ""] || t("member");
  // إسطبلي: مالك الخيل يوافق على شروط الإيواء قبل قبول الدعوة.
  const ownerTerms = preview.role === "owner" && !!preview.terms;
  const accept = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try { await acceptInvite(token, ownerTerms ? consent.version : 0); navigate("/", true); }
    catch (e) { setError(errorText(e)); setBusy(false); }
  };
  // إسطبلي (D-17): «الدخول بحساب آخر» يخرج من هذا الحساب ويفتح نافذة الدخول مباشرة (كان يعيد صفحة الدعوة ويحتاج ضغطة ثانية).
  const switchAccount = async () => {
    if (busy) return;
    setBusy(true); setError("");
    try { await logout(); onLogin(t("signInToAcceptTheInvitation")); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <>
    <div className="section-heading"><div>
      <p className="eyebrow">{t("invitationVia")} <bdi dir="auto">{BRAND.name}</bdi></p>
      <h1><bdi dir="auto">{preview.stableName}</bdi></h1>
    </div></div>
    <div className="invite-hero">
      <StableAvatar name={preview.stableName || ""} logo={preview.logo} size="large" />
      <p>{t("thisStableInvitesYouToJoin")} <b>{role}</b>.</p>
      {session.signedIn && preview.otherAccount ? (
        <>
          <p className="notice error" role="alert">{t("inviteOtherAccount")}</p>
          <p className="muted">{t("signedInUsing")} <bdi dir="ltr" className="ltr">{session.email}</bdi></p>
          {error && <p className="notice error" role="alert">{error}</p>}
          <button type="button" className="button gold" disabled={busy} onClick={() => void switchAccount()}>{t("signInWithAnotherAccount")}</button>
        </>
      ) : session.signedIn ? (
        <>
          <p className="muted">{t("youWillJoinUsing")} <bdi dir="ltr" className="ltr">{session.email}</bdi></p>
          {error && <p className="notice error" role="alert">{error}</p>}
          {ownerTerms && <TermsConsent kind="boarding" given={preview.terms} onChange={setConsent} />}
          <button type="button" className="button gold" disabled={busy || (ownerTerms && !consent.ready)} onClick={() => void accept()}>{busy ? t("joining") : t("acceptInvitationAndEnter")}</button>
          <button type="button" className="text-link" disabled={busy} onClick={() => void switchAccount()}>{t("signInWithAnotherAccount")}</button>
        </>
      ) : (
        <>
          <p className="muted">{t("signInThenConfirmThatYouWant")}</p>
          {/* إسطبلي (الجولة ٣٢، V-03): من لا حساب له يعرف أنه ينشئه من شاشة الدخول نفسها. */}
          <p className="muted">{t("inviteNoAccountYet")}</p>
          <button type="button" className="button gold" disabled={session.restoring} onClick={() => onLogin(t("signInToAcceptTheInvitation"))}>{t("signInToContinue")}</button>
          {isInAppBrowser(navigator.userAgent, Capacitor.isNativePlatform()) && <p className="notice">{t("openedTheLinkInAnotherAppIf")}</p>}
        </>
      )}
    </div>
    </>
  );
}

function AboutPage({ onReport }: { onReport: () => void }) {
  const [line, setLine] = useState("");
  useEffect(() => { let alive = true; void aboutTransparency().then((text) => { if (alive) setLine(text); }); return () => { alive = false; }; }, []);
  return (
    <>
      <BackLink to="/" label={t("home")} />
      <div className="section-heading"><div><h1>{t("about")} <bdi dir="auto">{BRAND.name}</bdi></h1></div></div>
      {/* إسطبلي (الجولة ٣٠، طلب أمجد «الشعار مقصوص»): الشعار المعتمد الكامل بدل العلامة المقصوصة. */}
      <BrandSiteLogo className="welcome-seal" alt={t("AppText18", {value1: BRAND.name})} width={76} height={96} />
      <p className="muted">{BRAND.tagline}</p>
      <section className="card">
        <p>{t("stableOwnersManageHorsesOwnersAccountsAnd")}</p>
        <p>{t("horseOwnersFollowTheirHorsesAndAccounts")}</p>
        <p>{t("visitorsBrowseStablesAndServicesAndBook")}</p>
      </section>
      <section className="card" aria-label={t("transparency")}>
        <h2>{t("transparency")}</h2>
        {/* إسطبلي (إصلاحات الإطلاق): النص الافتراضي نص نظام يُترجم بقاموس الواجهة؛ ما يكتبه المشرف بنفسه يُعرض كما كتبه. */}
        <p className="public-description">{line ? systemLabel(line) : "…"}</p>
      </section>
      <button type="button" className="button outline" onClick={() => navigate("/knowledge")}>{t("knTitle")}</button>
      <button type="button" className="button outline" onClick={onReport}>{t("sendAReportOrSuggestion")}</button>
      <LegalLinks />
      <p className="muted small center">{t("imagesFromWikimediaCommonsPublicDomainAnd")}</p>
    </>
  );
}

/** كل مسارات ما قبل الدخول. platform تُمرَّر من التطبيق كي لا تُحمَّل لوحة المشرف إلا لمن يفتحها. */
function DeleteAccountPage({ session, login }: { session: LayerSession; login: () => void }) {
  const [confirmation, setConfirmation] = useState(""), [busy,setBusy] = useState(false);
  const [stableNames,setStableNames]=useState<Record<string,string>>({}),[requiredNames,setRequiredNames]=useState<Record<string,string>>({});
  const [accepted,setAccepted] = useState(false), [error,setError] = useState("");
  useEffect(() => { setConfirmation(""); setStableNames({});setRequiredNames({});setAccepted(false);setError(""); }, [session.uid]);
  async function submit() {
    if (!session.signedIn || confirmation !== t("delete") || busy) return;
    setBusy(true); setError("");
    try {
      await deleteOwnAccount("حذف",stableNames);
      setAccepted(true);
      await forgetDeviceLogin();
      await logout();
    } catch (e) { const details=(e as {details?:{sid?:string;name?:string}}).details;
      if(details?.sid && details.name) setRequiredNames(names=>({...names,[details.sid!]:details.name!}));
      setError(errorText(e)); }
    finally { setBusy(false); }
  }
  return <><div className="section-heading"><div><h1>{t("permanentlyDeleteAccount")}</h1></div></div><section className="card">
    <p>{t("inMyAccountChooseDeleteAccountType")}</p>
    <p>{t("yourSignInAccountProfileMembershipsNotification")}</p>
    <LegalLinks retentionLabel />
    <p>{t("ifYouAreTheSoleStableOwner")}</p>
    {accepted ? <p role="status">{t("weReceivedYourAccountDeletionRequest")}</p> : session.signedIn ?
      <form onSubmit={e => { e.preventDefault(); void submit(); }}>
        <p>{t("accountToDelete")} <bdi>{session.email}</bdi></p>
        <label className="field">{t("typeDeleteToConfirm")}<input autoComplete="off" value={confirmation} disabled={busy} onChange={e => setConfirmation(e.target.value)}/></label>
        {Object.entries(requiredNames).map(([sid,name])=><label className="field" key={sid}>{t("enterTheStableName")}{name}{t("toConfirmDeletionOfTheStableAnd")}<input required value={stableNames[sid] || ""} onChange={e=>setStableNames({...stableNames,[sid]:e.target.value})}/></label>)}
        <button className="button danger" disabled={busy || confirmation !== t("delete") || Object.entries(requiredNames).some(([sid,name])=>stableNames[sid]!==name)}>{t("deleteMyAccount")}</button>
        <button type="button" className="button outline" disabled={busy} onClick={()=>navigate("/")}>{t("cancel")}</button>
      </form> :
      <button className="button gold" disabled={session.restoring} onClick={login}>{t("signInToDeleteAccount")}</button>}
    {error && <p className="notice error" role="alert">{error}</p>}
  </section></>;
}

export function LayerRoutes({ route, theme, session, platform, navigation, site = false, mobile = false, onHome, onAccount, account, accountMenu }: { account?: ReactNode; accountMenu?: ReactNode; navigation?:ReactNode; route: Exclude<Route, { name: "home" }>; theme: string; session: LayerSession; platform: ReactNode; /** الموقع العام في المتصفح قبل الدخول (عريضًا أو جوالًا). */ site?: boolean; /** موقع الجوال (قائمة ☰). */ mobile?: boolean; /** الداخل: شعار الرأس يفتح أول تبويب في شريطه. */ onHome?: () => void; /** الداخل وإسطبله مفتوح: «حسابي» في الرأس يفتح صفحته. */ onAccount?: () => void }) {
  const [reportAt, setReportAt] = useState<string>(() => history.state?.reportAt || "");
  const [loginReason, setLoginReason] = useState<string | null>(null);
  // إسطبلي (الجولة ٣٣ الإصلاح، D-02): نافذة الدخول تفتح «إنشاء حساب جديد» من «سجّل إسطبلك» وحده.
  const [loginRegister, setLoginRegister] = useState(false);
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
    if (!session.signedIn) setLoginReason(t("signInToSendYourReport"));
  };
  const startStable = () => { startIntent.set("stable"); if (session.signedIn) navigate("/"); else { pending.current = null; setLoginRegister(true); setLoginReason(""); } };
  const close = (signedIn: boolean) => {
    setLoginReason(null); setLoginRegister(false);
    // إسطبلي (الجولة ٣٣، D-02): نية «إسطبل» لمن أغلق النافذة بلا دخول تُنسى، فلا يفتح زر «تسجيل الدخول» بعدها «إنشاء حساب جديد».
    if (!signedIn) { pending.current = null; closeReport(); startIntent.set(""); }
  };
  return (
    <LayerShell onAccount={onAccount} account={account} accountMenu={accountMenu} navigation={navigation} theme={theme} session={session} onHome={onHome} onLogin={() => { pending.current = null; startIntent.set(""); setLoginRegister(false); setLoginReason(""); }} onStart={startStable} page={route.name === "stables" ? "directory" : route.name}
      mobile={mobile} site={site ? (route.name === "stables" || route.name === "stable" ? "directory" : route.name === "knowledge" ? "knowledge" : "") : null}>
      {route.name === "delete-account" && <DeleteAccountPage session={session} login={() => setLoginReason(t("signInToDeleteYourAccount"))} />}
      {route.name === "stables" && <Directory onReport={openReport} memberships={session.stables} current={session.current} isTab={!!account}
        onStart={startStable}/>}
      {reportAt === location.pathname && session.signedIn && <PublicReportSheet key={session.uid + ":" + reportAt} session={session} pageId={route.name === "stable" && !session.disabledStableIds?.includes(route.id) ? route.id : undefined} close={closeReport} />}
      {route.name === "stable" && <PublicStablePage onReport={openReport} key={route.id} id={route.id} session={session} requireLogin={requireLogin} />}
      {route.name === "invite" && <InviteScreen key={route.token} token={route.token} session={session} onLogin={(reason) => { pending.current = null; setLoginReason(reason); }} />}
      {(route.name === "privacy" || route.name === "terms") && <LegalPage page={route.name} toc={site && !mobile && !session.signedIn && !session.restoring} />}
      {route.name === "about" && <AboutPage onReport={openReport} />}
      {route.name === "knowledge" && <KnowledgePage />}
      {route.name === "platform" && (session.signedIn ? platform : (
        <><div className="section-heading"><div><h1>{t("platformAdministration")}</h1></div></div>
        <div className="invite-hero">
          <BrandSiteLogo className="welcome-seal" alt={t("AppText18", {value1: BRAND.name})} width={76} height={96} />
          <p className="muted">{t("thisPageIsForTheAdministrationOf")} <bdi dir="auto">{BRAND.name}</bdi>{t("signInWithYourPlatformAdministratorAccount")}</p>
          <button type="button" className="button gold" disabled={session.restoring} onClick={() => setLoginReason(t("signInWithYourPlatformAdministratorAccount2"))}>{t("signIn2")}</button>
        </div></>
      ))}
      {loginReason !== null && !session.signedIn && <LoginDialog key={loginRegister ? "register" : "signin"} reason={loginReason || undefined} register={loginRegister} close={close} />}
    </LayerShell>
  );
}
