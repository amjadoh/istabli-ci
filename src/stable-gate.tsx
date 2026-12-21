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
  admin: "مالك الإسطبل",
  employee: "موظف التشغيل",
  owner: "مالك خيل",
  viewer: "مشاهد",
  visitor: "زائر",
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
    if (!clean) { setError("اكتب اسم الإسطبل أولًا"); return; }
    if (city.trim().length < 2) { setError("اكتب المدينة التي فيها الإسطبل"); return; }
    // إسطبلي: الشعار والوصف والموقع مطلوبة عند التسجيل (تظهر في بطاقة الإسطبل وصفحته العامة).
    if (!logo) { setError("أضف شعار إسطبلك"); return; }
    if (description.trim().length < 20) { setError("اكتب وصفًا لإسطبلك وخدماته (سطر أو سطرين)"); return; }
    if (!isMapLink(mapUrl.trim())) { setError("حدّد موقع الإسطبل: اضغط «استخدم موقعي الحالي» أو الصق رابطه من خرائط Google"); return; }
    setBusy(true);
    setError("");
    try {
      await onCreate(clean, { city: city.trim(), district: district.trim(), logo, description: description.trim(), mapUrl: mapUrl.trim() });
    } catch (e) {
      setError(errorText(e) || "تعذر إنشاء الإسطبل؛ أعد المحاولة");
    } finally {
      setBusy(false);
    }
  }
  // موقع الإسطبل بضغطة: إحداثيات الجوال تتحول لرابط خرائط Google. الإحداثيات لا تُحفظ إلا ضمن هذا الرابط.
  function locate() {
    if (!navigator.geolocation) { setError("جوالك لا يدعم تحديد الموقع؛ الصق رابط الموقع من خرائط Google"); return; }
    setLocating(true); setError("");
    navigator.geolocation.getCurrentPosition(
      (position) => { setMapUrl(`https://www.google.com/maps?q=${position.coords.latitude.toFixed(6)},${position.coords.longitude.toFixed(6)}`); setLocating(false); },
      () => { setError("تعذر تحديد موقعك؛ اسمح للتطبيق بالموقع، أو الصق رابط الموقع من خرائط Google"); setLocating(false); },
      { enableHighAccuracy: true, timeout: 15000 },
    );
  }
  function openInvite() {
    const token = tokenFromInviteText(invite);
    if (!token) { setError("الصق رابط الدعوة كاملًا كما وصلك من إسطبلك"); return; }
    onInvite(token);
  }
  const invited = (
    <p className="muted small stable-gate-invited">
      عضو مدعو لإسطبل قائم؟ افتح رابط الدعوة الذي أرسله لك، أو اطلب من مالك الإسطبل إضافة بريدك
      {stables.email ? <> <bdi dir="ltr" className="ltr">{stables.email}</bdi></> : null} ثم افتح التطبيق من جديد.
    </p>
  );
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir="rtl">
      <main className="stable-gate" aria-label={shown === "pick" ? "اختيار الإسطبل" : shown === "owner" ? "مالك خيل" : "إنشاء إسطبل"}>
        <section className="stable-gate-card">
          <img className="stable-gate-logo" src="/brand/seal-256.png" alt={`ختم ${BRAND.name}`} width="84" height="84" />
          {shown === "pick" && (
            <>
              <h1>اختر الإسطبل</h1>
              <p className="muted">{stables.list.length > 1 ? "حسابك عضو في أكثر من إسطبل." : "افتح إسطبلك من القائمة، أو أنشئ إسطبلًا جديدًا."} بيانات كل إسطبل منفصلة تمامًا.</p>
              {issue && <p className="notice" role="alert">{issue}</p>}
              <ul className="stable-gate-list" aria-label="إسطبلاتي">
                {stables.list.map((stable) => (
                  <li key={stable.id}>
                    <button
                      type="button"
                      className="stable-gate-item"
                      data-stable={stable.id}
                      onClick={() => onSelect(stable.id)}
                    >
                      <StableAvatar name={stable.name} logo={logos[stable.id]} size="small" />
                      <span><bdi dir="auto">{stable.name || "إسطبل بلا اسم"}</bdi></span>
                      <small>{ROLE_LABELS[stable.role] || ""}</small>
                    </button>
                  </li>
                ))}
              </ul>
              <button type="button" className="stable-gate-link" onClick={() => go("create")}>
                إنشاء إسطبل جديد
              </button>
              <button type="button" className="stable-gate-link" onClick={onBrowse}>
                تصفح الإسطبلات
              </button>
            </>
          )}
          {shown === "create" && (
            <>
              <h1>أنشئ إسطبلك</h1>
              <p className="muted">دقيقتان وتبدأ: اسم إسطبلك وشعاره ووصفه وموقعه. الخيل والملاك والموظفون تضيفهم بعد الدخول.</p>
              {issue && <p className="notice" role="alert">{issue}</p>}
              <div className="stable-preview" aria-label="بطاقة إسطبلك">
                <StableAvatar name={name} logo={logo} />
                <div>
                  <b><bdi dir="auto">{name.trim() || "اسم إسطبلك"}</bdi></b>
                  <small>{[city.trim(), district.trim()].filter(Boolean).join(" · ") || "المدينة"}</small>
                </div>
              </div>
              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  void create();
                }}
              >
                <label className="field">
                  <span>اسم الإسطبل</span>
                  <input
                    value={name}
                    maxLength={NAME_MAX}
                    autoComplete="organization"
                    placeholder="مثال: إسطبل الريان"
                    onChange={(event) => setName(event.target.value)}
                  />
                </label>
                <label className="field">
                  <span>المدينة</span>
                  <input value={city} maxLength={PLACE_MAX} placeholder="مثال: الرياض" onChange={(event) => setCity(event.target.value)} />
                </label>
                <label className="field">
                  <span>الحي (اختياري)</span>
                  <input value={district} maxLength={PLACE_MAX} onChange={(event) => setDistrict(event.target.value)} />
                </label>
                <ImagePick label="الشعار" value={logo} maxSide={512} hint="يظهر في بطاقة إسطبلك وصفحته وعند أعضائه."
                  onChange={(image) => setLogo(image || "")} onError={setError} />
                <label className="field">
                  <span>وصف الإسطبل وخدماته</span>
                  <textarea value={description} maxLength={400} placeholder="مثال: إيواء وتدريب ودروس ركوب للمبتدئين، وساحة مغطاة." onChange={(event) => setDescription(event.target.value)} />
                </label>
                <div className="field">
                  <span>موقع الإسطبل</span>
                  <button type="button" className="stable-gate-locate" disabled={locating} onClick={locate}>
                    <MapPin size={16} aria-hidden="true" /> {locating ? "جارٍ تحديد الموقع…" : mapUrl ? "تحديث من موقعي الحالي" : "استخدم موقعي الحالي"}
                  </button>
                  <input value={mapUrl} dir="ltr" inputMode="url" maxLength={300} aria-label="رابط موقع الإسطبل على الخريطة" placeholder="أو الصق رابط خرائط Google"
                    onChange={(event) => setMapUrl(event.target.value)} />
                  {isMapLink(mapUrl.trim()) && <small className="muted">تم تحديد الموقع ✓</small>}
                </div>
                {error && <p className="notice" role="alert">{error}</p>}
                <button type="submit" className="button gold" disabled={busy}>
                  {busy ? "جارٍ الإنشاء…" : "إنشاء الإسطبل"}
                </button>
              </form>
              <p className="muted small">مجاني خلال فترة الإطلاق.</p>
              {invited}
              {hasStables ? (
                <button type="button" className="stable-gate-link" onClick={() => go("pick")}>
                  رجوع لإسطبلاتي
                </button>
              ) : (
                <>
                  <button type="button" className="stable-gate-link" onClick={() => go("owner")}>أنا مالك خيل ووصلني رابط دعوة</button>
                  <button type="button" className="stable-gate-link" onClick={onBrowse}>تصفح الإسطبلات</button>
                </>
              )}
            </>
          )}
          {shown === "owner" && (
            <>
              <h1>خيلك في إسطبلك</h1>
              <p className="muted">الدخول لخيلك يكون برابط دعوة من إسطبلك. افتح الرابط الذي وصلك، أو الصقه هنا.</p>
              {issue && <p className="notice" role="alert">{issue}</p>}
              <form onSubmit={(event) => { event.preventDefault(); openInvite(); }}>
                <label className="field">
                  <span>رابط الدعوة</span>
                  <input value={invite} dir="ltr" inputMode="url" autoComplete="off" onChange={(event) => setInvite(event.target.value)} />
                </label>
                {error && <p className="notice" role="alert">{error}</p>}
                <button type="submit" className="button gold">فتح الدعوة</button>
              </form>
              <p className="muted small stable-gate-invited">
                لم يصلك رابط؟ اطلبه من إسطبلك، أو تصفح الإسطبلات واطلب إيواء خيلك من صفحة الإسطبل.
              </p>
              <button type="button" className="stable-gate-link" onClick={onBrowse}>تصفح الإسطبلات</button>
              <button type="button" className="stable-gate-link" onClick={() => go("create")}>لدي إسطبل وأريد تسجيله</button>
            </>
          )}
          {onPlatform && <button type="button" className="stable-gate-link" onClick={onPlatform}>إدارة المنصة</button>}
          {deviceAlerts}
          <button type="button" className="stable-gate-link" onClick={onLogout}>
            تسجيل الخروج
          </button>
        </section>
      </main>
    </div>
  );
}
