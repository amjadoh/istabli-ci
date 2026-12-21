// إسطبلي (المرحلة ٣): ما يديره مدير الإسطبل من الطبقات داخل تطبيقه:
// شعار الإسطبل، روابط الدعوة (مالك خيل، موظف، عضو)، والصفحة العامة (تجهيز، إرسال للمراجعة، سحب).
import { useEffect, useState } from "react";
import { errorText, type Row } from "./service";
import {
  createInvite, inviteTokenOf, listInvites, pageCommand, pageInfo, revokeInvite, saveStableImage, sampleData,
  type CreatedInvite, type InviteRow, type PageInfo,
} from "./layer-service";
import { formatDay, inviteLink, inviteMessage, publicPageLink, sharePageMessage, shareOrigin } from "./layer-links";
import { CopyButton, ImagePick, StableAvatar, WhatsappShare } from "./layers-ui";
import { navigate } from "./router";

/** نفس تسميات الصفات في بقية التطبيق. */
const ROLE: Record<string, string> = { admin: "نائب المدير", owner: "مالك خيل", employee: "موظف التشغيل", viewer: "مشاهد" };
/** إسطبلي: ماذا يحصل المدعو بكل نوع. */
const ROLE_HINT: Record<string, string> = {
  admin: "يدير الخدمات والحجوزات والماليات ويدعو الفريق. تبقى ملكية الإسطبل وإدارة النواب لصاحبه.",
  owner: "يرى خيله وحسابها ويحجز لها، ولا يطّلع على ملفات غيره.",
  employee: "يسجّل الخيل والتغذية والمخزون والمصروفات ويحصّل المستحقات. لا يرى الرواتب أو أرباح الإسطبل.",
  viewer: "يرى خيل سجله فقط ويحجز لها عند توفرها، ولا يغيّر بيانات الخيل.",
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
    <section aria-label="شعار الإسطبل">
      <div className="stable-preview">
        <StableAvatar name={name} logo={logo} />
        <div><b><bdi dir="auto">{name}</bdi></b><small>{busy ? "جارٍ حفظ الشعار…" : logo ? "شعار الإسطبل" : "بلا شعار: يظهر الحرف الأول"}</small></div>
      </div>
      <ImagePick label="الشعار" value={logo} maxSide={512} hint="صورة مربعة JPG أو PNG أو WebP. تُصغَّر تلقائيًا." onChange={(image) => void save(image)} onError={setError} />
      {error && <p className="notice" role="alert">{error}</p>}
    </section>
  );
}

/**
 * إسطبلي: «جرّب ببيانات تجريبية» (للمدير الأساسي، في «بيانات الإسطبل»): مدخل هادئ ثانوي بتأكيد.
 * التعبئة لإسطبل بلا خيل فقط، والمسح يحذف ما أُنشئ وحده ويُبقي ما عدّله المستخدم.
 */
