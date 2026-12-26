import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
// إسطبلي (المرحلة ٣): ما يديره مدير الإسطبل من الطبقات داخل تطبيقه:
// شعار الإسطبل، روابط الدعوة (مالك خيل، موظف، عضو)، والصفحة العامة (تجهيز، إرسال للمراجعة، سحب).
import { useEffect, useRef, useState } from "react";
import { errorText, type Row } from "./service";
import {
  createInvite, inviteTokenOf, listInvites, pageCommand, pageInfo, revokeInvite, saveStableImage, sampleData,
  type CreatedInvite, type InviteRow, type PageInfo,
} from "./layer-service";
import { formatDay, inviteLink, inviteMessage, publicPageLink, sharePageMessage, shareOrigin } from "./layer-links";
import { CopyButton, ImagePick, WhatsappShare } from "./layers-ui";
import { StableAvatar } from "./stable-avatar";
import { navigate } from "./router";
import { windowsSaved } from "./open-windows";
import { STAFF_INVITE_ROLES } from "../functions/src/access";
import { useAllow } from "./member-allow";
import { DescriptionField, inviteEmailProblem, inviteOwnerChoices } from "./stable-fields";

/** نفس تسميات الصفات في بقية التطبيق. */
const ROLE: Record<string, string> = { admin: t("deputyStableOwner"), owner: t("horseOwner2"), employee: t("staffMember"), viewer: t("ownerSAgent") };
/** إسطبلي: ماذا يحصل المدعو بكل نوع. */
const ROLE_HINT: Record<string, string> = {
  admin: t("managesServicesBookingsAndFinanceAndInvites"),
  owner: t("canViewTheirHorsesAndAccountsAnd"),
  employee: t("recordsHorsesFeedInventoryAndExpensesAnd"),
  viewer: t("followsTheOwnerSHorsesAndAccounts"),
};

/** شعار الإسطبل في «بيانات الإسطبل»: يُصغَّر في المتصفح ويُحفظ فوراً. */
export function StableLogoControl({ name, logo: saved, onSaved }: { name: string; logo: string; onSaved: () => void }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  // إسطبلي: الشعار المحفوظ يظهر هنا فوراً (كانت الخاصية مجمّدة من لحظة فتح النموذج فيبدو الحفظ فاشلاً).
  const [logo, setLogo] = useState(saved);
  const save = async (image: string | null) => {
    setBusy(true); setError("");
    try { await saveStableImage("logo", image); setLogo(image || ""); onSaved(); }
    catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <section aria-label={t("stableLogo")}>
      <div className="stable-preview">
        <StableAvatar name={name} logo={logo} />
        <div><b><bdi dir="auto">{name}</bdi></b><small>{busy ? t("savingLogo") : logo ? t("stableLogo") : t("withoutALogoTheFirstLetterAppears")}</small></div>
      </div>
      <ImagePick label={t("logo")} value={logo} maxSide={512} hint={t("squareJpgPngOrWebpResizedAutomatically")} onChange={(image) => void save(image)} onError={setError} />
      {error && <p className="notice error" role="alert">{error}</p>}
    </section>
  );
}

/**
 * إسطبلي: «جرّب ببيانات تجريبية» (للمدير الأساسي، في «بيانات الإسطبل»): مدخل هادئ ثانوي بتأكيد.
 * التعبئة لإسطبل بلا خيل فقط، والمسح يحذف ما أُنشئ وحده ويُبقي ما عدّله المستخدم.
 */
