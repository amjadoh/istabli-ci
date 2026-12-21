import { horseCardFigures, accountToDateText } from "./account-labels";
import { LegalLinks } from "./legal-pages";
import { Unit, unitInText } from "./display-unit";
// إسطبلي (الجولة ٢٥): أسماء الحالات والتكرار من record-labels.ts، ومنها يقرأ التصدير أيضًا.
import { t as message } from "./i18n";
import { statusLabels, expenseFrequencies } from "./record-labels";
import { LanguageChoice } from "./i18n/language-choice";
import { ConstructionBanner } from "./construction-banner";
import { direction } from "./i18n";
import { isMainTab, RoleNavigation, HorseIcon } from "./role-navigation";
import { DecimalInput } from "./decimal-input";
import { MonthSelect } from "./month-select";
import { upcomingDues } from "../functions/src/upcoming-dues";
import { displayUpcoming } from "./format";
import { BRAND, brandAccentStyle } from "./brand";
import { ReportDialog as Modal } from "./report-dialog";
import { HorseNetReport } from './horse-net-report';
import { MonthlyReports } from './monthly-dashboard';
import { HomeFinance, CollectionHistory, IncomeStatement, MonthResult } from './home-finance';
import { accountingStart } from '../functions/src/accounting-boundary';
import { batchStockValue } from '../functions/src/feed-valuation';
import './clear-light.css';
import './theme.css';
import './theme-dark.generated.css';
import './brand.css';
import { readTheme, saveTheme, type Theme } from './theme';
import { TERMS } from "./terms";
import { NotificationsPanel,useStaffNotifications } from "./notifications";
import { displayAmount, displayNumber, displayQuantity, displayPrice, displayDate, displayMonth, displayDateTime, displayIdentifier, displayMonthName } from "./format";
import { FeedingEditor, FeedingPlanSummary, feedingFormError } from "./feeding-editor";
import { horsePresentOn, feedingSkipped, feedingAtDate, feedingOnDate, feedingMeasure, feedingUnitPrice, expenseFeedMeal, feedAvailable } from "../functions/src/feeding";
import { useEffect, useMemo, useRef, useState, ReactNode } from "react";
import { inventoryNeeds } from "../functions/src/inventory-needs";
import { StockOverview } from "./stock-overview";
import { InventoryDashboard, InventoryItemNeeds, InventoryRunwayPanel } from "./inventory-dashboard";
import { inventoryRunway } from "../functions/src/inventory-runway";
import { operationalFollowUp } from "../functions/src/follow-up";
import { AccountReview, CashForecast, TodayActions } from "./follow-up-ui";
import {
  LayoutDashboard,
  Package,
  Wallet,
  Receipt,
  Users,
  Plus,
  ArrowUpLeft,
  Bell,
  Search,
  X,
  CheckCircle2,
  ChevronLeft,
  LogOut,
  Menu,
  ClipboardList,
  SlidersHorizontal,
  Download,
  Check,
  History,
  ShieldCheck,
  MessageSquareText,
  BookOpen,
  CalendarDays,
  Compass,
  Repeat,
  Send,
  Flag,
  MapPin,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { App as NativeApp } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import {
  connect,
  loginDemo,
  demoMode,
  logout,
  retryLoginSession,
  execute as realExecute,
  member as realMember,
  errorText,
  Actor,
  State,
  Row,
  staff,
  nextMonth,
  saveTourVersion,
  selectStable,
  createStable,
  biometricLogin,
  forgetDeviceLogin,
  biometricLoginEnabled,
  setBiometricLogin,
  simulateSessionExpiry,
  type StableSession,
} from "./service";
import { BiometricLoginOption, BiometricSettingCard, RenewSessionPanel, useBiometricStatus } from "./session-renew-ui";
import { SignInPanel, VerifyEmailScreen } from "./sign-in-ui";
import { offerBiometricLogin } from "./session-renewal";
import { biometricPlatform } from "./session-renew-native";
import { StableGate } from "./stable-gate";
// إسطبلي (المرحلة ٣): طبقات ما قبل الدخول — الترحيب، دليل الإسطبلات، الدعوات، الصفحة العامة، لوحة المشرف.
import { pushDestination } from "./push-navigation";
import { androidPush, pendingPush, consumePush, watchPushOpen } from "./native-push";
import { useRoute, navigate, startIntent, afterEnter } from "./router";
import { LayerRoutes, ReportSheet } from "./layers-ui";
import { Landing } from "./landing";
import { LandingWide } from "./landing-wide";
import { SiteBar, SiteFooter } from "./public-site";
import { useSiteView } from "./wide-web";
import { PlatformAdmin, usePlatformKnown } from "./platform-ui";
import { InvitesPanel, PagePanel, SampleDataControl, StableLogoControl } from "./stable-admin-ui";
import { TermsEditor } from "./terms-ui";
import { leaveStable, stableCard, type StableCard } from "./layer-service";
import { BillingStartQuestion, InfoTip, billingStartDate, defaultBillingMonth, followArrival, savedHorseBilling } from "./billing-start";
import { countText, newestFirst } from "./list-order";
import { actionLabel } from "./action-labels";
import { ProductTour } from "./tour";
import { tourSteps, tourAudience, needsTour, markTourSeen, TOUR_VERSION, GUEST, type TourStep } from "./tour-steps";
import { HorseAccount, ReceiptDetails } from "./account-ui";
import { FeedbackLauncher, FeedbackPanel } from "./feedback";
import { HelpPanel } from "./help";
import { horseAccount, cycleDueDate, paymentTiming } from "../functions/src/accounts";
import { ownerReceiptSummary, receiptCash, visitorCash } from "../functions/src/receipt-cash";
import { FINANCE } from "./i18n/finance";
import { isPrivateHorse } from "../functions/src/services";
import { collectionStatements } from "./owner-statement";
import { OwnerHorseCards, OwnerToday, OwnerDueCard, CollectionCard } from "./owner-collection";
import { financialSummary, monthEnd } from "../functions/src/finance";
import { emptyState } from "../functions/src/domain";
import { costs, horseCost, expenseIsShared, isFeedPurchase, coveredFeedPlan } from "../functions/src/estimates";
import { expenseInMonth } from "./expense-visibility";
import { exportExcel, exportPdf, exportStatement,exportSavedExcel } from "./export";
import { UpdateButton,useAppUpdate } from "./updates";
import {
  HorseFinancialPanel,
  HorsePhoto,
  FeedCostDetails,
} from "./finance-ui";
import {
  horseFinance,
  expensePaid,
  expensePlan,
  expensePeriodState,
} from "../functions/src/finance";
import { prepareHorsePhoto } from "./horse-photo";
import { businessDay, purchasePeriod } from "../functions/src/dates";
import type { AuthPhase } from "./auth-recovery";
import { StartupScreen } from "./startup-screen";
import { startupProgress } from "./startup-progress";
import type { StartupDataProgress } from "./startup-data";
import { similarItems } from "../functions/src/inventory";
import { canPreview, previewState, PreviewSwitcher, PreviewBanner, PREVIEW_BLOCKED, type PreviewTarget } from "./user-preview"; // مؤقت: تبديل المستخدم
import "./user-preview.css"; // مؤقت: تبديل المستخدم
import "./wide.css"; // إسطبلي: نسخة المتصفح العريضة، كل قواعدها مشروطة بـ html.wide-web وعرض ١٠٢٤ فأكثر.
import "./site-mobile.css"; // إسطبلي: موقع الجوال قبل الدخول، كل قواعده مشروطة بـ html.mobile-site وعرض أقل من ١٠٢٤.
import { StoppedBookingNotices } from "./booking-stop";
import { whatsappShareUrl, arrearsMessage } from "./whatsapp-messages";
import {dayServices} from "../functions/src/service-schedule";
import { AddServiceRequest,ServiceRequestCard } from "./service-requests";
import { PendingBookings, ServicesPage, BookingFlow, MyBookings, VisitorOwnAccount, HorseServicesPanel, RegistrationRequestForm, RequestReviewForm, RequestServicesSummary, requestServicesText, boardingDefaultPrice, type Act } from "./services-ui";
import { stayDays } from "../functions/src/boarding";
import {
  RELEASE_VERSION,
  RELEASE_NOTES,
  needsReleaseNotes,
  markReleaseNotesRead,
} from "./release-notes";
type Field = {
  name: string;
  label: string;
  type?: string;
  required?: boolean;
  options?: [string, string][];
  min?: number;
  max?: number;
  step?: number | "any";
  when?: [string, string];
  /** إسطبلي (الجولة ٢٦): سطر توضيح ثابت تحت الحقل. */
  hint?: string;
  /** إسطبلي (الجولة ٢٦): نص ⓘ بجانب اسم الحقل. */
  info?: string;
};
type Form = {
  title: string;
  fields: Field[];
  values: Record<string, any>;
  submit: (d: Record<string, any>) => Promise<void>;
  feeding?: boolean;
  horses?: boolean;
  horsePhoto?: boolean;
  inventoryItem?: string;
  inventoryDefinition?: boolean;
  openInventoryPurchases?: () => void;
  inventoryReconciliation?: string;
  note?: string;
  /** إسطبلي: جزء إضافي فوق حقول النموذج (شعار الإسطبل في «بيانات الإسطبل»). */
  extra?: ReactNode;
};
const roles: Record<string, string> = {
  admin: message("stableOwner"),
  employee: message("staffMember"),
  owner: message("horseOwner2"),
  viewer: message("ownerSAgent"),
  visitor: message("visitor2"),
};
const status: Record<string, string> = statusLabels();
const frequencies: [string, string][] = expenseFrequencies();
const money = displayAmount;
const today = () => businessDay(new Date().toISOString());
function Button({
  children,
  onClick,
  kind = "",
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  kind?: string;
  disabled?: boolean;
}) {
  return (
    <button disabled={disabled} className={`button ${kind}`} onClick={onClick}>
      {children}
    </button>
  );
}
function Empty({ text = message("noRecordsYet") }: { text?: string }) {
  return (
    <div className="empty">
      <ClipboardList />
      <p>{text}</p>
    </div>
  );
}
function ExpenseStartButton({ expense, defaultMonth, openForm, execute }: {
  expense: Row; defaultMonth: string; openForm: (form: Form) => void; execute: typeof realExecute;
}) {
  const revision = expense.accrualHistory?.length || 0;
  const [savedRevision, setSavedRevision] = useState<number | null>(null);
  return <Button kind="outline" disabled={savedRevision === revision} onClick={() => openForm({
    title: message("expenseAccrualStart"),
    fields: [
      { name: "startDate", label: message("accrualStartDate"), type: "date", required: true },
      { name: "reason", label: message("reasonForChange2"), type: "textarea", required: true },
    ],
    values: { startDate: expense.accrualStartDate || (expense.startMonth || defaultMonth) + "-01", reason: "" },
    submit: async data => {
      await execute({ action: "expense.start", id: expense.id, data });
      // إسطبلي: قد يسبق تأكيد الحفظ وصول التعديل إلى الشاشة. انتظر سجل التاريخ التالي قبل فتح النموذج مجددًا.
      setSavedRevision(revision);
    },
  })}>{message("changeAccrualStart")}</Button>;
}
export default function App() {
  const [inventoryDay, setInventoryDay] = useState(today());
  useEffect(() => {
    const refresh = () => setInventoryDay(today());
    const timer = window.setInterval(refresh, 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", refresh); };
  }, []);
  const [rawState, setState] = useState<State>(emptyState()),
    [rawActor, setActor] = useState<Actor | null>(null),
    [preview, setPreview] = useState<PreviewTarget | null>(null), // مؤقت: تبديل المستخدم
    [authPhase, setAuthPhase] = useState<AuthPhase>("restoring"),
    [authIssue, setAuthIssue] = useState(""),
    // إسطبلات الحساب والإسطبل المفتوح الآن (من الخدمة؛ البيانات المعروضة كلها لهذا الإسطبل وحده).
    [stables, setStables] = useState<StableSession>({ list: [], current: null, email: "" }),
    [startupData, setStartupData] = useState<StartupDataProgress>({ stage: "session", completed: 0, total: 0 }),
    [tab, setTab] = useState("dashboard"),
    [expenseTab, setExpenseTab] = useState("other"),
    [form, setForm] = useState<Form | null>(null),
    [detail, setDetail] = useState<{
      title: string;
      content?: ReactNode;
      horseId?: string;
    } | null>(null),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [archived, setArchived] = useState(false),
    [horseFilter, setHorseFilter] = useState("all"),
    [horseOwner, setHorseOwner] = useState("all"),
    [month, setMonth] = useState(today().slice(0, 7)),
    [theme, setThemeState] = useState<Theme>(readTheme),
    [incomeTab, setIncomeTab] = useState("pending"),
    [accountHorseId, setAccountHorseId] = useState<string | null>(null),
    [releaseOpen, setReleaseOpen] = useState(false),
    [loginOpen, setLoginOpen] = useState(false),
    [signInBusy, setSignInBusy] = useState(false),
    // الدخول بالبصمة (تطبيق أندرويد فقط): إعداد الجهاز، وإغلاق شاشة «جدّد دخولك ببصمتك»، ورسالتها.
    [biometricOn, setBiometricOn] = useState(biometricLoginEnabled),
    [renewDismissed, setRenewDismissed] = useState(false),
    [renewError, setRenewError] = useState(""),
    [accountMenuOpen, setAccountMenuOpen] = useState(false),
    [feedbackOpen, setFeedbackOpen] = useState(false),
    [helpOpen, setHelpOpen] = useState(false),
    [online, setOnline] = useState(navigator.onLine),
    // إسطبلي (المرحلة ٣): بطاقة الإسطبل المفتوح (المدينة والحالة والشعار)، ونافذة «بلّغ عن مشكلة».
    [card, setCard] = useState<StableCard | null>(null),
    [stockItem, setStockItem] = useState(""),
    [cardVersion, setCardVersion] = useState(0),
    [reportOpen, setReportOpen] = useState(false);
  // إسطبلي: حساب لم يؤكَّد بريده لا يُسأل عنه الخادم (ولا عن كونه مشرفاً) قبل التأكيد.
  const [platformAttempt, setPlatformAttempt] = useState(0);
  const platformAccess = usePlatformKnown(authPhase === "unverified" ? undefined : stables.uid, platformAttempt);
  const route = useRoute();
  const isPlatformAdmin = platformAccess === true;
  const [stableViewUid, setStableViewUid] = useState("");
  // إسطبلي: يختفي المعرّف مؤقتًا عند فتح قائمة الإسطبلات إلى أن يكتمل التحقق من الحساب.
  useEffect(() => { if (authPhase === "signed-out") setStableViewUid(""); }, [authPhase]);
  const platformHome = isPlatformAdmin && route.name === "home" && stableViewUid !== stables.uid;
  useEffect(() => { if (platformHome) navigate("/platform", true); }, [platformHome]);
  useEffect(() => {
    let alive = true;
    setCard(null);
    if (stables.current && rawActor)
      void stableCard(stables.current).then((next) => { if (alive) setCard(next); }).catch(() => {});
    return () => { alive = false; };
  }, [stables.current, rawActor?.uid, cardVersion]);
  // مؤقت: تبديل المستخدم — the manager sees an owner's or visitor's portal; writes are refused locally.
  const previewing = preview && rawActor && canPreview(rawActor, isPlatformAdmin) ? previewState(rawState, rawActor, preview) : null;
  const s = previewing ? previewing.state : rawState,
    a = previewing ? previewing.actor : rawActor;
  const execute: typeof realExecute = previewing ? async () => { throw new Error(PREVIEW_BLOCKED); } : realExecute;
  const member: typeof realMember = previewing ? async () => { throw new Error(PREVIEW_BLOCKED); } : realMember;
  const switchUser = (target: PreviewTarget | null) => { // مؤقت: تبديل المستخدم
    setPreview(target);
    setDetail(null); setForm(null); setAccountMenuOpen(false); setAccountHorseId(null); setSearch(""); setError("");
    setTab(!target ? "dashboard" : target.kind === "visitor" ? "services" : "horses");
  };
  const closeRelease = () => {
    markReleaseNotesRead(localStorage);
    setReleaseOpen(false);
  };
  useEffect(() => {
    if (a?.dataReady) setReleaseOpen(needsReleaseNotes(localStorage));
    else if (!a) setReleaseOpen(false);
  }, [a?.uid, a?.dataReady]);
  // إسطبلي: نسخة المتصفح العريضة (حاسب). تطبيق أندرويد والجوال لا يتأثران.
  const view = useSiteView(Capacitor.isNativePlatform(), !!a || authPhase !== "signed-out");
  // الموقع العام قبل الدخول في المتصفح: عريضًا على الحاسب، وبعمود واحد وقائمة ☰ على الجوال. التطبيق الأصلي ووضع التطبيق لا يريانه.
  const site = view === "site-wide" || view === "site-mobile", siteMobile = view === "site-mobile";
  const [tourOpen, setTourOpen] = useState(false), tourOffered = useRef("");
  // Every member gets their tour once (after the release notes), and visitors get the guest tour once on this phone.
  // While the manager previews an owner or a visitor, their tour shows once per kind for this manager.
  const tourWho = previewing && rawActor ? `preview_${tourAudience(a)}_${rawActor.uid}` : a ? a.uid : authPhase === "signed-out" ? GUEST : "";
  // إسطبلي: يتغير مع نوع المستخدم في الإسطبل نفسه (زائر صار مالكاً) فتُعرض جولته الجديدة.
  const tourKey = a && !previewing ? `${tourWho}.${tourAudience(a)}` : tourWho;
  useEffect(() => {
    const who = tourKey;
    if (!who || tourOffered.current === who) return;
    // إسطبلي: «ما الجديد» يُفتح في نفس اللحظة التي تكتمل فيها البيانات، فقيمة releaseOpen هنا قديمة؛
    // نسأل مباشرة هل تنتظر الملاحظات القراءة، وإلا فُتحت الجولة فوقها. بعد إغلاقها يتغير releaseOpen فتبدأ الجولة.
    if (a && (!a.dataReady || releaseOpen || needsReleaseNotes(localStorage))) return;
    tourOffered.current = who;
    // إسطبلي: قبل الدخول لا تُفتح جولة تلقائياً (بطلب أمجد)؛ التعريف بالتطبيق اختياري بزر في الصفحة الرئيسية.
    setTourOpen(previewing ? needsTour({ uid: who }, localStorage) : a ? needsTour(a, localStorage) : false);
  }, [tourKey, a?.dataReady, releaseOpen, authPhase]);
  const closeTour = () => {
    setTourOpen(false);
    setDetail(null);
    setAccountHorseId(null);
    setAccountMenuOpen(false);
    if (!a) return markTourSeen(GUEST, localStorage);
    markTourSeen(tourWho, localStorage, previewing ? undefined : a.role);
    if (!previewing) void saveTourVersion(a.uid, TOUR_VERSION).catch(() => {});
  };
  const startTour = () => { setAccountMenuOpen(false); setHelpOpen(false); setTourOpen(true); };
  const mainRef = useRef<HTMLElement>(null),
    lock = useRef(false),
    prevUid = useRef<string | null>(null);
  // بعد تجديد جلسة منتهية بالحساب نفسه يعود صاحبه إلى القسم الذي كان فيه.
  const tabRef = useRef(tab), resumeTab = useRef<{ who: string; tab: string } | null>(null);
  tabRef.current = tab;
  useEffect(
    () =>
      connect((state, actor, e, phase, progress, stableSession) => {
        setState(state);
        setActor(actor);
        setAuthPhase(phase || (actor ? "ready" : "signed-out"));
        setAuthIssue(e || "");
        if (progress) setStartupData(progress);
        if (stableSession) setStables(stableSession);
        // بعد الدخول تظهر بوابة الإسطبل؛ نافذة الدخول لا تبقى مفتوحة خلفها (كي لا تعود بعد الخروج من البوابة).
        if (phase === "choosing" || phase === "unverified") setLoginOpen(false);
        if (e) setError(e);
        // تبديل الحساب أو الإسطبل يعيد الشاشة لبدايتها: لا نموذج ولا تفاصيل من الإسطبل السابق.
        const who = actor ? `${actor.uid}|${stableSession?.current || ""}` : null;
        if (who !== prevUid.current) {
          const resumed = who && resumeTab.current?.who === who ? resumeTab.current.tab : "";
          resumeTab.current = !who && prevUid.current && stableSession?.deviceLogin?.expired ? { who: prevUid.current, tab: tabRef.current } : null;
          setPreview(null); // مؤقت: تبديل المستخدم
          setTab(resumed || (actor?.role === "visitor" ? "services" : "dashboard"));
          setForm(null);
          setDetail(null);
          setSearch("");
          // إسطبلي: مرشحات القوائم من الإسطبل السابق لا تنتقل (كانت قائمة الخيل تبدو فارغة).
          setStockItem(""); setHorseOwner("all"); setHorseFilter("all"); setArchived(false);
          setMonth(today().slice(0, 7)); setIncomeTab("pending");
          setLoginOpen(false);
          setAccountHorseId(null);
          setAccountMenuOpen(false);
          setFeedbackOpen(false);
          setHelpOpen(false);
          prevUid.current = who;
        }
      }),
    [],
  );
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 4000);
    return () => clearTimeout(t);
  }, [toast]);
  useEffect(() => {
    const fn = () => setOnline(navigator.onLine);
    window.addEventListener("online", fn);
    window.addEventListener("offline", fn);
    return () => {
      window.removeEventListener("online", fn);
      window.removeEventListener("offline", fn);
    };
  }, []);
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = NativeApp.addListener("backButton", () => {
      if (helpOpen) { setHelpOpen(false); return; }
      if (feedbackOpen) { if (!busy) setFeedbackOpen(false); return; }
      if (releaseOpen) closeRelease();
      else if (accountMenuOpen) setAccountMenuOpen(false);
      else if (accountHorseId) setAccountHorseId(null);
      else if (form) setForm(null);
      else if (detail) setDetail(null);
      else if (tab !== (a?.role === "visitor" ? "services" : "dashboard")) setTab(a?.role === "visitor" ? "services" : "dashboard");
      else void NativeApp.minimizeApp();
    });
    return () => {
      void handle.then((h) => h.remove());
    };
  }, [form, detail, tab, accountHorseId, releaseOpen, accountMenuOpen, feedbackOpen, helpOpen, busy]);
  // إسطبلي: زر الرجوع في المتصفح وتطبيق أندرويد (غلاف ويب) يغلق النافذة المفتوحة أولاً بدل مغادرة التطبيق
  // (كان يضيع ما كُتب في النموذج). كل نافذة مفتوحة لها علامة في سجل المتصفح بنفس العنوان.
  const overlays = [helpOpen, feedbackOpen, releaseOpen, accountMenuOpen, !!accountHorseId, !!form, !!detail];
  const overlayCount = overlays.filter(Boolean).length;
  const backMarker = useRef(false), skipPop = useRef(false), closeTop = useRef<() => boolean>(() => false);
  closeTop.current = () => {
    if (helpOpen) setHelpOpen(false);
    else if (feedbackOpen) { if (busy) return false; setFeedbackOpen(false); }
    else if (releaseOpen) closeRelease();
    else if (accountMenuOpen) setAccountMenuOpen(false);
    else if (accountHorseId) setAccountHorseId(null);
    else if (form) { if (busy) return false; setForm(null); }
    else if (detail) setDetail(null);
    return true;
  };
  const pushMarker = () => {
    history.pushState({ ...(history.state || {}), stablesOverlay: true }, "", location.href);
    backMarker.current = true;
  };
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    // نافذة تحت المغلقة ما زالت مفتوحة (أو فُتحت أول نافذة): علامة لها.
    if (overlayCount > 0 && !backMarker.current) pushMarker();
    else if (overlayCount === 0 && backMarker.current) {
      backMarker.current = false;
      // أُغلقت النافذة من داخلها: تُزال علامتها من السجل (إن بقي العنوان نفسه).
      if (history.state?.stablesOverlay) { skipPop.current = true; history.back(); }
    }
  }, [overlayCount]);
  useEffect(() => {
    if (Capacitor.isNativePlatform()) return;
    const onPop = () => {
      if (skipPop.current) { skipPop.current = false; return; }
      if (!backMarker.current) return;
      backMarker.current = false;
      // أثناء الحفظ لا تُغلق النافذة: تبقى علامتها.
      if (!closeTop.current()) pushMarker();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const stockNeeds = useMemo(() => inventoryNeeds(s, inventoryDay), [s, inventoryDay]);
  const followUp = useMemo(() => a?.dataReady && staff(a) ? operationalFollowUp(s, inventoryDay) : undefined, [s, inventoryDay, a?.dataReady, a?.role]);
  const reportForecast = month === inventoryDay.slice(0, 7) ? followUp?.forecast : undefined;
  const stockRunway = useMemo(() => a?.dataReady && staff(a) ? inventoryRunway(s, inventoryDay) : undefined, [s, inventoryDay, a?.dataReady, a?.role]);
  const urgentStock = s.mealTypes.filter(item => !item.archived && (item.currentStock <= item.minThreshold ||
    stockRunway?.items.some(row => row.id === item.id && row.needsProvidingDate && row.needsProvidingDate <= inventoryDay)));
  const isStaff = !!a && staff(a),
    isAdmin = a?.role === "admin",
    // المدير الأساسي لهذا الإسطبل: عضويته تحمل primary (يكتبها الخادم لمنشئ الإسطبل).
    isPrimaryAdmin = !!a?.dataReady && s.users.some(user => user.id === a.uid && user.primary === true),
    name = s.settings[0]?.stableName || card?.name || BRAND.name,
    active = s.horses.filter((h) => h.status !== "archived"),
    stats = costs(s, month),
    expenseSummary = isAdmin && tab === "expenses" ? financialSummary(s, month) : null,
    expenseState = expensePeriodState(s, month),
    expenseMonthClosed = s.financialPeriods.some(
      (p) => p.id === month && p.closed,
    ),
    expenseHorseCount = expenseState.horses.filter(
      (h) => stayDays(h, month) > 0,
    ).length,
    filtered = (rows: Row[], fields: string[]) =>
      rows.filter((r) =>
        fields.some((k) => String(r[k] || "").includes(search)),
      );
  const ownerId = a && (a.role === "owner" || a.role === "viewer") ? a.ownerRecordId || a.uid : undefined;
  const statements = useMemo(() => {
    if (!a?.dataReady || !(tab === "income" || (ownerId && tab === "dashboard"))) return [];
    const scope = ownerId ? {...s, horses: s.horses.filter(h => h.ownerId === ownerId)} : s;
    return collectionStatements(scope, inventoryDay);
  }, [s, a?.dataReady, ownerId, tab, inventoryDay]);
  const [pushTab,setPushTab] = useState("");
  const pageHistory = useRef<string[]>([]);
  useEffect(()=>{pageHistory.current=[];},[stables.current,a?.uid,a?.role]);
  const go = (page: string) => {
    if(page !== tab) pageHistory.current.push(tab);
    setStockItem("");
    setPushTab("");
    setAccountMenuOpen(false);
    setTab(page);
    setSearch("");
    mainRef.current?.scrollTo({ top: 0 });
  };
  const visibleHorseRows = filtered(
    s.horses.filter((h) =>
      archived ? h.status === "archived" : h.status !== "archived",
    ),
    ["name", "ownerName"],
  ).filter((h) => {
    if(isStaff && horseOwner!=="all" && (horseOwner==="private" ? h.status!=="private" : h.ownerName!==horseOwner))return false;
    if (!isStaff || horseFilter === "all" || (!isAdmin && horseFilter !== "debt")) return true;
    const f = horseFinance(s, h, month);
    return horseFilter === "loss"
      ? !f.privateHorse && f.margin < 0
      : horseFilter === "debt"
        ? f.outstanding > 0
        : !f.complete;
  });
  // إسطبلي: done رسالة النجاح؛ الدخول والخروج يمرّران "" (ليسا حفظاً، وكانت تظهر بعدهما «تم الحفظ بنجاح»).
  const run = async (fn: () => Promise<void>, close = true, done = message("savedSuccessfully")) => {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
      if (close) {
        setForm(null);
        setDetail(null);
      }
      if (done) setToast(done);
    } catch (e) {
      setError(errorText(e));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  };
  // الدخول بالبصمة: يُعرض في تطبيق أندرويد فقط، والإعداد مفعّل، وفي الجهاز بصمة، وله حساب محفوظ.
  const biometric = useBiometricStatus();
  const deviceLogin = authPhase === "signed-out" && offerBiometricLogin({
    native: biometricPlatform, settingOn: biometricOn, biometricReady: biometric.biometric, account: stables.deviceLogin?.account || null,
  }) ? stables.deviceLogin : undefined;
  const sessionEnded = !!stables.deviceLogin?.expired;
  useEffect(() => { if (!sessionEnded) { setRenewDismissed(false); setRenewError(""); } }, [sessionEnded]);
  // أي تعذّر غير الإلغاء يعيد صاحب الحساب إلى نافذة الدخول العادية مع رسالة واضحة.
  const fingerprintLogin = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setRenewError("");
    try { await biometricLogin(); }
    catch (e) {
      const text = errorText(e);
      if ((e as { code?: string })?.code === "biometric-login/cancelled") { setRenewError(text); setError(text); }
      else { setError(text); setRenewDismissed(true); setLoginOpen(true); }
    } finally { lock.current = false; setBusy(false); }
  };
  const otherAccount = () => void run(async () => { await forgetDeviceLogin(); setRenewDismissed(true); setLoginOpen(true); }, false, "");
  const perform = (action: string, id?: string, data?: Record<string, any>) =>
    run(() => execute({ action, id, data }));
  // Services screens keep their own state open; they only need to know the outcome.
  const act: Act = async (action, id, data) => {
    let ok = false;
    await run(async () => { await execute({ action, id, data }); ok = true; }, false, action === "booking.create" ? "" : undefined);
    return ok;
  };
  const confirm = (
    title: string,
    description: string,
    fn: () => Promise<void>,
  ) =>
    setDetail({
      title,
      content: (
        <>
          <p>{description}</p>
          <Button kind="gold" onClick={() => void run(fn)}>
            {message("confirmAction")}
          </Button>
        </>
      ),
    });
  // إسطبلي: «بيانات الإسطبل» (كانت «هوية الإسطبل» في القائمة)، ويفتحها أيضاً زر «تعديل بيانات الإسطبل» في الصفحة العامة.
  const openStableSettings = () =>
    setForm({
      title: message("stableDetails"),
      fields: [
        { name: "stableName", label: message("stableName"), required: true },
        { name: "city", label: message("city"), required: true },
        { name: "district", label: message("district") },
        { name: "phone", label: message("mobileNumber"), type: "tel" },
        { name: "whatsapp", label: message("stableWhatsappNumber"), type: "tel" },
        { name: "address", label: message("address") },
      ],
      values: { city: card?.city || "", district: card?.district || "", whatsapp: "", ...(s.settings[0] || { stableName: name }) },
      submit: async (d) => {
        await execute({ action: "settings.save", data: d });
        setCardVersion((n) => n + 1);
      },
      extra: (
        <>
          <StableLogoControl name={name} logo={card?.logo || ""} onSaved={() => setCardVersion((n) => n + 1)} />
          {isAdmin && !previewing && <SampleDataControl active={s.settings.some((x) => x.sampleData === true)} onChanged={() => setForm(null)} />}
        </>
      ),
      note: message("yourWhatsappNumberIsPublicOnlyIf"),
    });
  const newRequest = (waitlist=false) =>
    setDetail({
      title: waitlist ? message("joinWaitingList") : message("horseRegistrationRequest"),
      content: <RegistrationRequestForm waitlist={waitlist} state={s} act={act} onDone={() => setDetail(null)} needTerms={a?.role === "viewer" || a?.role === "owner" || a?.role === "visitor"} />,
    });
  const ownerForm = (o?: Row) =>
    setForm({
      title: o ? message("editOwner") : message("addOwner"),
      fields: [
        { name: "displayName", label: message("ownerName"), required: true },
        { name: "phoneNumber", label: message("mobileNumber"), type: "tel" },
        { name: "email", label: message("emailOptional"), type: "email" },
        { name: "notes", label: message("notes"), type: "textarea" },
      ],
      values: o || { displayName: "", phoneNumber: "", email: "", notes: "" },
      note: message("thisCreatesARecordToManageHorses"),
      submit: (d) => execute({ action: "owner.save", id: o?.id, data: d }),
    });
  const horseForm = (h?: Row) =>
    setForm({
      title: h ? message("editHorseDetails") : message("addHorse"),
      fields: [
        { name: "name", label: message("horseName"), required: true },
        {
          name: "ownerId",
          label: message("owner"),
          required: true,
          options: [
            ["", message("chooseOwner")],
            ...s.owners.map((o) => [o.id, o.displayName] as [string, string]),
            ...s.users
              .filter(
                (u) =>
                  !u.disabled &&
                  !u.deleted &&
                  !u.ownerRecordId &&
                  !s.owners.some((o) => o.id === u.id),
              )
              .map(
                (u) =>
                  [u.id, message("AppText36", {value1: u.displayName})] as [string, string],
              ),
          ],
        },
        {
          name: "status",
          label: message("status"),
          options: [
            ["boarding", message("boarding3")],
            ["boarding_breeding", message("boardingAndBreeding")],
            ["private", message("stableOwned")],
          ],
        },
        // إسطبلي (الجولة ٢٦): الرسوم والإعدادان أولًا، ثم تاريخ الدخول (للسجل) وسؤال بداية الاحتساب وسطر نتيجته الحي.
        {
          name: "boardingFee",
          label: message("boardingFeesSar"),
          type: "number",
          min: 0,
          required: true,
        },
        {
          name: "billingPolicy",
          label: message("boardingFeeBasis"),
          info: message("boardingFeeBasisInfo"),
          options: [
            ["full_month", message("boardingFeeBasisFullMonth")],
            ["per_day", message("boardingFeeBasisByDays")],
          ],
        },
        {
          name: "paymentTiming",
          label: message("boardingFeeDueDate"),
          options: [
            ["start", message("boardingFeeDueStart")],
            ["end", message("boardingFeeDueEnd")],
          ],
        },
        {
          name: "entryDate",
          label: message("arrivalDate"),
          hint: message("arrivalDateRecordOnly"),
          type: "date",
          required: true,
        },
        { name: "dueDate", label: message("boardingStartRow"), type: "billingStart" },
        { name: "registrationNum", label: message("registrationNumber2") },
        { name: "notes", label: message("notes"), type: "textarea" },
      ],
      values: h
        ? { ...h, billingPolicy: h.billingPolicy || "full_month", paymentTiming: h.paymentTiming || "end",
            // إسطبلي (الجولة ٢٦): بداية الاحتساب المحفوظة (لا أول دورة غير مسددة). بعد أول دفعة تُعرض ولا تتغير.
            // إسطبلي (مراجعة الجولة ٢٦): خيل بلا بداية (ملك الإسطبل يُحوَّل إلى إيواء) يُرسل الافتراضي الظاهر لا تاريخًا فارغًا.
            ...savedHorseBilling(s, h, today()) }
        : {
            ownerId: "",
            status: "boarding",
            entryDate: today(),
            billingMonth: defaultBillingMonth(s, today()),
            dueDate: billingStartDate(today(), defaultBillingMonth(s, today())),
            boardingFee: boardingDefaultPrice(s),
            billingPolicy: "full_month",
            paymentTiming: "end",
            feeding: [],
          },
      feeding: true,
      horsePhoto: true,
      note: message("horseFormNote"),
      submit: (d) => execute({ action: "horse.save", id: h?.id, data: d }),
    });
  const mealForm = (m?: Row) =>
    setForm({
      inventoryDefinition: true,
      title: m ? message("editItem2") : TERMS.registerItem,
      fields: [
        { name: "name", label: message("itemName"), required: true },
        { name:"itemKind", label:message("itemType"), options:[["feed",message("feed2")],["supply",message("supplies2")]] },
        {
          name: "unit",
          label: message("purchaseAndStockUnitEG40"),
          required: true,
        },
        {
          name: "feedingUnit",
          label: message("dailyFeedUnitEGKgOr"),
          required: true,
        },
        {
          name: "feedingUnitsPerPurchaseUnit",
          step: "any",
          label: message("usageUnitsPerPurchaseUnit40Kg"),
          type: "number",
          min: 0.001,
          required: true,
        },
        {
          name: "minThreshold",
          label: message("alertLevel"),
          type: "number",
          min: 0,
          required: true,
        },
      ],
      values: m
        ? {
            itemKind:"feed", ...m,
            feedingUnit: feedingMeasure(m).unit,
            feedingUnitsPerPurchaseUnit: feedingMeasure(m).unitsPerPurchaseUnit,
          }
        : {
            itemKind:"feed", unit: message("kg"),
            feedingUnit: message("kg"),
            feedingUnitsPerPurchaseUnit: 1,
            pricePerUnit: 0,
            minThreshold: 10,
            currentStock: 0,
          },
      submit: (d) =>
        execute({
          action: "meal.save",
          id: m?.id,
          data: { ...d, currentStock: m?.currentStock || 0 },
        }),
      note: m
        ? message("theBatchPriceComesFromTheInvoice")
        : message("aNewItemStartsWithZeroStock"),
    });
  const purchase = (m: Row) =>
    setForm({
      title: message("AppText35", {value1: m.name}),
      inventoryItem: m.id,
      fields: [
        {
          name: "amount",
          label: message("AppText34", {value1: unitInText(m.unit)}),
          type: "number",
          min: 0.01,
          required: true,
        },
        {
          name: "total",
          label: message("totalPaidSar"),
          type: "number",
          min: 0.01,
          max: 1000000,
          required: true,
        },
        {
          name: "paidAt",
          label: message("purchaseAndPaymentDate2"),
          type: "date",
          required: true,
        },
        { name: "costPeriod", label: message("periodCovered2"), type: "month", required: true },
        {
          name: "method",
          label: TERMS.paymentMethod,
          options: [
            ["bank", message("bankTransfer")],
            ["cash", message("cash")],
            ["card", message("card")],
            ["other", message("other")],
          ],
        },
        { name: "notes", label: message("invoiceReferenceOrNote"), type: "textarea" },
        { name: "supplier", label: message("supplier") },
        { name: "invoiceNumber", label: message("invoiceNumber") },
      ],
      values: {
        amount: 1,
        total: "",
        paidAt: today(),
        costPeriod: purchasePeriod(today()),
        method: "bank",
        purchaseRequestId: crypto.randomUUID(),
      },
      note: message("thePeriodCoversAWholeCalendarMonth"),
      submit: (d) =>
        execute({
          action: "stock.purchase",
          id: m.id,
          requestId: d.purchaseRequestId,
          data: d,
        }),
    });
  const correctPurchase = (transaction: Row) => {
    const latest=s.inventoryTransactions.find(t=>t.id===(transaction.latestCorrectionId||transaction.id))!;
    setDetail(null);
    setForm({title:message("correctPurchase"),inventoryItem:transaction.mealTypeId,
      fields:[{name:"amount",label:message("AppText33", {value1: unitInText(transaction.unit)}),type:"number",min:0.01,required:true},
        {name:"total",label:message("correctTotalSar"),type:"number",min:0.01,max:1000000,required:true},
        {name:"reason",label:message("reasonForCorrectingPurchase"),type:"textarea",required:true}],
      values:{amount:latest.correctedQuantity??transaction.amount,total:latest.correctedTotal??transaction.total,
        expectedCorrectionId:latest.id,correctionRequestId:crypto.randomUUID(),reason:""},
      note:message("keepsTheOriginalPurchaseAndReasonUpdates"),
      submit:d=>execute({action:"stock.purchase.correct",id:transaction.id,requestId:d.correctionRequestId,data:d})});
  };
  const valueOpening = (m:Row,batchId:string) => {
    const batch=m.feedBatches?.find((b:any)=>b.id===batchId);
    if(!batch)return;
    setForm({title:message("AppText32", {value1: m.name}),
      fields:[{name:'quantity',label:message("AppText31", {value1: unitInText(m.unit)}),type:'number',min:1e-8,step:1e-8,max:batch.remaining,required:true},
        {name:'receivedAt',label:message("originalBatchDate"),type:'date',required:true},
        {name:'total',label:message("valueOfSelectedQuantitySar"),type:'number',min:.01,required:true},
        {name:'reason',label:message("valuationReferenceOrOriginalInvoice"),type:'textarea',required:true}],
      values:{batchId,expectedQuantity:batch.remaining,quantity:batch.remaining,receivedAt:today(),total:'',reason:''},
      note:message("valueExistingStockWithoutRecordingANew"),
      submit:d=>execute({action:'stock.value',id:m.id,data:d})});
  };
  // Any quantity added outside a purchase carries a value, so nothing stays unpriced.
  const addedValueFields = (m: Row, label: string): any[] => m.feedBatches ? [
    { name: "costMode", label, options: [
      ...(feedAvailable(m) ? [["last", message("AppText30", {value1: displayPrice(m.pricePerUnit), value2: unitInText(m.unit)})] as [string, string]] : []),
      ["price", message("atADifferentUnitPrice")],
      ["none", message("noCostGiftOrSupplierReplacement")],
    ] },
    { name: "unitPrice", label: message("AppText29", {value1: unitInText(m.unit)}), type: "number", min: 0.01, required: true, when: ["costMode", "price"] },
  ] : [];
  const addedValueDefault = (m: Row) => (feedAvailable(m) ? "last" : "price");
  const move = (m: Row, type: string) =>
    setForm({
      title: `${type === "add" ? message("correctExcessStock") : message("usedFrom")} ${m.name}`,
      extra: type === "remove" && m.autoFeedingFrom ? s.horses.map(h=>{
        const dates = stockNeeds.items.find(i=>i.id===m.id)?.horses.find(row=>row.id===h.id)?.dates || [];
        return dates.length > 0 && <p key={h.id}><bdi dir="auto">{h.name}</bdi> · {dates.map(displayDate).join(message("label"))} <button type="button" onClick={()=>skipFeeding(h,m)}>{message("skipDate")}</button></p>;
      }):undefined,
      fields: [
        {
          name: "amount",
          label: message("AppText28", {value1: unitInText(m.unit)}),
          type: "number",
          min: 0.01,
          ...(type === "remove" ? { max: m.currentStock } : {}),
          required: true,
        },
        {
          name: "reason",
          label: message("reasonForMovement"),
          type: "textarea",
          required: true,
        },
        ...(type === "add" ? addedValueFields(m, message("valueOfAddedQuantity")) : []),
      ],
      values: { amount: 1, type, ...(type === "add" ? { costMode: addedValueDefault(m) } : {}) },
      note: message("AppText27", {value1: displayQuantity(m.currentStock), value2: unitInText(m.unit)}),
      submit: (d) => execute({ action: "stock.move", id: m.id, data: d }),
    });
  const reconcileStock = (m: Row) =>
    setForm({
      title: m.autoFeedingFrom ? message("AppText26", {value1: m.name}) : message("AppText25", {value1: m.name}),
      inventoryReconciliation: m.id,
      fields: [
        { name: "actualQuantity", label: message("AppText24", {value1: unitInText(m.unit)}), type: "number", min: 0, required: true },
        { name: "reason", label: message("reasonForReconciliation"), type: "textarea", required: true },
        ...addedValueFields(m, message("valueOfExcessOverRecordedStock")),
      ],
      values: { actualQuantity: m.currentStock || 0, reason: "", activate: !m.autoFeedingFrom, costMode: addedValueDefault(m) },
      note: m.autoFeedingFrom
        ? message("enterTheQuantityPhysicallyInStockOnly")
        : message("confirmStockOnHandToStartScheduled"),
      submit: (d) => execute({ action: "stock.reconcile", id: m.id, data: d }),
    });
  const skipFeeding = (h: Row, meal: Row) => {
    const dates = Array.from({ length: new Date(Number(month.slice(0, 4)), Number(month.slice(5)), 0).getDate() }, (_, i) => `${month}-${String(i + 1).padStart(2, "0")}`)
      .filter((day) => horsePresentOn(h,day) && !feedingSkipped(h,meal.id,day) && feedingAtDate(h, day).some((plan: any) => plan.mealTypeId === meal.id && feedingOnDate(plan, day)) && !h.feedingSkips?.some((skip: any) => skip.mealTypeId === meal.id && skip.date === day));
    setDetail(null);
    setForm({
      title: message("AppText23", {value1: h.name, value2: meal.name}),
      fields: [
        { name: "date", label: message("mealDate"), required: true, options: [["", message("chooseDate")], ...dates.map((day) => [day, displayDate(day)] as [string, string])] },
        { name: "reason", label: message("reasonForSkipping"), type: "textarea", required: true },
      ],
      values: { mealTypeId: meal.id, date: dates.includes(today()) ? today() : "", reason: "" },
      note: message("recordAnExceptionForThisMealOnly"),
      submit: (d) => execute({ action: "feeding.skip", id: h.id, data: d }),
    });
  };
  const expenseForm = (e?: Row) =>
    setForm({
      title: e ? message("editExpense") : message("newExpense"),
      openInventoryPurchases: e ? undefined : () => { setForm(null); setExpenseTab("stock"); },
      fields: [
        { name: "name", label: message("expenseName"), required: true },
        {
          name: "expenseKind",
          label: message("expenseType"),
          options: [
            ["operating", message("operations2")],
            ...(isAdmin ? [["salary",message("salaries2")] as [string,string]] : []),
            ["owner_charge", message("ownerBilledExpenses")],
            ...(e ? (isFeedPurchase(s,e) ? [["feed_purchase", message("previousStockPurchasePlan")] as [string,string]] : []) : [["stock_purchase", message("stockPurchases")] as [string,string]]),
          ],
        },
        {
          name: "mealTypeId",
          label: message("itemPurchased"),
          required: true,
          when: ["expenseKind", "feed_purchase"],
          options: [
            ["", message("chooseItem")],
            ...s.mealTypes.map((m) => [m.id, m.name] as [string, string]),
          ],
        },
        {
          name: "cost",
          label: message("costSar"),
          type: "number",
          min: 0,
          required: true,
        },
        { name: "frequency", label: message("frequency"), options: frequencies },

        {
          name: "incurredAt",
          label: message("expenseDate"),
          type: "date",
          required: true,
          when: ["frequency", "once"],
        },
        {
          name: "startMonth",
          label: message("expenseAccrualStartRecurring"),
          type: "month",
        },
        {
          name: "allocationScope",
          label: message("allocateExpenseCost"),
          options: [
            ["all_active", message("equallyAcrossAllActiveHorses")],
            ["selected", message("toSelectedHorses")],
          ],
        },
      ],
      values: e
        ? {
            ...e,
            expenseCategory:e.expenseCategory || "other",
            allocationScope: expenseIsShared(e) ? "all_active" : "selected",
            expenseKind: isFeedPurchase(s, e) ? "feed_purchase" : (e.chargedTo === "owner" || (!e.chargedTo && Object.keys(e.allocations || {}).length)) ? "owner_charge" : e.expenseCategory==="salary" ? "salary" : "operating",
            mealTypeId: expenseFeedMeal(e, s.mealTypes)?.id || "",
            incurredAt: e.incurredAt || businessDay(e.createdAt) || today(),
            chargedTo:
              e.chargedTo ||
              (Object.keys(e.allocations || {}).length ? "owner" : "stable"),
          }
        : {
            cost: 0,
            expenseCategory: "other",
            frequency: "monthly",
            startMonth: month,
            allocationScope: "all_active",
            expenseKind: "operating",
            chargedTo: "stable",
            incurredAt: today(),
            horseIds: [],
          },
      horses: true,
      note: message("theAmountAppliesToTheSelectedFrequency"),
      submit: (d) =>
        execute({
          action: "expense.save",
          id: e?.id,
          data: {
            ...d,
            expenseKind:d.expenseKind==="feed_purchase" ? "feed_purchase" : "operating",
            expenseCategory:d.expenseKind==="salary" ? "salary" : "other",
            chargedTo: d.expenseKind === "owner_charge" ? "owner" : "stable",
          },
        }),
    });
  const payExpense = (e: Row, period=month) => {
    const remaining =
      Math.round(
        (expensePlan(s, e, period) - expensePaid(s, e.id, period)) * 100,
      ) / 100;
    setForm({
      title: message("AppText22", {value1: e.name}),
      fields: [
        {
          name: "amount",
          label: message("amountPaidSar"),
          type: "number",
          min: 0.01,
          max: remaining,
          required: true,
        },
        {
          name: "paidAt",
          label: TERMS.expensePaymentDate,
          type: "date",
          required: true,
        },
        { name: "notes", label: message("paymentNoteOrReference"), type: "textarea" },
      ],
      values: {
        amount: remaining,
        paidAt: today(),
        period,
        expectedRemaining: remaining,
      },
      note: message("AppText21", {value1: period, value2: money(remaining)}),
      submit: (d) => execute({ action: "expense.pay", id: e.id, data: d }),
    });
  };
  const memberForm = (u?: Row, o?: Row) =>
    setForm({
      title: u ? message("membershipDetails") : message("registerNewMember"),
      fields: [
        { name: "displayName", label: message("fullName"), required: true },
        {
          name: "phoneNumber",
          label: message("mobileNumber2"),
          type: "tel",
          required: true,
        },
        ...(!u
          ? [
              {
                name: "email",
                label: message("memberAccountEmail"),
                type: "email",
                required: true,
              },
            ]
          : []),
        {
          name: "role",
          label: message("membershipType"),
          options: Object.entries({ ...roles, admin: message("deputyStableOwner") }).filter(([key]) => key !== "admin" || isPrimaryAdmin) as [string, string][],
        },
        {
          name: "ownerRecordId",
          label: message("linkToOwnerRecordOptional"),
          options: [
            ["", message("noLink")],
            ...s.owners
              .filter((x) => !x.linkedUserId || x.linkedUserId === u?.id)
              .map((x) => [x.id, x.displayName] as [string, string]),
          ],
        },
      ],
      values: u || {
        role: "owner",
        ownerRecordId: o?.id || "",
        displayName: o?.displayName || "",
        phoneNumber: o?.phoneNumber || "",
        email: o?.email || "",
      },
      note: message("theMemberSignsInWithThisEmail"),
      submit: (d) => member(u ? "update" : "create", u?.id, d),
    });
  // Keep only the horse identity; financial content is derived from the latest
  // ready state when displayed, never captured from a partial startup snapshot.
  const horseDetail = (h: Row) => setDetail({ title: h.name, horseId: h.id });
  const renderHorseDetail = (h: Row) => {
    const url = import.meta.env.VITE_PUBLIC_APP_URL;
    return (
        <>
          <HorsePhoto horse={h} large />
          <HorseFinancialPanel
            state={s}
            horse={h}
            month={month}
            staff={isAdmin}
            onOpenInventory={(name) => { setDetail(null); go("inventory"); setSearch(name); }}
          />
          <dl>
            <dt>{message("owner")}</dt>
            <dd><bdi dir="auto">{h.ownerName}</bdi></dd>
            <dt>{message("status")}</dt>
            <dd>{status[h.status] || h.status}</dd>
            <dt>{message("registration")}</dt>
            <dd>{displayIdentifier(h.registrationNum)}</dd>
            <dt>{message("entry")}</dt>
            <dd>{displayDate(h.entryDate)}</dd>
            {/* إسطبلي (الجولة ٢٦، ح-14): بداية الاحتساب ثابتة، و«الاستحقاق» موعد أول دورة غير مسددة. */}
            {!isPrivateHorse(h) && <>
              <dt>{message("boardingStartRow")}</dt>
              <dd>{h.accountAnchor || h.dueDate ? displayMonthName(businessDay(h.accountAnchor || h.dueDate).slice(0, 7)) : "—"}</dd>
            </>}
            <dt>{message("dueDate")}</dt>
            <dd>{h.dueDate ? displayDate(cycleDueDate(h, h.dueDate)) : "—"}</dd>
            <dt>{message("boardingFeeDueDate")}</dt>
            <dd>{paymentTiming(h) === "start" ? message("boardingFeeDueStart") : message("boardingFeeDueEnd")}</dd>
            <dt>{message("currentBoardingFees")}</dt>
            <dd>{money(h.boardingFee)} {message("currency")}</dd>
            <dt>{message("boardingFeeBasis")}</dt>
            <dd>
              {h.billingPolicy === "per_day"
                ? message("boardingFeeBasisByDays")
                : message("boardingFeeBasisFullMonth")}
            </dd>
          </dl>
          {a && <HorseServicesPanel state={s} horse={h} actor={a} act={act} />}
          <p>{h.notes || message("noNotes2")}</p>
          {!isPrivateHorse(h) && (
            <Button kind="outline" onClick={() => collect(h)}>
              {FINANCE.statement}
            </Button>
          )}
          <h3>{message("feedingPlanAndHorseSupplies")}</h3>
          {h.feeding?.length ? h.feeding.map((f:any,i:number)=>{const meal=s.mealTypes.find(m=>m.id===f.mealTypeId)||{id:f.mealTypeId,name:message("feedItem")};return <div key={i}><FeedingPlanSummary plan={f} meal={meal} month={month}/>{isStaff && <button className="button outline" onClick={()=>skipFeeding(h,meal)}>{message("skipDate")}</button>}</div>;}) : <p className="muted">{message("noFeedingPlanSet")}</p>}
          <div className="qr">
            <QRCodeSVG
              value={
                url
                  ? `${url.replace(/\/$/, "")}/?horse=${encodeURIComponent(h.id)}`
                  : `Istabli:horse:${h.id}`
              }
              size={150}
            />
            <small>
              {url ? message("horseProfileLinkSignInRequired") : message("horseId")}
            </small>
          </div>
          {isStaff && (
            <div className="actions">
              {h.status !== "archived" && (
                <Button
                  kind="outline"
                  onClick={() => {
                    setDetail(null);
                    setForm({
                      title: message("AppText20", {value1: h.name}),
                      fields: [
                        { name: "name", label: message("expenseName"), required: true },
                        {
                          name: "cost",
                          label: message("costSar"),
                          type: "number",
                          min: 0.01,
                          required: true,
                        },
                        {
                          name: "chargedTo",
                          label: message("whoPays"),
                          options:
                            h.status === "private"
                              ? [["stable", message("stable")]]
                              : [
                                  ["stable", message("stable")],
                                  ["owner", message("ownerBilledExpenses")],
                                ],
                        },
                      ],
                      values: {
                        frequency: "once",
                        expenseKind: "operating",
                        allocationScope: "selected",
                        horseIds: [h.id],
                        chargedTo: "stable",
                      },
                      note:
                        h.status === "private"
                          ? message("theStableCoversThisExpenseRecordThe")
                          : message("recordsACostForThisHorseRecord"),
                      submit: (d) =>
                        execute({ action: "expense.save", data: d }),
                    });
                  }}
                >
                  {message("addExpense")}
                </Button>
              )}
              <Button
                onClick={() => {
                  setDetail(null);
                  horseForm(h);
                }}
              >
                {message("edit")}
              </Button>
              {h.status === "archived" ? (
                <Button onClick={() => perform("horse.restore", h.id)}>
                  {message("restoreHorse")}
                </Button>
              ) : (
                <Button
                  kind="danger"
                  onClick={() => {
                    setDetail(null);
                    setForm({
                      title: message("checkHorseOut"),
                      fields: [
                        {
                          name: "exitDate",
                          label: message("departureDate"),
                          type: "date",
                          required: true,
                        },
                        {
                          name: "exitReason",
                          label: message("reason"),
                          options: [
                            ["customer_request", message("ownerRequest")],
                            ["death", message("death")],
                          ],
                        },
                      ],
                      note: message("theHorseSFinancialHistoryIsRetained"),
                      values: {
                        exitDate: today(),
                        exitReason: "customer_request",
                      },
                      submit: (d) =>
                        execute({
                          action: "horse.checkout",
                          id: h.id,
                          data: d,
                        }),
                    });
                  }}
                >
                  {message("checkHorseOut")}
                </Button>
              )}
            </div>
          )}
        </>
      );
  };
  useEffect(() => {
    if (!a?.dataReady || !s.horses.length) return;
    const id = new URLSearchParams(location.search).get("horse");
    if (id) {
      const h = s.horses.find((h) => h.id === id);
      if (h) {
        horseDetail(h);
        history.replaceState({}, "", location.pathname);
      }
    }
  }, [a?.uid, a?.dataReady, s.horses.length]);
  // إسطبلي (المرحلة ٣): من جاء من «اطلب إيواء خيلك» في صفحة إسطبل يُفتح له نموذج طلب التسجيل بعد دخوله.
  useEffect(() => {
    const intent = afterEnter.get(stables.current);
    if (!a?.dataReady || !intent || route.name !== "home") return;
    // ينتظر «ما الجديد» وجولة التعريف (لعضو جديد) كي لا تتراكم النوافذ فوق بعضها.
    if (releaseOpen || tourOpen || needsReleaseNotes(localStorage) || (!previewing && needsTour(a, localStorage))) return;
    afterEnter.set("");
    if (staff(a) || previewing) return;
    if (intent === "book") { setPushTab("book"); setTab("services"); return; }
    setTab("requests");
    newRequest(intent==="wait");
  }, [a?.uid, a?.dataReady, stables.current, releaseOpen, tourOpen, route.name]);
  const collect = (h: Row) => {
    setDetail(null);
    setAccountHorseId(h.id);
  };
  /** Each tour step starts from a clean screen, then opens what it explains. */
  const prepareTourStep = (step: TourStep) => {
    setDetail(null);
    setAccountHorseId(null);
    setAccountMenuOpen(false);
    if (!a) return;
    if (step.tab) go(step.tab);
    const shown = s.horses.filter((h) => h.status !== "archived");
    const horse = shown.find((h) => h.status !== "private") || shown[0];
    if (step.action === "horse-detail" && horse) horseDetail(horse);
    if (step.action === "account" && horse && horse.status !== "private") setAccountHorseId(horse.id);
    if (step.action === "account-menu") setAccountMenuOpen(true);
  };
  const appUpdates=useAppUpdate();
  useEffect(() => {
    appUpdates.setPrimaryAccess(isPrimaryAdmin);
  }, [isPrimaryAdmin]);
  const detailHorse = detail?.horseId ? s.horses.find(h => h.id === detail.horseId) : undefined;
  // choosing: دخل بحسابه ولم يُفتح إسطبل بعد؛ تظهر بوابة الإسطبل بدل شاشة الفتح.
  const choosing = !a && authPhase === "choosing";
  const opening = appUpdates.blocked || appUpdates.checking || (!a && authPhase !== "signed-out" && !choosing) || a?.dataReady === false;
  const recordedReady = useRef(false);
  useEffect(() => {
    if (opening) { recordedReady.current = false; return; }
    if (recordedReady.current) return;
    recordedReady.current = true;
    performance.mark("stables:screen-ready");
    // No account or financial data enters the diagnostic startup marker.
    console.info("IstabliStartup", JSON.stringify({ event: "screen-ready", elapsedMs: Math.round(performance.now()), screen: a ? "account" : "sign-in" }));
  }, [opening, a?.uid]);
  const switchingForPush = useRef("");
  useEffect(() => {
    const handle = () => {
      const target = pendingPush();
      if (!target) return;
      const destination = pushDestination(target, {
        uid: stables.uid || "", current: stables.current, memberships: stables.list,
        ready: !!rawActor?.dataReady, role: rawActor?.role,
      });
      if (destination.action === "wait") return;
      if (destination.action === "switch") {
        if (switchingForPush.current !== target.stableId) {
          switchingForPush.current = target.stableId;
          selectStable(target.stableId);
        }
        return;
      }
      consumePush();
      switchingForPush.current = "";
      if (destination.action === "discard") return;
      if (destination.action === "invite") { navigate(destination.path); return; }
      navigate("/"); setPreview(null); setDetail(null); setForm(null); setAccountHorseId(null);
      if (destination.action === "feedback") { setFeedbackOpen(true); return; }
      go(destination.page);
      if (destination.page === "services") setPushTab(destination.tab);
    };
    handle();
    return watchPushOpen(handle);
  }, [stables.uid,stables.current,stables.list,rawActor?.dataReady,rawActor?.role]);
  const notifications = useStaffNotifications(rawActor, target => {
    setDetail(null);setAccountMenuOpen(false);
    if(target.page === "notifications"){go("notifications");return;}
    if(target.page === "feedback"){
      if (rawActor?.role === "admin") setFeedbackOpen(true);
      else go("notifications");
      return;
    }
    if(target.page === "update"){
      const channel=target.channel === "beta" ? "beta" : "stable";
      if(appUpdates.channel === channel)appUpdates.check();else appUpdates.setChannel(channel);
      go("more");return;
    }
    if(target.page === "income" && target.horseId){const horse=s.horses.find(h=>h.id===target.horseId);if(horse){go("income");collect(horse);}}
    else {go("inventory");if(target.mealTypeId)setSearch(s.mealTypes.find(m=>m.id===target.mealTypeId)?.name || "");}
  }, stables.uid);
  const openPage = (page: string) => {
    if (page === "stables" || page === "directory") { navigate("/stables"); return; }
    if (route.name !== "home") navigate("/");
    if (page === "login") { setLoginOpen(true); return; }
    if (page === "welcome") { setLoginOpen(false); return; }
    go(page);
    pageHistory.current=[];
  };
  const directoryPage = route.name === "stable" || route.name === "stables";
  /** زر البدء في الصفحة الرئيسية قبل الدخول: الزائر إلى الدليل، وغيره إلى تسجيل الدخول. */
  const startFrom = (audience: "stable" | "owner" | "visitor") => {
    if (audience === "visitor") return navigate("/stables");
    startIntent.set(audience); setLoginOpen(true);
  };
  const navigation = (a || authPhase === "signed-out") &&
    <RoleNavigation role={a?.role} active={directoryPage ? (a ? "stables" : "directory") : a ? tab : loginOpen ? "login" : "welcome"} onOpen={openPage}/>;
  // إسطبلي: قرار أمجد (البند ٢ في ui-fixes-queue): لا نقطة في آخر العناوين.
  const titles: Record<string, string> = {
    // إسطبلي (الجولة ٢٥): توحيد المسميات: عنوان الصفحة باسم زرها في الشريط (القاموس)؛ «الإسطبل في لمحة» صار السطر العلوي، و«المصروفات» قسم داخل «المالية».
    dashboard: message("home"),
    horses: isStaff ? message("horses") : message("myHorses"),
    inventory: message("inventory"),
    income: message("paymentsReceived"),
    requests: isStaff ? message("requests2") : message("myRequests"),
    reports: message("reports"),
    expenses: message("finance"),
    members: message("members"),
    owners: message("owners"),
    more: message("myAccount"),
    activity: message("activityLog"),
    notifications: message("notifications"),
    services: message("servicesBookings2"),
    bookings: message("myBookings"),
  };
  const pending = s.registrationRequests.filter((r) =>
    ["pending", "reviewing"].includes(r.status),
  );
  const heading = (subtitle: string, button?: ReactNode) => (
    <div className="section-heading">
      <div>
        {subtitle !== titles[tab]?.replace(/\.$/, "") && <p className="eyebrow">{subtitle}</p>}
        <h1>{titles[tab]}</h1>
      </div>
      {button}
    </div>
  );
  const searchBox = (
    <label className="search">
      <Search size={19} />
      <input
        aria-label={message("search")}
        placeholder={message("searchByHorseOrOwner")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </label>
  );
  // إسطبلي (المرحلة ٣): مسارات ما قبل الدخول تُعرض لأي أحد (دليل الإسطبلات بلا تسجيل دخول)،
  // ولا تنتظر فتح إسطبل. لا تُعرض فيها أي بيانات داخلية.
  // إسطبلي: حساب لم يؤكَّد بريده يقف هنا في كل المسارات: لا إسطبل يُفتح ولا طلب يذهب للخادم قبل التأكيد.
  if (!a && authPhase === "unverified") return <VerifyEmailScreen email={stables.email} theme={theme} issue={authIssue || undefined} />;
  if (route.name !== "home")
    return <LayerRoutes key={route.name === "privacy" || route.name === "terms" ? route.name : "public"}
      route={route} navigation={route.name === "platform" ? undefined : navigation} site={site} mobile={siteMobile}
      theme={theme}
      session={{ uid: stables.uid || "", email: stables.email, signedIn: !!stables.uid && authPhase !== "signed-out", restoring: authPhase === "restoring" && !stables.uid, stables: stables.list, membershipsReady: stables.membershipsReady === true, current:stables.current, disabledStableIds: stables.disabledStableIds }}
      platform={<PlatformAdmin key={stables.uid} email={stables.email} uid={stables.uid || ""} onStables={isPlatformAdmin && stables.list.length ? () => { startIntent.set(""); setStableViewUid(stables.uid!); selectStable(null); navigate("/"); } : undefined} />}
    />;
  if (opening || platformHome || platformAccess === null || platformAccess === "error") return <StartupScreen
    progress={startupProgress({
      sessionResolved: authPhase === "signed-out" || !!a || startupData.stage !== "session",
      authorized: !!a,
      verifiedVersion: appUpdates.verified && !appUpdates.checking,
      dataReady: !!a?.dataReady || authPhase === "signed-out",
      received: startupData.completed,
      expected: startupData.total,
    })}
    issue={platformAccess === "error" ? message("unableToVerifyYourAccountCheckYour") : authIssue || (authPhase === "waiting" && !online ? message("checkYourConnectionAndTryAgain") : undefined)}
    onRetry={platformAccess === "error" ? () => setPlatformAttempt(n => n + 1) : authIssue || authPhase === "waiting" || authPhase === "blocked" ? retryLoginSession : undefined}
    onLogout={authIssue || authPhase === "waiting" || authPhase === "blocked" ? () => void logout() : undefined}
    onSwitch={!a && authPhase === "blocked" && stables.list.length > 1 ? () => selectStable(null) : undefined}
  />;
  if (choosing) return <StableGate
    deviceAlerts={androidPush ? <><button className="stable-gate-link" disabled={notifications.busy} onClick={() => void (notifications.enabled ? notifications.disable() : notifications.enable())}>{notifications.enabled ? message("turnOffNotificationsOnThisDevice") : message("enableInvitationNotificationsOnThisDevice")}</button>{notifications.error && <p role="alert">{notifications.error}</p>}</> : undefined}
    stables={stables}
    issue={authIssue || undefined}
    theme={theme}
    intent={startIntent.get()}
    onPlatform={isPlatformAdmin ? () => navigate("/platform") : undefined}
    onCreate={async (stableName, details) => { await createStable(stableName, details); startIntent.set(""); }}
    onSelect={(id) => { startIntent.set(""); selectStable(id); }}
    onInvite={(token) => navigate(`/i/${token}`)}
    onBrowse={() => navigate("/stables")}
    onLogout={() => { startIntent.set(""); void logout(); }}
  />;
  return (
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir={direction}>
      {!a && <ConstructionBanner />}
      {!online && (
        <div className="offline" role="status">
          {message("youReOfflineReconnectAndTryAgain")}
        </div>
      )}
      {/* إسطبلي: ما دامت البيانات التجريبية موجودة يظهر هذا الشريط لكل من يرى الإسطبل من الإدارة والملاك. */}
      {a?.dataReady && s.settings.some((x) => x.sampleData === true) && (
        <div className="sample-banner" role="status">
          {message("sampleDataRecordsMarkedAsSamplesAre")}{isAdmin ? message("clearThemInStableDetails") : ""}
        </div>
      )}
      <header>
        <div className="brand">
          {a && card?.logo
            ? <img src={card.logo} alt={message("AppText19", {value1: name})} style={{ background: "#fff", objectFit: "contain" }} />
            : <img src="/brand/seal-256.png" alt={message("AppText18", {value1: BRAND.name})} />}
          <div>
            <b>{name}</b>
            {/* إسطبلي: بالإنجليزية قبل الدخول الاسم الظاهر هو الاسم اللاتيني نفسه، فلا يتكرر تحته. */}
            {name !== BRAND.latinName && <small>{BRAND.latinName}</small>}
          </div>
        </div>
        {a ? (
          <div className="header-actions">
            <button
              className="icon-button"
              aria-label={message("alerts")}
              onClick={() => go("notifications")}
            >
              <Bell size={21} />
              {notifications.unread > 0 && isStaff && <i />}
            </button>
            <button
              className="account-menu-toggle"
              aria-label={message("AppText17", {value1: a.displayName})}
              aria-expanded={accountMenuOpen}
              onClick={() => setAccountMenuOpen(!accountMenuOpen)}
            >
              <span className="account-avatar">
                <span>{a.displayName.trim().charAt(0)}</span>
                {/^https:\/\//.test(a.photoURL || "") && (
                  <img
                    src={a.photoURL}
                    alt=""
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.hidden = true;
                    }}
                  />
                )}
              </span>
              {/* إسطبلي: شارة قائمة على الصورة ليُعرف أن الإعدادات وبقية الأقسام تُفتح من هنا. */}
              <i className="account-menu-badge" aria-hidden="true"><Menu size={12} strokeWidth={3} /></i>
              <span className="account-short-name">
                {a.displayName.trim().split(/\s+/)[0]}
              </span>
            </button>
          </div>
        ) : authPhase==="signed-out" ? (site ? (
          // إسطبلي: في المتصفح قبل الدخول رأس موقع: روابط، مفتاح اللغة، الدخول، ودعوة واحدة؛ وعلى الجوال زر ☰ يفتحها في قائمة.
          <SiteBar current="home" mobile={siteMobile} onLogin={() => setLoginOpen(true)} onStart={() => { startIntent.set("stable"); setLoginOpen(true); }} />
        ) : (
          <button className="header-login" onClick={() => setLoginOpen(true)}>
            {message("memberSignIn")} <ArrowUpLeft size={16} />
          </button>
        )) : <span className="muted small">{message("restoreAccount")}</span>}
      </header>
      {accountMenuOpen && a && (
        <>
          <button
            className="account-menu-backdrop"
            aria-label={message("closeAccountMenu")}
            onClick={() => setAccountMenuOpen(false)}
          />
          <nav className="account-popover" aria-label={message("moreAccountOptions")} onKeyDown={e=>{if(e.key==="Escape")setAccountMenuOpen(false);}}>
            <div className="account-menu-profile"><span className="account-profile-avatar">{a.photoURL ? <img src={a.photoURL} alt="" referrerPolicy="no-referrer"/> : a.displayName.charAt(0)}</span><div><strong><bdi dir="auto">{a.displayName}</bdi></strong><small>{a.role === "admin" && !isPrimaryAdmin ? message("deputyStableOwner") : roles[a.role]}</small></div><button className="account-close" aria-label={message("closeMenu")} onClick={()=>setAccountMenuOpen(false)}><X size={18}/></button></div>
            {canPreview(rawActor, isPlatformAdmin) && (previewing /* مؤقت: تبديل المستخدم */
              ? <button onClick={()=>switchUser(null)}><Users size={18}/><span>{message("backToMyAccount")}</span><ChevronLeft size={16}/></button>
              : <button onClick={()=>{setAccountMenuOpen(false);setDetail({title:message("switchUser"),content:<PreviewSwitcher state={rawState} current={preview} onPick={switchUser} onBack={()=>switchUser(null)}/>});}}><Users size={18}/><span>{message("switchUserTemporarily")}</span><ChevronLeft size={16}/></button>)}
            {isStaff && <h3>{message("stableManagement")}</h3>}
            {isStaff && <button onClick={()=>go("owners")}><Users size={18}/><span>{message("owners")}</span><ChevronLeft size={16}/></button>}
            {isStaff && <button onClick={()=>go("requests")}><ClipboardList size={18}/><span>{message("requests2")}</span><ChevronLeft size={16}/></button>}
            {isAdmin && <button onClick={()=>go("members")}><Users size={18}/><span>{message("members")}</span><ChevronLeft size={16}/></button>}
            <button onClick={()=>go("activity")}><History size={18}/><span>{message("activityLog")}</span><ChevronLeft size={16}/></button>
            <h3>{message("contact")}</h3>
            {isAdmin && !previewing && <button onClick={()=>go("notifications")}><Send size={18}/><span>{message("notifyMembers")}</span><ChevronLeft size={16}/></button>}
            <button onClick={()=>go("notifications")}><Bell size={18}/><span>{message("notifications")}</span><ChevronLeft size={16}/></button>
            {isAdmin && <button onClick={()=>{setAccountMenuOpen(false);setFeedbackOpen(true);}}><MessageSquareText size={18}/><span>{message("reportsInbox")}</span><ChevronLeft size={16}/></button>}
            {!previewing && <button onClick={()=>{setAccountMenuOpen(false);setReportOpen(true);}}><Flag size={18}/><span>{message("sendAReport")}</span><ChevronLeft size={16}/></button>}
            <h3>{message("accountAndHelp")}</h3>
            <button onClick={()=>go("more")}><SlidersHorizontal size={18}/><span>{message("accountDetailsAndSettings")}</span><ChevronLeft size={16}/></button>
            {stables.list.length > 1 && !previewing && <button onClick={()=>{setAccountMenuOpen(false);selectStable(null);}}><Repeat size={18}/><span>{message("switchStable")}</span><ChevronLeft size={16}/></button>}
            <button onClick={()=>{setAccountMenuOpen(false);setHelpOpen(true);}}><BookOpen size={18}/><span>{message("help")}</span><ChevronLeft size={16}/></button>
            <button onClick={startTour}><Compass size={18}/><span>{message("appTour")}</span><ChevronLeft size={16}/></button>
            <button onClick={()=>{setAccountMenuOpen(false);navigate("/stables");}}><MapPin size={18}/><span>{message("stableDirectory")}</span><ChevronLeft size={16}/></button>
            <p className="session-note"><ShieldCheck size={16}/>{message("signInSessionSaved")} {displayNumber(7)} {message("days")}</p>
            <button onClick={()=>void logout()}><LogOut size={18}/><span>{message("signOut")}</span><ChevronLeft size={16}/></button>
          </nav>
        </>
      )}
      {previewing && preview && <PreviewBanner target={preview} onBack={() => switchUser(null)} />}
      <main ref={mainRef}>
        {!a && authPhase!=="signed-out" ? (
          <section className="card session-restoring" dir={direction} role="status" aria-live="polite">
            <ShieldCheck size={28}/>
            <h1>{authPhase==="blocked"?message("unableToOpenAccount"):message("restoringYourAccount")}</h1>
            {authPhase==="waiting" && <p>{message("waitingForAConnectionToVerifyYour")}</p>}
            {(authPhase==="waiting"||authPhase==="blocked") && <>
              {authIssue && <p className="notice error">{authIssue}</p>}
              <button className="button gold" onClick={()=>retryLoginSession()}>{message("retry")}</button>
              <button className="button" onClick={()=>void logout()}>{message("signOut")}</button>
            </>}
          </section>
        ) : !a ? (
          <>
            {/* إسطبلي: قبل الدخول: في المتصفح الموقع (عريضًا أو بتخطيط الجوال)، وفي التطبيق شاشة الترحيب كما هي. */}
            {site
              ? <LandingWide mobile={siteMobile} onStart={startFrom} onAbout={() => navigate("/about")} />
              : <Landing onStart={startFrom} onAbout={() => navigate("/about")} />}
            {/* إسطبلي: التذييل الغني في آخر الصفحة الرئيسية للموقع (ومثله في كل صفحة عامة). */}
            {site && <SiteFooter sample />}
          </>
        ) : (
          <div className="content" data-page={tab}>
            {!isMainTab(a.role,tab) && <button type="button" className="page-back" onClick={()=>{
              setTab(pageHistory.current.pop() || (a.role==="visitor"?"services":"dashboard"));
              setStockItem("");setSearch("");mainRef.current?.scrollTo({top:0});
            }}>{message("back")}</button>}
            {a.dataReady === false && (
              <section className="card" role="status">
                {message("loadingStableRecords")}
              </section>
            )}
            {a.dataReady !== false && !isStaff && <StoppedBookingNotices actor={a} bookings={s.bookings} />}
            {a.dataReady !== false && tab === "dashboard" && (
              <>
                {heading(ownerId ? message("welcome2") + a.displayName.trim().split(/\s+/)[0] : message("stableAtAGlance"))}
                {ownerId && s.registrationRequests.some(r=>r.ownerId===ownerId && r.status==="awaiting_owner_approval") &&
                  <section className="card silver-feature"><h2>{message("awaitingYourApproval")}</h2><button className="button" onClick={()=>go("requests")}>{message("reviewOffers")}</button></section>}
                {ownerId && a.dataReady && <OwnerDueCard rows={statements} onStatement={() => {
                  const first = statements.find(row => row.due > 0)?.horse || statements[0]?.horse || s.horses.find(h => h.ownerId === ownerId && !isPrivateHorse(h));
                  if (first) collect(first);
                  else { setIncomeTab("pending"); go("income"); }
                }}/>}

                {/* إسطبلي: وضع التجربة لمشرف المنصة في إسطبله (طلب أمجد): بيانات تجريبية وتبديل المستخدم في مكان ظاهر. */}
                {canPreview(rawActor, isPlatformAdmin) && !previewing && (
                  <section className="card trial-card" aria-label={message("demoMode")}>
                    <h2>{message("demoMode")}</h2>
                    <p className="muted small">{message("onlyThePlatformAdministratorSeesThisAdd")}</p>
                    <button type="button" className="button outline" onClick={() => setDetail({ title: message("switchUser"), content: <PreviewSwitcher state={rawState} current={preview} onPick={switchUser} onBack={() => switchUser(null)} /> })}>
                      <Users size={18} /> {message("previewAsAHorseOwnerOrVisitor")}
                    </button>
                    {isAdmin && <SampleDataControl active={s.settings.some((x) => x.sampleData === true)} onChanged={() => {}} />}
                  </section>
                )}
                {isAdmin && card?.suspended && (
                  <p className="notice error" role="alert">
                    {message("thePlatformHasTemporarilySuspendedThisStable")}
                  </p>
                )}
                {isStaff && followUp && <section className="card silver-feature" aria-label={message("needsActionToday")}>
                  <h2>{message("needsActionToday")}</h2><div className="action-chips">
                    <button onClick={()=>go("inventory")}><b>{displayNumber(urgentStock.length)}</b>{message("urgentInventoryAlerts")}</button>
                    <button onClick={()=>{setIncomeTab("pending");go("income");}}><b>{displayNumber(new Set(followUp.collections.overdue.map(r=>s.horses.find(h=>h.id===r.horseId)?.ownerId || r.horseId)).size)}</b>{message("ownersOverdue")}</button>
                    <button onClick={()=>go("requests")}><b>{displayNumber(pending.length+s.bookings.filter(b=>b.status==="pending").length)}</b>{message("requests")}</button>
                    <button onClick={()=>{go("services");setPushTab("today");}}><b>{displayNumber(dayServices(s,inventoryDay).filter(x=>x.record.pending).length)}</b>{message("servicesToConfirm")}</button>
                  </div>
                  <details className="follow-up-group">
                    <summary>{message("todaySTaskDetails")}</summary>
                    <TodayActions followUp={followUp} showTotal={isAdmin}
                      stockItems={urgentStock.map(item => ({ id:item.id, name:item.name,
                        message:item.currentStock <= 0 ? message("outOfStock") : item.currentStock <= item.minThreshold ? message("alertLevelReached") : message("insufficientForToday") }))}
                      onHorse={id => { const horse = s.horses.find(row => row.id === id); if (horse) collect(horse); }}
                      onInventory={id => { go("inventory"); setStockItem(id); }}
                      onRequests={() => go("requests")} />
                  </details>
                  <AccountReview followUp={followUp} onObservation={item => {
                    if (item.entity === "horse") {
                      const horse = s.horses.find(row => row.id === item.id);
                      if (horse) horseForm(horse);
                    } else if (item.entity === "meal") {
                      const meal = s.mealTypes.find(row => row.id === item.id);
                      if (meal) mealForm(meal);
                    } else if (item.entity === "expense") {
                      setMonth(item.period || inventoryDay.slice(0,7));
                      setExpenseTab("other");
                      go("expenses");
                      requestAnimationFrame(() => document.getElementById("expense-" + item.id)?.focus());
                    } else {
                      setDetail({ title: item.name, content: <>
                        <p>{item.message}</p>
                        {item.code === "payable_history_incomplete" && <p>{message("reviewPreviousPeriodsBeforeApprovingTheirFigures")}</p>}
                      </> });
                    }
                  }} />
                </section>}
                {isStaff && <HomeFinance stock={<StockOverview items={s.mealTypes} needs={stockNeeds} runway={stockRunway} onItem={id=>{go("inventory");setStockItem(id);}}/>} state={s} month={inventoryDay.slice(0,7)} admin={isAdmin}
                  onReports={()=>go("reports")} />}
                {ownerId && <OwnerHorseCards state={s} ownerId={ownerId} month={inventoryDay.slice(0,7)} onOpen={()=>go("horses")}/>}
                {ownerId && <OwnerToday state={s} ownerId={ownerId} day={inventoryDay} onServices={()=>go("services")}/>}
                {ownerId && s.settings[0]?.whatsapp && <a className="button outline" target="_blank" rel="noopener noreferrer" href={whatsappShareUrl(message("helloIHaveAQuestionAboutMy"),s.settings[0].whatsapp)}>{message("contactTheStableOnWhatsapp")}</a>}
                {!isStaff && !ownerId && <CollectionHistory state={s}/>}
              </>
            )}
            {tab === "horses" && (
              <>
                {heading(
                  ownerId ? message("AppText16", {value1: displayNumber(active.filter(horse => horse.ownerId === ownerId).length), value2: displayNumber(s.registrationRequests.filter(request => request.ownerId === ownerId).length)}) : message("AppText15", {value1: displayNumber(active.length)}),
                  isStaff ? (
                    <button
                      className="round-add"
                      aria-label={message("addHorse")}
                      onClick={() => horseForm()}
                    >
                      <Plus />
                    </button>
                  ) : undefined,
                )}
                {ownerId && <CollectionHistory state={s} ownerId={ownerId}/>}
                {ownerId && <div className="actions owner-actions">
                  <Button onClick={()=>newRequest()}><Plus aria-hidden="true" /> {message("registerHorse")}</Button>
                  <Button kind="outline" onClick={()=>go("requests")}>{message("myRequests")}</Button>
                  <Button kind="outline" onClick={()=>{setIncomeTab("pending");go("income");}}>{FINANCE.ownerStatement}</Button>
                </div>}
                {searchBox}
                {isStaff && (
                  <div className="actions">
                    <Button kind="outline" onClick={() => ownerForm()}>
                      {message("addOwner")}
                    </Button>
                    <Button kind="outline" onClick={() => go("owners")}>
                      {message("owners")}
                    </Button>
                  </div>
                )}
                <div className="tabs">
                  <button
                    className={!archived ? "selected" : ""}
                    onClick={() => setArchived(false)}
                  >
                    {message("active")}
                  </button>
                  <button
                    className={archived ? "selected" : ""}
                    onClick={() => setArchived(true)}
                  >
                    {message("archive")}
                  </button>
                </div>
                <label className="period">
                  {message("accountMonth")}{" "}
                  <MonthSelect
                    label={message("horseAccountMonth")}
                    min={accountingStart(s).slice(0,7)||undefined}
                    value={month}
                    onChange={setMonth}
                  />
                </label>
                {isStaff && (
                  <label className="field">
                    <span>{message("showHorses")}</span>
                    <select
                      value={horseFilter}
                      onChange={(e) => setHorseFilter(e.target.value)}
                    >
                      <option value="all">{message("allHorses")}</option>
                      {isAdmin && <option value="loss">{message("costsExceedIncome")}</option>}
                      <option value="debt">{FINANCE.horseBalance}</option>
                      {isAdmin && <option value="incomplete">{message("missingCostData")}</option>}
                    </select>
                  </label>
                )}
                {isStaff&&<label className="field"><span>{message("byOwner")}</span><select aria-label={message("byOwner")} value={horseOwner} onChange={e=>setHorseOwner(e.target.value)}><option value="all">{message("allOwners")}</option><option value="private">{message("stableHorses")}</option>{[...new Set(s.horses.filter(h=>h.status!=="private").map(h=>h.ownerName).filter(Boolean))].map(name=><option key={name} value={name}>{name}</option>)}</select></label>}
                {visibleHorseRows.map((h) => {
                  const f = horseFinance(s, h, month);
                  return (
                    <button
                      className="horse-card card financial-horse-card"
                      key={h.id}
                      onClick={() => horseDetail(h)}
                    >
                      <HorsePhoto horse={h} />
                      <div>
                        <div className="spread">
                          <h2><bdi dir="auto">{h.name}</bdi></h2>
                          <span className="pill">
                            {status[h.status] || h.status}
                          </span>
                        </div>
                        <p><bdi dir="auto">{h.ownerName}</bdi></p>
                        {isStaff && (
                          <div className="horse-finance-line">
                            {/* إسطبلي (الجولة ٢٦، D14): كل رقم بمداه: أرقام الشهر المعروض، والمتبقي تراكمي حتى نهايته. */}
                            {/* إسطبلي (الجولة ٢٦، الفحص بالعين): الاسم ينتهي بالسنة («… ديسمبر 2026»)، فكان المبلغ بعدها بلا فاصل يُقرأ «1,500.00 2026». بينهما نقطتان. */}
                            {horseCardFigures(f, month, isAdmin).map(([label, value]) => <span key={label}>{label}: {money(value)}</span>)}
                          </div>
                        )}
                        {isAdmin && (
                          <p
                            className={
                              !f.privateHorse && f.margin < 0
                                ? "value-negative"
                                : !f.complete
                                  ? "value-warning"
                                  : "value-positive"
                            }
                          >
                            {f.privateHorse
                              ? message("stableOwnedCostsOnly")
                              : f.margin < 0
                                ? message("AppText14", {value1: money(Math.abs(f.margin)), value2: !f.complete ? message("atLeastIncompleteCost") : ""})
                                : !f.complete
                                  ? message("incompleteCost")
                                  : message("AppText13", {value1: FINANCE.result, value2: money(f.margin)})}
                          </p>
                        )}
                        {!f.privateHorse && (() => {
                          const day = today(), unpaid = horseAccount(s, h, day).items.filter((x) => x.remaining > 0);
                          const sum = (rows: typeof unpaid) => rows.reduce((n, x) => n + x.remaining, 0);
                          const late = sum(unpaid.filter((x) => x.dueDate < day)), dueToday = sum(unpaid.filter((x) => x.dueDate === day));
                          const future = upcomingDues(unpaid, day);
                          return (
                            <b className={`small ${late ? "value-negative" : dueToday ? "value-warning" : "muted"}`}>
                              {accountToDateText(late, dueToday, future.length ? displayUpcoming(future) : "")}
                            </b>
                          );
                        })()}
                      </div>
                      <ChevronLeft />
                    </button>
                  );
                })}
                {!visibleHorseRows.length && (
                  <Empty text={message("noHorsesMatchYourSearchAndFilters")} />
                )}
              </>
            )}
            {tab === "requests" && (
              <>
                {heading(
                  isStaff
                    ? message("fromRequestToOwnerApproval")
                    : message("trackYourHorseRegistration"),
                  !isStaff ? (
                    <button
                      className="round-add"
                      aria-label={message("horseRegistrationRequest")}
                      onClick={()=>newRequest()}
                    >
                      <Plus />
                    </button>
                  ) : undefined,
                )}
                {isStaff && <PendingBookings state={s} stableName={name} act={act}/>}
                {newestFirst(s.registrationRequests.filter(r=>r.requestType==="service_add")).map(r=><ServiceRequestCard key={r.id} request={r} actor={a} act={act}/>)}
                {/* إسطبلي: الأحدث أولاً بتاريخ الإنشاء (كان بترتيب معرّفات عشوائية). */}
                {newestFirst(s.registrationRequests.filter(r=>r.requestType!=="service_add"))
                  .map((r) => (
                    <section className="card" key={r.id}>
                      <div className="spread">
                        <h2><bdi dir="auto">{r.horseName}</bdi></h2>{r.waitlist && <span className="pill">{message("waitingList")}</span>}
                        <span
                          className={`pill ${r.status === "rejected" ? "red" : ""}`}
                        >
                          {r.status === "awaiting_owner_approval" && !isStaff ? message("awaitingYourApproval") : status[r.status]}
                        </span>
                      </div>
                      <p className="muted">
                        <bdi dir="auto">{r.ownerName}</bdi> {message("age")} {displayNumber(r.age)} · {status[r.requestType]}
                      </p>
                      {/* إسطبلي: الإدارة ترى بريد صاحب الطلب لتتواصل معه (الزائر لا يحمل غير اسم Google). */}
                      {isStaff && s.users.find((u) => u.id === r.ownerId)?.email && (
                        <p className="muted small">{message("email")} <bdi dir="ltr" className="ltr">{s.users.find((u) => u.id === r.ownerId)!.email}</bdi></p>
                      )}
                      {r.registrationNum && (
                        <p>{message("registrationNumber")} {displayIdentifier(r.registrationNum)}</p>
                      )}
                      {r.notes && <p><bdi dir="auto">{r.notes}</bdi></p>}
                      {r.boardingFee !== undefined && (
                        <div className="big-number">
                          {money(r.boardingFee)} <small>{message("sarMonth")}</small>
                        </div>
                      )}
                      <RequestServicesSummary request={r} />
                      {r.supervisorNotes && (
                        <p className="notice">{r.supervisorNotes}</p>
                      )}
                      {isStaff &&
                        ["pending", "reviewing"].includes(r.status) && (
                          <Button
                            kind="gold"
                            onClick={() =>
                              setDetail({
                                title: message("reviewRequest") + r.horseName,
                                content: <RequestReviewForm state={s} request={r} act={act} onDone={() => setDetail(null)} />,
                              })
                            }
                          >
                            {message("reviewAndSetFees")}
                          </Button>
                        )}
                      {!isStaff && r.status === "awaiting_owner_approval" && (<>
                        <Button
                          kind="gold"
                          onClick={() =>
                            confirm(
                              message("approveAndRegisterHorse2"),
                              message("AppText37", {value4: displayMonthName([String(r.billingStartMonth || ""), today().slice(0, 7)].sort().pop()), value1: money(r.boardingFee), value2: r.services?.length ? message("AppText12", {value1: requestServicesText(r)}) : "", value3: a.role === "visitor" ? message("afterApprovalYouBecomeAHorseOwner") : ""}),
                              () =>
                                execute({ action: "request.accept", id: r.id }),
                            )
                          }
                        >
                          {message("approveAndRegisterHorse")}
                        </Button>
                        <Button kind="outline" onClick={()=>confirm(message("declineBoardingOffer"),message("thisClosesTheRequestWithoutRegisteringThe"),()=>execute({action:"request.accept",id:r.id,data:{decision:"decline"}}))}>{message("declineOffer")}</Button>
                      </>)}
                    </section>
                  ))}
                {!s.registrationRequests.length && (
                  <Empty text={message("youHaveNoRegistrationRequestsYet")} />
                )}
              </>
            )}
            {tab === "services" && a && (a.role === "visitor"
              ? <>{heading(message("bookAStableVisit"))}<BookingFlow state={s} actor={a} act={act} mode="visitor" /></>
              : <>{heading(isStaff ? message("servicesAndBookingsForOwnersAndVisitors") : message("bookAnAppointmentForYouAndYour"))}{ownerId && <AddServiceRequest state={s} actor={a} act={act}/>}<ServicesPage key={pushTab} initialTab={pushTab} stableName={name} state={s} actor={a} act={act} /></>)}
            {tab === "bookings" && a?.role === "visitor" && <>{heading(message("yourStableVisits"))}<MyBookings state={s} act={act} /><Button kind="outline" onClick={() => go("requests")}>{message("myRequests")}</Button></>}
            {tab === "notifications" && <>{!previewing && !isStaff && <button className="button" onClick={()=>setReportOpen(true)}>{message("sendAReportOrCommentToThe")}</button>}<NotificationsPanel key={(stables.current||"")+":"+a.uid} notifications={notifications} canCompose={isAdmin && !previewing} users={s.users} lateOwners={(followUp?.collections.overdue || []).map(r=>s.horses.find(h=>h.id===r.horseId)?.ownerId)}/></>}
            {tab === "inventory" && isStaff && (
              <>
                {heading(
                  message("feedNeededThroughMonthEnd"),
                  <button
                    className="round-add"
                    aria-label={TERMS.registerItem}
                    onClick={() => mealForm()}
                  >
                    <Plus />
                  </button>,
                )}
                {searchBox}
                <InventoryDashboard needs={stockNeeds}/>
                <StockOverview items={filtered(s.mealTypes,["name"])} needs={stockNeeds} runway={stockRunway} detail onItem={setStockItem}/>
                {s.mealTypes.filter(m=>m.id===stockItem && !form && !detail).map((m) => (
                  <Modal title={m.name} key={m.id} close={()=>setStockItem("")}>
                    <div className="spread">
                      <span>{message("inventoryStatus")}</span>
                      <span hidden={m.currentStock>m.minThreshold && stockNeeds.items.find(i=>i.id===m.id)!.shortage<=0 && !stockNeeds.items.find(i=>i.id===m.id)!.unscheduled.length}
                        className={`pill ${m.currentStock <= m.minThreshold || stockNeeds.items.find(i => i.id === m.id)!.shortage > 0 ? "red" : ""}`}
                      >
                        {m.currentStock < 0 ? message("shortageToVerify") : m.currentStock === 0 ? message("outOfStock") : stockNeeds.items.find(i => i.id === m.id)!.shortage > 0 ? message("purchaseNeeded") : stockNeeds.items.find(i => i.id === m.id)!.unscheduled.length ? message("incompleteSchedule") : m.currentStock <= m.minThreshold ? message("low") : ""}
                      </span>
                    </div>
                    {<InventoryItemNeeds item={stockNeeds.items.find(i => i.id === m.id)!} end={stockNeeds.end} />}
                    {stockRunway?.items.find(i => i.id === m.id) && <InventoryRunwayPanel name={m.name} item={stockRunway.items.find(i => i.id === m.id)!} today={inventoryDay} horizonEnd={stockRunway.horizonEnd} />}
                    <p className="muted">
                      {message("alertLevel")} {displayQuantity(m.minThreshold)} {message("lastUnitPurchasePrice")}{" "}
                      {displayPrice(m.pricePerUnit)} {message("currency")}
                    </p>
                    {<><p className="muted small">
                      {message("purchaseUnit")} <Unit value={m.unit} /> {message("contains")}{" "}
                      {displayQuantity(feedingMeasure(m).unitsPerPurchaseUnit)}{" "}
                      <Unit value={feedingMeasure(m).unit} /> {message("price")} <Unit value={feedingMeasure(m).unit} />:{" "}
                      {displayPrice(feedingUnitPrice(m))} {message("currency")}
                    </p>
                    <p className="muted small">{m.autoFeedingFrom ? <>{message("automaticDeductionsEnabledSince")} {displayDate(m.autoFeedingFrom)}</> : message("automaticDeductionsAreOffConfirmStockOn")}</p></>}
                    {m.feedBatches && <div className="notice"><p>{message("valueOfPricedStockOnHand")} {money(batchStockValue(m).value)} {message("sarOldestBatchUsedFirst")}</p>
                      {m.feedBatches.filter((b:any)=>b.remaining>0).map((b:any)=><p key={b.id}>{b.unvalued?message("unpricedStock"):message("purchaseBatch")}: {displayQuantity(b.remaining)} <Unit value={m.unit} /> · {b.unvalued?message("valueAwaitingApproval"):message("AppText11", {value1: money(b.remainingCents/100)})}
                        {b.unvalued && isAdmin && <Button kind="outline" onClick={()=>valueOpening(m,b.id)}>{message("approveStockValue")}</Button>}</p>)}
                    </div>}
                    <div className="actions">
                      <Button kind="outline" onClick={() => reconcileStock(m)}>{m.autoFeedingFrom ? message("reconcileActualQuantity") : message("confirmStockAndEnableDeductions")}</Button>
                    </div>
                    <div className="text-actions">
                      <button onClick={() => mealForm(m)}>{message("editItem")}</button>
                      <button onClick={() => move(m, "remove")}>{message("exceptionalUse")}</button>
                      <button
                        onClick={() =>
                          setDetail({
                            title: message("movements") + m.name,
                            content: (
                              <>
                                {s.inventoryTransactions
                                  .filter((t) => t.mealTypeId === m.id)
                                  .reverse()
                                  .map((t) => (
                                    <div className="record" key={t.id}>
                                      <b>
                                        {t.movementKind === "purchase_correction" ? message("correctPurchase2") : t.movementKind === "purchase"
                                          ? message("paidPurchase")
                                          : t.type === "add"
                                            ? message("correctionAddition")
                                            : message("used2")}{" "}
                                        {displayQuantity(t.amount)}
                                      </b>
                                      <p>{t.reason || message("noNotes")}</p>
                                      {t.movementKind === "purchase" && (
                                        <p>
                                          {message("totalPaid2")} {money(t.total)} {message("sarPaymentDate")} {displayDate(t.paidAt)}
                                        </p>
                                      )}
                                      {t.movementKind === "purchase_correction" && <>
                                        <p>{message("purchaseCorrectionFrom")} {displayQuantity(t.previousQuantity)} {message("to")} {displayQuantity(t.correctedQuantity)} <Unit value={t.unit} /> {message("from")} {money(t.previousTotal)} {message("to")} {money(t.correctedTotal)} {message("currency")}</p>
                                        <p className="small muted">{message("purchasedOn")} {displayDate(t.paidAt)} · {t.closedPeriodSettlement ? message("AppText10", {value1: displayMonth(t.settlementPeriod)}) : message("expenseAndPaymentUpdated")}{t.stockCountPreserved ? message("reconciledQuantitySaved") : ""}</p>
                                      </>}
                                      {t.movementKind === "purchase" && t.latestCorrectionId && <p className="small muted">{message("originalPurchaseRetainedReviewItsLinkedCorrections")}</p>}
                                      {t.movementKind === "purchase" && isAdmin && <Button kind="outline" onClick={()=>correctPurchase(t)}>{message("correctPurchase")}</Button>}
                                      <small>
                                        {displayDateTime(t.createdAt)}{" "}
                                        {message("balance")} {displayQuantity(t.balance)}
                                      </small>
                                    </div>
                                  ))}
                              </>
                            ),
                          })
                        }
                      >
                        {message("stockMovements")}
                      </button>
                      <button
                        className="danger-text"
                        onClick={() =>
                          confirm(
                            message("deleteItem"),
                            message("youCanDeleteAnItemWhenIts"),
                            () => execute({ action: "meal.delete", id: m.id }),
                          )
                        }
                      >
                        {message("delete")}
                      </button>
                    </div>
                  </Modal>
                ))}
                {!s.mealTypes.length && <Empty />}
              </>
            )}
            {isStaff && ["expenses","income","reports"].includes(tab) && <div className="tabs" role="group" aria-label={message("financeSections")}>
              {([["expenses",message("expenses")],["income",message("paymentsReceived")],...(isAdmin?[["reports",message("reports")]]:[])]).map(([key,label])=>
                <button key={key} aria-pressed={tab===key} className={tab===key?"selected":""}
                  onClick={()=>{if(key==="income")setIncomeTab("collected");go(key);}}>{label}</button>)}
            </div>}
            {isAdmin && tab==="reports" && <>
              <MonthSelect label={message("reportMonthLabel")} min={accountingStart(s).slice(0,7)||undefined} max={inventoryDay.slice(0,7)} value={month} onChange={setMonth}/>
              <MonthResult state={s} month={month} report/>
              <HorseNetReport state={s} month={month}/>
              <IncomeStatement state={s}/>
              {reportForecast && <CashForecast forecast={reportForecast}/>}
              <CollectionHistory state={s} through={monthEnd(month)}/>
              <MonthlyReports
                        state={s}
                        month={month}
                        admin={isAdmin}
                        onExport={(saved,format)=>void run(()=>format==="PDF"?exportPdf(s,month,saved):exportSavedExcel(s,month,saved),false,"")}
                        onSave={() =>
                      confirm(
                        message("saveMonthlyReport"),
                        message("saveTodaySFiguresAndCostBreakdown"),
                        () =>
                          execute({
                            action: "finance.snapshot",
                            data: { month },
                          }),
                      )
                    }
                      />
              <div className="actions">
                        <Button kind="outline" onClick={() => void run(() => exportExcel(s, month, isStaff), false)}><Download size={17} />Excel</Button>
                        <Button kind="outline" onClick={() => void run(() => exportPdf(s, month), false)}><Download size={17} />PDF</Button>
                      </div>
            </>}
            {tab === "income" && (
              <>
                {heading(
                  isStaff ? message("trackDuesAndRecordPayments") : message("horseBoardingRecords"),
                )}
                {a.role !== "employee" && <div className="income-summary">
                  <span>{message("paymentsReceivedIn")} {displayMonth(month)}</span>
                  <strong>
                    {money(stats.collected+(isAdmin?visitorCash(s,month):0))} <small>{message("currency")}</small>
                  </strong>
                </div>}
                {searchBox}
                <div className="tabs">
                  <button
                    className={incomeTab === "pending" ? "selected" : ""}
                    onClick={() => setIncomeTab("pending")}
                  >
                    {message("dues")}
                  </button>
                  <button
                    className={incomeTab === "collected" ? "selected" : ""}
                    onClick={() => setIncomeTab("collected")}
                  >
                    {message("paymentsReceived")}
                  </button>
                </div>
                {incomeTab==="collected" && isStaff && <section className="card"><h2>{message("visitorPayments")}</h2>
                  {s.visitorAccounts.flatMap(account=>(account.payments || []).filter((p:Row)=>!p.void && businessDay(p.paidAt).startsWith(month)).map((p:Row)=><p key={account.id+":"+p.id}><bdi dir="auto">{account.displayName}</bdi> · {displayDate(p.paidAt)} · {money(p.amount)} {message("currency")}</p>))}
                  </section>}
                {incomeTab === "pending"
                  ? statements.filter(row => [row.horse.name,row.horse.ownerName].some(text => String(text || "").includes(search)))
                    .map(row => <CollectionCard key={row.horse.id} row={row} owner={!!ownerId} open={() => collect(row.horse)} />)
                  : filtered(
                      receiptCash(s).filter(
                        (i) =>
                          businessDay(i.collectedAt).slice(0, 7) === month &&
                          i.status !== "pending" &&
                          i.status !== "void",
                      ),
                      ["horseName", "ownerName"],
                    )
                      .slice()
                      .reverse()
                      .map((i) => (
                        <ReceiptDetails receipt={i} key={i.id}>
                          {a?.role === "admin" && !i.cashAdjustment && <Button kind="outline" onClick={() => {
                            const horse = s.horses.find(h => h.id === i.horseId);
                            if (horse) collect(horse);
                          }}>{FINANCE.statement}</Button>}
                        </ReceiptDetails>
                      ))}
                {incomeTab === "collected" &&
                  !receiptCash(s).some(
                    (i) =>
                      businessDay(i.collectedAt).slice(0, 7) === month &&
                      i.status !== "pending" &&
                      i.status !== "void",
                  ) && <Empty text={message("noPaymentsReceivedYet")} />}
              </>
            )}
            {tab === "expenses" && isStaff && (
              <>
                {heading(
                  message("recordOperatingExpenses"),
                  <button
                    className="round-add"
                    aria-label={message("addExpense")}
                    hidden={expenseTab !== "other"}
                    disabled={expenseMonthClosed}
                    onClick={() => expenseForm()}
                  >
                    <Plus />
                  </button>,
                )}
                <label className="period">
                  {message("periodShown")}{" "}
                  <MonthSelect
                    label={message("expenseMonth")}
                    value={month}
                    onChange={setMonth}
                  />
                </label>
                {expenseSummary && <section className="card expense-total"><span>{message("salariesAndOperations")}</span><strong>{money(expenseSummary.other)} {message("currency")}</strong><div className="spread small"><span>{message("salaries")} {money(expenseSummary.salary)} {message("currency")}</span><span>{message("operations")} {money(expenseSummary.other-expenseSummary.salary)} {message("currency")}</span><span>{message("stockPurchases2")} {money(expenseSummary.invoicePurchases)} {message("currency")}</span></div></section>}
                <div className="expense-tabs" role="tablist" aria-label={message("expenseTypes")}>
                  <button id="expenses-other" role="tab" aria-selected={expenseTab === "other"} aria-controls="expenses-other-panel" onClick={()=>setExpenseTab("other")}>{message("otherExpenses")}</button>
                  <button id="expenses-stock" role="tab" aria-selected={expenseTab === "stock"} aria-controls="expenses-stock-panel" onClick={()=>setExpenseTab("stock")}>{message("stockPurchases")}</button>
                </div>
                <div id="expenses-stock-panel" role="tabpanel" aria-labelledby="expenses-stock" hidden={expenseTab !== "stock"}>
                  <section className="card stock-purchase-entry"><div className="actions">{s.mealTypes.filter(m=>!m.archived).map(m=><Button key={m.id} kind="outline" onClick={()=>purchase(m)}>{message("buy")} <bdi dir="auto">{m.name}</bdi></Button>)}</div>{!s.mealTypes.some(m=>!m.archived)&&<p>{message("addAnInventoryItemToSeeIts")}</p>}</section>
                  <h2>{message("recordedPurchases")} {displayMonth(month)}</h2>
                  {s.inventoryTransactions.filter(t=>t.movementKind==="purchase"&&(t.costPeriod||businessDay(t.paidAt).slice(0,7))===month).sort((a,b)=>String(b.paidAt).localeCompare(String(a.paidAt))).map(t=>{
                    const latest=s.inventoryTransactions.find(x=>x.id===(t.latestCorrectionId||t.id))||t;
                    return <section className="card" key={t.id}>
                      <div className="spread"><h2>{message("buy")} {t.mealName}</h2><span className="pill">{message("paidInFull")}</span></div>
                      <p>{message("quantity")} {displayQuantity(latest.correctedQuantity??t.amount)} <Unit value={t.unit} /></p>
                      <div className="spread"><span>{message("totalPaid")}</span><b>{money(latest.correctedTotal??t.total)} {message("currency")}</b></div>
                      <p className="muted small">{message("purchaseAndPaymentDate")} {displayDate(t.paidAt)}</p>
                      <p className="muted small">{message("periodCovered")} {displayMonth(t.costPeriod||businessDay(t.paidAt).slice(0,7))}{!t.costPeriod?message("previousRecordWithOriginalDate"):message("firstToLastDayOfTheMonth")}</p>
                      {t.latestCorrectionId&&<p className="small">{message("correctedTheOriginalRecordAndReasonAre")}</p>}
                      {isAdmin&&<Button kind="outline" onClick={()=>correctPurchase(t)}>{message("correctPurchase")}</Button>}
                    </section>;
                  })}
                  {!s.inventoryTransactions.some(t=>t.movementKind==="purchase"&&(t.costPeriod||businessDay(t.paidAt).slice(0,7))===month)&&<section className="card"><p>{message("noPurchasesRecordedForThisPeriod")}</p></section>}
                  {s.inventoryTransactions.filter(t=>t.movementKind==="purchase_correction"&&t.closedPeriodSettlement&&t.cashDelta!==0&&t.settlementPeriod===month).map(t=><section className="card" key={t.id}><h2>{message("purchaseAdjustment")} {t.mealName}</h2><p>{message("correctionDifference")} {money(t.cashDelta)} {message("currency")}</p><p className="muted small"><bdi dir="auto">{t.reason}</bdi> · {displayDate(t.createdAt)}</p><p className="small">{message("adjustmentToAnEarlierRecordNoNew")}</p></section>)}
                </div>
                <div id="expenses-other-panel" role="tabpanel" aria-labelledby="expenses-other" hidden={expenseTab !== "other"}>
                {expenseMonthClosed && (
                  <p className="notice">
                    {message("thisMonthIsSavedExpensesReflectMonth")}
                  </p>
                )}
                {expenseState.expenses.filter(e=>!e.accountChargeOnly && !isFeedPurchase(expenseState,e) && expenseInMonth(e.frequency, expensePlan(s,e,month), expensePaid(s,e.id,month), Number(e.cost))).sort((a,b)=>Number(expensePaid(s,a.id,month)>=expensePlan(s,a,month))-Number(expensePaid(s,b.id,month)>=expensePlan(s,b,month))).map((e) => (
                  <section className="card" key={e.id} id={"expense-" + e.id} tabIndex={-1}>
                    <div className="spread">
                      <h2><bdi dir="auto">{e.name}</bdi></h2>
                      <b>{money(e.cost)} {message("currency")}</b>
                    </div>
                    <p className="muted">
                      {frequencies.find((f) => f[0] === e.frequency)?.[1]} ·{" "}
                      {!expenseIsShared(e)
                        ? e.horseIds
                            .map(
                              (id: string) =>
                                expenseState.horses.find((h) => h.id === id)
                                  ?.name || id,
                            )
                            .join(message("label"))
                        : message("allocatedAcrossAllActiveHorses")}
                    </p>
                    <p className="muted small">
                      {isFeedPurchase(expenseState, e)
                        ? message("stockPurchasesIn")
                        : message("cost")}{" "}
                      {displayMonth(month)}: {money(expensePlan(s, e, month))} {message("currency")}{" "}
                      {expenseIsShared(e)
                        ? expenseHorseCount
                          ? message("AppText9", {value1: expenseHorseCount})
                          : message("awaitingActiveHorsesForAllocation")
                        : message("forLinkedHorses")}
                    </p>
                    {isFeedPurchase(expenseState, e) && (
                      <p className="notice">
                        {message("stockPurchasesAppearSeparatelyFeedCostUses")}
                      </p>
                    )}
                    <div className="payment-summary">
                      <span>
                        {message("paid2")} {money(expensePaid(s, e.id, month))}{" "}
                        {message("currency")}
                      </span>
                      {expensePlan(s,e,month)<=0&&expensePaid(s,e.id,month)<=0?<b>{message("noCostThisMonth")}</b>:expensePlan(s,e,month)<=expensePaid(s,e.id,month)?<b>{message("paidInFull")}</b>:<b>
                        {message("outstanding")}{" "}
                        {money(
                          Math.max(
                            0,
                            expensePlan(s, e, month) -
                              expensePaid(s, e.id, month),
                          ),
                        )}{" "}
                        {message("currency")}
                      </b>}
                    </div>
                    {!coveredFeedPlan(expenseState, e, month) &&
                      expensePlan(s, e, month) >
                        expensePaid(s, e.id, month) && (
                        <Button kind="gold" onClick={() => payExpense(e)}>
                          {message("recordExpensePayment")}
                        </Button>
                      )}
                    {coveredFeedPlan(expenseState, e, month) && (
                      <p className="notice small">
                        {message("aRecordedStockPurchaseCoversThisPlanned")}
                      </p>
                    )}
                    {isAdmin && e.frequency !== "once" && <ExpenseStartButton
                      expense={s.expenses.find(row => row.id === e.id) || e}
                      defaultMonth={accountingStart(s).slice(0, 7) || today().slice(0, 7)}
                      openForm={setForm} execute={execute}
                    />}
                    {expenseMonthClosed ||
                    e.collectedHorseIds?.length > 0 ||
                    s.expensePayments.some((p) => p.expenseId === e.id) ? (
                      <p className="notice">
                        {message("linkedToFinancialRecordsOriginalCostsAnd")}
                      </p>
                    ) : (
                      <div className="actions">
                        <Button kind="outline" onClick={() => expenseForm(e)}>
                          {message("edit")}
                        </Button>
                        {isAdmin && (
                          <Button
                            kind="danger"
                            onClick={() =>
                              confirm(
                                message("deleteExpense"),
                                message("AppText8", {value1: e.name}),
                                () =>
                                  execute({
                                    action: "expense.delete",
                                    id: e.id,
                                  }),
                              )
                            }
                          >
                            {message("delete")}
                          </Button>
                        )}
                      </div>
                    )}
                  </section>
                ))}
                <section className="card">
                  <h2>{message("expensePayments")} {displayMonth(month)}</h2>
                  {s.expensePayments
                    .filter(
                      (p) =>
                        p.cashCategory !== "inventory" && p.expenseKind !== "feed_purchase" && (p.period === month ||
                        String(p.paidAt).slice(0, 7) === month),
                    )
                    .slice()
                    .sort((a, b) =>
                      String(b.createdAt).localeCompare(String(a.createdAt)),
                    )
                    .map((p) => (
                      <div className="payment-record" key={p.id}>
                        <div className="spread">
                          <b>{p.expenseName}</b>
                          <b
                            className={
                              p.status === "void" ? "void-payment" : ""
                            }
                          >
                            {money(p.amount)} {message("currency")}
                          </b>
                        </div>
                        <p className="small muted">
                          {message("paid")} {displayDate(p.paidAt)} {message("for")} {displayMonth(p.period)}{" "}
                          {p.notes ? `· ${p.notes}` : ""}
                        </p>
                        {p.purchaseAdjustment && <p className="small muted">{message("adjustmentForAPreviousPurchaseCorrection")} <bdi dir="auto">{p.notes}</bdi></p>}
                        {p.status === "void" ? (
                          <p className="small value-negative">
                            {message("cancelledPayment")} {p.voidReason}
                          </p>
                        ) : (
                          isAdmin &&
                          !p.stockTransactionId && (
                            <button
                              className="danger-text"
                              onClick={() =>
                                setForm({
                                  title: message("cancelRecordedPayment"),
                                  fields: [
                                    {
                                      name: "reason",
                                      label: message("reasonForCancellation"),
                                      required: true,
                                    },
                                  ],
                                  values: {},
                                  note: message("AppText7", {value1: money(p.amount), value2: p.expenseName}),
                                  submit: (d) =>
                                    execute({
                                      action: "expense.payment.void",
                                      id: p.id,
                                      data: d,
                                    }),
                                })
                              }
                            >
                              {message("cancelPayment")}
                            </button>
                          )
                        )}
                      </div>
                    ))}
                  {!s.expensePayments.some(
                    (p) =>
                      p.cashCategory !== "inventory" && p.expenseKind !== "feed_purchase" && (p.period === month ||
                      String(p.paidAt).slice(0, 7) === month),
                  ) && (
                    <p className="muted">{message("noPaymentsRecordedForThisPeriod")}</p>
                  )}
                </section>
                {!s.expenses.length && <Empty />}
                </div>
              </>
            )}
            {tab === "owners" && isStaff && (
              <>
                {heading(
                  message("ownersAndTheirHorses"),
                  <button
                    className="round-add"
                    aria-label={message("addOwner")}
                    onClick={() => ownerForm()}
                  >
                    <Plus />
                  </button>,
                )}
                <p className="notice">
                  {message("addingAnOwnerCreatesARecordYou")}
                </p>
                {searchBox}
                {filtered(s.owners, [
                  "displayName",
                  "phoneNumber",
                  "email",
                ]).map((o) => {
                  const horses = s.horses.filter((h) => h.ownerId === o.id);
                  const accounts = horses.map(h => horseAccount(s, h, today()));
                  const balance = accounts.reduce((sum, account) => sum + account.outstanding, 0);
                  const overdue = accounts.flatMap(account => account.items).filter(item => item.dueDate < today()).reduce((sum,item) => sum + item.remaining, 0);
                  const linked = s.users.find(
                    (u) => u.id === o.linkedUserId && !u.deleted,
                  );
                  return (
                    <section className="card" key={o.id}>
                      <div className="spread">
                        <h2><bdi dir="auto">{o.displayName}</bdi></h2>
                        <span className="pill">
                          {linked
                            ? linked.disabled
                              ? message("signInDisabled")
                              : message("signInAccountLinked")
                            : message("recordOnly")}
                        </span>
                      </div>
                      <p className="muted">{o.phoneNumber ? displayIdentifier(o.phoneNumber) : message("noPhoneNumber")}</p>
                      {o.email && <p className="muted ltr">{o.email}</p>}
                      <p>
                        {displayNumber(horses.filter((h) => h.status !== "archived").length)}{" "}
                        {message("activeHorses")}{" "}
                        {displayNumber(horses.filter((h) => h.status === "archived").length)}{" "}
                        {message("archived")}
                      </p>
                      <p className="muted">
                        {message("totalPaymentsReceived")}{" "}
                        {money(
                          ownerReceiptSummary(s, o.id).total,
                        )}{" "}
                        {message("currency")}
                      </p>
                      <p>{message("outstandingForHorses")} {money(balance)} {message("currency")}{overdue > 0 && <> · {FINANCE.late} {money(overdue)} {message("currency")}</>}</p>
                      {overdue > 0 && <a className="button outline" target="_blank" rel="noopener noreferrer"
                        href={whatsappShareUrl(arrearsMessage(name,o,overdue), linked?.phoneNumber || o.phoneNumber)}>{message("sendAnOverdueReminderViaWhatsapp")}</a>}
                      {o.notes && <p className="muted"><bdi dir="auto">{o.notes}</bdi></p>}
                      <div className="actions">
                        <Button kind="outline" onClick={() => ownerForm(o)}>
                          {message("editDetails")}
                        </Button>
                        {isAdmin && demoMode && !linked && (
                          <Button
                            kind="outline"
                            onClick={() => memberForm(undefined, o)}
                          >
                            {message("enableOwnerSignIn")}
                          </Button>
                        )}
                        {isAdmin &&
                          linked &&
                          linked.id !== a.uid &&
                          linked.primary !== true && (isPrimaryAdmin || linked.role !== "admin") && (
                            <Button
                              kind="outline"
                              onClick={() => memberForm(linked)}
                            >
                              {message("manageSignInAccount")}
                            </Button>
                          )}
                      </div>
                      {horses.map((h) => (
                        <button
                          className="list-link"
                          key={h.id}
                          onClick={() => horseDetail(h)}
                        >
                          <HorseIcon />
                          <span><bdi dir="auto">{h.name}</bdi></span>
                          <ChevronLeft />
                        </button>
                      ))}
                    </section>
                  );
                })}
                {!s.owners.length && (
                  <Empty text={message("addTheOwnerThenRegisterTheirHorses")} />
                )}
              </>
            )}
            {tab === "members" && isAdmin && (
              <>
                {heading(
                  message("members"),
                  isAdmin && demoMode ? (
                    <button
                      className="round-add"
                      aria-label={message("registerMember")}
                      onClick={() => memberForm()}
                    >
                      <Plus />
                    </button>
                  ) : undefined,
                )}
                {searchBox}
                {filtered(
                  s.users.filter((u) => !u.deleted),
                  ["displayName", "email", "phoneNumber"],
                ).map((u) => (
                  <section className="card" key={u.id}>
                    <div className="spread">
                      <h2><bdi dir="auto">{u.displayName}</bdi></h2>
                      <span className={`pill ${u.disabled ? "red" : ""}`}>
                        {u.disabled ? message("disabled") : u.role === "admin" && !u.primary ? message("deputyStableOwner") : roles[u.role]}
                      </span>
                    </div>
                    <p className="muted ltr">{u.email}</p>
                    <p className="muted">{displayIdentifier(u.phoneNumber)}</p>
                    {u.primary === true ? (
                      <p className="muted">{message("stableOwner")}</p>
                    ) : (
                      !u.membershipApproved && (
                        <p className="notice">
                          {message("theStableOwnerMustApproveThisMembership")}
                        </p>
                      )
                    )}
                    {isAdmin &&
                      u.id !== a.uid &&
                      u.primary !== true && (isPrimaryAdmin || u.role !== "admin") && (
                        <>
                          <div className="actions">
                            <Button
                              kind="outline"
                              onClick={() => memberForm(u)}
                            >
                              {u.membershipApproved
                                ? message("changeMembershipType")
                                : message("approveMembership")}
                            </Button>
                            <Button
                              kind="outline"
                              onClick={() =>
                                confirm(
                                  u.disabled ? message("enableMember") : message("disableMember"),
                                  u.disabled
                                    ? message("theMemberWillBeAbleToSign")
                                    : message("accessWillBeBlockedUntilTheMember"),
                                  () =>
                                    member(
                                      u.disabled ? "enable" : "disable",
                                      u.id,
                                    ),
                                )
                              }
                            >
                              {u.disabled ? message("enable") : message("disable")}
                            </Button>
                          </div>
                          <button
                            className="danger-text"
                            onClick={() =>
                              confirm(
                                message("removeMember"),
                                message("removeThisMembershipWhileRetainingFinancialRecords"),
                                () => member("delete", u.id),
                              )
                            }
                          >
                            {message("removeMember")}
                          </button>
                        </>
                      )}
                  </section>
                ))}
                {isAdmin && !previewing && <InvitesPanel primary={isPrimaryAdmin} stableName={name} owners={s.owners} />}
              </>
            )}
            {tab === "activity" && (
              <>
                {heading(message("alertsAndRecentChanges"))}
                {isStaff && pending.length > 0 && (
                  <Button kind="gold" onClick={() => go("requests")}>
                    {countText(pending.length, message("requestWaiting"), message("requestsWaiting2"), message("requestsWaiting"))} {message("yourReview")}
                  </Button>
                )}
                {newestFirst(s.activities)
                  .slice(0, 100)
                  .map((l) => (
                    <div className="record" key={l.id}>
                      <b>{actionLabel(l.action)}</b>
                      <p>{l.performedByName || message("management")}</p>
                      <small>
                        {displayDateTime(l.createdAt)}
                      </small>
                    </div>
                  ))}
                {!s.activities.length && (
                  <Empty text={message("recordedActionsWillAppearHere")} />
                )}
              </>
            )}
            {tab === "more" && (
              <>
                {heading(message("myAccount"))}
                <section className="account-card">
                  <div className="profile-icon">{a.displayName.charAt(0)}</div>
                  <h2><bdi dir="auto">{a.displayName}</bdi></h2>
                  <span className="pill">{a.role === "admin" && !isPrimaryAdmin ? message("deputyStableOwner") : roles[a.role]}</span>
                </section>
                {/* إسطبلي: من صار مالكاً وله حساب زائر سابق يبقى يرى رصيد زياراته هنا. */}
                {!isStaff && <VisitorOwnAccount state={s} actor={a} />}
                <LanguageChoice setting />
                <section className="card" aria-label={message("appearance")}>
                  <h2>{message("appearance")}</h2>
                  <div className="theme-choice">
                    {([["dark", message("dark")], ["light", message("light")]] as const).map(([key, label]) => (
                      <button key={key} type="button" aria-pressed={theme === key} onClick={() => { saveTheme(key); setThemeState(key); }}>
                        <i className={`sw-${key}`} />
                        {label}
                      </button>
                    ))}
                  </div>
                </section>
                <section className="card">
                  {a.role !== "visitor" && (
                    <MenuLink
                      icon={<CalendarDays />}
                      label={isStaff ? message("servicesBookings2") : message("servicesBookings")}
                      count={isStaff ? s.bookings.filter((b) => b.status === "pending").length : undefined}
                      onClick={() => go("services")}
                    />
                  )}
                  {isStaff && (
                    <>
                      <MenuLink
                        icon={<Users />}
                        label={message("owners")}
                        onClick={() => go("owners")}
                      />
                      <MenuLink
                        icon={<ClipboardList />}
                        label={message("horseRegistrationRequests")}
                        count={pending.length}
                        onClick={() => go("requests")}
                      />
                      <MenuLink
                        icon={<Wallet />}
                        label={message("expenses")}
                        onClick={() => go("expenses")}
                      />
                      {isAdmin && (
                        <MenuLink
                          icon={<Users />}
                          label={message("members")}
                          onClick={() => go("members")}
                        />
                      )}
                    </>
                  )}
                  <MenuLink
                    icon={<Compass />}
                    label={message("appTour")}
                    onClick={startTour}
                  />
                  <LegalLinks />
                  {!previewing && <button className="button outline" onClick={() => navigate("/delete-account")}>{message("deleteAccount")}</button>}
                  <MenuLink
                    icon={<History />}
                    label={message("activityLog")}
                    onClick={() => go("activity")}
                  />
                  <MenuLink
                    icon={<Users />}
                    label={message("myAccountDetails")}
                    onClick={() =>
                      setForm({
                        title: message("myAccountDetails"),
                        fields: [
                          {
                            name: "displayName",
                            label: message("name"),
                            required: true,
                          },
                          { name: "phoneNumber", label: message("mobileNumber"), type: "tel" },
                        ],
                        values: s.users.find((u) => u.id === a.uid) || {},
                        submit: (d) =>
                          execute({ action: "profile.save", data: d }),
                      })
                    }
                  />
                  {isAdmin && (
                    <MenuLink
                      icon={<SlidersHorizontal />}
                      label={message("stableDetails")}
                      onClick={openStableSettings}
                    />
                  )}
                  {isAdmin && !previewing && stables.current && (
                    <MenuLink
                      icon={<ShieldCheck />}
                      label={message("termsAndConditions")}
                      onClick={() => setDetail({ title: message("termsAndConditions"), content: <TermsEditor /> })}
                    />
                  )}
                  {isAdmin && !previewing && stables.current && (
                    <MenuLink
                      icon={<Compass />}
                      label={message("showTheStableInTheDirectory")}
                      onClick={() => setDetail({ title: message("publicPage"), content: <PagePanel stableId={stables.current!} logo={card?.logo || ""} onEditIdentity={() => { setDetail(null); openStableSettings(); }} /> })}
                    />
                  )}
                  {/* لمن له إسطبل واحد أيضاً: قائمة إسطبلاته، ومنها إنشاء إسطبل جديد. */}
                  {!previewing && <MenuLink icon={<Repeat />} label={message("myStablesAndCreateAStable")} onClick={() => selectStable(null)} />}
                  {/* إسطبلي: من لا يريد الإسطبل في قائمته يغادره (عدا المدير الأساسي). */}
                  {!previewing && a.dataReady && !isPrimaryAdmin && (
                    <MenuLink icon={<LogOut />} label={message("leaveThisStable")} onClick={() => confirm(
                      message("leaveThisStable"),
                      message("AppText6", {value1: name, value2: a.role === "visitor" ? message("orItsPublicPageAsAVisitor") : ""}),
                      async () => { await leaveStable(); selectStable(null); },
                    )} />
                  )}
                  <MenuLink icon={<Search />} label={message("stableDirectory")} onClick={() => navigate("/stables")} />
                  {isPlatformAdmin && !previewing && <MenuLink icon={<ShieldCheck />} label={message("platformAdministration")} onClick={() => navigate("/platform")} />}
                  {!previewing && <MenuLink icon={<MessageSquareText />} label={message("sendAReportOrSuggestion")} onClick={() => setReportOpen(true)} />}
                  <MenuLink icon={<BookOpen />} label={message("AppText5", {value1: BRAND.name})} onClick={() => navigate("/about")} />
                </section>
                <Button kind="outline" onClick={() => void run(logout, true, "")}>
                  <LogOut size={18} />
                  {message("signOut")}
                </Button>
                <p className="muted small center">
                  {appUpdates.enabled ? message("AppText4", {value1: BRAND.name, value2: appUpdates.installedVersion}) : message("AppText3", {value1: BRAND.name})}
                </p>
                {/* تطبيق أندرويد المستقل فقط: بطاقة «تحديث التطبيق» (لا تظهر في المتصفح). */}
                <UpdateButton />
                {/* تطبيق أندرويد المستقل فقط: «تجديد الدخول بالبصمة» لهذا الجهاز (لا تظهر في المتصفح). */}
                {!previewing && <BiometricSettingCard status={biometric} enabled={biometricOn} busy={busy}
                  onChange={(on) => void run(async () => { await setBiometricLogin(on); setBiometricOn(on); }, false, "")}
                  onSimulateExpiry={() => void simulateSessionExpiry()} />}
              </>
            )}
          </div>
        )}
      </main>
      <FeedbackLauncher visible={!!isAdmin && a?.dataReady === true && !feedbackOpen && !helpOpen && !form && !detail && !accountHorseId && !releaseOpen && !accountMenuOpen && !busy && !tourOpen} onOpen={()=>setFeedbackOpen(true)}/>
      {tourOpen && (a || authPhase === "signed-out") && <ProductTour steps={tourSteps(a).filter(step => step.id !== "switch" || canPreview(rawActor, isPlatformAdmin))} name={a?.displayName || ""} prepare={prepareTourStep} onClose={closeTour} />}
      {navigation}
      {toast && (
        <div className="toast" role="status">
          <Check size={18} />
          {toast}
        </div>
      )}
      {error && (
        <div className="error-banner" role="alert">
          <span>{error}</span>
          <button aria-label={message("dismissError")} onClick={() => setError("")}>
            <X size={18} />
          </button>
        </div>
      )}
      {busy && (
        <div className="busy" role="status">
          {message("working")}
        </div>
      )}
      {releaseOpen && a && (
        <Modal
          title={message("AppText2", {value1: BRAND.name, value2: RELEASE_VERSION})}
          close={closeRelease}
        >
          <p>{message("highlightsInThisUpdate")}</p>
          <div className="release-notes" dir={direction}>
            {RELEASE_NOTES.map((section) => (
              <section key={section.title}>
                <h3>{section.title}</h3>
                <ul>
                  {section.items.map((note) => (
                    <li key={note}>{note}</li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </Modal>
      )}
      {reportOpen && a && <ReportSheet key={a.uid + ":" + stables.current} memberships={[{ id: stables.current!, name, role: a.role }]} close={() => setReportOpen(false)} />}
      {helpOpen && a && <Modal title={message("help")} close={()=>setHelpOpen(false)}><HelpPanel primary={isPrimaryAdmin} role={a.role}/></Modal>}
      {feedbackOpen && isAdmin && a?.dataReady && <Modal title={message("reportsInbox")} close={()=>{if(!busy)setFeedbackOpen(false);}}><FeedbackPanel actor={a} onBusy={setBusy}/></Modal>}
      {deviceLogin?.expired && !renewDismissed && !loginOpen && (
        <Modal title={message("renewSignInWithYourFingerprint")} close={() => { if (!busy) setRenewDismissed(true); }}>
          <RenewSessionPanel account={deviceLogin.account} busy={busy} error={renewError} onRenew={() => void fingerprintLogin()} onOther={otherAccount} />
        </Modal>
      )}
      {loginOpen && (
        <Modal title={message("AppText1", {value1: BRAND.name})} close={() => { if (!signInBusy) setLoginOpen(false); }}>
          {/* إسطبلي: شاشة الدخول الواحدة (البريد وكلمة المرور، إنشاء حساب، نسيت كلمة المرور، Google، ثم البصمة). */}
          <SignInPanel
            intro={message("signInToOpenYourDashboardAnd")}
            note={message("alreadyAMemberSignInWithThe")}
            disabled={busy} notice={error} onBusy={setSignInBusy}
            biometric={deviceLogin && <BiometricLoginOption account={deviceLogin.account} busy={busy || signInBusy} onLogin={() => void fingerprintLogin()} onOther={otherAccount} />}
            onDemo={loginDemo}
          />
        </Modal>
      )}
      {form && (
        <Modal title={form.title} close={() => !busy && setForm(null)}>
          <>
            {error && (
              <p className="notice" role="alert">
                {error}
              </p>
            )}
            {form.extra}
            <FormView
              form={form}
              state={s}
              busy={busy}
              onSubmit={(d) => void run(() => form.submit(d), true, form.values?.itemKind && d.itemKind !== form.values.itemKind && form.values.id ? message("categoryChangedNewUseFollowsTheUpdated") : undefined)}
            />
          </>
        </Modal>
      )}
      {accountHorseId && s.horses.some((h) => h.id === accountHorseId) && (
        <Modal
          title={message("horseAccountStatement")}
          close={() => !busy && setAccountHorseId(null)}
        >
          {ownerId && s.horses.filter(h => h.ownerId === ownerId && !isPrivateHorse(h)).length > 1 &&
            <label className="field">{message("horses")} <select value={accountHorseId} onChange={e => setAccountHorseId(e.target.value)}>
              {s.horses.filter(h => h.ownerId === ownerId && !isPrivateHorse(h)).map(h => <option dir="auto" key={h.id} value={h.id}>{h.name}</option>)}
            </select></label>}
          <HorseAccount
            onExport={ownerId ? (format, all) => void run(() => exportStatement(s,ownerId,today(),format,all ? undefined : accountHorseId),false,"") : undefined}
            key={accountHorseId}
            state={s}
            horse={s.horses.find((h) => h.id === accountHorseId)!}
            canPay={isStaff && a?.dataReady !== false}
            canModify={a?.role === "admin" && a?.dataReady !== false}
            onChange={async (action, id, data, requestId) => {
              setBusy(true);
              try {
                await execute({ action, id, data, requestId });
                setToast(action === "income.void" ? message("paymentCancelledAndOutstandingBalanceRecalculated") : message("paymentCorrectedAndOutstandingBalanceRecalculated"));
              } finally { setBusy(false); }
            }}
            onPay={async (data, requestId) => {
              setBusy(true);
              try {
                await execute({
                  action: "income.pay",
                  id: accountHorseId,
                  requestId,
                  data,
                });
                setToast(message("paymentRecordedAndAllocatedToDues"));
              } finally {
                setBusy(false);
              }
            }}
          />
        </Modal>
      )}
      {detail && (!detail.horseId || detailHorse) && (
        <Modal title={detailHorse?.name || detail.title} close={() => !busy && setDetail(null)}>
          {error && (
            <p className="notice" role="alert">
              {error}
            </p>
          )}
          {detailHorse ? renderHorseDetail(detailHorse) : detail.content}
        </Modal>
      )}
    </div>
  );
}
function MenuLink({
  icon,
  label,
  count,
  onClick,
}: {
  icon: ReactNode;
  label: string;
  count?: number;
  onClick: () => void;
}) {
  return (
    <button className="list-link" onClick={onClick}>
      {icon}
      <span>{label}</span>
      {!!count && <b className="pill">{displayNumber(count)}</b>}
      <ChevronLeft size={18} />
    </button>
  );
}
function FormView({
  form,
  state,
  busy,
  onSubmit,
}: {
  form: Form;
  state: State;
  busy: boolean;
  onSubmit: (d: Record<string, any>) => void;
}) {
  const [v, set] = useState<Record<string, any>>(() =>
    structuredClone(form.values),
  );
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const update = (name: string, value: unknown) => {
    if (name === "expenseKind" && value === "stock_purchase" && form.openInventoryPurchases) { form.openInventoryPurchases(); return; }
    set((p) => ({ ...p, [name]: value,
      ...(name === "expenseKind" && value === "owner_charge" ? {frequency:"once", allocationScope:"selected"} : {}),
      ...(name === "paidAt" && form.fields.some(f=>f.name==="costPeriod") && !p.costPeriodManual
        ? {costPeriod:purchasePeriod(value)} : {}),
      ...(name === "costPeriod" ? {costPeriodManual:true} : {}),
      ...(name === "entryDate" && form.fields.some(f=>f.type==="billingStart") && !p.accountVersion ? followArrival(state, p, String(value)) : {}),
    }));
  };
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (!photoBusy && (!form.feeding || !feedingFormError(v.feeding || []))) onSubmit(v);
      }}
    >
      {form.note && <p className="notice">{form.note}</p>}
      {form.feeding && feedingFormError(v.feeding || []) && <p className="notice error" role="alert">{feedingFormError(v.feeding || [])}</p>}
      {form.horsePhoto && (
        <section className="photo-field">
          <span>{message("horsePhotoOptional")}</span>
          <HorsePhoto
            horse={{ ...v, id: "preview", name: v.name || message("horses") }}
            large
          />
          <label className="button outline">
            {photoBusy ? message("preparingPhoto") : message("chooseHorsePhoto")}
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              disabled={photoBusy || busy}
              onChange={async (e) => {
                const file = e.target.files?.[0];
                e.target.value = "";
                if (!file) return;
                setPhotoBusy(true);
                setPhotoError("");
                try {
                  update("photoURL", await prepareHorsePhoto(file));
                } catch (err) {
                  setPhotoError((err as Error).message);
                } finally {
                  setPhotoBusy(false);
                }
              }}
            />
          </label>
          {v.photoURL && (
            <button
              type="button"
              className="danger-text"
              onClick={() => {
                update("photoURL", "");
                setPhotoError("");
              }}
            >
              {message("removeHorsePhoto")}
            </button>
          )}
          {photoError && (
            <p className="value-negative" role="alert">
              {photoError}
            </p>
          )}
        </section>
      )}
      {form.inventoryDefinition &&
        similarItems(state.mealTypes, v.name, form.values.id).length > 0 && (
          <div className="notice warning">
            <p>
              {message("similarItems")}{" "}
              {similarItems(state.mealTypes, v.name, form.values.id)
                .map((m) => m.name)
                .join(message("label"))}
              {message("selectTheExistingItemToMakeA")}
            </p>
            <label className="check-field">
              <input
                type="checkbox"
                checked={v.confirmSimilar === true}
                onChange={(e) => update("confirmSimilar", e.target.checked)}
              />{" "}
              {message("iCheckedTheItemsAndThisIs")}
            </label>
          </div>
        )}
      {form.inventoryItem && (
        <div className="notice" aria-live="polite">
          <b>{message("reviewPurchaseBeforeSaving")}</b>
          <p>
            {message("stockAfterPurchase")}{" "}
            {money(
              Number(
                state.mealTypes.find((m) => m.id === form.inventoryItem)
                  ?.currentStock || 0,
              ) + Number(v.amount || 0),
            )}{" "}
            <Unit value={state.mealTypes.find((m) => m.id === form.inventoryItem)?.unit} />
          </p>
          <p>{message("paymentRecorded")} {money(v.total)} {message("currency")}</p>
          {state.inventoryTransactions.some(t=>t.movementKind==='purchase' && t.mealTypeId===form.inventoryItem && t.paidAt===v.paidAt && t.amount===Number(v.amount) && t.total===Number(v.total)) && !v.invoiceNumber && <label className="check-field"><input type="checkbox" checked={v.confirmSimilar===true} onChange={e=>update('confirmSimilar',e.target.checked)}/>{message("iReviewedTheSimilarPurchaseAndThis")}</label>}
          <p>
            {message("unitPriceOnThisInvoice")}{" "}
            {money(
              Number(v.total || 0) / Math.max(Number(v.amount || 0), 0.01),
            )}{" "}
            {message("currency")}
          </p>
        </div>
      )}
      {form.fields
        .filter((f) => (!f.when || v[f.when[0]] === f.when[1]) && !(v.expenseKind === "owner_charge" && ["frequency","allocationScope","startMonth"].includes(f.name)))
        .map((f) => f.type === "billingStart" ? (v.status === "private" ? null :
          <BillingStartQuestion key={f.name} state={state} values={v} today={today()}
            locked={form.values.accountVersion ? businessDay(form.values.accountAnchor || form.values.dueDate).slice(0, 7) : undefined}
            update={(patch) => set((p) => ({ ...p, ...patch }))} />) : (
          <label className="field" key={f.name}>
            <span>
              {f.label}
              {f.required && <b> *</b>}
              {f.info && <InfoTip field={f.label} text={f.info} />}
            </span>
            {f.options ? (
              <select
                required={f.required}
                value={v[f.name] ?? f.options[0]?.[0] ?? ""}
                onChange={(e) => update(f.name, e.target.value)}
              >
                {f.options.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            ) : f.type === "month" ? (
              <MonthSelect label={f.label} required={f.required} clearable={!f.required} value={v[f.name] ?? ""} onChange={month => update(f.name, month)} />
            ) : f.type === "textarea" ? (
              <textarea
                required={f.required}
                maxLength={500}
                value={v[f.name] ?? ""}
                onChange={(e) => update(f.name, e.target.value)}
              />
            ) : f.type === "number" ? (
              <DecimalInput required={f.required} min={f.min} max={f.max} step={f.step ?? 0.01}
                value={v[f.name] ?? ""} onChange={(e) => update(f.name, e.target.value)} />
            ) : (
              <input
                type={f.type || "text"}
                required={f.required}
                min={f.min}
                max={f.max}
                maxLength={f.type === "text" || !f.type ? 500 : undefined}
                value={v[f.name] ?? ""}
                onChange={(e) => update(f.name, e.target.value)}
              />
            )}
            {f.hint && <small className="field-hint">{f.hint}</small>}
          </label>
        ))}
      {form.feeding && [false,true].map(supply=>{
        const isSupply=(plan:Row)=>state.mealTypes.find(m=>m.id===plan.mealTypeId)?.itemKind==="supply";
        const all:Row[]=v.feeding || [];
        return <FeedingEditor key={String(supply)} supply={supply} plans={all.filter(f=>isSupply(f)===supply)} meals={state.mealTypes.filter(m=>(m.itemKind==="supply")===supply)} month={today().slice(0,7)} onChange={plans=>update("feeding",[...all.filter(f=>isSupply(f)!==supply),...plans])}/>;
      })}
      {form.horses && v.allocationScope === "selected" && (
        <fieldset>
          <legend>{message("linkExpenseToHorses")}</legend>
          {state.horses
            .filter(
              (h) =>
                h.status !== "archived" &&
                (v.chargedTo !== "owner" || h.status !== "private"),
            )
            .map((h) => (
              <label className="check-field" key={h.id}>
                <input
                  type="checkbox"
                  checked={(v.horseIds || []).includes(h.id)}
                  onChange={(e) =>
                    update(
                      "horseIds",
                      e.target.checked
                        ? [...(v.horseIds || []), h.id]
                        : (v.horseIds || []).filter(
                            (id: string) => id !== h.id,
                          ),
                    )
                  }
                />
                <bdi dir="auto">{h.name}</bdi> — <bdi dir="auto">{h.ownerName}</bdi>
              </label>
            ))}
        </fieldset>
      )}
      <button
        className="button gold"
        type="submit"
        disabled={busy || photoBusy}
      >
        {busy ? message("saving") : message("saveAndContinue")}
      </button>
    </form>
  );
}