export function SampleDataControl({ active, onChanged }: { active: boolean; onChanged: () => void }) {
  const [asking, setAsking] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(""), [done, setDone] = useState("");
  const run = async () => {
    setBusy(true); setError(""); setDone("");
    try {
      const result = await sampleData(active ? "clear" : "fill");
      setDone(active
        ? `مُسحت البيانات التجريبية.${result.kept ? ` بقي ${result.kept} من سجلاتها لأنك عدّلتها أو اعتمدت عليها.` : ""}`
        : "أُضيفت البيانات التجريبية. تجوّل في الخيل والمخزون والمصاريف والحجوزات.");
      setAsking(false); onChanged();
    } catch (e) { setError(errorText(e)); }
    finally { setBusy(false); }
  };
  return (
    <section className="sample-data" aria-label="بيانات تجريبية">
      {!asking && (
        <button type="button" className="link-button" onClick={() => { setAsking(true); setDone(""); }}>
          {active ? "مسح البيانات التجريبية" : "جرّب ببيانات تجريبية"}
        </button>
      )}
      {asking && (
        <div className="notice" role="alertdialog" aria-label={active ? "تأكيد مسح البيانات التجريبية" : "تأكيد إضافة البيانات التجريبية"}>
          <p>{active
            ? "تُحذف الخيل والملاك والعلف والمصاريف والخدمات والحجوزات التجريبية. ما عدّلته منها يبقى كما هو."
            : "تُضاف خيل وملاك وأعلاف ومصاريف وخدمات وحجوزات موسومة «تجريبي» لترى التطبيق ممتلئًا. تمسحها متى شئت من هنا."}</p>
          <div className="actions">
            <button type="button" className="button gold" disabled={busy} onClick={() => void run()}>{busy ? "جارٍ التنفيذ…" : active ? "امسحها" : "أضفها"}</button>
            <button type="button" className="button outline" disabled={busy} onClick={() => setAsking(false)}>إلغاء</button>
          </div>
        </div>
      )}
      {done && <p className="muted small" role="status">{done}</p>}
      {error && <p className="notice" role="alert">{error}</p>}
    </section>
  );
}

