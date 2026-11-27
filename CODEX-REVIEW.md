# مراجعة إطلاق إسطبلي — 27 نوفمبر 2026

**أقوى اعتراض على C2** أن المدير كان يستطيع إلغاء حجز لم يره. كان الحفظ يرسل تأكيدًا عامًا، وكان اختبار الخادم يمنحه التأكيد نفسه. أمكن استبدال حجز بآخر بين المراجعة والحفظ، مع بقاء العدد نفسه. صار الخادم يقارن الحجوزات داخل المعاملة بالمجموعة التي عُرضت على المدير. أوصي بتجربة هذا المسار على المحاكي ثم الهاتف قبل اعتماد نسخة الإطلاق.

الأساس هو الفرق `c6a5697` كما في `6a74cab`. فرع العمل `agent/codex-review-work`. النموذج المعلن في الجلسة Codex المبني على GPT-6. لم تتوفر تسمية النسخة الفرعية أو قيمة مستوى التفكير الفعلي. جميع بيانات الاختبارات الجديدة مصطنعة.

## النتائج

| # | النوع | الحالة | المتوقع | ما حدث | الدليل (ملف واختبار وحفظة) | المطلوب من Claude |
|---|---|---|---|---|---|---|
| 1 | عيب مثبت | أُصلح محليًا | يرى المدير عدد الحجوزات والتفاصيل، ويؤكد المجموعة المعروضة | الحفظ كان يلغي حجزًا أُضيف بعد المعاينة أو حلّ محل حجز آخر. أصبحت المراجعة خطوة مستقلة، وتُرفض القائمة القديمة | `tests/bookings-istabli.test.ts`، اختبار `stop requires`، و`tests/booking-stop.test.ts`، `the stop review`، حفظة `869a9a4` | افتح المدير والزائر في جلستين على المحاكي، وأدخل حجزًا بين المراجعة والتأكيد، وافحص رسالة الرفض والعداد |
| 2 | احتمال | فُحص حدّ الوقت وأثره على حساب الخيل | الموعد الذي بدأ يبقى للحضور. يُلغى القادم بلا تحميل حساب الخيل | عند البداية تمامًا رُفضت موافقة شملت الموعد الذي بدأ. بعد المراجعة بقيت سعته واحدة وصارت سعة الموعد التالي المشغولة صفرًا. بقي حساب الخيل والدخل كما كانا، ثم سُجّل 100 للحضور الفعلي فقط | `tests/bookings-istabli.test.ts`، `stop at the exact start`، `869a9a4` | الوقت المختبر هو وقت تطبيق الأمر داخل محاولة المعاملة. إن كان المطلوب وقت التثبيت النهائي نفسه، فالفاصل بينهما يحتاج قرارًا وتجربة |
| 3 | احتمال | فُحص الترتيبان والإعادة | إن سبق الحجز يراجع المدير المجموعة الجديدة، وإن سبق الإيقاف يُرفض الحجز. إعادة طلب ناجح لا تمس حجزًا أحدث | تحقق الترتيبان بالدالة الفعلية. أُعيد طلب الإيقاف نفسه بعد فتح الخدمة وإضافة حجز جديد، فبقي الحجز وعداد مكانه. يقرأ `operate` إيصال الطلب في المعاملة | `tests/bookings-istabli.test.ts`، `stop requires` و`retry of a committed stop`، `869a9a4` و`40572bd` | اختبر سباق Firestore وانقطاع الرد. سباق `scripts/e2e-scenarios.ts` السابق بين تعديل السعر والحجز؛ خطوة الإيقاف فيه تسلسلية |
| 4 | نقد للخطة | عولج الظهور داخل الإسطبل | يعرف العميل أن موعده أُلغي وسببه | سابقًا كان السبب ظاهرًا عند فتح «حجوزاتي». أُضيف تنبيه بالمواعيد القادمة عند فتح الإسطبل للزائر والمالك. يحتفظ السجل بالسبب. ينبّه نموذج المدير إلى التواصل المباشر مع أصحاب الحجوزات اليدوية | `src/App.tsx` و`src/booking-stop.tsx`، `tests/booking-stop.test.ts`، `the in-app cancellation notice`، `869a9a4` | احسم مع أمجد ما إذا كان التنبيه عند فتح الإسطبل يكفي. الزائر المسجل يدويًا قد لا يملك حسابًا مرتبطًا؛ لا يوجد إيصال قراءة أو دليل وصول والجوال مغلق |
| 5 | عيب مثبت | أُصلح محليًا | يحتاج تغير السعر إلى موافقة جديدة | كانت الشاشة تطابق نص السياسة وحده. ارتفاع السعر من 150 إلى 175 مع بقاء النص كان يسمح ببناء الطلب بسعر 175. أصبح مصدر السعر المرسل هو العرض الموافق عليه وتُبطل الموافقة عند تغيّره | `src/services-ui.tsx` و`src/booking-quote.ts`، `tests/bookings-istabli.test.ts`، `a live price refresh`، `9276802` | غيّر السعر والشاشة مفتوحة بعد التأشير على الموافقة، ثم طابق الرقم في الشاشة مع الوثيقة |
| 6 | عيب مثبت | أُصلح محليًا | مهلة تعديل الحجز المجاني ظاهرة ومشمولة في الموافقة | تغيير المهلة من 12 إلى 24 ساعة كان يقبل النص القديم ويحفظ الجديدة. صارت الشاشة والمعاينة والأمر تستخدم السياسة نفسها. سُمح بالتعديل عند 24 ساعة تمامًا ورُفض بعدها بميلي ثانية، وبقي الإلغاء بلا رسوم | `functions/src/services.ts`، `tests/bookings-istabli.test.ts`، `a changed free booking move deadline`، `9276802` | حدّد هل قرار المهلة يخص كل خدمة أم إعدادًا واحدًا للإسطبل |
| 7 | احتمال | السلوك المالي سليم في الحالة المختبرة | يعيد إبطال السند الدين ومنع الحجز مرة واحدة | بعد رسم 75 ثم سداد 75، أعاد الإبطال المستحق إلى 75 والمدفوع إلى صفر. رُفض حجز جديد، ورُفض الإبطال من الموظف. إعادة الطلب نفسه لم تكرر الأثر | `tests/bookings-istabli.test.ts`، `voiding a visitor fee receipt`، `9276802` | افحص تحديث شاشة الزائر المفتوحة أثناء إبطال السند وبعد استعادة الاتصال |
| 8 | نقد للخطة | C3 مثبتة جزئيًا | تحدد الخطة نطاق الإعداد وأثره | يقبل الخادم 0–168 ساعة لكل خدمة. تعرض الشاشة 2 و6 و12 و24 و48 فقط. يمنع حد المهلة تعديل المؤكد ذاتيًا؛ المعلّق قابل للتعديل حتى البداية. قد يُتاح الإلغاء المتأخر برسوم | `FREE_HOURS_OPTIONS` في `functions/src/services.ts`، مسارا `booking.move` و`booking.cancel`، واختبارات `tests/services.test.ts` و`tests/bookings-istabli.test.ts` عند `9276802` | احسم هل المطلوب منع الإلغاء أو تسعيره، وهل الخيارات الخمسة كافية |
| 9 | نقد للخطة | C4 يغطي التصفح حتى الدخول | دليل جوال من الدخول إلى الحجز المحفوظ وإدارته | سجل التسليم يثبت ما رآه صاحبه حتى عرض تسجيل الدخول والرجوع. أداة الهاتف المشار إليها خارج الفرع. في المستودع رحلة متصفح على المحاكي تشمل الانضمام والحجز والتعديل والإلغاء والسداد | `HANDOFF.md` عند `6a74cab`، وخطوات `visitor: joins` و`visitor: books a visit` و`visitor: the unpaid fee blocks` في `scripts/ui-e2e.mjs` | اربط أثر تشغيل أندرويد بالإصدار والحفظة، من الدخول حتى إعادة فتح الحجز بعد تغيير حالته |

