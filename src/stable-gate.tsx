import { direction as interfaceDirection } from "./i18n";
import { t } from "./i18n";
// بوابة الإسطبل: تظهر بعد الدخول (ببريد مؤكَّد) وقبل فتح أي إسطبل.
// بلا إسطبل: «أنشئ إسطبلك» (الاسم والمدينة والشعار والوصف والموقع كلها مطلوبة بطلب أمجد، وزر رئيسي واحد)، أو «خيلك في إسطبلك» لمن اختار «أنا مالك خيل».
// بأكثر من إسطبل: «اختر الإسطبل». لا تُعرض هنا أي بيانات إسطبل؛ القائمة من فهرس عضويات الحساب (الاسم والصفة) وشعار كل إسطبل.
import { useEffect, useState, type ReactNode } from "react";
import { MapPin } from "lucide-react";
import { BRAND, brandAccentStyle } from "./brand";
import { errorText, type StableSession } from "./service";
import { memberLogo } from "./layer-service";
import { tokenFromInviteText } from "./layer-links";
import { ImagePick, StableAvatar } from "./layers-ui";
import "./stable-gate.css";

const ROLE_LABELS: Record<string, string> = {
  admin: t("stableOwner"),
  employee: t("staffMember"),
  owner: t("horseOwner2"),
  viewer: t("ownerSAgent"),
  visitor: t("visitor2"),
};
/** نفس حدود الخادم (functions/src/stables.ts و layer-text.ts). */
const NAME_MAX = 60, PLACE_MAX = 40;
type Mode = "pick" | "create" | "owner";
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
  const hasStables = stables.list.length > 0;
  // إسطبلي: «عندي إسطبل» من الترحيب يفتح «أنشئ إسطبلك» ولو كان للحساب إسطبلات (يعود للقائمة بزر).
  const [mode, setMode] = useState<Mode>(intent === "stable" ? "create" : hasStables ? "pick" : intent === "owner" ? "owner" : "create"),
    [name, setName] = useState(""),
    [city, setCity] = useState(""),
    [district, setDistrict] = useState(""),
    [logo, setLogo] = useState(""),
    [description, setDescription] = useState(""),
    [mapUrl, setMapUrl] = useState(""),
    [locating, setLocating] = useState(false),
    [invite, setInvite] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [logos, setLogos] = useState<Record<string, string>>({});
  const shown: Mode = mode === "pick" && !hasStables ? "create" : mode;
  const go = (next: Mode) => { setMode(next); setError(""); };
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
      {stables.email ? <> <bdi dir="ltr" className="ltr">{stables.email}</bdi></> : null} {t("thenReopenTheApp")}
    </p>
  );
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir={interfaceDirection}>
      <main className="stable-gate" aria-label={shown === "pick" ? t("stableSelection") : shown === "owner" ? t("horseOwner2") : t("createStable2")}>
        <section className="stable-gate-card">
          <img className="stable-gate-logo" src="/brand/seal-256.png" alt={t("AppText18", {value1: BRAND.name})} width="84" height="84" />
          {shown === "pick" && (
            <>
              <h1>{t("chooseAStable")}</h1>
              <p className="muted">{stables.list.length > 1 ? t("youBelongToMoreThanOneStable") : t("openAStableFromTheListOr")} {t("eachStableHasItsOwnSeparateRecords")}</p>
              {issue && <p className="notice" role="alert">{issue}</p>}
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
                      <small>{ROLE_LABELS[stable.role] || ""}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="stable-gate-link" onClick={() => go("create")}>
                {t("createANewStable")}
              </button>
              <button type="button" className="stable-gate-link" onClick={onBrowse}>
                {t("browseStables")}
              </button>
            </>
          )}
          {shown === "create" && (
            <>
              <h1>{t("createYourStable")}</h1>
              <p className="muted">{t("startWithYourStableSNameLogo")}</p>
              {issue && <p className="notice" role="alert">{issue}</p>}
              <div className="stable-preview" aria-label={t("yourStableCard")}>
                <StableAvatar name={name} logo={logo} />
                <div>
                  <b><bdi dir="auto">{name.trim() || t("yourStableName")}</bdi></b>
                  <small>{[city.trim(), district.trim()].filter(Boolean).join(" · ") || t("city")}</small>
                </div>
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void create();
                }}
              >
                <label className="field">
                  <span>{t("stableName")}</span>
                  <input
                    value={name}
                    maxLength={NAME_MAX}
                    autoComplete="organization"
                    placeholder={t("exampleAlRayyanStable")}
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>{t("city")}</span>
                  <input value={city} maxLength={PLACE_MAX} placeholder={t("exampleRiyadh")} onChange={(event) => setCity(event.target.value)} />
                </label>
                <label className="field">
                  <span>{t("districtOptional")}</span>
                  <input value={district} maxLength={PLACE_MAX} onChange={(event) => setDistrict(event.target.value)} />
                </label>
                <ImagePick label={t("logo")} value={logo} maxSide={512} hint={t("shownOnYourStableCardPublicPage")}
                  onChange={(image) => setLogo(image || "")} onError={setError} />
                <label className="field">
                  <span>{t("stableDescriptionAndServices")}</span>
                  <textarea value={description} maxLength={400} placeholder={t("exampleBoardingTrainingBeginnerRidingLessonsAnd")} onChange={(event) => setDescription(event.target.value)} />
                </label>
                <div className="field">
                  <span>{t("stableLocation")}</span>
                  <button type="button" className="stable-gate-locate" disabled={locating} onClick={locate}>
                    <MapPin size={16} aria-hidden="true" /> {locating ? t("findingLocation") : mapUrl ? t("updateFromCurrentLocation") : t("useMyCurrentLocation")}
                  </button>
                  <input value={mapUrl} dir="ltr" inputMode="url" maxLength={300} aria-label={t("mapLinkForTheStable")} placeholder={t("orPasteAGoogleMapsLink")}
                    onChange={(event) => setMapUrl(event.target.value)} />
                  {isMapLink(mapUrl.trim()) && <small className="muted">{t("locationSet")}</small>}
                </div>
                {error && <p className="notice" role="alert">{error}</p>}
                <button type="submit" className="button gold" disabled={busy}>
                  {busy ? t("creating") : t("createStable")}
                </button>
              </form>
              <p className="muted small">{t("freeDuringTheLaunchPeriod")}</p>
              {invited}
              {hasStables ? (
                <button type="button" className="stable-gate-link" onClick={() => go("pick")}>
                  {t("backToMyStables")}
                </button>
              ) : (
                <>
                  <button type="button" className="stable-gate-link" onClick={() => go("owner")}>{t("iMAHorseOwnerWithAn")}</button>
                  <button type="button" className="stable-gate-link" onClick={onBrowse}>{t("browseStables")}</button>
                </>
              )}
            </>
          )}
          {shown === "owner" && (
            <>
              <h1>{t("yourHorsesAtTheStable")}</h1>
              <p className="muted">{t("openTheInvitationFromYourStableOr")}</p>
              {issue && <p className="notice" role="alert">{issue}</p>}
              <form onSubmit={(event) => { event.preventDefault(); openInvite(); }}>
                <label className="field">
                  <span>{t("invitationLink")}</span>
                  <input value={invite} dir="ltr" inputMode="url" autoComplete="off" onChange={(event) => setInvite(event.target.value)} />
                </label>
                {error && <p className="notice" role="alert">{error}</p>}
                <button type="submit" className="button gold">{t("openInvitation")}</button>
              </form>
              <p className="muted small stable-gate-invited">
                {t("askYourStableForALinkOr")}
              </p>
              <button type="button" className="stable-gate-link" onClick={onBrowse}>{t("browseStables")}</button>
              <button type="button" className="stable-gate-link" onClick={() => go("create")}>{t("iWantToRegisterMyStable")}</button>
            </>
          )}
          {onPlatform && <button type="button" className="stable-gate-link" onClick={onPlatform}>{t("platformAdministration")}</button>}
          <a href="/delete-account" className="stable-gate-link">{t("deleteAccount")}</a>
          {deviceAlerts}
          <button type="button" className="stable-gate-link" onClick={onLogout}>
            {t("signOut")}
          </button>
        </section>
      </main>
    </div>
  );
}