/** روابط الدعوة: المدير ينشئ الرابط ويرسله من واتسابه هو. التطبيق لا يرسل شيئاً ولا يطلب رقم المدعو. */
export function InvitesPanel({ stableName, owners, primary = false }: { stableName: string; owners: Row[]; primary?: boolean }) {
  const [role, setRole] = useState("owner"), [ownerRecordId, setOwnerRecordId] = useState(""), [label, setLabel] = useState("");
  const [recipientEmail, setRecipientEmail] = useState("");
  const [rows, setRows] = useState<{ open: InviteRow[]; used: InviteRow[] } | null>(null);
  const [fresh, setFresh] = useState<CreatedInvite | null>(null);
  const [busy, setBusy] = useState(false), [error, setError] = useState("");
  const free = owners.filter((owner) => !owner.linkedUserId && !owner.deleted && !owner.disabled);
  const refresh = async () => { try { setRows(await listInvites()); } catch (e) { setError(errorText(e)); } };
  useEffect(() => { void refresh(); }, []);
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
        <WhatsappShare label="إرسال عبر واتساب" phone={owners.find(o => o.id === ownerId)?.phoneNumber} text={inviteMessage(stable, kind, link, expiresAtMs, name)} />
      </div>
    );
  };
  return (
    <section className="card" aria-label="روابط الدعوة">
      <h2>ادعُ برابط</h2>
      <p className="muted small">أنشئ رابطًا وأرسله من واتسابك. الرابط لشخص واحد، يُستخدم مرة واحدة، وصالح حتى آخر اليوم السابع.</p>
      <label className="field"><span>نوع الدعوة</span>
        <select value={role} onChange={(event) => { setRole(event.target.value); setOwnerRecordId(""); setRecipientEmail(""); }}>
          {Object.entries(ROLE).filter(([key]) => key !== "admin" || primary).map(([key, text]) => <option key={key} value={key}>{text}</option>)}
        </select>
        <small className="muted">{ROLE_HINT[role]}</small></label>
      {role === "owner" && free.length > 0 && (
        <label className="field"><span>سجل المالك (لتظهر له خيله)</span>
          <select value={ownerRecordId} onChange={(event) => setOwnerRecordId(event.target.value)}>
            <option value="">مالك جديد بلا سجل</option>
            {free.map((owner) => <option key={owner.id} value={owner.id}>{owner.displayName}</option>)}
          </select></label>
      )}
      {!ownerRecordId && (
        <label className="field"><span>اسم المدعو (اختياري)</span>
          <input value={label} maxLength={60} onChange={(event) => setLabel(event.target.value)} /></label>
      )}
      <label className="field"><span>بريد المدعو لإشعاره (اختياري)</span>
        <input type="email" dir="ltr" value={recipientEmail} onChange={e=>setRecipientEmail(e.target.value)} />
        <small>عند إدخال البريد، يقبل الدعوة هذا الحساب فقط.</small>
      </label>
      {error && <p className="notice" role="alert">{error}</p>}
      <button type="button" className="button outline" disabled={busy}
        onClick={() => void work(async () => { setFresh(await createInvite({ role, ownerRecordId, label: ownerRecordId ? "" : label.trim(), recipientEmail: recipientEmail.trim() })); setLabel(""); setRecipientEmail(""); })}>
        {busy ? "لحظة…" : "إنشاء رابط دعوة"}
      </button>
      {fresh && (
        <div className="notice" role="status" aria-label="رابط الدعوة الجديد">
          <b>رابط الدعوة جاهز{fresh.label ? ` لـ ${fresh.label}` : ""}</b> · {ROLE[fresh.role]} · صالح حتى {formatDay(fresh.expiresAtMs)}
          <p className="link-box">{inviteLink(shareOrigin(), fresh.token)}</p>
          {links(fresh.token, fresh.role, fresh.expiresAtMs, fresh.label, fresh.stableName, rows?.open.find(i => i.id === fresh.id)?.ownerRecordId)}
        </div>
      )}
      <h3 className="svc-sub">دعوات لم تُقبل بعد</h3>
      {rows === null && <p className="muted" role="status">جارٍ التحميل…</p>}
      {rows && rows.open.length === 0 && <p className="muted">لا دعوات مفتوحة. أنشئ رابطًا لتدعو مالكًا أو موظفًا.</p>}
      {rows?.open.filter(invite => primary || invite.role !== "admin").map((invite) => {
        const token = inviteTokenOf(invite.id);
        return (
          <div className="invite-row" key={invite.id} data-invite={invite.id}>
            <div className="spread"><b><bdi dir="auto">{invite.label || "بدون اسم"}</bdi></b><span className="pill">{ROLE[invite.role] || ""}</span></div>
            <small className="muted">صالحة حتى {formatDay(invite.expiresAtMs)}</small>
            {token ? links(token, invite.role, invite.expiresAtMs, invite.label, stableName, invite.ownerRecordId) : invite.addressed ? <p>لإعادة دعوة هذا الحساب، ألغِ الدعوة وأنشئ رابطًا جديدًا ببريده.</p> : (
              <>
                <p className="muted small">الرابط يظهر مرة واحدة عند إنشائه. لإرساله من جديد أنشئ رابطًا جديدًا (يلغي القديم).</p>
                {/* إسطبلي: الرابط الجديد يُنشأ أولاً ثم يُلغى القديم؛ إن تعذر الإنشاء يبقى القديم صالحاً. */}
                <button type="button" className="button outline" disabled={busy} onClick={() => void work(async () => {
                  setFresh(await createInvite({ role: invite.role, ownerRecordId: invite.ownerRecordId, label: invite.ownerRecordId ? "" : invite.label }));
                  await revokeInvite(invite.id);
                })}>رابط جديد</button>
              </>
            )}
            <button type="button" className="danger-text" disabled={busy} onClick={() => void work(async () => { await revokeInvite(invite.id); if (fresh?.id === invite.id) setFresh(null); })}>إلغاء الدعوة</button>
          </div>
        );
      })}
      {rows && rows.used.length > 0 && (
        <>
          <h3 className="svc-sub">دعوات قُبلت</h3>
          {rows.used.map((invite) => (
            <div className="invite-row" key={invite.id}>
              <div className="spread"><b><bdi dir="auto">{invite.usedByName || invite.label || "عضو"}</bdi></b><span className="pill">{ROLE[invite.role] || ""}</span></div>
              <small className="muted">انضم {invite.usedAtMs ? formatDay(invite.usedAtMs) : ""}</small>
            </div>
          ))}
        </>
      )}
    </section>
  );
}

