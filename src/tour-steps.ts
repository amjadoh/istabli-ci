import { FINANCE } from "../functions/src/finance-terms";
import { BRAND } from "./brand";
import type { Actor } from "../functions/src/domain";

/** Raise this when the tour changes enough that every member should see it again. */
export const TOUR_VERSION = 2;

export type TourIcon =
  | "welcome" | "nav" | "tasks" | "chart" | "horse" | "edit" | "add" | "stock"
  | "wallet" | "receipt" | "bell" | "account" | "request" | "done" | "owners" | "statement" | "login"
  | "services" | "booking" | "preview";

/** Something the app opens for the step, so the tour can point inside it (a horse file, a statement, the menu). */
export type TourAction = "horse-detail" | "account" | "account-menu";

export type TourStep = {
  id: string;
  /** Page to open before highlighting; the tour moves through the real app. */
  tab?: string;
  action?: TourAction;
  /** Candidate elements, first visible wins. "selector|text" matches an element by its exact text. No target = a centred card. */
  targets?: string[];
  icon: TourIcon;
  title: string;
  body: string;
  kind?: "welcome" | "finale";
  /** A new stable or owner has nothing to show yet: point at where it starts and say what will appear. */
  empty?: { targets: string[]; body: string };
};
export type TourAudience = "manager" | "owner" | "visitor" | "member" | "guest";

const nav = (tab: string) => `.bottom-nav [data-tour-tab="${tab}"]`;
const menuNote = "يمكنك إعادة الجولة في أي وقت من قائمة حسابك (اضغط اسمك في الأعلى) ← «جولة في التطبيق»، والشرح المفصّل في «التعليمات».";

export function tourAudience(actor: { role: string } | null): TourAudience {
  if (!actor) return "guest";
  if (actor.role === "admin" || actor.role === "employee") return "manager";
  if (actor.role === "visitor") return "visitor";
  return actor.role === "owner" ? "owner" : "member";
}

