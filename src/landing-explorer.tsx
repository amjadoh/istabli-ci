import { useEffect, useRef, useState, useSyncExternalStore, type ComponentType, type FocusEvent, type KeyboardEvent } from "react";
import { Bell, CalendarCheck, CalendarDays, ChartColumn, Check, ClipboardList, Compass, Home, Package, Store, UserPlus, Wallet } from "lucide-react";
import { direction, language, t } from "./i18n";
import { useDrawnTheme } from "./brand-logo";
import { EXPLORER, EXPLORER_ORDER, explorerImage, explorerSmallImage, type ExplorerAudience } from "./landing-explorer-data";
import { SECTION_TITLES } from "./public-site-data";
import { HorseIcon } from "./role-navigation";
// إسطبلي: «مستكشف التطبيق» في الصفحة الرئيسية للحاسب (قرار أمجد: عرض الخدمات بتبويبات يستكشفها الزائر، لا عرضًا يُمرَّر).
// تبويبات الحسابات الثلاثة ← قائمة إمكانات كل حساب ← شاشة نسخة المتصفح الحقيقية داخل إطار متصفح مع وصفها وما يستطيع فعله.
// الانتقال التلقائي بين إمكانات الحساب الظاهر هادئ: يتوقف عند المرور بالمؤشر أو التركيز أو خروج القسم من الشاشة،
// ويتوقف نهائيًا عند أول نقرة أو استعمال للوحة المفاتيح، ولا يبدّل تبويب الحساب أبدًا، ولا يعمل مع تقليل الحركة.
// مدة كل إمكانية في landing-wide.css (حركة lw-progress): شريط التقدم نفسه هو المؤقت، فيتوقفان ويكملان معًا.

type Icon = ComponentType<{ size?: number }>;
const ICONS: Record<string, Icon> = {
  "stable.home": Home, "stable.horses": HorseIcon, "stable.dues": Wallet, "stable.inventory": Package,
  "stable.reports": ChartColumn, "stable.services": CalendarDays, "stable.invites": UserPlus,
  "owner.horses": HorseIcon, "owner.statement": Wallet, "owner.requests": ClipboardList, "owner.alerts": Bell,
  "visitor.directory": Compass, "visitor.page": Store, "visitor.bookings": CalendarCheck,
};
// إسطبلي: عنوان التبويبات «أنواع العضوية» (قرار أمجد ٣٠ نوفمبر)، والحسابات الثلاثة بالمفرد كما في التطبيق («الزائر» لا «الزوّار»).
const AUDIENCES = {
  stable: { label: "stableOwner", view: "lwViewStable", tile: "stable", cta: "lwHeroPrimary" },
  owner: { label: "horseOwner", view: "lwViewOwner", tile: "horse", cta: "signInToSeeYourHorses" },
  visitor: { label: "visitor", view: "lwViewVisitor", tile: "rider", cta: "browseStables2" },
} as const;

const REDUCE = "(prefers-reduced-motion: reduce)";
function subscribeMotion(change: () => void) {
  const query = window.matchMedia(REDUCE);
  query.addEventListener("change", change);
  return () => query.removeEventListener("change", change);
}
const reducedMotion = () => window.matchMedia(REDUCE).matches;

