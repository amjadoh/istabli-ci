import { AMOUNT_PATTERN } from "./amount-text";
export const serverMessages = {
  pageDraftChanged: { ar: "تغيّرت مسودة الصفحة أو صورة غلافها من جهاز آخر؛ راجعها ثم انشرها", en: "The page draft or its cover image was changed on another device. Review it, then publish." },
  suspendedPublish: { ar: "الإسطبل موقوف مؤقتًا من إدارة المنصة؛ لا يمكن نشر الصفحة الآن", en: "The platform has temporarily suspended this stable. The page can't be published now." },
  // إسطبلي (D-131، العطلان 52 و54).
  memberTypeHasHorses: { ar: "لهذا العضو خيل نشط في الإسطبل، فلا يتغيّر نوع عضويته. انقل ملكية الخيل أو أخرجه من الإسطبل أولًا", en: "This member has an active horse at the stable, so the membership type can't be changed. Transfer the horse or check it out first." },
  inviteSameEmail: { ar: "توجد دعوة سارية لهذا البريد بنوع العضوية نفسه. الدعوة الجديدة تلغي السابقة", en: "There is already an open invitation for this email with the same membership type. A new invitation cancels the previous one." },
  // إسطبلي (D-130): مفاتيح «التحكم بالأعضاء» (functions/src/switches.ts وswitches-server.ts).
  switchesStables: { ar: "تغيّر عدد الإسطبلات بعد فتح هذه الشاشة. راجع التنبيه، ثم أوقف المفتاح.", en: "The number of stables changed after you opened this screen. Review the notice, then turn the switch off." },
  controlStoppedStable: { ar: "هذا الإجراء متوقف لك الآن. راجع مالك الإسطبل.", en: "This action is turned off for you right now. Check with the stable owner." },
  controlStoppedManagers: { ar: "هذا الإجراء متوقف لك الآن. راجع مالك الإسطبل أو نائبه.", en: "This action is turned off for you right now. Check with the stable owner or deputy." },
  controlStoppedPlatform: { ar: "هذا الإجراء متوقف الآن من إدارة المنصة.", en: "The platform has turned this action off for now." },
  controlsManagers: { ar: "التحكم بالأعضاء لمالك الإسطبل ونائبه فقط", en: "Only the stable owner and deputy can manage member controls." },
  controlsChanged: { ar: "تغيّرت المفاتيح من جهاز آخر؛ راجعها ثم احفظ", en: "These switches were changed on another device. Review them, then save." },
  controlNotYours: { ar: "هذا المفتاح لا يتغيّر من حسابك", en: "You can't change this switch from your account." },
  controlNotHeld: { ar: "لا يمكنك تغيير مفتاح متوقف عن حسابك", en: "You can't change a switch that is off for your own account." },
  controlInvalid: { ar: "المفتاح المطلوب غير معروف", en: "This switch isn't recognized." },
  // إسطبلي (D-128): حدود الموظف الجديدة (functions/src/staff-rules.ts).
  itemArchived: { ar: "حُذف هذا الصنف. سجّله من جديد باسمه، أو سجّل شراءه، قبل إضافة كمية إليه.", en: "This item was deleted. Add it again by name, or record a purchase, before adding stock." },
  itemNameArchived: { ar: "هذا اسم صنف محذوف له مشتريات سابقة. لاستعماله، أضفه صنفًا جديدًا بالاسم والوحدة نفسيهما.", en: "This is the name of a deleted item with past purchases. To use it, add a new item with the same name and unit." },
  mealUseUnpriced: { ar: "صُرف من هذا الصنف بلا سعر، فلا يُحذف قبل تحديد سعر ما صُرف. يحدده مالك الإسطبل أو نائبه من صفحة الصنف.", en: "Some of this item was used without a price. Set the price of what was used before deleting it. The stable owner or deputy stable owner sets it on the item page." },
  stockUsePriced: { ar: "لا يوجد صرف بلا سعر من هذا الصنف. راجع آخر تحديث", en: "This item has no unpriced use. Check the latest update." },
  expenseCostRequired: { ar: "أدخل مبلغ المصروف، ويكون أكبر من صفر", en: "Enter the expense amount. It must be more than zero." },
  expenseKeepsKind: { ar: "لهذا المصروف أشهر محفوظة، فلا يتغير تكراره ولا كونه راتبًا. احذف هذا المصروف وسجّل مصروفًا جديدًا.", en: "This expense has saved months, so its frequency and salary type can't change. Delete it and record a new expense." },
  expenseStartPaid: { ar: "سُجّل سداد لهذا المصروف في شهر تتغير تكلفته بهذا التاريخ. ألغِ السداد أولًا، ثم غيّر بداية الاحتساب.", en: "A payment is recorded for this expense in a month whose cost would change with this date. Cancel the payment first, then change the start date." },
  expenseInClosedMonth: { ar: "المصروف محسوب في شهر مقفل ولا يمكن إلغاؤه", en: "This expense is counted in a closed month and can't be canceled." },
  staffOwnToday: { ar: "هذا الإجراء لمالك الإسطبل أو نائبه؛ ويستطيع الموظف إجراءه على ما سجّله بنفسه في يوم تسجيله فقط.", en: "Only the stable owner or deputy stable owner can do this. Staff can do it only for their own records, on the day they were recorded." },
  staffRecordOnly: { ar: "يلغي الموظف الخدمة المسجّلة حسب عدد المرات فقط؛ إلغاء هذا البند لمالك الإسطبل أو نائبه.", en: "Staff can cancel only services recorded per use. Only the stable owner or deputy stable owner can cancel this item." },
  staffItemPaid: { ar: "على هذا البند دفعة مسجّلة؛ تعديله أو إلغاؤه لمالك الإسطبل أو نائبه.", en: "This item has a recorded payment. Only the stable owner or deputy stable owner can change or cancel it." },
  staffItemTransferred: { ar: "انتقلت ملكية الخيل بعد تسجيل هذا البند؛ تعديله أو إلغاؤه لمالك الإسطبل أو نائبه.", en: "The horse changed owners after this item was recorded. Only the stable owner or deputy stable owner can change or cancel it." },
  staffCorrectedByManager: { ar: "عدّل مالك الإسطبل أو نائبه هذا السجل؛ أي تعديل بعده لهما.", en: "The stable owner or deputy stable owner edited this record. Only they can change it now." },
  staffMonthLocked: { ar: "هذا الشهر مقفل على الموظف؛ التصحيح فيه لمالك الإسطبل أو نائبه.", en: "This month is closed for staff. Only the stable owner or deputy stable owner can make corrections in it." },
  settingsStaffFields: { ar: "يعدّل الموظف اسم الإسطبل وموقعه وأرقام التواصل فقط؛ بقية الإعدادات لمالك الإسطبل أو نائبه.", en: "Staff can edit only the stable's name, location and contact numbers. Other settings are for the stable owner or deputy stable owner." },
  invitesStaff: { ar: "يدعو الموظف مالك خيل أو وكيله فقط؛ دعوة الموظف والنائب من مالك الإسطبل", en: "Staff can invite only a horse owner or an owner's agent. The stable owner invites staff and deputies." },
  logoTeam: { ar: "شعار الإسطبل لإدارة الإسطبل والموظف فقط", en: "Only stable management and staff can change the stable logo." },
  requestNotYours: { ar: "الطلب غير موجود ضمن طلباتك", en: "This request isn't one of yours." },
  requestTimingCancel: { ar: "افتح طلب تغيير موعد الدفع لإلغائه", en: "Open the due date change request to cancel it." },
  withdrawOwnBoardingOnly: { ar: "يمكنك سحب طلب الإيواء الذي أرسلته فقط", en: "You can only withdraw a boarding request you sent." },
  newOwnerInvalid: { ar: "بيانات المالك الجديد غير صحيحة", en: "The new owner’s details aren’t valid." },
  horseFormSaved: { ar: "حُفظ هذا الخيل في محاولة سابقة؛ أغلق النموذج وراجع قائمة الخيل قبل أي تعديل", en: "This horse was saved in an earlier attempt. Close the form and check the horse list before making changes." },
  requestWithdrawOwnerOnly: { ar: "سحب الطلب لصاحبه؛ يمكنك رفضه من «الطلبات»", en: "Only the person who sent a request can withdraw it. You can decline it under Requests." },
  requestAlreadyReviewed: { ar: "لا يمكن سحب الطلب بعد مراجعته. راجع آخر تحديث", en: "You can't withdraw a request after it has been reviewed. Check the latest update." },
  questionAnswerRequired: { ar: "اكتب الرد على السؤال", en: "Enter your answer to the question." },
  visitorLeaveBooking: { ar: "لديك حجز قادم في هذا الإسطبل. ألغِه من «حجوزاتي» أولًا، ثم غادر الإسطبل.", en: "You have an upcoming booking at this stable. Cancel it in My bookings first, then leave the stable." },
  expenseAmountStaff: { ar: "تعديل مبلغ مصروف مسجّل أو شهره أو تكراره لمالك الإسطبل أو نائبه.", en: "Only the stable owner or deputy can change a recorded expense's amount, month or frequency." },
  returnDateRequired: { ar: "حدد تاريخ رجوع الخيل إلى الإسطبل", en: "Choose the date the horse returned to the stable." },
  exitBeforeReturn: { ar: "رجع الخيل إلى الإسطبل بعد هذا التاريخ. اختر تاريخ خروج في يوم رجوعه أو بعده", en: "The horse returned to the stable after this date. Choose a departure date on or after the day it returned." },
  returnDateRange: { ar: "تاريخ الرجوع يجب أن يكون بين تاريخ الخروج واليوم", en: "The return date must be between the departure date and today." },
  serviceStartInvalid: { ar: "حدد تاريخ بدء الخدمة", en: "Choose the service start date." },
  serviceStartBeforeEntry: { ar: "تاريخ بدء الخدمة يسبق دخول الخيل إلى الإسطبل", en: "The service start date is before the horse arrived at the stable." },
  serviceStartHorseAbsent: { ar: "الخيل لم يكن في الإسطبل في تاريخ بدء الخدمة", en: "The horse was not at the stable on the service start date." },
  serviceStartBeforeBooks: { ar: "تاريخ بدء الخدمة يسبق بداية الحسابات في الإسطبل", en: "The service start date is before the stable's accounting start." },
  serviceStartClosedMonth: { ar: "تاريخ بدء الخدمة يحتسب رسومًا في شهر مقفل؛ اختر تاريخًا في شهر مفتوح", en: "This service start date would add fees to a closed month. Choose a date in an open month." },
  serviceStartTooLate: { ar: "تاريخ بدء الخدمة لا يتجاوز نهاية الشهر القادم", en: "The service start date can't be later than the end of next month." },
  serviceStartServedDays: { ar: "تاريخ بدء الخدمة يقع في أيام محتسبة قبل إيقافها؛ اختر يوم الإيقاف أو يومًا بعده", en: "This service start date falls on days already charged before the service was stopped. Choose the stop date or later." },
  serviceAlreadyChargedInMonth: { ar: "الخدمة محتسبة على هذا الخيل في شهر هذا التاريخ", en: "This service is already charged to this horse in that month." },
  "boardingStartBeforeArrivalMonth": {
    "ar": "بداية احتساب رسوم الإيواء لا تسبق شهر دخول الخيل",
    "en": "Boarding fees cannot start before the horse's arrival month."
  },
  "boardingStartAfterClosedReport": {
    "ar": "رسوم إيواء هذا الخيل لشهر مقفل محسوبة في تقرير محفوظ؛ لا تبدأ رسوم الإيواء بعد ذلك الشهر",
    "en": "This horse's boarding fees for a closed month are counted in a saved report. Boarding fees can't start after that month."
  },
  "chooseBoardingStartMonth": {
    "ar": "حدد شهر بداية احتساب رسوم الإيواء",
    "en": "Choose the month boarding fees start."
  },
  "paymentBeforeAccountingStart": {
    "ar": "تاريخ استلام الدفعة يسبق بداية الحسابات في الإسطبل",
    "en": "The payment date is before the stable's accounting start."
  },
  "accountDisabled": {
    "ar": "الحساب معطل",
    "en": "Account disabled"
  },
  "accountDisabledOrDeleted": {
    "ar": "الحساب معطل أو محذوف",
    "en": "Account disabled or deleted"
  },
  "thisEmailDoesNotMatchTheRegisteredMembership": {
    "ar": "البريد لا يطابق العضوية المسجلة",
    "en": "This email does not match the registered membership."
  },
  "unknownMembershipTypeContactTheStableOwner": {
    "ar": "نوع العضوية غير معروف. راجع مالك الإسطبل",
    "en": "Unknown membership type. Contact the stable owner."
  },
  "yourAccountIsBeingDeleted": {
    "ar": "حسابك قيد الحذف",
    "en": "Your account is being deleted."
  },
  "contactSupportToDeleteAPlatformAdministratorAccount": {
    "ar": "لحذف حساب مشرف المنصة تواصل مع الدعم.",
    "en": "Contact support to delete a platform administrator account."
  },
  "typeDeleteToConfirm": {
    "ar": "اكتب كلمة حذف للتأكيد",
    "en": "Type Delete to confirm."
  },
  "youAreTheOnlyStableOwnerAndOtherMembers": {
    "ar": "أنت مالك الإسطبل وفيه أعضاء آخرون. أزِلهم أولًا من «الأعضاء» (من له خيل نشطة تُخرج خيله قبل إزالته)، ثم احذف حسابك.",
    "en": "You own this stable and it has other members. Remove them first from Members (check out a member's active horses before removing them), then delete your account."
  },
  "theStableHasHorsesOrBookingsContactTheStable": {
    "ar": "في الإسطبل سجلات خيل أو حجوزات، فلا يُحذف حساب مالكه من التطبيق. أرسل بلاغًا من قائمة اسمك لنراجع ذلك معك.",
    "en": "The stable has horse or booking records, so its owner's account cannot be deleted in the app. Send a report from your name menu and we will review it with you."
  },
  "aBookingIsStillOpenCancelItInMy": {
    "ar": "لديك حجز لم يُحسم. افتح حجوزاتك لإلغائه أو تواصل مع الإسطبل.",
    "en": "A booking is still open. Cancel it in My bookings or contact the stable."
  },
  "aRequestIsStillOpenContactTheStable": {
    "ar": "لديك طلب لم يُحسم. تواصل مع الإسطبل.",
    "en": "A request is still open. Contact the stable."
  },
  "askTheStableOwnerToCheckYourHorsesOut": {
    "ar": "اطلب من مالك الإسطبل إخراج الخيل المسجلة أولًا.",
    "en": "Ask the stable owner to check your horses out first."
  },
  "anAmountIsOutstandingPayItOrContactThe": {
    "ar": "يوجد مبلغ مستحق. سدّد أو تواصل مع الإسطبل.",
    "en": "An amount is outstanding. Pay it or contact the stable."
  },
  "enterTheStableNameToConfirmDeletion": {
    "ar": "اكتب اسم الإسطبل لتأكيد حذفه.",
    "en": "Enter the stable name to confirm deletion."
  },
  "theHorsePhotoIsInvalidOrTooLarge": {
    "ar": "صورة الخيل غير صالحة أو حجمها كبير",
    "en": "The horse photo is invalid or too large."
  },
  "invalidDate": {
    "ar": "التاريخ غير صحيح",
    "en": "Invalid date."
  },
  "recordNotFound": {
    "ar": "السجل غير موجود",
    "en": "Record not found."
  },
  "onlyTheHorseOwnerAndTheOwnerSAgent": {
    "ar": "هذه العملية متاحة لمالك الخيل ووكيل المالك",
    "en": "Only the horse owner and the owner’s agent can do this."
  },
  "onlyTheStableOwnerCanPerformThisAction": {
    "ar": "هذا الإجراء غير متاح إلا لمالك الإسطبل",
    "en": "Only the stable owner can perform this action."
  },
  "thisActionRequiresTheStableOwner": {
    "ar": "هذه العملية لمالك الإسطبل فقط",
    "en": "This action requires the stable owner."
  },
  "onlyStableManagementAndStaffCanDoThis": {
    "ar": "هذه العملية متاحة للإدارة والموظف فقط",
    "en": "Only stable management and staff can do this."
  },
  "visitorAccountsCannotPerformThisAction": {
    "ar": "هذه العملية غير متاحة لحساب الزائر",
    "en": "Visitor accounts cannot perform this action."
  },
  "invalidActionId": {
    "ar": "معرف العملية غير صحيح",
    "en": "Invalid action ID."
  },
  "scheduledUseIsPendingForThisItemTryAgain": {
    "ar": "لهذا الصنف صرف مجدول لم يُسجَّل بعد. حاول بعد اكتمال تسجيله.",
    "en": "Scheduled use is pending for this item. Try again after it is recorded."
  },
  "stockUseForAPreviousPeriodIsUpdatingTry": {
    "ar": "جارٍ تحديث استهلاك المخزون للفترة السابقة؛ أعد المحاولة بعد اكتمال المزامنة",
    "en": "Stock use for a previous period is updating. Try again after synchronization."
  },
  "onlyTheStableOwnerCanInitializeAccounts": {
    "ar": "تهيئة الحسابات لمالك الإسطبل فقط",
    "en": "Only the stable owner can initialize accounts."
  },
  "theFirstHorseSDateChangedReviewSetup": {
    "ar": "تغير تاريخ أول خيل؛ راجع التهيئة",
    "en": "The first horse’s date changed. Review setup."
  },
  "theAccountingStartDateIsFixedAndCannotChange": {
    "ar": "بداية الحسابات مثبتة ولا تُغيّر تلقائيًا",
    "en": "The accounting start date is fixed and cannot change automatically."
  },
  "theSalaryStartRecordChanged": {
    "ar": "سجل بداية الراتب تغير",
    "en": "The salary start record changed."
  },
  "thisPaymentWasAlreadyChanged": {
    "ar": "السداد سبق تعديله",
    "en": "This payment was already changed."
  },
  "onlyTheStableOwnerCanChangeTheAccrualStart": {
    "ar": "تعديل بداية الاحتساب لمالك الإسطبل فقط",
    "en": "Only the stable owner can change the accrual start."
  },
  "thisExpenseDoesNotRecur": {
    "ar": "المصروف غير متكرر",
    "en": "This expense does not recur."
  },
  "theAccrualStartMustBeTodayOrEarlier": {
    "ar": "لا يمكن بدء الاحتساب بتاريخ مستقبلي",
    "en": "The accrual start must be today or earlier."
  },
  "onlyTheStableOwnerCanRecordHistoricalPayments": {
    "ar": "تسجيل السداد التاريخي لمالك الإسطبل فقط",
    "en": "Only the stable owner can record historical payments."
  },
  "setTheMonthlySalaryAndAccountingStart": {
    "ar": "حدد الراتب الشهري وبداية الحسابات",
    "en": "Set the monthly salary and accounting start."
  },
  "theFinalMonthIsInTheFuture": {
    "ar": "آخر شهر يتجاوز التاريخ الحالي",
    "en": "The final month is in the future."
  },
  "thePeriodExceedsTheAllowedLength": {
    "ar": "الفترة أطول من الحد المسموح",
    "en": "The period exceeds the allowed length."
  },
  "thePaymentDateIsInTheFuture": {
    "ar": "تاريخ سداد مستقبلي",
    "en": "The payment date is in the future."
  },
  "aHistoricalPaymentForThisPeriodWasChangedReview": {
    "ar": "يوجد سداد تاريخي معدل لهذه الفترة؛ راجع السجل",
    "en": "A historical payment for this period was changed. Review its record."
  },
  "invalidEmailAddress": {
    "ar": "البريد غير صحيح",
    "en": "Invalid email address."
  },
  "useAddHorseOnTheHorsesPage": {
    "ar": "استخدم إضافة خيل من صفحة الخيل",
    "en": "Use Add horse on the Horses page."
  },
  "selectTheRequestType": {
    "ar": "حدد نوع الطلب",
    "en": "Select the request type."
  },
  "youHaveThreeOpenRequestsAtThisStableWait": {
    "ar": "لديك ثلاثة طلبات مفتوحة في هذا الإسطبل؛ انتظر الرد على أحدها قبل طلب جديد",
    "en": "You have three open requests at this stable. Wait for a reply before submitting another."
  },
  "youHaveTenOpenRequestsAtThisStableWait": {
    "ar": "لديك عشرة طلبات مفتوحة في هذا الإسطبل؛ انتظر الرد عليها قبل طلب جديد",
    "en": "You have ten open requests at this stable. Wait for replies before submitting another."
  },
  "openTheAdditionalServiceRequestToReviewIt": {
    "ar": "افتح طلب إضافة الخدمة لمراجعته",
    "en": "Open the additional service request to review it."
  },
  "thisRequestWasAlreadyReviewed": {
    "ar": "تمت مراجعة الطلب بالفعل",
    "en": "This request was already reviewed."
  },
  "invalidRequestStatus": {
    "ar": "حالة الطلب غير صحيحة",
    "en": "Invalid request status."
  },
  "enterMonthlyBoardingFees": {
    "ar": "اكتب رسوم الإيواء الشهرية",
    "en": "Enter monthly boarding fees."
  },
  "youCanApproveOnlyYourOwnRequest": {
    "ar": "يمكنك الموافقة على طلبك فقط",
    "en": "You can approve only your own request."
  },
  "thisRequestIsNotAwaitingYourApproval": {
    "ar": "الطلب ليس بانتظار موافقتك",
    "en": "This request is not awaiting your approval."
  },
  "stableManagementHasYetToReviewThisRequest": {
    "ar": "الطلب لم تراجعه إدارة الإسطبل بعد",
    "en": "Stable management has yet to review this request."
  },
  "invalidRequestType": {
    "ar": "نوع الطلب غير صحيح",
    "en": "Invalid request type."
  },
  "chooseApproveOrDecline": {
    "ar": "اختر الموافقة أو الرفض",
    "en": "Choose approve or decline."
  },
  "invalidRequestFees": {
    "ar": "رسوم الطلب غير صحيحة",
    "en": "Invalid request fees."
  },
  "horseAlreadyRegistered": {
    "ar": "الخيل مسجل بالفعل",
    "en": "Horse already registered."
  },
  "accountUnavailable": {
    "ar": "الحساب غير متاح",
    "en": "Account unavailable."
  },
  "restoreTheHorseBeforeEditingIt": {
    "ar": "استعد الخيل قبل تعديله",
    "en": "Restore the horse before editing it."
  },
  "ownerRecordDisabledOrDeleted": {
    "ar": "سجل المالك معطل أو محذوف",
    "en": "Owner record disabled or deleted."
  },
  "invalidHorseStatus": {
    "ar": "حالة الخيل غير صحيحة",
    "en": "Invalid horse status."
  },
  "selectTheFeedingFrequency": {
    "ar": "حدد تكرار التغذية",
    "en": "Select the feeding frequency."
  },
  "chooseADayOfTheWeek": {
    "ar": "اختر يوم الأسبوع",
    "en": "Choose a day of the week."
  },
  "enterAWholeNumberOfFeedingsUpTo1000": {
    "ar": "عدد مرات التغذية يجب أن يكون عددًا صحيحًا لا يتجاوز 1000",
    "en": "Enter a whole number of feedings up to 1000."
  },
  "selectUpTo20FeedTypes": {
    "ar": "الحد الأقصى 20 نوع تغذية",
    "en": "Select up to 20 feed types."
  },
  "aFeedItemCanAppearOnlyOncePerHorse": {
    "ar": "لا يمكن تكرار صنف التغذية لنفس الخيل",
    "en": "A feed item can appear only once per horse."
  },
  "feedingPlanHistoryNeedsMigrationBeforeEditing": {
    "ar": "سجل برامج التغذية يحتاج ترحيلًا قبل التعديل",
    "en": "Feeding plan history needs migration before editing."
  },
  "thisHorseHasAnAccountStatementUseCheckHorse": {
    "ar": "الخيل مرتبط بكشف حساب؛ استخدم إخراج الخيل لإيقاف الإيواء مع حفظ مستحقاته",
    "en": "This horse has an account statement. Use Check horse out to stop boarding and preserve dues."
  },
  "afterPaymentsAreRecordedChangeTheDueDateIn": {
    "ar": "موعد الاستحقاق يحدّث من كشف الحساب بعد تسجيل الدفعات",
    "en": "After payments are recorded, change the due date in the account statement."
  },
  "thisHorseHasAnAccountStatementItsOwnerCannot": {
    "ar": "الخيل مرتبط بكشف حساب؛ لا يمكن تغيير المالك مباشرة",
    "en": "This horse has an account statement. Its owner cannot be changed directly."
  },
  "selectWhenTheOwnerPaysStartOrEndOf": {
    "ar": "حدد موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر",
    "en": "Choose the boarding fee due date: start or end of each month."
  },
  "chooseHowToCalculateBoardingFees": {
    "ar": "حدد أساس احتساب رسوم الإيواء",
    "en": "Choose the boarding fee basis."
  },
  "theArrivalDateIsLinkedToAnAccountStatement": {
    "ar": "تاريخ الدخول مرتبط بكشف الحساب ولا يمكن تغييره",
    "en": "The arrival date is linked to an account statement and cannot be changed."
  },
  "horseArchived": {
    "ar": "الخيل مؤرشف",
    "en": "Horse archived."
  },
  "chooseADepartureReason": {
    "ar": "حدد سبب الخروج",
    "en": "Choose a departure reason."
  },
  "departureMustBeBetweenArrivalAndToday": {
    "ar": "الخروج يجب أن يكون بين الدخول واليوم",
    "en": "Departure must be between arrival and today."
  },
  "thisStayIsAlreadyClosed": {
    "ar": "فترة الإقامة مغلقة بالفعل",
    "en": "This stay is already closed."
  },
  "thisHorseIsNotArchived": {
    "ar": "الخيل غير مؤرشف",
    "en": "This horse is not archived."
  },
  "theRecordedDepartureIsInTheFutureCorrectIt": {
    "ar": "تاريخ الخروج المسجل بعد اليوم؛ صحح التاريخ قبل الاستعادة",
    "en": "The recorded departure is in the future. Correct it before restoring the horse."
  },
  "thisItemAlreadyExistsSelectItAndRecordA": {
    "ar": "هذا الصنف موجود؛ استخدم «المالية» ثم «مشتريات المخزون» ثم «شراء» باسم الصنف",
    "en": "This item already exists. Use Finance, then Stock purchases, then Buy and the item name."
  },
  "chooseFeedOrSupplies": {
    "ar": "اختر التغذية أو المستلزمات",
    "en": "Choose Feed or Supplies."
  },
  "reviewTheCategoryOfEarlierStockUseBeforeChanging": {
    "ar": "راجع تصنيف حركات الصرف القديمة لهذا الصنف قبل تغيير التصنيف.",
    "en": "Review the category of earlier stock use before changing this category."
  },
  "registerTheItemFirstThenAddStockThroughA": {
    "ar": "سجّل الصنف أولًا، ثم أضف الكمية من الشراء أو الجرد.",
    "en": "Register the item first, then add stock through a purchase or count."
  },
  "thisUnitIsLinkedToBatchesOrAutomaticDeductions": {
    "ar": "لا يمكن تغيير وحدة صنف مرتبط بدفعات أو صرف تلقائي؛ أنشئ صنفًا مستقلًا للوحدة الجديدة",
    "en": "This unit is linked to batches or automatic use. Create a separate item for the new unit."
  },
  "thePurchaseAmountExceedsTheActionLimit": {
    "ar": "قيمة الشراء تتجاوز حد العملية",
    "en": "The purchase amount exceeds the action limit."
  },
  "purchasesCannotHaveFutureDates": {
    "ar": "لا يمكن تسجيل شراء بتاريخ مستقبلي",
    "en": "Purchases cannot have future dates."
  },
  "chooseAPaymentMethod": {
    "ar": "حدد طريقة الدفع",
    "en": "Choose a payment method."
  },
  "purchaseAlreadyRecorded": {
    "ar": "عملية الشراء مسجلة بالفعل",
    "en": "Purchase already recorded."
  },
  "selectTheSupplierAndInvoiceNumber": {
    "ar": "حدد المورد مع رقم الفاتورة",
    "en": "Select the supplier and invoice number."
  },
  "thisSupplierInvoiceIsAlreadyRecorded": {
    "ar": "هذه الفاتورة مسجلة للمورد بالفعل",
    "en": "This supplier invoice is already recorded."
  },
  "anIdenticalPurchaseExistsForThisItemQuantityAmount": {
    "ar": "يوجد شراء بنفس الصنف والكمية والمبلغ والتاريخ؛ راجع السجل أو أكد أنه شراء مستقل",
    "en": "An identical purchase exists for this item, quantity, amount and date. Review the record or confirm this is a separate purchase."
  },
  "onlyTheStableOwnerCanCorrectAPurchase": {
    "ar": "تصحيح عملية الشراء لمالك الإسطبل فقط",
    "en": "Only the stable owner can correct a purchase."
  },
  "selectTheOriginalPurchaseInStockMovements": {
    "ar": "اختر عملية الشراء الأصلية من سجل المخزون",
    "en": "Select the original purchase in stock movements."
  },
  "thePurchaseChangedReopenStockMovements": {
    "ar": "تغيرت عملية الشراء؛ افتح سجل الحركات من جديد",
    "en": "The purchase changed. Reopen stock movements."
  },
  "theQuantityAndAmountAreUnchanged": {
    "ar": "لم تتغير الكمية أو المبلغ",
    "en": "The quantity and amount are unchanged."
  },
  "theItemUnitChangedReviewThePurchaseUnitBefore": {
    "ar": "تغيرت وحدة الصنف؛ راجع وحدة الشراء قبل التصحيح",
    "en": "The item unit changed. Review the purchase unit before correcting it."
  },
  "reviewThePurchaseAndPaymentLinksTheCorrectionWas": {
    "ar": "روابط الشراء والسداد تحتاج مراجعة؛ لم يُحفظ التصحيح",
    "en": "Review the purchase and payment links. The correction was not saved."
  },
  "thisCorrectionIdIsAlreadyUsed": {
    "ar": "معرف التصحيح مستخدم",
    "en": "This correction ID is already used."
  },
  "theCorrectionWouldMakeStockNegativeReconcilePhysicalStock": {
    "ar": "التصحيح يجعل المتوفر سالبًا؛ اجرد المخزون أولًا ثم صحح الشراء",
    "en": "The correction would make stock negative. Count stock first."
  },
  "adjustmentAlreadyRecorded": {
    "ar": "التسوية مسجلة بالفعل",
    "en": "Adjustment already recorded."
  },
  "confirmAutomaticDeductionsFromActualStock": {
    "ar": "أكد تفعيل الصرف التلقائي من المتوفر فعليًا",
    "en": "Confirm automatic use from actual stock."
  },
  "chooseADateInTheCurrentMonth": {
    "ar": "اختر موعدًا من الشهر الحالي",
    "en": "Choose a date in the current month."
  },
  "theHorseWasOutsideTheStableOnThisDate": {
    "ar": "الخيل غير موجود بالإسطبل في هذا الموعد",
    "en": "The horse was outside the stable on this date."
  },
  "noMealForThisItemIsScheduledOnThe": {
    "ar": "لا توجد وجبة مجدولة لهذا الصنف في الموعد المحدد",
    "en": "No meal for this item is scheduled on the selected date."
  },
  "thisMealWasAlreadySkipped": {
    "ar": "تم تخطي هذه الوجبة بالفعل",
    "en": "This meal was already skipped."
  },
  "feedingExceptionHistoryNeedsMigrationBeforeContinuing": {
    "ar": "سجل استثناءات التغذية يحتاج ترحيلًا قبل المتابعة",
    "en": "Feeding exception history needs migration before continuing."
  },
  "aHorseSFeedingPlanUsesThisItem": {
    "ar": "الصنف مرتبط بتغذية خيل",
    "en": "A horse’s feeding plan uses this item."
  },
  "recordAMovementThatBringsStockToZeroBefore": {
    "ar": "يجب تصفير المتوفر من الصنف بحركة موثقة قبل الحذف",
    "en": "Record a movement that brings stock to zero before deleting the item."
  },
  "selectTheMovementType": {
    "ar": "حدد نوع الحركة",
    "en": "Select the movement type."
  },
  "quantityExceedsAvailableStock": {
    "ar": "الكمية تتجاوز المتوفر",
    "en": "Quantity exceeds available stock."
  },
  "onlyTheStableOwnerCanValueOpeningStock": {
    "ar": "اعتماد قيمة المخزون القديم لمالك الإسطبل فقط",
    "en": "Only the stable owner can value opening stock."
  },
  "chooseUnpricedStock": {
    "ar": "اختر مخزونًا غير مسعر",
    "en": "Choose unpriced stock."
  },
  "theQuantityChangedReopenStockValuation": {
    "ar": "تغيرت الكمية؛ افتح الاعتماد من جديد",
    "en": "The quantity changed. Reopen stock valuation."
  },
  "useUpToEightDecimalPlacesForQuantities": {
    "ar": "دقة الكمية تتجاوز ثماني منازل عشرية",
    "en": "Use up to eight decimal places for quantities."
  },
  "quantityExceedsUnpricedStock": {
    "ar": "الكمية تتجاوز المخزون غير المسعر",
    "en": "Quantity exceeds unpriced stock."
  },
  "theOpeningStockDateMustBeTodayOrEarlier": {
    "ar": "تاريخ المخزون القديم لا يكون مستقبليًا",
    "en": "The opening stock date must be today or earlier."
  },
  "onlyTheStableOwnerCanAccessSalaries": {
    "ar": "الرواتب لمالك الإسطبل فقط",
    "en": "Only the stable owner can access salaries."
  },
  "thisExpenseHasPaymentsCreateANewExpenseFor": {
    "ar": "المصروف مرتبط بسداد؛ أنشئ مصروفًا جديدًا للتغييرات",
    "en": "This expense has payments. Create a new expense for changes."
  },
  "anExpenseWithAnAmountAlreadyCollectedCannotBe": {
    "ar": "لا يمكن تعديل مصروف استُلم جزء منه",
    "en": "An expense with an amount already received cannot be edited."
  },
  "chooseAFrequency": {
    "ar": "حدد التكرار",
    "en": "Choose a frequency."
  },
  "chooseHowToAllocateThisExpense": {
    "ar": "حدد طريقة توزيع المصروف",
    "en": "Choose how to allocate this expense."
  },
  "chooseTheHorsesForThisExpense": {
    "ar": "اختر الخيل المرتبطة بالمصروف",
    "en": "Choose the horses for this expense."
  },
  "chooseAnExpenseCategory": {
    "ar": "حدد تصنيف المصروف",
    "en": "Choose an expense category."
  },
  "recordStockPurchasesInExpensesUnderStockPurchasesTo": {
    "ar": "شراء المخزون يسجل من مشتريات المخزون في المصروفات، لمنع تكرار الفاتورة",
    "en": "Record stock purchases in Expenses under Stock purchases to avoid duplicate invoices."
  },
  "chooseAnExpenseType": {
    "ar": "حدد نوع المصروف",
    "en": "Choose an expense type."
  },
  "chooseTheFeedItemForThesePurchases": {
    "ar": "اختر صنف التغذية المرتبط بالمشتريات",
    "en": "Choose the feed item for these purchases."
  },
  "chooseWhoPaysTheExpense": {
    "ar": "حدد من يتحمل المصروف",
    "en": "Choose who pays the expense."
  },
  "theStableCoversExpensesForStableOwnedHorsesThese": {
    "ar": "مصروفات خيل «ملك الإسطبل» على الإسطبل ولا تُضاف على المالك",
    "en": "The stable covers expenses for stable-owned horses. These cannot be billed to an owner."
  },
  "ownerBilledExpensesMustBeOneTimeOperatingExpenses": {
    "ar": "بند «مصروفات على المالك» يجب أن يكون تشغيلًا لمرة واحدة على خيل محددة",
    "en": "Owner-billed expenses must be one-time operating expenses for specific horses."
  },
  "onlyTheStableOwnerCanDeleteAnExpense": {
    "ar": "حذف المصروف لمالك الإسطبل فقط",
    "en": "Only the stable owner can delete an expense."
  },
  "thisExpenseHasPaymentRecordsAndCannotBeDeleted": {
    "ar": "المصروف مرتبط بسجلات سداد ولا يمكن حذفه",
    "en": "This expense has payment records and cannot be deleted."
  },
  "thisExpenseHasACollectionRecordAndCannotBe": {
    "ar": "المصروف مرتبط بدفعة مستلمة ولا يمكن حذفه",
    "en": "This expense is linked to a payment received and cannot be deleted."
  },
  "thisPurchaseIsRecordedAndPaidThroughInventoryDo": {
    "ar": "شراء هذا الصنف يسجل ويسدد من المخزون؛ لا تسدد خطة الشراء مرة أخرى",
    "en": "This purchase is recorded and paid through Inventory. Do not pay its plan again."
  },
  "thisExpenseIsFullyPaidForThisPeriod": {
    "ar": "تم سداد هذا المصروف بالكامل لهذه الفترة",
    "en": "This expense is fully paid for this period."
  },
  "outstandingChangedRefreshBeforeRecordingPayment": {
    "ar": "تغير المبلغ المتبقي؛ حدّث الشاشة قبل السداد",
    "en": "Outstanding changed. Refresh before recording payment."
  },
  "amountExceedsOutstandingForThisPeriodRecordExtraCosts": {
    "ar": "المبلغ يتجاوز المتبقي لهذه الفترة؛ سجل التكلفة الإضافية كمصروف مستقل",
    "en": "Amount exceeds outstanding for this period. Record extra costs as a separate expense."
  },
  "paymentDatePrecedesTheStartOfAccounts": {
    "ar": "تاريخ السداد يسبق بداية الحسابات",
    "en": "Payment date precedes the start of accounts."
  },
  "paymentsCannotHaveFutureDates": {
    "ar": "لا يمكن تسجيل سداد بتاريخ مستقبلي",
    "en": "Payments cannot have future dates."
  },
  "onlyTheStableOwnerCanCancelPayments": {
    "ar": "إلغاء السداد لمالك الإسطبل فقط",
    "en": "Only the stable owner can cancel payments."
  },
  "thisStockPaymentIsLinkedToItsInvoiceAnd": {
    "ar": "سداد شراء المخزون مرتبط بفاتورته وحركته؛ لا يلغى من سداد المصروفات",
    "en": "This stock payment is linked to its invoice and movement. It cannot be canceled under expense payments."
  },
  "paymentAlreadyCancelled": {
    "ar": "تم إلغاء السداد سابقًا",
    "en": "Payment already canceled."
  },
  "onlyTheStableOwnerCanSaveFinancialReports": {
    "ar": "حفظ التقرير المالي لمالك الإسطبل فقط",
    "en": "Only the stable owner can save financial reports."
  },
  "aSavedReportAlreadyExistsForThisMonth": {
    "ar": "يوجد تقرير محفوظ لهذا الشهر",
    "en": "A saved report already exists for this month."
  },
  "theReportExceedsTheSaveLimitExportToExcel": {
    "ar": "التقرير أكبر من حد الحفظ؛ استخدم تصدير Excel",
    "en": "The report exceeds the save limit. Export to Excel."
  },
  "onlyTheStableOwnerCanCancelAnOwnerPayment": {
    "ar": "إلغاء دفعة المالك لمالك الإسطبل فقط",
    "en": "Only the stable owner can cancel an owner payment."
  },
  "paymentAlreadyCancelledOrCorrected": {
    "ar": "الدفعة ملغاة أو سبق تصحيحها",
    "en": "Payment already canceled or corrected."
  },
  "theStatementChangedRefreshBeforeCancellingThePayment": {
    "ar": "تغير كشف الحساب؛ حدّث الشاشة قبل إلغاء الدفعة",
    "en": "The statement changed. Refresh before canceling the payment."
  },
  "onlyTheStableOwnerCanCorrectOwnerPayments": {
    "ar": "تصحيح دفعة المالك لمالك الإسطبل فقط",
    "en": "Only the stable owner can correct owner payments."
  },
  "paymentsReceivedDoNotCoverThisHorse": {
    "ar": "الخيل غير مشمول بالدفعات المستلمة",
    "en": "Payments received do not cover this horse."
  },
  "theStatementChangedRefreshBeforeRecordingPayment": {
    "ar": "تغير كشف الحساب؛ حدّث الشاشة قبل تسجيل الدفعة",
    "en": "The statement changed. Refresh before recording payment."
  },
  "chooseAPaymentType": {
    "ar": "حدد نوع الدفعة",
    "en": "Choose a payment type."
  },
  "theDateReceivedMustBeTodayOrEarlier": {
    "ar": "لا يمكن تسجيل دفعة بتاريخ مستقبلي",
    "en": "The date received must be today or earlier."
  },
  "thePaymentDatePrecedesTheHorseSArrival": {
    "ar": "تاريخ استلام الدفعة يسبق دخول الخيل",
    "en": "The payment date precedes the horse’s arrival."
  },
  "enterBetweenOneHalalaAndOneMillionSar": {
    "ar": "المبلغ يجب أن يكون بين 0.01 و1,000,000.00 ر.س",
    "en": "Enter between one halala and one million SAR."
  },
  "paymentIdAlreadyUsed": {
    "ar": "معرف الدفعة مستخدم سابقًا",
    "en": "Payment ID already used."
  },
  "chooseHowThePaymentWasReceived": {
    "ar": "حدد طريقة استلام الدفعة",
    "en": "Choose how the payment was received."
  },
  "invalidMonthSelection": {
    "ar": "الأشهر المحددة غير صحيحة",
    "en": "Invalid month selection."
  },
  "theOwnerHasOverdueAmountsChooseOverduePaymentAnd": {
    "ar": "على المالك متأخر؛ اختر «سداد المتأخر» وحدد الأشهر مع الشهر الحالي",
    "en": "The owner has an overdue amount. Choose Overdue payment and select the months, including this month."
  },
  "theAmountMustEqualOutstandingMonthlyDuesForThe": {
    "ar": "المبلغ يجب أن يساوي المتبقي من مستحق الشهر المحدد من تاريخ استلام الدفعة",
    "en": "The amount must equal outstanding monthly dues for the month determined by the receipt date."
  },
  "thisCorrectionWouldCreateAnAdvancePaymentBecauseThe": {
    "ar": "سيحوّل التصحيح المبلغ إلى دفعة مقدّمة لأن مستحق الشهر تم سداده أو خارج كشف الحساب؛ اختر «سداد المتأخر» وحدد الشهر الذي تخصه الدفعة",
    "en": "This correction would create an advance payment because the monthly dues are paid or outside the statement. Choose Overdue payment and select the month covered."
  },
  "chooseOverdueMonthsOrTheMonthOfReceipt": {
    "ar": "اختر أشهرًا متأخرة أو شهر تاريخ استلام الدفعة",
    "en": "Choose overdue months or the month of receipt."
  },
  "closedMonthEditStableOwnerOnly": {
    "ar": "تعديل الشهر المقفل لمالك الإسطبل أو نائبه",
    "en": "Only the stable owner or deputy can edit a closed month."
  },
  "monthNotClosed": {
    "ar": "الشهر غير مقفل",
    "en": "The month is not closed."
  },
  "monthNotOpenForEditing": {
    "ar": "الشهر غير مفتوح للتعديل",
    "en": "The month is not open for editing."
  },  "monthAutoRecloseEarly": {
    "ar": "لم تنتهِ مهلة تعديل هذا الشهر بعد",
    "en": "This month's editing window has not ended yet."
  },

  // إسطبلي (D-021، T-091): نقل ملكية الخيل. الإنجليزي ينراجع مع أحمد (T-056).
  "ownerTransferRequired": {
    "ar": "على الخيل مبلغ أو حجز برسوم: اختر هل المبلغ ينتقل للمالك الجديد أو يبقى على المالك الحالي.",
    "en": "This horse has an amount or a booking with fees: choose whether the amount moves to the new owner or stays with the current owner."
  },
  "ownerTransferAdmin": {
    "ar": "نقل ملكية خيل عليه مبلغ أو حجز برسوم لمالك الإسطبل أو نائبه.",
    "en": "Only the stable owner or the deputy can transfer a horse that has an amount or a booking with fees."
  },
  "ownerTransferInvalid": {
    "ar": "اختيار نقل الملكية غير صحيح.",
    "en": "The ownership transfer choice is not valid."
  },
  "previousOwnerUnknown": {
    "ar": "هذا المالك ليس مالكًا سابقًا لهذا الخيل.",
    "en": "This owner is not a previous owner of this horse."
  },
  "expenseOwnerInvalid": {
    "ar": "اختيار المالك الذي يتحمل المصروف غير صحيح.",
    "en": "The choice of the owner who bears the expense is not valid."
  },
  "expenseOwnerNoPrevious": {
    "ar": "لا يوجد مالك سابق لهذا الخيل في تاريخ المصروف.",
    "en": "This horse had no previous owner on the expense date."
  },
  "serviceOwnerNoPrevious": {
    "ar": "لا يوجد مالك سابق لهذا الخيل في هذا التاريخ.",
    "en": "This horse had no previous owner on this date."
  },
  "ownerChoiceNeeded": {
    "ar": "كان الخيل باسم مالك آخر في هذا التاريخ؛ اختر المالك الذي يتحمل المبلغ ثم احفظ.",
    "en": "The horse had a different owner on this date. Choose which owner bears the amount, then save."
  },
  "countedMonthChanged": {
    "ar": "تغيّر شهر الاحتساب المعروض في النموذج؛ راجع الشهر ثم احفظ.",
    "en": "The month this counts in has changed. Review the month, then save."
  },
  "expenseOwnerTransferFixed": {
    "ar": "حُدّد من يتحمل هذا المصروف عند نقل ملكية الخيل، ولا يمكن تغيير المالك الذي يتحمله.",
    "en": "Who bears this expense was set when the horse's ownership was transferred; the owner who bears it cannot be changed."
  },
  "choosePrepaidExit": {
    "ar": "رسوم إيواء شهر الخروج مدفوعة؛ اختر: المتبقي دفعة مقدّمة للمالك، أو لا يُسترد شيء ويُحتسب الشهر كاملًا",
    "en": "The checkout month's boarding fees are paid. Choose: keep the rest as an advance payment for the owner, or refund nothing and charge the full month."
  },
  "prepaidExitStableOwnerOnly": {
    "ar": "خروج خيل دافع رسوم شهر خروجه يقرره مالك الإسطبل أو نائبه",
    "en": "The stable owner or deputy decides the checkout of a horse whose checkout month is paid."
  },
  "choosePaymentItemsWithOutstanding": {
    "ar": "اختر بنودًا عليها متبقٍ من كشف هذا الخيل لتوزيع الدفعة عليها",
    "en": "Choose items on this horse's statement that still have an outstanding amount."
  },
  "amountExceedsOutstandingForTheSelectedItems": {
    "ar": "المبلغ يتجاوز متبقي البنود المحددة",
    "en": "Amount exceeds outstanding for the selected items."
  },
  "amountExceedsOutstandingForTheSelectedMonths": {
    "ar": "المبلغ يتجاوز متبقي الأشهر المحددة",
    "en": "Amount exceeds outstanding for the selected months."
  },
  "setTheHorseSFirstDueDate": {
    "ar": "حدد موعد الاستحقاق الأول للخيل",
    "en": "Set the horse’s first due date."
  },
  "thisHorseUsesTheNewAccountStatementUpdateThe": {
    "ar": "هذا الخيل يستخدم كشف الحساب الجديد؛ حدّث التطبيق لتسجيل الدفعات",
    "en": "This horse uses the new account statement. Update the app to record payments."
  },
  "dailyBoardingAppliesToThisHorseUseTheNew": {
    "ar": "الخيل يحتسب بالأيام؛ استخدم كشف الحساب الجديد لتسجيل الدفعة",
    "en": "Daily boarding applies to this horse. Use the new account statement to record payment."
  },
  "theDueDateChangedRefreshBeforeRecordingPaymentsReceived": {
    "ar": "تغير موعد الاستحقاق؛ حدث الشاشة قبل الدفعات المستلمة",
    "en": "The due date changed. Refresh before recording payments received."
  },
  "paymentAlreadyCollectedForThisCycle": {
    "ar": "استُلمت دفعة هذه الدورة سابقًا",
    "en": "Payment already received for this cycle."
  },
  "theAmountChangedReviewPaymentsReceived": {
    "ar": "تغير المبلغ؛ راجع تفاصيل الدفعات المستلمة",
    "en": "The amount changed. Review payments received."
  },
  "enterTheFullName": {
    "ar": "أكمل الاسم",
    "en": "Enter the full name."
  },
  "onlyTheStableOwnerCanChangeSettings": {
    "ar": "الإعدادات لمالك الإسطبل فقط",
    "en": "Only the stable owner can change settings."
  },
  "unknownAction": {
    "ar": "عملية غير معروفة",
    "en": "Unknown action."
  },
  "invalidMonth": {
    "ar": "الشهر غير صحيح",
    "en": "Invalid month."
  },
  "stockBatchesAreOutOfBalanceReviewTheBatch": {
    "ar": "دفعات المخزون غير متوازنة؛ راجع سجل الدفعات",
    "en": "Stock batches are out of balance. Review the batch history."
  },
  "invalidBatchQuantityOrValue": {
    "ar": "كمية الدفعة أو قيمتها غير صالحة",
    "en": "Invalid batch quantity or value."
  },
  "anotherPurchaseUsesThisBatchId": {
    "ar": "معرف الدفعة مستخدم لشراء مختلف",
    "en": "Another purchase uses this batch ID."
  },
  "invalidStockUseQuantityOrDate": {
    "ar": "كمية الصرف أو تاريخه غير صالح",
    "en": "Invalid stock use quantity or date."
  },
  "unableToLinkThisFeedCorrectionToItsOriginal": {
    "ar": "تعذر ربط تصحيح التغذية بالدفعة الأصلية",
    "en": "Unable to link this feed correction to its original batch."
  },
  "valueAddedStockAtTheLastPurchasePriceAnother": {
    "ar": "حدد قيمة الكمية المضافة: بآخر سعر شراء، أو بسعر آخر، أو بدون تكلفة. حدّث التطبيق إذا لم يظهر هذا الخيار",
    "en": "Choose how to value the added quantity: last purchase price, another price or zero cost. Update the app if this option is missing."
  },
  "batchTotalsDoNotMatchStockQuantityTheAction": {
    "ar": "مجموع الدفعات لا يطابق كمية المخزون؛ لم تحفظ العملية",
    "en": "Batch totals do not match stock quantity. The action was not saved."
  },
  "correctedQuantityIsBelowTheAmountAlreadyUsedReview": {
    "ar": "الكمية المصححة أقل من المصروف من الدفعة؛ راجع الجرد أولًا",
    "en": "Corrected quantity is below the amount already used. Review the physical count first."
  },
  "thisQuantityConflictsWithRecordedFeedUseReviewThe": {
    "ar": "تصحيح الكمية يتعارض مع حصص تغذية مسجلة؛ راجع الجرد والكمية الأصلية",
    "en": "This quantity conflicts with recorded feed use. Review the physical count and original quantity."
  },
  "onlyTheStableOwnerAndDeputyStableOwnerCan": {
    "ar": "ملاحظات التطبيق لمالك الإسطبل ونائبه فقط",
    "en": "Only the stable owner and deputy stable owner can access app feedback."
  },
  "unknownFeedbackAction": {
    "ar": "عملية ملاحظة غير معروفة",
    "en": "Unknown feedback action."
  },
  "chooseADifferentDateForEachMonthlyFeeding": {
    "ar": "حدد موعدًا مختلفًا لكل مرة تغذية بالشهر",
    "en": "Choose a different date for each monthly feeding."
  },
  "completeTheWeekdayAndOccurrenceForEveryFeeding": {
    "ar": "أكمل اليوم وترتيبه لكل موعد تغذية",
    "en": "Complete the weekday and occurrence for every feeding."
  },
  "chooseTheWeekdayAndItsOccurrenceFromFirstTo": {
    "ar": "حدد اليوم وترتيبه من الأول إلى الرابع داخل الشهر",
    "en": "Choose the weekday and its occurrence from first to fourth."
  },
  "eachFeedingDateMustBeUnique": {
    "ar": "لا يمكن تكرار موعد التغذية نفسه",
    "en": "Each feeding date must be unique."
  },
  "invalidPeriod": {
    "ar": "الفترة غير صحيحة",
    "en": "Invalid period."
  },
  "signInFirst": {
    "ar": "سجل الدخول أولًا",
    "en": "Sign in first."
  },
  "yourSessionExpiredSignInAgain": {
    "ar": "انتهت جلسة الدخول؛ سجّل الدخول مجددًا",
    "en": "Your session expired. Sign in again."
  },
  "invalidRequestId": {
    "ar": "معرف الطلب غير صحيح",
    "en": "Invalid request ID."
  },
  "unableToCreateStableTryAgain": {
    "ar": "تعذر إنشاء الإسطبل؛ أعد المحاولة",
    "en": "Unable to create stable. Try again."
  },
  "youHaveReachedTheLimitOfThreeStablesPer": {
    "ar": "وصلت إلى الحد: ثلاثة إسطبلات لكل حساب",
    "en": "You have reached the limit of three stables per account."
  },
  "theOperatingLedgerIsForStaffOnly": {
    "ar": "كشف التشغيل للموظف فقط",
    "en": "The operating ledger is for staff only."
  },
  "theLedgerExceedsTheDisplayLimitContactTheStable": {
    "ar": "تجاوز الكشف حد العرض؛ تواصل مع مالك الإسطبل",
    "en": "The ledger exceeds the display limit. Contact the stable owner."
  },
  "unsupportedLanguage": {
    "ar": "لغة غير معتمدة",
    "en": "Unsupported language."
  },
  "selectYourOwnAccount": {
    "ar": "حدد حسابك",
    "en": "Select your own account."
  },
  "invalidRecordId": {
    "ar": "معرف السجل غير صحيح",
    "en": "Invalid record ID."
  },
  "actionIdAlreadyUsed": {
    "ar": "معرف عملية مستخدم",
    "en": "Action ID already used."
  },
  "recordsExceedTheCurrentLimitQueriesNeedAnUpgrade": {
    "ar": "حجم السجلات يتجاوز حد التشغيل الحالي؛ يلزم ترقية الاستعلامات قبل المتابعة",
    "en": "Records exceed the current limit. Queries need an upgrade before continuing."
  },
  "askTheStableOwnerToApproveAllocationsForOlder": {
    "ar": "توجد مصروفات قديمة تحتاج اعتماد توزيعها من مالك الإسطبل قبل الدفعات المستلمة",
    "en": "Ask the stable owner to approve allocations for older expenses before recording payments received."
  },
  "thisActionMustBeSplitNoPartialMovementWas": {
    "ar": "حجم العملية يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية",
    "en": "This action must be split. No partial movement was saved."
  },
  "theStableOwnerCannotLeaveTheirStable": {
    "ar": "مالك الإسطبل لا يغادر إسطبله",
    "en": "The stable owner cannot leave their stable."
  },
  "openMembersAndSendAnInvitationLinkAddingMembers": {
    "ar": "أضف الأعضاء برابط دعوة من «الأعضاء»؛ الإضافة بالبريد غير متاحة",
    "en": "Open Members and send an invitation link. Adding members by email is unavailable."
  },
  "chooseAMembershipType": {
    "ar": "حدد نوع العضوية",
    "en": "Choose a membership type."
  },
  "enterTheNameAndMobileNumber": {
    "ar": "أكمل الاسم والجوال",
    "en": "Enter the name and mobile number."
  },
  "onlyTheStableOwnerCanManageDeputies": {
    "ar": "إدارة النواب لمالك الإسطبل فقط",
    "en": "Only the stable owner can manage deputies."
  },
  "memberAlreadyRegisteredUseEditMember": {
    "ar": "العضو مسجل بالفعل؛ استخدم تعديل العضو",
    "en": "Member already registered. Use Edit member."
  },
  "aVisitorAccountCannotBeLinkedToAnOwner": {
    "ar": "حساب الزائر لا يُربط بسجل مالك",
    "en": "A visitor account cannot be linked to an owner record."
  },
  "invalidOwnerId": {
    "ar": "معرف المالك غير صحيح",
    "en": "Invalid owner ID."
  },
  "ownerRecordNotFound": {
    "ar": "سجل المالك غير موجود",
    "en": "Owner record not found."
  },
  "thisAccountHasOlderHorseRecordsReconcileTheOwner": {
    "ar": "الحساب مرتبط بخيل قديمة؛ يلزم توحيد سجل المالك قبل الربط",
    "en": "This account has older horse records. Reconcile the owner record before linking."
  },
  "youCannotChangeYourOwnMembershipTypeDisableYour": {
    "ar": "لا يمكنك تغيير نوع عضويتك أو تعطيل حسابك أو حذفه من هذه الشاشة",
    "en": "You cannot change your own membership type, disable your account or delete it here."
  },
  "memberNotFound": {
    "ar": "العضو غير موجود",
    "en": "Member not found."
  },
  "theStableOwnerSMembershipTypeAndAccountCannot": {
    "ar": "لا يمكن تغيير نوع عضوية مالك الإسطبل أو تعطيل حسابه أو إزالته",
    "en": "The stable owner’s membership type and account cannot be changed, disabled or removed."
  },
  "aMemberWithAnActiveHorseCannotBeRemoved": {
    "ar": "لا يمكن إزالة عضو مرتبط بخيل نشط",
    "en": "A member with an active horse cannot be removed."
  },
  "selectAValidMembershipType": {
    "ar": "اختر نوع عضوية معروفًا",
    "en": "Select a valid membership type."
  },
  "forecastLengthMustBeBetween1And180Days": {
    "ar": "مدة التوقع يجب أن تكون من يوم إلى 180 يومًا",
    "en": "Forecast length must be between 1 and 180 days."
  },
  "chooseBoardingAvailability": {
    "ar": "اختر حالة الاستقبال",
    "en": "Choose boarding availability."
  },
  "onlyTheStableOwnerCanInviteADeputyStable": {
    "ar": "دعوة نائب مالك الإسطبل لمالك الإسطبل فقط",
    "en": "Only the stable owner can invite a deputy stable owner."
  },
  "thisOwnerAlreadyHasALinkedAccountEditIt": {
    "ar": "هذا المالك مرتبط بحساب من قبل؛ عدّله من «الأعضاء»",
    "en": "This owner already has a linked account. Edit it under Members."
  },
  "youReachedTheOpenInvitationLimitCancelAnOlder": {
    "ar": "وصلت حد الدعوات المفتوحة؛ ألغِ دعوة قديمة أولًا",
    "en": "You reached the open invitation limit. Cancel an older invitation first."
  },
  "invitationNotFound": {
    "ar": "الدعوة غير موجودة",
    "en": "Invitation not found."
  },
  "onlyTheStableOwnerCanManageADeputyInvitation": {
    "ar": "إدارة دعوة النائب لمالك الإسطبل فقط",
    "en": "Only the stable owner can manage a deputy invitation."
  },
  "thisInvitationIsForAnotherAccount": {
    "ar": "هذه الدعوة موجّهة إلى حساب آخر",
    "en": "This invitation is for another account."
  },
  "deputyInvitationNeedsEmail": {
    "ar": "اكتب بريد النائب؛ دعوة النائب لا تُنشأ بلا بريد",
    "en": "Enter the deputy's email. A deputy invitation can't be created without one."
  },
  "deputyInvitationWithoutEmailExpired": {
    "ar": "دعوة النائب هذه بلا بريد ولم تعد صالحة. اطلب من مالك الإسطبل دعوة جديدة ببريدك",
    "en": "This deputy invitation has no email and is no longer valid. Ask the stable owner for a new invitation to your email."
  },
  "yourMembershipIsDisabledContactTheStableOwner": {
    "ar": "عضويتك في هذا الإسطبل موقوفة. تواصل مع مالك الإسطبل",
    "en": "Your membership is suspended. Contact the stable owner."
  },
  "theOwnerRecordInThisInvitationBelongsToAnother": {
    "ar": "سجل المالك في هذه الدعوة مرتبط بحساب آخر. اطلب من إسطبلك رابطًا جديدًا",
    "en": "The owner record in this invitation belongs to another account. Ask the stable for a new link."
  },
  "horsesAtThisStableAreAlreadyLinkedToYour": {
    "ar": "حسابك مرتبط بخيل مسجلة باسمه في هذا الإسطبل. تواصل مع مالك الإسطبل",
    "en": "Horses at this stable are already linked to your account. Contact the stable owner."
  },
  "enterTheCityInStableDetailsFirst": {
    "ar": "اكتب مدينة الإسطبل من «بيانات الإسطبل» أولًا",
    "en": "Enter the city in Stable details first."
  },
  "enterAShortStableDescriptionFirst": {
    "ar": "اكتب وصفًا قصيرًا لإسطبلك أولًا",
    "en": "Enter a short stable description first."
  },
  "addTheWhatsappNumberUnderStableDetailsOrTurn": {
    "ar": "اكتب رقم واتساب الإسطبل في «بيانات الإسطبل» أولًا، أو ألغِ خيار إظهاره",
    "en": "Add the WhatsApp number under Stable details or turn off its public display."
  },
  "thePublishedPageAlreadyMatchesThisVersionEditThe": {
    "ar": "صفحتك المنشورة مطابقة لهذه النسخة؛ عدّل شيئًا ثم انشره",
    "en": "Your published page already matches this version. Change something, then publish it."
  },
  "yourAccountWasRemovedFromThisStableContactStable": {
    "ar": "أُزيل حسابك من هذا الإسطبل. تواصل مع إدارته",
    "en": "Your account was removed from this stable. Contact stable management."
  },
  "youReachedTheLimitOfTenVisitorMembershipsPer": {
    "ar": "وصلت الحد: عشرة إسطبلات كزائر لكل حساب",
    "en": "You reached the limit of ten visitor memberships per account."
  },
  "noPageReviewIsPendingForThisStable": {
    "ar": "لا يوجد طلب مراجعة لهذا الإسطبل الآن",
    "en": "No page review is pending for this stable."
  },
  "thisStableIsSuspendedItsPageCannotBePublished": {
    "ar": "الإسطبل موقوف؛ لا تُنشر صفحته",
    "en": "This stable is suspended. Its page cannot be published."
  },
  "stableNotFound": {
    "ar": "الإسطبل غير موجود",
    "en": "Stable not found."
  },
  "reportNotFound": {
    "ar": "البلاغ غير موجود",
    "en": "Report not found."
  },
  "unknownAction2": {
    "ar": "إجراء غير معروف",
    "en": "Unknown action."
  },
  "imagesCanBeAttachedToStableReports": {
    "ar": "يمكن إرفاق الصورة في بلاغ الإسطبل",
    "en": "Images can be attached to stable reports."
  },
  "chooseAPublishedStableForYourQuestion": {
    "ar": "اختر إسطبلًا منشورًا لإرسال السؤال",
    "en": "Choose a published stable for your question."
  },
  "chooseYourStableToSendTheReport": {
    "ar": "اختر إسطبلك لإرسال البلاغ",
    "en": "Choose your stable to send the report."
  },
  "onlyActiveStableMembersCanAttachImages": {
    "ar": "إرفاق الصور متاح لأعضاء الإسطبل النشطين",
    "en": "Only active stable members can attach images."
  },
  "yourMembershipAtThisStableIsSuspended": {
    "ar": "عضويتك في هذا الإسطبل موقوفة",
    "en": "Your membership at this stable is suspended."
  },
  "thisStableIsUnavailableForQuestions": {
    "ar": "هذا الإسطبل غير متاح للأسئلة",
    "en": "This stable is unavailable for questions."
  },
  "yourMembershipIsSuspendedContactStableManagementToReview": {
    "ar": "عضويتك في هذا الإسطبل موقوفة. تواصل مع إدارة الإسطبل لمراجعتها",
    "en": "Your membership is suspended. Contact stable management to review it."
  },
  "chooseTheReportRecipientForYourMembership": {
    "ar": "اختر جهة البلاغ الخاصة بعضويتك",
    "en": "Choose the report recipient for your membership."
  },
  "chooseAStableToSendTheReport": {
    "ar": "اختر إسطبلًا لإرسال البلاغ",
    "en": "Choose a stable to send the report."
  },
  "thisStableIsUnavailableForReports": {
    "ar": "هذا الإسطبل غير متاح للبلاغ",
    "en": "This stable is unavailable for reports."
  },
  "onlyTheStableOwnerAndDeputyStableOwnerCan2": {
    "ar": "إرسال رسائل الإدارة متاح لمالك الإسطبل ونائبه فقط",
    "en": "Only the stable owner and deputy stable owner can send management messages."
  },
  "enter1To500CharactersForTheNotification": {
    "ar": "نص الإشعار يجب أن يكون من 1 إلى 500 حرف",
    "en": "Enter 1 to 500 characters for the notification."
  },
  "invalidMessageId": {
    "ar": "معرف الإرسال غير صالح",
    "en": "Invalid message ID."
  },
  "choose1To100ValidRecipients": {
    "ar": "اختر من 1 إلى 100 مستلم صالح",
    "en": "Choose 1 to 100 valid recipients."
  },
  "synchronizationMustBeSplitNoPartialMovementWasSaved": {
    "ar": "حجم المزامنة يحتاج تقسيمًا؛ لم تُحفظ حركة جزئية",
    "en": "Synchronization must be split. No partial movement was saved."
  },
  "stockAlertsMustBeSplitIntoSmallerBatches": {
    "ar": "حجم تنبيهات المخزون يحتاج تقسيمًا",
    "en": "Stock alerts must be split into smaller batches."
  },
  "onlyTheStableOwnerAndDeputyStableOwnerCan3": {
    "ar": "سجل الإشعارات لمالك الإسطبل ونائبه فقط",
    "en": "Only the stable owner and deputy stable owner can view the notification history."
  },
  "aRecipientIsInactiveOrUnapproved": {
    "ar": "أحد المستلمين غير نشط أو غير معتمد",
    "en": "A recipient is inactive or unapproved."
  },
  "collectionAlertsMustBeSplitIntoSmallerBatches": {
    "ar": "حجم تنبيهات الدفعات المستلمة يحتاج تقسيمًا",
    "en": "Payment reminder alerts must be split into smaller batches."
  },
  "ownerAlreadyLinkedToAnotherAccount": {
    "ar": "المالك مرتبط بحساب آخر",
    "en": "Owner already linked to another account."
  },
  "thisAccountIsLinkedToAnotherOwnerEditingA": {
    "ar": "الحساب مرتبط بمالك آخر؛ لا يمكن نقل ملكية السجلات بتعديل العضوية",
    "en": "This account is linked to another owner. Editing a membership cannot transfer record ownership."
  },
  "theAccountAndOwnerEmailsDifferCorrectTheOwner": {
    "ar": "بريد الحساب لا يطابق بريد المالك؛ صحح بيانات المالك أولًا",
    "en": "The account and owner emails differ. Correct the owner record first."
  },
  "thisClosedMonthExceedsTheStorageLimitTheAction": {
    "ar": "حجم الشهر المقفل يحتاج ترقية التخزين؛ لم تُحفظ العملية",
    "en": "This closed month exceeds the storage limit. The action was not saved."
  },
  "olderPeriodsNeedMigrationBeforeContinuing": {
    "ar": "تحتاج الفترات القديمة إلى ترحيل قبل المتابعة",
    "en": "Older periods need migration before continuing."
  },
  "thisMonthIsClosedToChanges": {
    "ar": "الشهر مقفل ولا يقبل تعديلًا",
    "en": "This month is closed to changes."
  },
  "theMonthlyCalculationDataExceedsTheStorageLimitThe": {
    "ar": "حجم أساس الحساب الشهري يحتاج ترقية التخزين؛ لم تُحفظ العملية",
    "en": "The monthly calculation data exceeds the storage limit. The action was not saved."
  },
  "thisMonthIsSavedAndClosedChooseADate": {
    "ar": "هذا الشهر محفوظ ومقفل؛ اختر تاريخًا في شهر مفتوح",
    "en": "This month is saved and closed. Choose a date in an open month."
  },
  "invalidDeviceId": {
    "ar": "معرّف الجهاز غير صالح",
    "en": "Invalid device ID."
  },
  "invalidDeviceToken": {
    "ar": "رمز الجهاز غير صالح",
    "en": "Invalid device token."
  },
  "notificationIsBeingSent": {
    "ar": "الإشعار قيد الإرسال",
    "en": "Notification is being sent."
  },
  "recordsExceedTheCurrentLimit": {
    "ar": "حجم السجلات يتجاوز حد التشغيل الحالي",
    "en": "Records exceed the current limit."
  },
  "onlyTheStableOwnerAndDeputyStableOwnerCan4": {
    "ar": "البيانات التجريبية لمالك الإسطبل ونائبه فقط",
    "en": "Only the stable owner and deputy stable owner can manage sample data."
  },
  "sampleDataAlreadyExistsClearItFirst": {
    "ar": "البيانات التجريبية موجودة؛ امسحها أولًا",
    "en": "Sample data already exists. Clear it first."
  },
  "thisStableAlreadyHasHorsesSampleDataRequiresAn": {
    "ar": "في الإسطبل خيل مسجلة؛ البيانات التجريبية لإسطبل فارغ فقط",
    "en": "This stable already has horses. Sample data requires an empty stable."
  },
  "sampleDataExceedsTheLimitForOneAction": {
    "ar": "البيانات التجريبية أكبر من حد العملية الواحدة",
    "en": "Sample data exceeds the limit for one action."
  },
  "noSampleDataFound": {
    "ar": "لا توجد بيانات تجريبية",
    "en": "No sample data found."
  },
  "thisHorseBelongsToTheStableAndHasNo": {
    "ar": "الخيل ملك الإسطبل ولا يُحتسب عليه سداد",
    "en": "This horse belongs to the stable and has no owner payments due."
  },
  "serviceAlreadyRecorded": {
    "ar": "الخدمة مسجلة سابقًا",
    "en": "Service already recorded."
  },
  "visitorAccountNotFound": {
    "ar": "حساب الزائر غير موجود",
    "en": "Visitor account not found."
  },
  "feeAlreadyRecorded": {
    "ar": "الرسوم مسجلة سابقًا",
    "en": "Fee already recorded."
  },
  "selectASessionLength": {
    "ar": "اختر مدة الجلسة",
    "en": "Select a session length."
  },
  "selectWorkingDays": {
    "ar": "اختر أيام العمل",
    "en": "Select working days."
  },
  "setTheStartAndEndOfWorkingHours": {
    "ar": "حدد ساعات العمل: من الساعة وإلى الساعة",
    "en": "Set the start and end of working hours."
  },
  "workingHoursAreShorterThanTheSession": {
    "ar": "ساعات العمل أقصر من مدة الجلسة",
    "en": "Working hours are shorter than the session."
  },
  "setTheNoShowOrLateCancellationFee": {
    "ar": "حدد رسوم عدم الحضور أو الإلغاء المتأخر",
    "en": "Set the no-show or late cancellation fee."
  },
  "thisHorseIsOutsideYourHorseList": {
    "ar": "الخيل غير موجود ضمن الخيل المسجلة",
    "en": "This horse is outside your horse list."
  },
  "chooseAnActiveBoardedHorse": {
    "ar": "اختر خيل إيواء نشطًا",
    "en": "Choose an active boarded horse."
  },
  "chooseAnActiveHorseService": {
    "ar": "اختر خدمة خيل نشطة",
    "en": "Choose an active horse service."
  },
  "theServiceScheduleChangedReviewTheDatesAndRequest": {
    "ar": "تغيّر جدول الخدمة. راجع المواعيد وأعد الطلب",
    "en": "The service schedule changed. Review the dates and request it again."
  },
  // إسطبلي (D-142): عدد مرات الخدمة في الشهر وأيامها لخيل واحد.
  chooseTheNumberOfTimesPerMonth: { ar: "اختر عدد المرات في الشهر", en: "Choose the number of times per month." },
  theNumberOfTimesExceedsTheServiceDays: { ar: "عدد المرات أكثر من مواعيد الخدمة في الشهر", en: "The number of times is more than the service's appointments in a month." },
  theChosenDaysAreNotEnough: { ar: "الأيام المختارة لا تكفي عدد المرات؛ اختر أيامًا أكثر", en: "The chosen days aren't enough for the number of times. Choose more days." },
  chooseThisHorseDaysFromTheServiceDays: { ar: "اختر أيام هذا الخيل من أيام الخدمة", en: "Choose this horse's days from the service days." },
  onlyTheHorseOwnerRaisesTheNumberOfTimes: { ar: "زيادة عدد المرات بطلب من مالك الخيل", en: "Only the horse owner can raise the number of times, with a new request." },
  theNumberOfTimesIsCompleteThisMonth: { ar: "اكتمل عدد مرات الخدمة لهذا الشهر، فلا تُحتسب مرة زيادة", en: "This month's number of times is complete, so an extra time can't be charged." },
  "theServicePriceChangedReviewThePriceAndResubmit": {
    "ar": "تغيّر سعر الخدمة. راجع السعر وأرسل الطلب مرة أخرى",
    "en": "The service price changed. Review the price and resubmit."
  },
  "thisServiceIsActiveForThisHorse": {
    "ar": "الخدمة مفعّلة لهذا الخيل",
    "en": "This service is active for this horse."
  },
  "youReachedTheOpenRequestLimit": {
    "ar": "اكتمل عدد الطلبات المفتوحة",
    "en": "You reached the open request limit."
  },
  "anOpenRequestAlreadyExistsForThisService": {
    "ar": "يوجد طلب مفتوح لهذه الخدمة",
    "en": "An open request already exists for this service."
  },
  "additionalServiceRequestNotFound": {
    "ar": "طلب إضافة الخدمة غير موجود",
    "en": "Additional service request not found."
  },
  "thisActionIsUnavailableForYourAccount": {
    "ar": "هذا الإجراء غير متاح لحسابك",
    "en": "This action is unavailable for your account."
  },
  "requestStatusChangedReviewTheLatestUpdate": {
    "ar": "تغيرت حالة الطلب. راجع آخر تحديث",
    "en": "Request status changed. Review the latest update."
  },
  "chooseAnActionForTheRequest": {
    "ar": "اختر إجراءً للطلب",
    "en": "Choose an action for the request."
  },
  "horseDetailsChangedUnableToEnableTheService": {
    "ar": "تعذر التفعيل بعد تغير بيانات الخيل",
    "en": "Horse details changed. Unable to enable the service."
  },
  "theServiceChangedSendANewRequest": {
    "ar": "تغيرت الخدمة. أرسل طلبًا جديدًا",
    "en": "The service changed. Send a new request."
  },
  "reviewThePriceAndAskTheOwnerToApprove": {
    "ar": "راجع السعر واطلب موافقة المالك على العرض المعدل",
    "en": "Review the price and ask the owner to approve the revised offer."
  },
  "onlyTheStableOwnerCanAddOrEditServices": {
    "ar": "إضافة الخدمات وتعديلها لمالك الإسطبل فقط",
    "en": "Only the stable owner can add or edit services."
  },
  "chooseAServiceType": {
    "ar": "حدد نوع الخدمة",
    "en": "Choose a service type."
  },
  "theServiceTypeCannotChangeAfterCreation": {
    "ar": "لا يمكن تغيير نوع الخدمة بعد إضافتها",
    "en": "The service type cannot change after creation."
  },
  "enterTheServiceName": {
    "ar": "أكمل اسم الخدمة",
    "en": "Enter the service name."
  },
  "aServiceWithThisNameAlreadyExists": {
    "ar": "توجد خدمة بنفس الاسم",
    "en": "A service with this name already exists."
  },
  "chooseFixedMonthlyOrPerUseBilling": {
    "ar": "حدد احتساب الخدمة: شهرية ثابتة أو حسب عدد المرات",
    "en": "Choose fixed monthly or per-use billing."
  },
  "billingCannotChangeAfterCreationAddANewService": {
    "ar": "لا يمكن تغيير احتساب الخدمة بعد إضافة الخدمة؛ أضف خدمة جديدة",
    "en": "Billing cannot change after creation. Add a new service."
  },
  "chooseAUnit": {
    "ar": "حدد الوحدة",
    "en": "Choose a unit."
  },
  "bookingsChangedOrStillNeedReviewReviewUpcomingBookings": {
    "ar": "تغيّرت الحجوزات أو لم تُراجع؛ راجع الحجوزات القادمة وأكّد الإيقاف مرة أخرى",
    "en": "Bookings changed or still need review. Review upcoming bookings and confirm the pause again."
  },
  "onlyTheStableOwnerCanSetHorseServicesAnd": {
    "ar": "تحديد خدمات الخيل وأسعارها لمالك الإسطبل فقط",
    "en": "Only the stable owner can set horse services and prices."
  },
  "restoreTheHorseBeforeEditingItsServices": {
    "ar": "استعد الخيل قبل تعديل خدماته",
    "en": "Restore the horse before editing its services."
  },
  "invalidServiceList": {
    "ar": "قائمة الخدمات غير صحيحة",
    "en": "Invalid service list."
  },
  "chooseAHorseService": {
    "ar": "اختر خدمة من خدمات الخيل",
    "en": "Choose a horse service."
  },
  "eachServiceCanAppearOnlyOnce": {
    "ar": "لا يمكن تكرار الخدمة",
    "en": "Each service can appear only once."
  },
  "serviceAppointmentNotFound": {
    "ar": "موعد الخدمة غير موجود",
    "en": "Service appointment not found."
  },
  "theServiceChangedReviewItsStatus": {
    "ar": "تغيّرت الخدمة؛ راجع حالتها",
    "en": "The service changed. Review its status."
  },
  "chooseDoneOrNotDone": {
    "ar": "اختر تمت أو لم تتم",
    "en": "Choose Done or Not done."
  },
  "theCorrectionHistoryForThisAppointmentIsFull": {
    "ar": "اكتمل سجل تصحيحات هذا الموعد",
    "en": "The correction history for this appointment is full."
  },
  "chooseAPerUseService": {
    "ar": "اختر خدمة تُحتسب حسب عدد المرات",
    "en": "Choose a per-use service."
  },
  "servicePaused": {
    "ar": "الخدمة موقوفة",
    "en": "Service paused."
  },
  "openTheScheduledServiceToRecordOrCorrectDelivery": {
    "ar": "افتح موعد الخدمة المجدولة لتسجيل التنفيذ أو تصحيحه",
    "en": "Open the scheduled service to record or correct delivery."
  },
  "serviceDateMustBeTodayOrEarlier": {
    "ar": "لا يمكن تسجيل خدمة بتاريخ مستقبلي",
    "en": "Service date must be today or earlier."
  },
  "datePrecedesTheStartOfAccounts": {
    "ar": "التاريخ قبل بداية الحسابات",
    "en": "Date precedes the start of accounts."
  },
  "thisHorseWasOutsideTheStableOnThatDate": {
    "ar": "الخيل لم يكن في الإسطبل بهذا التاريخ",
    "en": "This horse was outside the stable on that date."
  },
  "servicePriceChangedReviewTheAmountBeforeRecording": {
    "ar": "تغيّر سعر الخدمة؛ راجع المبلغ قبل التسجيل",
    "en": "Service price changed. Review the amount before recording."
  },
  "onlyTheStableOwnerCanCancelRecordedServices": {
    "ar": "إلغاء الخدمات المسجلة لمالك الإسطبل فقط",
    "en": "Only the stable owner can cancel recorded services."
  },
  "correctTheServiceStatusInTheDeliverySchedule": {
    "ar": "صحّح حالة الخدمة من جدول التنفيذ",
    "en": "Correct the service status in the delivery schedule."
  },
  "serviceAlreadyCancelled": {
    "ar": "الخدمة ملغاة سابقًا",
    "en": "Service already canceled."
  },
  "serviceUnavailableForBooking": {
    "ar": "الخدمة غير متاحة للحجز",
    "en": "Service unavailable for booking."
  },
  "closedOnThisDay": {
    "ar": "لا يوجد عمل في هذا اليوم",
    "en": "Closed on this day."
  },
  "appointmentUnavailable": {
    "ar": "الموعد غير متاح",
    "en": "Appointment unavailable."
  },
  "thisTimeSlotHasPassed": {
    "ar": "انتهى وقت هذا الموعد",
    "en": "This time slot has passed."
  },
  "reviewAndAcceptTheBookingPolicy": {
    "ar": "اطّلع على سياسة الحجز ووافق عليها",
    "en": "Review and accept the booking policy."
  },
  "invalidMobileNumber": {
    "ar": "رقم الجوال غير صحيح",
    "en": "Invalid mobile number."
  },
  "youHaveTwoBookingsOnThisDayChooseAnother": {
    "ar": "لديك حجزان قائمان في هذا اليوم؛ اختر يومًا آخر",
    "en": "You have two bookings on this day. Choose another day."
  },
  "youReachedTodaySBookingLimitAtThisStable": {
    "ar": "وصلت حد الحجوزات اليومي في هذا الإسطبل؛ حاول غدًا",
    "en": "You reached today’s booking limit at this stable. Try tomorrow."
  },
  "thisAccountCannotBook": {
    "ar": "الحجز غير متاح لهذا الحساب",
    "en": "This account cannot book."
  },
  "chooseOneOfYourHorses": {
    "ar": "اختر خيلًا من خيولك",
    "en": "Choose one of your horses."
  },
  "horseOutsideTheStable": {
    "ar": "الخيل خارج الإسطبل",
    "en": "Horse outside the stable."
  },
  "thePriceChangedReviewTheBookingBeforeConfirming": {
    "ar": "تغيّر سعر الخدمة؛ راجع الحجز قبل التأكيد",
    "en": "The price changed. Review the booking before confirming."
  },
  "bookingFeesCannotBeChargedToAStableOwned": {
    "ar": "الخيل ملك الإسطبل؛ لا يمكن احتساب رسوم الحجز عليه",
    "en": "Booking fees cannot be charged to a stable-owned horse."
  },
  "theBookingPolicyChangedReviewAndAcceptItAgain": {
    "ar": "تغيّرت سياسة الحجز؛ راجعها ووافق عليها من جديد",
    "en": "The booking policy changed. Review and accept it again."
  },
  "youHaveABookingAtThisTime": {
    "ar": "لديك حجز في هذا الموعد",
    "en": "You have a booking at this time."
  },
  "thisAppointmentIsFullChooseAnotherTime": {
    "ar": "اكتمل هذا الموعد؛ اختر موعدًا آخر",
    "en": "This appointment is full. Choose another time."
  },
  "bookingAlreadyReviewed": {
    "ar": "تمت مراجعة الحجز سابقًا",
    "en": "Booking already reviewed."
  },
  "chooseADecision": {
    "ar": "حدد القرار",
    "en": "Choose a decision."
  },
  "thisTimeHasPassedTheBookingCannotBeConfirmed": {
    "ar": "انتهى وقت الموعد؛ لا يمكن تأكيده",
    "en": "This time has passed. The booking cannot be confirmed."
  },
  "youCanCancelOnlyYourOwnBookings": {
    "ar": "يمكنك إلغاء حجوزاتك فقط",
    "en": "You can cancel only your own bookings."
  },
  "thisBookingCannotBeCancelled": {
    "ar": "لا يمكن إلغاء هذا الحجز",
    "en": "This booking cannot be canceled."
  },
  "theAppointmentHasStartedStableManagementRecordsAttendance": {
    "ar": "بدأ الموعد؛ يسجّل الإسطبل الحضور أو عدمه",
    "en": "The appointment has started. The stable records attendance."
  },
  "cancellationFeesChangedReviewTheDetailsBeforeConfirming": {
    "ar": "تغيّرت رسوم الإلغاء؛ راجع التفاصيل قبل التأكيد",
    "en": "Cancellation fees changed. Review the details before confirming."
  },
  "youCanEditOnlyYourOwnBookings": {
    "ar": "يمكنك تعديل حجوزاتك فقط",
    "en": "You can edit only your own bookings."
  },
  "payOutstandingNoShowOrLateCancellationFeesAt": {
    "ar": "عليك رسوم عدم حضور أو إلغاء متأخر غير مسددة، ويمكن تغيير الموعد بعد سدادها في الإسطبل",
    "en": "Pay outstanding no-show or late cancellation fees at the stable before rescheduling."
  },
  "thisBookingCannotBeChanged": {
    "ar": "لا يمكن تعديل هذا الحجز",
    "en": "This booking cannot be changed."
  },
  "theAppointmentHasStartedAndCannotBeChanged": {
    "ar": "بدأ الموعد؛ لا يمكن تغييره",
    "en": "The appointment has started and cannot be changed."
  },
  "theFreeChangePeriodEndedContactTheStableTo": {
    "ar": "انتهت مهلة التعديل المجاني؛ تواصل مع الإسطبل لتغيير الموعد",
    "en": "The free change period ended. Contact the stable to reschedule."
  },
  "chooseADifferentTime": {
    "ar": "اختر موعدًا مختلفًا",
    "en": "Choose a different time."
  },
  "recordAttendanceOnlyForConfirmedBookings": {
    "ar": "سجّل الحضور للحجوزات المؤكدة فقط",
    "en": "Record attendance only for confirmed bookings."
  },
  "theAppointmentIsStillInTheFuture": {
    "ar": "لم يحن موعد الحجز بعد",
    "en": "The appointment is still in the future."
  },
  "recordAttendanceWhenTheAppointmentStarts": {
    "ar": "لم يبدأ الموعد بعد؛ سجّل الحضور عند بدايته",
    "en": "Record attendance when the appointment starts."
  },
  "specifyWhetherThePersonAttended": {
    "ar": "حدد هل حضر",
    "en": "Specify whether the person attended."
  },
  "enterThePaymentAmount": {
    "ar": "أدخل مبلغ الدفعة",
    "en": "Enter the payment amount."
  },
  "selectAPaymentMethod": {
    "ar": "اختر طريقة الدفع",
    "en": "Select a payment method."
  },
  "chooseADateAfterTheStartOfAccounts": {
    "ar": "اختر تاريخًا بعد بدء الحسابات",
    "en": "Choose a date after the start of accounts."
  },
  "visitorPaymentHistoryNeedsMigration": {
    "ar": "سجل دفعات الزائر يحتاج ترحيلًا",
    "en": "Visitor payment history needs migration."
  },
  "onlyTheStableOwnerCanCancelVisitorPayments": {
    "ar": "إلغاء دفعات الزوار لمالك الإسطبل فقط",
    "en": "Only the stable owner can cancel visitor payments."
  },
  "paymentMissingOrAlreadyCancelled": {
    "ar": "الدفعة غير موجودة أو ملغاة",
    "en": "Payment missing or already canceled."
  },
  "aSelectedServiceIsUnavailable": {
    "ar": "إحدى الخدمات المختارة غير متاحة",
    "en": "A selected service is unavailable."
  },
  "aServiceCouldNotBeFound": {
    "ar": "إحدى الخدمات غير موجودة",
    "en": "A service could not be found."
  },
  "setTheServiceDaysTimeAndDeliveryTrackingMethod": {
    "ar": "اختر أيام الخدمة وموعدها وطريقة متابعتها",
    "en": "Set the service days, time and delivery tracking method."
  },
  "unableToVerifyYourSessionSignInAgain": {
    "ar": "تعذر التحقق من جلسة الدخول؛ سجل الدخول مجددًا",
    "en": "Unable to verify your session. Sign in again."
  },
  "yourSevenDaySessionExpiredSignInAgain": {
    "ar": "انتهت مدة الدخول البالغة 7 أيام؛ سجّل الدخول مجددًا",
    "en": "Your seven-day session expired. Sign in again."
  },
  "invalidStableId": {
    "ar": "معرف الإسطبل غير صحيح",
    "en": "Invalid stable ID."
  },
  "recordsNeedAStorageUpgradeBeforeSynchronization": {
    "ar": "يلزم ترقية حجم السجلات قبل المزامنة",
    "en": "Records need a storage upgrade before synchronization."
  },
  "onlyTheStableOwnerCanManageStableTerms": {
    "ar": "شروط الإسطبل لمالك الإسطبل فقط",
    "en": "Only the stable owner can manage stable terms."
  },
  "validation1": {
    "ar": "سبب تعديل بداية الاحتساب",
    "en": "Reason for changing the accrual start"
  },
  "validation2": {
    "ar": "آخر شهر تم سداده",
    "en": "Last paid month"
  },
  "validation3": {
    "ar": "سبب التسجيل التاريخي",
    "en": "Reason for historical entry"
  },
  "validation4": {
    "ar": "اسم المالك",
    "en": "Owner name"
  },
  "validation5": {
    "ar": "اسم الخيل",
    "en": "Horse name"
  },
  "validation6": {
    "ar": "العمر",
    "en": "Age"
  },
  "validation7": {
    "ar": "اسم الصنف",
    "en": "Item name"
  },
  "validation8": {
    "ar": "الوحدة",
    "en": "Unit"
  },
  "validation9": {
    "ar": "وحدة التغذية",
    "en": "Feed unit"
  },
  "validation10": {
    "ar": "سبب تصحيح الشراء",
    "en": "Reason for purchase correction"
  },
  "validation11": {
    "ar": "سبب فرق الجرد",
    "en": "Reason for count difference"
  },
  "validation12": {
    "ar": "صنف التغذية",
    "en": "Feed item"
  },
  "validation13": {
    "ar": "سبب تخطي الوجبة",
    "en": "Reason for skipping meal"
  },
  "validation14": {
    "ar": "مرجع قيمة المخزون",
    "en": "Stock valuation reference"
  },
  "validation15": {
    "ar": "اسم المصروف",
    "en": "Expense name"
  },
  "validation16": {
    "ar": "شهر المصروف",
    "en": "Expense month"
  },
  "validation17": {
    "ar": "سبب الإلغاء",
    "en": "Reason for cancellation"
  },
  "validation18": {
    "ar": "الشهر",
    "en": "Month"
  },
  "validation19": {
    "ar": "سبب التصحيح",
    "en": "Reason for correction"
  },
  "validation20": {
    "ar": "المدينة",
    "en": "City"
  },
  "validation21": {
    "ar": "لا يوجد سعر شراء سابق لهذا الصنف؛ أدخل سعر الوحدة أو اختر بدون تكلفة",
    "en": "No previous purchase price. Enter a unit price or choose No cost."
  },
  "validation22": {
    "ar": "أدخل سعر وحدة صحيحًا للكمية المضافة",
    "en": "Enter a valid unit price for the added quantity."
  },
  "validation23": {
    "ar": "الملاحظة أطول من الحد المسموح",
    "en": "Feedback exceeds the length limit."
  },
  "validation24": {
    "ar": "الحد خمسة مرفقات لكل ملاحظة",
    "en": "Up to five attachments per submission."
  },
  "validation25": {
    "ar": "نوع المرفق غير مدعوم؛ استخدم صورة أو مستندًا أو ملفًا مضغوطًا أو مقطعًا",
    "en": "Choose an image, document, archive or video."
  },
  "validation26": {
    "ar": "حجم المرفق يجب ألا يتجاوز 10 ميجابايت",
    "en": "Each attachment must be 10 MB or smaller."
  },
  "validation27": {
    "ar": "بصمة المرفق غير صحيحة",
    "en": "The attachment checksum is invalid."
  },
  "validation28": {
    "ar": "اكتب ملاحظة أو أرفق ملفًا",
    "en": "Enter feedback or attach a file."
  },
  "validation29": {
    "ar": "إجمالي المرفقات يجب ألا يتجاوز 20 ميجابايت",
    "en": "Attachments must total 20 MB or less."
  },
  "validation30": {
    "ar": "إصدار التطبيق غير صحيح",
    "en": "Invalid app version."
  },
  "validation31": {
    "ar": "رفع المرفق غير مكتمل؛ أعد المحاولة",
    "en": "Attachment upload incomplete. Try again."
  },
  "validation32": {
    "ar": "المرفق لا يطابق الملف الأصلي؛ أعد رفعه",
    "en": "The attachment differs from its original file. Upload it again."
  },
  "validation33": {
    "ar": "الدخول غير مسموح",
    "en": "Access denied."
  },
  "validation34": {
    "ar": "معرف الملاحظة غير صحيح",
    "en": "Invalid feedback ID."
  },
  "validation35": {
    "ar": "بيانات البلاغ غير صحيحة",
    "en": "Invalid report data."
  },
  "validation36": {
    "ar": "معرف ملاحظة مستخدم",
    "en": "Feedback ID already used."
  },
  "validation37": {
    "ar": "وصلت إلى حد الملاحظات اليوم؛ تابع الملاحظات السابقة أو حاول غدًا",
    "en": "Daily feedback limit reached. Review previous submissions or try tomorrow."
  },
  "validation38": {
    "ar": "وصلت إلى حد حجم المرفقات اليوم؛ أرسل الملاحظة بلا مرفقات أو حاول غدًا",
    "en": "Daily attachment limit reached. Submit without attachments or try tomorrow."
  },
  "validation39": {
    "ar": "الملاحظة غير موجودة",
    "en": "Feedback not found."
  },
  "validation40": {
    "ar": "لا يمكن تغيير مرفقات الملاحظة المرسلة",
    "en": "Sent attachments cannot be changed."
  },
  "validation41": {
    "ar": "جزء المرفق غير صحيح",
    "en": "Invalid attachment part."
  },
  "validation42": {
    "ar": "بيانات المرفق غير صحيحة",
    "en": "Invalid attachment data."
  },
  "validation43": {
    "ar": "حجم جزء المرفق غير صحيح",
    "en": "Invalid attachment part size."
  },
  "validation44": {
    "ar": "الملاحظة مرسلة ولا تقبل تغيير المرفقات",
    "en": "Attachments cannot change after submission."
  },
  "validation45": {
    "ar": "لا يمكن استبدال مرفق بمعرف رفع سابق",
    "en": "An existing upload ID cannot replace an attachment."
  },
  "validation46": {
    "ar": "لا يمكن إرسال مسودة حساب آخر",
    "en": "You can submit only your own draft."
  },
  "validation47": {
    "ar": "حالة الملاحظة غير صحيحة",
    "en": "Invalid feedback status."
  },
  "validation48": {
    "ar": "اكتب ملاحظة الحل",
    "en": "Enter a resolution note."
  },
  "validation49": {
    "ar": "سجل الحالة ممتلئ؛ يحتاج أرشفة قبل تغييره",
    "en": "Status history is full. Archive it before changing the status."
  },
  "validation50": {
    "ar": "المرفق غير موجود",
    "en": "Attachment not found."
  },
  "validation51": {
    "ar": "انتهت جلسة الدخول",
    "en": "Session expired."
  },
  "validation52": {
    "ar": "بيانات الإسطبل غير صحيحة",
    "en": "Invalid stable details."
  },
  "validation53": {
    "ar": "تعذر إنشاء الإسطبل",
    "en": "Unable to create stable."
  },
  "validation54": {
    "ar": "تعذر حفظ العملية",
    "en": "Unable to save action."
  },
  "validation55": {
    "ar": "إدارة الأعضاء لمالك الإسطبل فقط",
    "en": "Only the stable owner can manage members."
  },
  "validation56": {
    "ar": "هذا الإجراء لمالك الإسطبل ونائبه",
    "en": "Only the stable owner and deputy stable owner can do this."
  },
  "validation57": {
    "ar": "تعذر تحديث العضو؛ أعد المحاولة",
    "en": "Unable to update member. Try again."
  },
  "validation58": {
    "ar": "رقم واتساب غير صحيح",
    "en": "Invalid WhatsApp number."
  },
  "validation59": {
    "ar": "رقم واتساب أرقام فقط",
    "en": "Use digits for the WhatsApp number."
  },
  "validation60": {
    "ar": "اكتب رقم واتساب مع مفتاح الدولة، مثل 9665xxxxxxxx أو 05xxxxxxxx",
    "en": "Enter a WhatsApp number with its country code, for example 9665xxxxxxxx or 05xxxxxxxx."
  },
  "validation61": {
    "ar": "رقم واتساب غير مكتمل؛ اكتبه مع مفتاح الدولة",
    "en": "Incomplete WhatsApp number. Include the country code."
  },
  "validation62": {
    "ar": "الصق رابط الموقع من خرائط Google (زر «مشاركة» ثم «نسخ الرابط»)",
    "en": "In Google Maps, choose Share, then Copy link and paste it here."
  },
  "validation63": {
    "ar": "تعذر قراءة الصورة؛ اختر صورة أخرى",
    "en": "Unable to read image. Choose another image."
  },
  "validation64": {
    "ar": "تعذر قراءة الصورة؛ اختر صورة JPG أو PNG أو WebP",
    "en": "Choose a JPG, PNG or WebP image."
  },
  "validation65": {
    "ar": "الصورة كبيرة؛ اختر صورة أصغر",
    "en": "Image too large. Choose a smaller image."
  },
  "validation66": {
    "ar": "الملف ليس صورة؛ اختر صورة JPG أو PNG أو WebP",
    "en": "This file is not an image. Choose JPG, PNG or WebP."
  },
  "validation67": {
    "ar": "اختر نوع البلاغ",
    "en": "Choose report type."
  },
  "validation68": {
    "ar": "نوع الصورة غير معروف",
    "en": "Unknown image type."
  },
  "validation69": {
    "ar": "صورة الغلاف لمالك الإسطبل أو نائبه",
    "en": "Only the stable owner or deputy stable owner can change the cover image."
  },
  "validation70": {
    "ar": "اختر نوع الدعوة",
    "en": "Choose invitation type."
  },
  "validation71": {
    "ar": "سجل المالك غير صحيح",
    "en": "Invalid owner record."
  },
  "validation72": {
    "ar": "تحقق من بريد المدعو",
    "en": "Check the invitee’s email."
  },
  "validation73": {
    "ar": "الدعوات لإدارة الإسطبل والموظف فقط",
    "en": "Only stable management and staff can manage invitations."
  },
  "validation74": {
    "ar": "أنت عضو في إدارة هذا الإسطبل بهذا الحساب؛ هذه الدعوة لحساب آخر",
    "en": "You already manage this stable with this account. This invitation is for another account."
  },
  "validation75": {
    "ar": "حسابك عضو في هذا الإسطبل من قبل. اطلب من مالك الإسطبل تعديل عضويتك من «الأعضاء»",
    "en": "You already belong to this stable. Ask the stable owner to change your membership in Members."
  },
  "validation76": {
    "ar": "حدّث التطبيق ثم اختر جهة البلاغ وأعد الإرسال",
    "en": "Update the app, choose the report recipient and send it again."
  },
  "validation77": {
    "ar": "اختر جهة البلاغ",
    "en": "Choose the report recipient."
  },
  "validation78": {
    "ar": "تعذر إرسال الرسالة",
    "en": "Unable to send message."
  },
  "validation79": {
    "ar": "تعذر تنفيذ العملية",
    "en": "Unable to complete action."
  },
  "validation80": {
    "ar": "اسم الزائر",
    "en": "Visitor name"
  },
  "validation81": {
    "ar": "جوال الزائر",
    "en": "Visitor mobile number"
  },
  "validation82": {
    "ar": "للخيل حجز آخر يتداخل مع هذا الموعد",
    "en": "This horse has an overlapping booking."
  },
  "validation83": {
    "ar": "لديك حجز آخر يتداخل مع هذا الموعد",
    "en": "You have an overlapping booking."
  },
  "validation84": {
    "ar": "لصاحب الحجز حجز آخر يتداخل مع هذا الموعد",
    "en": "The person booking has another appointment at this time."
  },
  "validation85": {
    "ar": "نوع الشروط غير معروف",
    "en": "Unknown terms type."
  },
  boardingBreedingPriceInvalid: { ar: "قيمة سعر الإيواء والتشبيه غير صحيحة", en: "The boarding and breeding price is invalid." },
  // إسطبلي (C-21): تعديل عرض إيواء أُرسل ولم يرد عليه صاحبه.
  offerEditManagers: { ar: "تعديل عرض أُرسل لمالك الإسطبل أو نائبه", en: "Only the stable owner or the deputy stable owner can edit an offer that was sent." },
  offerVersionMissing: { ar: "حدّث الصفحة ثم راجع العرض قبل الرد عليه", en: "Refresh the page, then review the offer before you respond." },
  offerDayChanged: { ar: "تغيّر اليوم فتغيّرت أول الرسوم أو موعدها. راجع العرض ثم وافق عليه", en: "The date changed, so the first fees or their due date changed. Review the offer, then approve it." },
  offerAnswered: { ar: "رُدّ على هذا العرض، فلا يمكن تعديله. راجع آخر تحديث", en: "This offer was already answered, so it can't be edited. Check the latest update." },
  offerRevisedByOther: { ar: "عُدّل هذا العرض بعد فتحه. راجع العرض الحالي ثم عدّله", en: "This offer was edited after you opened it. Review the current offer, then edit it." },
  offerRevised: { ar: "عدّل الإسطبل هذا العرض. راجع العرض الجديد قبل الرد عليه", en: "The stable edited this offer. Review the new offer before you respond." },
  displayedQuantityInvalid: { ar: "قيمة الكمية المعروضة غير صحيحة", en: "The displayed quantity is invalid." },
  // إسطبلي (الجولة ٢٧): «جهّز إسطبلك» و«رصيد سابق» وموعد استحقاق رسوم الإيواء في الطلب.
  stableSetupOwnerOnly: { ar: "تجهيز الإسطبل لمالك الإسطبل فقط", en: "Only the stable owner can set up the stable." },
  chooseBoardingDueTiming: { ar: "حدد موعد استحقاق رسوم الإيواء", en: "Choose the boarding fee due date." },
  chooseAccountingStartMonth: { ar: "حدد الشهر الذي تبدأ منه الحسابات", en: "Choose the month accounts start." },
  accountingStartInFuture: { ar: "لا تبدأ الحسابات من شهر قادم", en: "Accounts cannot start in a future month." },
  // إسطبلي (الجولة ٣٠، ق-5): الرسالة تقول السبب: الدفعة قبل بداية الحسابات تخرج من الحساب.
  accountingStartAfterPayment: { ar: "سُجّلت دفعات قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول دفعة مسجلة، وإلا خرجت الدفعة من الحساب كأنها لم تُستلم", en: "Payments are recorded before this month. Accounts can't start after the first recorded payment, or that payment would drop out of the accounts as if it was never received." },
  accountingStartAfterClosedMonth: { ar: "أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل", en: "Months before this one are closed. Accounts cannot start after a closed month." },
  accountingStartAfterBoarding: { ar: "حُسبت رسوم إيواء على خيل قبل هذا الشهر؛ لا تبدأ الحسابات بعد أول شهر إيواء محسوب", en: "Boarding fees are charged on horses before this month. Accounts cannot start after the first charged boarding month." },
  // إسطبلي (الجولة ٣٠، ق-3): «تسري الرسوم الجديدة من شهر».
  feeFromInvalid: { ar: "حدد الشهر الذي تسري منه الرسوم الجديدة: هذا الشهر أو شهر بعده خلال سنة", en: "Choose the month the new fees apply from: this month or a later one within a year." },
  feeFromCurrentPaid: { ar: "توجد دفعة مسجلة من رسوم إيواء هذا الشهر أو خدماته الشهرية؛ تسري الرسوم الجديدة من الشهر القادم أو بعده", en: "A payment is recorded against this month's boarding fee or monthly services. New fees can apply from next month or later." },
  feeFromCurrentDue: { ar: "حلّ موعد رسوم إيواء هذا الشهر؛ تسري الرسوم الجديدة من الشهر القادم أو بعده", en: "This month's boarding fee is already due. New fees can apply from next month or later." },
  // إسطبلي (الجولة ٣٠، م٧-١): «إيقاف مؤقت» لخدمة شهرية على خيل.
  pauseOwnerOnly: { ar: "إيقاف خدمات الخيل مؤقتًا لمالك الإسطبل فقط", en: "Only the stable owner can pause a horse's services." },
  pauseReasonRequired: { ar: "أكمل سبب الإيقاف", en: "Enter the reason for the pause." },
  pauseDatesInvalid: { ar: "حدد مدة الإيقاف: من يوم إلى يوم لا يسبقه، خلال سنة", en: "Choose the pause dates: a start day and an end day that isn't earlier, within a year." },
  pausePastMonth: { ar: "الإيقاف يبدأ من الشهر الحالي أو بعده؛ الأشهر السابقة محسوبة", en: "A pause starts this month or later. Earlier months are already charged." },
  pauseOverlap: { ar: "مدة الإيقاف تتداخل مع إيقاف آخر لهذه الخدمة", en: "These dates overlap another pause of this service." },
  pauseNotMonthly: { ar: "الإيقاف المؤقت للخدمات الشهرية المشترك فيها الخيل فقط", en: "Only a monthly service this horse is subscribed to can be paused." },
  pauseRuleMissing: { ar: "اختر: تبقى الرسوم كاملة أو تُخصم أيام الإيقاف", en: "Choose: full fee stays, or paused days deducted." },
  pausePaidMonth: { ar: "توجد دفعة مسجلة من رسوم هذه الخدمة لشهر في مدة الإيقاف؛ اختر «تبقى الرسوم كاملة» أو مدة تبدأ بعده", en: "A payment is recorded against this service's fee for a month in the pause. Choose “Full fee stays” or dates after that month." },
  pauseNotFound: { ar: "الإيقاف غير موجود أو انتهى", en: "This pause doesn't exist or has ended." },
  pauseLimit: { ar: "اكتمل سجل إيقافات هذه الخدمة؛ تواصل مع الدعم قبل إيقاف آخر", en: "This service's pause record is full. Contact support before adding another pause." },
  requestChooseDueTiming: { ar: "اختر موعد استحقاق رسوم الإيواء: أول كل شهر أو آخر كل شهر", en: "Choose the boarding fee due date: start or end of each month." },
  openingBalanceInvalid: { ar: "قيمة الرصيد السابق غير صحيحة", en: "The opening balance is invalid." },
  openingBalanceLocked: { ar: "الرصيد السابق مرتبط بكشف الحساب بعد تسجيل الدفعات ولا يتغير", en: "The opening balance is part of the statement after payments are recorded and cannot be changed." },
  openingBalanceNotAllowed: { ar: "الرصيد السابق لخيل تبدأ رسوم إيوائه بعد شهر دخوله فقط", en: "An opening balance applies only when boarding fees start after the horse's arrival month." },
  "validation86": {
    "ar": "تعذر حفظ الشروط",
    "en": "Unable to save terms."
  },
  // إسطبلي (الجولة ٢٩، ق-4): «طلب تغيير موعد الدفع».
  timingRequestStableFixed: { ar: "يحدد الإسطبل موعد استحقاق رسوم الإيواء؛ لا يُرسل طلب تغيير موعد الدفع", en: "The stable sets the boarding fee due date, so a due date change request can't be sent." },
  timingRequestChooseTiming: { ar: "اختر موعد الدفع المطلوب: أول كل شهر أو آخر كل شهر", en: "Choose the requested due date: start or end of each month." },
  timingRequestSameTiming: { ar: "هذا هو موعد الدفع الحالي للخيل", en: "This is already the horse's current due date." },
  timingRequestPending: { ar: "يوجد طلب تغيير موعد الدفع لهذا الخيل بانتظار المراجعة", en: "A due date change request for this horse is already awaiting review." },
  timingRequestNotFound: { ar: "طلب تغيير موعد الدفع غير موجود", en: "Due date change request not found." },
  timingRequestApproveStableFixed: { ar: "يحدد الإسطبل موعد استحقاق رسوم الإيواء؛ لا يُقبل طلب تغيير موعد الدفع", en: "The stable sets the boarding fee due date, so a due date change request can't be approved." },
  timingRequestHorseChanged: { ar: "تعذر تغيير الموعد بعد تغير بيانات الخيل", en: "The due date can't be changed because the horse's details changed." },
  timingRequestTimingChanged: { ar: "تغيّر موعد الدفع لهذا الخيل بعد إرسال الطلب", en: "The horse's due date changed after the request was sent." },
  timingRequestOpenIt: { ar: "افتح طلب تغيير موعد الدفع لمراجعته", en: "Open the due date change request to review it." },
  // إسطبلي (الجولة ٣١، صحة المال).
  incomeCollectRetired: { ar: "طريقة تسجيل الدفعة هذه متوقفة؛ سجّل الدفعة من «كشف الحساب والدفعات» في بطاقة الخيل", en: "This way of recording a payment is no longer available. Record the payment from “Account statement and payments” on the horse card." },
  openingBalanceAdminOnly: { ar: "يسجّل «رصيد سابق» أو يعدّله مالك الإسطبل أو نائبه فقط", en: "Only the stable owner or the deputy stable owner can record or change an opening balance." },
  privateOutstanding: { ar: "لهذا الخيل رسوم في كشف حسابه، وتحويله إلى «ملك الإسطبل» يمحوها؛ استخدم «إخراج الخيل» لإيقاف الإيواء مع حفظ مستحقاته، وسجّل دفعة بالمتبقي", en: "This horse has fees on its account statement, and making it Stable-owned would erase them. Use “Check horse out” to stop boarding and keep its dues, then record a payment for the outstanding amount." },
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، D وE).
  horseIdExists: { ar: "يوجد خيل بهذا المعرّف؛ افتح الخيل وعدّله بدل إضافته من جديد", en: "A horse with this ID already exists. Open the horse and edit it instead of adding it again." },
  horseChangedSinceOpened: { ar: "تغيّرت بيانات هذا الخيل بعد فتح النموذج. أغلق النموذج وافتحه من جديد ثم عدّل.", en: "This horse's details changed after the form was opened. Close the form, open it again, then make your change." },
  // إسطبلي (الجولة ٣١، الإصلاح الخامس، الحكم ٨): domain.ts EXPENSE_OWNER_BILLED_STAFF. المصطلح من القاموس: «مصروفات على المالك» = Owner-billed expenses.
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ١): domain.ts HORSE_OWNER_LOCKED_STAFF.
  // إسطبلي (الجولة ٣١، الإصلاح العاشر): service-commands.ts BOOKING_OWNER_CHANGED، وprior-boarding.ts PRIVATE_FEE_BOOKING.
  bookingOwnerChanged: { ar: "تغيّر مالك الخيل بعد طلب هذا الحجز، فلا يمكن تأكيده. ارفض الطلب، ويطلب المالك الحالي حجزًا جديدًا.", en: "The horse's owner changed after this booking was requested, so it can't be confirmed. Decline the request; the current owner can request a new booking." },
  // إسطبلي (الجولة ٣١، الإصلاح الحادي عشر): service-commands.ts BOOKING_HORSE_NOT_YOURS.
  bookingHorseNotYours: { ar: "لم يعد هذا الخيل مسجّلًا باسمك، فلا يمكنك إلغاء هذا الحجز أو تغيير موعده. تواصل مع الإسطبل.", en: "This horse is no longer registered to you, so you can't cancel or reschedule this booking. Contact the stable." },
  privateFeeBooking: { ar: "على هذا الخيل حجز برسوم لم يُسجَّل حضوره. قبل تحويله إلى «ملك الإسطبل»: سجّل الحضور، أو ألغِ الحجز المؤكد، أو ارفض الطلب المعلّق.", en: "This horse has a booking with fees and no attendance recorded. Before making it Stable-owned, record attendance, cancel the confirmed booking, or decline the pending request." },
  horseOwnerLockedStaff: { ar: "تغيير مالك خيل له بنود في كشف الحساب أو حجز برسوم لمالك الإسطبل أو نائبه.", en: "Only the stable owner or deputy stable owner can change the owner of a horse that has statement items or a booking with fees." },
  expenseOwnerBilledStaff: { ar: "تعديل بند «مصروفات على المالك» أو تغيير من يتحمل المصروف بعد تسجيله لمالك الإسطبل أو نائبه.", en: "After an expense is recorded, only the stable owner or deputy stable owner can edit an owner-billed expense or change who pays for it." },
  entryDatePaidMonth: { ar: "تصحيح تاريخ الدخول يغيّر رسوم شهر عليه دفعة مسجلة؛ رسوم الأشهر المدفوعة لا تتغير", en: "Correcting the arrival date would change the fees of a month with a recorded payment. Fees for paid months don't change." },
  privateClosedReport: { ar: "رسوم هذا الخيل محسوبة في تقرير شهر مقفل؛ استخدم «إخراج الخيل» بدل تحويله إلى «ملك الإسطبل»", en: "This horse's fees are counted in a closed month's report. Use “Check horse out” instead of making the horse Stable-owned." },
  closedClaimChanged: { ar: "هذا التعديل يغيّر رسوم شهر مقفل محسوبة في تقرير محفوظ؛ التقارير المقفلة لا تتغير", en: "This change would alter fees for a closed month that a saved report counts. Closed reports don't change." },
  // إسطبلي (الجولة ٣٢، C-39): service-commands.ts OWNER_BOOKING_VIA_WHATSAPP.
  ownerBookingViaWhatsapp: { ar: "ينسّق مالك الخيل مواعيده مع الإسطبل عبر واتساب.", en: "Horse owners arrange appointments with the stable on WhatsApp." },
  // إسطبلي (الجولة ٣٢، N-08): service-commands.ts HORSE_LEFT_BOOKING.
  horseLeftBooking: { ar: "خرج الخيل من الإسطبل؛ لا يمكن تغيير موعد هذا الحجز أو تسجيل حضوره.", en: "The horse has left the stable. This booking can't be rescheduled or have attendance recorded." },
  // إسطبلي (الجولة ٣٢، C-01): service-commands.ts FEE_WAIVE_*.
  feeWaiveAdmin: { ar: "إلغاء رسوم عدم الحضور لإدارة الإسطبل والموظف فقط", en: "Only stable management and staff can waive a no-show fee." },
  bookingLineCancel: { ar: "مبلغ حجز؛ يُلغى من بطاقة الحجز في «الخدمات والحجوزات»", en: "This is a booking amount. Cancel it from the booking card under Services & bookings." },
  // إسطبلي (T-153): owner-guard.ts OWNERSHIP_CHANGED.
  ownershipChanged: { ar: "انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة. راجع صاحب المبلغ قبل الحفظ.", en: "This horse moved to another owner after you opened this screen. Check who owes the amount before saving." },
  // إسطبلي (T-157): command-receipt.ts RECEIPT_DIFFERENT، وowner-transfer.ts EXPENSE_PER_HORSE.
  receiptDifferent: { ar: "حُفظت العملية الأولى من هذا النموذج، ولم يُحفظ التعديل بعدها. راجع السجل المحفوظ وعدّله منه.", en: "The first save from this form went through, but your later change wasn't saved. Check the saved record and edit it there." },
  expensePerHorse: { ar: "لبعض هذه الخيل مالك سابق في تاريخ المصروف. سجّل لكل خيل مصروفًا مستقلًا.", en: "Some of these horses had a previous owner on the expense date. Record a separate expense for each horse." },
  attendanceChanged: { ar: "تغيّر هذا الحجز بعد فتحه؛ راجع حالته ثم أعد المحاولة", en: "This booking changed after you opened it. Check its status and try again." },
  // إسطبلي (T-136): الرسالة العامة حين يتعطل الخادم (serverFailure في localized-error.ts).
  failedSwitches: { ar: "تعذر حفظ المفاتيح", en: "Unable to save the switches." },
  failedImage: { ar: "تعذر حفظ الصورة", en: "Unable to save the image." },
  failedInviteAction: { ar: "تعذر تنفيذ عملية الدعوة", en: "Unable to complete the invitation action." },
  failedInviteAccept: { ar: "تعذر قبول الدعوة", en: "Unable to accept the invitation." },
  failedPublicPage: { ar: "تعذر حفظ الصفحة العامة", en: "Unable to save the public page." },
  failedJoin: { ar: "تعذر الانضمام", en: "Unable to join." },
  failedPlatformAction: { ar: "تعذر تنفيذ الإجراء", en: "Unable to complete this action." },
  failedReport: { ar: "تعذر إرسال البلاغ", en: "Unable to send the report." },
  recordTooLarge: { ar: "حجم السجل يتجاوز حد الحفظ؛ تواصل مع الدعم", en: "This record is too large to save. Contact support." },
  attendanceNone: { ar: "لا حضور مسجّلًا على هذا الحجز", en: "This booking has no recorded attendance." },
  attendancePaid: { ar: "على مبلغ هذا الحجز دفعة مسجلة، فلا يمكن إلغاء الحضور قبل إلغاء الدفعة", en: "This booking has a recorded payment. Cancel the payment before undoing the attendance." },
  purchaseSupplierRequired: { ar: "اكتب اسم المورد؛ المبلغ مستحق له حتى تسجّل سداده", en: "Enter the supplier's name. The amount stays due to them until you record its payment." },
  purchaseBelowPaid: { ar: "المبلغ الصحيح أقل من المسدد للمورد؛ ألغِ السداد أولًا ثم صحّح الشراء", en: "The correct total is less than what was paid to the supplier. Cancel the payment first, then correct the purchase." },
  purchaseFromStock: { ar: "هذا شراء مخزون؛ يُصحَّح من «مشتريات المخزون»", en: "This is a stock purchase. Correct it under Stock purchases." },
  purchasePaymentInvalid: { ar: "حدد هل دُفعت الفاتورة وقت الشراء", en: "Choose whether the invoice was paid at purchase." },
  feeWaiveNone: { ar: "لا رسوم عدم حضور على هذا الحجز", en: "This booking has no no-show fee." },
  feeWaiveDone: { ar: "أُلغيت رسوم عدم الحضور سابقًا", en: "The no-show fee was already waived." },
  feeWaivePaid: { ar: "على رسوم عدم الحضور هذه دفعة مسجلة، فلا يمكن إلغاؤها", en: "A payment is recorded against this no-show fee, so it can't be waived." },
  // إسطبلي (الجولة ٣٢، A-18): domain.ts EXPENSE_PAID_BY_*.
  expensePaidByChoose: { ar: "حدد من دفع المصروف", en: "Choose who paid the expense." },
  expensePaidByScope: { ar: "تحديد من دفع المصروف متاح لمصروف تشغيل لمرة واحدة على خيل محددة", en: "Choosing who paid is available for a one-time operating expense on selected horses." },
  expenseOwnerDirectCost: { ar: "دفع المالك هذا المصروف مباشرة، فلا تُسجَّل له تكلفة على الإسطبل؛ اجعل التكلفة صفرًا", en: "The owner paid this expense directly, so no cost is recorded for the stable. Set the cost to zero." },
  pauseResumeClosedMonth: { ar: "إنهاء الإيقاف اليوم يغيّر رسوم شهر مقفل؛ التقارير المقفلة لا تتغير", en: "Ending the pause today would change fees for a closed month. Closed reports don't change." }
} as const;