export function tourSteps(actor: { role: string } | null): TourStep[] {
  const audience = tourAudience(actor);
  if (audience === "guest")
    return [
      { id: "welcome", kind: "welcome", icon: "welcome", title: `أهلاً بك في ${BRAND.name}`,
        body: "جولة سريعة تعرّفك على خدمات الإسطبل، وكيف تدخل ببريدك أو بحساب Google وتسجّل خيلك وتتابعه من جوالك." },
      // إسطبلي (المرحلة ٣): شاشة الترحيب صارت ثلاثة اختيارات (صاحب إسطبل، مالك خيل، زائر).
      { id: "services", icon: "horse", targets: [".welcome .choices"], title: "خدماتنا",
        body: "مالك الإسطبل يسجّل إسطبله ويدير خيله وحساباته، ومالك الخيل يتابع خيله، والزائر يتصفح الإسطبلات ويحجز زيارته. اختر ما يناسبك." },
      { id: "request", icon: "request", targets: ['.welcome [data-choice="owner"]'], title: "سجّل خيلك",
        body: "اضغط «مالك الخيل» ثم زر الدخول، وادخل ببريدك وكلمة المرور أو بحساب Google: افتح رابط الدعوة من إسطبلك، أو تصفح الإسطبلات واطلب إيواء خيلك وتابع الطلب حتى يعتمده الإسطبل." },
      { id: "login", icon: "login", targets: ["header .header-login"], title: "لديك حساب؟",
        body: "ادخل ببريدك وكلمة المرور أو بحساب Google لتجد خيلك، وكشف حسابك، وطلباتك، وإشعارات الإسطبل." },
      { id: "finale", kind: "finale", icon: "done", title: `مرحبًا بك في ${BRAND.name}`,
        body: "بعد الدخول تظهر لك جولة خاصة بحسابك. افتح «الزوّار» لتصفح الإسطبلات، أو اختر «مالك الإسطبل» أو «مالك الخيل» للاطلاع على المزايا." },
    ];
  if (audience === "manager")
    return [
      { id: "welcome", kind: "welcome", icon: "welcome", title: `مرحبًا بك في ${BRAND.name}`,
        body: "جولة سريعة لمالك الإسطبل: أين تجد كل خدمة، وكيف تضيف وتعدّل الخيل والمخزون والتحصيل والمصروفات والملاك." },
      { id: "nav", icon: "nav", targets: [".bottom-nav"], title: "كل الأقسام في متناول يدك",
        body: "من الشريط السفلي تنتقل بين الرئيسية والخيل والمخزون والتحصيل والمصروفات." },
      { id: "today", tab: "dashboard", icon: "tasks", targets: ['[aria-label="مهام اليوم"]', nav("dashboard")], title: "مهام اليوم",
        body: "أول ما تراه: المتأخر على الملاك، واستحقاق اليوم، والمخزون الذي يحتاج إلى توفير. اضغط أي مهمة لتفتحها." },
      { id: "finance", tab: "dashboard", icon: "chart", targets: ['[aria-label="تحصيل مستحقات الملاك"]', ".hf-hero", nav("dashboard")], title: "صورتك المالية",
        body: "إيرادات الشهر وتكاليفه، ونسبة تحصيل مستحقات الملاك، وكفاية المخزون، وقائمة الدخل لأي فترة." },
      { id: "add-horse", tab: "horses", icon: "add", targets: ['.round-add[aria-label="إضافة خيل"]', nav("horses")], title: "إضافة خيل",
        body: "من هنا تسجّل خيلًا جديدًا: مالكه، وتغذيته، ورسوم إيوائه، ومتى يدفع المالك (بداية الفترة أو نهايتها)." },
      { id: "horse", tab: "horses", action: "horse-detail", icon: "edit", targets: ["dialog[open] button|تعديل", ".horse-card", nav("horses")], title: "تعديل بيانات الخيل",
        body: `اضغط على الخيل ليفتح ملفه: في الأعلى حسابه بثلاثة أرقام (${FINANCE.horseDue}، و${FINANCE.care}، و${FINANCE.result})، وتحته خدماته تسجّلها من الملف نفسه. ومن «تعديل» تغيّر بياناته ورسومه وتغذيته ومتى يدفع المالك.`,
        empty: { targets: ['.round-add[aria-label="إضافة خيل"]', nav("horses")],
          body: "لا توجد خيل حتى الآن. بعد أن تضيف خيلًا، اضغط عليه ليفتح ملفه، ومنه «تعديل» لتغيير بياناته ورسومه ومتى يدفع المالك." } },
      { id: "stock", tab: "inventory", icon: "stock", targets: ["main button|تعديل الصنف", nav("inventory")], title: "المخزون وتعديل الأصناف",
        body: "أصناف العلف والمكملات ومدة كفاية المخزون، و«تعديل الصنف» يغيّر بياناته أو الموجود فعلياً. السعر يأتي من الشراء (المصروفات ← مشتريات المخزون)، والصنف الجديد لا يُضاف إلى تغذية الخيل إلا بعد أول شراء. وإذا نفد المخزون يُحسب الصرف بآخر سعر شراء.",
        empty: { targets: [".round-add", nav("inventory")],
          body: "لا توجد أصناف حتى الآن. أضف أول صنف من هنا، ثم عدّله من «تعديل الصنف» تحت بطاقته." } },
      { id: "income", tab: "income", icon: "wallet", targets: ['[data-tour="collect-card"]', nav("income")], title: "التحصيل",
        body: `كل خيل بحالته: «${FINANCE.next}» أو «${FINANCE.today}» أو «${FINANCE.late}» بالأحمر. اضغط «${FINANCE.statement}» لأي خيل.`,
        empty: { targets: [nav("income")],
          body: `عندما تضيف خيلًا له رسوم إيواء يظهر هنا بحالته: «${FINANCE.next}» أو «${FINANCE.today}» أو «${FINANCE.late}»، ومنه تسجّل الدفعات.` } },
      { id: "statement", tab: "income", action: "account", icon: "statement",
        targets: ['dialog[aria-label="كشف حساب الخيل"] button|تسجيل دفعة', 'dialog[aria-label="كشف حساب الخيل"]', nav("income")], title: "كشف الحساب وتصحيح الدفعات",
        body: `افتح بنود الشهر لمراجعة «${FINANCE.settled}» والباقي. اختر «تسجيل دفعة» لسداد جديد أو لمتأخرات. لتصحيح دفعة أو إلغائها افتح سندها في الكشف.`,
        empty: { targets: [nav("income")], body: "كشف حساب كل خيل يفتح من التحصيل: فيه الأشهر، وتسجيل الدفعات، وتصحيح أي دفعة سُجّلت بالخطأ." } },
      { id: "expenses", tab: "expenses", icon: "receipt", targets: ['.round-add[aria-label="إضافة مصروف"]', nav("expenses")], title: "المصروفات",
        body: "أضف راتبًا أو علاجًا أو أي مصروف، وسجّل سداده. ولتعديله اضغط «تعديل» على بطاقته قبل أن يرتبط بسداد. والمحمّل على المالك يُضاف إلى كشف حسابه." },
      { id: "owners", tab: "owners", icon: "owners", targets: ["main button|تعديل البيانات", '.round-add[aria-label="إضافة مالك"]'], title: "سجل الملاك",
        body: "أضف مالكًا من زر الإضافة، و«تعديل البيانات» لتغيير اسمه وجواله. ويمكنك دعوته ليستخدم التطبيق ويتابع خيله بنفسه.",
        empty: { targets: ['.round-add[aria-label="إضافة مالك"]'], body: "أضف الملاك من هنا، ثم عدّل بياناتهم من «تعديل البيانات» على بطاقة كل مالك." } },
      { id: "services", tab: "services", icon: "services", targets: ['.svc-tabs button|الخدمات', ".svc-tabs"], title: "خدمات الإسطبل",
        body: "هنا تضيف خدماتك: الإيواء، والتمشية الآلية (Walker)، والمسبح، والحذوة… وتحدد هل هي شهرية أم بالمرة، وهل تظهر في طلب تسجيل الخيل أم لا. وكلها تُضاف إلى حساب الخيل مع الإيواء." },
      { id: "bookings", tab: "services", icon: "booking", targets: ['.svc-tabs button|الحجوزات', ".svc-tabs"], title: "حجز الملاك والزوار",
        body: "زيارة الإسطبل وركوب الخيل بمواعيد وسعة تحددها، وسعر للزائر وسعر للمالك (أو مجاني). تؤكد الحجز، وتسجّل الحضور أو عدم الحضور، والرسوم تُحسب حسب سياسة الإلغاء." },
      { id: "bell", icon: "bell", targets: ['header [aria-label="التنبيهات"]'], title: "التنبيهات",
        body: "هنا يصلك كل جديد: استحقاق التحصيل، ونقص المخزون، والحجوزات الجديدة، وتحديثات التطبيق." },
      { id: "switch", action: "account-menu", icon: "preview", targets: [".account-popover button|تبديل المستخدم (مؤقت)", ".account-popover"], title: "شاهد التطبيق بعين المالك والزائر",
        body: "من قائمة حسابك اضغط «تبديل المستخدم» واختر مالكًا أو زائرًا، لترى التطبيق كما يرونه تمامًا. للمشاهدة فقط ولا يُنفَّذ أي شيء، وفي أول مرة تظهر لك جولتهم." },
      { id: "account", action: "account-menu", icon: "account", targets: [".account-popover", ".account-menu-toggle"], title: "قائمة حسابك",
        body: "تُفتح عندما تضغط اسمك في الأعلى: الخدمات والحجوزات، والتعليمات، وجولة في التطبيق، وسجل الملاك، وطلبات تسجيل الخيل، والأعضاء، والبلاغات، والإشعارات، والمظهر." },
      { id: "finale", kind: "finale", icon: "done", title: "جاهز، الإسطبل بين يديك", body: menuNote },
    ];
  if (audience === "visitor")
    return [
      { id: "welcome", kind: "welcome", icon: "welcome", title: `مرحبًا بك في ${BRAND.name}`,
        body: "جولة سريعة: كيف تحجز زيارة للإسطبل أو ركوب خيل، وتتابع حجوزاتك وحسابك." },
      { id: "nav", icon: "nav", targets: [".bottom-nav"], title: "كل شيء في مكان واحد",
        body: "من الشريط السفلي: الخدمات، وحجوزاتي، وحسابي." },
      { id: "book", tab: "services", icon: "booking", targets: [nav("services")], title: "احجز موعدك",
        body: "اختر الخدمة، واليوم، والوقت المتاح، واقرأ سياسة الحجز ووافق عليها. الإسطبل يؤكد الحجز، والدفع في الإسطبل." },
      { id: "mine", tab: "bookings", icon: "request", targets: [nav("bookings")], title: "حجوزاتي",
        body: "حالة كل حجز: بانتظار التأكيد، أو مؤكد. ويمكنك الإلغاء قبل الموعد، والإلغاء مجاني قبل المهلة المحددة في السياسة." },
      { id: "account", tab: "more", icon: "wallet", targets: [nav("more")], title: "حسابي",
        body: "المبلغ المستحق عليك للإسطبل وتفاصيله. إذا كانت عليك رسوم عدم حضور، سددها في الإسطبل لتعود إلى الحجز مباشرة." },
      { id: "finale", kind: "finale", icon: "done", title: "جاهز", body: menuNote },
    ];
  const owner = audience === "owner";
  return [
    { id: "welcome", kind: "welcome", icon: "welcome", title: `مرحبًا بك في ${BRAND.name}`,
      body: owner ? "جولة سريعة للمالك: أين تتابع خيلك، وتسجّل خيلًا جديدًا، وترى كشف حسابك ودفعاتك." : "جولة سريعة: أين تتابع طلباتك وحسابك وإشعارات الإسطبل." },
    { id: "nav", icon: "nav", targets: [".bottom-nav"], title: "كل شيء في مكان واحد",
      body: owner ? "من الشريط السفلي: الرئيسية، وخيلي، وطلباتي، والتحصيل، وحسابي." : "من الشريط السفلي: الرئيسية، وطلباتي، والتحصيل، وحسابي." },
    ...(owner
      ? [{ id: "horse", tab: "horses", action: "horse-detail", icon: "horse", targets: ["dialog[open]", ".horse-card", nav("horses")], title: "ملف خيلك",
          body: "اضغط على خيلك ليفتح ملفه: حالته، وتغذيته، وخدماته (مثل التمشية والمسبح)، وكشف حسابه. وإذا أردت تغيير شيء في بياناته فتواصل مع إدارة الإسطبل.",
          empty: { targets: [nav("horses")], body: "تظهر خيلك هنا فور اعتماد الإسطبل تسجيلها، ومنها ترى ملف كل خيل وكشف حسابه." } } as TourStep]
      : []),
    { id: "request", tab: "requests", icon: "request", targets: ['.round-add[aria-label="طلب تسجيل خيل"]', nav("requests")], title: "طلب تسجيل خيل",
      body: "تريد إيواء خيل في الإسطبل؟ قدّم الطلب من هنا، واختر الخدمات التي تريدها مع الإيواء، وتابع حالته خطوة بخطوة حتى يُعتمد." },
    ...(owner
      ? [{ id: "services", tab: "services", icon: "booking", targets: [".svc-tabs button|حجز موعد", ".svc-tabs"], title: "احجز موعدًا لك ولخيلك",
          body: "زيارة الإسطبل أو ركوب خيلك بموعد محدد، وكثير منها مجاني لملاك الخيل. ومن «حجوزاتي» تتابع مواعيدك. وتجدها في قائمة حسابك ← «الخدمات والحجز»." } as TourStep]
      : []),
    { id: "income", tab: "income", icon: "wallet", targets: ['[data-tour="collect-card"]', nav("income")], title: "حسابك ودفعاتك",
      body: `كشف حسابك: ما سُدد، والمبلغ «${FINANCE.next}»، وما تأخر، مع سندات دفعاتك.`,
      empty: { targets: [nav("income")], body: `بعد تسجيل خيلك يظهر هنا كشف حسابك: ما سُدد، والمبلغ «${FINANCE.next}»، وما تأخر، مع سندات دفعاتك.` } },
    { id: "bell", icon: "bell", targets: ['header [aria-label="التنبيهات"]'], title: "التنبيهات",
      body: "هنا تصلك رسائل الإسطبل، وإشعار حل بلاغك، وتحديثات التطبيق." },
    { id: "account", action: "account-menu", icon: "account", targets: [".account-popover", ".account-menu-toggle"], title: "قائمة حسابك",
      body: "تُفتح عندما تضغط اسمك في الأعلى: التعليمات، وجولة في التطبيق، والإشعارات، وسجل العمليات، وبيانات حسابك والمظهر." },
    { id: "finale", kind: "finale", icon: "done", title: "جاهز", body: menuNote },
  ];
}

// إسطبلي: الجولة تُذكر لكل نوع مستخدم (إدارة، مالك، زائر...)، فمدير ينضم زائراً لإسطبل آخر، أو زائر صار مالكاً، يرى جولته الجديدة.
const key = (uid: string, audience = "") => "stables.tour." + uid + (audience ? "." + audience : "");
type Store = Pick<Storage, "getItem" | "setItem">;
/** Shown once to every member (existing ones included) until they finish or skip it. */
export function needsTour(actor: Pick<Actor, "uid" | "tourVersion"> & { role?: string }, store?: Store) {
  if (Number(actor.tourVersion || 0) >= TOUR_VERSION) return false;
  const audience = actor.role ? tourAudience({ role: actor.role }) : "";
  try { return Number(store?.getItem(key(actor.uid, audience)) || 0) < TOUR_VERSION; } catch { return true; }
}
/** Visitors (not signed in) are remembered on this phone only. */
export const GUEST = "guest";
export function markTourSeen(uid: string, store?: Store, role?: string) {
  try { store?.setItem(key(uid, role ? tourAudience({ role }) : ""), String(TOUR_VERSION)); } catch {}
}
