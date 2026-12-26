import { direction as interfaceDirection } from "./i18n";
import { BrandSiteLogo } from "./brand-logo";
import { t } from "./i18n";
// بوابة الإسطبل: تظهر بعد الدخول (ببريد مؤكَّد) وقبل فتح أي إسطبل.
// بلا إسطبل: «أنشئ إسطبلك» (الاسم والمدينة والشعار والوصف والموقع كلها مطلوبة بطلب أمجد، وزر رئيسي واحد)، أو «الخيل المسجلة في إسطبلك» لمن اختار «أنا مالك خيل».
// بأكثر من إسطبل: «اختر الإسطبل». لا تُعرض هنا أي بيانات إسطبل؛ القائمة من فهرس عضويات الحساب (الاسم والصفة) وشعار كل إسطبل.
import { useEffect, useState, type ReactNode } from "react";
import { Building2, Compass, LogOut, Mail, MapPin, Plus, ShieldCheck, Trash2, Undo2 } from "lucide-react";
import { BRAND, brandAccentStyle } from "./brand";
import { errorText, type StableSession } from "./service";
import { memberLogo } from "./layer-service";
import { tokenFromInviteText } from "./layer-links";
import { ImagePick } from "./layers-ui";
import { StableAvatar } from "./stable-avatar";
import { DarkHeader } from "./dark-header";
import { Stitch } from "./look-sarj";
import { MAX_STABLES_PER_ACCOUNT } from "../functions/src/layer-text";
import { registerWindow } from "./open-windows";
import { displayNumber } from "./format";
import { navigate } from "./router";
import "./stable-gate.css";
// إسطبلي (الجولة ٣٢، D-06 وB-18): الصفة («نائب مالك الإسطبل» لمن ليس المنشئ) وحقل التعريف (300 حرف بعدّاد) من stable-fields.
import { atStableLimit, DescriptionField, membershipRoleLabel } from "./stable-fields";

/** نفس حدود الخادم (functions/src/stables.ts و layer-text.ts). */
const NAME_MAX = 60, PLACE_MAX = 40;
type Mode = "pick" | "create" | "owner";
const EMPTY = { name: "", city: "", district: "", logo: "", description: "", mapUrl: "" };
/** إسطبلي (العطل 61): ما كُتب في «أنشئ إسطبلك» يبقى لصاحبه إن غادر الشاشة (رابط دعوة، دليل الإسطبلات) وعاد. في الذاكرة فقط. */
let draft: { uid: string; values: typeof EMPTY } = { uid: "", values: EMPTY };
/** نفس ما يقبله الخادم (cleanMapUrl في functions/src/layer-text.ts). */
const isMapLink = (url: string) => /^https:\/\/(maps\.app\.goo\.gl\/|goo\.gl\/maps|maps\.google\.com\/|(www\.)?google\.[a-z.]{2,6}\/maps)/i.test(url);

