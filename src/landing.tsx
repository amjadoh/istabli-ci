import { t } from "./i18n";
import { BrandSiteLogo, useDrawnTheme } from "./brand-logo";
import { LanguageChoice } from "./i18n/language-choice";
import { direction, language } from "./i18n";
import { landingShot } from "./landing-image";
import { FINANCE } from "./i18n/finance";
// إسطبلي: الصفحة الرئيسية قبل الدخول (تصميم أمجد 2026-11-19):
// صورة خيل عربية في الأعلى ← جملة واحدة تعرّف بالتطبيق ← ثلاث أيقونات (مالك الإسطبل، مالك الخيل، الزوّار).
// الضغط على أيقونة يوسّع تحتها أهم مزايا تلك الفئة بالصور (لقطات حقيقية ببيانات العرض المصطنعة)، ثم زر البدء المناسب لها.
// التسجيل: زر «تسجيل الدخول» في رأس الصفحة لمن له حساب، وزر البدء في نهاية مزايا كل فئة للجديد.
import { useEffect, useRef, useState } from "react";
import { ArrowUpLeft, ChevronLeft, ChevronRight, X } from "lucide-react";
import { BRAND } from "./brand";
import { useGuardedWindow } from "./report-dialog";
import "./landing.css";

export type Audience = "stable" | "owner" | "visitor";
type Feature = { image: string; title: string; text: string };
// أيقونات الفئات صور حقيقية في شارات دائرية (المصادر في public/brand/المصدر.md).
const TILE_ALT: Record<Audience, string> = { stable: t("woodenHorseStalls"), owner: t("headOfABlackArabianHorse"), visitor: t("riderOnHorseback") };
const GROUPS: Record<Audience, { label: string; pitch: string; cta: string; features: Feature[] }> = {
  stable: {
    label: t("stableOwner"), pitch: t("manageYourStableFromYourPhoneUsing"), cta: t("registerYourStableForFree"),
    features: [
      { image: "stable-home", title: t("dashboard"), text: t("landingSummary",{net:FINANCE.monthResult}) },
      { image: "stable-horses", title: t("horsesAndOwners"), text: t("keepARecordOfEachHorseIts") },
      { image: "stable-feed", title: t("inventoryAndFeed"), text: t("trackFeedStockAndEachHorseS") },
      { image: "stable-expenses", title: t("expenses"), text: t("seeElectricitySalariesFeedAndVeterinaryExpenses") },
      { image: "stable-collect", title: t("paymentsReceived"), text: t("boardingFeesAccrueAutomaticallySeeWhoHas") },
      { image: "visitor-stable", title: t("yourStablePage"), text: t("visitorsCanBookFromAPublicPage") },
    ],
  },
  owner: {
    label: t("horseOwner"), pitch: t("followYourHorsesWhereverYouAre"), cta: t("signInToSeeYourHorses"),
    features: [
      { image: "owner-home", title: t("yourOverview"), text: t("seeYourRegisteredHorsesDuesAndRequests") },
      { image: "owner-horses", title: t("yourHorses"), text: t("seeBoardingFeedAndUpdatesFromThe") },
      { image: "owner-account", title: t("yourAccountStatement"), text: t("reviewBoardingFeesServicesAndEachPayment") },
      { image: "visitor-stable", title: t("requestBoarding"), text: t("browseStablesRequestBoardingAndTrackYour") },
    ],
  },
  visitor: {
    label: t("visitor"), pitch: t("exploreStablesAndBookAVisit"), cta: t("browseStables2"),
    features: [
      { image: "visitor-directory", title: t("stableDirectory"), text: t("browseStablesByCityWithoutSigningIn") },
      { image: "visitor-stable", title: t("servicesBookings"), text: t("seeTheStableSServicesPricesAnd") },
    ],
  },
};
const ORDER: Audience[] = ["stable", "owner", "visitor"];

/** عرض المزايا: صورة واحدة كل مرة، بالسحب يمينًا ويسارًا أو بالسهمين أو بالنقاط. */
function Slides({ label, features }: { label: string; features: Feature[] }) {
  const [index, setIndex] = useState(0), touch = useRef<{ x: number; y: number } | null>(null);
  const last = features.length - 1, go = (next: number) => setIndex(Math.max(0, Math.min(last, next)));
  const feature = features[index];
  // إسطبلي (الجولة ٢٨): لقطة الشريحة بمظهر الشاشة («كريمي» للفاتح و«قهوة» للداكن)، وتتبدل فورًا معه كالشعار.
  const theme = useDrawnTheme();
  return (
    <div className="landing-slides" role="group" aria-roledescription={t("slideshow")} aria-label={label}
      onTouchStart={(event) => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
      onTouchEnd={(event) => {
        if (!touch.current) return;
        const dx = event.changedTouches[0].clientX - touch.current.x, dy = event.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        // الواجهة من اليمين لليسار: السحب لليمين يُظهر التالي، ولليسار يعيد السابق.
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) go(index + (dx > 0 ? 1 : -1) * (direction === "rtl" ? 1 : -1));
      }}>
      <div className="landing-stage">
        <button type="button" className="landing-arrow" aria-label={t("previous")} disabled={index === 0} onClick={() => go(index - 1)}><ChevronRight size={22} /></button>
        <span className="landing-frame"><span className="landing-shot" data-slide={index}><img key={feature.image + index} src={landingShot(feature.image,language,theme)} alt="" /></span></span>
        <button type="button" className="landing-arrow" aria-label={t("next")} disabled={index === last} onClick={() => go(index + 1)}><ChevronLeft size={22} /></button>
      </div>
      <div className="landing-caption" aria-live="polite">
        <b>{feature.title}</b>
        <small><bdi dir="auto">{feature.text}</bdi></small>
      </div>
      <div className="landing-dots">
        {features.map((item, i) => <button type="button" key={item.title} aria-label={item.title} aria-current={i === index} onClick={() => go(i)} />)}
      </div>
    </div>
  );
}