**بقية الخطة.** تفسير أيقونة القلم في C1 معقول بحسب الفحص المسجل، ولم يُعد فحص الجهاز هنا. حد ثلاثة إسطبلات قرار مبرمج ومختبر؛ تغييره يحتاج قرار منتج. نسخة debug والتوقيع وPlay Protect والبصمة ووصول البريد وتعطل CI ملاحظات سابقة. تجربة 50 إسطبلًا توقفت بحسب التسليم قبل اكتمال دور المشرف. يُطلب أثر التشغيل المكتمل وعدد العمليات الفعلية، وربط حزمة APK المراد اعتمادها بحفظتها وتوقيعها.

## جرد الخادم

استخرجت 42 مفتاحًا من `functions/src/operate-needs.ts` بما فيها المفاتيح المضافة بعد تعريف الكائن. «عزل» في كل صف يعني `scripts/isolation-server-check.cjs`. يطابق الفحص قائمة حمولاته مع مفاتيح الخادم ثم يستدعي كل أمر على إسطبل آخر وداخل الإسطبل بمعرّفات أجنبية. فحص الرفض لا يثبت وحده نجاح المسار المالي أو صحة رصيده. يُسمّي الجدول اختبار منطق محددًا ومثالًا إضافيًا من فحوص المحاكي عند وجوده. قد يتجاوز `scripts/trial/coverage.ts` خطوةً إذا غابت بياناتها.