export type ServerMessageKey = keyof typeof serverMessages;
const keysByArabic = new Map<string, ServerMessageKey>(
  (Object.keys(serverMessages) as ServerMessageKey[]).map(key => [serverMessages[key].ar,key])
);
export function serverMessageKey(message: string) { return keysByArabic.get(message); }
export function serverMessage(key: unknown, language: "ar" | "en") {
  if (typeof key !== "string" || !Object.hasOwn(serverMessages,key)) return undefined;
  return serverMessages[key as ServerMessageKey][language];
}

const parameterized = {
  // إسطبلي (D-142): boarding-offer.ts (changedServiceText) وservice-commands.ts (reviewedServices).
  offerServiceStopped: ["الخدمة «", "» موقوفة. أزلها من العرض أو أعد تفعيلها أولًا", "The service “", "” is paused. Remove it from the offer, or turn it back on first."],
  offerServiceDays: ["تغيّرت أيام الخدمة «", "» في الدليل. اختر أيام هذا الخيل من جديد", "The days of the service “", "” changed in the services list. Choose this horse's days again."],
  offerServiceTimes: ["اكتب عدد مرات الخدمة «", "» في الشهر", "Enter the number of times per month for the service “", "”."],
  // إسطبلي (E-02، T-147): service-commands.ts (chargeHorse).
  serviceHistoryFull: ["اكتمل سجل خدمات «", "». تواصل مع الدعم.", "The service history of “", "” is full. Contact support."],
  // إسطبلي (D-134): periods.ts (assertOpenFrom).
  laterMonthClosed: ["شهر ", " بعد هذا التاريخ محفوظ ومقفل؛ يلزم فتحه للتعديل أولًا", "Month ", " after this date is saved and closed. Reopen it for editing first."],
  // إسطبلي (س6): visitor-leave.ts.
  visitorLeaveFees: ["عليك رسوم غير مسددة في هذا الإسطبل (", " ر.س). سدّدها أولًا، ثم غادر الإسطبل.", "You have unpaid fees at this stable (SAR ", "). Pay them first, then leave the stable."],
  visitorLeaveBoth: ["عليك رسوم غير مسددة (", " ر.س) ولديك حجز قادم في هذا الإسطبل. سدّد الرسوم وألغِ الحجز أولًا، ثم غادر الإسطبل.", "You have unpaid fees (SAR ", ") and an upcoming booking at this stable. Pay the fees and cancel the booking first, then leave the stable."],
  amountDue: ["المبلغ يتجاوز المستحق (", " ر.س)", "Amount exceeds the ", " SAR due."],
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، د-ح١ / د-م١ / د-م٤): رسائل بمبلغ (domain.ts: openingBlocksStart وemployeeDropsDue).
  openingBlocksStart: ["على هذا الخيل «رصيد سابق» ", " ر.س. صفّر الرصيد السابق أولًا، ثم غيّر بداية الاحتساب.", "This horse has an opening balance of SAR ", ". Clear the opening balance first, then change the billing start."],
  openingBlocksStartStaff: ["على هذا الخيل «رصيد سابق» ", " ر.س. اطلب من مالك الإسطبل أو نائبه تصفيره أولًا، ثم غيّر بداية الاحتساب.", "This horse has an opening balance of SAR ", ". Ask the stable owner or deputy stable owner to clear it first, then change the billing start."],
  // إسطبلي (الجولة ٣١، متابعة أحكام المدير): «رصيد سابق» مقفل بدفعات قائمة: الرسالة لا تطلب ما لا يمكن (التصفير).
  openingLockedBlocksStart: ["على هذا الخيل «رصيد سابق» ", " ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو ألغِ الدفعات أولًا ثم صفّر الرصيد السابق.", "This horse has an opening balance of SAR ", " with recorded payments, so it cannot be cleared now. Keep the billing start as it is, or cancel the payments first and then clear the opening balance."],
  openingLockedBlocksStartStaff: ["على هذا الخيل «رصيد سابق» ", " ر.س وعليه دفعات مسجّلة، فلا يمكن تصفيره الآن. أبقِ بداية الاحتساب كما هي، أو اطلب من مالك الإسطبل أو نائبه إلغاء الدفعات ثم تصفيره.", "This horse has an opening balance of SAR ", " with recorded payments, so it cannot be cleared now. Keep the billing start as it is, or ask the stable owner or deputy stable owner to cancel the payments and then clear it."],
  // إسطبلي (الجولة ٣١، الإصلاح الرابع، A): حلّت محل employeeDropsDue («يُزيل»): التغيير في الاتجاهين وبين المالكين.
  employeeChangesDue: ["هذا التعديل يغيّر مبلغًا مسجّلًا في كشف الحساب (", " ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.", "This change alters an amount recorded in the statement (SAR ", "). Ask the stable owner or deputy stable owner to make it."],
  // إسطبلي (الجولة ٣١، الإصلاح السابع، الحكم ٢): domain.ts serviceCorrectionChangesAmount.
  serviceCorrectionChangesAmount: ["تصحيح هذه الخدمة يغيّر مبلغًا مسجّلًا (", " ر.س). اطلب من مالك الإسطبل أو نائبه إجراءه.", "Correcting this service changes a recorded amount (SAR ", "). Ask the stable owner or deputy stable owner to make it."],
  // إسطبلي (D-131): service-commands.ts blockedText، لصاحب الحساب وللفريق.
  visitorFeesBlockMine: ["على حسابك رسوم عدم حضور أو إلغاء متأخر غير مسددة بقيمة ", " ر.س، ويمكن الحجز بعد سدادها في الإسطبل", "Your account has unpaid no-show or late-cancellation fees of SAR ", ". You can book after paying them at the stable."],
  visitorFeesBlockVisitor: ["على حساب الزائر رسوم عدم حضور أو إلغاء متأخر غير مسددة بقيمة ", " ر.س، ويمكن الحجز بعد سدادها في الإسطبل", "The visitor's account has unpaid no-show or late-cancellation fees of SAR ", ". Bookings can be made after they are paid at the stable."],
  // إسطبلي (D-131): owner-transfer.ts previousOwnerOverpaid.
  previousOwnerOverpaid: ["المبلغ يتجاوز متبقي المالك السابق من هذا الخيل (", " ر.س)", "The amount is more than the previous owner's outstanding balance on this horse (SAR ", ")"],
  itemLinkedToPlans: ["هذا الصنف مرتبط ببرامج تغذية الخيل: ", ". أزله منها أولًا، ثم غيّر التصنيف.", "This item is in the feeding plans for: ", ". Remove it from those plans before changing its category."],
  pausedService: ["الخدمة «", "» موقوفة", "The service “", "” is paused."],
  similarItem: ["يوجد صنف مشابه: ", ". راجع الأصناف أو أكد أنه صنف مختلف", "Similar item: ", ". Review the items or confirm this is a different item."],
  unavailableFeed: ["الصنف «", "» غير متوفر؛ سجّل أول شراء له ثم أضفه لتغذية الخيل", "“", "” is unavailable. Record its first purchase before adding it to a feeding plan."],
  firstStatement: ["تاريخ استلام الدفعة قبل أول شهر في كشف الحساب (", ")؛ اختر الشهر الذي تخصه الدفعة", "The receipt date precedes the first statement month (", "). Choose the month covered."],
  bookingDays: ["اختر يومًا خلال ", " يومًا", "Choose a day within ", " days."],
  bookingLimit: ["لديك ", " حجوزات قائمة في هذا الإسطبل؛ انتظر موعدها أو ألغِ أحدها قبل حجز جديد", "Open bookings at this stable: ", ". Wait for one to finish or cancel one before booking again."],
  badgeLimit: ["الحد ", " شارات", "Maximum badges: ", "."],
  stableNameLimit: ["اكتب اسم الإسطبل (حتى ", " حرفًا)", "Enter the stable name (up to ", " characters)."],
} as const;

