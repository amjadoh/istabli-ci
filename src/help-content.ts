import { t } from "./i18n";
import { FINANCE } from "./i18n/finance";
import type { Role } from "../functions/src/domain";
export type GuideTopic = { title:string; steps:string[]; fields?:string[]; note?:string; example?:string; roles?:Role[]; primaryOnly?:boolean };
export type GuideSection = { id:string; title:string; subtitle:string; icon:string; roles?:Role[]; topics:GuideTopic[] };
export const GUIDE_SECTIONS: GuideSection[] = [
  {
    "id": "home",
    "title": t("home"),
    "subtitle": t("understandTheNumbersAndFollowTodayS"),
    "icon": "layout-dashboard",
    "topics": [
      {
        "title": t("howDoIReadHome"),
        "steps": [
          t("helpcontentText7", {value1: FINANCE.monthResult, value2: FINANCE.purchaseNote}),
          t("helpcontentText6", {value1: t("due"), value2: FINANCE.settled, value3: FINANCE.remaining}),
          t("helpcontentText5", {value1: FINANCE.currentCosts, value2: FINANCE.priorCosts})
        ],
        "note": t("feedDeductionsFollowEachHorseSSchedule"),
        "roles": [
          "admin"
        ]
      },
      {
        "title": t("whatShouldICheckEachDay"),
        "steps": [
          t("openNeedsActionTodayForDuesOverdue"),
          t("selectAHorseOrActionToOpen"),
          t("openReviewAccountDataMissingDetailsCan"),
          t("cashForecastShowsActualCashMovementsTo")
        ],
        "note": t("futureStockPurchasesYouHaveYetTo"),
        "roles": [
          "admin"
        ]
      },
      {
        "title": t("ownerOrMemberAccount"),
        "steps": [
          t("yourMembershipDeterminesWhichHorsesAndRecords"),
          t("helpcontentText4", {value1: t("remainingThroughMonthEnd"), value2: FINANCE.ownerStatement}),
          t("ifYourHorsesOrRecordsAreMissing")
        ],
        "roles": [
          "owner",
          "viewer"
        ]
      }
    ]
  },
  {
    "id": "horses",
    "title": t("horses"),
    "subtitle": t("registrationOwnersFeedingAndDeparture"),
    "icon": "fence",
    "topics": [
      {
        "title": t("howDoIAddAHorse"),
        "roles": [
          "admin",
          "employee"
        ],
        "steps": [
          t("onHorsesUseTheAddButtonTo"),
          t("enterTheHorseSNameAndChoose"),
          t("chooseBoardingBoardingAndBreedingOrStable"),
          t("forHorsesBilledToAnOwnerChoose"),
          t("addTheFeedingPlanReviewTheDetails")
        ],
        "fields": [
          t("horseName"),
          t("owner"),
          t("status"),
          t("boardingFeesSar"),
          t("boardingFeeBasis"),
          t("boardingFeeDueDate"),
          t("arrivalDate"),
          t("boardingStartRow")
        ],
        "note": t("anOwnerRecordNeedsNoSignIn")
      },
      {
        "title": t("howDoIRecordDailyOrMonthly"),
        "roles": [
          "admin",
          "employee"
        ],
        "steps": [
          t("openEditHorseDetailsPutFeedItems"),
          t("forDailyEnterTheDailyTotalFor"),
          t("forSeveralMonthlyUsesEnterTheNumber"),
          t("useTheItemSFeedUnitSuch"),
          t("confirmStockInInventoryAndEnableAutomatic")
        ],
        "example": t("for05KgTwiceMonthlyEnter"),
        "note": t("feedDeductionsChangeQuantitiesOnlyAddDates")
      },
      {
        "title": t("whatDoesAHorseProfileShowAnd"),
        "steps": [
          t("selectTheHorseForItsDetailsFeeding"),
          t("helpcontentText3", {value1: FINANCE.expectedBoarding, value5: t("services"), value2: FINANCE.care, value3: FINANCE.result, value4: FINANCE.horseBalance}),
          t("useCheckHorseOutAndEnterThe"),
          t("earlierPaymentsAndOverdueAmountsStayIn")
        ],
        "note": t("stableManagementCanSeeAdministrativeFinancialFigures"),
        "roles": [
          "admin",
          "employee"
        ]
      }
    ]
  },
  {
    "id": "inventory",
    "title": t("inventory"),
    "subtitle": t("purchasesPaymentsAndQuantityCorrections"),
    "icon": "package",
    "roles": [
      "admin",
      "employee"
    ],
    "topics": [
      {
        "title": t("howIsAHorseSCostCalculated"),
        "steps": [
          t("feedCostsUseRecordedQuantitiesAndBoarding"),
          t("ifUseContinuesAfterStockRunsOut"),
          t("forStockFoundAboveTheRecordedCount"),
          t("sharedExpensesAreAllocatedToHorsesPresent")
        ]
      },
      {
        "title": t("howDoIAddAnInventoryItem"),
        "steps": [
          t("openInventoryAndChooseRegisterItem"),
          t("enterTheNameAndPurchaseUnitSuch"),
          t("setTheFeedUnitTheNumberOf"),
          t("saveTheItemWithZeroStockThen"),
          t("anItemBecomesAvailableInFeedingPlans")
        ],
        "fields": [
          t("itemName"),
          t("purchaseAndStockUnit"),
          t("dailyFeedUnit"),
          t("howManyUsageUnitsPerPurchaseUnit"),
          t("alertLevel")
        ],
        "example": t("forA40KgBagOfConcentrates"),
        "note": t("definingAnItemOrEditingItsPrice")
      },
      {
        "title": t("whereDoIEnterTheAmountPaid"),
        "steps": [
          t("reuseTheExistingItemForEachPurchase"),
          t("openExpensesStockPurchasesAndChooseThe"),
          t("enterQuantityTotalPaidPurchaseDateAnd"),
          t("reviewAndSaveThePurchaseStockIncreases")
        ],
        "example": t("for10BalesCosting300SarEnter"),
        "note": t("recordEachPurchaseOnceTheUnitPrice")
      },
      {
        "title": t("howDoICorrectAPurchase"),
        "roles": [
          "admin"
        ],
        "steps": [
          t("inExpensesStockPurchasesChooseThePeriod"),
          t("findTheOriginalPurchaseAndChooseCorrect"),
          t("enterTheCorrectQuantityAndTotalAmount"),
          t("theOriginalRecordAndAllCorrectionsAre"),
          t("aPhysicalCountMadeAfterThePurchase")
        ],
        "note": t("useACorrectionForAnEarlierEntry")
      },
      // إسطبلي (D-128، P-025 وP-044 وP-053): ما سجّله الموظف بنفسه، في يومه.
      {
        "title": t("howDoIFixMyEntryToday"),
        "roles": [
          "employee"
        ],
        "steps": [
          t("fixMyEntryStep1"),
          t("fixMyEntryStep2")
        ]
      },
      {
        "title": t("howDoICorrectStockOrEdit"),
        "steps": [
          t("ifThePhysicalQuantityDiffersFromThe"),
          t("ifAutomaticDeductionsAreOffUseConfirm"),
          t("openEditItemToUpdateItsName"),
          t("recordPurchasedAdditionsUnderExpensesStockPurchases")
        ],
        "note": t("reconciliationChangesQuantitiesWithoutAnotherExpenseOr")
      },
      {
        "title": t("howDoIReadStockRequirementsAnd"),
        "steps": [
          t("theInventoryDashboardShowsRequirementsFromToday"),
          t("stockCoverageShowsTheLastDayCovered"),
          t("completeMissingDatesPricesAndUnitsBefore"),
          t("setEachItemSAlertLevelLow")
        ],
        "note": t("whereUnitsDifferTheCalculationUsesThe")
      }
    ]
  },
  {
    "id": "collection",
    "title": t("paymentsReceived"),
    "subtitle": t("accountStatementsPartialPaymentsAdvancePaymentsAnd"),
    "icon": "wallet",
    "topics": [
      {
        "title": t("howDoIReadAHorseS"),
        "steps": [
          t("openTheHorseSStatementFromPayments"),
          t("helpcontentText2", {value1: FINANCE.horseBalance, value2: FINANCE.credit}),
          t("openTheReceiptForTheAmountDate"),
          t("eachHorseSStatementIncludesItsShare")
        ],
        "note": t("forOlderRecordsTheStatementCombinesEarlier"),
        "roles": [
          "admin",
          "employee",
          "owner",
          "viewer"
        ]
      },
      {
        "title": t("howDoIRecordAPartialPayment"),
        "roles": [
          "admin",
          "employee"
        ],
        "steps": [
          t("helpcontentText1", {value1: FINANCE.ownerStatement}),
          t("choosePartialPaymentAndEnterTheAmount"),
          t("chooseMonthlyDuesToUseTheMonth"),
          t("enterTheDateAndMethodOfReceipt"),
          t("selectConfirmAmountReceivedOnceYouHave")
        ],
        "note": t("ifTheOwnerPaysForSeveralHorses")
      },
      {
        "title": t("howDoIPaySeveralOverdueMonths"),
        "roles": [
          "admin",
          "employee"
        ],
        "steps": [
          t("chooseOverduePaymentAndEnterTheDate"),
          t("selectTheEarlierMonthsYouArePaying"),
          t("ifThePaymentCoversLessThanThe"),
          t("theOldestSelectedMonthIsPaidFirst")
        ],
        "example": t("fourMonthsAt700SarEachWith")
      },
      {
        "title": t("howDoICorrectOrCancelA"),
        "roles": [
          "admin"
        ],
        "steps": [
          t("openThePaymentDetailsFromTheHorse"),
          t("chooseCorrectPaymentToChangeTheAmount"),
          t("ifTheEntireEntryIsIncorrectChoose"),
          t("outstandingOverdueAmountsAndAdvancePaymentsAre"),
          t("cancellationNeedsNoFurtherActionIfYou")
        ],
        "note": t("aPaymentAdjustmentForAClosedMonth")
      }
    ]
  },
  {
    "id": "expenses",
    "title": t("expenses"),
    "subtitle": t("costsFrequencyAndPayingExpenses"),
    "icon": "receipt-text",
    "roles": [
      "admin",
      "employee"
    ],
    "topics": [
      {
        "title": t("howDoIAddASalaryOr"),
        "steps": [
          t("openExpensesAndSelectAdd"),
          t("enterTheExpenseNameAndCostPer"),
          t("forAOneTimeExpenseSetIts"),
          t("allocateTheCostEquallyAcrossAllActive")
        ],
        "fields": [
          t("expenseName"),
          t("costSar"),
          t("frequency"),
          t("expenseCategory"),
          t("recurringExpenseStart"),
          t("dateAndPayerForAOneTime"),
          t("allocateExpenseCost")
        ],
        "note": t("savingAnExpenseRecordsACostOr"),
        "roles": [
          "admin"
        ]
      },
      {
        "title": t("whenDoIRecordAnExpensePayment"),
        "steps": [
          t("whenYouPayStaffAVetOr"),
          t("selectTheExpenseMonthAmountPaidPayment"),
          t("youCanPayPartOfAnExpense"),
          t("forOwnerBilledExpensesRecordTheOwner")
        ],
        "example": t("forAnUnpaidVeterinaryVisitCosting300"),
        "note": t("aClosedMonthRetainsItsExpenseDetails")
      },
      {
        "title": t("howDoIRecordAnOperatingExpense"),
        "steps": [
          t("openExpensesChooseAddExpenseAndEnter")
        ],
        "roles": [
          "employee"
        ]
      }
    ]
  },
  {
    "id": "owners",
    "title": t("owners"),
    "subtitle": t("manageOwnersWithoutAnAccountOrInvitation"),
    "icon": "users",
    "roles": [
      "admin",
      "employee"
    ],
    "topics": [
      {
        "title": t("howDoIAddAnOwnerWithout"),
        "steps": [
          t("selectYourProfilePictureAndNameThen"),
          t("chooseAddOwnerAndEnterTheirName"),
          t("saveThenSelectThisOwnerWhenAdding"),
          t("youCanManageTheirHorsesFeedingAnd")
        ],
        "note": t("addingAnOwnerRecordCreatesNeitherA")
      },
      {
        "title": t("howCanAnOwnerStartUsingThe"),
        "steps": [
          t("theStableOwnerOpensMembersInviteBy"),
          t("theStableOwnerSendsTheLinkFrom"),
          t("theHorseOwnerOpensTheLinkAnd")
        ],
        "note": t("eachLinkIsForOnePersonAnd"),
        "roles": [
          "admin",
          "employee"
        ]
      }
    ]
  },
  {
    "id": "requests",
    "title": t("horseRegistrationRequests"),
    "subtitle": t("submitReviewAndApproveARequest"),
    "icon": "clipboard-list",
    "topics": [
      {
        "title": t("howDoIRequestHorseRegistration"),
        "roles": [
          "owner",
          "viewer",
          "visitor"
        ],
        "steps": [
          t("openHorseRegistrationRequestFromYourAccount"),
          t("enterTheHorseNameAndAgeChoose"),
          t("submitTheRequestStableManagementReviewsIt"),
          t("theHorseAppearsInYourAccountAfter")
        ],
        "note": t("submittingARequestAloneRecordsNeitherAn")
      },
      {
        "title": t("howDoIReviewIncomingRequests"),
        "roles": [
          "admin",
          "employee"
        ],
        "steps": [
          t("openYourProfileMenuAndChooseHorse"),
          t("reviewTheRequestDetailsAndStatusThen"),
          t("waitForOwnerAcceptanceWhenRequiredThen"),
          t("ifYouManageAHorseForAn")
        ],
        "note": t("beforeAddingAHorseDirectlyCheckWhether")
      }
    ]
  },
  {
    "id": "members",
    "title": t("members"),
    "subtitle": t("invitationLinksMembershipChangesSuspensionAndLeaving"),
    "icon": "shield-check",
    "roles": [
      "admin"
    ],
    "topics": [
      {
        "title": t("howDoIInviteAMemberBy"),
        "steps": [
          t("openYourProfileMenuAndChooseMembers"),
          t("forAHorseOwnerSelectTheOwner"),
          t("copyTheLinkOrSendItFrom")
        ],
        "note": t("membersAcceptTheirOwnInvitationsVisitorsCan")
      },
      {
        "title": t("whenShouldIChangeAMembershipType"),
        "steps": [
          t("theStableOwnerManagesMembershipsCorrectsOr"),
          t("staffHandleAvailableOperationsOnlyStableManagement"),
          t("ownersAndTheirAgentsSeeOnlyRecords"),
          t("chooseDisableToStopAccessTemporarilyVerify")
        ],
        "note": t("useAnOwnerRecordToKeepAn")
      },
      {
        "title": t("howDoIRemoveAStableFrom"),
        "steps": [
          t("openTheStableAndSelectYourProfile"),
          t("chooseLeaveThisStableAndConfirm"),
          t("theStableDisappearsFromMyStablesIts")
        ],
        "note": t("stableOwnersCannotLeaveTheirOwnStable")
      }
    ]
  },
  {
    "id": "public-page",
    "title": t("publicPageAndVisitors"),
    "subtitle": t("publishAPageAndAcceptVisitorsAnd"),
    "icon": "compass",
    "topics": [
      {
        "title": t("howDoIPublishMyStablePage"),
        "roles": [
          "admin"
        ],
        "steps": [
          t("openYourProfileMenuAndChoosePublic"),
          t("enterAShortDescriptionChooseACover"),
          t("chooseSubmitForReviewThePageBecomes"),
          t("shareTheLinkFromYourWhatsappThe")
        ],
        "note": t("turningOffShowWhatsappNumberOrChanging")
      },
      {
        "title": t("howDoIVisitAStableAnd"),
        "roles": [
          "visitor"
        ],
        "steps": [
          t("openTheStableFromTheStableDirectory"),
          t("chooseBookYourVisitAndSignIn"),
          t("chooseAServiceDayAndTimeThen"),
          t("forBoardingChooseRequestBoardingTheStable")
        ],
        "note": t("visitorsCanHaveUpToFiveOpen")
      },
      {
        "title": t("whatIsTheDifferenceBetweenAStable"),
        "roles": ["admin"],
        "steps": [
          t("thePersonWhoCreatesTheStableOwns"),
          t("deputiesManageBookingsAndFinanceSendManagement")
        ]
      },
      {
        "title": t("howDoITrySampleData"),
        "roles": [
          "admin"
        ],
        "steps": [
          t("inANewStableWithNoHorses"),
          t("chooseTrySampleDataAndConfirmHorses"),
          t("aSampleDataBannerRemainsWhileSample"),
          t("whenFinishedChooseStableDetailsClearSample")
        ],
        "note": t("stableOwnersAndDeputiesCanManageSample"),
        "primaryOnly": false
      }
    ]
  },
  {
    "id": "notifications",
    "title": t("notifications"),
    "subtitle": t("alertsUpdatesAndSignIn"),
    "icon": "bell",
    "topics": [
      {
        "title": t("whereDoIFindNotifications"),
        "steps": [
          t("openYourProfileMenuAndChooseNotifications"),
          t("whenYouOpenTheAppStableOwners"),
          t("selectAnAlertToOpenItsPage")
        ],
        "note": t("browserAlertsAppearWhenYouOpenThe")
      },
      {
        "title": t("whenDoDuesAndStockAlertsAppear"),
        "roles": [
          "admin",
          "employee"
        ],
        "steps": [
          t("anUnpaidAmountDueTriggersTheCollection", { name: FINANCE.taskCollection }),
          t("stockAlertsUseEachItemSAlert"),
          t("openANotificationToVisitItsPage")
        ],
        "note": t("aDuesReminderRecordsNoPaymentA")
      },
      {
        "title": t("howDoUpdatesAndSignInWork"),
        "steps": [
          t("theBrowserAppUpdatesAutomaticallyThereIs"),
          t("aSignInSessionLastsUpTo"),
          t("onAndroidAfterSevenDaysOrAfter"),
          t("releaseNotesAppearOncePerNewVersion")
        ]
      }
    ]
  },
  {
    "id": "feedback",
    "title": t("appReports"),
    "subtitle": t("openTrackAndShareReports"),
    "icon": "message-square-text",
    "roles": [
      "admin"
    ],
    "topics": [
      {
        "title": t("howDoIOpenAReport"),
        "steps": [
          t("useTheReportsIconAtTheBottom"),
          t("selectOpenReportChooseAnIssueOr"),
          t("reportsFromStableOwnersAndDeputiesGo")
        ],
        "note": t("stableOwnersAndDeputiesOpenAppReports")
      },
      {
        "title": t("howDoITrackOrShareA"),
        "steps": [
          t("theStatusShowsNewInProgressOr"),
          t("theStableOwnerOrDeputyChangesThe"),
          t("chooseShareThisReportThenShareSelected")
        ]
      }
    ]
  },
  {
    "id": "services",
    "title": t("servicesBookings"),
    "subtitle": t("horseServicesAndBookingsForOwnersAnd"),
    "icon": "clipboard-list",
    "topics": [
      {
        "title": t("howDoIAddAService"),
        "steps": [
          t("fromMyAccountOpenServicesBookingsThen"),
          t("addTheServicesOfferedSuchAsBoarding"),
          t("chooseHorseServiceForChargesBilledTo"),
          t("boardingIsTheFirstServiceItsDefault")
        ],
        "roles": [
          "admin",
          "employee"
        ]
      },
      {
        "title": t("monthlyAndPerUseServices"),
        "steps": [
          t("aFixedMonthlyServiceIsAddedAlongside"),
          t("staffRecordPerUseServicesInThe"),
          t("theStableOwnerSetsServicePricesPer"),
          t("servicesArePaidTogetherWithBoardingThe")
        ],
        "roles": [
          "admin",
          "employee"
        ]
      },
      {
        "title": t("howDoBookingsWork"),
        "steps": [
          t("setAVisitorPriceAndAHorse"),
          t("setSessionLengthDaysHoursBreaksAnd"),
          t("ownersAndVisitorsShareEachAppointmentS"),
          t("confirmNewBookingsRecordAttendanceAfterThe")
        ],
        "note": t("eachBookingKeepsTheCancellationPolicyAccepted"),
        "roles": [
          "admin",
          "employee"
        ]
      },
      {
        "title": t("howDoIBookAnAppointment"),
        "steps": [
          t("openServicesSelectTheServiceAndChoose"),
          t("theStableConfirmsTheBookingYouCan"),
          t("cancellationIsFreeBeforeThePolicyDeadline")
        ],
        "note": t("visitorsPayTheStableInCashOr"),
        // إسطبلي (الجولة ٣٢، C-39، الصف 174 وحكم المدير على الصف 177): الحجز للزائر وحده؛ مالك الخيل ووكيله ينسّقان عبر واتساب (التعليمة التالية).
        "roles": [
          "visitor"
        ]
      },
      {
        "title": t("myBookings"),
        "steps": [
          t("ownerBookingViaWhatsapp"),
          t("cancellationIsFreeBeforeThePolicyDeadline")
        ],
        "roles": [
          "owner",
          "viewer"
        ]
      }
    ]
  }
];
export function guidesForRole(role:Role,primary=false) {
  return GUIDE_SECTIONS.filter(s=>!s.roles||s.roles.includes(role))
    .map(s=>({...s,topics:s.topics.filter(t=>(!t.primaryOnly||primary)&&(!t.roles||t.roles.includes(role)))})).filter(s=>s.topics.length);
}