| أمر operate | اختبار منطق مباشر أو حالة من سلوكه | ملف محاكي موجود |
|---|---|---|
| `owner.save` | `tests/owners.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `request.accept` | `tests/owners.test.ts` | عزل، `scripts/layers-server-check.cjs` |
| `horse.save` | `tests/accounts.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `horse.checkout` | `tests/accounts.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `horse.restore` | `tests/periods.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `meal.save` | `tests/feed-pricing.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `meal.delete` | `tests/domain.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `stock.move` | `tests/feed-pricing.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `stock.purchase` | `tests/purchases.test.ts` | عزل، `scripts/feed-batches-backend-check.cjs` |
| `stock.purchase.correct` | `tests/purchase-corrections.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `stock.reconcile` | `tests/feeding-stock.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `stock.value` | `tests/feed-batch-integration.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `feeding.skip` | `tests/feeding-stock.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `expense.save` | `tests/finance.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `expense.delete` | `tests/finance.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `expense.pay` | `tests/finance.test.ts` | عزل |
| `expense.payment.void` | `tests/finance.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `finance.snapshot` | `tests/finance.test.ts` | عزل |
| `income.collect` | `tests/finance.test.ts` | عزل |
| `income.pay` | `tests/accounts.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `income.correct` | `tests/receipt-changes.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `income.void` | `tests/receipt-changes.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `profile.save` | `tests/layers.test.ts` | عزل |
| `settings.save` | `tests/layers.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `request.create` | `tests/owners.test.ts` | عزل، `scripts/layers-server-check.cjs` |
| `request.review` | `tests/owners.test.ts` | عزل، `scripts/layers-server-check.cjs` |
| `service.save` | `tests/bookings-istabli.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `horse.services.save` | `tests/services.test.ts` | عزل |
| `service.record` | `tests/services.test.ts` | عزل |
| `service.record.cancel` | `tests/services.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `booking.create` | `tests/bookings-istabli.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `booking.review` | `tests/bookings-istabli.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `booking.cancel` | `tests/bookings-istabli.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `booking.move` | `tests/bookings-istabli.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `booking.attendance` | `tests/services.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `visitor.payment` | `tests/services.test.ts` | عزل، `scripts/e2e-scenarios.ts` |
| `visitor.payment.void` | `tests/bookings-istabli.test.ts` | عزل، `scripts/trial/coverage.ts` |
| `finance.setup` | `tests/accounting-boundary.test.ts` | عزل |
| `finance.freeze-history` | `tests/accounting-boundary.test.ts` | عزل |
| `expense.start` | `tests/review-fixes.test.ts` | عزل |
| `expense.salary.settle-history` | `tests/accounting-boundary.test.ts` | عزل |
| `finance.rollover` | `tests/periods.test.ts` | عزل |

تصدّر functions/src/index.ts عشرين مدخلًا تشمل operate ووظيفة HTTP ومهمتين مجدولتين ومشغّل Firestore.

| المدخل | العمليات أو الأثر | ملف المحاكي | دليل المنطق |
|---|---|---|---|
| `createStable` | إنشاء الإسطبل، التكرار، الحد، العضوية والشعار | scripts/isolation-server-check.cjs، scripts/layers-server-check.cjs | tests/layers.test.ts (قواعد ومدخلات) |
| `ensureProfile` | استعادة العضوية وفحص الحساب | scripts/isolation-server-check.cjs، scripts/e2e-scenarios.ts | tests/access.test.ts (التحقق المشترك) |
| `operate` | القراءة والمعاملة وإيصال الطلب وتغييرات العضوية التابعة للأمر | scripts/isolation-server-check.cjs، scripts/e2e-scenarios.ts | الجدول السابق |
| `manageMember` | create في المحاكي، update، disable، enable، delete، leave | scripts/isolation-server-check.cjs، scripts/layers-server-check.cjs، scripts/abuse-server-check.cjs | tests/owners.test.ts وtests/access.test.ts (منطق الربط والوصول) |
| `stableImage` | استبدال وحذف الشعار أو الغلاف | scripts/layers-server-check.cjs، scripts/link-preview-check.cjs | tests/layers.test.ts (قواعد الصور) |
| `stableInvites` | create، list، revoke | scripts/layers-server-check.cjs | tests/layers.test.ts (قواعد الدعوة) |
| `invitePreview` | معاينة الدعوة العامة | scripts/layers-server-check.cjs | tests/layers.test.ts (قواعد الدعوة) |
| `inviteAccept` | قبول الدعوة والعضوية والارتباط | scripts/layers-server-check.cjs، scripts/email-password-e2e.mjs | tests/layers.test.ts (قواعد الدعوة) |
| `stablePage` | get، save، submit، withdraw، withdrawContact | scripts/layers-server-check.cjs | tests/layers.test.ts (الإسقاط العام) |
| `joinAsVisitor` | الانضمام من الصفحة العامة | scripts/layers-server-check.cjs، scripts/email-password-e2e.mjs | اختبار المدخل الفعلي في المحاكي |
| `platformAdmin` | whoami، overview، inbox، markRead، stables، reviews، review، decide، hide، suspend، restore، badges، reports، resolveReport، about (قراءة وكتابة) | scripts/layers-server-check.cjs | tests/layers.test.ts (منطق مساعد) |
| `reportProblem` | إنشاء البلاغ ورقم المتابعة وحد الاستخدام | scripts/layers-server-check.cjs | اختبار المدخل الفعلي في المحاكي |
| `stablePreview` | HTTP، مسار الصفحة العامة وصورتي logo وcover | scripts/link-preview-check.cjs | tests/link-preview.test.ts |
| `sampleData` | status، fill، clear مع حماية ما عُدّل | scripts/isolation-server-check.cjs، scripts/abuse-server-check.cjs | اختبار المدخل الفعلي في المحاكي |
| `stableTerms` | save وacceptances، والموافقة ضمن عمليتي الحجز وطلب الإيواء | scripts/terms-server-check.cjs | اختبار المدخل الفعلي في المحاكي |
| `appFeedback` | create، upload، submit، status، download | scripts/feedback-backend-check.cjs، scripts/isolation-server-check.cjs | tests/feedback-policy.test.ts |
| `sendManagementMessage` | إرسال الرسالة إلى الأعضاء المختارين | scripts/isolation-server-check.cjs | tests/management-message.test.ts |
| `synchronizeFeeding` | مهمة التغذية المجدولة لكل إسطبل | scripts/isolation-server-check.cjs، scripts/feed-batches-backend-check.cjs | tests/feeding-stock.test.ts |
| `remindCollections` | مهمة تنبيهات الاستحقاق | scripts/isolation-server-check.cjs | tests/alerts.test.ts |
| `inventoryAlert` | مشغّل كتابة صنف المخزون | scripts/isolation-server-check.cjs | tests/alerts.test.ts |

## جرد الشاشات بحسب الصفة

مسارات العنوان في `src/layer-links.ts` وتبويبات الإسطبل وقائمة الحساب في `src/App.tsx`. في `scripts/ui-e2e.mjs` يفتح `sweep` أزرار التنقل وقائمة الحساب لكل من المدير والموظف والمالك والزائر. تغطي خطوات لاحقة نتائج أعمال محددة. قد يجتاز زر جديد فحص الفتح من دون توقع خاص بمحتواه.

| الصفة | الشاشات الرئيسية والمسارات التابعة | المصدر وأمثلة من فحوص المسار |
|---|---|---|
| بلا حساب | الترحيب، تسجيل الدخول وإنشاء حساب وتأكيد البريد واستعادته، دليل الإسطبلات والبحث `/stables`، الصفحة العامة `/s/:id`، معاينة الدعوة `/i/:token`، وعن التطبيق `/about` | `src/landing.tsx`، `src/sign-in-ui.tsx`، `src/layers-ui.tsx`، `scripts/layers-ui-check.cjs`، `scripts/sign-in-ui-check.cjs`، `scripts/email-password-e2e.mjs` |
| حساب مسجّل قبل اختيار الإسطبل | بوابة إنشاء الإسطبل واختياره وتبديله، استكمال الدعوة أو الانضمام من صفحة منشورة، واستعادة الجلسة | `src/stable-gate.tsx`، `src/session-renew-ui.tsx`، `scripts/ui-e2e.mjs`، `tests/session-renewal.test.ts` |
| مدير | الرئيسية والتقارير، الخيل وملفاتها وخدماتها، المخزون والتغذية، التحصيل والسندات، المصروفات، الملاك، طلبات التسجيل، فهرس الخدمات وتحريرها، الحجوزات والحجز الجديد وحسابات الزوار، الأعضاء والدعوات، إعدادات الإسطبل وشعاره وشروطه وصفحته العامة، وبلاغات التطبيق | `src/App.tsx`، `src/finance-ui.tsx`، `src/monthly-dashboard.tsx`، `src/inventory-dashboard.tsx`، `src/services-ui.tsx`، `src/stable-admin-ui.tsx`، `src/terms-ui.tsx`، `src/feedback.tsx`. فحوص `scripts/ui-e2e.mjs`، `scripts/services-ui-check.cjs`، `scripts/receipt-check.cjs`، `scripts/feedback-status-check.cjs` |
| المدير الأساسي | شاشات المدير وأعمال العضوية الأساسية، ومنها تهيئة الحسابات، متابعة بلاغات التطبيق، رسائل الإدارة، تعبئة بيانات التجربة ومسحها | `src/App.tsx`، `src/notifications.tsx`، `src/stable-admin-ui.tsx`، `scripts/ui-e2e.mjs`، `scripts/isolation-server-check.cjs`، `tests/accounting-boundary.test.ts` |
| موظف | الرئيسية وتقارير التشغيل، الخيل والملاك والطلبات، المخزون، التحصيل والمصروفات، فهرس الخدمات، تأكيد الحجوزات وتغييرها وتسجيل الحضور، الحجز بالنيابة وتسجيل دفعة زائر | `src/App.tsx` و`src/services-ui.tsx`، خطوات `staff` و`staff-2` في `scripts/ui-e2e.mjs` وفحص العزل. لم يتغير وصول الموظف |
| مالك خيل | الرئيسية، خيلي وملف الخيل وحسابه، طلباتي، التحصيل، الخدمات والحجز ← حجز موعد / حجوزاتي، وحساب الزيارات السابقة بعد الترقية | `src/App.tsx` و`src/services-ui.tsx`، `tests/promoted-visitor.test.ts`، `scripts/ui-e2e.mjs`، `tests/booking-stop.test.ts` |
| زائر | الخدمات والحجز، حجوزاتي وتغيير الموعد وإلغاؤه، طلباتي للإيواء، حسابي ومبلغ الزيارات والرسوم، الدخول من صفحة الإسطبل | `src/layers-ui.tsx`، `src/App.tsx`، `src/services-ui.tsx`، `scripts/ui-e2e.mjs`، `scripts/services-ui-check.cjs`، `tests/booking-stop.test.ts` |
| مشاهد (عضو جديد) | الرئيسية والطلبات والتحصيل وحسابي، ومدخل الخدمات من القائمة. تتبع بياناته عضويته في الإسطبل المختار | `src/App.tsx` و`src/service.ts`، `tests/access.test.ts`، `tests/layers.test.ts`. لم أجد جلسة متصفح كاملة بصفة viewer في `scripts/ui-e2e.mjs` |
| مشتركة بعد الدخول بحسب العضوية | الإشعارات وسجل العمليات والحساب والإعدادات، تبديل الإسطبل، المساعدة والجولة وما الجديد وتجديد الجلسة والإبلاغ عن مشكلة | `src/App.tsx`، `src/account-ui.tsx`، `src/notifications.tsx`، `src/help.tsx`، `src/tour.tsx`، `src/session-renew-ui.tsx`، `scripts/help-check.cjs`، `scripts/tour-check.cjs`، `scripts/ui-e2e.mjs` |
| مشرف المنصة | `/platform`، الوارد، الإسطبلات، مراجعة الصفحات، التعليق والاستعادة والشارات، البلاغات والشفافية. معاينة المستخدم داخل إسطبله تخضع لشروط منفصلة | `src/platform-ui.tsx`، `src/user-preview.tsx`، `scripts/layers-server-check.cjs`، `scripts/ui-e2e.mjs`، `tests/user-preview.test.ts` |

## الفجوات بترتيب أثرها

1. **السعر المقبول بعد تحديث الشاشة.** اختبار رفض السعر القديم في الخادم لم يغطِ إرسال سعر جديد بموافقة قديمة. فشل نموذج شرط الشاشة السابق، ثم نجح اختبار الحجز بالسعر المعتمد في `9276802`. يبقى توقيت وصول التحديث لمربع الموافقة على الهاتف.
2. **مجموعة الحجوزات التي وافق عليها المدير.** فحوص C2 القديمة غطّت التأكيد العام والعداد. أُضيف اختبار تغير المجموعة والحد الزمني وفحص نص المعاينة والتنبيه في `869a9a4`، ثم الإعادة بعد فتح الخدمة وحجز موعد جديد في `40572bd`. يبقى سباق Firestore وفقدان الرد على الجهاز.
3. **أثر إبطال سند زائر.** المسار العشوائي في `tests/sim/engine.ts` وخطوة `scripts/trial/coverage.ts` لا يفرضان سندًا موجودًا ثم يتحققان من الرصيد ومنع الحجز لهذا المثال. أُضيف في `9276802` اختبار يستدعي الأوامر الفعلية ويطابق الأرقام ويتحقق من حدود الموظف والتكرار. نجح السلوك القائم.
4. **مهلة تعديل الحجز المجاني.** أُضيف اختبار الموافقة عند تغييرها وحد 24 ساعة وأُصلح النص المحفوظ والمعروض. نطاق إعداد الإسطبل المطلوب قرار مفتوح في الصف 8.
5. **إبلاغ مستخدم خارج التطبيق أو زائر يدوي بلا حساب مرتبط.** لا يوجد دليل قراءة أو استلام لهذه الرحلة. يغطي الاختبار عرض الإلغاء لمن يفتح إسطبله وله حق قراءة الحجز. تبقى حالة الحجز والسبب في السجل بعد انتهاء الموعد.
6. **إيقاف خدمة واحدة ذات عدد كبير من الحجوزات.** يحدّ `index.ts` القراءة إلى 4000 سجل للمجموعة بعد محاولة تضييق نافذة الحجوزات. الإيقاف يعدّل المواعيد المستهدفة وعداداتها معًا. لم أجد اختبارًا يثبت الحد الممكن لهذه العملية ومدى وضوح رسالة التعافي إذا تجاوزته. تجربة عدد كبير من الإسطبلات لا تقيس عدد المواعيد في معاملة واحدة.
7. **اكتمال الرحلات على حزمة أندرويد المرشحة.** لم أجد أثرًا في الفرع يثبت فتح الحزمة المحددة وانضمام الزائر ثم إتمام الحجز وإلغاءه بعد انقطاع، أو رحلة المشاهد كاملة أو سحب العضوية أثناء التنبيه. توجد فحوص خادم وقواعد ومتصفح لبعض هذه الحالات.

لكل أمر من الأوامر الـ42 فحص عزل، ولكل مدخل من المداخل العشرين ملف اختبار على المحاكي. الفجوات أعلاه تخص المسارات والنتائج. وجود اسم العملية في قائمة أو نجاح عرض شاشة لا يثبت اكتمال رحلة المستخدم.

## التحقق والتسليم

- قبل الإصلاح نجحت اختبارات الحجوزات الأصلية الـ15 وفشل الاختباران الجديدان على تأكيد الإيقاف. فشل اختبار المهلة المجانية على المنطق السابق، وفشل اختبار تغير السعر عند استعمال شرط المقارنة السابق المستخرج من الشاشة. نجح اختبار إبطال السند من أول تشغيل.
- على آخر نسخة اجتاز **444 اختبارًا** في 47 ملفًا بالتتابع، ونجح `tsc --noEmit` لإعداد المشروع الجذري و`git diff --check`. يدخل في العدد عرض مكوّنات React إلى HTML. اقتصر التشغيل على الاختبارات الخفيفة؛ لم يُشغّل المحاكي أو المتصفح أو ملفا المحاكاة العشوائية أو بناء APK أو أي إجراء على Firebase الحقيقي.
- استُخدم Node محليًا بإصدار 24.22.2 مع نسختي tsx وTypeScript المثبتتين في المشروع. احتاج tsx تهيئة خارج المستودع لاسم مجلد الذاكرة المؤقتة، بسبب فشل Windows في إرجاع معلومات مستخدم العملية. لم تظهر `istabli-demo` كخدمة Windows محلية، ولم تُفحص حالة خدمة السيرفر البعيد.
- رفضت البيئة الكتابة في نسخة العمل الأصلية. حُفظت التغييرات على نسخة محلية مؤقتة بنفس اسم الفرع ومن نفس الأساس. تعذّر اتصال Git بـGitHub على المنفذ 443، ورفضت أداة GitHub كتابة أول كائن لأن إعداد الموافقات يمنع الإذن. الفرع متاح في حزمة Git محلية. الرفع ونتيجة CI والتحقق على الجهاز معلّقة.
