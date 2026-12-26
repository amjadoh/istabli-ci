# أوامر الخادم وحساب مالك الخيل

المصدر `functions/src/owner-guard.ts` (T-153، D-021 حكم 26 ديسمبر، 9). كل أمر جديد يتصنّف هناك وينكتب هنا، والاختبار `tests/owner-guard.test.ts` يطيح لو نقص واحد، أو لو شاشة أرسلت أمرًا بلا رقمه.

**كيف يشتغل:** الخيل له رقم ملكية (`ownershipVersion`) يزيد مع كل نقل، ولو رجع لنفس المالك. النموذج يثبّته لحظة ما ينفتح ويرسله (`ownership`)، والخادم يقارنه داخل معاملة الحفظ. تغيّر؟ ينرفض: «انتقل الخيل إلى مالك آخر بعد فتح هذه الشاشة. راجع صاحب المبلغ قبل الحفظ.» ويتمسح السبب المكتوب. ونموذج المصروف وتسجيل الخدمة يبقى مكتوبهم (D-148): أول ضغطة بعد البيع تنرفض برسالتها، وبعدها يراجع ويحفظ. طلب بلا رقم كأنه صفر، ومصروف على عدة خيل ينرفض كله. الصرف والمواعيد التلقائية من السيرفر مو أوامر، فما تدخل هنا.

## يلمس مبلغ مالك (22)
الملف والسطر وقت الكتابة (26 ديسمبر)؛ لو تغيّر دوّر باسم الأمر.

| الأمر | الملف والسطر | وش يسوي | كان يتحقق؟ | يتحقق الحين |
|---|---|---|---|---|
| `expense.save` | domain.ts:1702 | مصروف على المالك، أو دفعه مباشرة | لا | **رقم الملكية** |
| `expense.delete` | domain.ts:1906 | يشيل مصروفًا عن مالك | لا | **رقم الملكية** |
| `service.record` | service-commands.ts:660 | خدمة بالمرة على المالك | لا | **رقم الملكية** |
| `service.record.cancel` | service-commands.ts:694 | يشيل مبلغها، وسبب مكتوب | لا | **رقم الملكية** |
| `service.performance` | service-commands.ts:642 | تأكيد موعد أو تصحيح عدده أو «لم تتم» | نسخة الموعد فقط | **رقم الملكية** |
| `service.add.review` | service-commands.ts:395 | الموافقة تضع سعر الخدمة (الرفض لا يلزمه) | صاحب الطلب = المالك، ويمر لو باع ورجع | **رقم الملكية** |
| `service.add.respond` | service-commands.ts:396 | قبول العرض يضع سعره (الرفض لا يلزمه) | صاحب الطلب = المالك، ويمر لو باع ورجع | **رقم الملكية** |
| `booking.create` | service-commands.ts:723 | حجز لخيل مالك برسوم | لا | **رقم الملكية** |
| `booking.attendance` | service-commands.ts:879 | رسوم الجلسة أو عدم الحضور | لا | **رقم الملكية** |
| `booking.fee.waive` | service-commands.ts:898 | إلغاء الرسوم أو الحضور، وسبب مكتوب | نسخة الحجز وصاحب مبلغه (تبقى) | **رقم الملكية** |
| `booking.cancel` | service-commands.ts:822 | إلغاء حجزه، وسبب مكتوب. من الإدارة والموظف؛ ومن صاحبه ووكيله: الخادم يتحقق أن الحجز له | لا | **رقم الملكية** |
| `income.pay` | domain.ts:2097 | دفعة المالك | بصمة الكشف (تبقى)، وكانت تُؤخذ وقت الضغط | **رقم الملكية** |
| `income.correct` | domain.ts:2096 | تصحيحها | بصمة الكشف (تبقى) | **رقم الملكية** |
| `income.void` | domain.ts:2075 | إلغاؤها | بصمة الكشف (تبقى) | **رقم الملكية** |
| `horse.services.save` | service-commands.ts:528 | أسعار الخدمات الشهرية وبالمرة | لا | **رقم الملكية** |
| `horse.service.pause` | service-commands.ts:606 | خصم أيام الإيقاف | لا | **رقم الملكية** |
| `horse.service.resume` | service-commands.ts:625 | يرجّع رسوم الأيام | لا | **رقم الملكية** |
| `horse.checkout` | domain.ts:1243 | رسوم شهر الخروج ومقدّمته | لا | **رقم الملكية** |
| `horse.restore` | domain.ts:1292 | رسوم ما بعد الرجوع | لا | **رقم الملكية** |
| `horse.save` | domain.ts:928 | الرسوم والمالك | بصمة النموذج، وتمر لو باع ورجع | **بصمة النموذج** وفيها رقم الملكية |
| `booking.review` | service-commands.ts:804 | تأكيد طلب حجز برسوم | صاحب الطلب = المالك | **الطلب يُغلق** عند النقل، فلا يُقبل ولو رجع الخيل |
| `timing.change.review` | timing-change.ts:111 | موعد الدفع، بلا تغيير مبلغ | صاحب الطلب = المالك | **الطلب يُغلق** عند النقل، فلا يُقبل ولو رجع الخيل |