const fieldNames: Record<string,string> = {
  "اسم الإسطبل":"Stable name", "المدينة":"City", "الحي":"District", "وصف الإسطبل":"Stable description",
  "اسم المدعو":"Invitee name", "الحدث":"Event", "سبب الرفض":"Reason for declining",
  "سبب الإخفاء":"Reason for hiding", "سبب الإيقاف":"Reason for suspension","سبب الخروج":"Reason for leaving", "نص الشارة":"Badge text",
  "ملاحظة الحل":"Resolution note", "سطر الشفافية":"Transparency statement", "وصف المشكلة":"Problem description",
  "شروط وأحكام الإيواء":"Boarding terms", "شروط وأحكام الزيارة والحجز":"Visit and booking terms",
  "رابط الموقع":"Website link", "رابط الموقع على الخريطة":"Map link",
};
const fieldFormats = {
  requiredField: ["اكتب {field}", "{field} is required."],
  longField: ["{field} طويل؛ اختصره إلى {limit} حرفًا", "{field} must be {limit} characters or fewer."],
  longTerms: ["{field} طويلة؛ اختصرها إلى {limit} حرف", "{field} must be {limit} characters or fewer."],
  shortTerms: ["{field} قصيرة جدًا", "{field}: add more detail."],
  invalidField: ["{field} غير صحيح", "{field} is invalid."],
  invalidTerms: ["{field} غير صحيحة", "{field} is invalid."],
  incompleteUrl: ["{field} غير صحيح؛ الصق الرابط كاملًا ويبدأ بـ https://", "{field} is invalid. Paste the full link beginning with https://"],
  insecureUrl: ["{field} يجب أن يبدأ بـ https://", "{field} must start with https://"],
} as const;

