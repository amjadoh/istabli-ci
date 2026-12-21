import { FINANCE } from "../functions/src/finance-terms";
// إسطبلي: الصفحة الرئيسية قبل الدخول (تصميم أمجد 2026-11-19):
// صورة خيل عربية في الأعلى ← جملة واحدة تعرّف بالتطبيق ← ثلاث أيقونات (مالك الإسطبل، مالك الخيل، الزوّار).
// الضغط على أيقونة يوسّع تحتها أهم مزايا تلك الفئة بالصور (لقطات حقيقية ببيانات العرض المصطنعة)، ثم زر البدء المناسب لها.
// التسجيل: زر «تسجيل الدخول» في رأس الصفحة لمن له حساب، وزر البدء في نهاية مزايا كل فئة للجديد.
import { useEffect, useRef, useState } from "react";
import { ArrowUpLeft, ChevronLeft, ChevronRight, X } from "lucide-react";
import { BRAND } from "./brand";
import "./landing.css";

export type Audience = "stable" | "owner" | "visitor";
type Feature = { image: string; title: string; text: string };
// أيقونات الفئات صور حقيقية في شارات دائرية (المصادر في public/brand/المصدر.md).
const TILE_ALT: Record<Audience, string> = { stable: "مرابط خيل خشبية", owner: "رأس حصان عربي أدهم", visitor: "فارسة على صهوة حصان" };
const GROUPS: Record<Audience, { label: string; pitch: string; cta: string; features: Feature[] }> = {
  stable: {
    label: "مالك الإسطبل", pitch: "أدِر إسطبلك كله من جوالك، باسمه وشعاره.", cta: "سجّل إسطبلك مجانًا",
    features: [
      { image: "stable-home", title: "لوحة المتابعة", text: `مهام اليوم والمتأخرات و${FINANCE.monthResult} أمامك فور فتح التطبيق.` },
      { image: "stable-horses", title: "الخيل والملّاك", text: "سجل لكل خيل ومالكه ونوع إيوائه، وكل مالك يتابع خيله بنفسه." },
      { image: "stable-feed", title: "المخزون والتغذية", text: "مخزون العلف وبرنامج التغذية لكل خيل، مع تنبيه قبل نفاد الصنف." },
      { image: "stable-expenses", title: "المصروفات", text: "الكهرباء والرواتب والعلف والبيطرة في مكان واحد، شهرًا بشهر." },
      { image: "stable-collect", title: "التحصيل", text: "رسوم الإيواء تُحتسب تلقائيًا، وتعرف من سدّد ومن تأخّر." },
      { image: "visitor-stable", title: "صفحة إسطبلك", text: "صفحة عامة بشعارك وخدماتك وموقعك، يحجز منها الزوّار." },
    ],
  },
  owner: {
    label: "مالك الخيل", pitch: "خيلك أمام عينيك أينما كنت.", cta: "ادخل لمتابعة خيلك",
    features: [
      { image: "owner-home", title: "كل ما يخصّك", text: "خيلك المسجّلة والمبلغ المستحق وطلباتك في شاشة واحدة." },
      { image: "owner-horses", title: "خيلك وأحوالها", text: "نوع الإيواء والتغذية وحالة كل خيل، يحدّثها الإسطبل أولًا بأول." },
      { image: "owner-account", title: "كشف حسابك", text: "رسوم الإيواء والخدمات وكل دفعة سدّدتها، بوضوح تام." },
      { image: "visitor-stable", title: "طلب الإيواء", text: "تصفّح الإسطبلات واطلب إيواء خيلك، وتابع طلبك حتى يُعتمد." },
    ],
  },
  visitor: {
    label: "الزوّار", pitch: "اكتشف الإسطبلات واحجز زيارتك بسهولة.", cta: "تصفّح الإسطبلات",
    features: [
      { image: "visitor-directory", title: "دليل الإسطبلات", text: "تصفّح الإسطبلات بحسب مدينتك، دون تسجيل." },
      { image: "visitor-stable", title: "الخدمات والحجز", text: "اطّلع على خدمات الإسطبل وأسعاره وموقعه، واحجز زيارتك من جوالك." },
    ],
  },
};
const ORDER: Audience[] = ["stable", "owner", "visitor"];