## ما يغيّر مبلغًا على مالك بعينه (34)
| الأمر | الملف والسطر | ليش | |
|---|---|---|---|
| `booking.move` | service-commands.ts:841 | موعد الحجز نفسه، بلا مبلغ | لا يلزم |
| `service.add.request` | service-commands.ts:376 | طلب لا يُحتسب قبل الموافقة | لا يلزم |
| `timing.change.request` | timing-change.ts:82 | طلب بلا مبلغ | لا يلزم |
| `timing.change.cancel` | timing-change.ts:103 | صاحب الطلب يسحبه | لا يلزم |
| `request.accept` | domain.ts:852 | ينشئ خيلًا جديدًا | لا يلزم |
| `request.create` | domain.ts:752 | طلب إيواء | لا يلزم |
| `request.review` | domain.ts:795 | طلب إيواء | لا يلزم |
| `request.withdraw` | domain.ts:840 | طلب إيواء | لا يلزم |
| `horse.photo` | domain.ts:1316 | صورة | لا يلزم |
| `owner.save` | domain.ts:742 | الاسم والجوال | لا يلزم |
| `profile.save` | domain.ts:2293 | الاسم والجوال | لا يلزم |
| `settings.save` | domain.ts:2301 | بيانات الإسطبل | لا يلزم |
| `service.save` | service-commands.ts:449 | سعر الخدمة في الدليل لكل الخيل، وإيقافها يلغي حجوزاتها بلا رسوم ولا سبب | لا يلزم |
| `stable.setup` | domain.ts:672 | بداية الحسابات للإسطبل كله | لا يلزم |
| `finance.setup` | domain.ts:651 | بداية الحسابات للإسطبل كله | لا يلزم |
| `finance.rollover` | domain.ts:739 | إقفال الشهر | لا يلزم |
| `finance.snapshot` | domain.ts:2047 | تقرير | لا يلزم |
| `finance.reopen` | domain.ts:2012 | فتح شهر | لا يلزم |
| `finance.reclose` | domain.ts:2023 | إقفال شهر | لا يلزم |
| `income.collect` | domain.ts:2284 | متوقف، يُرفض دائمًا | لا يلزم |
| `expense.pay` | domain.ts:1933 | سداد الإسطبل لمورّد | لا يلزم |
| `expense.payment.void` | domain.ts:1993 | سداد الإسطبل لمورّد | لا يلزم |
| `expense.start` | domain.ts:706 | مصروف متكرر على الإسطبل | لا يلزم |
| `expense.salary.settle-history` | domain.ts:719 | رواتب | لا يلزم |
| `visitor.payment` | service-commands.ts:931 | حساب زائر | لا يلزم |
| `visitor.payment.void` | service-commands.ts:950 | حساب زائر | لا يلزم |
| `meal.save` | domain.ts:1329 | مخزون | لا يلزم |
| `meal.delete` | domain.ts:1617 | مخزون | لا يلزم |
| `stock.move` | domain.ts:1632 | مخزون | لا يلزم |
| `stock.purchase` | domain.ts:1388 | مخزون | لا يلزم |
| `stock.purchase.correct` | domain.ts:1496 | مخزون | لا يلزم |
| `stock.reconcile` | domain.ts:1561 | مخزون | لا يلزم |
| `stock.value` | domain.ts:1669 | مخزون | لا يلزم |
| `feeding.skip` | domain.ts:1601 | مخزون | لا يلزم |
