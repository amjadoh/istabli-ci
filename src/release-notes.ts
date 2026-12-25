import { t } from "./i18n";
// ملاحظات الإصدار: يُكتب هنا ما يجد في إسطبلي عند كل إصدار.
// رقم الإصدار يطابق package.json (version و nativeVersionCode): تعتمد عليه فحوص الواجهة وتطبيق أندرويد،
// ويفحص التطابق tests/update-manifest.test.ts. أول قسم هو ما يُكتب في وصف تحديث أندرويد (scripts/app-update-manifest.mjs).
export const RELEASE_VERSION = "0.5.4";
export const RELEASE_VERSION_CODE = 13;
// إسطبلي (الجولة ٢٨): القسم الأول 0.5.0 = الجولتان ٢٧ و٢٨ (لم تُنشر الجولة ٢٧ قبلها). الأقسام بعده كما نُشرت في 0.4.0 وما قبله، لا تُعدَّل.
// إسطبلي (الجولة ٣٠): القسم الأول 0.5.1 = ما وصل بعد 0.5.0 (الجولتان ٢٩ و٣٠). قسم 0.5.0 بعده كما نُشر، لا يُعدَّل.
// إسطبلي (الجولة ٣١): القسم الأول 0.5.2 = صحة المال. قسم 0.5.1 بعده كما نُشر، لا يُعدَّل.
// إسطبلي (الجولة ٣٢): القسم الأول 0.5.3 = رحلة الدفعة وتأكيد الحضور. قسم 0.5.2 بعده كما نُشر، لا يُعدَّل.
// إسطبلي (الجولة ٣٣): القسم الأول 0.5.4 = إصلاحات من التجارب الفعلية. قسم 0.5.3 بعده كما نُشر، لا يُعدَّل.
export const RELEASE_NOTES = [
  {
    title: t("release054Title"),
    items: [
      t("release054PaymentSave"),
      t("release054Checkout"),
      t("release054Bookings"),
      t("release054Display"),
    ],
  },
  {
    title: t("release053Title"),
    items: [
      t("release053Payment"),
      t("release053Attendance"),
      t("release053Bookings"),
      t("release053Expense"),
    ],
  },
  {
    title: t("release052Title"),
    items: [
      t("release052StaffLimits"),
      t("release052OwnerNotices"),
      t("release052OpeningBalance"),
      t("release052Preview"),
    ],
  },
  {
    title: t("release051Title"),
    items: [
      t("release051TimingRequest"),
      t("release051HorseCard"),
      t("release051ServicePause"),
      t("release051FeeFrom"),
      t("release051Header"),
    ],
  },
  {
    title: t("release050Title"),
    items: [
      t("newStablyIdentity"),
      t("releaseStableSetup"),
      t("releaseOpeningBalance"),
      t("releaseOutstandingToday"),
    ],
  },
  {
    title: t("releaseStoreTitle"),
    items: [
      t("releaseAdvance"),
      t("releaseGuides"),
      t("releaseLanguage"),
      t("releaseLegal"),
    ],
  },
  {
    title: t("yourHorseAccount"),
    items: [
      t("onHomeOpenDueToDateFor"),
      t("homeAndPaymentsReceivedShowOverdueFor"),
      t("accountAndCloseButtonsHaveASilver"),
    ],
  },
  {
    title: t("clearerBookings"),
    items: [
      t("beforePausingAServiceTheStableOwner"),
      t("ifPricesOrTheCancellationDeadlineChange"),
      t("visitorsSeeTheAmountBesideTheConfirmation"),
      t("mobileTaskTitlesDisplayInFull"),
    ],
  },
  {
    title: t("changesFromTesting"),
    items: [
      t("theAndroidAppHidesTheBrowserOpening"),
      t("membersWhoLeftTheirStableSeeA"),
      t("platformAccountChecksNoLongerShowSign"),
    ],
  },
  {
    title: t("emailAndPasswordSignIn"),
    items: [
      t("useEmailAndPasswordOrGoogleCreate"),
      t("boardingTermsAppearOnHorseRegistrationForms"),
      t("theAccountMonthFieldFitsOnMobile"),
    ],
  },
  {
    title: t("biometricSignInAndFullCalendarMonths"),
    items: [
      t("onAndroidUseBiometricsAfterYourSession"),
      t("purchasePeriodsFeedRequirementsAndSalaryAdjustments"),
      t("clearerMessagesWhenCheckingForUpdates"),
      t("androidGoogleSignInAutomaticallyTriesA"),
    ],
  },
  {
    title: t("standaloneAndroidApp"),
    items: [
      t("useTheStandaloneAndroidAppAndSign"),
      t("openAccountDetailsAndSettingsToCheck"),
    ],
  },
  {
    title: t("firstAppRelease"),
    items: [
      t("manageHorsesOwnersBoardingFeedInventoryExpenses"),
      t("servicesAndBookingsForOwnersAndVisitors2"),
      t("newCharcoalWaxSeal"),
    ],
  },
];
const key = "stables.release.read." + RELEASE_VERSION;
type Store = Pick<Storage, "getItem" | "setItem">;
let readInSession = false;
export function needsReleaseNotes(store: Store) {
  try {
    return !readInSession && store.getItem(key) !== "yes";
  } catch {
    return !readInSession;
  }
}
export function markReleaseNotesRead(store: Store) {
  readInSession = true;
  try {
    store.setItem(key, "yes");
  } catch {
    /* Retain dismissal in this session if device storage is unavailable. */
  }
}
