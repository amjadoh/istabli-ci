import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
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
const menuNote = t("toRepeatTheTourTapYourName");

export function tourAudience(actor: { role: string } | null): TourAudience {
  if (!actor) return "guest";
  if (actor.role === "admin" || actor.role === "employee") return "manager";
  if (actor.role === "visitor") return "visitor";
  return actor.role === "owner" ? "owner" : "member";
}

/** إسطبلي (D-127): الجولة بلفظ العضوية: نائب المالك (`primary` = false) والموظف والوكيل لا يُقال لهم «جولة لمالك الإسطبل»، والموظف لا
 *  تعرض له ما لا يراه (صافي الشهر والرواتب) ولا ما ليس له (إضافة الخدمات وتعديل المبالغ). الخطوات نفسها. */
export function tourSteps(actor: { role: string; primary?: boolean } | null): TourStep[] {
  const audience = tourAudience(actor), employee = actor?.role === "employee", agent = actor?.role === "viewer";
  if (audience === "guest")
    return [
      { id: "welcome", kind: "welcome", icon: "welcome", title: t("tourstepsText8", {value1: BRAND.name}),
        body: t("seeStableServicesSignInWithEmail") },
      // إسطبلي (المرحلة ٣): شاشة الترحيب صارت ثلاثة اختيارات (صاحب إسطبل، مالك خيل، زائر).
      { id: "services", icon: "horse", targets: [".welcome .choices"], title: t("ourServices"),
        body: t("stableOwnersManageTheirStableHorsesAnd") },
      { id: "request", icon: "request", targets: ['.welcome [data-choice="owner"]'], title: t("registerYourHorses"),
        body: t("chooseHorseOwnerAndSignInWith") },
      { id: "login", icon: "login", targets: ["header .header-login"], title: t("alreadyHaveAnAccount"),
        body: t("signInWithEmailAndPasswordOr") },
      { id: "finale", kind: "finale", icon: "done", title: t("tourstepsText3", {value1: BRAND.name}),
        body: t("signInForAnAccountSpecificTour") },
    ];
  if (audience === "manager")
    return [
      { id: "welcome", kind: "welcome", icon: "welcome", title: t("tourstepsText3", {value1: BRAND.name}),
        body: t(employee ? "tourWelcomeStaff" : actor?.primary === false ? "tourWelcomeDeputy" : "findStableServicesAndLearnHowTo") },
      { id: "nav", icon: "nav", targets: [".bottom-nav"], title: t("findEachSection"),
        body: t("useTheBottomBarForHomeHorses") },
      { id: "today", tab: "dashboard", icon: "tasks", targets: [t("ariaLabelTodaySTasks"), nav("dashboard")], title: t("todaySTasks"),
        body: t("startWithOverdueAmountsDuesTodayAnd") },
      { id: "finance", tab: "dashboard", icon: "chart", targets: [t("ariaLabelOwnerCollections"), ".hf-hero", nav("dashboard")], title: t(employee ? "tourStaffDuesTitle" : "financialOverview"),
        body: t(employee ? "tourStaffDues" : "seeMonthlyRevenueAndCostsTheOwner") },
      { id: "add-horse", tab: "horses", icon: "add", targets: [t("roundAddAriaLabelAddHorse"), nav("horses")], title: t("addHorse"),
        body: t("registerAHorseWithItsOwnerFeeding") },
      { id: "horse", tab: "horses", action: "horse-detail", icon: "edit", targets: [t("dialogOpenButtonEdit"), ".horse-card", nav("horses")], title: t("editHorseDetails"),
        body: employee ? t("tourStaffHorse") : t("tourstepsText7", {value1: FINANCE.expectedBoarding, value4: t("services"), value2: FINANCE.care, value3: FINANCE.result}),
        empty: { targets: [t("roundAddAriaLabelAddHorse"), nav("horses")],
          body: t("onceYouAddAHorseOpenIts") } },
      { id: "stock", tab: "inventory", icon: "stock", targets: ["[data-tour=stock-item]", nav("inventory")], title: t("manageStockItems"),
        body: t("reviewFeedSupplementsAndStockCoverageUse"),
        empty: { targets: [".round-add", nav("inventory")],
          body: t("addYourFirstItemHereUseEdit") } },
      { id: "income", tab: "income", icon: "wallet", targets: ['[data-tour="collect-card"]', nav("income")], title: t("paymentsReceived"),
        body: t("tourstepsText6", {value1: FINANCE.next, value2: FINANCE.today, value3: FINANCE.late, value4: FINANCE.ownerStatement}),
        empty: { targets: [nav("income")],
          body: t("tourstepsText5", {value1: FINANCE.next, value2: FINANCE.today, value3: FINANCE.late}) } },
      { id: "statement", tab: "income", action: "account", icon: "statement",
        targets: [t("dialogAriaLabelHorseAccountStatementButton"), t("dialogAriaLabelHorseAccountStatement"), nav("income")], title: t("accountStatementsAndPaymentCorrections"),
        body: t(employee ? "tourStaffStatement" : "tourstepsText4", {value1: FINANCE.settled}),
        empty: { targets: [nav("income")], body: t("openAHorseSAccountStatementFrom") } },
      { id: "expenses", tab: "expenses", icon: "receipt", targets: [t("roundAddAriaLabelAddExpense"), nav("expenses")], title: t("expenses"),
        body: t(employee ? "tourStaffExpenses" : "addSalariesTreatmentOrOtherExpensesAnd") },
      { id: "owners", tab: "owners", icon: "owners", targets: [t("mainButtonEditDetails"), t("roundAddAriaLabelAddOwner")], title: t("owners"),
        body: t("addAnOwnerThenUseEditDetails"),
        empty: { targets: [t("roundAddAriaLabelAddOwner")], body: t("addOwnersHereChooseEditDetailsOn") } },
      { id: "services", tab: "services", icon: "services", targets: [t("svcTabsButtonServices"), ".svc-tabs"], title: t("stableServices"),
        body: t(employee ? "tourStaffServices" : "addBoardingHorseWalkerSwimmingShoeingAnd") },
      { id: "bookings", tab: "services", icon: "booking", targets: [t("svcTabsButtonBookings"), ".svc-tabs"], title: t("ownerAndVisitorBookings"),
        body: t(employee ? "tourStaffBookings" : "setTimesCapacityAndPricesForVisits") },
      { id: "bell", icon: "bell", targets: [t("headerAriaLabelAlerts")], title: t("alerts"),
        body: t("seeDuesLowStockNewBookingsAnd") },
      { id: "switch", action: "account-menu", icon: "preview", targets: [t("accountPopoverButtonSwitchUserTemporarily"), ".account-popover"], title: t("previewAsAHorseOwnerOrVisitor2"),
        body: t("openYourAccountMenuSelectSwitchUser") },
      { id: "account", action: "account-menu", icon: "account", targets: [".account-popover", ".account-menu-toggle"], title: t("yourAccountMenu"),
        body: t("tapYourNameAtTheTopTo") },
      { id: "finale", kind: "finale", icon: "done", title: t("yourStableIsReady"), body: menuNote },
    ];
  if (audience === "visitor")
    return [
      { id: "welcome", kind: "welcome", icon: "welcome", title: t("tourstepsText3", {value1: BRAND.name}),
        body: t("seeHowToBookAStableVisit") },
      { id: "nav", icon: "nav", targets: [".bottom-nav"], title: t("findWhatYouNeed"),
        body: t("useTheBottomBarForServicesMy") },
      { id: "book", tab: "services", icon: "booking", targets: [nav("services")], title: t("bookYourAppointment"),
        body: t("chooseTheServiceDayAndTimeRead") },
      { id: "mine", tab: "bookings", icon: "request", targets: [nav("bookings")], title: t("myBookings"),
        body: t("seeWhetherABookingIsConfirmedOr") },
      { id: "account", tab: "more", icon: "wallet", targets: [nav("more")], title: t("myAccount"),
        body: t("reviewAmountsDueToTheStablePay") },
      { id: "finale", kind: "finale", icon: "done", title: t("ready"), body: menuNote },
    ];
  const owner = audience === "owner", ownerSide = owner || agent;
  return [
    { id: "welcome", kind: "welcome", icon: "welcome", title: t("tourstepsText3", {value1: BRAND.name}),
      body: owner ? t("findYourHorsesRegisterANewHorse") : t(agent ? "tourWelcomeAgent" : "trackRequestsYourAccountAndStableNotifications") },
    { id: "nav", icon: "nav", targets: [".bottom-nav"], title: t("findWhatYouNeed"),
      body: owner ? t("useTheBottomBarForHomeMy2") : t("useTheBottomBarForHomeMy") },
    ...(ownerSide
      ? [{ id: "horse", tab: "horses", action: "horse-detail", icon: "horse", targets: ["dialog[open]", ".horse-card", nav("horses")], title: t("horseProfile"),
          body: t("selectYourHorseForItsStatusFeeding"),
          empty: { targets: [nav("horses")], body: t("onceRegistrationIsApprovedYourHorsesAppear") } } as TourStep]
      : []),
    { id: "request", tab: "requests", icon: "request", targets: ["[data-tour=boarding-request]", nav("requests")], title: t("horseRegistrationRequest"),
      body: t("requestBoardingHereChooseAdditionalServicesAnd") },
    ...(ownerSide
      // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): مالك الخيل لا يحجز؛ صفحة الخدمات له «حجوزاتي» وسطر التنسيق عبر واتساب.
      ? [{ id: "services", tab: "services", icon: "booking", targets: [".svc-owner-whatsapp", ".svc-sec"], title: t("myBookings"),
          body: t("ownerBookingViaWhatsapp") } as TourStep]
      : []),
    { id: "income", tab: "income", icon: "wallet", targets: ['[data-tour="collect-card"]', nav("income")], title: t(agent ? "tourAgentAccountTitle" : "yourAccountAndPayments"),
      body: t("tourstepsText2", {value1: FINANCE.next}),
      empty: { targets: [nav("income")], body: t("tourstepsText1", {value1: FINANCE.next}) } },
    { id: "bell", icon: "bell", targets: [t("headerAriaLabelAlerts")], title: t("alerts"),
      body: t("readStableMessagesReportResolutionsAndApp") },
    { id: "account", action: "account-menu", icon: "account", targets: [".account-popover", ".account-menu-toggle"], title: t("yourAccountMenu"),
      body: t("tapYourNameToOpenHelpApp") },
    { id: "finale", kind: "finale", icon: "done", title: t("ready"), body: menuNote },
  ];
}

// إسطبلي: الجولة تُذكر لكل نوع مستخدم (إدارة، مالك، زائر...)، فمدير ينضم زائراً لإسطبل آخر، أو زائر صار مالكاً، يرى جولته الجديدة.
const key = (uid: string, audience = "") => "stables.tour." + uid + (audience ? "." + audience : "");
/** إسطبلي (D-127): من دخل من «احجز زيارتك» أو «اطلب إيواء» يصل ما جاء له أولًا؛ الجولة لا تُفتح فوقه، وتُعرض في دخوله التالي. */
export const tourWaits = (intent: string | null | undefined, previewing: boolean) => !!intent && !previewing;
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