// إسطبلي: صفحة سحبها المدير بنفسه «مسحوبة»، و«مخفية» لما أخفته إدارة المنصة.
const PAGE_STATE: Record<string, string> = { draft: "مسودة", pending: "بانتظار المراجعة", published: "منشورة", hidden: "مخفية", withdrawn: "مسحوبة" };
/** الصفحة العامة: ما يُنشر يُؤخذ من بيانات الإسطبل (الاسم، المدينة، الشعار) ومن هذه الشاشة، ولا يظهر للناس إلا بعد اعتماد إدارة المنصة. */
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
  const work = async (fn: () => Promise<unknown>, message: string) => {
    if (busy) return;
    setBusy(true); setError(""); setDone(""); setConfirm("");
    try { await fn(); await load(false); setDone(message); } catch (e) { setError(errorText(e)); } finally { setBusy(false); }
  };
  if (!info) return error ? <p className="notice" role="alert">{error}</p> : <p className="muted" role="status">جارٍ التحميل…</p>;
  const { page, stable } = info;
  const state = page.live ? "published" : page.hidden ? (page.hidden.by === "manager" ? "withdrawn" : "hidden") : page.request?.status === "pending" ? "pending" : "draft";
  const save = () => pageCommand("save", { reception, description: description.trim(), publishWhatsapp, website: website.trim(), mapUrl: mapUrl.trim() });
  const link = publicPageLink(shareOrigin(), stableId);
  return (
    <div dir="rtl">
      <p className="status-line">
        <span className={`pill ${state === "hidden" ? "red" : ""}`}>{PAGE_STATE[state]}</span>
        {page.live && page.request?.status === "pending" && <span className="pill">تعديل بانتظار المراجعة</span>}
      </p>
      {stable.suspended && <p className="notice" role="alert">الإسطبل موقوف مؤقتًا من إدارة المنصة{stable.suspensionReason ? `: ${stable.suspensionReason}` : ""}. الصفحة العامة متوقفة حتى إرجاعه.</p>}
      {page.hidden?.by === "platform" && !stable.suspended && <p className="notice" role="alert">أخفت إدارة المنصة الصفحة{page.hidden.reason ? `: ${page.hidden.reason}` : ""}. عدّلها ثم أرسلها للمراجعة من جديد.</p>}
      {page.request?.status === "rejected" && <p className="notice" role="alert">لم تُعتمد النسخة المرسلة{page.request.reason ? `: ${page.request.reason}` : ""}. عدّلها ثم أرسلها من جديد.</p>}
      {state === "pending" && <p className="notice">وصلت صفحتك لإدارة المنصة. تظهر للناس بعد اعتمادها.</p>}
      {page.live && page.request?.status === "pending" && <p className="notice">النسخة المعتمدة تبقى ظاهرة حتى يُعتمد تعديلك.</p>}
      <div className="stable-preview">
        <StableAvatar name={stable.name} logo={logo} />
        <div><b><bdi dir="auto">{stable.name}</bdi></b><small>{[stable.city, stable.district].filter(Boolean).join(" · ") || "أضف المدينة من بيانات الإسطبل"}</small></div>
      </div>
      <p className="muted small">الاسم والمدينة والشعار من «بيانات الإسطبل». <button type="button" className="text-link" onClick={onEditIdentity}>تعديل بيانات الإسطبل</button></p>
      <label className="field"><span>حالة الاستقبال</span><select value={reception} onChange={e=>setReception(e.target.value)}>
        <option value="">لم تُحدّد</option><option value="open">فيه أماكن للإيواء</option><option value="wait">قائمة انتظار</option><option value="full">مكتمل حاليًا</option>
      </select></label>
      <label className="field"><span>التعريف بالإسطبل</span>
        <textarea value={description} maxLength={400} placeholder="مثال: إيواء وتدريب ودروس ركوب للمبتدئين" onChange={(event) => setDescription(event.target.value)} /></label>
      {info.cover && <img className="cover-preview" src={info.cover} alt="صورة الغلاف" />}
      <ImagePick label="صورة الغلاف" value={info.cover} maxSide={1280} hint="اختيارية. صورة عريضة للإسطبل تظهر أعلى صفحته."
        onChange={(image) => void work(() => saveStableImage("cover", image), image ? "حُفظت صورة الغلاف" : "أُزيلت صورة الغلاف")} onError={setError} />
      <label className="check-row">
        <input type="checkbox" checked={publishWhatsapp} onChange={(event) => setPublishWhatsapp(event.target.checked)} />
        <span>أظهر رقم واتساب الإسطبل في الصفحة العامة
          <small className="muted" style={{ display: "block" }}>{stable.whatsapp ? <>الرقم: <bdi dir="ltr">{stable.whatsapp}</bdi></> : "لم تكتب رقم واتساب بعد؛ أضفه من «بيانات الإسطبل»."}</small></span>
      </label>
      <label className="field"><span>موقع الإسطبل على الخريطة</span>
        <input value={mapUrl} dir="ltr" inputMode="url" maxLength={300} placeholder="الصق رابط خرائط Google" onChange={(event) => setMapUrl(event.target.value)} /></label>
      <label className="field"><span>رابط موقع الإسطبل (اختياري)</span>
        <input value={website} dir="ltr" inputMode="url" maxLength={300} placeholder="https://" onChange={(event) => setWebsite(event.target.value)} /></label>
      {error && <p className="notice" role="alert">{error}</p>}
      {done && <p className="notice" role="status">{done}</p>}
      <button type="button" className="button gold" disabled={busy || stable.suspended}
        onClick={() => void work(async () => { await save(); await pageCommand("submit"); }, "أُرسلت الصفحة للمراجعة")}>
        {busy ? "لحظة…" : page.live ? "إرسال التعديل للمراجعة" : "إرسال للمراجعة"}
      </button>
      <button type="button" className="button outline" disabled={busy} onClick={() => void work(save, "حُفظت المسودة")}>حفظ بدون إرسال</button>
      {page.live && (
        <section className="card" aria-label="صفحتك المنشورة">
          <h2>صفحتك منشورة</h2>
          <button type="button" className="button outline" onClick={() => navigate(`/s/${stableId}`)}>افتح الصفحة العامة</button>
          <CopyButton text={link} label="نسخ رابط الصفحة" />
          <WhatsappShare text={sharePageMessage(stable.name, link)} />
        </section>
      )}
      {(page.live || state === "pending") && (
        confirm ? (
          <div className="notice" role="alert">
            {confirm === "withdraw" ? "تُسحب الصفحة من الدليل فورًا، ويُلغى أي طلب نشر سابق." : "يُزال رقم واتساب من الصفحة العامة فورًا، ويُلغى أي طلب نشر سابق."}
            <button type="button" className="button danger" disabled={busy}
              onClick={() => void work(async () => { await pageCommand(confirm === "withdraw" ? "withdraw" : "withdrawContact"); if (confirm === "contact") setPublishWhatsapp(false); },
                confirm === "withdraw" ? "سُحبت الصفحة" : "سُحب رقم واتساب من الصفحة")}>تأكيد السحب</button>
            <button type="button" className="text-link" onClick={() => setConfirm("")}>تراجع</button>
          </div>
        ) : (
          <p className="center">
            <button type="button" className="danger-text" disabled={busy} onClick={() => setConfirm("withdraw")}>سحب الصفحة العامة</button>
            {/* إسطبلي: الزر يتبع ما في الصفحة المنشورة فعلاً، لا خيار المسودة. */}
            {(page.options.publishWhatsapp || info.liveWhatsapp) && <button type="button" className="danger-text" disabled={busy} onClick={() => setConfirm("contact")}>سحب رقم واتساب من الصفحة</button>}
          </p>
        )
      )}
    </div>
  );
}
