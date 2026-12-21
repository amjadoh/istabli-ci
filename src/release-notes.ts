import { t } from "./i18n";
// ملاحظات الإصدار: يُكتب هنا ما يجد في إسطبلي عند كل إصدار.
// رقم الإصدار يطابق package.json (version و nativeVersionCode): تعتمد عليه فحوص الواجهة وتطبيق أندرويد،
// ويفحص التطابق tests/update-manifest.test.ts. أول قسم هو ما يُكتب في وصف تحديث أندرويد (scripts/app-update-manifest.mjs).
export const RELEASE_VERSION = "0.4.0";
export const RELEASE_VERSION_CODE = 8;
export const RELEASE_NOTES = [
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