const fieldPatterns = Object.entries(fieldFormats).map(([messageKey,[arabic]]) => ({
  messageKey, pattern: new RegExp("^"+arabic.replace("{field}","(?<field>.+)").replace("{limit}","(?<limit>[0-9]+)")+"$"),
}));

/** إسطبلي (الجولة ٣١، م١١): رسالة بقيمتين (اسم الخيل والمبلغ). النص العربي من accountingStartDropsCharge.
 *  إسطبلي (الجولة ٣٢، N-11): المبلغ بفاصل الآلاف (amountText)، فالنمط يقبل «1,500.00». */
const twoValue = {
  droppedBill: [/^على شراء آجل قبل هذا الشهر مبلغ مستحق لـ«(?<supplier>.*)» \((?<amount>[0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}) ر\.س\)؛ سجّل سداده أولًا أو اختر شهرًا أبكر$/,
    "على شراء آجل قبل هذا الشهر مبلغ مستحق لـ«{supplier}» ({amount} ر.س)؛ سجّل سداده أولًا أو اختر شهرًا أبكر",
    "A pay-later purchase before this month still owes “{supplier}” SAR {amount}. Record its payment first, or choose an earlier month."],
  droppedCharge: [/^تقديم بداية الحسابات إلى هذا الشهر يُسقط من كشف «(?<horse>.+)» مبلغًا متبقيًا (?<amount>[0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}) ر\.س؛ اختر شهرًا أبكر$/,
    "تقديم بداية الحسابات إلى هذا الشهر يُسقط من كشف «{horse}» مبلغًا متبقيًا {amount} ر.س؛ اختر شهرًا أبكر",
    "Moving the accounting start to this month would drop an outstanding {amount} SAR from the account statement of “{horse}”. Choose an earlier month."],
  // إسطبلي (الجولة ٣١، متابعة أحكام المدير): بداية احتساب لا تقع بعد تاريخ «رصيد سابق» (المبلغ والتاريخ؛ domain.ts: openingBeforeDate).
  openingBeforeDate: [/^على هذا الخيل «رصيد سابق حتى (?<date>\d{4}-\d{2}-\d{2})» (?<amount>[0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}) ر\.س\. اختر بداية احتساب بعد هذا التاريخ، أو صفّر الرصيد السابق أولًا\.$/,
    "على هذا الخيل «رصيد سابق حتى {date}» {amount} ر.س. اختر بداية احتساب بعد هذا التاريخ، أو صفّر الرصيد السابق أولًا.",
    "This horse has an opening balance through {date} of SAR {amount}. Choose a billing start after that date, or clear the opening balance first."],
  openingBeforeDateStaff: [/^على هذا الخيل «رصيد سابق حتى (?<date>\d{4}-\d{2}-\d{2})» (?<amount>[0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}) ر\.س\. اختر بداية احتساب بعد هذا التاريخ، أو اطلب من مالك الإسطبل أو نائبه تصفيره أولًا\.$/,
    "على هذا الخيل «رصيد سابق حتى {date}» {amount} ر.س. اختر بداية احتساب بعد هذا التاريخ، أو اطلب من مالك الإسطبل أو نائبه تصفيره أولًا.",
    "This horse has an opening balance through {date} of SAR {amount}. Choose a billing start after that date, or ask the stable owner or deputy stable owner to clear it first."],
  // إسطبلي (الجولة ٣١، الإصلاح الثالث، Cx٢-٨): سبب الإقفال ومعه الخيل والمبلغ الذي يُسقطه التقديم (accountingStartClosedDrops).
  closedDroppedCharge: [/^أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل، ويُسقط التقديم من كشف «(?<horse>.+)» مبلغًا متبقيًا (?<amount>[0-9]{1,3}(?:,[0-9]{3})*\.[0-9]{2}) ر\.س$/,
    "أُقفلت أشهر قبل هذا الشهر؛ لا تبدأ الحسابات بعد شهر مقفل، ويُسقط التقديم من كشف «{horse}» مبلغًا متبقيًا {amount} ر.س",
    "Months before this one are closed. Accounts cannot start after a closed month, and this would drop an outstanding {amount} SAR from the account statement of “{horse}”."],
} as const;