export function Landing({ onStart, onAbout }: {
  /** زر البدء في نهاية مزايا الفئة: التطبيق يقرر ما يفتحه لكل فئة. */
  onStart: (audience: Audience) => void;
  onAbout: () => void;
}) {
  const [open, setOpen] = useState<Audience | null>(null);
  const group = open ? GROUPS[open] : null;
  // الصفحة شاشة واحدة بلا تمرير: الصورة تأخذ ما يتبقى من الارتفاع، ومزايا الفئة تُفتح في نافذة فوقها.
  return (
    <div className="landing">
      <div className="landing-hero">
        <img src="/brand/mare.jpg" alt={t("greyArabianMareWithAFlowingMane")} width="1440" height="960" />
      </div>
      <section className="landing-head">
        {/* إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار مقصوص»): الشعار المعتمد الكامل وحده (كانت علامة صغيرة وبجانبها الاسم نصًا،
            والاسم داخل الشعار الكامل). */}
        <p className="landing-brand"><BrandSiteLogo alt={direction === "rtl" ? BRAND.name : BRAND.latinName} width={64} height={80} /></p>
        <h1>{t("stableOwnersAndHorseOwnersCanManage")}</h1>
      </section>

      {/* أنواع العضوية الثلاثة (مالك الإسطبل، مالك الخيل، الزائر) بلفظ الموقع نفسه: الاختيار يعرض المزايا فقط ولا يمنح شيئاً. */}
      {/* إسطبلي (الجولة ٣٢، D-01، الصف 53): «اختر نوع العضوية» عنوان ظاهر قصير فوق الأنواع (كان في aria-label وحده). */}
      <section className="welcome" aria-labelledby="welcome-title">
        <h2 id="welcome-title" className="welcome-title">{t("chooseYourAccountType")}</h2>
        <div className="choices">
          {ORDER.map((key) => (
            <button type="button" key={key} className="choice-card" data-choice={key} aria-haspopup={key === "visitor" ? undefined : "dialog"} aria-expanded={key === "visitor" ? undefined : open === key} onClick={() => key === "visitor" ? onStart(key) : setOpen(key)}>
              <span className="choice-art"><img src={`/brand/tiles/${key === "owner" ? "horse" : key === "visitor" ? "rider" : "stable"}.jpg`} alt={TILE_ALT[key]} width="360" height="360" /></span>
              <b>{GROUPS[key].label}</b>
            </button>
          ))}
        </div>
        <button type="button" className="button outline landing-enter" onClick={() => onStart("visitor")}>{t("browseStables")} <ArrowUpLeft size={18} aria-hidden="true" /></button>
        <p className="welcome-links"><LanguageChoice /><button type="button" className="text-link" onClick={onAbout}>{t("about")} {direction === "rtl" ? BRAND.name : BRAND.latinName}</button></p>
        {group && open && (
          <FeatureSheet audience={open} onPick={setOpen} onClose={() => setOpen(null)} onStart={() => { const audience = open; setOpen(null); onStart(audience); }} />
        )}
      </section>
    </div>
  );
}

/** مزايا الفئة في نافذة بملء الشاشة: شرائح بالصور ثم زر البدء، بلا تمرير. */
function FeatureSheet({ audience, onPick, onClose, onStart }: { audience: Audience; onPick: (audience: Audience) => void; onClose: () => void; onStart: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), group = GROUPS[audience];
  useEffect(() => { ref.current?.showModal(); return () => ref.current?.close(); }, []);
  // إسطبلي (العطل 60): زر رجوع الجوال يغلق نافذة نوع العضوية بدل الخروج من التطبيق.
  useGuardedWindow(ref, onClose, false);
  return (
    <dialog ref={ref} dir={direction} className="landing-sheet" aria-label={t("featuresFor",{name:group.label})} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="landing-sheet-bar">
        <div className="landing-tabs" role="tablist" aria-label={t("accountTypes")}>
          {ORDER.map((key) => <button type="button" role="tab" key={key} aria-selected={key === audience} onClick={() => onPick(key)}>{GROUPS[key].label}</button>)}
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label={t("close")}><X /></button>
      </div>
      <div className="landing-panel-body" data-panel={audience} key={audience}>
        <p className="landing-pitch">{group.pitch}</p>
        <Slides label={t("featuresFor",{name:group.label})} features={group.features} />
        <button type="button" className="button gold landing-cta" onClick={onStart}>{group.cta} <ArrowUpLeft size={20} aria-hidden="true" /></button>
      </div>
    </dialog>
  );
}