export function SampleDataControl({ active, onChanged }: { active: boolean; onChanged: () => void }) {
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const [stage,setStage]=useState(0);
  const [pending,setPending]=useState(false);
  useEffect(()=>{
    if(!asking || active) return;
    let current=true;
    sampleData("status").then(result=>{if(current) setPending(!!result.pending);}).catch(()=>{});
    return ()=>{current=false;};
  },[asking,active]);
  const run = async (clear=active) => {
    setBusy(true); setError(""); setDone("");
    try {
      const result = await sampleData(clear ? "clear" : "fill",setStage);
      setPending(false);
      setDone(clear
        ? `${t("sampleClearedToast")}${result.kept ? t("stableadminuiText2", {value1: result.kept}) : ""}`
        : t("sampleDataAddedExploreHorsesInventoryExpenses"));
      setAsking(false); onChanged();
    } catch (e) { setError(errorText(e)); if(!clear) {
        try { setPending(!!(await sampleData("status")).pending); } catch { /* Keep the original failure visible. */ }
      } }
    finally { setBusy(false); }
  };
  return (
    <section className="sample-data" aria-label={t("sampleData")}>
      {!asking && (
        <button type="button" className="link-button" onClick={() => { setAsking(true); setDone(""); }}>
          {active ? t("clearSampleData") : t("trySampleData")}
        </button>
      )}
      {asking && (
        <div className="notice" role="alertdialog" aria-label={active ? t("confirmClearingSampleData") : t("confirmAddingSampleData")}>
          <p>{active
            ? t("deletesSampleHorsesOwnersFeedExpensesServices")
            : t("addsHorsesOwnersFeedExpensesServicesAnd")}</p>
          <div className="actions">
            <button type="button" className="button gold" disabled={busy} onClick={() => void run()}>{busy ? t("working2") : active ? t("clearSamples") : t("addSamples")}</button>
            {pending && !active && <button type="button" className="button outline" disabled={busy} onClick={()=>void run(true)}>{t("clearSamples")}</button>}
            <button type="button" className="button outline" disabled={busy} onClick={() => setAsking(false)}>{t("cancel")}</button>
          </div>
        </div>
      )}
      {busy && !active && stage>0 && <progress aria-label={t("sampleData")} value={stage-1} max={2} />}
      {done && <p className="muted small" role="status">{done}</p>}
      {error && <p className="notice error" role="alert">{error}</p>}
    </section>
  );
}