export function LandingExplorer({ brand, onStart, request = null, compact = false }: {
  brand: string; onStart: (audience: ExplorerAudience) => void;
  /** رابط من الرأس أو التذييل طلب تبويب حساب بعينه («لملاك الخيل» مثلًا). */
  request?: { audience: ExplorerAudience; turn: number } | null;
  /** موقع الجوال: قائمة الإمكانات شريط أفقي يُسحب، وبلا انتقال تلقائي (اللمس اختيار من الزائر). */
  compact?: boolean;
}) {
  const [audience, setAudience] = useState<ExplorerAudience>("stable");
  const [picked, setPicked] = useState<Record<ExplorerAudience, number>>({ stable: 0, owner: 0, visitor: 0 });
  // auto: الانتقال التلقائي ما دام الزائر لم يتحكم بنفسه. يتوقف مؤقتًا بالمؤشر والتركيز وخروج القسم من الشاشة.
  const [auto, setAuto] = useState(true), [hover, setHover] = useState(false), [focus, setFocus] = useState(false), [inView, setInView] = useState(false);
  const [seen, setSeen] = useState<ReadonlySet<string>>(() => new Set(["stable:0"]));
  const reduced = useSyncExternalStore(subscribeMotion, reducedMotion, () => true);
  // إسطبلي (الجولة ٢٨): لقطات المظهر المرسوم («كريمي» للفاتح و«قهوة» للداكن)، وتتبدل فورًا مع المظهر كالشعار.
  const theme = useDrawnTheme();
  const panel = useRef<HTMLDivElement>(null);
  const list = EXPLORER[audience], index = picked[audience], active = list[index];
  const running = auto && !reduced && !compact, paused = hover || focus || !inView;

  useEffect(() => {
    const node = panel.current;
    if (!node || typeof IntersectionObserver === "undefined") { setInView(true); return; }
    const observer = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), { threshold: 0.35 });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // الصور تُحمَّل عند الحاجة: الشاشة الظاهرة، ومعها التالية ما دام الانتقال التلقائي يعمل (ليكون التبديل بلا وميض).
  useEffect(() => {
    setSeen((before) => {
      const wanted = [`${audience}:${index}`, ...(running ? [`${audience}:${(index + 1) % list.length}`] : [])].filter((key) => !before.has(key));
      return wanted.length ? new Set([...before, ...wanted]) : before;
    });
  }, [audience, index, running, list.length]);

  const take = () => setAuto(false);
  // طلب تبويب من رابط خارجي هو اختيار من الزائر: يُفتح التبويب ويتوقف الانتقال التلقائي.
  useEffect(() => { if (request) { setAuto(false); setAudience(request.audience); } }, [request?.turn]);
  const pick = (next: number) => setPicked((before) => ({ ...before, [audience]: next }));
  function moveAudience(event: KeyboardEvent) {
    const at = EXPLORER_ORDER.indexOf(audience), last = EXPLORER_ORDER.length - 1;
    const forward = direction === "rtl" ? "ArrowLeft" : "ArrowRight", back = direction === "rtl" ? "ArrowRight" : "ArrowLeft";
    const next = event.key === forward ? (at === last ? 0 : at + 1) : event.key === back ? (at === 0 ? last : at - 1) : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    take();
    setAudience(EXPLORER_ORDER[next]);
    document.getElementById(`lw-tab-${EXPLORER_ORDER[next]}`)?.focus();
  }
  function moveCapability(event: KeyboardEvent) {
    const last = list.length - 1;
    // القائمة عمودية على الحاسب (سهمان لأعلى ولأسفل) وأفقية في موقع الجوال (سهمان باتجاه القراءة).
    const forward = compact ? (direction === "rtl" ? "ArrowLeft" : "ArrowRight") : "ArrowDown", back = compact ? (direction === "rtl" ? "ArrowRight" : "ArrowLeft") : "ArrowUp";
    const next = event.key === forward ? (index === last ? 0 : index + 1) : event.key === back ? (index === 0 ? last : index - 1) : event.key === "Home" ? 0 : event.key === "End" ? last : -1;
    if (next < 0) return;
    event.preventDefault();
    take();
    pick(next);
    const tab = document.getElementById(`lw-cap-${audience}-${list[next].id}`);
    tab?.focus();
    if (compact) tab?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  const blur = (event: FocusEvent<HTMLElement>) => { if (!event.currentTarget.contains(event.relatedTarget)) setFocus(false); };

  return (
    <section className="lw-section lw-explorer" id="lw-explore" aria-labelledby="lw-explore-title" data-auto={running ? (paused ? "paused" : "running") : "off"}
      onPointerDown={take} onFocus={() => setFocus(true)} onBlur={blur}>
      {/* «إسطبل واحد، ثلاث واجهات»: الإسطبل نفسه يراه كل حساب من جهته، وسطر تحت اسم كل تبويب يقول ما يراه. */}
      <p className="lw-kicker">{t("lwExploreKicker")}</p>
      <h2 id="lw-explore-title">{t(SECTION_TITLES.explore, { brand })}</h2>
      <p className="lw-explore-lead">{t("lwExploreLead")}</p>
      <div className="lw-audiences" role="tablist" aria-label={t("lwAudiences")} onKeyDown={moveAudience}>
        {EXPLORER_ORDER.map((key) => (
          <button type="button" role="tab" key={key} id={`lw-tab-${key}`} data-audience={key} aria-selected={key === audience} aria-controls="lw-explore-panel"
            tabIndex={key === audience ? 0 : -1} onClick={() => { take(); setAudience(key); }}>
            <span className="lw-audience-art"><img src={`/brand/tiles/${AUDIENCES[key].tile}.jpg`} alt="" width="360" height="360" /></span>
            <span className="lw-audience-name"><b>{t(AUDIENCES[key].label)}</b><small>{t(AUDIENCES[key].view)}</small></span>
          </button>
        ))}
      </div>
      <div className="lw-explore-panel" role="tabpanel" id="lw-explore-panel" aria-labelledby={`lw-tab-${audience}`} ref={panel}
        onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <div className="lw-cap-side">
          <div className="lw-caps" role="tablist" aria-orientation={compact ? "horizontal" : "vertical"} aria-label={t("lwExploreList")} onKeyDown={moveCapability}>
            {list.map((item, i) => {
              const Icon = ICONS[`${audience}.${item.id}`];
              return (
                <button type="button" role="tab" key={`${audience}.${item.id}`} id={`lw-cap-${audience}-${item.id}`} className="lw-cap" aria-selected={i === index}
                  aria-controls="lw-explore-stage" tabIndex={i === index ? 0 : -1} onClick={() => { take(); pick(i); }}>
                  <span className="lw-cap-icon" aria-hidden="true"><Icon size={20} /></span>
                  <span className="lw-cap-name">{t(item.title)}</span>
                  {/* شريط التقدم هو مؤقت الانتقال: نهاية حركته تنقل إلى الإمكانية التالية في الحساب نفسه. */}
                  {i === index && running && <span className="lw-progress" aria-hidden="true"
                    onAnimationEnd={(event) => { if (event.target === event.currentTarget) pick((index + 1) % list.length); }} />}
                </button>
              );
            })}
          </div>
          <button type="button" className="button outline lw-explore-cta" data-choice={audience} onClick={() => onStart(audience)}>{t(AUDIENCES[audience].cta)}</button>
        </div>
        <div className="lw-explore-stage" role="tabpanel" id="lw-explore-stage" aria-labelledby={`lw-cap-${audience}-${active.id}`} tabIndex={0}>
          {/* لقطة نسخة المتصفح نفسها داخل إطار متصفح بنسبتها (لا تُمدّ)؛ شاشات الجوال في قسمها الخاص أسفل الصفحة. */}
          <div className="lw-screen">
            <div className="lw-browser-bar" aria-hidden="true"><i /><i /><i /><span /></div>
            <div className="lw-screen-view" key={audience}>
              {list.map((item, i) => (i === index || seen.has(`${audience}:${i}`)) && (
                <img key={item.id} src={explorerImage(audience, item, language, theme)} alt={t(item.title)} width="1280" height="800" data-active={i === index ? "" : undefined}
                  /* موقع الجوال: النسخة المصغّرة (٧٢٠) لكل الجوالات، والحاسب كما هو. sizes على الجوال ٢٤٠ عمدًا (أصغر من الإطار الفعلي):
                     شاشات الجوال بدقة ٣ كانت ستطلب اللقطة الكاملة ١٢٨٠ لإطار عرضه ٣٥٠، واللقطة هنا معاينة مصغّرة تكفيها ٧٢٠. الأجهزة اللوحية بعرضها الفعلي. */
                  srcSet={compact ? `${explorerSmallImage(audience, item, language, theme)} 720w, ${explorerImage(audience, item, language, theme)} 1280w` : undefined}
                  sizes={compact ? "(max-width: 639.98px) 240px, calc(100vw - 40px)" : undefined}
                  aria-hidden={i === index ? undefined : true} loading={i === index ? "eager" : "lazy"} />
              ))}
            </div>
          </div>
          <div className="lw-stage-copy" key={`${audience}.${active.id}`}>
            <div>
              <h3>{t(active.title)}</h3>
              <p className="lw-stage-text">{t(active.text)}</p>
            </div>
            <div>
              <p className="lw-points-label">{t("lwExplorePoints")}</p>
              <ul className="lw-points">
                {active.points.map((point) => <li key={point}><Check size={17} aria-hidden="true" /><span>{t(point)}</span></li>)}
              </ul>
            </div>
          </div>
        </div>
      </div>
      <p className="lw-sample-note">{t("lwSampleNote")}</p>
    </section>
  );
}