/** عرض المزايا: صورة واحدة كل مرة، بالسحب يمينًا ويسارًا أو بالسهمين أو بالنقاط. */
function Slides({ label, features }: { label: string; features: Feature[] }) {
  const [index, setIndex] = useState(0), touch = useRef<{ x: number; y: number } | null>(null);
  const last = features.length - 1, go = (next: number) => setIndex(Math.max(0, Math.min(last, next)));
  const feature = features[index];
  return (
    <div className="landing-slides" role="group" aria-roledescription="عرض شرائح" aria-label={label}
      onTouchStart={(event) => { touch.current = { x: event.touches[0].clientX, y: event.touches[0].clientY }; }}
      onTouchEnd={(event) => {
        if (!touch.current) return;
        const dx = event.changedTouches[0].clientX - touch.current.x, dy = event.changedTouches[0].clientY - touch.current.y;
        touch.current = null;
        // الواجهة من اليمين لليسار: السحب لليمين يُظهر التالي، ولليسار يعيد السابق.
        if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) go(index + (dx > 0 ? 1 : -1));
      }}>
      <div className="landing-stage">
        <button type="button" className="landing-arrow" aria-label="السابق" disabled={index === 0} onClick={() => go(index - 1)}><ChevronRight size={22} /></button>
        <span className="landing-frame"><span className="landing-shot" data-slide={index}><img key={feature.image + index} src={`/tour/${feature.image}.jpg`} alt="" /></span></span>
        <button type="button" className="landing-arrow" aria-label="التالي" disabled={index === last} onClick={() => go(index + 1)}><ChevronLeft size={22} /></button>
      </div>
      <div className="landing-caption" aria-live="polite">
        <b>{feature.title}</b>
        <small>{feature.text}</small>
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
        <img src="/brand/mare.jpg" alt="فرس عربية رمادية يتطاير عُرفها" width="1440" height="960" />
      </div>
      <section className="landing-head">
        <p className="landing-brand"><img src="/brand/seal-256.png" alt="" width="28" height="28" />{BRAND.name}</p>
        <h1>يجمع ملّاك الإسطبلات وملّاك الخيل في مكان واحد، ويتيح للزوّار حجز زياراتهم بسهولة.</h1>
      </section>

      {/* الفئات الثلاث: الاختيار يعرض المزايا فقط ولا يمنح شيئاً. */}
      <section className="welcome" aria-label="اختر فئتك">
        <div className="choices">
          {ORDER.map((key) => (
            <button type="button" key={key} className="choice-card" data-choice={key} aria-haspopup={key === "visitor" ? undefined : "dialog"} aria-expanded={key === "visitor" ? undefined : open === key} onClick={() => key === "visitor" ? onStart(key) : setOpen(key)}>
              <span className="choice-art"><img src={`/brand/tiles/${key === "owner" ? "horse" : key === "visitor" ? "rider" : "stable"}.jpg`} alt={TILE_ALT[key]} width="360" height="360" /></span>
              <b>{GROUPS[key].label}</b>
            </button>
          ))}
        </div>
        <button type="button" className="button outline landing-enter" onClick={() => onStart("visitor")}>تصفح الإسطبلات <ArrowUpLeft size={18} aria-hidden="true" /></button>
        <p className="welcome-links"><button type="button" className="text-link" onClick={onAbout}>عن {BRAND.name}</button></p>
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
  return (
    <dialog ref={ref} dir="rtl" className="landing-sheet" aria-label={`مزايا ${group.label}`} onCancel={(event) => { event.preventDefault(); onClose(); }}>
      <div className="landing-sheet-bar">
        <div className="landing-tabs" role="tablist" aria-label="الفئات">
          {ORDER.map((key) => <button type="button" role="tab" key={key} aria-selected={key === audience} onClick={() => onPick(key)}>{GROUPS[key].label}</button>)}
        </div>
        <button type="button" className="icon-button" onClick={onClose} aria-label="إغلاق"><X /></button>
      </div>
      <div className="landing-panel-body" data-panel={audience} key={audience}>
        <p className="landing-pitch">{group.pitch}</p>
        <Slides label={`مزايا ${group.label}`} features={group.features} />
        <button type="button" className="button gold landing-cta" onClick={onStart}>{group.cta} <ArrowUpLeft size={20} aria-hidden="true" /></button>
      </div>
    </dialog>
  );
}