/** روابط الدعوة: المدير ينشئ الرابط ويرسله من واتسابه هو. التطبيق لا يرسل شيئاً ولا يطلب رقم المدعو. */
/** `staff`: الموظف يدعو مالك خيل أو وكيله فقط (D-128، P-058)؛ والخادم لا يعرض له غيرها. */
export function InvitesPanel({ stableName, owners, primary = false, staff = false, changes = "" }: { stableName: string; owners: Row[]; primary?: boolean; staff?: boolean;
  /** يتغيّر مع قبول دعوة أو إيقاف عضو (العطلان 32 و54): القائمة تُحدَّث لحالها. */ changes?: string }) {
  const [picked, setRole] = useState("owner"), [ownerRecordId, setOwnerRecordId] = useState(""), [label, setLabel] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  // إسطبلي (D-143، 8): دعوة الموظف مع «إدارة الأعضاء والموظفين»، ومالك الخيل ووكيله مع مفتاح الدعوة، والنائب لمالك الإسطبل بلا مفتاح.
  const can = useAllow();
  const kinds = Object.keys(ROLE).filter((key) => staff ? STAFF_INVITE_ROLES.includes(key) : key === "admin" ? primary : can(key === "employee" ? "membersManage" : "invites"));
  const role = kinds.includes(picked) ? picked : kinds[0] || picked;
  const [rows, setRows] = useState<{ open: InviteRow[]; used: InviteRow[] } | null>(null);
  const [fresh, setFresh] = useState<CreatedInvite | null>(null);
  /** الدعوة التي يُسأل عن تأكيد إلغائها (العطل 5). */
  const [cancelling, setCancelling] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  // إسطبلي (الجولة ٣٣، ربط الوكيل): القاعدة نفسها في stable-fields (تُختبر): الوكيل يرى سجلات الملاك المربوطة بحساب.
  const free = inviteOwnerChoices(owners, role);
  const emailProblem = inviteEmailProblem(role, recipientEmail);
  // إسطبلي (B-36): دعوة الوكيل تحتاج سجل مالكه. الزر المقفل يقول ما ينقصه، ولو لم يوجد سجل بعد.
  const ownerMissing = role !== "viewer" || ownerRecordId ? "" : free.length ? t("chooseOwnerRecord") : t("agentInviteNeedsOwner", { owners: t("owners") });
  // طلبان متداخلان: الأحدث وحده يُعرض. ورابط جديد قُبل أو أُلغي لا يبقى معروضًا «صالحًا».
  const turn = useRef(0);
  const refresh = async () => {
    const mine = ++turn.current;
    try {
      const next = await listInvites();
      if (mine !== turn.current) return;
      setRows(next);
      setFresh((shown) => shown && next.open.some((invite) => invite.id === shown.id) ? shown : null);
    } catch (e) { if (mine === turn.current) setError(errorText(e)); }
  };
  useEffect(() => { void refresh(); }, [changes]);
  useEffect(() => {
    const back = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", back);
    return () => document.removeEventListener("visibilitychange", back);
  }, []);
  /** إسطبلي (D-131): دعوة سارية لنفس البريد والنوع: الخادم يرد duplicateInvite، والتأكيد يلغي السابقة. */
  const [replacing, setReplacing] = useState("");
  const create = (replaceEmail = false) => work(async () => {
    setReplacing("");
    const email = recipientEmail.trim();
    let made: CreatedInvite;
    try { made = await createInvite({ role, ownerRecordId, label: ownerRecordId ? "" : label.trim(), recipientEmail: email, replaceEmail }); }
    catch (e) { if (!(e as { details?: { duplicateInvite?: boolean } }).details?.duplicateInvite) throw e; setReplacing(role + "|" + email); return; }
    // قائمة طُلبت قبل الإنشاء لا تعرف الرابط الجديد: لا تمسحه.
    turn.current++;
    setFresh(made); setLabel(""); setRecipientEmail("");
    windowsSaved();
  });
  const work = async (fn: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true); setError("");
    // إسطبلي: القائمة تُحدَّث بعد الفشل أيضاً (كانت تبقى قديمة).
    try { await fn(); } catch (e) { setError(errorText(e)); } finally { await refresh(); setBusy(false); }
  };
  const links = (token: string, kind: string, expiresAtMs: number, name: string, stable: string, ownerId?: string) => {
    const link = inviteLink(shareOrigin(), token);
    return (
      <div className="invite-links">
        <CopyButton text={link} />
        <WhatsappShare label={t("sendViaWhatsapp")} phone={owners.find(o => o.id === ownerId)?.phoneNumber} text={inviteMessage(stable, kind, link, expiresAtMs, name)} />
      </div>
    );
  };
  return (
    <section className="card" aria-label={t("invitationLinks")} data-typed-form="">
      <h2>{t("inviteByLink")}</h2>
      <p className="muted small">{t("createALinkAndSendItFrom")}</p>
      {staff && <p className="muted small">{t("staffInviteNotifiesOwner")}</p>}
      <label className="field"><span>{t("invitationType")}</span>
        <select value={role} onChange={(event) => { setRole(event.target.value); setOwnerRecordId(""); setRecipientEmail(""); }}>
          {kinds.map((key) => <option key={key} value={key}>{ROLE[key]}</option>)}
        </select>
        <small className="muted">{ROLE_HINT[role]}</small></label>
      {(role === "owner" || role === "viewer") && free.length > 0 && (
        <label className="field"><span>{t("ownerRecordToShowTheirHorses")}</span>
          <select value={ownerRecordId} onChange={(event) => setOwnerRecordId(event.target.value)}>
            <option value="">{role === "viewer" ? t("chooseOwnerRecord") : t("newOwnerWithoutARecord")}</option>
            {free.map((owner) => <option dir="auto" key={owner.id} value={owner.id}>{owner.displayName}</option>)}
          </select></label>
      )}
      {!ownerRecordId && (
        <label className="field"><span>{t("inviteeNameOptional")}</span>
          <input value={label} maxLength={60} onChange={(event) => setLabel(event.target.value)} /></label>
      )}
      <label className="field"><span>{role === "admin" ? <>{t("inviteeEmailRequired")} <b aria-hidden="true">*</b></> : t("inviteeEmailForNotificationOptional")}</span>
        <input type="email" dir="ltr" value={recipientEmail} required={role === "admin"} onChange={e=>setRecipientEmail(e.target.value)} />
        <small>{t("ifYouEnterAnEmailOnlyThat")}</small>
      </label>
      {error && <p className="notice error" role="alert">{error}</p>}
      {emailProblem && !busy && <p className="small muted" id="invite-email-reason" role="status">{emailProblem}</p>}
      {ownerMissing && !busy && <p className="small muted" id="invite-owner-reason" role="status">{ownerMissing}</p>}
      <button type="button" className="button outline" disabled={busy || (role === "viewer" && !ownerRecordId) || !!emailProblem}
        aria-describedby={emailProblem ? "invite-email-reason" : ownerMissing ? "invite-owner-reason" : undefined}
        onClick={() => void create()}>
        {busy ? t("oneMoment") : t("createInvitationLink")}
      </button>
      {replacing && replacing === role + "|" + recipientEmail.trim() && <div className="svc-confirm" role="alertdialog" aria-label={t("inviteSameEmailTitle")}>
        <p>{t("inviteSameEmailAsk")}</p>
        <div className="svc-acts">
          <button type="button" className="button outline svc-small" disabled={busy} onClick={() => setReplacing("")}>{t("goBack")}</button>
          <button type="button" className="button gold svc-small" disabled={busy} data-replace-invite="" onClick={() => void create(true)}>{t("inviteReplace")}</button>
        </div>
      </div>}
      {fresh && (
        <div className="notice" role="status" aria-label={t("newInvitationLink")}>
          <b>{t("invitationLinkReady")}{fresh.label ? t("stableadminuiText1", {value1: fresh.label}) : ""}</b> · {ROLE[fresh.role]} {t("validThrough2")} {formatDay(fresh.expiresAtMs)}
          <p className="link-box">{inviteLink(shareOrigin(), fresh.token)}</p>
          {links(fresh.token, fresh.role, fresh.expiresAtMs, fresh.label, fresh.stableName, rows?.open.find(i => i.id === fresh.id)?.ownerRecordId)}
        </div>
      )}
      <h3 className="svc-sub">{t("invitationsAwaitingAcceptance")}</h3>
      {rows === null && <p className="muted" role="status">{t("loading")}</p>}
      {rows && rows.open.length === 0 && <p className="muted">{t(staff ? "staffNoOpenInvitations" : "noOpenInvitationsCreateALinkFor")}</p>}
      {rows?.open.filter(invite => primary || invite.role !== "admin").map((invite) => {
        const token = inviteTokenOf(invite.id);
        return (
          <div className="invite-row" key={invite.id} data-invite={invite.id}>
            <div className="spread"><b><bdi dir="auto">{invite.label || t("unnamed")}</bdi></b><span className="pill">{ROLE[invite.role] || ""}</span></div>
            <small className="muted">{t("validThrough")} {formatDay(invite.expiresAtMs)}</small>
            {token ? links(token, invite.role, invite.expiresAtMs, invite.label, stableName, invite.ownerRecordId) : invite.addressed ? <p>{t("toInviteThisAccountAgainCancelIts")}</p> : (
              <>
                <p className="muted small">{t("theLinkAppearsOnceWhenCreatedCreate")}</p>
                {/* إسطبلي: الرابط الجديد يُنشأ أولاً ثم يُلغى القديم؛ إن تعذر الإنشاء يبقى القديم صالحاً. */}
                <button type="button" className="button outline" disabled={busy} onClick={() => void work(async () => {
                  setFresh(await createInvite({ role: invite.role, ownerRecordId: invite.ownerRecordId, label: invite.ownerRecordId ? "" : invite.label }));
                  await revokeInvite(invite.id);
                })}>{t("newLink")}</button>
              </>
            )}
            {/* إسطبلي (العطل 5، ٢٢ ديسمبر): إلغاء الدعوة بعد تأكيد؛ كانت تُلغى بضغطة واحدة. */}
            {cancelling === invite.id ? <div className="svc-confirm" role="group" aria-label={t("cancelInvitation")}>
              <p>{t("cancelInvitationQuestion", { name: invite.label || t("unnamed") })}</p>
              <div className="svc-acts">
                <button type="button" className="button outline svc-small" disabled={busy} onClick={() => setCancelling("")}>{t("goBack")}</button>
                <button type="button" className="button danger svc-small" disabled={busy} data-confirm-cancel
                  onClick={() => void work(async () => { await revokeInvite(invite.id); setCancelling(""); if (fresh?.id === invite.id) setFresh(null); })}>{t("cancelInvitation")}</button>
              </div>
            </div> : <button type="button" className="danger-text" disabled={busy} onClick={() => setCancelling(invite.id)}>{t("cancelInvitation")}</button>}
          </div>
        );
      })}
      {rows && rows.used.length > 0 && (
        <>
          <h3 className="svc-sub">{t("acceptedInvitations")}</h3>
          {rows.used.map((invite) => (
            <div className="invite-row" key={invite.id}>
              <div className="spread"><b><bdi dir="auto">{invite.usedByName || invite.label || t("member")}</bdi></b><span className="pill">{ROLE[invite.role] || ""}</span></div>
              <small className="muted">{t("joined")} {invite.usedAtMs ? formatDay(invite.usedAtMs) : ""}</small>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

// إسطبلي: صفحة سحبها المدير بنفسه «مسحوبة»، و«مخفية» لما أخفته إدارة المنصة.
const PAGE_STATE: Record<string, string> = { draft: t("draft"), pending: t("awaitingReview"), published: t("published"), hidden: t("hidden"), withdrawn: t("withdrawn") };
/** الصفحة العامة: ما يُنشر يُؤخذ من بيانات الإسطبل (الاسم، المدينة، الشعار) ومن هذه الشاشة، ويظهر للناس فور نشره (D-128).
 *  صفحة أخفتها إدارة المنصة تُرسل نسختها للمراجعة ولا تعود إلا بموافقتها. */
export function PagePanel({ stableId, logo = "", onEditIdentity }: { stableId: string; logo?: string; onEditIdentity: () => void }) {
  const [info, setInfo] = useState<PageInfo | null>(null);
  const [reception,setReception] = useState("");
  const [description, setDescription] = useState(""), [publishWhatsapp, setPublishWhatsapp] = useState(false), [website, setWebsite] = useState(""), [mapUrl, setMapUrl] = useState("");
  const [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState(""), [confirm, setConfirm] = useState<"" | "withdraw" | "contact">("");
  const load = async (fill: boolean) => {
    const next = await pageInfo();
    setInfo(next);
    if (fill) { setReception(next.page.options.reception || ""); setDescription(next.page.options.description); setPublishWhatsapp(next.page.options.publishWhatsapp); setWebsite(next.page.options.website); setMapUrl(next.page.options.mapUrl || ""); }
  };
  useEffect(() => { load(true).catch((e) => setError(errorText(e))); }, [stableId]);
  const work = async (fn: () => Promise<unknown>, message: string | (() => string)) => {
    if (busy) return;
    setBusy(true); setError(""); setDone(""); setConfirm("");
    try { await fn(); await load(false); setDone(typeof message === "string" ? message : message()); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  if (!info) return error ? <p className="notice error" role="alert">{error}</p> : <p className="muted" role="status">{t("loading")}</p>;
  const { page, stable } = info;
  const state = page.live ? "published" : page.hidden ? (page.hidden.by === "manager" ? "withdrawn" : "hidden") : page.request?.status === "pending" ? "pending" : "draft";
  const save = async () => {
    const saved = await pageCommand("save", { reception, description: description.trim(), publishWhatsapp, website: website.trim(), mapUrl: mapUrl.trim() });
    windowsSaved();
    return saved;
  };
  // إسطبلي (D-128): النشر مباشر، إلا صفحة أخفتها إدارة المنصة.
  const reviewed = page.hidden?.by === "platform";
  let shown = !reviewed;
  // ينشر ما في هذه الشاشة وحده: مسودة أو غلاف غيّره غيره بين الحفظ والنشر يُرفض، وتُعرض الحالة الجديدة ليراجعها.
  const publish = async () => {
    const saved = await save() as { options?: Record<string, unknown> } | undefined;
    try { shown = (await pageCommand("submit", { expected: { ...saved?.options, cover: page.options.cover } }) as { published?: boolean } | undefined)?.published !== false; }
    catch (e) { await load(false).catch(() => {}); throw e; }
  };
  const link = publicPageLink(shareOrigin(), stableId);
  return (
    <div dir={interfaceDirection}>
      <p className="status-line">
        <span className={`pill ${state === "hidden" ? "red" : ""}`}>{PAGE_STATE[state]}</span>
        {page.live && page.request?.status === "pending" && <span className="pill">{t("changesAwaitingReview")}</span>}
      </p>
      {stable.suspended && <p className="notice error" role="alert">{t("thePlatformHasTemporarilySuspendedThisStable2")}{stable.suspensionReason ? `: ${stable.suspensionReason}` : ""}{t("itsPublicPageIsUnavailableUntilThe")}</p>}
      {page.hidden?.by === "platform" && !stable.suspended && <p className="notice error" role="alert">{t("thePlatformHidThisPage")}{page.hidden.reason ? `: ${page.hidden.reason}` : ""}{t("editThePageAndSubmitItAgain")}</p>}
      {page.request?.status === "rejected" && <p className="notice error" role="alert">{t("theSubmittedVersionWasDeclined")}{page.request.reason ? `: ${page.request.reason}` : ""}{t(reviewed ? "editAndResubmitIt" : "editAndPublishIt")}</p>}
      {page.request?.status === "pending" && !page.live && <p className="notice">{t(reviewed ? "yourPageIsWithThePlatformFor" : "pagePendingPublishNow")}</p>}
      {page.live && page.request?.status === "pending" && <p className="notice">{t("pagePendingPublishNow")}</p>}
      <div className="stable-preview">
        <StableAvatar name={stable.name} logo={logo} />
        <div><b><bdi dir="auto">{stable.name}</bdi></b><small>{[stable.city, stable.district].filter(Boolean).join(" · ") || t("addTheCityInStableDetails")}</small></div>
      </div>
      <p className="muted small">{t("nameCityAndLogoComeFromStable")} <button type="button" className="text-link" onClick={onEditIdentity}>{t("editStableDetails")}</button></p>
      <label className="field"><span>{t("boardingAvailability")}</span><select value={reception} onChange={e=>setReception(e.target.value)}>
        <option value="">{t("unspecified")}</option><option value="open">{t("boardingSpacesAvailable")}</option><option value="wait">{t("waitingList2")}</option><option value="full">{t("currentlyFull")}</option>
      </select></label>
      {/* إسطبلي (الجولة ٣٢، B-18، الصف 159): «التعريف (300 حرف)» بعلامة الإلزام وعدّاد. */}
      <DescriptionField label={t("aboutTheStable")} value={description} placeholder={t("exampleBoardingTrainingAndRidingLessonsFor")} onChange={setDescription} />
      {info.cover && <img className="cover-preview" src={info.cover} alt={t("coverImage")} />}
      <ImagePick label={t("coverImage")} value={info.cover} maxSide={1280} hint={t("optionalAWidePhotoOfTheStable")}
        onChange={(image) => void work(() => saveStableImage("cover", image), image ? t("coverImageSaved") : t("coverImageRemoved"))} onError={setError} />
      <label className="check-row">
        <input type="checkbox" checked={publishWhatsapp} onChange={(event) => setPublishWhatsapp(event.target.checked)} />
        <span>{t("showTheStableSWhatsappNumberOn")}
          <small className="muted" style={{ display: "block" }}>{stable.whatsapp ? <>{t("number")} <bdi dir="ltr">{stable.whatsapp}</bdi></> : t("addAWhatsappNumberInStableDetails")}</small></span>
      </label>
      <label className="field"><span>{t("stableMapLocation")}</span>
        <input value={mapUrl} dir="ltr" inputMode="url" maxLength={300} placeholder={t("pasteAGoogleMapsLink")} onChange={(event) => setMapUrl(event.target.value)} /></label>
      <label className="field"><span>{t("stableLocationLinkOptional")}</span>
        <input value={website} dir="ltr" inputMode="url" maxLength={300} placeholder="https://" onChange={(event) => setWebsite(event.target.value)} /></label>
      {error && <p className="notice error" role="alert">{error}</p>}
      {done && <p className="notice" role="status">{done}</p>}
      <button type="button" className="button gold" disabled={busy || stable.suspended}
        onClick={() => void work(publish, () => t(shown ? "pageNowPublished" : "pageSubmittedForReview"))}>
        {busy ? t("oneMoment") : reviewed ? t("submitForReview") : page.live ? t("publishPageChanges") : t("publishPageNow")}
      </button>
      <button type="button" className="button outline" disabled={busy} onClick={() => void work(save, t("draftSaved"))}>{t("saveWithoutSubmitting")}</button>
      {page.live && (
        <section className="card" aria-label={t("yourPublishedPage")}>
          <h2>{t("yourPageIsPublished")}</h2>
          <button type="button" className="button outline" onClick={() => navigate(`/s/${stableId}`)}>{t("openPublicPage")}</button>
          <CopyButton text={link} label={t("copyPageLink")} />
          <WhatsappShare text={sharePageMessage(stable.name, link)} />
        </section>
      )}
      {(page.live || state === "pending") && (
        confirm ? (
          <div className="notice" role="alert">
            {confirm === "withdraw" ? t("thePageWillBeRemovedFromThe") : t("theWhatsappNumberWillBeRemovedFrom")}
            <button type="button" className="button danger" disabled={busy}
              onClick={() => void work(async () => { await pageCommand(confirm === "withdraw" ? "withdraw" : "withdrawContact"); if (confirm === "contact") setPublishWhatsapp(false); },
                confirm === "withdraw" ? t("pageWithdrawn") : t("whatsappNumberRemovedFromPage"))}>{t("confirmRemoval")}</button>
            <button type="button" className="text-link" onClick={() => setConfirm("")}>{t("goBack")}</button>
          </div>
        ) : (
          <p className="center">
            <button type="button" className="danger-text" disabled={busy} onClick={() => setConfirm("withdraw")}>{t("withdrawPublicPage")}</button>
            {/* إسطبلي: الزر يتبع ما في الصفحة المنشورة فعلاً، لا خيار المسودة. */}
            {(page.options.publishWhatsapp || info.liveWhatsapp) && <button type="button" className="danger-text" disabled={busy} onClick={() => setConfirm("contact")}>{t("removeWhatsappNumberFromPage")}</button>}
          </p>
        )
      )}
    </div>
  );
}