export function StableGate({
  stables,
  issue,
  theme,
  intent = "",
  onCreate,
  onSelect,
  onInvite,
  onBrowse,
  onPlatform,
  deviceAlerts,
  onLogout,
}: {
  stables: StableSession;
  issue?: string;
  theme: string;
  /** ما اختاره صاحب الحساب في شاشة الترحيب: يحدد أول شاشة فقط، ولا يمنح شيئاً. */
  intent?: string;
  onCreate: (name: string, details: { city: string; district: string; logo?: string; description?: string; mapUrl?: string }) => Promise<unknown>;
  onSelect: (id: string) => void;
  onInvite: (token: string) => void;
  onBrowse: () => void;
  /** يظهر لمن فتح لوحة مشرف المنصة بهذا الحساب من قبل (رابط فقط؛ الخادم هو من يقرر). */
  onPlatform?: () => void;
  deviceAlerts?:ReactNode;
  onLogout: () => void;
}) {
  const hasStables = stables.list.length > 0, limited = atStableLimit(stables.list), uid = stables.uid || "";
  const kept = draft.uid === uid ? draft.values : EMPTY;
  // إسطبلي: «عندي إسطبل» من الترحيب يفتح «أنشئ إسطبلك» ولو كان للحساب إسطبلات (يعود للقائمة بزر).
  const [mode, setMode] = useState<Mode>(intent === "stable" ? "create" : hasStables ? "pick" : intent === "owner" ? "owner" : "create"),
    [name, setName] = useState(kept.name),
    [city, setCity] = useState(kept.city),
    [district, setDistrict] = useState(kept.district),
    [logo, setLogo] = useState(kept.logo),
    [description, setDescription] = useState(kept.description),
    [mapUrl, setMapUrl] = useState(kept.mapUrl),
    [locating, setLocating] = useState(false),
    [invite, setInvite] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [logos, setLogos] = useState<Record<string, string>>({});
  const shown: Mode = mode === "pick" && !hasStables ? "create" : mode;
  const go = (next: Mode) => { setMode(next); setError(""); };
  useEffect(() => { draft = { uid, values: { name, city, district, logo, description, mapUrl } }; }, [uid, name, city, district, logo, description, mapUrl]);
  // إسطبلي (العطل 60): رجوع الجوال من «أنشئ إسطبلك» إلى قائمة الإسطبلات، ومن «الخيل المسجلة» إلى الإنشاء. المكتوب يبقى.
  const inner: Mode | "" = shown === "pick" ? "" : hasStables ? "pick" : shown === "owner" ? "create" : "";
  useEffect(() => inner ? registerWindow({ close: () => { go(inner); return true; } }) : undefined, [inner]);
  // شعارات إسطبلات الحساب: يقرؤها كعضو في كل إسطبل (وثيقة الشعار فقط).
  const ids = stables.list.map((stable) => stable.id).join(",");
  useEffect(() => {
    let alive = true;
    for (const stable of stables.list)
      void memberLogo(stable.id).then((url) => { if (alive && url) setLogos((old) => ({ ...old, [stable.id]: url })); });
    return () => { alive = false; };
  }, [ids]);
  async function create() {
    if (busy) return;
    const clean = name.trim();
    if (!clean) { setError(t("enterTheStableNameFirst")); return; }
    if (city.trim().length < 2) { setError(t("enterTheCityWhereTheStableIs")); return; }
    // إسطبلي: الشعار والوصف والموقع مطلوبة عند التسجيل (تظهر في بطاقة الإسطبل وصفحته العامة).
    if (!logo) { setError(t("addYourStableLogo")); return; }
    if (description.trim().length < 20) { setError(t("describeYourStableAndItsServicesIn")); return; }
    if (!isMapLink(mapUrl.trim())) { setError(t("chooseUseMyCurrentLocationOrPaste")); return; }
    setBusy(true);
    setError("");
    try {
      await onCreate(clean, { city: city.trim(), district: district.trim(), logo, description: description.trim(), mapUrl: mapUrl.trim() });
      draft = { uid: "", values: EMPTY };
    } catch (e) {
      setError(errorText(e) || t("unableToCreateStableTryAgain"));
    } finally {
      setBusy(false);
    }
  }
  // موقع الإسطبل بضغطة: إحداثيات الجوال تتحول لرابط خرائط Google. الإحداثيات لا تُحفظ إلا ضمن هذا الرابط.
  function locate() {
    if (!navigator.geolocation) { setError(t("locationIsUnavailableOnThisDevicePaste")); return; }
    setLocating(true); setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => { setMapUrl(`https://www.google.com/maps?q=${position.coords.latitude.toFixed(6)},${position.coords.longitude.toFixed(6)}`); setLocating(false); },
      () => { setError(t("allowLocationAccessOrPasteAGoogle")); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  function openInvite() {
    const token = tokenFromInviteText(invite);
    if (!token) { setError(t("pasteTheCompleteInvitationLinkFromYour")); return; }
    onInvite(token);
  }
  const invited = (
    <p className="muted small stable-gate-invited">
      {t("invitedToAnExistingStableOpenYour")}
      {stables.email ? <> <bdi dir="ltr" className="ltr">{stables.email}</bdi></> : null}{t("thenReopenTheApp")}
    </p>
  );
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir={interfaceDirection}>
      <main className="stable-gate gate-photo" aria-label={shown === "pick" ? t("stableSelection") : shown === "owner" ? t("horseOwner2") : t("createStable2")}>
        <section className="stable-gate-card">
          {/* إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار مقصوص»): الشعار الكامل الشفاف بلا مربع ولا إطار (كان الشعار المربع ٨٤×٨٤ داخل إطار بني
              بزوايا مستديرة، فيظهر صغيرًا في صندوق). */}
          {/* إسطبلي (T-141، ملاحظة أمجد ٢٦ ديسمبر): رأس بصورة وعنوان كباقي صفحات «سرج». الرأس قهوة في المظهرين، فالشعار بنسخته الفاتحة. */}
          <div className={`gate-top${shown === "owner" ? " gate-long" : ""}`}>
            <DarkHeader />
            <BrandSiteLogo className="stable-gate-logo" alt={t("AppText18", {value1: BRAND.name})} width={76} height={96} theme="dark" />
            <h1>{shown === "pick" ? t("chooseAStable") : shown === "owner" ? t("yourHorsesAtTheStable") : t("createYourStable")}</h1>
          </div>
          {/* إسطبلي (D-131): عضو موقوف يعرف السبب بدل «أنشئ إسطبلك» وحدها. */}
          {(stables.disabledStables || []).map((x) => <p className="notice warning" role="status" key={x.id}>{t("membershipSuspendedOne", { name: x.name || t("unnamedStable") })}</p>)}
          {shown === "pick" && (
            <>
              <p className="muted">{stables.list.length > 1 ? t("youBelongToMoreThanOneStable") : t("openAStableFromTheListOr")} {t("eachStableHasItsOwnSeparateRecords")}</p>
              {issue && <p className="notice error" role="alert">{issue}</p>}
              <ul className="stable-gate-list" aria-label={t("myStables")}>
                {stables.list.map((stable) => (
                  <li key={stable.id}>
                    <button
                      type="button"
                      className="stable-gate-item"
                      data-stable={stable.id}
                      onClick={() => onSelect(stable.id)}
                    >
                      <StableAvatar name={stable.name} logo={logos[stable.id]} size="small" />
                      <span><bdi dir="auto">{stable.name || t("unnamedStable")}</bdi></span>
                      <small>{membershipRoleLabel(stable)}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="stable-gate-link" onClick={() => go("create")}>
                <Plus size={19} aria-hidden="true" /> {t("createANewStable")}
              </button>
              <button type="button" className="stable-gate-link" onClick={onBrowse}>
                <Compass size={19} aria-hidden="true" /> {t("browseStables")}
              </button>
            </>
          )}
          {shown === "create" && (
            <>
              {!limited && <p className="muted">{t("startWithYourStableSNameLogo")}</p>}
              {issue && <p className="notice error" role="alert">{issue}</p>}
              {limited ? <p className="notice" role="status">{t("stablesLimitReached", { count: displayNumber(MAX_STABLES_PER_ACCOUNT) })}</p> : <>
              <div className="stable-preview sj-patch" aria-label={t("yourStableCard")}><Stitch />
                <StableAvatar name={name} logo={logo} />
                <div>
                  <b><bdi dir="auto">{name.trim() || t("yourStableName")}</bdi></b>
                  <small>{[city.trim(), district.trim()].filter(Boolean).join(" · ") || t("city")}</small>
                </div>
              </div>
              {/* إسطبلي (الجولة ٣٢، B-18، إصلاح البناء): حقل التعريف صار required، فكان تحقق المتصفح يوقف الإرسال بفقاعته (بلغة المتصفح) قبل
                  رسائل التطبيق المرتبة («اكتب اسم الإسطبل»، «اكتب المدينة»...). noValidate يترك التحقق لـcreate() برسائله. */}
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  void create();
                }}
              >
                {/* إسطبلي (الجولة ٣٣): كل حقل مطلوب بعلامة «*» (من CSS: .stable-gate-req::after، فلا تدخل في اسم الحقل المقروء) كالتعريف (الاسم والمدينة والشعار والتعريف والموقع مطلوبة بقرار أمجد)؛ الحي وحده اختياري. */}
                <label className="field">
                  <span className="stable-gate-req">{t("stableName")}</span>
                  <input
                    aria-required="true"
                    value={name}
                    maxLength={NAME_MAX}
                    autoComplete="organization"
                    placeholder={t("exampleAlRayyanStable")}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span className="stable-gate-req">{t("city")}</span>
                  <input aria-required="true" value={city} maxLength={PLACE_MAX} placeholder={t("exampleRiyadh")} onChange={(event) => setCity(event.target.value)} />
                </label>
                <label className="field">
                  <span>{t("districtOptional")}</span>
                  <input value={district} maxLength={PLACE_MAX} onChange={(event) => setDistrict(event.target.value)} />
                </label>
                <div className="field stable-gate-logo-field">
                  <span className="stable-gate-req">{t("logo")}</span>
                  <ImagePick label={t("logo")} value={logo} maxSide={512} hint={t("shownOnYourStableCardPublicPage")}
                    onChange={(image) => setLogo(image || "")} onError={setError} />
                </div>
                <DescriptionField label={t("stableDescriptionAndServices")} value={description}
                  placeholder={t("exampleBoardingTrainingBeginnerRidingLessonsAnd")} onChange={setDescription} />
                <div className="field">
                  {/* إسطبلي (الجولة ٣٣، D-08): «الموقع على الخريطة» (stableLocation مشترك مع الصفحة العامة في layers-ui). */}
                  <span className="stable-gate-req">{t("locationOnMap")}</span>
                  <button type="button" className="stable-gate-locate" disabled={locating} onClick={locate}>
                    <MapPin size={16} aria-hidden="true" /> {locating ? t("findingLocation") : mapUrl ? t("updateFromCurrentLocation") : t("useMyCurrentLocation")}
                  </button>
                  <input aria-required="true" value={mapUrl} dir="ltr" inputMode="url" maxLength={300} aria-label={t("mapLinkForTheStable")} placeholder={t("orPasteAGoogleMapsLink")}
                    onChange={(event) => setMapUrl(event.target.value)} />
                  {isMapLink(mapUrl.trim()) && <small className="muted">{t("locationSet")}</small>}
                </div>
                {error && <p className="notice error" role="alert">{error}</p>}
                <button type="submit" className="button gold" disabled={busy}>
                  {busy ? t("creating") : t("createStable")}
                </button>
              </form>
              </>}
              {/* إسطبلي (D-023، قرار أمجد ٢١ ديسمبر): نص المجانية انشال لين يتحدد نموذج الدخل. */}
              {invited}
              {hasStables ? (
                <button type="button" className="stable-gate-link" onClick={() => go("pick")}>
                  <Undo2 size={19} aria-hidden="true" /> {t("backToMyStables")}
                </button>
              ) : (
                <>
                  <button type="button" className="stable-gate-link" onClick={() => go("owner")}><Mail size={19} aria-hidden="true" /> {t("iMAHorseOwnerWithAn")}</button>
                  <button type="button" className="stable-gate-link" onClick={onBrowse}><Compass size={19} aria-hidden="true" /> {t("browseStables")}</button>
                </>
              )}
            </>
          )}
          {shown === "owner" && (
            <>
              <p className="muted">{t("openTheInvitationFromYourStableOr")}</p>
              {issue && <p className="notice error" role="alert">{issue}</p>}
              <form onSubmit={(event) => { event.preventDefault(); openInvite(); }}>
                <label className="field">
                  <span>{t("invitationLink")}</span>
                  <input value={invite} dir="ltr" inputMode="url" autoComplete="off" onChange={(event) => setInvite(event.target.value)} />
                </label>
                {error && <p className="notice error" role="alert">{error}</p>}
                <button type="submit" className="button gold">{t("openInvitation")}</button>
              </form>
              <p className="muted small stable-gate-invited">
                {t("askYourStableForALinkOr")}
              </p>
              <button type="button" className="stable-gate-link" onClick={onBrowse}><Compass size={19} aria-hidden="true" /> {t("browseStables")}</button>
              <button type="button" className="stable-gate-link" onClick={() => go("create")}><Building2 size={19} aria-hidden="true" /> {t("iWantToRegisterMyStable")}</button>
            </>
          )}
          {onPlatform && <button type="button" className="stable-gate-link" onClick={onPlatform}><ShieldCheck size={19} aria-hidden="true" /> {t("platformAdministration")}</button>}
          <a href="/delete-account" className="stable-gate-link" onClick={(event) => { event.preventDefault(); navigate("/delete-account"); }}><Trash2 size={19} aria-hidden="true" /> {t("deleteAccount")}</a>
          {deviceAlerts}
          <button type="button" className="stable-gate-link" onClick={onLogout}>
            <LogOut size={19} aria-hidden="true" /> {t("signOut")}
          </button>
        </section>
      </main>
    </div>
  );
}
