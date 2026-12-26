import { horseCardFigures, accountToDateText } from "./account-labels";
import { TransferredHorses } from "./transferred-horses";
import { LegalLinks } from "./legal-pages";
import { Unit, unitInText } from "./display-unit";
// إسطبلي (الجولة ٢٥): أسماء الحالات والتكرار من record-labels.ts، ومنها يقرأ التصدير أيضًا.
import { t as message } from "./i18n";
import { EXIT_REASON_TEXT, statusLabels, expenseFrequencies } from "./record-labels";
import { LanguageChoice } from "./i18n/language-choice";
import { ConstructionBanner } from "./construction-banner";
import { direction, language } from "./i18n";
import { homeTab, isMainTab, RoleNavigation, HorseIcon } from "./role-navigation";
import { DecimalInput } from "./decimal-input";
import { MonthSelect } from "./month-select";
import { displayUpcoming } from "./format";
import { originalDateText, savedName } from "./item-names";
import { TRANSFERRED_ACCOUNT } from "../functions/src/owner-transfer";
import { BRAND, brandAccentStyle } from "./brand";
import { ArrivalNotice, ReportDialog as Modal, TopLayerStatus } from "./report-dialog";
// إسطبلي (الجولة ٣٢، المسار F2): قواعد خالصة للنماذج والطلبات والإخفاء (تُختبر مباشرة).
import { errorAfterWindowChange, formDirty, singleChoice, expenseKindPatch, expenseOwnerField, expensePreviousOwners as previousOwnersOf, horseExpenseFields, horseExpenseOwners, expenseOwners, expenseSplitProblem, horseExpenseValues, horseExpensePayload, ownerPaidDirect, actionDoneText, requestsCount, requestsPageEmpty, agentOwnerName, stableOwnedHorse, screenError, showsActivityLog, sameNamedHorse, sameNamedOwner, sameOwnerText, stockPurchaseChosen, stockPurchaseHint, monthRange, monthInRange, boardsWithoutFee, setupBeforeHorse, shownAge, type RuleField } from "./app-rules";
import { correctedPurchaseStock } from "../functions/src/purchase-correction";
import { UnpricedUse } from "./unpriced-use-ui";
import { unpricedUse, type UnpricedItem } from "../functions/src/unpriced-use";
import { canDeleteMealType, canRemoveMember, memberTypeLocked, MEMBER_TYPE_HAS_HORSES } from "../functions/src/visibility-guards";
import { HorseNetReport } from './horse-net-report';
import { MonthlyReports } from './monthly-dashboard';
import { HomeFinance, CollectionHistory, IncomeStatement, MonthResult } from './home-finance';
import { accountingStart } from '../functions/src/accounting-boundary';
import { batchStockValue } from '../functions/src/feed-valuation';
import './clear-light.css';
import './theme.css';
import './theme-dark.generated.css';
import './brand.css';
import { applyTheme, readThemePreference, resolveTheme, saveThemePreference, systemPrefersDark, watchSystemTheme, type ThemePreference } from './theme';
import { TERMS } from "./terms";
import { NotificationsPanel,useStaffNotifications } from "./notifications";
import { activeHorsesText, countPhrase, displayPhone, displayAmount, displayNumber, displayQuantity, displayPrice, displayDate, displayMonth, displayDateTime, displayIdentifier, displayMonthName } from "./format";
import { prepaidExit } from "../functions/src/prepaid-exit";
import { OwnerHorsePhoto } from "./owner-horse-photo";
import { DarkHeader } from "./dark-header";
import { Amount, CalendarIcon, Currency, InboxIcon, PeopleIcon, SackIcon, Stitch, bigSize } from "./look-sarj";
import { EXIT_REASONS, earliestDue } from "../functions/src/domain";
import { staffMonthsToLoad, unpaidExpenses } from "../functions/src/unpaid-expenses";
import { ownerOnDate } from "../functions/src/owner-transfer";
import { FeedingEditor, FeedingFormError, FeedingPlanSummary, feedingFormError } from "./feeding-editor";
import { horsePresentOn, feedingSkipped, feedingAtDate, feedingOnDate, feedingMeasure, feedingUnitPrice, expenseFeedMeal, feedAvailable, shownFeedItem } from "../functions/src/feeding";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, ReactNode } from "react";
import { inventoryNeeds } from "../functions/src/inventory-needs";
import { StockOverview } from "./stock-overview";
import { InventoryDashboard, InventoryItemNeeds, InventoryRunwayPanel } from "./inventory-dashboard";
import { inventoryRunway } from "../functions/src/inventory-runway";
import { operationalFollowUp, requestsToReview } from "../functions/src/follow-up";
import { AccountReview, CashForecast, TodayActions, UnpaidExpenses, UnpaidLink } from "./follow-up-ui";
import {
  Link2,
  LayoutDashboard,
  Package,
  Wallet,
  Receipt,
  Users,
  Plus,
  ArrowUpLeft,
  ArrowRight,
  Bell,
  Search,
  X,
  CheckCircle2,
  ChevronLeft,
  LogOut,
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
  type CommandResult,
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
  loadStaffMonth,
  recheckStaffMonths,
  biometricLogin,
  forgetDeviceLogin,
  biometricLoginEnabled,
  setBiometricLogin,
  simulateSessionExpiry,
  type StableSession,
} from "./service";
import { BiometricLoginOption, BiometricSettingCard, RenewSessionPanel, useBiometricStatus } from "./session-renew-ui";
import { SignInPanel, VerifyEmailScreen } from "./sign-in-ui";
import { dropStaleOptions, horseListEmpty, languageSwitching, membershipRoleLabel, ownerLinkOptions, saveLanguageResume, stockItemNeedsPurchase, stockItemToBuy, takeLanguageResume } from "./stable-fields";
import { offerBiometricLogin } from "./session-renewal";
import { biometricPlatform } from "./session-renew-native";
import { StableGate } from "./stable-gate";
// إسطبلي (المرحلة ٣): طبقات ما قبل الدخول — الترحيب، دليل الإسطبلات، الدعوات، الصفحة العامة، لوحة المشرف.
import { alertTextFor } from "../functions/src/alerts";
import { pushDestination, showsForegroundPush } from "./push-navigation";
import { androidPush, clearTray, finishDetach, pendingPush, consumePush, openPush, trayTopics, watchPushOpen, watchPushReceived } from "./native-push";
import { guardPublicLeave, useRoute, navigate, routeDepth, startIntent, afterEnter } from "./router";
import { afterWindows, closeTopWindow, countsAsTyped, keepWindow, openWindowCount, pageTyped, watchWindows, windowsSaved } from "./open-windows";
import { browserBack, type BackApp } from "./browser-back";
import { backStep, pageBackStep, type UnderDirectory } from "./back-step";
import { appLinkPath, openInvite } from "./app-link";
import { parseRoute, shareOrigin } from "./layer-links";
import { holdsScreen, savesTo } from "./session-hold";
import { commandFailure, OFFLINE_TEXT } from "./error-text";
import { errorOrigin, leftOrigin, originGone } from "./error-origin";
import { LayerRoutes, ReportSheet } from "./layers-ui";
import { StableButton } from "./stable-button";
import { Landing } from "./landing";
import { LandingWide } from "./landing-wide";
import { BrandHomeLink, DesktopViewReturn, SiteBar, SiteFooter } from "./public-site";
import { useSiteView } from "./wide-web";
import { PlatformAdmin, usePlatformKnown } from "./platform-ui";
import { InvitesPanel, PagePanel, SampleDataControl, StableLogoControl } from "./stable-admin-ui";
import { MemberControls, type ControlsSource } from "./member-controls";
import { AllowContext } from "./member-allow";
import { readsOf, readsStaffLedger } from "./member-scope";
import { pageControl, pageInstead } from "./member-controls-view";
import { memberSwitches, can as switchAllows, switchCell, switchGroup, type SwitchKey } from "../functions/src/switches";
import { saveStableControls, stableControls } from "./layer-service";
// ثابت خارج المكوّن: مصدر جديد كل رسم يعيد التحميل بلا توقف.
const stableControlsSource: ControlsSource = { load: () => stableControls(), save: saveStableControls };
import { TermsEditor } from "./terms-ui";
import { leaveStable, stableCard, type StableCard } from "./layer-service";
import { FeeFromQuestion, feeFromValue, termsChanged } from "./fee-from";
import { newOwnerAsk, newOwnerFields, newOwnerData, withNewOwner } from "./new-owner";
import { OwnerChoice } from "./owner-choice";
import { scheduledFee } from "../functions/src/fee-change";
import { boardingTerms, billingStartDay, earliestExit } from "../functions/src/boarding";
import { BillingStartQuestion, InfoTip, PrivateConversionNotice, OwnerTransferQuestion, ownerTransferPendingNotice, horseOwnerLock, horseOwnerOptions, ownerChangeWarning, billingStartDate, defaultBillingMonth, followArrival, savedHorseBilling, horseFormPayload } from "./billing-start";
import { stableSetup, defaultHorseTiming } from "../functions/src/stable-setup";
import { StableSetupForm } from "./stable-setup";
import { CareLog } from "./care-log";
import { lateEntry, LateEntryNotice } from "./late-entry";
import { activeHorseFilter, horseFilterChips, horseListFigures, matchesHorseFilter } from "./horse-filters";
import { countText, listedRequests, newestFirst, openRequests } from "./list-order";
import { stockMovement, stockMovements } from "./stock-log";
import { activityDetailText, activityLabel } from "./action-labels";
import { ProductTour } from "./tour";
import { tourSteps, tourAudience, needsTour, markTourSeen, tourWaits, TOUR_VERSION, GUEST, type TourStep } from "./tour-steps";
import { HorseAccount, HorseCardAccountActions, LeaveAsk, ReceiptDetails, canRecordPayment, statementExportOwner, statementHorses } from "./account-ui";
import { FeedbackLauncher, FeedbackPanel } from "./feedback";
import { HelpPanel } from "./help";
import { paymentTiming, hasReceipts, ownerViews } from "../functions/src/accounts";
import { monthReceipts, ownerReceiptSummary } from "../functions/src/receipt-cash";
import { monthPurchases } from "../functions/src/purchase-correction";
import { returnedByExit } from "../functions/src/feeding-stock";
import { FINANCE } from "./i18n/finance";
import { isPrivateHorse } from "../functions/src/services";
import { collectionStatements, transferredStatements, horseStatement, ownerOutstanding, withMonthBalance } from "./owner-statement";
import { DateInput } from "./date-input";
import { OwnerHorseCards, OwnerNoHorses, OwnerToday, OwnerDueCard, CollectionCard, ownerWithoutHorses } from "./owner-collection";
import { financialSummary, monthEnd } from "../functions/src/finance";
import { emptyState, offerVersion, expenseCancelProblem, expenseHasReceipt, expenseHasSavedMonth, expenseStartLocked, ownerBilledExpense } from "../functions/src/domain";
import { afterClosing, inClosedMonth } from "../functions/src/periods";
import { STABLE_DETAIL_FIELDS, STAFF_OWN_TODAY, monthLockedForStaff, staffOwnerBilledProblem, staffPurchaseProblem } from "../functions/src/staff-rules";
import { horseFormRevision } from "../functions/src/horse-revision";
import { expenseIsShared, isFeedPurchase, coveredFeedPlan } from "../functions/src/estimates";
import { expenseInMonth } from "./expense-visibility";
import { exportExcel, exportPdf, exportStatement,exportSavedExcel } from "./export";
import { UpdateButton,useAppUpdate } from "./updates";
import {
  HorseFinancialPanel,
  HorsePhoto,
  FeedCostDetails,
  horseNetText,
  monthReportOpen,
} from "./finance-ui";
import {
  horseFinance,
  expensePaid,
  expensePlan,
  isSupplierBill,
  supplierBill,
  supplierDues,
  supplierPaid,
} from "../functions/src/finance";
import { prepareHorsePhoto } from "./horse-photo";
import { businessDay, purchasePeriod } from "../functions/src/dates";
import type { AuthPhase } from "./auth-recovery";
import { StartupScreen } from "./startup-screen";
import { startupProgress } from "./startup-progress";
import type { StartupDataProgress } from "./startup-data";
import { listedItem, similarItems } from "../functions/src/inventory";
import { canPreview, previewState, PreviewSwitcher, PreviewBanner, PREVIEW_BLOCKED, type PreviewTarget } from "./user-preview"; // مؤقت: تبديل المستخدم
import "./user-preview.css"; // مؤقت: تبديل المستخدم
import "./wide.css"; // إسطبلي: نسخة المتصفح العريضة، كل قواعدها مشروطة بـ html.wide-web وعرض ١٠٢٤ فأكثر.
import "./site-mobile.css"; // إسطبلي: موقع الجوال قبل الدخول، كل قواعده مشروطة بـ html.mobile-site وعرض أقل من ١٠٢٤.
import "./look-sarj.css"; // إسطبلي (T-141): شكل «سرج»، آخر ملف فيغلب.
import { StoppedBookingNotices } from "./booking-stop";
import { whatsappShareUrl, arrearsMessage } from "./whatsapp-messages";
// إسطبلي (الجولة ٣٢، C-02): شريحة «خدمات تنتظر التأكيد» تعدّ كل موعد معلّق حتى اليوم، لا اليوم وحده.
import {exitSessionsHint, pendingServicesThrough, returnSessionsHint} from "./service-day";
import { openedOwners, ownerCheck, seenOwnership, type OpenedOwners } from "./ownership-pin";
import { describeServerMessage, renderServerMessage } from "../functions/src/server-messages";
import { OwnerConfirm, saveOnOwner } from "./owner-confirm";
import { savedFrom, savedFromError, SavedRecord, similarAsk, type SavedCommand } from "./saved-record";
import { AddServiceRequest,ServiceRequestCard,WithdrawRequest } from "./service-requests";
import { boardingRequestStatus, offeredFee } from "./request-status";
import { boardingOfferMonth } from "./offer-month";
import { AcceptOffer } from "./accept-offer";
import { returnedText } from "./service-times";
import { TimingChangePanel, TimingRequestCard } from "./timing-change";
import { PendingBookings, ServiceCatalogue, ServicesPage, BookingFlow, MyBookings, VisitorOwnAccount, HorseServicesPanel, RegistrationRequestForm, RequestReviewForm, RequestServicesSummary, requestServicesText, boardingTypePatch, boardingDefaultPrice, type Act, type Ask } from "./services-ui";
import { monthState, presentDays, withStaffMonths } from "../functions/src/month-state";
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
  /** أقل قيمة وأكبرها: رقم، أو تاريخ (YYYY-MM-DD) لحقل التاريخ. */
  min?: number | string;
  max?: number | string;
  step?: number | "any";
  when?: [string, string];
  /** يُخفى الحقل عند هذه القيمة. */
  unless?: [string, string];
  /** إسطبلي (الجولة ٢٦): سطر توضيح ثابت تحت الحقل. */
  hint?: string;
  /** إسطبلي (الجولة ٢٦): نص ⓘ بجانب اسم الحقل. */
  info?: string;
  /** إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١): حقل خيارات يُعرض للقراءة (القيمة المختارة نصًا)، وسببه في hint. */
  readOnly?: boolean;
  /** إسطبلي (الجولة ٣٢، N-05): سبب عرض الحقل للقراءة من الحالة الحية ("" = قابل للتعديل)؛ يُحسب عند كل عرض. */
  lock?: (state: State) => string;
  /** إسطبلي (الجولة ٣٢، A-18): سطر تحت الحقل يتبع القيم الحالية، وإخفاء الحقل حسب القيم (RuleField في app-rules.ts). */
  hintFor?: RuleField["hintFor"];
  hidden?: RuleField["hidden"];
  /** إسطبلي (الجولة ٣٣، ربط الوكيل): خيارات تتبع القيم الحالية (تحل محل options عند العرض). */
  optionsFor?: (v: Record<string, any>) => [string, string][];
  /** إسطبلي (الجولة ٣٣): سؤال بخيارين أو ثلاثة يُعرض أزرار اختيار (radio) بدل القائمة المنسدلة؛ القيم نفسها. */
  choice?: boolean;
  /** إسطبلي (D-139): من خياراته سجل جديد تُكتب بياناته في النموذج نفسه (OwnerChoice). */
  newOption?: string;
};
type FormSent = { requestId: string; ownership: Record<string, number> };
type Form = {
  title: string;
  fields: Field[];
  values: Record<string, any>;
  /** `sent`: ما يُرسل مع كل أمر من النموذج: معرّفه الثابت طوال فتحه، وأرقام ملكية خيله كما فُتح عليها أو أُكّدت (`owners`). */
  submit: (d: Record<string, any>, sent: FormSent) => Promise<unknown>;
  /** إسطبلي (T-157): معرّف العملية، يضعه setForm مع الفتح. */
  requestId?: string;
  /** إسطبلي (T-157، D-148 بند 5): نموذج يبقى مكتوبه بعد نقل خيله: لا يُحفظ إلا بعد تأكيد اسم من يُسجَّل عليه. */
  owners?: { opened: OpenedOwners; on: (s: State, v: Record<string, any>) => { ids: string[]; holder: string } | null };
  /** سبب يمنع الحفظ بهذه القيم من الحالة الحية ("" = لا مانع)، يظهر فوق الزر. */
  problem?: (s: State, v: Record<string, any>) => string;
  /** معرّف المالك الذي يُسجَّل من نموذج الخيل، وهو قيمة «تسجيل مالك جديد». */
  newOwnerId?: string;
  feeding?: boolean;
  horses?: boolean;
  horsePhoto?: boolean;
  inventoryItem?: string;
  inventoryDefinition?: boolean;
  openInventoryPurchases?: () => void;
  inventoryReconciliation?: string;
  note?: string;
  /** إسطبلي (A-37): تفصيل الملاحظة تحت ⓘ. */
  noteInfo?: string;
  /** إسطبلي (E-24): رسالة النجاح لهذا النموذج بدل «تم الحفظ بنجاح». */
  done?: string;
  /** إسطبلي (الجولة الخامسة، البند 23): الحفظ غير متاح بهذه القيم (والسبب ظاهر في حقله). */
  blocked?: (v: Record<string, any>) => boolean;
  /** إسطبلي (D-131): سؤال قبل الحفظ بهذه القيم («» = بلا سؤال)، يتجاوزه «نعم، احفظ». */
  ask?: (v: Record<string, any>, requestId: string) => string;
  /** إسطبلي: جزء إضافي فوق حقول النموذج (شعار الإسطبل في «بيانات الإسطبل»). */
  extra?: ReactNode;
  /** إسطبلي (الجولة ٣٣، V-08): جزء إضافي تحت حقول النموذج وقبل زر الحفظ. */
  extraBelow?: ReactNode;
  /** إسطبلي (T-109، D-112): تاريخ يُحتسب في الشهر المفتوح إن كان شهره مقفلًا: التاريخ المكتوب، أو "" (لا يُسأل عنه). و`free` بلا مبلغ. */
  lateEntry?: { role?: string; day: (v: Record<string, any>) => unknown; free?: (v: Record<string, any>) => boolean; reopen?: Act };
  /** إسطبلي (الجولة ٣١، م٩): «رصيد سابق» للقراءة فقط (الموظف). */
  openingReadOnly?: boolean;
  /** إسطبلي (الجولة ٣٢، N-02): صفة من يحفظ نموذج الخيل، لتنبيه انتقال الكشف عند تغيير المالك. */
  ownerChangeRole?: string;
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
    submit: async (data, { requestId }) => {
      await execute({ action: "expense.start", id: expense.id, requestId, data });
      // إسطبلي: قد يسبق تأكيد الحفظ وصول التعديل إلى الشاشة. انتظر سجل التاريخ التالي قبل فتح النموذج مجددًا.
      setSavedRevision(revision);
    },
  })}>{message("changeAccrualStart")}</Button>;
}
// إسطبلي (الجولة ٣٠): زر «عرض نسخة الجوال» العائم فوق كل الشاشات ما دامت «نسخة الحاسب» مختارة في متصفح الجوال (src/public-site.tsx).
// إسطبلي (الجولة ٣٣، ج-03): الصفحة التي كانت مفتوحة قبل إعادة التحميل بتغيير اللغة (تُقرأ مرة واحدة عند تحميل التطبيق).
const languageResumeAtLoad = takeLanguageResume();
/** نص كل شريحة في فلتر الخيل (T-148). */
const HORSE_FILTER_TEXT = { all: "horseFilterAll", debt: "horseFilterDebt", late: "horseFilterLate", settled: "horseFilterSettled", loss: "costsExceedIncome", incomplete: "missingCostData" } as const;
export default function App() {
  return <><AppScreens /><DesktopViewReturn /></>;
}
function AppScreens() {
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
    // إسطبلي (الجولة ٢٩، D65): سبب عدم إضافة مصروف لشهر مقفل يظهر عند ضغط «+» (كان الزر باهتًا بلا رسالة).
    [expenseLockShown, setExpenseLockShown] = useState(""),
    [form, showForm] = useState<Form | null>(null),
    [detail, setDetail] = useState<{
      title: string;
      content?: ReactNode;
      /** إسطبلي (العطل 65): نموذج طلب الإيواء يُرسم من البيانات الحية: `content` يُجمَّد لحظة الفتح، فمن جاء من صفحة الإسطبل فُتح له النموذج قبل وصول
       *  إعداد «موعد الاستحقاق» وبقي بلا سؤاله، والخادم يرفض. */
      boardingRequest?: { waitlist: boolean };
      /** إسطبلي (T-148): «جهّز إسطبلك» يُرسم من البيانات الحية (القائمة تتحدث بعد كل خدمة تُضاف). before: قبل أول خيل. */
      stableSetup?: { before: boolean };
      /** أُغلقت بلا اختيار (سؤال «تجاهل ما كتبته؟»): كأنه «متابعة الكتابة». */
      onClose?: () => void;
      horseId?: string;
      /** إسطبلي (T-157): أمر كان محفوظًا، أو رُفض تعديله: السجل المكتوب يُرسم من البيانات الحية. */
      saved?: SavedCommand;
      /** إسطبلي (E-28): بطاقة الخيل التي فُتح منها التأكيد: إغلاقه يعيدها. */
      back?: { title: string; horseId?: string };
    } | null>(null),
    [toast, setToast] = useState(""),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [search, setSearch] = useState(""),
    [archived, setArchived] = useState(false),
    [horseFilter, setHorseFilter] = useState("all"),
    [horseOwner, setHorseOwner] = useState("all"),
    [chosenMonth, setMonth] = useState(today().slice(0, 7)),
    // إسطبلي (الجولة ٢٨): الاختيار في «المظهر» (حسب الجوال/فاتح/داكن) ووضع الجوال الحالي؛ المرسوم ناتج عنهما.
    [themePreference, setThemePreference] = useState<ThemePreference>(readThemePreference),
    [systemDark, setSystemDark] = useState(systemPrefersDark),
    [incomeTab, setIncomeTab] = useState("pending"),
    [accountHorseId, setAccountHorseId] = useState<string | null>(null),
    // إسطبلي (الجولة ٣٢، A-01 وB-27): الكشف يُفتح على الكشف أو على نموذج الدفعة، وفي نموذج الدفعة مدخلات لم تُحفظ، وسؤال الترك
    // ("" للإغلاق، أو معرّف خيل اختاره المنتقي).
    /** مالك سابق فُتح كشفه من صفه (وإلا مالك الخيل الحالي). */
    [accountOwner, setAccountOwner] = useState<string | undefined>(undefined),
    [accountView, setAccountView] = useState<"statement" | "pay">("statement"),
    [savedReceipt, setSavedReceipt] = useState<string | null>(null),
    [savedPayment, setSavedPayment] = useState<SavedCommand | undefined>(undefined),
    [accountDirty, setAccountDirty] = useState(false),
    [accountLeave, setAccountLeave] = useState<string | null>(null),
    // إسطبلي (الجولة ٣٢، B-27، الصف 102): في النموذج المفتوح مدخلات لم تُحفظ، وسؤال «تجاهل ما كتبته؟» قبل إغلاقه.
    [formIsDirty, setFormIsDirty] = useState(false),
    [formLeave, setFormLeave] = useState(false),
    // إسطبلي (الجولة ٣٢، B-51): «مستحقات الملاك المتأخرة» في الرئيسية يفتح المستحقات المتأخرة وحدها.
    [lateOnly, setLateOnly] = useState(false),
    // إسطبلي (D-139): «رواتب ومصروفات لم تُسدَّد» في الرئيسية يفتح ما لم يُسدَّد وحده، من كل الأشهر. أي تنقل يعيد المصروفات بشهرها.
    [unpaidOnly, setUnpaidOnly] = useState(false),
    [releaseOpen, setReleaseOpen] = useState(false),
    [loginOpen, setLoginOpen] = useState(false),
    // إسطبلي (الجولة ٣٣، D-02): نافذة الدخول من أزرار «سجّل إسطبلك» تُفتح على «إنشاء حساب جديد».
    [loginRegister, setLoginRegister] = useState(false),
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
    [cardReady, setCardReady] = useState(false),
    [stockItem, setStockItem] = useState(""),
    [cardVersion, setCardVersion] = useState(0),
    [reportOpen, setReportOpen] = useState(false);
  const theme = resolveTheme(themePreference, systemDark);
  // إسطبلي (الجولة ٢٨): «حسب الجوال» يتبع تغيّر وضع الجوال وهو مفتوح، ويُرسم المظهر الناتج (ولون الشريط) عند كل تغيّر.
  useEffect(() => watchSystemTheme(setSystemDark), []);
  useEffect(() => { applyTheme(theme); }, [theme]);
  // إسطبلي: حساب لم يؤكَّد بريده لا يُسأل عنه الخادم (ولا عن كونه مشرفاً) قبل التأكيد.
  const [platformAttempt, setPlatformAttempt] = useState(0);
  const platformAccess = usePlatformKnown(authPhase === "unverified" ? undefined : stables.uid, platformAttempt);
  const route = useRoute();
  const isPlatformAdmin = platformAccess === true;
  // إسطبلي (الجولة ٣٣، ج-03): بعد تغيير اللغة يبقى مشرف المنصة في إسطبله إن كان فيه (لا يُنقل إلى «إدارة المنصة»).
  const [stableViewUid, setStableViewUid] = useState(() => languageResumeAtLoad?.stableViewUid || "");
  // إسطبلي: يختفي المعرّف مؤقتًا عند فتح قائمة الإسطبلات إلى أن يكتمل التحقق من الحساب.
  useEffect(() => { if (authPhase === "signed-out") setStableViewUid(""); }, [authPhase]);
  const platformHome = isPlatformAdmin && route.name === "home" && stableViewUid !== stables.uid;
  useEffect(() => { if (platformHome) navigate("/platform", true); }, [platformHome]);
  useEffect(() => {
    let alive = true;
    setCard(null); setCardReady(false);
    if (stables.current && rawActor)
      void stableCard(stables.current).then((next) => { if (alive) setCard(next); }).catch(() => {}).finally(() => { if (alive) setCardReady(true); });
    return () => { alive = false; };
  }, [stables.current, rawActor?.uid, cardVersion]);
  // مؤقت: تبديل المستخدم — the manager sees an owner's or visitor's portal; writes are refused locally.
  const previewing = preview && rawActor && canPreview(rawActor, isPlatformAdmin) ? previewState(rawState, rawActor, preview) : null;
  const s = previewing ? previewing.state : rawState,
    a = previewing ? previewing.actor : rawActor;
  // إسطبلي (B-30): الشهر المختار في مدى الصفحة المفتوحة.
  const months = monthRange(tab, s, inventoryDay), month = monthInRange(chosenMonth, months);
  // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٥): حالة الإسطبل الحية لإرسال النموذج (المعاينة = الحفظ، الحكم م١٥)؛ دالة الإرسال تُنشأ عند فتح النموذج.
  const liveState = useRef(s);
  liveState.current = s;
  // إسطبلي (العطل 30): الشاشة المعروضة قد تسبق اكتمال آخر البيانات (holdsScreen): الحفظ ينتظر اكتمالها ثم يُرسل مرة واحدة، وبلا اتصال لا يُرسل.
  const holding = useRef(false), whenSettled = useRef<(() => void)[]>([]);
  const settled = async () => {
    if (!navigator.onLine) throw new Error(OFFLINE_TEXT);
    if (!holding.current) return;
    const who = shownReady.current?.who;
    await new Promise<void>((resolve) => { whenSettled.current.push(resolve); setTimeout(resolve, 8000); });
    // انتهى الانتظار بخروج الحساب أو بفتح إسطبل آخر: الأمر كُتب للأول، فلا يُرسل للثاني.
    if (!savesTo(who, shownReady.current?.who)) throw new Error(message("waitUntilYourAccountDetailsFinishUpdating"));
  };
  /** إسطبلي (س-44، D-133): انقطاع أثناء الحفظ أو قبله: الرسالة تقول إن الاتصال مقطوع وإن الإرسال لم يتأكد. */
  // إسطبلي (D-142): ما يقوله الخادم عن أمر نجح ولم يُسجَّل به ما طُلب (`returned`) يحل محل رسالة النجاح.
  const outcome = useRef("");
  /** إسطبلي (T-157): ما قاله الخادم عن آخر أمر: كان محفوظًا، أو محفوظ بمحتوى آخر. `run` يعرض السجل بدل «تم». */
  const alreadySaved = useRef<SavedCommand | undefined>(undefined);
  const setForm = (next: Form | null) => showForm(next && { ...next, requestId: next.requestId || crypto.randomUUID() });
  const sent = async <T,>(send: () => Promise<T>) => {
    try {
      await settled();
      const result = await send();
      if ((result as CommandResult | undefined)?.returned) outcome.current = message("offerReturnedDone");
      return result;
    } catch (e) { throw commandFailure(e); }
  };
  const execute: typeof realExecute = previewing ? async () => { throw new Error(PREVIEW_BLOCKED); } : async (command) => {
    try { const result = await sent(() => realExecute(command)); alreadySaved.current = savedFrom(command.action, result); return result; }
    catch (e) { alreadySaved.current = savedFromError(command.action, e); throw e; }
  };
  const member: typeof realMember = previewing ? async () => { throw new Error(PREVIEW_BLOCKED); } : (...args) => sent(() => realMember(...args));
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
    if (tourWaits(afterEnter.get(stables.current), !!previewing)) return;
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
    prevUid = useRef<string | null>(null),
    syncIssue = useRef("");
  const shownReady = useRef<{ who: string; actor: Actor } | null>(null);
  // إسطبلي (العطل 30): الشاشة محفوظة على آخر بيانات مكتملة؛ الشريط يظهر إن طالت (كل حفظ يمر بلحظة منها).
  const [held, setHeld] = useState(false), [heldLong, setHeldLong] = useState(false);
  useEffect(() => {
    if (!held) { setHeldLong(false); return; }
    const timer = setTimeout(() => setHeldLong(true), 1500);
    return () => clearTimeout(timer);
  }, [held]);
  const showSyncIssue = (issue: string) => {
    const before = syncIssue.current;
    syncIssue.current = issue;
    if (before !== issue) setError((shown) => screenError(shown, before, issue));
  };
  // بعد تجديد جلسة منتهية بالحساب نفسه يعود صاحبه إلى القسم الذي كان فيه.
  const tabRef = useRef(tab), resumeTab = useRef<{ who: string; tab: string } | null>(null);
  tabRef.current = tab;
  // إسطبلي (الجولة ٣٣، ج-03): تغيير اللغة يعيد التحميل؛ تُحفظ الصفحة المفتوحة (والبقاء في الإسطبل) ويعود إليها الحساب نفسه في الإسطبل نفسه.
  const languageResume = useRef(languageResumeAtLoad);
  const stableViewRef = useRef(stableViewUid);
  stableViewRef.current = stableViewUid;
  useEffect(() => {
    const keepPage = () => {
      if (prevUid.current && languageSwitching(language)) saveLanguageResume({ who: prevUid.current, tab: tabRef.current, stableViewUid: stableViewRef.current, href: location.href });
    };
    window.addEventListener("pagehide", keepPage);
    return () => window.removeEventListener("pagehide", keepPage);
  }, []);
  useEffect(
    () =>
      connect((state, actor, e, phase, progress, stableSession) => {
        const account = actor ? `${actor.uid}|${stableSession?.current || ""}` : null;
        setAuthIssue(e || "");
        // إسطبلي (العطل 30): انقطاع قصير: تبقى آخر شاشة مكتملة بنماذجها حتى تصل البيانات، بدل شاشة الفتح.
        holding.current = holdsScreen(shownReady.current, { who: account, actor, recovering: stableSession?.recovering });
        setHeld(holding.current);
        if (holding.current) {
          if (actor && stableSession) setStables(stableSession);
          showSyncIssue(e || "");
          return;
        }
        whenSettled.current.splice(0).forEach((resume) => resume());
        shownReady.current = actor && account && actor.dataReady !== false ? { who: account, actor: { ...actor } } : null;
        setState(state);
        // نسخة: الخدمة تغيّر حال الحساب نفسه (dataReady) عند كل انقطاع، والمعروض لا يتغيّر معها.
        setActor(actor && { ...actor });
        setAuthPhase(phase || (actor ? "ready" : "signed-out"));
        if (progress) setStartupData(progress);
        if (stableSession) setStables(stableSession);
        // بعد الدخول تظهر بوابة الإسطبل؛ نافذة الدخول لا تبقى مفتوحة خلفها (كي لا تعود بعد الخروج من البوابة).
        if (phase === "choosing" || phase === "unverified") setLoginOpen(false);
        // إسطبلي (العطل 10): الخطأ يظهر بحدوثه مرة (لا يعود بعد إغلاقه مع كل تحديث)، ويزول وحده حين تتحدث البيانات.
        showSyncIssue(e || "");
        // تبديل الحساب أو الإسطبل يعيد الشاشة لبدايتها: لا نموذج ولا تفاصيل من الإسطبل السابق.
        const who = account;
        if (who !== prevUid.current) {
          const lang = languageResume.current;
          const resumed = who && resumeTab.current?.who === who ? resumeTab.current.tab : who && lang?.who === who ? lang.tab : "";
          if (who?.split("|")[1]) languageResume.current = null;
          resumeTab.current = !who && prevUid.current && stableSession?.deviceLogin?.expired ? { who: prevUid.current, tab: tabRef.current } : null;
          setPreview(null); // مؤقت: تبديل المستخدم
          setTab(resumed || (actor?.role === "visitor" ? "services" : "dashboard"));
          setForm(null);
          setDetail(null);
          setSearch("");
          // إسطبلي: مرشحات القوائم من الإسطبل السابق لا تنتقل (كانت قائمة الخيل تبدو فارغة).
          setStockItem(""); setHorseOwner("all"); setHorseFilter("all"); setArchived(false);
          setMonth(today().slice(0, 7)); setIncomeTab("pending"); setLateOnly(false);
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
  // إسطبلي (العطل 60): زر رجوع أندرويد خطوة واحدة: الجولة، ثم النافذة العليا (بأي شاشة كانت، وتسأل عن المكتوب، ولا تُغلق أثناء الحفظ)، ثم قائمة
  // الحساب، ثم الصفحة السابقة. ولا يصغّر التطبيق إلا من الشاشة الأولى (backStep).
  const lastStable = useRef<string | null>(null);
  useEffect(() => { if (stables.current && rawActor) lastStable.current = stables.current; else if (authPhase === "signed-out") lastStable.current = null; }, [stables.current, rawActor?.uid, authPhase]);
  const goBack = useRef(() => {});
  goBack.current = () => {
    if (tourOpen) { closeTour(); return; }
    if (closeTopWindow() !== "none") return;
    if (accountMenuOpen) { setAccountMenuOpen(false); return; }
    if (busy) return;
    leavePage(() => {
      const fromStable = !a && authPhase === "choosing" && stables.list.some((x) => x.id === lastStable.current);
      const step = backStep({ route: route.name, depth: routeDepth(), platformHome: isPlatformAdmin && stableViewUid !== stables.uid,
        innerPage: !!a && tab !== (a?.role === "visitor" ? "services" : "dashboard"), fromStable });
      if (step.to === "history") history.back();
      else if (step.to === "path") navigate(step.path, true);
      else if (step.to === "page") pageBack();
      else if (step.to === "stable") selectStable(lastStable.current);
      else void NativeApp.minimizeApp();
    });
  };
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const handle = NativeApp.addListener("backButton", () => goBack.current());
    return () => { void handle.then((h) => h.remove()); };
  }, []);
  // إسطبلي (E-34 وE-27): رجوع المتصفح: النافذة العليا (أي نافذة مسجّلة في open-windows)، ثم الصفحة السابقة (browser-back). App يُرسم مع كل نافذة تُفتح أو تُغلق.
  useSyncExternalStore(watchWindows, openWindowCount, openWindowCount);
  // قائمة الحساب تُغلق بزر Escape أينما كان التركيز، ويعود إلى زرها.
  useEffect(() => {
    if (!accountMenuOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setAccountMenuOpen(false);
      document.querySelector<HTMLElement>(".account-menu-toggle")?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [accountMenuOpen]);
  const closeTop = useRef<() => boolean>(() => false);
  closeTop.current = () => {
    if (tourOpen) { closeTour(); return true; }
    const top = closeTopWindow();
    if (top === "none") setAccountMenuOpen(false);
    return top !== "kept";
  };
  // إسطبلي (الجولة ٣٣، A-13 وE-20): بعد فشل حفظ النموذج يُمرَّر إلى رسالة الخطأ أعلى النافذة.
  const formErrorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (form && error) formErrorRef.current?.scrollIntoView({ block: "nearest" }); }, [error, form]);
  // إسطبلي (الجولة الخامسة، البند 16): قبل رسم النافذة الجديدة، فلا يظهر فيها خطأ السابقة ولو لحظة.
  useLayoutEffect(() => { setError((shown) => errorAfterWindowChange(shown, syncIssue.current)); }, [form, detail, accountHorseId, stockItem, tab]);
  // الخطأ داخل النافذة المفتوحة وحدها (كان فوقها كذلك فيغطي عنوانها و«رجوع»)؛ والشريط حين لا نافذة تعرضه.
  const errorInWindow = !!form || loginOpen || (!!detail && (!detail.horseId || s.horses.some((h) => h.id === detail.horseId))) ||
    (!!accountHorseId && s.horses.some((h) => h.id === accountHorseId));
  const windowErrorRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (error) windowErrorRef.current?.scrollIntoView({ block: "nearest" }); }, [error]);
  // إسطبلي (العطل 40): نماذج داخل الصفحة والنافذة: الخطأ يزول مع النموذج الذي خرج منه، أو حين يبدأ العمل في غيره.
  const errorFrom = useRef<ReturnType<typeof errorOrigin>>(null);
  useEffect(() => {
    if (!error) { errorFrom.current = null; return; }
    if (error === syncIssue.current || !errorFrom.current) return;
    const origin = errorFrom.current;
    const watch = new MutationObserver(() => { if (originGone(origin)) setError(""); });
    watch.observe(document.body, { childList: true, subtree: true });
    const moved = (event: Event) => {
      const target = event.target as Element | null;
      if (leftOrigin(origin, target, !!target?.closest?.("[role=alert]"))) setError("");
    };
    document.addEventListener("click", moved, true); document.addEventListener("focusin", moved);
    return () => { watch.disconnect(); document.removeEventListener("click", moved, true); document.removeEventListener("focusin", moved); };
  }, [error]);
  // إسطبلي (E-34 وE-27): سجل المتصفح يتبع الصفحة والنوافذ. التطبيق الأصلي له زره (goBack).
  const backApp = useRef<BackApp | null>(null);
  backApp.current = {
    scope: () => (a && parseRoute(location.pathname).name === "home" ? [a.uid, stables.current, a.role].join("|") : ""),
    page: () => tab,
    home: () => (a?.role === "visitor" ? "services" : "dashboard"),
    closeTop: () => closeTop.current(),
    // أثناء الحفظ تبقى الصفحة، ونموذج فيه كتابة لم تُحفظ يسأل أولًا.
    show: (page, kept) => (busy ? kept() : leavePage(() => { pageHistory.current.pop(); showPage(page); }, kept)),
  };
  const browserStep = useRef<ReturnType<typeof browserBack> | null>(null);
  if (!browserStep.current && !Capacitor.isNativePlatform() && typeof window !== "undefined")
    browserStep.current = browserBack(window.history, {
      scope: () => backApp.current!.scope(), page: () => backApp.current!.page(), home: () => backApp.current!.home(),
      closeTop: () => backApp.current!.closeTop(), show: (page, kept) => backApp.current!.show(page, kept),
    });
  useEffect(() => { browserStep.current?.note(); }, [tab, a?.uid, a?.role, stables.current, route.name]);
  useEffect(() => { browserStep.current?.sync(openWindowCount() + Number(tourOpen) + Number(accountMenuOpen)); });
  useEffect(() => {
    const onPop = (event: PopStateEvent) => browserStep.current?.pop(event.state);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  // الرجوع من نموذج في الصفحة إلى الدليل أو صفحة عامة يسأل عن المكتوب كالرجوع بين صفحات التطبيق.
  useEffect(() => { guardPublicLeave(Capacitor.isNativePlatform() ? null : { typed: () => pageTyped.dirty(), ask: (leave) => { browserStep.current?.note(); leavePage(leave); } }); });
  const stockNeeds = useMemo(() => inventoryNeeds(s, inventoryDay), [s, inventoryDay]);
  // إسطبلي (T-132 ب، A-05): شهر محفوظ يعرضه الموظف يُحسب من لقطته كمالك الإسطبل. كان يُحسب بتعريفات اليوم: كهرباء نوفمبر 1,000 وعند المالك 800.
  // إسطبلي (D-143): من يصله كشف التشغيل بلا رواتب: الموظف، ومن توقفت عنه من الإدارة «الرواتب وصافي الشهر والتقارير».
  const staffLedger = !!a && readsStaffLedger(a);
  const staffMonthNeeded = staffLedger && !!a?.dataReady &&
    ((s.closedMonths || []).includes(month) || month < inventoryDay.slice(0, 7) && (s.openMonths || []).includes(month));
  const staffMonthWaiting = staffMonthNeeded && !(s.staffMonths || []).some((p) => p.id === month);
  // وأشهر «مصروفات لم تُسدَّد» السابقة: مبلغ كل شهر من لقطته، واحدًا بعد الآخر.
  const unpaidMonths = useMemo(() => staffLedger && a?.dataReady ? staffMonthsToLoad(s, inventoryDay.slice(0, 7)) : [], [s, inventoryDay, staffLedger, a?.dataReady]);
  const [staffMonthErrors, setStaffMonthErrors] = useState<Record<string, string>>({});
  const staffMonthError = staffMonthErrors[month] || "", unpaidWaiting = unpaidMonths.length > 0, unpaidError = unpaidMonths.map((m) => staffMonthErrors[m]).find(Boolean) || "";
  const staffMonthNext = [...(staffMonthWaiting ? [month] : []), ...unpaidMonths].find((m) => !staffMonthErrors[m]);
  useEffect(() => { setStaffMonthErrors({}); recheckStaffMonths(); }, [month, tab]);
  useEffect(() => {
    if (staffMonthNext) loadStaffMonth(staffMonthNext).catch((e) => setStaffMonthErrors((x) => ({ ...x, [staffMonthNext]: errorText(e) })));
  }, [staffMonthNext, a?.uid, stables.current]);
  const ms = useMemo(() => withStaffMonths(s), [s]);
  const followUp = useMemo(() => a?.dataReady && staff(a) ? operationalFollowUp(s, inventoryDay, staffLedger ? "employee" : a.role) : undefined, [s, inventoryDay, a?.dataReady, a?.role, staffLedger]);
  // حتى تصل كل أشهره لا يظهر مجموع ولا عدد ناقص؛ وإن تعذّر شهر فما وصل يظهر بلا مجموع، ومعه «إعادة المحاولة».
  const unpaid = useMemo(() => a?.dataReady && staff(a) && (!unpaidWaiting || unpaidError) ? unpaidExpenses(s, inventoryDay.slice(0, 7)) : [], [s, inventoryDay, a?.dataReady, a?.role, unpaidWaiting, unpaidError]);
  const reportForecast = month === inventoryDay.slice(0, 7) ? followUp?.forecast : undefined;
  const stockRunway = useMemo(() => a?.dataReady && staff(a) ? inventoryRunway(s, inventoryDay) : undefined, [s, inventoryDay, a?.dataReady, a?.role]);
  const urgentStock = s.mealTypes.filter(item => listedItem(item) && (item.currentStock <= item.minThreshold ||
    stockRunway?.items.some(row => row.id === item.id && row.needsProvidingDate && row.needsProvidingDate <= inventoryDay)));
  const isStaff = !!a && staff(a),
    isAdmin = a?.role === "admin",
    /** الرواتب والصافي: للإدارة ما لم تتوقف عنها (D-130). بدونها تُعرض أرقام الموظف نفسها، لا صافٍ ناقص. */
    seesNet = isAdmin && !staffLedger,
    // المدير الأساسي لهذا الإسطبل: عضويته تحمل primary (يكتبها الخادم لمنشئ الإسطبل).
    isPrimaryAdmin = !!a?.dataReady && s.users.some(user => user.id === a.uid && user.primary === true),
    /** المتاح لهذا الحساب الآن (D-130). الخادم يرفض ما ليس متاحًا مهما ظهر هنا. */
    can = (key: SwitchKey) => !!a && !!switchCell(key, switchGroup(a)) && switchAllows(a, key),
    /** حد نموذج الخيل: من شُغّل له «نقل خيل عليه مبلغ» يعامله النموذج كمالك الإسطبل، ومن توقف عنه كالموظف، كما يعاملهما الخادم. */
    horseRole = !isStaff ? a?.role : can("horsesWithBalance") ? "admin" : "employee",
    /** كشف مالك الخيل حق له. والفريق يفتحه للاطلاع أو لتسجيل دفعة منه. */
    seesAccounts = !isStaff || can("statementsView") || can("paymentsRecord"),
    /** ما سُدّد وما بقي على الخيل: ولمن يرى الصافي والتقارير كذلك، فهي فيها. */
    seesBalances = seesAccounts || seesNet,
    /** القائمة تبقى للإدارة ولو توقفت إدارتها (D-143، 13)، وتُفتح لموظف شُغّلت له. */
    seesMembers = isAdmin || can("membersManage"),
    // عضوية العضو في الإسطبل المفتوح، في الرأس وقائمة الحساب و«حسابي». قبل اكتمال البيانات لا يُعرف مالك الإسطبل من نائبه، فلا تُكتب.
    ownMembership = !a ? "" : a.role !== "admin" ? roles[a.role] : !a.dataReady ? "" : isPrimaryAdmin ? roles.admin : message("deputyStableOwner"),
    // التبديل لمشرف المنصة وهو مالك الإسطبل أو نائبه: «حسابي» بنوع عضويته هو (العطل 66).
    ownType = message(isPrimaryAdmin ? "stableOwner" : "deputyStableOwner"),
    stableName = String(s.settings[0]?.stableName || card?.name || stables.list.find((x) => x.id === stables.current)?.name || ""),
    name = stableName || BRAND.name,
    active = s.horses.filter((h) => h.status !== "archived"),
    expenseSummary = seesNet && tab === "expenses" ? financialSummary(s, month) : null,
    expenseState = monthState(ms, month),
    // إسطبلي (A-05، P-049): للموظف قاعدة الخادم نفسها: مقفل، أو فتحه مالك الإسطبل للتعديل، أو انقضى ويقفله الأمر التالي.
    closing = seesNet ? afterClosing(s, inventoryDay) : s,
    /** الموظف ومن في حكمه يعرف معرّفات الأشهر وحدها. */
    closedDay = (day: string) => seesNet ? inClosedMonth(closing, day) : monthLockedForStaff(s, day.slice(0, 7), new Date().toISOString()),
    expenseMonthClosed = seesNet ? inClosedMonth(closing, month)
      : isStaff && monthLockedForStaff(s, month, new Date().toISOString()),
    expenseHorseCount = expenseState.horses.filter(
      (h) => presentDays(h, month) > 0,
    ).length,
    filtered = (rows: Row[], fields: string[]) =>
      rows.filter((r) =>
        fields.some((k) => String(r[k] || "").includes(search)),
      );
  const ownerId = a && (a.role === "owner" || a.role === "viewer") ? a.ownerRecordId || a.uid : undefined;
  const receipts = monthReceipts(s, month, ownerId), purchases = monthPurchases(s, month);
  // إسطبلي (D-139): «مستحق للموردين» مرة واحدة لكل عرض، للقسم ولكل بطاقة شراء.
  const dues = useMemo(() => a?.dataReady && staff(a) && tab === "expenses" ? supplierDues(s) : [], [s, a?.dataReady, a?.role, tab]);
  const agentFor = agentOwnerName(s, a);
  const statements = useMemo(() => {
    if (!a?.dataReady || !(tab === "income" || (ownerId && tab === "dashboard"))) return [];
    const scope = ownerId ? {...s, horses: s.horses.filter(h => h.ownerId === ownerId)} : s;
    return collectionStatements(scope, inventoryDay);
  }, [s, a?.dataReady, ownerId, tab, inventoryDay]);
  // إسطبلي (الجولة الخامسة، البند 14): ما بقي على مالك الخيل من خيل انتقلت إلى غيره.
  const transferredDues = useMemo(() => ownerId && a?.dataReady && (tab === "income" || tab === "dashboard") ? transferredStatements(s, ownerId, inventoryDay) : [], [s, a?.dataReady, ownerId, tab, inventoryDay]);
  // إسطبلي (A-23): مالك بلا خيل ولا مبلغ له أو عليه: رئيسيته بطاقة واحدة فيها خطوته الأولى.
  const noHorses = !!ownerId && !!a?.dataReady && tab === "dashboard" && ownerWithoutHorses(s.horses, ownerId, [...statements, ...transferredDues]);
  const [pushTab,setPushTab] = useState("");
  const pageHistory = useRef<string[]>([]);
  /** صفحة فرعية فُتحت من رأس الدليل في التطبيق الأصلي: «رجوع» منها إليه، ثم إلى ما كان قبله. */
  const underDirectory = useRef<UnderDirectory | null>(null);
  useEffect(()=>{pageHistory.current=[];underDirectory.current=null;},[stables.current,a?.uid,a?.role]);
  /** `fresh`: عنوان الصفحة أُضيف الآن لها (رجوع من الدليل إلى شريط التطبيق)، فلا سطر ثان. والجولة تفتح صفحات كثيرة بنفسها، فلا سطر لكل واحدة. */
  const go = (page: string, fresh = false) => {
    if(page !== tab) { pageHistory.current.push(tab); if (!tourOpen) browserStep.current?.open(page, fresh); }
    setStockItem("");
    setPushTab("");
    setUnpaidOnly(false);
    setAccountMenuOpen(false);
    setTab(page);
    setSearch("");
    mainRef.current?.scrollTo({ top: 0 });
  };
  const showPage = (page: string) => { setTab(page); setStockItem(""); setUnpaidOnly(false); setSearch(""); mainRef.current?.scrollTo({ top: 0 }); };
  /** «رجوع» في رأس الصفحة وزر رجوع الجوال: الصفحة التي جاء منها، وإلا أول صفحة في شريطه. وفي المتصفح هو رجوع المتصفح نفسه. */
  const pageBack = () => {
    if (browserStep.current?.back()) return;
    if (browserStep.current?.fromDirectory()) { history.back(); return; }
    const step = pageBackStep({ tab, under: underDirectory.current, history: pageHistory.current, home: homeTab(a?.role) });
    if (step.to === "page") { pageHistory.current.pop(); showPage(step.page); return; }
    // ما كان تحت الدليل يعود بعد أن يظهر، فلا تلمع صفحته قبله.
    addEventListener("popstate", () => { pageHistory.current = step.restore.history; underDirectory.current = step.restore.under; showPage(step.restore.tab); }, { once: true });
    history.back();
  };
  // إسطبلي (العطلان 58 و61): نموذج داخل الصفحة نفسها (خدمة جديدة، حجز، رسالة، دعوة) فيه كتابة لم تُحفظ: رجوع الجوال وضغط الإشعار يسألان قبل تركه.
  const pageField = (note: "touched" | "changed") => (event: { target: EventTarget }) => {
    const el = event.target as HTMLInputElement;
    if (countsAsTyped(el) && el.closest("form, .svc-form, .svc-record, .svc-confirm, [data-typed-form]")) pageTyped[note](el);
  };
  function leavePage(then: () => void, kept?: () => void) {
    if (!pageTyped.dirty()) { then(); return; }
    setDetail({ title: message("discardChangesQuestion"), onClose: kept, content: <div className="actions confirm-actions">
      <Button kind="danger" onClick={() => { pageTyped.saved(); setDetail(null); then(); }}>{message("discardChanges")}</Button>
      <Button kind="outline" onClick={() => { setDetail(null); kept?.(); }}>{message("keepEditing")}</Button>
    </div> });
  }
  /** يترك ما هو مفتوح (نافذة أو نموذج في الصفحة) ثم ينفّذ، ويسأل عن المكتوب أولًا. */
  const leaveScreen = (then: () => void, kept?: () => void) => afterWindows(() => { setDetail(null); leavePage(then, kept); }, kept);
  // إسطبلي (T-148): أرقام كل خيل مرة واحدة في الرسم: للشرائح وأعدادها وللبطاقات. ومالك الخيل ووكيله بلا فلاتر.
  const horseRows = filtered(
    s.horses.filter((h) =>
      archived ? h.status === "archived" : h.status !== "archived",
    ),
    ["name", "ownerName"],
  ).filter((h) => !isStaff || horseOwner === "all" || (horseOwner === "private" ? h.status === "private" : h.ownerName === horseOwner));
  const shownHorseFilter = activeHorseFilter(horseFilter, seesNet, !staffMonthWaiting && seesBalances);
  const horseFigures = new Map(tab === "horses" && isStaff ? horseRows.map((h) => {
    return [h.id, horseListFigures(s, ms, h, month, today())] as const;
  }) : []);
  const visibleHorseRows = horseRows.filter((h) => { const f = horseFigures.get(h.id); return !f || matchesHorseFilter(f, shownHorseFilter, seesNet); });
  /** «تراجع» و«رجوع» وبعد التنفيذ: تأكيد فُتح من بطاقة الخيل يعود إليها، وغيره يُغلق. */
  const closeDetail = () => setDetail((shown) => shown?.back || null);
  // إسطبلي: done رسالة النجاح؛ الدخول والخروج يمرّران "" (ليسا حفظاً، وكانت تظهر بعدهما «تم الحفظ بنجاح»).
  const run = async (fn: () => Promise<unknown>, close = true, done = message("savedSuccessfully"), onSaved?: (saved: SavedCommand) => void) => {
    if (lock.current) return;
    lock.current = true;
    const from = errorOrigin(document.activeElement);
    setBusy(true);
    setError("");
    outcome.current = "";
    alreadySaved.current = undefined;
    // إسطبلي (T-157): السجل المكتوب بدل «تم»، ومن النافذة التي فُتح منها يُرجع إليها.
    const showSaved = (saved: SavedCommand) => onSaved ? onSaved(saved) : setDetail((shown) => ({ title: message("savedRecordTitle"), saved, back: shown?.horseId ? shown : close ? shown?.back : undefined }));
    try {
      await fn();
      windowsSaved();
      if (close) {
        setForm(null);
        closeDetail();
      }
      if (alreadySaved.current) showSaved(alreadySaved.current);
      if (outcome.current || (done && !alreadySaved.current)) setToast(outcome.current || done);
    } catch (e) {
      // حُفظ أول ما أُرسل من النموذج، ومعرّفه لا يقبل غيره: يُغلق ويُفتح السجل للتعديل.
      if (alreadySaved.current) {
        windowsSaved();
        if (close) { setForm(null); closeDetail(); }
        showSaved(alreadySaved.current);
        return;
      }
      errorFrom.current = from;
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
  const openLogin = () => { setLoginRegister(false); setLoginOpen(true); };
  // أي تعذّر غير الإلغاء يعيد صاحب الحساب إلى نافذة الدخول العادية مع رسالة واضحة.
  const fingerprintLogin = async () => {
    if (lock.current) return;
    lock.current = true; setBusy(true); setError(""); setRenewError("");
    try { await biometricLogin(); }
    catch (e) {
      const text = errorText(e);
      if ((e as { code?: string })?.code === "biometric-login/cancelled") { setRenewError(text); setError(text); }
      else { setError(text); setRenewDismissed(true); openLogin(); }
    } finally { lock.current = false; setBusy(false); }
  };
  const otherAccount = () => void run(async () => { await forgetDeviceLogin(); setRenewDismissed(true); openLogin(); }, false, "");
  // إسطبلي (الجولة ٣٢، E-24، جدول النصوص الصف 12): رسالة النجاح بعد الإجراء باسمه، والافتراضي «تم» (كانت «تم الحفظ بنجاح» بعد كل إجراء).
  // إسطبلي (D-125): رسالة التصدير هي مكان الملف كما أعادته كتابته، لا «تم الحفظ» مفترضة.
  const runExport = (file: () => Promise<string>) => {
    let saved = "";
    void run(async () => { saved = await file(); }, false, "").then(() => { if (saved) setToast(saved); });
  };
  const perform = (action: string, id?: string, data?: Record<string, any>, done = message("done2")) =>
    run(() => execute({ action, id, data }), true, done);
  // Services screens keep their own state open; they only need to know the outcome.
  const act: Act = async (action, id, data, ticket) => {
    let ok = false;
    alreadySaved.current = undefined; // ضغطة يتجاهلها `run` لأن قبلها أمرًا لا تأخذ نتيجته.
    await run(async () => { await execute({ action, id, data, ...(ticket ? { requestId: ticket.requestId } : {}) }); ok = true; }, false, actionDoneText(action, data), ticket?.onSaved);
    if (!ok && alreadySaved.current) ticket?.onSpent?.();
    return ok;
  };
  // إسطبلي (الجولة ٣٢، E-24 وDC-01): التأكيد يأخذ نص النجاح، و«danger» للحذف والإزالة والمغادرة والرفض: زر خطر باسم الفعل (عنوان التأكيد)
  // بدل «تأكيد العملية»، ومعه «تراجع» في كل تأكيد.
  const confirm = (
    title: string,
    description: ReactNode,
    fn: () => Promise<unknown>,
    { done = message("done2"), danger = false }: { done?: string; danger?: boolean } = {},
  ) =>
    setDetail({
      title,
      back: detail?.horseId ? detail : undefined,
      content: (
        <>
          <p>{description}</p>
          <div className="actions confirm-actions">
            <Button kind={danger ? "danger" : "gold"} onClick={() => void run(fn, true, done)}>
              {danger ? title : message("confirmAction")}
            </Button>
            <Button kind="outline" onClick={closeDetail}>
              {message("goBack")}
            </Button>
          </div>
        </>
      ),
    });
  /** إسطبلي (E-28): ما يُرفض أو يُسحب أو يُقبل من بطاقات الطلبات يُسأل عنه في النافذة نفسها باسمه ومبلغه، ثم يُنفَّذ أمره برسالة نجاحه. كان بضغطة واحدة. */
  const ask: Ask = (title, what, action, id, data, danger = true) =>
    confirm(title, what, () => execute({ action, id, data }), { danger, done: actionDoneText(action, data) });
  // إسطبلي (الجولة ٣٣، B-06): تأكيد «حفظ تقرير الشهر» يقول إنه يُحفظ مرة واحدة ولا يُستبدل، ويصير الشهر مقفلًا.
  const saveMonthReport = () => confirm(
    message("saveMonthlyReport"),
    message("saveTodaySFiguresAndCostBreakdown") + " " + message("reportSavedOnce"),
    () => execute({ action: "finance.snapshot", data: { month } }),
  );
  // إسطبلي (D-011): مالك الإسطبل أو نائبه يفتح الشهر المقفل للتعديل بسبب مكتوب، وبعد التصحيح يقفله. الخادم يسجّل الاثنين.
  const reopenMonth = () => setForm({
    title: message("reopenClosedMonth"),
    fields: [{ name: "reason", label: message("reasonForEditRequired"), required: true }],
    values: { reason: "" },
    submit: (d, { requestId }) => execute({ action: "finance.reopen", requestId, data: { month, reason: d.reason } }),
  });
  const recloseMonth = () => confirm(message("closeMonthAgain"), message("monthOpenForEditing"),
    () => execute({ action: "finance.reclose", data: { month } }));
  // إسطبلي: «بيانات الإسطبل» (كانت «هوية الإسطبل» في القائمة)، ويفتحها أيضاً زر «تعديل بيانات الإسطبل» في الصفحة العامة.
  const openPublicPage = () => setDetail({ title: message("publicPage"), content: <PagePanel stableId={stables.current!} logo={card?.logo || ""} onEditIdentity={() => { setDetail(null); openStableSettings(); }} /> });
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
        // إسطبلي (D-128، P-064): حقول الشاشة وحدها؛ كان النموذج يرسل الإعدادات كلها (ومنها بداية الحسابات) والخادم يتجاهلها.
        await execute({ action: "settings.save", data: Object.fromEntries(STABLE_DETAIL_FIELDS.map((key) => [key, d[key] ?? ""])) });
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
  // إسطبلي (D-130): صفحة توقّف مفتاحها (أو فُتحت من إشعار قديم): يرجع لصفحة متاحة قبل أن تُرسم، ومعه السبب.
  const pageKey = pageControl(tab, isStaff, isAdmin), pageStopped = !!a?.dataReady && !!pageKey && !can(pageKey);
  useLayoutEffect(() => {
    if (!pageStopped) return;
    const next = pageInstead(tab, can);
    setTab(next);
    if (next === "dashboard") setToast(message("mcOffHere"));
  }, [pageStopped, tab]);
  const newRequest = (waitlist=false) =>
    setDetail({
      title: waitlist ? message("joinWaitingList") : message("horseRegistrationRequest"),
      boardingRequest: { waitlist },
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
      // إسطبلي (D-132): مالك آخر بالاسم نفسه: سؤال يمكن تجاوزه، كالخيلين بالاسم نفسه (D-131).
      ask: (d) => {
        const other = sameNamedOwner(liveState.current.owners, d, o?.id);
        return sameOwnerText(other);
      },
      note: message("thisCreatesARecordToManageHorses"),
      submit: (d, { requestId }) => execute({ action: "owner.save", id: o?.id, requestId, data: d }),
    });
  const horseForm = (h?: Row) => {
    // إسطبلي (A-11، D-139، P-012): «مالك مسجّل» أو «تسجيل مالك جديد» في مكان واحد. قيمة الجديد معرّفه. إسطبل بلا أي مالك يُفتح نموذجه على بياناته مباشرة.
    const newOwnerId = crypto.randomUUID();
    setForm({
      title: h ? message("editHorseDetails") : message("addHorse"),
      fields: [
        { name: "name", label: message("horseName"), required: true },
        {
          name: "ownerId",
          label: message("owner"),
          required: true,
          // إسطبلي (العطل 1): «ملك الإسطبل» بلا مالك خيل ولا رسوم إيواء ولا موعد استحقاق.
          hidden: stableOwnedHorse,
          // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١): الموظف لا يغيّر مالك خيل له بنود في كشفه؛ يراه للقراءة وتحته السبب.
          // إسطبلي (الجولة ٣٢، N-05): القفل يُحسب من الحالة الحية عند كل عرض (FormView)، لا لحظة فتح النموذج.
          ...(h ? { lock: (live: State) => horseOwnerLock(live, live.horses.find((x) => x.id === h.id) || h, today(), horseRole) } : {}),
          // إسطبلي (الجولة ٣٢، A-10): لا مالك الإسطبل ولا نائبه ولا الموظف ولا وكيل المالك في القائمة.
          options: [
            ["", message("chooseOwner")],
            ...horseOwnerOptions(s, (name) => message("AppText36", {value1: name}), String(h?.ownerId || ""), String(h?.ownerName || "")),
            [newOwnerId, message("registerNewOwner")],
          ],
          newOption: newOwnerId,
        },
        ...newOwnerFields(newOwnerId),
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
          hidden: stableOwnedHorse,
          ...(h && !can("boardingFees") ? { lock: () => message("mcFeeLocked") } : {}),
        },
        // إسطبلي (الجولة ٣٠، ق-3): يظهر حين تتغير رسوم خيل قائم.
        ...(h && can("boardingFees") ? [{ name: "feeFromMonth", label: message("feeFromMonth"), type: "feeFrom", hidden: stableOwnedHorse }] : []),
        {
          name: "billingPolicy",
          label: message("boardingFeeBasis"),
          info: message("boardingFeeBasisInfo"),
          hidden: stableOwnedHorse,
          options: [
            ["full_month", message("boardingFeeBasisFullMonth")],
            ["per_day", message("boardingFeeBasisByDays")],
          ],
        },
        {
          name: "paymentTiming",
          label: message("boardingFeeDueDate"),
          hidden: stableOwnedHorse,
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
            ...savedHorseBilling(s, h, today()),
            // إسطبلي (الجولة ٢٧): «رصيد سابق» المحفوظ يظهر في حقله للتعديل قبل أول دفعة.
            openingAmount: Number(h.openingBalance?.amount) > 0 ? String(h.openingBalance.amount) : "",
            // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ١): بصمة حقول النموذج لحظة فتحه؛ يرسلها الحفظ ويقارنها فحص النموذج بالحالة الحية.
            formRevision: horseFormRevision(h) }
        : {
            ownerId: horseOwnerOptions(s, String).length ? "" : newOwnerId,
            status: "boarding",
            entryDate: today(),
            billingMonth: defaultBillingMonth(s, today(), today()),
            dueDate: billingStartDate(today(), defaultBillingMonth(s, today(), today())),
            boardingFee: boardingDefaultPrice(s),
            // إسطبلي (الجولة ٢٧): الخيل الجديد يأخذ أساس الاحتساب وموعد الاستحقاق من «جهّز إسطبلك» (ويتغيران هنا لكل خيل).
            billingPolicy: stableSetup(s).basis || "full_month",
            paymentTiming: defaultHorseTiming(s),
            openingAmount: "",
            feeding: [],
          },
      feeding: true,
      horsePhoto: true,
      // إسطبلي (الجولة ٣١، م٩): الموظف لا ينشئ «رصيد سابق» ولا يعدّله؛ يرى المبلغ المحفوظ للقراءة، ولا يُرسل الحقل.
      openingReadOnly: !can("horsesWithBalance"),
      // إسطبلي (الجولة ٣٢، N-02): تنبيه انتقال الكشف قبل حفظ تغيير المالك (مالك الإسطبل ونائبه).
      ownerChangeRole: horseRole,
      note: message("horseFormNote"),
      noteInfo: message("horseFormNoteInfo"),
      // إسطبلي (D-131): خيل آخر بالاسم نفسه للمالك نفسه: تنبيه يمكن تجاوزه. (D-132): وإيواء برسوم 0 يُسأل عنه كذلك.
      ask: (d) => {
        const other = sameNamedHorse(liveState.current.horses, d, h?.id);
        return [newOwnerAsk(liveState.current.owners, newOwnerId, d),
          other ? message("sameHorseNameAsk", { owner: String(other.ownerName || message("stableOwned")), name: String(other.name) }) : "",
          boardsWithoutFee(d, h) ? message("noBoardingFeeAsk") : ""].filter(Boolean).join(" ");
      },
      newOwnerId,
      // إسطبلي (الجولة ٣٠، ق-3): شهر السريان المعروض هو المرسل (الافتراضي الشهر القادم كالخادم).
      // إسطبلي (الجولة ٣١): شهر السريان يُرسل حين تتغير الرسوم أو أساس احتسابها (م٧)، و«رصيد سابق» لا يُرسل بعد أي سند قائم (م٨)
      // ولا من الموظف (م٩)، فيبقى المحفوظ.
      // إسطبلي (الجولة ٣١، الإصلاح الثالث): الطلب من horseFormPayload، وهو نفسه الذي يفحصه النموذج قبل الحفظ (horseFormCheck).
      // إسطبلي (الجولة ٣١، الإصلاح العاشر، Cx٧-٥): الطلب من الحالة الحية عند الإرسال، كما تعاين المعاينة؛ وبصمة الفتح (formRevision) في القيم كما هي.
      submit: (d, { requestId }) => execute({ action: "horse.save", id: h?.id, requestId, data: { ...horseFormPayload(withNewOwner(liveState.current, newOwnerId, d), h, d, today(), horseRole), ...newOwnerData(newOwnerId, d), ...(h ? {} : { formId: newOwnerId }) } }),
    });
  };
  // إسطبلي (العطل 38، D-043): «جهّز إسطبلك» قبل أول خيل، ثم يفتح نموذج الخيل بإعداداته حين تصل.
  const [horseAfterSetup, setHorseAfterSetup] = useState(false);
  const stableSetupWindow = (before = false) => setDetail({ title: message("stableSetupTitle"), stableSetup: { before } });
  const addHorse = () => setupBeforeHorse(s, can("stableSetup")) ? stableSetupWindow(true) : horseForm();
  const setupSaved = !!stableSetup(s).dueTiming;
  useEffect(() => { if (horseAfterSetup && setupSaved) { setHorseAfterSetup(false); horseForm(); } }, [horseAfterSetup, setupSaved]);
  useEffect(() => { setHorseAfterSetup(false); }, [stables.current, a?.uid]);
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
      submit: (d, { requestId }) =>
        execute({
          action: "meal.save",
          id: m?.id,
          requestId,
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
        { name: "payment", label: message("purchasePaymentQuestion"), choice: true,
          options: [["now", message("purchasePaidNow")], ["later", message("purchasePayLater")]],
          hintFor: (v) => v.payment === "later" ? message("purchasePayLaterHint") : "" },
        { name: "amount", label: message("AppText34", {value1: unitInText(m.unit)}), type: "number", min: 0.01, required: true },
        { name: "total", label: message("totalPaidSar"), type: "number", min: 0.01, max: 1000000, required: true, unless: ["payment", "later"] },
        { name: "total", label: message("invoiceTotalSar"), type: "number", min: 0.01, max: 1000000, required: true, when: ["payment", "later"] },
        { name: "paidAt", label: message("purchaseAndPaymentDate2"), type: "date", max: today(), required: true, unless: ["payment", "later"] },
        { name: "paidAt", label: message("purchaseDate"), type: "date", max: today(), required: true, when: ["payment", "later"] },
        { name: "method", label: TERMS.paymentMethod, unless: ["payment", "later"], options: [
          ["bank", message("bankTransfer")], ["cash", message("cash")], ["card", message("card")], ["other", message("other")]] },
        { name: "notes", label: message("invoiceReferenceOrNote"), type: "textarea" },
        { name: "supplier", label: message("supplier"), unless: ["payment", "later"] },
        { name: "supplier", label: message("supplier"), required: true, when: ["payment", "later"] },
        { name: "invoiceNumber", label: message("invoiceNumber") },
      ],
      values: {
        amount: 1,
        total: "",
        paidAt: today(),
        method: "bank",
        payment: "now",
      },
      note: message("purchaseDateSetsItsMonth"),
      submit: (d, { requestId }) =>
        execute({
          action: "stock.purchase",
          id: m.id,
          requestId,
          data: d,
        }),
    });
  const correctPurchase = (transaction: Row) => {
    const latest=s.inventoryTransactions.find(t=>t.id===(transaction.latestCorrectionId||transaction.id))!;
    setDetail(null);
    setForm({title:message("correctPurchase"),inventoryItem:transaction.mealTypeId,
      fields:[{name:"amount",label:message("AppText33", {value1: unitInText(transaction.unit)}),type:"number",min:0.01,required:true},
        {name:"total",label:message("correctTotalSar"),type:"number",min:Math.max(0.01, transaction.payLater ? supplierPaid(s, transaction.expenseId) : 0),max:1000000,required:true},
        {name:"reason",label:message("reasonForCorrectingPurchase"),type:"textarea",required:true}],
      values:{amount:latest.correctedQuantity??transaction.amount,total:latest.correctedTotal??transaction.total,
        expectedCorrectionId:latest.id,correctedPurchaseId:transaction.id,reason:"",payment: transaction.payLater ? "later" : "now", supplierPaid: transaction.payLater ? supplierPaid(s, transaction.expenseId) : 0},
      note: message(transaction.payLater ? "correctPayLaterNote" : "keepsTheOriginalPurchaseAndReasonUpdates"),
      submit:(d,{requestId})=>execute({action:"stock.purchase.correct",id:transaction.id,requestId,data:d})});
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
      submit:(d,{requestId})=>execute({action:'stock.value',id:m.id,requestId,data:d})});
  };
  // إسطبلي (العطل 68، P-055): سعر ما صُرف بلا سعر، ولو حُذف صنفه. الكمية معروضة لا تُكتب.
  const priceUse = (item: UnpricedItem) => setForm({
    title: message("priceOfUsedStock", { item: item.name }),
    fields: [{ name: "unitPrice", label: message("AppText29", { value1: unitInText(item.unit) }), type: "number", min: 0.01, required: true },
      { name: "reason", label: message("valuationReferenceOrOriginalInvoice"), type: "textarea", required: true }],
    values: { consumed: true, expectedQuantity: item.quantity, unitPrice: "", reason: "" },
    note: message("priceOfUsedStockNote", { quantity: displayQuantity(item.quantity) + " " + unitInText(item.unit) }),
    submit: (d, { requestId }) => execute({ action: "stock.value", id: item.id, requestId, data: d }),
  });
  // Any quantity added outside a purchase carries a value, so nothing stays unpriced.
  // إسطبلي (العطل 68): وصنف لم يُشترَ بعد كذلك؛ كان يُحفظ بلا سعر ولا سؤال، فيختفي الصافي بعد أول صرف.
  const addedValueFields = (m: Row, label: string): any[] => m.feedBatches || !feedAvailable(m) ? [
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
      // إسطبلي (الجولة ٣٣، V-08): في «صرف يدوي» الكمية أولًا ثم جداول تواريخ الخيل (تحت الحقول؛ الترتيب وحده).
      extraBelow: type === "remove" && m.autoFeedingFrom ? s.horses.map(h=>{
        const dates = stockNeeds.items.find(i=>i.id===m.id)?.horses.find(row=>row.id===h.id)?.dates || [];
        return dates.length > 0 && <p key={h.id}><bdi dir="auto">{h.name}</bdi> · {dates.map(displayDate).join(message("label"))} <button type="button" className="text-link" onClick={()=>skipFeeding(h,m)}>{message("skipDate")}</button></p>;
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
      submit: (d, { requestId }) => execute({ action: "stock.move", id: m.id, requestId, data: d }),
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
      submit: (d, { requestId }) => execute({ action: "stock.reconcile", id: m.id, requestId, data: d }),
    });
  /** مواعيد وجبة الشهر الحالي التي لم تُتخطَّ: بلا موعد لا زر. */
  const skipDates = (h: Row, meal: Row) => {
    // إسطبلي (T-132 ب): الخادم يقبل الشهر الحالي وحده (feeding.skip). كانت الأيام من الشهر المعروض: 30 يومًا من نوفمبر كلها مرفوضة.
    const current = today().slice(0, 7);
    const dates = Array.from({ length: Number(monthEnd(current).slice(8)) }, (_, i) => `${current}-${String(i + 1).padStart(2, "0")}`)
      .filter((day) => horsePresentOn(h,day) && !feedingSkipped(h,meal.id,day) && feedingAtDate(h, day).some((plan: any) => plan.mealTypeId === meal.id && feedingOnDate(plan, day)) && !h.feedingSkips?.some((skip: any) => skip.mealTypeId === meal.id && skip.date === day));
    return dates;
  };
  const skipFeeding = (h: Row, meal: Row) => {
    const dates = skipDates(h, meal);
    setDetail(null);
    setForm({
      title: message("AppText23", {value1: h.name, value2: meal.name}),
      fields: [
        { name: "date", label: message("mealDate"), required: true, options: [["", message("chooseDate")], ...dates.map((day) => [day, displayDate(day)] as [string, string])] },
        { name: "reason", label: message("reasonForSkipping"), type: "textarea", required: true },
      ],
      values: { mealTypeId: meal.id, date: dates.includes(today()) ? today() : "", reason: "" },
      note: message("recordAnExceptionForThisMealOnly"),
      submit: (d, { requestId }) => execute({ action: "feeding.skip", id: h.id, requestId, data: d }),
    });
  };
  /** إسطبلي (G-10): القاعدة في app-rules (expensePreviousOwners)، ومعها إخفاء السؤال لمصروف له حصة نقل محفوظة. */
  // إسطبلي (D-148، أحكام المراجعة، 7): من الحالة الحية: نُقل الخيل والنموذج مفتوح، فيظهر السؤال فيه ويبقى المكتوب.
  const expensePreviousOwners = (v: Record<string, any>) => previousOwnersOf(liveState.current, v);
  const liveHorse = (h: Row) => liveState.current.horses.find((x) => x.id === h.id) || h, previousOwnerOf = (h: Row) => (day: string) => ownerOnDate(liveState.current, liveHorse(h), day)?.name || "";
  // إسطبلي (العطل 8، D-032): الموظف لا يغيّر مبلغ مصروف مسجّل ولا تكراره ولا شهره (الخادم يرفضه)؛ يراها للقراءة، والتاريخ داخل شهره.
  // إسطبلي (D-128، P-044): إلا فاتورة «على المالك» سجّلها هو اليوم: يعدّلها كلها، وتبقى «على المالك».
  const expenseProblem = (e: Row) => can("expensesAmend") ? "" : a && ownerBilledExpense(e) ? staffOwnerBilledProblem(s, a, s.expenses.find((x) => x.id === e.id) || e, new Date().toISOString()) : "";
  /** P-053: زر «تصحيح عملية الشراء» لمالك الإسطبل ونائبه، ولموظف سجّلها اليوم؛ وبعده سطر يقول لمن صار التصحيح. */
  // إسطبلي (D-139): سداد المورد هو سداد المصروف نفسه (expense.pay)، بشهر الشراء.
  const supplierPayment = (x: ReturnType<typeof supplierDues>[number]) => <div className="payment-summary"><span className="expense-unpaid">
    <b>{message("supplierDueAmount", { supplier: [x.bill.supplier, x.bill.invoiceNumber].filter(Boolean).join(" · "), amount: money(x.remaining) })}</b>
    <Button kind="outline" onClick={() => payExpense(x.bill, x.period)}>{message("paySupplier")}</Button>
  </span></div>;
  const purchaseAction = (t: Row) => {
    // إسطبلي (T-132 ب): صنف حُذف قبل الأرشفة: التصحيح يحتاجه (stock.purchase.correct)، ولا يصير جديد منه (P-051).
    if (!s.mealTypes.some((m) => m.id === t.mealTypeId)) return <p className="muted small">{message("purchaseItemDeleted")}</p>;
    if (!can("stockManage")) return null;
    const problem = isAdmin ? "" : a ? staffPurchaseProblem(s, a, t, new Date().toISOString()) : STAFF_OWN_TODAY;
    if (!problem) return <Button kind="outline" onClick={()=>correctPurchase(t)}>{message("correctPurchase")}</Button>;
    return t.performedBy === a?.uid ? <p className="muted small staff-limit">{message("staffChangeOwnerOnly")}</p> : null;
  };
  /** إسطبلي (T-157): «تعديل السجل المحفوظ» بطرق التعديل الموجودة وشروطها نفسها؛ ومن لا يقدر يرى من يصحّحه. */
  const savedEdit = (saved: SavedCommand): { edit?: { label: string; onClick: () => void }; limit?: string } => {
    const { record } = saved, limit = isStaff ? message("savedCorrectedByManager") : undefined, open = (onClick: () => void, label = message("openSavedRecord")) => ({ edit: { label, onClick } });
    if (record?.kind === "expense" && isStaff) {
      const e = s.expenses.find((x) => x.id === record.id);
      return e && can("expensesRecord") && !e.payLater && !expenseHasReceipt(e) && !s.expensePayments.some((p) => p.expenseId === e.id) && !expenseProblem(e) && (e.frequency !== "once" || !closedDay(businessDay(e.incurredAt || e.createdAt)))
        ? open(() => { setDetail(null); editExpense(e); }, message("editSavedRecord")) : { limit };
    }
    const horseId = record?.kind === "charge" ? record.horseId : record?.kind === "income" ? s.income.find((r) => r.id === record.id)?.horseId : record?.kind === "horse" ? record.id : undefined, horse = s.horses.find((h) => h.id === horseId);
    if (horse && record?.kind === "income" && seesAccounts) return open(() => { setDetail(null); collect(horse); });
    if (horse && record?.kind !== "income") return open(() => horseDetail(horse));
    if (record?.kind === "stock" && isStaff && can("stockManage")) {
      const bill = s.inventoryTransactions.find((x) => x.id === record.id && x.movementKind === "purchase");
      if (bill && (isAdmin || (a && !staffPurchaseProblem(s, a, bill, new Date().toISOString())))) return open(() => correctPurchase(bill), message("editSavedRecord"));
    }
    return { limit };
  };
  const recorded = (e?: Row) => e && !can("expensesAmend") && !ownerBilledExpense(e) ? { lock: () => message("recordedExpenseStaffLock") } : {};
  // إسطبلي (D-141): مصروف متكرر له شهر محفوظ: النوع والتكرار ثابتان (شرط expense.save).
  const fixedKind = (e?: Row) => e && isAdmin && e.frequency !== "once" && expenseHasSavedMonth(s, e.id) ? { lock: () => message("expenseKindFixed") } : {};
  const recordedMonth = (e?: Row) => {
    const month = e && !can("expensesAmend") && !ownerBilledExpense(e) ? businessDay(e.incurredAt || e.createdAt).slice(0, 7) : "";
    return month ? { min: month + "-01", max: monthEnd(month) } : {};
  };
  // إسطبلي (D-134): شهر مفتوح للتعديل يعرض المصروف المتكرر بمبلغه وقت الإقفال؛ والنموذج على السجل الحالي، فلا يعيد المبلغ القديم إلى الأشهر بعده.
  const expenseForm = (e?: Row) => setForm(expenseFormOf(e && (s.expenses.find((x) => x.id === e.id) || e)));
  // إسطبلي (T-132 ب): شهر مفتوح للتعديل ومصروف متكرر: مبلغه في الشهر غير مبلغه اليوم أحيانًا، فيُسأل أيهما يُعدَّل.
  const editExpense = (e: Row) => {
    const live = s.expenses.find((x) => x.id === e.id);
    if (!isAdmin || e.frequency === "once" || !live || !s.financialPeriods.some((p) => p.id === month && !p.closed && p.reopened)) return expenseForm(e);
    const name = displayMonthName(month), often = (x: Row) => x.frequency === "monthly" ? "" : ` (${frequencies.find((f) => f[0] === x.frequency)?.[1]})`;
    const cost = (x: Row) => `${money(x.cost)} ${message("currency")}${often(x)}`;
    setDetail({ title: message("editExpense"), content: <>
      <p>{message("recurringTwoAmounts", { month: name, then: cost(e), now: cost(live) })}</p>
      <div className="actions confirm-actions">
        <Button kind="gold" onClick={() => { setDetail(null); setForm({
          title: message("monthCostTitle", { name: e.name, month: name }),
          fields: [{ name: "cost", label: message("costSar") + often(e), type: "number", min: 0.01, required: true }],
          values: { cost: e.cost },
          submit: (d, { requestId }) => execute({ action: "expense.save", id: e.id, requestId, data: { monthScope: "month", month, cost: d.cost, ownership: seenOwnership(s, e.horseIds || []) } }),
        }); }}>{message("onlyThisMonth", { month: name })}</Button>
        <Button kind="outline" onClick={() => { setDetail(null); setForm(expenseFormOf(live, "now")); }}>{message("fromNowOn")}</Button>
      </div>
    </> });
  };
  const expenseFormOf = (e?: Row, monthScope = ""): Form => ({
      owners: { opened: openedOwners(s), on: (live, v) => expenseOwners(live, v, e) },
      problem: expenseSplitProblem,
      ask: (v, requestId) => e || v.expenseKind === "stock_purchase" ? "" : similarAsk(liveState.current, { kind: "expense", name: v.name, cost: v.cost, day: String(v.incurredAt || ""), frequency: v.frequency, horseIds: v.allocationScope === "selected" ? v.horseIds || [] : [] }, requestId),
      title: e ? message("editExpense") : message("newExpense"),
      // إسطبلي (B-16، D-131 (61)): الانتقال بزر ظاهر، وما كُتب في النموذج يُسأل عنه أولًا (كانت النافذة تختفي مع اختيار النوع ويضيع).
      openInventoryPurchases: e ? undefined : () => { afterWindows(() => setExpenseTab("stock")); },
      // إسطبلي (الجولة ٣٣، V-09، الصف 109): «＋ مصروف» يسأل عن النوع أولًا، ثم الاسم (الترتيب وحده).
      fields: [
        {
          name: "expenseKind",
          label: message("expenseType"),
          hintFor: stockPurchaseHint,
          ...fixedKind(e),
          options: e && !can("expensesAmend") && ownerBilledExpense(e) ? [["owner_charge", message("ownerBilledExpenses")]] : [
            ["operating", message("operations2")],
            ...(seesNet ? [["salary",message("salaries2")] as [string,string]] : []),
            // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٨): الموظف لا يحوّل مصروفًا مسجلًا إلى «مصروفات على المالك» (الخادم يرفضه).
            ...(!e || can("expensesAmend") ? [["owner_charge", message("ownerBilledExpenses")] as [string, string]] : []),
            ...(e ? (isFeedPurchase(s,e) ? [["feed_purchase", message("previousStockPurchasePlan")] as [string,string]] : []) : [["stock_purchase", message("stockPurchases")] as [string,string]]),
          ],
        },
        { name: "name", label: message("expenseName"), required: true },
        {
          name: "mealTypeId",
          label: message("itemPurchased"),
          required: true,
          when: ["expenseKind", "feed_purchase"],
          options: [
            ["", message("chooseItem")],
            ...s.mealTypes.filter((m) => listedItem(m) || m.id === e?.mealTypeId).map((m) => [m.id, m.name] as [string, string]),
          ],
        },
        {
          name: "cost",
          label: message("costSar"),
          type: "number",
          // إسطبلي (العطل 43): الخانة تبدأ فارغة ولا تقبل صفرًا، إلا مصروفًا دفعه المالك مباشرة (تكلفته صفر على الإسطبل).
          min: e && ownerPaidDirect(e) ? 0 : 0.01,
          required: true,
          ...recorded(e),
        },
        { name: "frequency", label: message("frequency"), options: frequencies, ...recorded(e), ...fixedKind(e) },

        {
          name: "incurredAt",
          label: message("expenseDate"),
          type: "date",
          required: true,
          when: ["frequency", "once"],
          hintFor: (v) => v.incurredAt === e?.incurredAt ? originalDateText(e) : "",
          ...recordedMonth(e),
          // مصروف له تاريخ أصلي: تاريخه المحفوظ في شهر غير شهر وقوعه، فلا يغيّره الموظف (P-043).
          ...(e?.originalDate ? recorded(e) : {}),
        },
        {
          name: "startMonth",
          label: message("expenseAccrualStartRecurring"),
          type: "month",
          unless: ["frequency", "once"],
          ...recorded(e),
        },
        {
          name: "allocationScope",
          label: message("allocateExpenseCost"),
          options: [
            ["all_active", message("equallyAcrossAllActiveHorses")],
            ["selected", message("toSelectedHorses")],
          ],
        },
        // إسطبلي (G-10): «مصروفات على المالك» بتاريخ قبل نقل ملكية خيل مختار: يُسأل على أي مالك يُسجَّل.
        expenseOwnerField((v) => expensePreviousOwners(v).map((x) => x.previous).join("، "), (v) => expensePreviousOwners(v).map((x) => x.current).join("، ")),
      ],
      values: e
        ? {
            ...e,
            countedAt: e.incurredAt,
            billedOwner: e.billedOwner || "current",
            expenseCategory:e.expenseCategory || "other",
            allocationScope: expenseIsShared(e) ? "all_active" : "selected",
            expenseKind: isFeedPurchase(s, e) ? "feed_purchase" : ownerBilledExpense(e) ? "owner_charge" : e.expenseCategory==="salary" ? "salary" : "operating",
            mealTypeId: expenseFeedMeal(e, s.mealTypes)?.id || "",
            incurredAt: e.incurredAt || businessDay(e.createdAt) || today(),
            chargedTo:
              e.chargedTo ||
              (Object.keys(e.allocations || {}).length ? "owner" : "stable"),
          }
        : {
            cost: "",
            expenseCategory: "other",
            frequency: "monthly",
            startMonth: month,
            allocationScope: "all_active",
            expenseKind: "operating",
            chargedTo: "stable",
            incurredAt: today(),
            horseIds: [],
            billedOwner: "previous",
          },
      horses: true,
      note: message("theAmountAppliesToTheSelectedFrequency"),
      lateEntry: { role: staffLedger ? "employee" : a?.role, day: (v) => v.frequency === "once" && v.incurredAt !== e?.incurredAt ? v.incurredAt : "", reopen: can("monthReopen") ? act : undefined },
      submit: ({ beforeOwnerCharge: _before, countedAt, ...d }, { requestId, ownership }) =>
        execute({
          action: "expense.save",
          id: e?.id,
          requestId,
          data: {
            ...d,
            // إسطبلي (T-153، T-157): رقم ملكية كل خيل كما فُتح عليه النموذج، أو كما عُرض وأُكّد اسم مالكه.
            ownership,
            ...(monthScope ? { monthScope } : {}),
            expenseKind:d.expenseKind==="feed_purchase" ? "feed_purchase" : "operating",
            expenseCategory:d.expenseKind==="salary" ? "salary" : "other",
            chargedTo: d.expenseKind === "owner_charge" ? "owner" : "stable",
            billedOwner: expensePreviousOwners({ ...d, countedAt }).length ? (d.billedOwner === "current" ? "current" : "previous") : "",
          },
        }),
    });
  const payExpense = (e: Row, period=month) => {
    const bill = isSupplierBill(e) ? supplierBill(s, e) : undefined;
    const remaining = bill ? bill.remaining :
      Math.round(
        (expensePlan(ms, e, period) - expensePaid(ms, e.id, period)) * 100,
      ) / 100;
    setForm({
      title: message("AppText22", {value1: [e.name, bill && e.supplier, bill && e.invoiceNumber].filter(Boolean).join(" · ")}),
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
          max: today(),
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
      // إسطبلي (الجولة ٣٢، B-15): الشهر باسمه («نوفمبر 2026») لا «2026-11».
      note: message("AppText21", {value1: displayMonth(period), value2: money(remaining)}),
      submit: (d, { requestId }) => execute({ action: "expense.pay", id: e.id, requestId, data: d }),
    });
  };
  const memberType = (role: string) => role === "admin" ? message("deputyStableOwner") : roles[role] || role;
  const memberForm = (u?: Row, o?: Row) =>
    setForm({
      title: u ? message("membershipDetails") : message("registerNewMember"),
      fields: [
        { name: "displayName", label: message("fullName"), required: true },
        // إسطبلي (الجولة ٣٣، B-03): الجوال إلزامي عند التسجيل وحده؛ «بيانات العضوية» لعضو انضم بدعوة بلا جوال تُحفظ بلا جوال (الخادم مثلها، c0661cc).
        {
          name: "phoneNumber",
          label: message("mobileNumber2"),
          type: "tel",
          required: !u,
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
          // إسطبلي (العطل 52): مالك له خيل نشط: النوع للقراءة ومعه السبب والحل، والخادم يرفضه كذلك.
          ...(u ? { lock: (live: State) => memberTypeLocked(live.horses, live.users.find((x) => x.id === u.id) || u) ? errorText(new Error(MEMBER_TYPE_HAS_HORSES)) : "" } : {}),
          options: Object.entries({ ...roles, admin: message("deputyStableOwner") }).filter(([key]) => key !== "admin" || isPrimaryAdmin) as [string, string][],
        },
        // إسطبلي (الجولة ٣٣، ربط الوكيل): «وكيل المالك» يُربط بسجل مالك له حساب (الخادم يسمح للوكيل بسجل مربوط)، فتظهر له كل السجلات؛
        // وبقية الأنواع بالسجلات غير المربوطة (أو المربوطة بهذا العضو) كما كانت.
        {
          name: "ownerRecordId",
          label: message("linkToOwnerRecordOptional"),
          options: ownerLinkOptions(s.owners, "owner", u?.id),
          optionsFor: (v) => ownerLinkOptions(s.owners, v.role, u?.id),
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
      // إسطبلي (العطل 52): تغيير نوع العضوية يسأل قبل الحفظ (كان يتغيّر بضغطة).
      ask: (d) => u?.membershipApproved && d.role !== u.role ? message("memberTypeChangeAsk", { name: String(u.displayName || u.email || ""), from: memberType(u.role), to: memberType(d.role) }) : "",
      submit: (d) => member(u ? "update" : "create", u?.id, d),
    });
  // Keep only the horse identity; financial content is derived from the latest
  // ready state when displayed, never captured from a partial startup snapshot.
  const horseDetail = (h: Row) => setDetail({ title: h.name, horseId: h.id });
  const horseMonth = <label className="period">
    {message("accountMonth")}{" "}
    <MonthSelect label={message("horseAccountMonth")} min={months.min || undefined} max={months.max} value={month} onChange={setMonth} />
  </label>;
  const renderHorseDetail = (h: Row) => {
    const url = import.meta.env.VITE_PUBLIC_APP_URL;
    return (
        <>
          <HorsePhoto horse={h} large />
          {ownerId && can("horsePhoto") && h.ownerId === ownerId && h.status !== "archived" && <OwnerHorsePhoto horse={h} save={(photoURL) => act("horse.photo", h.id, { photoURL })} />}
          {/* إسطبلي (A-25): مالك الخيل ووكيله يختاران الشهر في البطاقة نفسها، فوق أرقامه. كان فوق القائمة، وليس في سطورها عندهما ما يتبعه. */}
          {!isStaff && horseMonth}
          {staffMonthWaiting ? <p className="muted" role="status">{staffMonthError || message("loading")}</p> : <HorseFinancialPanel
            state={ms}
            horse={h}
            mine={!!ownerId}
            month={month}
            staff={seesNet}
            balances={seesBalances}
            onOpenInventory={(name) => { setDetail(null); go("inventory"); setSearch(name); }}
          />}
          <dl>
            <dt>{message("owner")}</dt>
            <dd><bdi dir="auto">{h.ownerName || message("stableOwned")}</bdi></dd>
            <dt>{message("status")}</dt>
            <dd>{status[h.status] || h.status}</dd>
            <dt>{message("registration")}</dt>
            <dd>{displayIdentifier(h.registrationNum)}</dd>
            <dt>{message("entry")}</dt>
            <dd>{displayDate(h.entryDate)}</dd>
            {h.status === "archived" && h.exitDate && <>
              <dt>{message("departureDate")}</dt>
              <dd>{displayDate(h.exitDate)}{h.exitReason in EXIT_REASON_TEXT && <> · {h.exitReason === "other" && h.exitNote ? <bdi dir="auto">{h.exitNote}</bdi> : message(EXIT_REASON_TEXT[h.exitReason as keyof typeof EXIT_REASON_TEXT])}</>}</dd>
            </>}
            {/* إسطبلي (الجولة ٢٦، ح-14): بداية الاحتساب ثابتة، و«الاستحقاق» موعد أول دورة غير مسددة. */}
            {/* إسطبلي (A-12): خيل «ملك الإسطبل» بلا رسوم إيواء ولا موعد ولا أساس، كنموذجه (العطل 1). */}
            {!isPrivateHorse(h) && <>
              <dt>{message("boardingStartRow")}</dt>
              <dd>{h.accountAnchor || h.dueDate ? displayMonthName(businessDay(h.accountAnchor || h.dueDate).slice(0, 7)) : "—"}</dd>
              <dt>{message("earliestDueDate")}</dt>
              <dd>{displayDate(earliestDue(s, h, today())) || "—"}</dd>
              <dt>{message("boardingFeeDueDate")}</dt>
              <dd>{paymentTiming(h) === "start" ? message("boardingFeeDueStart") : message("boardingFeeDueEnd")}</dd>
              <dt>{message("currentBoardingFees")}</dt>
              {/* إسطبلي (الجولة ٣٠، ق-3): الرسوم السارية هذا الشهر، والجديدة المتفق عليها بشهر سريانها. */}
              <dd>{money(boardingTerms(h, today().slice(0, 7)).fee)} {message("currency")}
                {(() => { const next = scheduledFee(h, today());
                  return next && <small className="muted scheduled-fee"> · {message("scheduledFeeLine", { amount: displayAmount(next.fee), month: displayMonthName(next.month) })}</small>; })()}</dd>
              <dt>{message("boardingFeeBasis")}</dt>
              <dd>
                {h.billingPolicy === "per_day"
                  ? message("boardingFeeBasisByDays")
                  : message("boardingFeeBasisFullMonth")}
              </dd>
            </>}
          </dl>
          {/* إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع» لمالك الخيل حين يختار هو الموعد في هذا الإسطبل. */}
          {a && <TimingChangePanel state={s} horse={h} actor={a} act={act} ask={ask} />}
          {a && <HorseServicesPanel state={s} horse={h} actor={a} act={act} />}
          <p>{h.notes || message("noNotes2")}</p>
          <h3>{message("feedingPlanAndHorseSupplies")}</h3>
          {h.feeding?.length ? h.feeding.map((f:any,i:number)=>{const meal=(shownFeedItem(h,s.mealTypes,f.mealTypeId) as Row|undefined)||{id:f.mealTypeId,name:message("feedItem")};return <div className="sj-feed" key={i}><FeedingPlanSummary plan={f} meal={meal} month={month}/>{isStaff && <SkippedMeals horse={h} mealTypeId={meal.id} month={month}/>}{can("stockManage") && isStaff && month === today().slice(0,7) && (skipDates(h,meal).length ? <button className="button outline" onClick={()=>skipFeeding(h,meal)}>{message("skipDate")}</button> : <p className="muted small">{message("noMealToSkip")}</p>)}</div>;}) : <p className="muted">{message("noFeedingPlanSet")}</p>}
          {isStaff && h.feeding?.length > 0 && month !== today().slice(0,7) && <p className="muted small">{message("skipCurrentMonthOnly")}</p>}
          <CareLog state={s} horse={h} staff={isStaff} />
          <div className="qr">
            <QRCodeSVG
              value={
                url
                  ? `${url.replace(/\/$/, "")}/?horse=${encodeURIComponent(h.id)}`
                  : `Stably:horse:${h.id}` /* إسطبلي (الجولة ٢٨): بالاسم الإنجليزي الجديد؛ لا شيء يقرأ هذه البادئة (التطبيق يقرأ ?horse= فقط). */
              }
              size={150}
            />
            <small>
              {url ? message("horseProfileLinkSignInRequired") : message("horseId")}
            </small>
          </div>
          {isStaff && (
            <div className="actions">
              {h.status !== "archived" && can("expensesRecord") && (
                <Button
                  kind="outline"
                  onClick={() => {
                    setDetail(null);
                    // إسطبلي (الجولة ٣٢، A-18، الصف 108): «مصروف على الخيل»: تاريخ المصروف، و«على من؟»، و«من دفع قيمة الفاتورة للطبيب أو الجهة؟».
                    // «المالك دفعها مباشرة» يُحفظ في سجل الخيل للمعلومية بلا مبلغ (تكلفة 0). الحقول والطلب في app-rules.ts.
                    setForm({
                      title: message("AppText20", {value1: h.name}),
                      // إسطبلي (الجولة ٣٣): «من دفع قيمة الفاتورة…؟» أزرار اختيار (كان قائمة)؛ الخيارات والقيم والطلب كما هي.
                      // إسطبلي (G-10): مصروف بتاريخ قبل نقل ملكية الخيل: يُسأل على أي مالك يُسجَّل.
                      fields: horseExpenseFields(h, previousOwnerOf(h), () => String(liveHorse(h).ownerName || "")).map((f) => f.name === "paidBy" ? { ...f, choice: true } : f),
                      values: horseExpenseValues(today()),
                      lateEntry: { role: staffLedger ? "employee" : a?.role, day: (v) => v.incurredAt, free: (v) => v.paidBy === "owner_direct", reopen: can("monthReopen") ? act : undefined },
                      owners: { opened: openedOwners(s), on: horseExpenseOwners(h.id) },
                      ask: (v, requestId) => similarAsk(liveState.current, { kind: "expense", name: v.name, cost: v.paidBy === "owner_direct" ? 0 : v.cost, day: String(v.incurredAt || ""), horseIds: [h.id] }, requestId),
                      submit: (d, { requestId, ownership }) =>
                        execute({ action: "expense.save", data: { ...horseExpensePayload(h.id, d, previousOwnerOf(h)), ownership }, requestId }),
                    });
                  }}
                >
                  {message("addExpense")}
                </Button>
              )}
              {can("horsesEdit") && <Button
                kind="outline"
                onClick={() => {
                  setDetail(null);
                  horseForm(h);
                }}
              >
                {message("edit")}
              </Button>}
              {!can("horsesExit") ? null : h.status === "archived" ? (
                <Button onClick={() => {
                  // إسطبلي (D-125): تاريخ الرجوع إلزامي، من تاريخ الخروج إلى اليوم.
                  const returned = returnedByExit(s, h);
                  setDetail(null);
                  setForm({
                    title: message("restoreHorse"),
                    done: message("doneHorseReturned"),
                    fields: [{ name: "entryDate", label: message("horseReturnDate"), type: "date", required: true, min: String(h.exitDate || "").slice(0, 10), max: today(), hintFor: (v) => returnSessionsHint(s, h, String(v.entryDate || ""), undefined, a?.role) }],
                    note: [message("horseReturnNote"), ...(returned.length ? [message("horseReturnStock", { items: returned.map((x) => `${x.name} ${displayQuantity(x.amount)} ${unitInText(x.unit)}`).join(message("label")) })] : [])].join(" "),
                    values: { entryDate: today() },
                    submit: (d, { requestId }) => execute({ action: "horse.restore", id: h.id, requestId, data: { entryDate: d.entryDate, ownership: seenOwnership(s, [h.id]) } }),
                  });
                }}>
                  {message("restoreHorse")}
                </Button>
              ) : (
                <Button
                  kind="danger"
                  onClick={() => {
                    setDetail(null);
                    setForm({
                      title: message("checkHorseOut"),
                      done: message("doneHorseLeft"),
                      fields: [
                        {
                          name: "exitDate",
                          label: message("departureDate"),
                          type: "date",
                          required: true,
                          min: earliestExit(h),
                          max: today(),
                          // إسطبلي (مراجعة المحاسب، 9): ما يصير لخدمات مسجلة بعد التاريخ المختار، قبل الحفظ.
                          hintFor: (v) => exitSessionsHint(s, h, String(v.exitDate || ""), undefined, a?.role),
                        },
                        {
                          name: "exitReason",
                          label: message("reason"),
                          options: EXIT_REASONS.map((x): [string, string] => [x, message(EXIT_REASON_TEXT[x])]),
                          // بيع والخيل باقٍ في الإسطبل ليس خروجًا: يُغيَّر المالك من «تعديل».
                          hintFor: (v) => v.exitReason === "sale" ? message("exitSaleHint") : "",
                        },
                        { name: "exitNote", label: message("exitNoteLabel"), required: true, when: ["exitReason", "other"], hint: message("exitNoteHint") },
                        // إسطبلي (D-107): دافع رسوم شهر الخروج مقدّمًا: مالك الإسطبل يختار كل مرة.
                        {
                          name: "prepaidExit",
                          label: message("prepaidExitQuestion"),
                          required: true,
                          options: [
                            // إسطبلي (الجولة الخامسة، البند 23): الموظف لا يختار؛ يرى أن العملية لمالك الإسطبل أو نائبه (كالخادم، P-010).
                            ["", can("horsesWithBalance") ? message("chooseOption") : message("prepaidExitAdminOnly")],
                            ["credit", message("prepaidExitCredit")],
                            ["keep", message("prepaidExitKeep")],
                          ],
                          readOnly: !can("horsesWithBalance"),
                          hidden: (v) => !prepaidExit(s, h, v.exitDate, today()),
                          hintFor: (v) => {
                            const p = prepaidExit(s, h, v.exitDate, today());
                            return p ? message("prepaidExitHint", { month: displayMonthName(p.month), back: displayAmount(p.back + (p.covers || 0)) }) + (p.covers ? " " + message("prepaidExitCovers", { covers: displayAmount(p.covers) }) : "") : "";
                          },
                        },
                      ],
                      blocked: (v) => !can("horsesWithBalance") && !!prepaidExit(s, h, v.exitDate, today()),
                      note: message("theHorseSFinancialHistoryIsRetained"),
                      values: {
                        exitDate: today(),
                        exitReason: "customer_request",
                        exitNote: "",
                        prepaidExit: "",
                      },
                      submit: ({ prepaidExit: choice, ...d }, { requestId }) =>
                        execute({
                          action: "horse.checkout",
                          id: h.id,
                          requestId,
                          data: { ...d, ...(choice ? { prepaidExit: choice } : {}), ownership: seenOwnership(s, [h.id]) },
                        }),
                    });
                  }}
                >
                  {message("checkHorseOut")}
                </Button>
              )}
            </div>
          )}
          {/* إسطبلي (الجولة ٣٢، A-01 وA-02، الصفان 101 و154): آخر ما في البطاقة المفتوحة: «تسجيل دفعة» للإدارة والموظف، و«كشف الحساب والدفعات». */}
          {!isPrivateHorse(h) && seesAccounts && <HorseCardAccountActions canPay={canRecordPayment(a) && can("paymentsRecord")}
            onPay={() => collect(h, { fromCard: true, view: "pay" })} onStatement={() => collect(h, { fromCard: true })} />}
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
        history.replaceState(history.state, "", location.pathname);
      }
    }
  }, [a?.uid, a?.dataReady, s.horses.length]);
  // إسطبلي (المرحلة ٣): من جاء من «اطلب إيواء» في صفحة إسطبل يُفتح له نموذج طلب التسجيل بعد دخوله.
  useEffect(() => {
    const intent = afterEnter.get(stables.current);
    if (!a?.dataReady || !intent || route.name !== "home") return;
    // ينتظر «ما الجديد»، ولا ينتظر جولة التعريف: لا تُفتح لمن جاء لحجز أو طلب (tourWaits).
    if (releaseOpen || tourOpen || needsReleaseNotes(localStorage)) return;
    afterEnter.set("");
    if (staff(a) || previewing) return;
    // إسطبلي (الجولة ٣٢، C-39، الصف 177): مالك الخيل ووكيله لا يحجزان (ينسّقان بواتساب)؛ «احجز» يفتح لهما الخدمات وحجوزاتهما السابقة.
    if (intent === "book") { if (a.role === "visitor") setPushTab("book"); setTab("services"); return; }
    setTab("requests");
    newRequest(intent==="wait");
  }, [a?.uid, a?.dataReady, stables.current, releaseOpen, tourOpen, route.name]);
  // إسطبلي (D-130): مفتاح يغيّر ما يُقرأ يعيد فتح البيانات ويقفل النموذج المفتوح، فيُقال السبب.
  const lastReads = useRef({ who: "", reads: "" });
  useEffect(() => {
    if (!rawActor?.dataReady) return;
    const next = { who: [rawActor.uid, stables.current, rawActor.role].join("|"), reads: readsOf(rawActor.role, rawActor.switches || memberSwitches(rawActor)) }, was = lastReads.current;
    lastReads.current = next;
    if (was.who === next.who && was.reads !== next.reads) setToast(message("mcChanged"));
  }, [rawActor?.uid, rawActor?.dataReady, rawActor?.switches, stables.current]);
  // إسطبلي (الجولة ٣٢، A-01، الصف 101): الكشف المفتوح من بطاقة الخيل يحفظ البطاقة، وإغلاقه يعيد فتحها.
  const accountReturn = useRef<string | null>(null);
  const collect = (h: Row, open: { fromCard?: boolean; view?: "statement" | "pay"; owner?: string } = {}) => {
    // إسطبلي (D-130): كشف متوقف عن العضو لا يُفتح من المهام ولا من التنبيه، إلا لمن يسجّل الدفعات منه.
    if (!seesAccounts) { setToast(message("mcOffHere")); return; }
    accountReturn.current = open.fromCard ? h.id : null;
    setDetail(null);
    setAccountView(open.view || "statement"); setSavedReceipt(null); setSavedPayment(undefined);
    setAccountDirty(false); setAccountLeave(null);
    setAccountOwner(open.owner && open.owner !== String(h.ownerId ?? "") ? open.owner : undefined);
    setAccountHorseId(h.id);
  };
  /** إغلاق الكشف: يسأل «تجاهل ما كتبته؟» إن كان في نموذج الدفعة مدخلات، ويعيد البطاقة التي فُتح منها. */
  function closeAccount(discard = false): boolean {
    if (busy) return false;
    if (accountDirty && !discard) { setAccountLeave(""); return false; }
    const back = accountReturn.current ? s.horses.find((h) => h.id === accountReturn.current) : undefined;
    accountReturn.current = null;
    setAccountDirty(false); setAccountLeave(null); setAccountHorseId(null);
    if (back) horseDetail(back);
    return true;
  }
  /** إسطبلي (الجولة ٣٢، B-27، الصف 102): إغلاق النموذج (زر الرجوع، Escape، رجوع المتصفح وأندرويد): لا أثناء الحفظ، ويسأل «تجاهل ما كتبته؟» إن كان معدّلًا. */
  function closeForm(discard = false): boolean {
    if (busy) return false;
    if (formIsDirty && !discard) { setFormLeave(true); return false; }
    setFormIsDirty(false); setFormLeave(false); setForm(null);
    return true;
  }
  // كل نموذج جديد يبدأ غير معدّل وبلا سؤال.
  useEffect(() => { setFormIsDirty(false); setFormLeave(false); }, [form]);
  // إسطبلي (D-130): كشف مفتوح يتوقف عن العضو يُغلق.
  useEffect(() => { if (a?.dataReady && !seesAccounts) setAccountHorseId(null); }, [a?.dataReady, seesAccounts]);
  // إسطبلي (الجولة ٣٢، A-08، الصف 157): زر «كشف الحساب والدفعات» في الرئيسية وفي «خيلي» دالة واحدة.
  const openOwnerStatement = () => {
    const first = statements.find(row => row.due > 0)?.horse || statements[0]?.horse || s.horses.find(h => h.ownerId === ownerId && !isPrivateHorse(h));
    if (first) collect(first);
    else { setIncomeTab("pending"); go("income"); }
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
    if (step.action === "account" && horse && horse.status !== "private") { accountReturn.current = null; setAccountView("statement"); setAccountOwner(undefined); setAccountHorseId(horse.id); }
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
  const switchingForPush = useRef(""), askedForPush = useRef<ReturnType<typeof pendingPush>>(undefined);
  /** يفتح وجهة الإشعار المضغوط. `cleared`: أُغلق ما فوق الشاشة (ولا يُغلق شيء لإشعار ينتظر الدخول، أو لحساب آخر). */
  const followPush = useRef((_cleared: boolean) => {});
  followPush.current = (cleared) => {
    const target = pendingPush();
    if (!target) return;
    // تُحسب من جديد بعد جواب «تجاهل ما كتبته؟».
    const destination = pushDestination(target, {
      uid: stables.uid || "", current: stables.current, memberships: stables.list,
      ready: !!rawActor?.dataReady, role: rawActor?.role, messages: !!rawActor && switchAllows(rawActor, "messages"),
    });
    if (destination.action === "wait") return;
    if (destination.action === "discard") { consumePush(); switchingForPush.current = ""; return; }
    if (!cleared) { clearForPush.current(target); return; }
    if (destination.action === "switch") {
      if (switchingForPush.current !== target.stableId) {
        switchingForPush.current = target.stableId;
        selectStable(target.stableId);
      }
      return;
    }
    consumePush();
    switchingForPush.current = "";
    if (destination.action === "invite") { navigate(destination.path); return; }
    navigate("/"); setPreview(null); setDetail(null); setForm(null); setAccountHorseId(null); setAccountMenuOpen(false);
    if (destination.action === "feedback") { setFeedbackOpen(true); return; }
    go(destination.page);
    if (destination.page === "services") setPushTab(destination.tab);
  };
  // إسطبلي (العطل 58): كل نافذة مفتوحة تُغلق قبل فتح صفحة الإشعار (كان البلاغ المفتوح يبقى فوقها)، وما فيه كتابة يسأل أولًا. «متابعة الكتابة» تترك
  // الضغطة، والإشعار محفوظ في صفحة «الإشعارات».
  const clearForPush = useRef((_target: NonNullable<ReturnType<typeof pendingPush>>) => {});
  clearForPush.current = (target) => {
    if (askedForPush.current === target) return;
    if (tourOpen) closeTour();
    askedForPush.current = target;
    accountReturn.current = null;
    const answered = () => { if (askedForPush.current === target) askedForPush.current = undefined; };
    leaveScreen(() => { answered(); followPush.current(true); }, () => { answered(); if (pendingPush() === target) consumePush(); });
  };
  useEffect(() => {
    followPush.current(false);
    return watchPushOpen(() => followPush.current(false));
  }, [stables.uid,stables.current,stables.list,rawActor?.dataReady,rawActor?.role]);
  // إسطبلي (العطل 64): رابط الدعوة وصفحة الإسطبل من واتساب أو غيره يفتحان هنا (الرابط الذي فتح التطبيق يصل بالحدث نفسه). بلا دخول تبقى الدعوة مفتوحة
  // حتى يدخل، ولو أغلق أندرويد التطبيق بينهما (openInvite).
  const followLink = useRef((_url: string) => {});
  followLink.current = (url) => {
    const path = appLinkPath(url, shareOrigin());
    if (path) leaveScreen(() => { openInvite.keep(path); if (tourOpen) closeTour(); navigate(path); });
  };
  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return;
    const kept = openInvite.read();
    if (kept && location.pathname === "/") navigate(kept);
    const handle = NativeApp.addListener("appUrlOpen", ({ url }) => followLink.current(url));
    return () => { void handle.then((h) => h.remove()); };
  }, []);
  const routeBefore = useRef(route.name);
  useEffect(() => {
    if (routeBefore.current === "invite" && route.name !== "invite") openInvite.clear();
    routeBefore.current = route.name;
  }, [route.name]);
  // إسطبلي (D-127): ما وصل والتطبيق مفتوح يظهر أعلى الشاشة: من صندوق الإسطبل المفتوح، أو إشعار جهاز لا صندوق له فيه (الدعوة، وإسطبل آخر).
  const [arrival, setArrival] = useState<{ key: string; title: string; body: string; open: () => void } | null>(null);
  type AlertTarget = { page: string; horseId?: string; ownerKey?: string; mealTypeId?: string; channel?: string };
  // إسطبلي (العطل 58): التنبيه يفتح صفحته بعد إغلاق ما فوقها. ما يبقى في صفحة «الإشعارات» نفسها لا يغلق نافذة الرد المفتوحة منها.
  const openAlert = (target: AlertTarget) => target.page === "notifications" ? go("notifications") : void leaveScreen(() => showAlert(target));
  const showAlert = (target: AlertTarget) => {
    setDetail(null);setAccountMenuOpen(false);
    // أحداث الطلبات والحجوزات بوجهة إشعار الجوال نفسها، وقرار الصفحة العامة يفتح محررها.
    if(["bookings","schedule","requests","my_requests"].includes(target.page)){
      const to=pushDestination({userId:stables.uid || "",stableId:stables.current || "",page:target.page},
        {uid:stables.uid || "",current:stables.current,memberships:stables.list,ready:!!rawActor?.dataReady,role:rawActor?.role});
      if(to.action==="open"){go(to.page);if(to.page==="services")setPushTab(to.tab);}
      return;
    }
    if(target.page==="public_page"){if(rawActor && switchAllows(rawActor,"publicPage"))openPublicPage();return;}
    if(target.page === "members"){if(rawActor && (rawActor.role==="admin" || switchAllows(rawActor,"membersManage")))go("members");return;}
    if(target.page === "feedback"){
      if (rawActor && switchAllows(rawActor, "messages")) setFeedbackOpen(true);
      else go("notifications");
      return;
    }
    if(target.page === "update"){
      const channel=target.channel === "beta" ? "beta" : "stable";
      if(appUpdates.channel === channel)appUpdates.check();else appUpdates.setChannel(channel);
      go("more");return;
    }
    // إسطبلي (T-040): إشعار الدفعة عند مالك الخيل ووكيله يفتح صفحة حسابه، كإشعار الجوال (push-navigation).
    if(target.page==="income" && (rawActor?.role==="owner" || rawActor?.role==="viewer")){go("income");return;}
    if(target.page === "income" && target.horseId){const horse=s.horses.find(h=>h.id===target.horseId);if(horse){go("income");collect(horse,{owner:target.ownerKey});}}
    else {go("inventory");if(target.mealTypeId)setSearch(s.mealTypes.find(m=>m.id===target.mealTypeId)?.name || "");}
  };
  const notifications = useStaffNotifications(rawActor, openAlert, stables.uid, rawActor?.dataReady ? rawState.mealTypes : undefined, alert => {
    const text = alertTextFor(alert, direction === "ltr" ? "en" : "ar");
    setArrival({ key: alert.id, title: text.title, body: text.body, open: () => {
      // الرد على سؤال يُقرأ كاملًا في صفحة الإشعارات.
      if (alert.kind === "feedback_resolved") leaveScreen(() => go("notifications")); else void notifications.open(alert);
    } });
  });
  useEffect(() => watchPushReceived(({ title, body, data }) => {
    if (title && showsForegroundPush(data, { uid: stables.uid || "", current: stables.current, ready: !!rawActor?.dataReady }))
      setArrival({ key: data.page + ":" + (data.entityId || Date.now()), title, body: body || "", open: () => openPush(data) });
  }), [stables.uid, stables.current, rawActor?.dataReady]);
  useEffect(() => setArrival(null), [stables.uid, stables.current]);
  const arrivalNotice = arrival && <ArrivalNotice key={"arrival:" + arrival.key} title={arrival.title} body={arrival.body}
    onOpen={() => { arrival.open(); setArrival(null); }} onDismiss={() => setArrival(null)} />;
  // إسطبلي (العطل 63): ما فُتحت صفحته يُشال من درج الجوال، عند فتحها وعند العودة للتطبيق وهي مفتوحة. والدعوة المفتوحة بأي إسطبل.
  const trayPage = route.name === "invite" ? "invite" : route.name !== "home" || !rawActor?.dataReady ? "" : feedbackOpen ? "feedback" : tab;
  useEffect(() => {
    if (!androidPush) return;
    const clear = () => {
      if (document.visibilityState !== "visible") return;
      void finishDetach().catch(() => {});
      const topics = trayTopics(trayPage, rawActor?.role === "admin" || rawActor?.role === "employee");
      if (topics.length) void clearTray(topics, trayPage === "invite" ? "" : stables.current || "", trayPage === "notifications").catch(() => {});
    };
    clear();
    document.addEventListener("visibilitychange", clear); window.addEventListener("online", clear);
    return () => { document.removeEventListener("visibilitychange", clear); window.removeEventListener("online", clear); };
  }, [trayPage, stables.current, rawActor?.role]);
  const openPage = (page: string) => {
    if (page === "stables" || page === "directory") { navigate("/stables"); return; }
    const fresh = route.name !== "home", fromStables = route.name === "stables" && !!a && !isMainTab(a.role, page);
    const under = fromStables && !browserStep.current ? { page, tab, history: [...pageHistory.current], under: underDirectory.current } : null;
    if (fresh) navigate("/");
    // إسطبلي (الجولة ٣٣ الإصلاح، D-02): «تسجيل الدخول» يفتح وضع الدخول دائمًا وينسى نية «إسطبل» السابقة.
    if (page === "login") { startIntent.set(""); setLoginRegister(false); setLoginOpen(true); return; }
    if (page === "welcome") { closeLogin(); return; }
    go(page, fresh);
    pageHistory.current=[];
    underDirectory.current = under;
    if (fromStables) browserStep.current?.markDirectory(page);
  };
  const directoryPage = route.name === "stable" || route.name === "stables";
  /** زر البدء في الصفحة الرئيسية قبل الدخول: الزائر إلى الدليل، وغيره إلى تسجيل الدخول. */
  const startFrom = (audience: "stable" | "owner" | "visitor") => {
    if (audience === "visitor") return navigate("/stables");
    startIntent.set(audience); setLoginRegister(audience === "stable"); setLoginOpen(true);
  };
  // إسطبلي (الجولة ٣٣ الإصلاح، D-02): من أغلق نافذة الدخول بلا دخول تُنسى نيته (كما في الدليل)، فلا تفتح البوابة بعد دخول لاحق «أنشئ إسطبلك» بدل «اختر الإسطبل».
  const closeLogin = () => { startIntent.set(""); setLoginOpen(false); };
  const navigation = (a || authPhase === "signed-out") &&
    <RoleNavigation role={a?.role} active={directoryPage ? (a ? "stables" : "directory") : a ? tab : loginOpen ? "login" : "welcome"} onOpen={openPage}/>;
  // إسطبلي: قرار أمجد (البند ٢ في ui-fixes-queue): لا نقطة في آخر العناوين.
  const titles: Record<string, string> = {
    // إسطبلي (الجولة ٢٥): توحيد المسميات: عنوان الصفحة باسم زرها في الشريط (القاموس)؛ «الإسطبل في لمحة» صار السطر العلوي، و«المصروفات» قسم داخل «المالية».
    dashboard: message("home"),
    horses: isStaff ? message("horses") : message("myHorses"),
    inventory: message("inventory"),
    // إسطبلي (الجولة ٣٢، A-09): مالك الخيل لا يرى «الدفعات المستلمة» (لفظ الإسطبل)؛ صفحته «كشف الحساب والدفعات».
    income: isStaff ? message("paymentsReceived") : FINANCE.ownerStatement,
    requests: isStaff ? message("requests2") : message("myRequests"),
    reports: message("reports"),
    expenses: message("finance"),
    members: message("members"),
    controls: message("mcTitle"),
    owners: message("owners"),
    more: message("myAccount"),
    activity: message("activityLog"),
    notifications: message("notifications"),
    services: message("servicesBookings2"),
    bookings: message("myBookings"),
  };
  // إسطبلي (الجولة ٢٩، مراجعة م-2): الموظف لا يُعدّ له طلب يراجعه مالك الإسطبل وحده.
  const pending = requestsToReview(s.registrationRequests, a?.role);
  // إسطبلي (الجولة ٣٢، C-14 وV-14): عدد «الطلبات» من دالة واحدة في الشريحة و«حسابي» وسجل العمليات.
  const requestCount = requestsCount(s, a?.role);
  const listed = tab === "requests" ? listedRequests(s.registrationRequests) : [];
  // إسطبلي (العطلان 32 و54): قبول دعوة أو إيقاف عضو يغيّر قائمة الدعوات: تُحدَّث لحالها مع وصول العضوية أو سطر السجل.
  const inviteChanges = s.users.map((u) => `${u.id}:${u.role}:${!!u.disabled}:${!!u.deleted}`).sort().join() + "|" + s.activities.filter((l) => /^(member|invite)\./.test(l.action)).length;
  // إسطبلي (عطل 114): تنبيه الحجوزات الملغاة تحت رأس الصفحة، فلا ينزل الرأس بصورته إلى نصف الشاشة.
  const heading = (subtitle: string, button?: ReactNode, flaps?: ReactNode) => (<>
    <div className="section-heading">
      <div>
        {subtitle && subtitle !== titles[tab]?.replace(/\.$/, "") && <p className="eyebrow">{subtitle}</p>}
        <h1 className={(titles[tab] || "").length > 13 ? "is-long" : undefined}>{titles[tab]}</h1>
      </div>
      {button}
      {flaps}
    </div>
    {a && a.dataReady !== false && !isStaff && <StoppedBookingNotices actor={a} bookings={s.bookings} />}
  </>);
  // إسطبلي (T-141): أقسام المالية ألسنة في رأس الصفحة. نفس الأزرار وترتيبها وشروطها (D-070، P-048، D-143).
  const financeFlaps = isStaff && ["expenses","income","reports"].includes(tab) && <div className="tabs sj-flaps" role="group" aria-label={message("financeSections")}>
    {([...(can("expensesRecord")?[["expenses",message("expenses")]]:[]),...(can("statementsView")?[["income",message("paymentsReceived")]]:[]),...(isAdmin && can("financeReports")?[["reports",message("reports")]]:[])]).map(([key,label])=>
      <button key={key} aria-pressed={tab===key} className={tab===key?"selected":""}
        onClick={()=>{if(key==="income"){setIncomeTab("collected");setLateOnly(false);}go(key);}}>{label}</button>)}
  </div>;
  const searchBox = (
    <label className="search">
      <Search size={19} />
      <input
        aria-label={message("search")}
        placeholder={message(tab === "inventory" ? "searchByItemName" : tab === "members" ? "searchMembers" : tab === "owners" ? "searchByOwnerNameOrPhone" : "searchByHorseOrOwner")}
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />
    </label>
  );
  // سرج (T-141، D-144): الدليل صفحة كاملة مثل الباقي: نفس الجرس والإسطبل وقائمته. ونوافذ القائمة تُرسم داخل الإسطبل، فيُرجع إليه قبل فتحها.
  const leaveLayer = () => { if (a && route.name !== "home") openPage(homeTab(a.role)); };
  const menuGo = (page: string) => { if (route.name === "home") go(page); else openPage(page); };
  const accountBar = a && (
          <div className="header-actions">
            <button
              className="icon-button"
              aria-label={message(notifications.unread > 0 ? "alertsUnread" : "alerts")}
              onClick={() => menuGo("notifications")}
            >
              <Bell size={21} />
              {/* إسطبلي (الجولة ٣٢، A-24، الصف 186): نقطة الجديد لكل عضو تصله الإشعارات، لا للفريق وحده. */}
              {notifications.unread > 0 && <i />}
            </button>
            <StableButton name={stableName} logo={card?.logo || ""} ready={cardReady} member={a.displayName} membership={ownMembership}
              open={accountMenuOpen} onToggle={() => setAccountMenuOpen(!accountMenuOpen)} />
          </div>
  );
  const accountMenu = accountMenuOpen && a && (
        <>
          <button
            className="account-menu-backdrop"
            aria-label={message("closeAccountMenu")}
            onClick={() => setAccountMenuOpen(false)}
          />
          <nav className="account-popover" aria-label={message("moreAccountOptions")}>
            <div className="account-menu-profile"><span className="account-profile-avatar">{a.photoURL ? <img src={a.photoURL} alt="" referrerPolicy="no-referrer"/> : a.displayName.charAt(0)}</span><div><strong><bdi dir="auto">{a.displayName}</bdi></strong><small>{ownMembership}</small></div><button className="account-close" aria-label={message("closeMenu")} onClick={()=>setAccountMenuOpen(false)}><X size={18}/></button></div>
            {canPreview(rawActor, isPlatformAdmin) && (previewing /* مؤقت: تبديل المستخدم */
              ? <button onClick={()=>{leaveLayer();switchUser(null);}}><Users size={18}/><span>{message("backToMyAccount")}</span><ChevronLeft size={16}/></button>
              : <button onClick={()=>{leaveLayer();setAccountMenuOpen(false);setDetail({title:message("switchUser"),content:<PreviewSwitcher state={rawState} role={ownType} current={preview} onPick={switchUser} onBack={()=>switchUser(null)}/>});}}><Users size={18}/><span>{message("switchUserTemporarily")}</span><ChevronLeft size={16}/></button>)}
            {isStaff && <h3>{message("stableManagement")}</h3>}
            {isStaff && <button onClick={()=>menuGo("owners")}><Users size={18}/><span>{message("owners")}</span><ChevronLeft size={16}/></button>}
            {isStaff && <button onClick={()=>menuGo("requests")}><ClipboardList size={18}/><span>{message("requests2")}</span><ChevronLeft size={16}/></button>}
            {seesMembers && <button onClick={()=>menuGo("members")}><Users size={18}/><span>{message("members")}</span><ChevronLeft size={16}/></button>}
            {/* إسطبلي (العطل 13): لا «سجل العمليات» للزائر: القواعد لا تسمح له بقراءته فكان فارغًا دائمًا، وعملياته كلها في «حجوزاتي» و«طلباتي». */}
            {showsActivityLog(a.role) && can("activityLog") && <button onClick={()=>menuGo("activity")}><History size={18}/><span>{message("activityLog")}</span><ChevronLeft size={16}/></button>}
            <h3>{message("contact")}</h3>
            {can("messages") && !previewing && <button onClick={()=>menuGo("notifications")}><Send size={18}/><span>{message("notifyMembers")}</span><ChevronLeft size={16}/></button>}
            <button onClick={()=>menuGo("notifications")}><Bell size={18}/><span>{message("notifications")}</span><ChevronLeft size={16}/></button>
            {can("messages") && <button onClick={()=>{leaveLayer();setAccountMenuOpen(false);setFeedbackOpen(true);}}><MessageSquareText size={18}/><span>{message("reportsInbox")}</span><ChevronLeft size={16}/></button>}
            {!previewing && <button onClick={()=>{leaveLayer();setAccountMenuOpen(false);setReportOpen(true);}}><Flag size={18}/><span>{message("sendAReport")}</span><ChevronLeft size={16}/></button>}
            <h3>{message("accountAndHelp")}</h3>
            <button onClick={()=>menuGo("more")}><SlidersHorizontal size={18}/><span>{message("accountDetailsAndSettings")}</span><ChevronLeft size={16}/></button>
            {stables.list.length > 1 && !previewing && <button onClick={()=>{leaveLayer();setAccountMenuOpen(false);selectStable(null);}}><Repeat size={18}/><span>{message("switchStable")}</span><ChevronLeft size={16}/></button>}
            <button onClick={()=>{leaveLayer();setAccountMenuOpen(false);setHelpOpen(true);}}><BookOpen size={18}/><span>{message("help")}</span><ChevronLeft size={16}/></button>
            <button onClick={()=>{leaveLayer();startTour();}}><Compass size={18}/><span>{message("appTour")}</span><ChevronLeft size={16}/></button>
            <button onClick={()=>{setAccountMenuOpen(false);navigate("/stables");}}><MapPin size={18}/><span>{message("stableDirectory")}</span><ChevronLeft size={16}/></button>
            <p className="session-note"><ShieldCheck size={16}/>{message("signInSessionSaved")} {countPhrase(7, "day", true)}</p>
            <button onClick={()=>{leaveLayer();void logout();}}><LogOut size={18}/><span>{message("signOut")}</span><ChevronLeft size={16}/></button>
          </nav>
        </>
  );
  // إسطبلي (المرحلة ٣): مسارات ما قبل الدخول تُعرض لأي أحد (دليل الإسطبلات بلا تسجيل دخول)،
  // ولا تنتظر فتح إسطبل. لا تُعرض فيها أي بيانات داخلية.
  // إسطبلي: حساب لم يؤكَّد بريده يقف هنا في كل المسارات: لا إسطبل يُفتح ولا طلب يذهب للخادم قبل التأكيد.
  if (!a && authPhase === "unverified") return <VerifyEmailScreen email={stables.email} theme={theme} issue={authIssue || undefined} />;
  if (route.name !== "home")
    return <LayerRoutes key={route.name === "privacy" || route.name === "terms" ? route.name : "public"}
      route={route} navigation={route.name === "platform" ? undefined : navigation} site={site} mobile={siteMobile}
      onHome={a ? () => openPage(homeTab(a.role)) : undefined}
      onAccount={a && route.name !== "platform" ? () => openPage("more") : undefined}
      account={route.name === "stables" && accountBar} accountMenu={route.name === "stables" && accountMenu}
      theme={theme}
      session={{ uid: stables.uid || "", email: stables.email, signedIn: !!stables.uid && authPhase !== "signed-out", restoring: authPhase === "restoring" && !stables.uid, stables: stables.list, membershipsReady: stables.membershipsReady === true, current:stables.current, disabledStableIds: stables.disabledStableIds }}
      platform={<PlatformAdmin key={stables.uid} email={stables.email} uid={stables.uid || ""} onLogout={() => void logout().then(() => navigate("/", true))} onStables={isPlatformAdmin && stables.list.length ? () => { startIntent.set(""); setStableViewUid(stables.uid!); selectStable(null); navigate("/"); } : undefined} />}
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
  if (choosing) return <>{arrivalNotice && <div className={`app clear-light theme-${theme}`} style={{ display: "contents" }} dir={direction}>{arrivalNotice}</div>}<StableGate
    deviceAlerts={androidPush ? <><button className="stable-gate-link" disabled={notifications.busy} onClick={() => void (notifications.enabled ? notifications.disable() : notifications.enable())}><Bell size={19} aria-hidden="true" /> {notifications.enabled ? message("turnOffNotificationsOnThisDevice") : message("enableInvitationNotificationsOnThisDevice")}</button>{notifications.error && <p className="notice error" role="alert">{notifications.error}</p>}</> : undefined}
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
  /></>;
  return (
    <AllowContext.Provider value={can}>
    <div className={`app clear-light theme-${theme}`} style={brandAccentStyle(theme)} dir={direction}>
      {!a && <ConstructionBanner />}
      {!online && (
        <div className="offline" role="status">
          {message("youReOfflineReconnectAndTryAgain")}
        </div>
      )}
      {/* إسطبلي (العطل 30): عاد النت والبيانات ما زالت تُحدَّث: المعروض آخر ما اكتمل، والحفظ ينتظر. */}
      {online && heldLong && (
        <div className="offline" role="status">
          {message("updatingShownData")} {authIssue && <button type="button" className="text-link" onClick={retryLoginSession}>{message("retry")}</button>}
        </div>
      )}
      {/* إسطبلي: ما دامت البيانات التجريبية موجودة يظهر هذا الشريط لكل من يرى الإسطبل من الإدارة والملاك. */}
      {a?.dataReady && s.settings.some((x) => x.sampleData === true) && (
        <div className="sample-banner" role="status">
          {message("sampleDataRecordsMarkedAsSamplesAre")}{isAdmin ? message("clearThemInStableDetails") : ""}
        </div>
      )}
      <DarkHeader />
      <header>
        <div className="brand">
          {/* إسطبلي (الجولة ٣٠، طلب أمجد ٢ ديسمبر «الشعار مقصوص»): الشعار المعتمد الكامل للداخل والزائر (كانت العلامة المقصوصة).
              ثم بطلبه ٣ ديسمبر: الشعار أول عنصر في الرأس دائمًا ورابط يرجع للصفحة الرئيسية (الزائر إلى ‎/‎ كرابط «الرئيسية» في الموقع،
              والداخل إلى أول تبويب في شريطه). ثم بقراره ٢٤ ديسمبر (D-135): الشعار وحده هنا، وشعار الإسطبل واسمه في الطرف الثاني (StableButton). */}
          <BrandHomeLink onHome={a ? () => openPage(homeTab(a.role)) : undefined} />
        </div>
        {a ? (
          accountBar
        ) : authPhase==="signed-out" ? (site ? (
          // إسطبلي: في المتصفح قبل الدخول رأس موقع: روابط، مفتاح اللغة، الدخول، ودعوة واحدة؛ وعلى الجوال زر ☰ يفتحها في قائمة.
          <SiteBar current="home" mobile={siteMobile} onLogin={() => { startIntent.set(""); setLoginRegister(false); setLoginOpen(true); }} onStart={() => { startIntent.set("stable"); setLoginRegister(true); setLoginOpen(true); }} />
        ) : (
          <button className="header-login" onClick={() => { setLoginRegister(false); setLoginOpen(true); }}>
            {message("memberSignIn")} <ArrowUpLeft size={16} />
          </button>
        )) : <span className="muted small">{message("restoreAccount")}</span>}
      </header>
      {accountMenu}
      {previewing && preview && <PreviewBanner target={preview} onBack={() => switchUser(null)} />}
      <main ref={mainRef} onFocusCapture={pageField("touched")} onInputCapture={pageField("changed")} onChangeCapture={pageField("changed")}>
        {!a && authPhase!=="signed-out" ? (
          <section className="card session-restoring" dir={direction} role="status" aria-live="polite">
            <ShieldCheck size={28}/>
            <h1>{authPhase==="blocked"?message("unableToOpenAccount"):message("restoringYourAccount")}</h1>
            {authPhase==="waiting" && <p>{message("waitingForAConnectionToVerifyYour")}</p>}
            {(authPhase==="waiting"||authPhase==="blocked") && <>
              {authIssue && <p className="notice error">{authIssue}</p>}
              {/* إسطبلي (الجولة ٣٢، V-02): «إعادة المحاولة» الفعل الرئيسي، و«تسجيل الخروج» ثانوي. */}
              <button className="button gold" onClick={()=>retryLoginSession()}>{message("retry")}</button>
              <button className="button outline" onClick={()=>void logout()}>{message("signOut")}</button>
            </>}
          </section>
        ) : !a ? (
          <>
            {/* إسطبلي: قبل الدخول: في المتصفح الموقع (عريضًا أو بتخطيط الجوال)، وفي التطبيق شاشة الترحيب كما هي. */}
            {site
              ? <LandingWide mobile={siteMobile} onStart={startFrom} onAbout={() => navigate("/about")} />
              : <Landing onStart={startFrom} onAbout={() => navigate("/about")} />}
            {/* إسطبلي: التذييل الغني في آخر الصفحة الرئيسية للموقع (ومثله في كل صفحة عامة). */}
            {site && <SiteFooter sample mobile={siteMobile} />}
          </>
        ) : (
          <div className="content" data-page={tab} data-role={a.role}>
            {!isMainTab(a.role,tab) && <button type="button" className="page-back" onClick={pageBack}><ArrowRight size={15} aria-hidden="true" /> {message("back")}</button>}
            {a.dataReady === false && (
              <section className="card" role="status">
                {message("loadingStableRecords")}
              </section>
            )}
            {a.dataReady !== false && tab === "dashboard" && (
              <>
                {heading(ownerId ? message("welcome2") + a.displayName.trim().split(/\s+/)[0] : message("stableAtAGlance"))}
                {/* إسطبلي (الجولة ٣٢، V-17، الصف 178): وكيل المالك يرى عمّن يعمل. */}
                {agentFor && <p className="muted agent-for">{message("agentForOwner", { name: agentFor })}</p>}
                {ownerId && s.registrationRequests.some(r=>r.ownerId===ownerId && r.status==="awaiting_owner_approval") &&
                  <section className="card silver-feature"><h2>{message("awaitingYourApproval")}</h2><button className="button" onClick={()=>go("requests")}>{message("reviewOffers")}</button></section>}
                {ownerId && noHorses && <OwnerNoHorses onRequest={() => newRequest()}/>}
                {ownerId && a.dataReady && !noHorses && <OwnerDueCard rows={[...statements, ...transferredDues]} onStatement={openOwnerStatement}/>}

                {/* إسطبلي: وضع التجربة لمشرف المنصة في إسطبله (طلب أمجد): بيانات تجريبية وتبديل المستخدم في مكان ظاهر. */}
                {canPreview(rawActor, isPlatformAdmin) && !previewing && (
                  <section className="card trial-card" aria-label={message("demoMode")}>
                    <h2>{message("demoMode")}</h2>
                    <p className="muted small">{message("onlyThePlatformAdministratorSeesThisAdd")}</p>
                    <button type="button" className="button outline" onClick={() => setDetail({ title: message("switchUser"), content: <PreviewSwitcher state={rawState} role={ownType} current={preview} onPick={switchUser} onBack={() => switchUser(null)} /> })}>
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
                    {can("stockManage") && <button onClick={()=>go("inventory")}><b>{displayNumber(urgentStock.length)}</b><span className="chip-label">{message("urgentInventoryAlerts")}</span><SackIcon size={20} /></button>}
                    {can("statementsView") && <button onClick={()=>{setIncomeTab("pending");setLateOnly(true);go("income");}}><b>{displayNumber(new Set(followUp.collections.overdue.map(r=>r.ownerId || s.horses.find(h=>h.id===r.horseId)?.ownerId || r.horseId)).size)}</b><span className="chip-label">{message("ownersOverdue")}</span><PeopleIcon size={20} /></button>}
                    <button onClick={()=>go("requests")}><b>{displayNumber(requestCount)}</b><span className="chip-label">{message("requests")}</span><InboxIcon size={20} /></button>
                    <button onClick={()=>{go("services");setPushTab("today");}}><b>{displayNumber(pendingServicesThrough(s,inventoryDay).length)}</b><span className="chip-label">{message("servicesToConfirm")}</span><CalendarIcon size={20} /></button>
                  </div>
                  {/* الجولة تفتحها: خطوتها تشير إلى بطاقات المهام نفسها. */}
                  <details className="follow-up-group" open={tourOpen || undefined}>
                    <summary>{message("todaySTaskDetails")}</summary>
                    <TodayActions followUp={seesAccounts ? followUp : { ...followUp, collections: { ...followUp.collections, overdue: [], dueToday: [] }, collectionTotals: { ...followUp.collectionTotals, overdue: 0, dueToday: 0 } }}
                      stockItems={urgentStock.map(item => ({ id:item.id, name:item.name,
                        message:item.currentStock <= 0 ? message("outOfStock") : item.currentStock <= item.minThreshold ? message("alertLevelReached") : message("insufficientForToday") }))}
                      showTotal={seesAccounts}
                      onHorse={(id, owner) => { const horse = s.horses.find(row => row.id === id); if (horse) collect(horse, { owner }); }}
                      onInventory={id => { go("inventory"); setStockItem(id); }}
                      onRequests={() => go("requests")} />
                  </details>
                  {can("expensesRecord") && <UnpaidLink rows={unpaid} incomplete={!!unpaidError} admin={seesNet} onOpen={() => { go("expenses"); setUnpaidOnly(true); }} />}
                  <AccountReview followUp={followUp} onObservation={item => {
                    if (item.entity === "horse" && can("horsesEdit")) {
                      const horse = s.horses.find(row => row.id === item.id);
                      if (horse) horseForm(horse);
                    } else if (item.code === "stock_use_unpriced" && can("stockValue")) {
                      const used = unpricedUse(s).find(row => row.id === item.id);
                      if (used) priceUse(used);
                    } else if (item.entity === "meal" && can("stockManage")) {
                      const meal = s.mealTypes.find(row => row.id === item.id);
                      if (meal) mealForm(meal);
                    } else if (item.entity === "expense" && can("expensesRecord")) {
                      setMonth(item.period || inventoryDay.slice(0,7));
                      setExpenseTab("other");
                      go("expenses");
                      requestAnimationFrame(() => document.getElementById("expense-" + item.id)?.focus());
                    } else {
                      setDetail({ title: item.name, content: <>
                        <p>{item.message}</p>
                      </> });
                    }
                  }} />
                </section>}
                {/* إسطبلي (الجولة ٣٣، V-19): بطاقة «ابدأ بإضافة أول خيل» في HomeFinance (الواجهة ٢)، وزرها يفتح نموذج «إضافة خيل». */}
                {isStaff && <HomeFinance stock={<StockOverview items={s.mealTypes} needs={stockNeeds} runway={stockRunway} onItem={id=>{go("inventory");setStockItem(id);}}/>} state={s} month={inventoryDay.slice(0,7)} admin={isAdmin}
                  onUnpriced={() => go("inventory")} onReports={()=>go("reports")} onAddHorse={can("horsesEdit") ? addHorse : undefined} />}
                {/* إسطبلي (الجولة ٣٢، C-31، الصف 150): «بانتظار موافقتك» ← «المستحق حتى اليوم» ← «خدمات اليوم» ← بطاقات «خيلي» ← واتساب. */}
                {ownerId && !noHorses && <OwnerToday state={s} ownerId={ownerId} day={inventoryDay} onServices={()=>go("services")}/>}
                {ownerId && !noHorses && <OwnerHorseCards state={s} ownerId={ownerId} month={inventoryDay.slice(0,7)} day={inventoryDay} onOpen={()=>go("horses")}/>}
                {ownerId && s.settings[0]?.whatsapp && <a className="button outline" target="_blank" rel="noopener noreferrer" href={whatsappShareUrl(message("helloIHaveAQuestionAboutMy"),s.settings[0].whatsapp)}>{message("contactTheStableOnWhatsapp")}</a>}
                {!isStaff && !ownerId && <CollectionHistory state={s}/>}
              </>
            )}
            {tab === "horses" && (
              <>
                {heading(
                  ownerId ? message("AppText16", {value1: displayNumber(active.filter(horse => horse.ownerId === ownerId).length), value2: displayNumber(openRequests(s.registrationRequests.filter(request => request.ownerId === ownerId)).length)}) : message("AppText15", {value1: displayNumber(active.length)}),
                  isStaff && can("horsesEdit") ? (
                    <button
                      className="round-add"
                      aria-label={message("addHorse")}
                      onClick={addHorse}
                    >
                      <Plus />
                    </button>
                  ) : undefined,
                )}
                {ownerId && <CollectionHistory state={s} ownerId={ownerId}/>}
                {/* إسطبلي (D-021): خيل انتقل لمالك جديد وبقي على المالك القديم مبلغ منه. */}
                {ownerId && <TransferredHorses state={s} ownerId={ownerId}/>}
                {ownerId && <div className="actions owner-actions">
                  {can("boardingRequest") && <Button onClick={()=>newRequest()}><Plus aria-hidden="true" /> {message("registerHorse")}</Button>}
                  <Button kind="outline" onClick={()=>go("requests")}>{message("myRequests")}</Button>
                  <Button kind="outline" onClick={openOwnerStatement}>{FINANCE.ownerStatement}</Button>
                </div>}
                {searchBox}
                {isStaff && can("ownersEdit") && (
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
                {isStaff && horseMonth}
                {isStaff && (
                  <div className="svc-chips horse-filters" role="group" aria-label={message("showHorses")}>
                    {horseFilterChips([...horseFigures.values()], seesNet, shownHorseFilter, !staffMonthWaiting && seesBalances).map(({ id, count }) => (
                      <button type="button" key={id} aria-pressed={shownHorseFilter === id} onClick={() => setHorseFilter(id)}>
                        {message(HORSE_FILTER_TEXT[id])} <bdi dir="ltr">{displayNumber(count)}</bdi></button>
                    ))}
                  </div>
                )}
                {isStaff&&<label className="field"><span>{message("byOwner")}</span><select aria-label={message("byOwner")} value={horseOwner} onChange={e=>setHorseOwner(e.target.value)}><option value="all">{message("allOwners")}</option><option value="private">{message("stableHorses")}</option>{[...new Set(s.horses.filter(h=>h.status!=="private").map(h=>h.ownerName).filter(Boolean))].map(name=><option key={name} value={name}>{name}</option>)}</select></label>}
                {visibleHorseRows.map((h) => {
                  // إسطبلي (العطل 9): «المتبقي حتى نهاية الشهر» بالرقم نفسه في بطاقة الخيل المفتوحة والرئيسية.
                  const cached = horseFigures.get(h.id);
                  const f = cached?.finance ?? withMonthBalance(horseFinance(ms, h, month), ms, h, month, today());
                  return (
                    <button
                      className="horse-card card financial-horse-card"
                      key={h.id}
                      onClick={() => horseDetail(h)}
                    >
                      <div className="sj-shot">
                        <HorsePhoto horse={h} />
                        <div className="sj-name">
                          <h2><bdi dir="auto">{h.name}</bdi></h2>
                          <span className="pill">
                            {status[h.status] || h.status}
                          </span>
                          {isStaff && <p><bdi dir="auto">{h.ownerName || message("stableOwned")}</bdi></p>}
                        </div>
                      </div>
                      <div>
                        {isStaff && staffMonthWaiting ? <p className="muted small">{staffMonthError || message("loading")}</p> : isStaff && (() => {
                          // إسطبلي (الجولة ٣٠، قرار أمجد ٢ ديسمبر): اسم الشهر مرة واحدة فوق الأرقام، والأرقام شبكة عمودين:
                          // التسمية صغيرة فوق والمبلغ تحتها في سطر واحد لا ينكسر. وفي البطاقة الضيقة (٣٢٠) عمود واحد: التسمية تلتف والمبلغ لا.
                          const card = horseCardFigures(f, month, seesNet, seesBalances);
                          return card.rows.length > 0 && (
                            <span className="horse-finance-line">
                              <small className="horse-finance-month">{card.heading}</small>
                              <span className="horse-figures">
                                {card.rows.map(([label, value]) => <span className={"horse-figure" + (label === message("balanceThroughMonthEnd") ? " is-main" : "")} key={label}>
                                  <span className="horse-figure-label">{label}</span>
                                  <b className="horse-figure-amount">{money(value)}</b>
                                </span>)}
                              </span>
                            </span>
                          );
                        })()}
                        {seesNet && (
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
                              // إسطبلي (الجولة ٣٢، A-21، الصف 60): «صافي الخيل فائض / عجز {المبلغ}» و«توازن» بلا مبلغ.
                              : f.margin < 0
                                ? `${FINANCE.result} ${horseNetText(f.margin)}${!f.complete ? message("atLeastIncompleteCost") : ""}`
                                : !f.complete
                                  ? message("incompleteCost")
                                  : `${FINANCE.result} ${horseNetText(f.margin)}`}
                          </p>
                        )}
                        {!isPrivateHorse(h) && seesBalances && (() => {
                          // إسطبلي (فحص TestSprite D3): «القادم» من horseStatement كالكشف ورئيسية المالك، بكامل بنود أول موعد
                          // (كان من أفق نهاية الشهر فيُسقط إيواء الشهر القادم: «القادم 200» والكشف «القادم 1,700» في التاريخ نفسه).
                          const { late, dueToday, upcoming: future, incurred } = cached?.statement ?? horseStatement(s, h, today());
                          return (
                            <b className={`small ${late ? "value-negative" : dueToday ? "value-warning" : "muted"}`}>
                              {accountToDateText(late, dueToday, future.length ? displayUpcoming(future) : "", incurred, today().slice(0, 7))}
                            </b>
                          );
                        })()}
                      </div>
                      <ChevronLeft />
                    </button>
                  );
                })}
                {/* إسطبلي (الجولة ٣٣، A-23): إسطبل بلا خيل (بلا بحث ولا تصفية) يرى «لا خيل بعد» وزر الإضافة لمن يضيف الخيل اليوم،
                    أو «طلب إيواء» لمالك الخيل ووكيله؛ ومع بحث أو تصفية تبقى «لا توجد خيل تطابق البحث والتصفية». */}
                {!visibleHorseRows.length && (horseListEmpty({ rows: visibleHorseRows.length, search, archived, horseFilter: shownHorseFilter, horseOwner }) === "none" ? <>
                  <Empty text={message("noHorsesYet")} />
                  {isStaff ? can("horsesEdit") && <Button kind="gold" onClick={addHorse}>{message("addHorse")}</Button>
                    : ownerId && can("boardingRequest") ? <Button kind="gold" onClick={() => newRequest()}>{message("boardingRequest")}</Button> : null}
                </> : (
                  <Empty text={message("noHorsesMatchYourSearchAndFilters")} />
                ))}
              </>
            )}
            {tab === "requests" && (
              <>
                {heading(
                  isStaff
                    ? message("fromRequestToOwnerApproval")
                    : message("trackYourHorseRegistration"),
                  // إسطبلي (C-41): الزر مكتوب كزر «خيلي»؛ كان «+» بلا كلمة.
                  !isStaff && can(a?.role === "visitor" ? "visitBoarding" : "boardingRequest") ? <button className="button" data-tour="boarding-request" onClick={() => newRequest()}><Plus aria-hidden="true" /> {message("horseRegistrationRequest")}</button> : undefined,
                )}
                {/* إسطبلي (الجولة ٣٢، C-14): الفريق يرى «لا توجد طلبات حاليًا» وحدها حين كل أقسام الصفحة فارغة. */}
                {isStaff && requestsPageEmpty(s) && <Empty text={message("noRequestsRightNow")} />}
                {isStaff && !requestsPageEmpty(s) && <PendingBookings state={s} stableName={name} act={act}/>}
                {/* إسطبلي (العطل 33): كل الأنواع في قائمة واحدة، وما ينتظر قرارًا أولها (كان طلب موعد الدفع المعلّق تحت كل المنتهية). */}
                {listed.map((r) => r.requestType==="service_add" ? <ServiceRequestCard key={r.id} request={r} actor={a} act={act} ask={ask} horse={s.horses.find(h=>h.id===r.horseId)} service={s.services.find(x=>x.id===r.serviceId)}/>
                    : r.requestType==="timing_change" ? <TimingRequestCard key={r.id} request={r} actor={a} ask={ask}/> : (
                    <section className="card" key={r.id}>
                      <div className="spread">
                        <h2><bdi dir="auto">{r.horseName}</bdi></h2>
                        <div className="pills">
                          {r.waitlist && <span className="pill">{message("waitingList")}</span>}
                          <span
                            className={`pill ${r.status === "rejected" ? "red" : ""}`}
                          >
                            {boardingRequestStatus(r, !isStaff)}
                          </span>
                        </div>
                      </div>
                      <p className="muted">
                        <bdi dir="auto">{r.ownerName}</bdi> {message("age")} <bdi dir="auto">{shownAge(r.age)}</bdi> · {status[r.requestType]}
                      </p>
                      {/* إسطبلي: الإدارة ترى بريد صاحب الطلب لتتواصل معه (الزائر لا يحمل غير اسم Google). */}
                      {isStaff && s.users.find((u) => u.id === r.ownerId)?.email && (
                        <p className="muted small">{message("email")} <bdi dir="ltr" className="ltr">{s.users.find((u) => u.id === r.ownerId)!.email}</bdi></p>
                      )}
                      {r.registrationNum && (
                        <p>{message("registrationNumber")} {displayIdentifier(r.registrationNum)}</p>
                      )}
                      {r.notes && <p><bdi dir="auto">{r.notes}</bdi></p>}
                      {offeredFee(r) && (
                        <div className="big-number">
                          {money(r.boardingFee)} <small>{message("sarMonthly")}</small>
                        </div>
                      )}
                      {/* إسطبلي (الجولة ٢٧): موعد الاستحقاق المحفوظ في الطلب (موعد الإسطبل أو اختيار مالك الخيل) يظهر في الطلب والعرض. */}
                      {["start", "end"].includes(r.paymentTiming) && (
                        <p className="muted small">{message("offerDueTiming", { timing: message(r.paymentTiming === "start" ? "boardingFeeDueStart" : "boardingFeeDueEnd") })}</p>
                      )}
                      {/* إسطبلي (D-142): مالك الخيل يشوف أول مبلغ وتاريخه قبل ما يفتح نافذة الموافقة. */}
                      {!isStaff && r.status === "awaiting_owner_approval" && boardingOfferMonth(r, today()) && (
                        <p className="notice offer-first-amount">{boardingOfferMonth(r, today())}</p>
                      )}
                      <RequestServicesSummary request={r} />
                      {r.status === "awaiting_owner_approval" && offerVersion(r) > 1 && <p className="muted small">{message("offerRevisedNote")}</p>}
                      {r.supervisorNotes && (
                        <p className="notice">{r.supervisorNotes}</p>
                      )}
                      {returnedText(r) && <p className="notice">{returnedText(r)}</p>}
                      {/* إسطبلي (P-087): عرض أُرسل ثم عاد يعدّله مالك الإسطبل أو نائبه؛ والمراجعة الأولى للموظف كذلك. */}
                      {can("requestsReview") && (isAdmin || (isStaff && !r.reviewedAt)) &&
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
                      {/* إسطبلي (C-21، P-087): الإسطبل يعدّل عرضًا أرسله ما دام صاحبه لم يرد. */}
                      {isAdmin && r.status === "awaiting_owner_approval" && can("requestsReview") && !previewing && (
                        <Button kind="outline" onClick={() => setDetail({ title: message("editOffer") + " · " + r.horseName,
                          content: <RequestReviewForm state={s} request={r} act={act} onDone={() => setDetail(null)} /> })}>{message("editOffer")}</Button>
                      )}
                      {r.status === "pending" && !isStaff && !previewing && <WithdrawRequest request={r} ask={ask}/>}
                      {!isStaff && r.status === "awaiting_owner_approval" && (<>
                        {can(a?.role === "visitor" ? "visitBoarding" : "boardingRequest") && <Button
                          kind="gold"
                          onClick={() => setDetail({ title: message("approveAndRegisterHorse2"),
                            content: <AcceptOffer request={r} live={() => liveState.current.registrationRequests.find((x) => x.id === r.id)} today={today} visitor={a.role === "visitor"} act={act} onDone={() => setDetail(null)} /> })}
                        >
                          {message("approveAndRegisterHorse")}
                        </Button>}
                        <Button kind="outline" onClick={()=>confirm(message("declineBoardingOffer"),<><bdi dir="auto">{r.horseName}</bdi> · {message("thisClosesTheRequestWithoutRegisteringThe")}</>,()=>execute({action:"request.accept",id:r.id,data:{decision:"decline",expectedOffer:offerVersion(r)}}),{danger:true,done:message("doneOfferDeclined")})}>{message("declineOffer")}</Button>
                      </>)}
                    </section>
                  ))}
                {!isStaff && !listed.length && (
                  <Empty text={message("youHaveNoRegistrationRequestsYet")} />
                )}
              </>
            )}
            {tab === "services" && a && (a.role === "visitor"
              // إسطبلي (الجولة ٣٣، C-15): طريق مباشر للزائر إلى «طلب إيواء» أسفل صفحة الخدمات (كان من «حجوزاتي» ← «طلباتي» ← «+» وحده).
              ? <>{heading(message("bookAStableVisit"))}<BookingFlow state={s} actor={a} act={act} mode="visitor" />
                {!previewing && can("visitBoarding") && <Button kind="outline" onClick={() => { go("requests"); newRequest(); }}>{message("boardingRequest")}</Button>}</>
              // إسطبلي (الجولة ٣٣): عنوان الصفحة باسمها في القاموس «الخدمات والحجوزات» للفريق أيضًا.
              : <>{heading(message("servicesBookings2"))}{ownerId && <AddServiceRequest state={s} actor={a} act={act}/>}<ServicesPage key={pushTab} initialTab={pushTab} stableName={name} state={s} actor={a} act={act} /></>)}
            {tab === "bookings" && a?.role === "visitor" && <>{heading(message("yourStableVisits"))}<MyBookings state={s} act={act} /><Button kind="outline" onClick={() => go("requests")}>{message("myRequests")}</Button></>}
            {tab === "notifications" && <>{heading("")}{!previewing && !isStaff && <button className="button" onClick={()=>setReportOpen(true)}>{message("sendAReportOrCommentToThe")}</button>}<NotificationsPanel key={(stables.current||"")+":"+a.uid} notifications={notifications} canCompose={can("messages") && !previewing} readOnly={!!previewing} membership={membershipRoleLabel({role:a.role,primary:isPrimaryAdmin})} users={s.users} lateOwners={(followUp?.collections.overdue || []).map(r=>r.ownerId || s.horses.find(h=>h.id===r.horseId)?.ownerId)}/></>}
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
                {s.mealTypes.some(listedItem) && searchBox}
                <UnpricedUse state={s} onPrice={can("stockValue") ? priceUse : undefined}/>
                {s.mealTypes.some(listedItem) ? <>
                  <InventoryDashboard needs={stockNeeds}/>
                  <StockOverview items={filtered(s.mealTypes,["name"])} needs={stockNeeds} runway={stockRunway} detail onItem={setStockItem}/>
                </> : <section className="card"><p>{message("noItemsRecorded")}</p><Button kind="gold" onClick={() => mealForm()}>{TERMS.registerItem}</Button></section>}
                {s.mealTypes.filter(m=>listedItem(m) && m.id===stockItem && !form && !detail).map((m) => (
                  <Modal title={m.name} key={m.id} close={()=>setStockItem("")}>
                    <div className="spread">
                      <span>{message("inventoryStatus")}</span>
                      {/* إسطبلي (العطل 55): صنف سليم بلا شارة: كانت تُرسم فارغة لأن نمطها يغلب hidden. */}
                      {!(m.currentStock>m.minThreshold && stockNeeds.items.find(i=>i.id===m.id)!.shortage<=0 && !stockNeeds.items.find(i=>i.id===m.id)!.unscheduled.length) && <span
                        className={`pill ${stockItemToBuy(m, stockNeeds.items.find(i => i.id === m.id)) ? "red" : ""}`}
                      >
                        {m.currentStock < 0 ? message("shortageToVerify") : m.currentStock === 0 ? message("outOfStock") : stockItemNeedsPurchase(m.currentStock, stockNeeds.items.find(i => i.id === m.id)) ? message("purchaseNeeded") : stockNeeds.items.find(i => i.id === m.id)!.unscheduled.length ? message("incompleteSchedule") : m.currentStock <= m.minThreshold ? message("low") : ""}
                      </span>}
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
                    <UnpricedUse state={s} itemId={m.id} onPrice={can("stockValue") ? priceUse : undefined}/>
                    {m.feedBatches && <div className="notice"><p>{message("valueOfPricedStockOnHand")} {money(batchStockValue(m).value)} {message("sarOldestBatchUsedFirst")}</p>
                      {m.feedBatches.filter((b:any)=>b.remaining>0).map((b:any)=><p key={b.id}>{b.unvalued?message("unpricedStock"):message("purchaseBatch")}: {displayQuantity(b.remaining)} <Unit value={m.unit} /> · {b.unvalued?message("valueAwaitingApproval"):message("AppText11", {value1: money(b.remainingCents/100)})}
                        {b.unvalued && can("stockValue") && <Button kind="outline" onClick={()=>valueOpening(m,b.id)}>{message("approveStockValue")}</Button>}</p>)}
                    </div>}
                    <div className="actions">
                      {/* إسطبلي (الجولة ٣٣، B-07): صنف حالته «يحتاج شراء»: زر «شراء» في نافذته يفتح نموذج الشراء نفسه (purchase) كزر القائمة.
                          (الجولة ٣٣ الإصلاح، المراجع ٧): وكذلك ما «نفد» أو بنقص للتحقق أو بلغ حد التنبيه: الشرط stockItemToBuy نفسه الذي يلوّن الحالة ويعدّ «للشراء». */}
                      {stockItemToBuy(m, stockNeeds.items.find(i => i.id === m.id)) && <Button kind="gold" onClick={() => purchase(m)}>{message("buy")}</Button>}
                      <Button kind="outline" onClick={() => reconcileStock(m)}>{m.autoFeedingFrom ? message("reconcileActualQuantity") : message("confirmStockAndEnableDeductions")}</Button>
                    </div>
                    <div className="text-actions">
                      <button onClick={() => mealForm(m)}>{message("editItem")}</button>
                      {/* إسطبلي (B-14): لا صرف من صنف متوفره أقل من أصغر كمية تُصرف (0.01): كان الزر يفتح نموذجًا لا يُحفظ أبدًا. */}
                      {m.currentStock >= 0.01 && <button onClick={() => move(m, "remove")}>{message("exceptionalUse")}</button>}
                      <button
                        onClick={() =>
                          setDetail({
                            title: message("movements") + m.name,
                            content: (
                              <>
                                {stockMovements(s.inventoryTransactions, m.id)
                                  .map((t) => (
                                    <div className="record" key={t.id}>
                                      <b>
                                        {stockMovement(t).label}{t.movementKind === "feeding" && t.feedingDate ? " " + displayDate(t.feedingDate) : ""}{" "}
                                        {Number(t.amount) > 0 && <><bdi dir="ltr">{stockMovement(t).sign}{displayQuantity(t.amount)}</bdi> <Unit value={t.unit || m.unit} /></>}
                                      </b>
                                      <p>{t.reason || message("noNotes")}</p>
                                      {t.movementKind === "purchase" && (
                                        <p>
                                          {t.payLater ? <>{message("invoiceTotal")}: {money(t.total)} {message("currency")} · {message("purchaseDateLabel")} {displayDate(t.paidAt)}</> : <>{message("totalPaid2")} {money(t.total)} {message("sarPaymentDate")} {displayDate(t.paidAt)}</>}
                                        </p>
                                      )}
                                      {t.movementKind === "purchase_correction" && <>
                                        <p>{message("purchaseCorrectionFrom")} {displayQuantity(t.previousQuantity)} {message("to")} {displayQuantity(t.correctedQuantity)} <Unit value={t.unit} /> {message("from")} {money(t.previousTotal)} {message("to")} {money(t.correctedTotal)} {message("currency")}</p>
                                        <p className="small muted">{message("purchasedOn")} {displayDate(t.paidAt)} · {t.closedPeriodSettlement ? message("AppText10", {value1: displayMonth(t.settlementPeriod)}) : message(s.inventoryTransactions.find((x) => x.id === t.originalPurchaseId)?.payLater ? "invoiceUpdated" : "expenseAndPaymentUpdated")}{t.stockCountPreserved ? message("reconciledQuantitySaved") : ""}</p>
                                      </>}
                                      {t.movementKind === "purchase" && t.latestCorrectionId && <p className="small muted">{message("originalPurchaseRetainedReviewItsLinkedCorrections")}</p>}
                                      {t.movementKind === "purchase" && purchaseAction(t)}
                                      <small>
                                        {displayDateTime(t.createdAt)}{" "}
                                        {message("balance")} {displayQuantity(t.balance)} <Unit value={t.unit || m.unit} />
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
                      {/* إسطبلي (الجولة ٣٢، B-12، الصف 161): «حذف» يُخفى حين يرفضه الخادم (متوفر غير صفر أو في برنامج تغذية خيل). */}
                      {canDeleteMealType(s, m.id) && <button
                        className="danger-text"
                        onClick={() =>
                          confirm(
                            message("deleteItem"),
                            message("youCanDeleteAnItemWhenIts"),
                            () => execute({ action: "meal.delete", id: m.id }),
                            { danger: true, done: message("doneItemDeleted") },
                          )
                        }
                      >
                        {message("delete")}
                      </button>}
                    </div>
                  </Modal>
                ))}
              </>
            )}
            {isAdmin && tab==="reports" && <>
              {heading("", undefined, financeFlaps)}
              <MonthSelect label={message("reportMonthLabel")} min={accountingStart(s).slice(0,7)||undefined} max={inventoryDay.slice(0,7)} value={month} onChange={setMonth}/>
              {/* إسطبلي (الجولة ٣٣، B-06): الشهر الجاري: سطر الإقفال التلقائي تحت العنوان، وزر «حفظ تقرير الشهر» ظاهر خارج الطي. */}
              {/* (الجولة ٣٣ الإصلاح): السطر والزر بشرط واحد monthReportOpen: لا يقول «مفتوح» لشهر حُفظ تقريره أو أُقفل. */}
              {month === inventoryDay.slice(0, 7) && monthReportOpen(s, month) && <p className="small muted report-auto-lock">{message("theCurrentMonthIsOpenItWill")}</p>}
              {monthReportOpen(s, month) &&
                <Button kind="outline" onClick={saveMonthReport}>{message("saveMonthlyReport")}</Button>}
              <MonthResult state={s} month={month} report onUnpriced={() => go("inventory")}/>
              <HorseNetReport state={s} month={month}/>
              <IncomeStatement state={s}/>
              {reportForecast && <CashForecast forecast={reportForecast}/>}
              <CollectionHistory state={s} through={monthEnd(month)}/>
              {/* إسطبلي (الجولة ٣٣، B-06): زر الحفظ أعلاه خارج الطي، فلا يُكرَّر داخل «تقرير الشهر» (admin يتحكم بزر الحفظ وحده هناك). */}
              <MonthlyReports
                        state={s}
                        month={month}
                        admin={false}
                        onExport={(saved,format)=>runExport(()=>format==="PDF"?exportPdf(s,month,saved,card?.logo):exportSavedExcel(s,month,saved))}
                        onSave={saveMonthReport}
                        onReopen={isAdmin && can("monthReopen") ? reopenMonth : undefined}
                        onReclose={isAdmin && can("monthReopen") ? recloseMonth : undefined}
                      />
              <div className="actions">
                        <Button kind="outline" onClick={() => runExport(() => exportExcel(s, month))}><Download size={17} />{message("reportFileFor", { format: "Excel", month: displayMonthName(month) })}</Button>
                        <Button kind="outline" onClick={() => runExport(() => exportPdf(s, month, undefined, card?.logo))}><Download size={17} />{message("reportFileFor", { format: "PDF", month: displayMonthName(month) })}</Button>
                      </div>
            </>}
            {tab === "income" && (
              <>
                {heading(
                  isStaff ? message("trackDuesAndRecordPayments") : message("horseBoardingRecords"), undefined, financeFlaps,
                )}
                {/* إسطبلي (الجولة ٣٢، B-08): منتقي الشهر في الصفحة نفسها، بحدود التقارير. */}
                <label className="period">
                  {message("periodShown")}{" "}
                  <MonthSelect label={message("month")} min={accountingStart(s).slice(0,7)||undefined} max={inventoryDay.slice(0,7)} value={month} onChange={setMonth}/>
                </label>
                {/* إسطبلي (D-128، P-039): والموظف يرى مجموع الدفعات المستلمة في الشهر، من الدفعات التي يراها أصلًا. */}
                <div className="income-summary sj-patch"><Stitch />
                  {/* إسطبلي (الجولة ٣٢، A-09): مالك الخيل يقرأ «دفعاتي». */}
                  <span>{isStaff ? message("paymentsReceivedIn") : FINANCE.payments + " ·"} {displayMonth(month)}</span>
                  <strong className={bigSize(money(receipts.total))}>
                    <Amount value={receipts.total} currency={false} /> <small className="sj-cur">{message("currency")}</small>
                  </strong>
                </div>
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
                    {/* إسطبلي (الجولة ٣٣، B-09): التبويب الداخلي «سندات الشهر»؛ زر القسم وعنوانه «الدفعات المستلمة». */}
                    {isStaff ? message("monthReceiptsTab") : FINANCE.payments}
                  </button>
                </div>
                {/* إسطبلي (الجولة ٣٢، B-51): من «مستحقات الملاك المتأخرة» في الرئيسية: المتأخر وحده، و«الكل» يعيد القائمة كاملة. */}
                {incomeTab === "pending" && isStaff && lateOnly && <div className="tabs late-filter" role="group" aria-label={message("ownersOverdue")}>
                  <button className="selected" aria-pressed="true">{message("ownersOverdue")}</button>
                  <button aria-pressed="false" onClick={() => setLateOnly(false)}>{message("all")}</button>
                </div>}
                {incomeTab==="collected" && isStaff && <section className="card"><h2>{message("visitorPayments")}</h2>
                  {receipts.visitors.map(({account,row:p,day,cents,settled})=><p key={account.id+":"+p.id+(settled?":settled":"")}><bdi dir="auto">{account.displayName}</bdi> · {displayDate(day)} · {money(cents/100)} {message("currency")}{settled?" · "+message("correctionAdjustment"):p.void?" · "+message("cancelled"):""}</p>)}
                  </section>}
                {incomeTab === "pending"
                  ? [...statements, ...transferredDues].filter(row => [row.horse.name,row.ownerName].some(text => String(text || "").includes(search)) && (!lateOnly || !isStaff || row.late > 0))
                    .map(row => <CollectionCard key={row.horse.id + ":" + (row.previous ? row.ownerName : "")} row={row} owner={!!ownerId} open={ownerId && row.previous ? undefined : () => collect(row.horse, { owner: row.ownerKey })} />)
                  : (() => {
                    const received = receipts.owners;
                    const rows = filtered(received, ["horseName", "ownerName"]).slice().reverse().map((i) => (
                      // إسطبلي (الجولة ٣٢، B-10): اسم الخيل أول سطر السند في هذه القائمة وحدها.
                      <ReceiptDetails receipt={i} key={i.id} showHorse expenses={s.expenses}>
                        {a?.role === "admin" && !i.cashAdjustment && <Button kind="outline" onClick={() => {
                          const horse = s.horses.find(h => h.id === i.horseId);
                          if (horse) collect(horse, { owner: String(i.ownerId || "") });
                        }}>{FINANCE.ownerStatement}</Button>}
                      </ReceiptDetails>
                    ));
                    const empty = !received.length && <Empty text={message("noPaymentsReceivedYet")} />;
                    // إسطبلي (الجولة ٣٢، V-06): دفعات الملاك تحت «دفعات ملاك الخيل»، لا تحت بطاقة «دفعات الزوار».
                    return isStaff ? <section className="card owner-payments"><h2>{message("horseOwnerPayments")}</h2>{rows}{empty}</section> : <>{rows}{empty}</>;
                  })()}
              </>
            )}
            {tab === "expenses" && isStaff && unpaidOnly && followUp && (
              <>
                {heading(message("recordOperatingExpenses"), undefined, financeFlaps)}
                {unpaidWaiting && !unpaidError ? <p className="muted" role="status">{message("loading")}</p> : <UnpaidExpenses rows={unpaid} incomplete={unpaidError} onRetry={() => setStaffMonthErrors({})} admin={seesNet} onAll={() => setUnpaidOnly(false)}
                  onPay={(row) => payExpense(s.expenses.find((e) => e.id === row.expenseId) || { id: row.expenseId, name: row.name }, row.period)} />}
              </>
            )}
            {tab === "expenses" && isStaff && !(unpaidOnly && followUp) && (
              <>
                {heading(
                  message("recordOperatingExpenses"),
                  <button
                    className={"round-add" + (expenseMonthClosed ? " is-locked" : "")}
                    aria-label={message("addExpense")}
                    hidden={expenseTab !== "other"}
                    aria-disabled={expenseMonthClosed || undefined}
                    aria-describedby={expenseMonthClosed && expenseLockShown === month ? "expense-month-locked" : undefined}
                    onClick={() => expenseMonthClosed ? setExpenseLockShown(month) : expenseForm()}
                  >
                    <Plus />
                  </button>,
                  financeFlaps,
                )}
                <label className="period">
                  {message("periodShown")}{" "}
                  <MonthSelect
                    label={message("expenseMonth")}
                    min={months.min || undefined}
                    max={months.max}
                    value={month}
                    onChange={setMonth}
                  />
                </label>
                {expenseMonthClosed && expenseLockShown === month && expenseTab === "other" && (
                  <p className="notice warning" id="expense-month-locked" role="alert">
                    {message("expenseMonthClosedAdd", { month: displayMonthName(month) })}
                  </p>
                )}
                {expenseSummary && <section className="card expense-total sj-patch"><Stitch /><span>{message("salariesAndOperations")}</span><strong className={bigSize(money(expenseSummary.other))}><Amount value={expenseSummary.other} currency={false} /> <small className="sj-cur">{message("currency")}</small></strong>
                  <span className="sj-meter sj-split" aria-hidden="true"><i style={{ flexGrow: Math.max(0, expenseSummary.salary) }} /><i style={{ flexGrow: Math.max(0, expenseSummary.other - expenseSummary.salary) }} /></span><div className="spread small"><span><span>{message("salaries")}</span> <b>{money(expenseSummary.salary)} <small className="sj-cur">{message("currency")}</small></b></span><span><span>{message("operations")}</span> <b>{money(expenseSummary.other-expenseSummary.salary)} <small className="sj-cur">{message("currency")}</small></b></span><span><span>{message("stockPurchases2")}</span> <b>{money(expenseSummary.invoicePurchases)} <small className="sj-cur">{message("currency")}</small></b></span></div></section>}
                <div className="expense-tabs" role="tablist" aria-label={message("expenseTypes")}>
                  <button id="expenses-other" role="tab" aria-selected={expenseTab === "other"} aria-controls="expenses-other-panel" onClick={()=>setExpenseTab("other")}>{message("otherExpenses")}</button>
                  <button id="expenses-stock" role="tab" aria-selected={expenseTab === "stock"} aria-controls="expenses-stock-panel" onClick={()=>setExpenseTab("stock")}>{message("stockPurchases")}</button>
                </div>
                <div id="expenses-stock-panel" role="tabpanel" aria-labelledby="expenses-stock" hidden={expenseTab !== "stock"}>
                  {can("stockManage") && <section className="card stock-purchase-entry"><div className="actions wrap">{s.mealTypes.filter(listedItem).map(m=><Button key={m.id} kind="outline" onClick={()=>purchase(m)}>{message("buy")} <bdi dir="auto">{m.name}</bdi></Button>)}</div>{!s.mealTypes.some(listedItem)&&<p>{message("addAnInventoryItemToSeeIts")}</p>}</section>}
                  {dues.length > 0 && <section className="card">
                    <div className="spread"><h2>{message("supplierDues")}</h2><strong>{money(dues.reduce((n, x) => n + Math.round(x.remaining * 100), 0) / 100)} {message("currency")}</strong></div>
                    {dues.map((x) => <div key={x.bill.id}><p>{message("buy")} <bdi dir="auto">{x.bill.mealName}</bdi> · {displayDate(x.bill.incurredAt)}</p>{supplierPayment(x)}</div>)}
                  </section>}
                  <h2>{message("recordedPurchases")} {displayMonth(month)}</h2>
                  {purchases.bills.map(({purchase:t,quantity,total,amount})=>{
                    const due = t.payLater ? dues.find((x) => x.bill.stockTransactionId === t.id) : undefined;
                    return <section className="card" key={t.id}>
                      <div className="spread"><h2>{message("buy")} {t.mealName}</h2><span className="pill">{message(!due ? "paidInFull" : due.paid > 0 ? "supplierPartlyPaid" : "supplierUnpaid")}</span></div>
                      <p>{message("quantity")} {displayQuantity(quantity)} <Unit value={t.unit} /></p>
                      <div className="spread"><span>{message(amount===total?(t.payLater?"invoiceTotal":"totalPaid"):"countedThisMonth")}</span><b>{money(amount)} {message("currency")}</b></div>
                      {amount!==total&&<p className="notice small">{message("purchaseCorrectedTotal",{amount:money(total)})}</p>}
                      <p className="muted small">{message(t.payLater ? "purchaseDateLabel" : "purchaseAndPaymentDate")} {displayDate(t.paidAt)}</p>
                      <p className="muted small">{message("periodCovered")} {displayMonth(purchasePeriod(t.paidAt))}{!t.costPeriod?message("previousRecordWithOriginalDate"):message("firstToLastDayOfTheMonth")}</p>
                      {t.latestCorrectionId&&<p className="small">{message("correctedTheOriginalRecordAndReasonAre")}</p>}
{t.payLater && s.expensePayments.filter((p) => p.expenseId === t.expenseId && !p.purchaseAdjustment).map((p) => <p className={"small" + (p.status === "void" ? " void-payment" : " muted")} key={p.id}>
  {message("supplierPaid", { amount: money(p.amount), date: displayDate(p.paidAt) })}
  {can("expensesAmend") && p.status !== "void" && closedDay(businessDay(p.paidAt)) && <span className="muted"> · {message("paymentInClosedMonth")}</span>}
  {can("expensesAmend") && p.status !== "void" && !closedDay(businessDay(p.paidAt)) && <button className="danger-text" onClick={() => setForm({ title: message("cancelRecordedPayment"),
    fields: [{ name: "reason", label: message("reasonForCancellation"), required: true }], values: {}, note: message("AppText7", { value1: money(p.amount), value2: p.expenseName }),
    submit: (d, { requestId }) => execute({ action: "expense.payment.void", id: p.id, requestId, data: d }) })}>{message("cancelPayment")}</button>}</p>)}
{due && supplierPayment(due)}
                      {purchaseAction(t)}
                    </section>;})}
                  {!purchases.bills.length&&<section className="card"><p>{message("noPurchasesRecordedForThisPeriod")}</p></section>}
                  {purchases.settlements.map(t=><section className="card" key={t.id}><h2>{message("purchaseAdjustment")} {t.mealName}</h2><p>{message("correctionDifference")} {money(t.cashDelta)} {message("currency")}</p><p className="muted small"><bdi dir="auto">{t.reason}</bdi> · {displayDate(t.createdAt)}</p><p className="small">{message("adjustmentToAnEarlierRecordNoNew")}</p></section>)}
                </div>
                <div id="expenses-other-panel" role="tabpanel" aria-labelledby="expenses-other" hidden={expenseTab !== "other"}>
                {expenseMonthClosed && (
                  <p className="notice">
                    {message("thisMonthIsSavedExpensesReflectMonth")}
                  </p>
                )}
                {/* إسطبلي (الجولة ٣٢، A-18): «المالك دفعها مباشرة» (بلا مبلغ) في شهر تاريخه وحده. */}
                {staffMonthWaiting && <p className={staffMonthError ? "notice warning" : "muted"} role={staffMonthError ? "alert" : "status"}>{staffMonthError || message("loading")}</p>}
                {(staffMonthWaiting ? [] : expenseState.expenses).filter(e=>!e.accountChargeOnly && !isFeedPurchase(expenseState,e) && (ownerPaidDirect(e) ? businessDay(e.incurredAt || e.createdAt).slice(0,7) === month : expenseInMonth(e.frequency, expensePlan(ms,e,month), expensePaid(ms,e.id,month), Number(e.cost)))).sort((a,b)=>Number(expensePaid(ms,a.id,month)>=expensePlan(ms,a,month))-Number(expensePaid(ms,b.id,month)>=expensePlan(ms,b,month))).map((e) => {
                  // إسطبلي (الجولة ٣٢، B-01 وB-39، الصف 59): الرقم البارز تكلفة الشهر، والتكلفة الأساسية سطر ثانوي؛ «دُفع:» و«غير مسدد {المبلغ} ر.س»
                  // و«دُفع بالكامل» (للمصروف وحده)، وزر السداد outline بحجم عادي بجانب «غير مسدد».
                  const plan = expensePlan(ms, e, month), paidNow = expensePaid(ms, e.id, month), direct = ownerPaidDirect(e);
                  // إسطبلي (D-134): شهر مفتوح للتعديل يعرض مصروفًا متكررًا حُذف بعد إقفاله؛ لا يُعدَّل ولا يُحذف ثانية.
                  const live = s.expenses.some((x) => x.id === e.id);
                  return (
                  <section className="card" key={e.id} id={"expense-" + e.id} tabIndex={-1}>
                    <div className="spread">
                      <h2><bdi dir="auto">{savedName(e.name, e)}</bdi></h2>
                      {direct ? <b className="expense-month-cost">{message("ownerPaidDirectly")}</b>
                        : <b className="expense-month-cost">{money(plan)}<Currency /></b>}
                    </div>
                    {direct ? <p className="muted small">{message("infoOnlyNoCharge")}</p> : <p className="muted small">
                      {isFeedPurchase(expenseState, e)
                        ? message("stockPurchasesIn")
                        : message("cost")}{" "}
                      {displayMonth(month)}{" "}
                      {expenseIsShared(e)
                        ? expenseHorseCount
                          ? message("AppText9", {value1: expenseHorseCount})
                          : message("awaitingActiveHorsesForAllocation")
                        : message("forLinkedHorses")}
                    </p>}
                    <p className="muted expense-base">
                      {frequencies.find((f) => f[0] === e.frequency)?.[1]}
                      {!direct && <>: {money(e.cost)}{message("sar2")}</>} ·{" "}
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
                    {e.originalDate && <p className="muted small original-date">{originalDateText(e)}</p>}
                    {isFeedPurchase(expenseState, e) && (
                      <p className="notice">
                        {message("stockPurchasesAppearSeparatelyFeedCostUses")}
                      </p>
                    )}
                    {!direct && <div className="payment-summary">
                      <span>
                        {message("paid")}: {money(paidNow)}{message("sar2")}
                      </span>
                      {plan<=0&&paidNow<=0?<b>{message("noCostThisMonth")}</b>:plan<=paidNow?<b className="value-positive">{message("paidInFullExpense")}</b>:
                      <b className="value-negative">{message("unpaidAmount", { amount: money(Math.max(0, plan - paidNow)) })}</b>}
                      {plan > 0 && <span className="sj-thin" aria-hidden="true"><i style={{ inlineSize: Math.min(100, 100 * paidNow / plan) + "%" }} /></span>}
                    </div>}
                    {coveredFeedPlan(expenseState, e, month) && (
                      <p className="notice small">
                        {message("aRecordedStockPurchaseCoversThisPlanned")}
                      </p>
                    )}
                    {/* إسطبلي (T-141): السداد وبداية الاحتساب في صف واحد، بترتيبهما السابق وشروطهما. */}
                    {(() => {
                      const pay = !direct && !(plan <= 0 && paidNow <= 0) && plan > paidNow && !coveredFeedPlan(expenseState, e, month), start = can("expensesAmend") && live && e.frequency !== "once", locked = start && expenseStartLocked(s, e);
                      return <>
                        {(pay || (start && !locked)) && <div className="actions sj-acts">
                          {pay && <button type="button" className="button sj-tone" onClick={() => payExpense(e)}>{message("recordExpensePayment")}</button>}
                          {start && !locked && <ExpenseStartButton
                      expense={s.expenses.find(row => row.id === e.id)!}
                      defaultMonth={accountingStart(s).slice(0, 7) || today().slice(0, 7)}
                      openForm={setForm} execute={execute}
                    />}
                        </div>}
                        {locked && <p className="muted small">{message("accrualStartPaid")}</p>}
                      </>;
                    })()}
                    {expenseMonthClosed || !live ||
                    expenseHasReceipt(e) ||
                    s.expensePayments.some((p) => p.expenseId === e.id) ? (<>
                      <p className="sj-hint"><Link2 size={16} aria-hidden="true" /><span>
                        {message(live && !expenseMonthClosed && expenseHasReceipt(e) ? "expenseHasOwnerPayment" : "linkedToFinancialRecordsOriginalCostsAnd")}
                      </span></p>
                      {/* إسطبلي (D-132): أُلغي سداده كله: يُلغى المصروف نفسه (P-045)، ويبقى أثره في السجل. */}
                      {can("expensesAmend") && live && !expenseMonthClosed && !expenseHasReceipt(e) && !expenseCancelProblem(s, e) && <div className="actions">
                        <Button kind="danger" onClick={() => confirm(message("cancelExpense"), message("cancelExpenseAsk", { name: savedName(e.name, e) }),
                          () => execute({ action: "expense.delete", id: e.id, data: { ownership: seenOwnership(s, e.horseIds || []) } }), { danger: true, done: message("doneExpenseCancelled") })}>{message("cancelExpense")}</Button>
                      </div>}
                    </>) : (
                      <div className="actions">
                        {/* إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٨، ثم D-128): بند «مصروفات على المالك» يعدّله مالك الإسطبل أو نائبه، والموظف الذي سجّله في يومه. */}
                        {expenseProblem(e) && e.createdBy === a.uid && <p className="muted small staff-limit">{message("staffChangeOwnerOnly")}</p>}
                        {!expenseProblem(e) && <Button kind="outline" onClick={() => editExpense(e)}>
                          {message("edit")}
                        </Button>}
                        {can("expensesAmend") && (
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
                                    data: { ownership: seenOwnership(s, e.horseIds || []) },
                                  }),
                                { danger: true, done: message("doneExpenseDeleted") },
                              )
                            }
                          >
                            {message("delete")}
                          </Button>
                        )}
                      </div>
                    )}
                  </section>
                  );
                })}
                <section className="card">
                  <h2>{message("expensePayments")} {displayMonth(month)}</h2>
                  {ms.expensePayments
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
                          <b>{savedName(p.expenseName, p)}</b>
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
                            {message("cancelledPayment")} {p.voidReason}{p.expenseCancelledAt && " · " + message("expenseCancelledNote")}
                          </p>
                        ) : (
                          can("expensesAmend") &&
                          !p.stockTransactionId && (closedDay(businessDay(p.paidAt))
                            ? <p className="muted small">{message("paymentInClosedMonth")}</p>
                            : <button
                              className="danger-text"
                              onClick={() =>
                                setForm({
                                  title: message("cancelRecordedPayment"),
                                  done: message("donePaymentCancelled"),
                                  fields: [
                                    {
                                      name: "reason",
                                      label: message("reasonForCancellation"),
                                      required: true,
                                    },
                                  ],
                                  values: {},
                                  note: message("AppText7", {value1: money(p.amount), value2: p.expenseName}),
                                  submit: (d, { requestId }) =>
                                    execute({
                                      requestId,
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
                  {!ms.expensePayments.some(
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
                  can("ownersEdit") && <button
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
                  // إسطبلي (الجولة ٢٧، إصلاح البند ٣): كان المتبقي هنا حتى نهاية الشهر (يشمل القادم)؛ صار حتى اليوم كالكشف.
                  const { due: balance, late: overdue } = ownerOutstanding(s, o.id, today());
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
                              ? message("disabled")
                              : message("signInAccountLinked")
                            : message("recordOnly")}
                        </span>
                      </div>
                      <p className="muted">{o.phoneNumber ? displayPhone(o.phoneNumber) : message("noPhoneNumber")}</p>
                      {o.email && <p className="muted ltr">{o.email}</p>}
                      <p>
                        {activeHorsesText(horses.filter((h) => h.status !== "archived").length)} ·{" "}
                        {displayNumber(horses.filter((h) => h.status === "archived").length)}{" "}
                        {message("archived")}
                      </p>
                      {can("statementsView") && <><p className="muted">
                        {message("totalPaymentsReceived")}{" "}
                        {money(
                          ownerReceiptSummary(s, o.id).total,
                        )}{" "}
                        {message("currency")}
                      </p>
                      <p>{message("outstandingForHorses")} {money(balance)} {message("currency")}{overdue > 0 && <> · <span className="value-negative">{FINANCE.late} {money(overdue)} {message("currency")}</span></>}</p>
                      {overdue > 0 && <a className="button outline" target="_blank" rel="noopener noreferrer"
                        href={whatsappShareUrl(arrearsMessage(name,o,overdue), linked?.phoneNumber || o.phoneNumber)}>{message("sendAnOverdueReminderViaWhatsapp")}</a>}</>}
                      {o.notes && <p className="muted"><bdi dir="auto">{o.notes}</bdi></p>}
                      <div className="actions">
                        {can("ownersEdit") && <Button kind="outline" onClick={() => ownerForm(o)}>
                          {message("editDetails")}
                        </Button>}
                        {can("membersManage") && isAdmin && demoMode && !linked && (
                          <Button
                            kind="outline"
                            onClick={() => memberForm(undefined, o)}
                          >
                            {message("enableOwnerSignIn")}
                          </Button>
                        )}
                        {isAdmin && can("membersManage") &&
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
                {/* إسطبلي (D-128، P-058): الموظف يدعو مالك خيل أو وكيله من هنا؛ صفحة «الأعضاء» لمالك الإسطبل ونائبه. */}
                {!isAdmin && !previewing && can("invites") && <InvitesPanel staff stableName={name} owners={s.owners} changes={inviteChanges} />}
              </>
            )}
            {tab === "members" && seesMembers && (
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
                {isAdmin && can("membersManage") && !previewing && <MenuLink icon={<SlidersHorizontal />} label={message("mcTitle")} onClick={() => go("controls")} />}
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
                    <p className="muted">{displayPhone(u.phoneNumber)}</p>
                    {u.primary !== true && !u.membershipApproved && (
                      <p className="notice">{message("theStableOwnerMustApproveThisMembership")}</p>
                    )}
                    {can("membersManage") &&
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
                          {/* إسطبلي (الجولة ٣٢، B-12، الصف 161): «إزالة العضو» يُخفى لعضو له خيل نشطة (عدا وكيل المالك)، كشرط الخادم. */}
                          {canRemoveMember(s, u) && <button
                            className="danger-text"
                            onClick={() =>
                              confirm(
                                message("removeMember"),
                                message("removeThisMembershipWhileRetainingFinancialRecords"),
                                () => member("delete", u.id),
                                { danger: true, done: message("doneMemberRemoved") },
                              )
                            }
                          >
                            {message("removeMember")}
                          </button>}
                        </>
                      )}
                  </section>
                ))}
                {isAdmin && (can("membersManage") || can("invites") || isPrimaryAdmin) && !previewing && <InvitesPanel primary={isPrimaryAdmin} stableName={name} owners={s.owners} changes={inviteChanges} />}
              </>
            )}
            {tab === "controls" && isAdmin && can("membersManage") && !previewing && a.dataReady && <>
              {heading("")}
              <MemberControls key={stables.current} heading={false} viewer={isPrimaryAdmin ? "primary" : "deputy"} source={stableControlsSource} />
            </>}
            {tab === "activity" && showsActivityLog(a.role) && can("activityLog") && (
              <>
                {heading(message("alertsAndRecentChanges"))}
                {isStaff && requestCount > 0 && (
                  <Button kind="gold" onClick={() => go("requests")}>
                    {countText(requestCount, message("requestWaiting"), message("requestsWaiting2"), message("requestsWaiting"), message("requestsWaitingOverTen"))} {message("yourReview")}
                  </Button>
                )}
                {/* إسطبلي (الجولة الخامسة، البند 23): كشف «خيل منتقل» المحفوظ للمالك السابق ليس عملية. */}
                {newestFirst(s.activities.filter((l) => l.action !== TRANSFERRED_ACCOUNT))
                  .slice(0, 100)
                  .map((l) => (
                    <div className="record" key={l.id}>
                      <b>{activityLabel(l)}</b>
                      {activityDetailText(l) && <p><bdi dir="auto">{activityDetailText(l)}</bdi></p>}
                      <p>{l.performedBy === "platform" ? message("platformAdministration") : l.performedByName || message("management")}</p>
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
                  <span className="pill">{ownMembership}</span>
                  {agentFor && <p className="muted agent-for">{message("agentForOwner", { name: agentFor })}</p>}
                </section>
                {/* إسطبلي: من صار مالكاً وله حساب زائر سابق يبقى يرى رصيد زياراته هنا. */}
                {!isStaff && <VisitorOwnAccount state={s} actor={a} />}
                <LanguageChoice setting />
                <section className="card" aria-label={message("appearance")}>
                  <h2>{message("appearance")}</h2>
                  <div className="theme-choice">
                    {/* إسطبلي (الجولة ٢٨): «حسب الجوال» (الافتراضي) / «فاتح» / «داكن». */}
                    {([["system", message("matchPhone")], ["light", message("light")], ["dark", message("dark")]] as const).map(([key, label]) => (
                      <button key={key} type="button" aria-pressed={themePreference === key} onClick={() => { saveThemePreference(key); setThemePreference(key); }}>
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
                        count={requestCount}
                        onClick={() => go("requests")}
                      />
                      <MenuLink
                        icon={<Wallet />}
                        label={message("expenses")}
                        onClick={() => go("expenses")}
                      />
                      {seesMembers && (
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
                  {!previewing && <button className="button outline sj-danger" onClick={() => navigate("/delete-account")}>{message("deleteAccount")}</button>}
                  {showsActivityLog(a.role) && can("activityLog") && <MenuLink
                    icon={<History />}
                    label={message("activityLog")}
                    onClick={() => go("activity")}
                  />}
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
                  {isStaff && can("stableDetails") && (
                    <MenuLink
                      icon={<SlidersHorizontal />}
                      label={message("stableDetails")}
                      onClick={openStableSettings}
                    />
                  )}
                  {/* إسطبلي (الجولة ٢٧): «جهّز إسطبلك»: موعد استحقاق رسوم الإيواء وأساس احتسابها ومتى تبدأ الحسابات. */}
                  {can("stableSetup") && !previewing && (
                    <MenuLink
                      icon={<SlidersHorizontal />}
                      label={message("stableSetupTitle")}
                      onClick={() => stableSetupWindow()}
                    />
                  )}
                  {can("stableSetup") && !previewing && stables.current && (
                    <MenuLink
                      icon={<ShieldCheck />}
                      label={message("termsAndConditions")}
                      onClick={() => setDetail({ title: message("termsAndConditions"), content: <TermsEditor dueTiming={stableSetup(s).dueTiming} /> })}
                    />
                  )}
                  {can("publicPage") && !previewing && stables.current && (
                    <MenuLink
                      icon={<Compass />}
                      label={message("publicPage")}
                      onClick={openPublicPage}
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
                      { danger: true, done: message("doneLeftStable") },
                    )} />
                  )}
                  <MenuLink icon={<Search />} label={message("stableDirectory")} onClick={() => navigate("/stables")} />
                  {isPlatformAdmin && !previewing && <MenuLink icon={<ShieldCheck />} label={message("platformAdministration")} onClick={() => navigate("/platform")} />}
                  {!previewing && <MenuLink icon={<Flag />} label={message("sendAReportOrSuggestion")} onClick={() => setReportOpen(true)} />}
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
      {/* إسطبلي (D-127): لا يطفو فوق «معاينة» و«إرسال الإشعار» في صفحة الإشعارات؛ الصندوق يُفتح من قائمة الحساب. */}
      <FeedbackLauncher visible={!!isAdmin && tab !== "notifications" && can("messages") && a?.dataReady === true && !feedbackOpen && !helpOpen && !form && !detail && !accountHorseId && !releaseOpen && !accountMenuOpen && !busy && !tourOpen} onOpen={()=>setFeedbackOpen(true)}/>
      {tourOpen && (a || authPhase === "signed-out") && <ProductTour steps={tourSteps(a && { role: a.role, primary: a.role === "admin" ? isPrimaryAdmin : undefined }).filter(step => step.id !== "switch" || canPreview(rawActor, isPlatformAdmin))} name={a?.displayName || ""} prepare={prepareTourStep} onClose={closeTour} />}
      {navigation}
      {/* إسطبلي (الجولة ٣٢، E-25 وA-04): الرسالة والخطأ ومؤشر التنفيذ فوق النافذة المفتوحة (الطبقة العليا). */}
      {toast && (
        <TopLayerStatus key={"toast:" + toast} className="toast" role="status">
          <Check size={18} />
          {toast}
        </TopLayerStatus>
      )}
      {arrivalNotice}
      {error && !errorInWindow && (
        <TopLayerStatus key="error" className="error-banner" role="alert">
          <span>{error}</span>
          <button aria-label={message("dismissError")} onClick={() => setError("")}>
            <X size={18} />
          </button>
        </TopLayerStatus>
      )}
      {busy && (
        <TopLayerStatus key="busy" className="busy" role="status">
          {message("working")}
        </TopLayerStatus>
      )}
      {releaseOpen && a && (
        <Modal
          title={message("AppText2", {value1: BRAND.name, value2: RELEASE_VERSION})}
          close={closeRelease}
        >
          <p>{message("highlightsInThisUpdate")}</p>
          <div className="release-notes" dir={direction}>
            {/* إسطبلي (B-20): ملاحظات النسخة الحالية وحدها. الأقدم في release-notes.ts سجل لا يُعرض. */}
            {RELEASE_NOTES.slice(0, 1).map((section) => (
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
      {feedbackOpen && can("messages") && a?.dataReady && <Modal title={message("reportsInbox")} close={()=>{if(busy)return false;setFeedbackOpen(false);}}><FeedbackPanel actor={a} onBusy={setBusy}/></Modal>}
      {deviceLogin?.expired && !renewDismissed && !loginOpen && (
        <Modal title={message("renewSignInWithYourFingerprint")} close={() => { if (busy) return false; setRenewDismissed(true); }}>
          <RenewSessionPanel account={deviceLogin.account} busy={busy} error={renewError} onRenew={() => void fingerprintLogin()} onOther={otherAccount} />
        </Modal>
      )}
      {loginOpen && (
        <Modal guard={false} title={message("AppText1", {value1: BRAND.name})} close={() => { if (signInBusy) return false; closeLogin(); }}>
          {/* إسطبلي: شاشة الدخول الواحدة (البريد وكلمة المرور، إنشاء حساب، نسيت كلمة المرور، Google، ثم البصمة). */}
          <SignInPanel
            intro={message("signInToContinue2")}
            note={message("alreadyAMemberSignInWithThe")} registerNote={loginRegister ? message("createAccountThenStable") : undefined}
            initialMode={loginRegister ? "register" : "signin"}
            disabled={busy} notice={error} onBusy={setSignInBusy}
            biometric={deviceLogin && <BiometricLoginOption account={deviceLogin.account} busy={busy || signInBusy} onLogin={() => void fingerprintLogin()} onOther={otherAccount} />}
            onDemo={loginDemo}
          />
        </Modal>
      )}
      {form && (
        <Modal guard={false} title={form.title} close={() => closeForm()}>
          <>
            {formLeave && <LeaveAsk onKeep={() => { keepWindow(); setFormLeave(false); }} onDiscard={() => { closeForm(true); }} />}
            {/* إسطبلي (الجولة ٣٣، A-13 وE-20): خطأ الحفظ يُمرَّر إليه في النموذج الطويل (كان أعلاه بعيدًا عن زر الحفظ)؛ وD-09: بلون الخطأ. */}
            {error && (
              <p ref={formErrorRef} className="notice error" role="alert">
                {error}
              </p>
            )}
            {form.extra}
            <FormView
              form={form}
              state={s}
              busy={busy}
              onDirty={setFormIsDirty}
              onSubmit={(d, ownership) => void run(() => form.submit(d, { requestId: form.requestId!, ownership }), true, form.values?.itemKind && d.itemKind !== form.values.itemKind && form.values.id ? message("categoryChangedNewUseFollowsTheUpdated") : form.done)}
            />
          </>
        </Modal>
      )}
      {accountHorseId && s.horses.some((h) => h.id === accountHorseId) && (() => {
        const accountHorse = s.horses.find((h) => h.id === accountHorseId)!;
        const accountViewed = isStaff && accountOwner && ownerViews(s, accountHorse).some((x) => x.id === accountOwner) ? accountOwner : undefined;
        const siblings = statementHorses(s, accountHorse, accountViewed);
        const exportOwner = can("statementsExport") ? statementExportOwner(a, accountHorse, accountViewed) : undefined;
        return (
        <Modal
          // إسطبلي (الجولة ٣٢، A-08، الصف 157): عنوان النافذة «كشف الحساب والدفعات» كاسم أزرارها.
          title={FINANCE.ownerStatement}
          guard={false}
          close={() => closeAccount()}
        >
          {accountLeave !== null && <LeaveAsk onKeep={() => { keepWindow(); setAccountLeave(null); }} onDiscard={() => {
            const target = accountLeave;
            if (target) { setAccountDirty(false); setAccountLeave(null); setAccountHorseId(target); } else closeAccount(true);
          }} />}
          {error && <p ref={windowErrorRef} className="notice error" role="alert">{error}</p>}
          {/* إسطبلي (الجولة ٣٢، A-17): المنتقي لكل من يفتح الكشف، بخيل مالك الخيل المفتوح وحده. */}
          <HorseAccount
            top={siblings.length > 1 &&
            <label className="field">{message("horses")} <select value={accountHorseId} disabled={busy} onChange={e => {
              if (accountDirty) return setAccountLeave(e.target.value);
              setAccountHorseId(e.target.value);
              // الكشف يُرسم من جديد لخيل آخر، فيبقى التركيز على الاختيار نفسه.
              requestAnimationFrame(() => document.querySelector<HTMLSelectElement>(".sj-account-top select")?.focus({ preventScroll: true }));
            }}>
              {siblings.map(h => <option dir="auto" key={h.id} value={h.id}>{h.name}</option>)}
            </select></label>}
            // إسطبلي (الجولة ٣٢، B-21): التصدير لمالك الخيل، ولمالك الإسطبل ونائبه بمالك الخيل المفتوح والموظف (D-128، P-038).
            onExport={exportOwner ? (format, all, internal) => runExport(() => exportStatement(s,exportOwner,today(),format,all ? undefined : accountHorseId,internal,card?.logo)) : undefined}
            stableExport={isStaff}
            owner={accountViewed}
            exportScope={ownerId ? "mine" : "owner"}
            // السند في المفتاح: إن أُعيد رسم النافذة قبل وصول رد الحفظ تُفتح بعده على السند، لا على نموذج دفعة فارغ (دفعة ثانية بالخطأ).
            key={accountHorseId + ":" + (savedReceipt || "")}
            initialView={accountView}
            openReceiptId={savedReceipt}
            initialSaved={savedPayment}
            onDirtyChange={setAccountDirty}
            state={s}
            horse={accountHorse}
            canPay={canRecordPayment(a) && can("paymentsRecord")}
            canModify={isStaff && can("paymentsCorrect") && a?.dataReady !== false}
            onChange={async (action, id, data, requestId) => {
              setBusy(true);
              try {
                const saved = savedFrom(action, await execute({ action, id, data, requestId }));
                if (saved) return saved;
                setToast(action === "income.void" ? message("paymentCancelledAndOutstandingBalanceRecalculated") : message("paymentCorrectedAndOutstandingBalanceRecalculated"));
              } finally { setBusy(false); }
            }}
            onPay={async (data, requestId) => {
              setBusy(true);
              // إسطبلي (T-157): دفعة كانت محفوظة، أو حُفظ أولها ورُفض تعديلها: السند المكتوب بمبلغه، لا «تم».
              const shown = (saved: SavedCommand) => { setAccountView("statement"); setSavedReceipt(saved.record?.id || null); setSavedPayment(saved); return saved; };
              try {
                const result = await execute({
                  action: "income.pay",
                  id: accountHorseId,
                  requestId,
                  data,
                });
                const saved = savedFrom("income.pay", result);
                if (saved) return shown(saved);
                setSavedPayment(undefined);
                // إسطبلي (D-127): الموظف تُحدَّث بياناته من الخادم بعد الحفظ فتُعاد رسم النافذة؛ السند المحفوظ والكشف يبقيان بعدها، لا نموذج دفعة فارغ.
                setAccountView("statement"); setSavedReceipt(result.requestId || requestId || null);
                setToast(message("paymentRecordedAndAllocatedToDues"));
              } catch (e) {
                const saved = savedFromError("income.pay", e);
                if (!saved) throw e;
                return shown(saved);
              } finally {
                setBusy(false);
              }
            }}
          />
        </Modal>
        );
      })()}
      {detail && (!detail.horseId || detailHorse) && (
        <Modal title={detailHorse?.name || detail.title} closeLabel={detail.stableSetup?.before ? message("setupLater") : undefined} close={() => { if (busy) return false; detail.onClose?.(); closeDetail(); }}>
          {error && (
            <p ref={windowErrorRef} className="notice error" role="alert">
              {error}
            </p>
          )}
          {detailHorse ? renderHorseDetail(detailHorse) : detail.boardingRequest
            ? <RegistrationRequestForm waitlist={detail.boardingRequest.waitlist} state={s} act={act} dueTiming={stableSetup(s).dueTiming || (cardReady ? card?.boardingDueTiming || "" : undefined)} onDone={() => setDetail(null)} needTerms={a?.role === "viewer" || a?.role === "owner" || a?.role === "visitor"} />
            : detail.saved ? <SavedRecord saved={detail.saved} state={s} {...savedEdit(detail.saved)} onClose={closeDetail} />
            : detail.stableSetup ? <>
                {detail.stableSetup.before && <p className="notice">{message("setupBeforeFirstHorse")}</p>}
                <StableSetupForm state={s} act={act} services={a ? <ServiceCatalogue state={s} actor={a} act={act} withoutBoarding /> : undefined}
                  onDone={() => { const before = !!detail.stableSetup?.before; setDetail(null); setHorseAfterSetup(before); }} /></>
            : detail.content}
        </Modal>
      )}
    </div>
    </AllowContext.Provider>
  );
}
/** إسطبلي (D-131): مواعيد التغذية المتخطاة في بطاقة الخيل بتاريخها وسببها، للإدارة والموظف (P-056). كان التخطي لا يظهر بعد حفظه. */
export function SkippedMeals({ horse, mealTypeId, month }: { horse: Row; mealTypeId: string; month: string }) {
  const rows = ((horse.feedingSkips || []) as Row[]).filter((x) => x.mealTypeId === mealTypeId && String(x.date).startsWith(month)).sort((x, y) => String(x.date).localeCompare(String(y.date)));
  if (!rows.length) return null;
  return <div className="small muted skipped-meals"><b>{message("skippedMeals")}</b>{rows.map((x) => <p key={x.id || x.date}>{displayDate(x.date)} · <bdi dir="auto">{x.reason}</bdi></p>)}</div>;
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
/** قيمة حقل مقفل للقراءة بتنسيق التطبيق (مبلغ، أو تاريخ، أو شهر). */
const serverText = (text: string) => renderServerMessage(describeServerMessage(text), language) || text;
const lockedText = (type: string | undefined, value: unknown) => value === undefined || value === null || value === "" ? "—"
  : type === "number" ? money(value) : type === "date" ? displayDate(value) : type === "month" ? displayMonthName(String(value)) : String(value);
export function FormView({
  form,
  state: stored,
  busy,
  onSubmit,
  onDirty,
}: {
  form: Form;
  state: State;
  busy: boolean;
  onSubmit: (d: Record<string, any>, ownership: Record<string, number>) => void;
  /** إسطبلي (الجولة ٣٢، B-27): يُبلَّغ App بأن في النموذج مدخلات لم تُحفظ (مقارنة v بقيم الفتح). */
  onDirty?: (dirty: boolean) => void;
}) {
  const [v, set] = useState<Record<string, any>>(() =>
    structuredClone(form.values),
  );
  const state = useMemo(() => withNewOwner(stored, form.newOwnerId, v), [stored, form.newOwnerId, v.ownerId, v.status, v.newOwnerName]);
  // إسطبلي (العطل 28): معاينة تصحيح الشراء من عملية الشراء الأصلية (correctedPurchaseId)، ومعاينة الشراء الجديد تضيف الكمية.
  const correctedPurchase = form.values.correctedPurchaseId ? state.inventoryTransactions.find((t) => t.id === form.values.correctedPurchaseId) : undefined;
  const dirty = formDirty(v, form.values);
  useEffect(() => { onDirty?.(dirty); }, [dirty]);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const feeTyped = useRef(false);
  const update = (name: string, value: unknown) => {
    if (name === "boardingFee") feeTyped.current = true;
    // إسطبلي (الجولة ٣٣ الإصلاح، المراجع ٦): قيمة حقل خياراته تتبع القيم تُمسح إن خرجت من خياراته (dropStaleOptions).
    set((p) => dropStaleOptions({ ...p, [name]: value,
      // إسطبلي (الجولة ٣٢، B-05، الصف 64): نوع المصروف يضبط chargedTo معه، فتختفي خيل «ملك الإسطبل» حين يُختار «مصروفات على المالك».
      ...(name === "expenseKind" ? expenseKindPatch(String(value), p.horseIds, state.horses, p) : {}),
      ...(name === "entryDate" && form.fields.some(f=>f.type==="billingStart") && !(p.id && hasReceipts(state, p as Row)) ? followArrival(state, p, String(value), today()) : {}),
      // إسطبلي (D-142): سعر نوع الإيواء في نموذج خيل جديد. رسوم خيل محفوظ لا تتغير إلا بيد الإسطبل ولها شهر سريان.
      ...(name === "status" && form.horsePhoto && !p.id ? boardingTypePatch(state, String(value), feeTyped.current) : {}),
    }, form.fields));
  };
  // إسطبلي (الجولة ٣٢، N-05): أقفال الحقول من الحالة الحية؛ الحقل المقفل يُعرض ويُرسل بقيمته المحفوظة.
  const locks = Object.fromEntries(form.fields.filter((f) => f.lock).map((f) => [f.name, f.lock!(state)]));
  const lockedValues = Object.fromEntries(Object.entries(locks).filter(([, why]) => why).map(([name]) => [name, form.values[name]]));
  const ownerMove = form.ownerChangeRole ? ownerChangeWarning(state, { ...v, ...lockedValues }, today(), form.ownerChangeRole) : "";
  const [asked, setAsked] = useState("");
  const [feedingRefused, setFeedingRefused] = useState(0);
  // إسطبلي (B-16): «مشتريات المخزون»: يبقى نوع المصروف وسطر السبب، وزر يفتح تبويبها بدل «حفظ». وما كُتب في بقية الحقول محفوظ إن عاد إلى نوع آخر.
  const toStock = !!form.openInventoryPurchases && stockPurchaseChosen(v);
  const late = form.lateEntry && !toStock ? lateEntry(state, form.lateEntry.role, form.lateEntry.day({ ...v, ...lockedValues })) : null;
  const asking = !!asked && form.ask?.({ ...v, ...lockedValues }, form.requestId || "") === asked;
  // إسطبلي (T-157): خيل المصروف انتقل بعد فتح النموذج: يُؤكَّد اسم من يُسجَّل عليه، ويُرسل رقمه الذي عُرض.
  const [confirmed, setConfirmed] = useState(""), charged = toStock ? null : form.owners?.on(state, { ...v, ...lockedValues });
  const owner = charged && form.owners ? ownerCheck(form.owners.opened, confirmed, state, charged.ids, charged.holder) : null;
  const problem = toStock ? "" : form.problem?.(state, { ...v, ...lockedValues }) || "", stop = !!problem || !!owner && !owner.ready;
  // عنوان الحقل: الاسم، و«*» للمطلوب، وزر الشرح.
  const head = (f: Form["fields"][number]) => <>{f.label}{f.required && <b> *</b>}{f.info && <InfoTip field={f.label} text={f.info} />}</>;
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        if (photoBusy || toStock || stop) return;
        if (form.feeding && feedingFormError(v.feeding || [])) { setFeedingRefused((n) => n + 1); return; }
        const question = asking ? "" : form.ask?.({ ...v, ...lockedValues }, form.requestId || "") || "";
        setAsked(question || asked);
        if (!question) onSubmit({ ...v, ...lockedValues, ...(late ? { countedMonth: late.counted } : {}) }, owner?.ownership || {});
      }}
    >
      {form.note && !toStock && <p className="notice">{form.note}{form.noteInfo && <> <InfoTip field={form.title} text={form.noteInfo} /></>}</p>}
      {form.horsePhoto && (
        <section className="photo-field">
          <span>{message("horsePhotoOptional")}</span>
          <HorsePhoto
            horse={{ ...v, id: "preview", name: v.name || (v.photoURL ? message("horses") : "") }}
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
                  setPhotoError(errorText(err));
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
        similarItems(state.mealTypes.filter(listedItem), v.name, form.values.id).length > 0 && (
          <div className="notice warning">
            <p>
              {message("similarItems")}{" "}
              {similarItems(state.mealTypes.filter(listedItem), v.name, form.values.id)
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
            {/* إسطبلي (B-34): كمية لا مبلغ: «21 كيس» لا «21.00 كيس». */}
            {displayQuantity(correctedPurchase ? correctedPurchaseStock(state, correctedPurchase, Number(v.amount || 0)).balance :
              Number(
                state.mealTypes.find((m) => m.id === form.inventoryItem)
                  ?.currentStock || 0,
              ) + Number(v.amount || 0),
            )}{" "}
            <Unit value={state.mealTypes.find((m) => m.id === form.inventoryItem)?.unit} />
          </p>
          <p>{message(v.payment === "later" ? "supplierDueRecorded" : "paymentRecorded")} {money(v.payment === "later" ? Math.max(0, Math.round((Number(v.total || 0) - Number(v.supplierPaid || 0)) * 100) / 100) : v.total)} {message("currency")}</p>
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
        .map((f) => f.optionsFor ? { ...f, options: f.optionsFor(v) } : f)
        // إسطبلي (الجولة ٣٢، A-18 وV-61): حقل يخفيه جوابٌ آخر لا يُعرض، ولا سؤال بخيار واحد ممكن.
        .filter((f) => (!toStock || f.name === "expenseKind") && (!f.when || v[f.when[0]] === f.when[1]) && (!f.unless || v[f.unless[0]] !== f.unless[1]) && !(v.expenseKind === "owner_charge" && ["frequency","allocationScope","startMonth"].includes(f.name))
          && !f.hidden?.(v) && !(singleChoice(f) && !locks[f.name]))
        .map((f) => f.type === "feeFrom" ? <FeeFromQuestion key={f.name} state={state} values={v} today={today()}
            saved={form.values.id ? state.horses.find((x) => x.id === form.values.id) : undefined} update={(patch) => set((p) => ({ ...p, ...patch }))} />
          : f.type === "billingStart" ? (v.status === "private" ? <PrivateConversionNotice key={f.name} state={state} saved={form.values} today={today()} values={v} role={form.openingReadOnly ? "employee" : "admin"} /> :
          <BillingStartQuestion key={f.name} state={state} values={v} today={today()} opening openingReadOnly={form.openingReadOnly} role={form.openingReadOnly ? "employee" : "admin"}
            // إسطبلي (الجولة ٣١، م٢): بعد أي سند قائم (ولو قديمًا) تُعرض بداية الاحتساب للقراءة، كالخادم.
            locked={form.values.id && hasReceipts(state, form.values as Row) ? billingStartDay(form.values as Row, state.income).slice(0, 7) : undefined}
            update={(patch) => set((p) => ({ ...p, ...patch }))} />) : f.newOption && f.options && !f.readOnly && !locks[f.name] ? (
          <OwnerChoice key={f.name} label={f.label} head={head(f)} options={f.options} newId={f.newOption} value={String(v[f.name] ?? "")} saved={String(form.values[f.name] ?? "")} onChange={(id) => update(f.name, id)} />
        ) : f.choice && f.options && !f.readOnly && !locks[f.name] ? (
          // إسطبلي (الجولة ٣٣): سؤال بخيارين أو ثلاثة (مثل «من دفع قيمة الفاتورة للطبيب أو الجهة؟») أزرار اختيار كبقية التطبيق.
          <fieldset className="field field-choice" key={f.name}>
            <legend>{head(f)}</legend>
            {f.options.map(([id, label]) => (
              <label className="check-field" key={id}>
                <input type="radio" name={"choice-" + f.name} value={id} checked={String(v[f.name] ?? f.options![0]?.[0] ?? "") === id} onChange={() => update(f.name, id)} /> {label}
              </label>
            ))}
            {(f.hintFor?.(v) || f.hint) && <small className="field-hint">{f.hintFor?.(v) || f.hint}</small>}
          </fieldset>
        ) : (
          <label className="field" key={f.name}>
            <span>{head(f)}</span>
            {f.options && (f.readOnly || locks[f.name]) ? (
              <span className="field-readonly">{f.options.find(([id]) => id === String((f.name in lockedValues ? lockedValues[f.name] : v[f.name]) ?? ""))?.[1] ?? ""}</span>
            ) : locks[f.name] ? (
              <span className="field-readonly">{lockedText(f.type, lockedValues[f.name])}</span>
            ) : f.options ? (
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
            ) : f.type === "date" ? (
              <DateInput required={f.required} min={f.min} max={f.max}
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
            {(locks[f.name] || f.hintFor?.(v) || f.hint) && <small className="field-hint">{locks[f.name] || f.hintFor?.(v) || f.hint}</small>}
          </label>
        ))}
      {late && <LateEntryNotice key={late.closed} late={late} free={form.lateEntry?.free?.(v)} onReopen={form.lateEntry?.reopen} />}
      {form.feeding && [false,true].map(supply=>{
        const isSupply=(plan:Row)=>state.mealTypes.find(m=>m.id===plan.mealTypeId)?.itemKind==="supply";
        const all:Row[]=v.feeding || [];
        return <FeedingEditor key={String(supply)} supply={supply} plans={all.filter(f=>isSupply(f)===supply)} meals={state.mealTypes.filter(m=>listedItem(m) && (m.itemKind==="supply")===supply)} month={today().slice(0,7)} onChange={plans=>update("feeding",[...all.filter(f=>isSupply(f)!==supply),...plans])}/>;
      })}
      {form.feeding && <FeedingFormError plans={v.feeding || []} refused={feedingRefused} />}
      {form.horses && !toStock && v.allocationScope === "selected" && (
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
                <bdi dir="auto">{h.name}</bdi> — <bdi dir="auto">{h.ownerName || message("stableOwned")}</bdi>
              </label>
            ))}
        </fieldset>
      )}
      {form.extraBelow}
      {/* إسطبلي (D-021، T-091 وT-036): تغيير مالك خيل عليه مبلغ أو حجز برسوم: سؤال «ينتقل للمالك الجديد أو يبقى على الحالي» والأثر تحته. */}
      {ownerMove && <OwnerTransferQuestion state={state} values={{ ...v, ...lockedValues }} update={update} today={today()} role={form.ownerChangeRole} />}
      {/* إسطبلي (T-091، مراجعة): طلبات الحجز المعلّقة باسم المالك الحالي تُلغى عند النقل؛ تنبيه بذلك قبل الحفظ (ولو بلا سؤال «ينتقل أو يبقى»). */}
      {form.ownerChangeRole && ownerTransferPendingNotice(state, { ...v, ...lockedValues }) && <p className="notice warning" role="status">{ownerTransferPendingNotice(state, { ...v, ...lockedValues })}</p>}
      {problem && <p className="notice error" role="alert">{serverText(problem)}</p>}
      <OwnerConfirm check={owner} onConfirm={setConfirmed} disabled={busy} />
      {toStock ? <button className="button gold" type="button" onClick={form.openInventoryPurchases}>{message("stockPurchases")}</button>
        : asking ? <div className="notice warning save-ask" role="alertdialog" aria-label={asked}>
        <p>{asked}</p>
        <div className="actions">
          <button className="button gold" type="submit" disabled={busy || stop}>{busy ? message("saving") : saveOnOwner(owner, message("saveAnyway"))}</button>
          <button className="button outline" type="button" disabled={busy} autoFocus onClick={() => setAsked("")}>{message("goBack")}</button>
        </div>
      </div> : <button
        className="button gold"
        type="submit"
        disabled={busy || photoBusy || stop || !!form.blocked?.({ ...v, ...lockedValues })}
      >
        {/* إسطبلي (الجولة ٣٢، B-27 / A-30): «حفظ» بدل «حفظ ومتابعة» (الجدول، الصف 12). */}
        {busy ? message("saving") : saveOnOwner(owner, message("save"))}
      </button>}
    </form>
  );
}