export function describeServerMessage(message:string) {
  const messageKey=serverMessageKey(message);
  if (messageKey) return {messageKey};
  for (const [key,[pattern]] of Object.entries(twoValue)) {
    const groups = pattern.exec(message)?.groups;
    if (groups) return {messageKey:key, ...(groups.horse !== undefined ? {horse:groups.horse} : {}), amount:groups.amount, ...(groups.date ? {date:groups.date} : {})};
  }
  const samplePrefix = "تعذر تجهيز البيانات التجريبية: ";
  if (message.startsWith(samplePrefix)) return {messageKey: "samplePreparation", value: message.slice(samplePrefix.length)};
  for (const {messageKey,pattern} of fieldPatterns) {
    const groups = pattern.exec(message)?.groups;
    if (groups && Object.hasOwn(fieldNames,groups.field)) return {messageKey, ...groups};
  }
  for (const [key,[start,end]] of Object.entries(parameterized)) {
    if (message.startsWith(start) && message.endsWith(end)) {
      return {messageKey:key, value:message.slice(start.length,-end.length)};
    }
  }
}

export function renderServerMessage(details:unknown, language:"ar"|"en") {
  const data=details as {messageKey?:string;value?:string;field?:string;limit?:string;horse?:string;amount?:string;date?:string}|null;
  if (!data?.messageKey) return;
  if (Object.hasOwn(twoValue,data.messageKey)) {
    const [,arabic,english]=twoValue[data.messageKey as keyof typeof twoValue];
    const template=language==="en"?english:arabic;
    // إسطبلي (الجولة ٣٢، N-11): المبلغ بفاصل الآلاف كما يعرضه التطبيق («1,500.00»).
    if (!new RegExp("^" + AMOUNT_PATTERN + "$").test(data.amount ?? "")) return;
    if (template.includes("{horse}") && typeof data.horse !== "string") return;
    if (template.includes("{date}") && !/^\d{4}-\d{2}-\d{2}$/.test(data.date ?? "")) return;
    return template.replace("{horse}",()=>data.horse ?? "").replace("{amount}",()=>data.amount!).replace("{date}",()=>data.date ?? "");
  }
  if (data.messageKey === "samplePreparation" && typeof data.value === "string") {
    if (language === "ar") return "تعذر تجهيز البيانات التجريبية: " + data.value;
    return "Unable to prepare sample data. " + (serverMessage(serverMessageKey(data.value), "en") ?? "Try again.");
  }
  const fixed=serverMessage(data.messageKey,language);
  if (fixed) return fixed;
  if (Object.hasOwn(fieldFormats,data.messageKey) && typeof data.field==="string" && Object.hasOwn(fieldNames,data.field)) {
    const template=fieldFormats[data.messageKey as keyof typeof fieldFormats][language==="en"?1:0];
    if (template.includes("{limit}") && !/^\d+$/.test(data.limit ?? "")) return;
    return template.replace("{field}",language==="en"?fieldNames[data.field]:data.field).replace("{limit}",data.limit ?? "");
  }
  if (!Object.hasOwn(parameterized,data.messageKey) || typeof data.value !== "string") return;
  const [arStart,arEnd,enStart,enEnd]=parameterized[data.messageKey as keyof typeof parameterized];
  return language==="en" ? enStart+data.value+enEnd : arStart+data.value+arEnd;
}
