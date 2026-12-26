#!/usr/bin/env python3
"""دفتر حسابات مستقل لإسطبل الاختبار (أكتوبر–ديسمبر 2026).

الأرقام هنا محسوبة من القرارات في docs/DECISIONS.md بس، مو من كود التطبيق.
كل المبالغ بالهللة (int). التقريب: نص هللة يطلع لفوق.

التشغيل:
  python3 tests/ledger/check.py            # يتحقق من الأرقام المكتوبة باليد ويطبع الجداول
  python3 tests/ledger/check.py --quiet    # التحقق بس

كل حكم لسا مفتوح (أو خيار يختاره مالك الإسطبل كل مرة وطلبنا نعرض الثاني) له مفتاح في BASE.
الأساسي = الخيار (أ). لكل مفتاح نعيد الحساب بالخيار (ب) ونطبع الأرقام اللي تغيّرت.

تحديث 21 ديسمبر (أمجد حسم أغلب الأحكام): المسار الأساسي يمشي على «الساري» في DECISIONS.md.
"""
from __future__ import annotations
import sys
from dataclasses import dataclass, field
from datetime import date, timedelta
from fractions import Fraction

D = date

def h(sar) -> int:
    """ريال إلى هللة."""
    return int(round(Fraction(str(sar)) * 100))

def rnd(fr: Fraction) -> int:
    """تقريب كسر هللة لأقرب هللة (النص لفوق)."""
    return int((fr * 2 + 1) // 2)

def prorate(monthly_h: int, days: int, month_days: int) -> int:
    return rnd(Fraction(monthly_h * days, month_days))

def fmt(x: int) -> str:
    s = "-" if x < 0 else ""
    x = abs(x)
    r, hh = divmod(x, 100)
    return f"{s}{r:,}.{hh:02d}" if hh else f"{s}{r:,}"

# ---------------------------------------------------------------- الإعدادات
BASE = dict(
    # مفتوح: D-003 حسم إن الدفعة المقدّمة سطر موجب، بس «تم السداد» يشمل الزائد ولا لا؟ ما انحسم (T-025، والقاموس «اللي دفعه الملاك»)
    D003="A",  # تم السداد = المطبّق على المستحقات (A) / كل المستلم ومعه الدفعة المقدّمة (B)
    # مفتوح داخل D-011: الشهر يتقفل لحاله في نهايته، بس مصروف بتاريخ شهر مقفل وين يروح؟
    D011="A",  # يروح الشهر الحالي والتقرير المقفل يبقى (A، مثل D-008) / مالك الإسطبل يعدّل الشهر المقفل ويدخل فيه (B)
    # مفتوح داخل D-017: «تكلفة ومعها استرداد بنفس المبلغ»، بس الاسترداد وين ينكتب؟
    D017="A",  # الاسترداد سطر في الإيرادات (A) / سطر بالسالب داخل التكاليف (B)
    # خيار مالك الإسطبل كل مرة (D-107)، والسيناريو اختار (أ)
    D107="A",  # الباقي يصير دفعة مقدّمة للمالك (A) / ما يرجع شي والشهر انحسب كامل (B)
    # خيار مالك الإسطبل كل مرة (D-021، T-091)، والسيناريو اختار (أ). في الاثنين: دفعات كل مالك تبقى له (ما يشوف دفعات غيره)،
    # والبند اللي سدده القديم كامل قبل النقل يبقى في كشفه مسدد (حكم ينتظر تأكيد أمجد: السؤال ق-T091-1 في TASKS).
    D021="A",  # المبلغ ينتقل للمالك الجديد (A) / يبقى على القديم والجديد يبدأ من صفر من يوم النقل (B)
)
# المفاتيح اللي انشالت 21 ديسمبر (انحسمت، والمسار الأساسي صار يمشي على الساري):
# D007 رصيد سابق برا الإيراد (D-007) · D010 الخصم للأيام اللي استفاد منها فعلاً، 320 (D-010)
# D012 الخدمة بالمرة طريقتها يختارها الإسطبل لكل خدمة، والسيناريو: السباحة «حسب الجدول» (D-012)
# D013 الخدمة الشهرية في شهر الدخول بالأيام لأن الإسطبل يحسب بالأيام (D-013)
# D020 رسم واحد ولا رسمين إعداد عند الإسطبل، والسيناريو: رسم واحد (D-020)
# (D021 رجع مفتاح فوق: خيار مالك الإسطبل كل مرة، ونعرض الخيار الثاني مثل D107)
# D024 الأيام قبل بداية الاحتساب مجانية (D-024) · D028 التغذية من يوم الحفظ (D-028)
# D047 الإخراج يلغي الحجز بلا رسوم (D-047)

OWNERS = {"O1": "فهد التجربة", "O2": "ناصر التجربة", "O3": "خالد التجربة"}
HORSES = {"H1": "نجمة", "H2": "برق", "H3": "ريح", "H4": "شهد", "H5": "غيمة", "H6": "صقر"}
INITIAL_OWNER = {"H1": "O1", "H2": "O1", "H3": "O2", "H4": "O2", "H5": "O3", "H6": "O3"}
OWNER_CHANGE = ("H4", "O3", D(2026, 12, 1))  # خيل، المالك الجديد، التاريخ

MONTHS = [(2026, 10), (2026, 11), (2026, 12)]
MDAYS = {(2026, 10): 31, (2026, 11): 30, (2026, 12): 31, (2026, 9): 30}

@dataclass
class Item:
    key: str
    horse: str
    label: str
    amount: int
    due: date
    period: tuple | None   # الشهر اللي يدخل إيراده (None = ما يدخل الإيراد)
    kind: str              # boarding / service / opening / ownerbilled / booking
    changes: tuple = ()    # ((تاريخ، المبلغ الجديد)، ...) لما يتغيّر البند بعد إنشائه
    gone: date | None = None  # تاريخ اختفاء البند (لم تتم، أو انلغى الحجز)

    def at(self, t: date) -> int:
        """مبلغ البند كما يكون آخر يوم t."""
        a = self.amount
        for d, new in self.changes:
            if d <= t:
                a = new
        return a

    def alive(self, t: date) -> bool:
        return self.gone is None or t < self.gone

    @property
    def final(self) -> int:
        return 0 if self.gone else self.at(date(2100, 1, 1))

@dataclass
class Payment:
    key: str
    horse: str
    day: date
    amount: int
    alloc: dict            # item key -> هللة
    note: str = ""

@dataclass
class Book:
    v: dict
    items: list = field(default_factory=list)
    pays: list = field(default_factory=list)
    pool_events: list = field(default_factory=list)  # (horse, day, هللة) دفعة مقدّمة من تخفيض بند مسدد
    revenue_extra: dict = field(default_factory=dict) # (y,m) -> {label: هللة}
    costs: dict = field(default_factory=dict)          # (y,m) -> {label: هللة}
    purchases: dict = field(default_factory=dict)      # (y,m) -> هللة
    horse_feed: dict = field(default_factory=dict)     # (horse,(y,m)) -> هللة
    horse_direct: dict = field(default_factory=dict)   # (horse,(y,m)) -> هللة
    horse_days: dict = field(default_factory=dict)     # (horse,(y,m)) -> أيام وجوده في الشهر
    recovery: dict = field(default_factory=dict)       # (y,m) -> استرداد مصروفات على المالك (D-017)

    def item(self, *a, **k):
        self.items.append(Item(*a, **k))

def build(v: dict) -> Book:
    b = Book(v)
    I = b.item
    BOARD, BREED, WALK, SWIM, GROOM, SWIM_BOOK = h(1500), h(2400), h(600), h(150), h(200), h(150)
    BOARD_DEC = h(1650)  # D-009: تغيير السعر من ديسمبر

    # ---- نجمة H1 (O1): من أكتوبر، رصيد سابق 2,000 (D-007: ما ينحسب إيراد أي شهر)
    I("H1-OB", "H1", "رصيد سابق حتى 30 سبتمبر 2026", h(2000), D(2026,10,1), None, "opening")
    for (y,m), price in [((2026,10),BOARD),((2026,11),BOARD),((2026,12),BOARD_DEC)]:
        I(f"H1-B-{m}", "H1", f"رسوم الإيواء {m}", price, D(y,m,1), (y,m), "boarding")
        I(f"H1-W-{m}", "H1", f"تمشية آلية {m}", WALK, D(y,m,1), (y,m), "service")
    # D-012: «جلسة سباحة» إعدادها «تنحسب حسب الجدول»، فالجلستين 12 و26 أكتوبر تنحسب بدون تأكيد
    I("H1-S-1012", "H1", "جلسة سباحة 12 أكتوبر", SWIM, D(2026,10,12), (2026,10), "service")
    I("H1-S-1026", "H1", "جلسة سباحة 26 أكتوبر", SWIM, D(2026,10,26), (2026,10), "service")
    I("H1-S-1109", "H1", "جلسة سباحة 9 نوفمبر (أكدها الموظف)", SWIM, D(2026,11,9), (2026,11), "service")
    # 23 نوفمبر: مجدولة، وعلّمها الموظف «لم تتم» يوم 23 = تختفي
    I("H1-S-1123", "H1", "جلسة سباحة 23 نوفمبر (لم تتم)", SWIM, D(2026,11,23), (2026,11), "service",
      gone=D(2026,11,23))

    # ---- برق H2 (O1): دخل 15 أكتوبر، انحفظ 16 أكتوبر، منذ تاريخ الدخول، بعدد الأيام
    oct_days = 17  # 15..31 أكتوبر (D-106: يوم الدخول ينحسب، وما خرج)
    I("H2-B-10", "H2", "رسوم الإيواء 10 (17 يوم من 31)", prorate(BREED, oct_days, 31), D(2026,10,16), (2026,10), "boarding")
    walk_oct = prorate(WALK, oct_days, 31)  # D-013: الإسطبل يحسب بالأيام، فالتمشية بالأيام
    I("H2-W-10", "H2", "تمشية آلية 10", walk_oct, D(2026,10,16), (2026,10), "service")
    for (y,m) in [(2026,11),(2026,12)]:
        I(f"H2-B-{m}", "H2", f"رسوم الإيواء {m}", BREED, D(y,m,1), (y,m), "boarding")
        I(f"H2-W-{m}", "H2", f"تمشية آلية {m}", WALK, D(y,m,1), (y,m), "service")

    # ---- ريح H3 (O2): دفع نوفمبر مقدّم 4 نوفمبر، وخرج 20 نوفمبر
    # D-106: يوم الخروج ما ينحسب = 1..19 نوفمبر = 19 يوم. D-107 (أ): الباقي يصير دفعة مقدّمة للمالك
    I("H3-B-10", "H3", "رسوم الإيواء 10", BOARD, D(2026,10,1), (2026,10), "boarding")
    I("H3-B-11", "H3", "رسوم الإيواء 11 (بعد الإخراج: 19 يوم من 30)", BOARD, D(2026,11,1), (2026,11), "boarding",
      changes=((D(2026,11,20), prorate(BOARD, 19, 30)),) if v["D107"] == "A" else ())
    # D-047: الإخراج يلغي الحجز بلا رسوم
    I("H3-K-1125", "H3", "حجز سباحة بموعد 25 نوفمبر", SWIM_BOOK, D(2026,11,25), (2026,11), "booking",
      gone=D(2026,11,20))

    # ---- شهد H4 (O2 ثم O3 من 1 ديسمبر)
    for (y,m), price in [((2026,10),BOARD),((2026,11),BOARD),((2026,12),BOARD_DEC)]:
        I(f"H4-B-{m}", "H4", f"رسوم الإيواء {m}", price, D(y,m,1), (y,m), "boarding")

    # ---- غيمة H5 (O3): إيواء وتشبيه + تمشية، إيقاف التمشية بخصم الأيام 6–30 نوفمبر، انتهى 20 نوفمبر
    for (y,m) in MONTHS:
        I(f"H5-B-{m}", "H5", f"رسوم الإيواء {m}", BREED, D(y,m,1), (y,m), "boarding")
    I("H5-W-10", "H5", "تمشية آلية 10", WALK, D(2026,10,1), (2026,10), "service")
    # الإيقاف 6 نوفمبر بخصم المدة المخططة 6..30 (25 يوم)، وانتهى بدري 20 نوفمبر.
    # D-010: يدفع الأيام اللي استفاد منها: 1..5 + 20..30 = 16 يوم = 320 (الخصم 14 يوم)
    ch = [(D(2026,11,6), WALK - prorate(WALK, 25, 30)),
          (D(2026,11,20), WALK - prorate(WALK, 14, 30))]
    I("H5-W-11", "H5", "تمشية آلية 11 (بعد خصم أيام الإيقاف)", WALK, D(2026,11,1), (2026,11), "service",
      changes=tuple(ch))
    I("H5-W-12", "H5", "تمشية آلية 12", WALK, D(2026,12,1), (2026,12), "service")

    # ---- صقر H6 (O3): دخل 10 سبتمبر، الاحتساب من أكتوبر (D-024: أيام سبتمبر مجانية)
    for (y,m), price in [((2026,10),BOARD),((2026,11),BOARD),((2026,12),BOARD_DEC)]:
        I(f"H6-B-{m}", "H6", f"رسوم الإيواء {m}", price, D(y,m,1), (y,m), "boarding")
    I("H6-VET", "H6", "مصروفات على المالك: فاتورة بيطري 20 أكتوبر", h(900), D(2026,10,20),
      None, "ownerbilled")
    I("H6-S-1028", "H6", "خدمات عن أشهر سابقة: جلسة سباحة 28 أكتوبر", SWIM, D(2026,11,10), (2026,11), "service")
    I("H6-G-1203", "H6", "حلاقة وتجميل 3 ديسمبر", GROOM, D(2026,12,3), (2026,12), "service")

    it = {x.key: x for x in b.items}
    def amt(k): return it[k].final if k in it else 0

    # ---------------------------------------------------- الدفعات (بعد التصحيح والإلغاء)
    P = lambda *a: b.pays.append(Payment(*a))
    P("P01", "H1", D(2026,10,5), h(2100), {"H1-B-10": h(1500), "H1-W-10": h(600)}, "نقد")
    P("P02", "H1", D(2026,10,20), h(1000), {"H1-OB": h(1000)}, "تحويل، سجلها الموظف")
    P("P03", "H2", D(2026,11,3), h(6000), {k: amt(k) for k in ["H2-B-10","H2-W-10","H2-B-11","H2-W-11"]}, "تحويل، دفعة زائدة")
    P("P04", "H1", D(2026,11,4), h(2100), {"H1-B-11": h(1500), "H1-W-11": h(600)}, "نقد")
    P("P05", "H1", D(2026,12,7), h(1000), {"H1-OB": h(1000)}, "نقد")
    P("P06", "H4", D(2026,10,6), h(1500), {"H4-B-10": h(1500)}, "انسجلت 1,050 وتصححت 7 أكتوبر إلى 1,500")
    P("P07", "H3", D(2026,10,8), h(1500), {"H3-B-10": h(1500)}, "نقد (نسختها المكررة P07x انلغت 9 أكتوبر)")
    P("P08", "H4", D(2026,11,18), h("750.50"), {"H4-B-11": h("750.50")}, "سداد جزئي بالهللة")
    P("P09", "H3", D(2026,11,4), h(1500), {"H3-B-11": h(1500)}, "نقد، دفع نوفمبر كامل قبل الإخراج (D-107)")
    P("P10", "H5", D(2026,10,10), h(1000), {"H5-B-10": h(1000)}, "سداد جزئي")
    P("P11", "H5", D(2026,10,25), h(2000), {"H5-B-10": h(1400), "H5-W-10": h(600)}, "سداد جزئي")
    P("P12", "H6", D(2026,10,12), h(1500), {"H6-B-10": h(1500)}, "نقد")
    P("P13", "H5", D(2026,11,3), h(3000), {"H5-B-11": h(2400), "H5-W-11": h(600)}, "قبل الإيقاف")
    P("P14", "H6", D(2026,11,5), h(2400), {"H6-VET": h(900), "H6-B-11": h(1500)}, "تحويل")
    P("P15", "H6", D(2026,12,3), h(2000), {"H6-S-1028": h(150), "H6-B-12": h(1650), "H6-G-1203": h(200)}, "نقد")
    P("P16", "H4", D(2026,12,10), h(1650), {"H4-B-12": h(1650)}, "دفعها خالد بعد نقل الملكية")
    # P17: خالد يدفع المتبقي على غيمة لديسمبر كما يطلع في الكشف (بعد خصم الدفعة المقدّمة)
    h5_adv = h(600) - amt("H5-W-11")  # الدفعة المقدّمة اللي تطلع بعد الإيقاف
    h5_dec_left = amt("H5-B-12") + amt("H5-W-12") - h5_adv
    P("P17", "H5", D(2026,12,15), h5_dec_left, {"H5-B-12": None, "H5-W-12": None}, "يدفع اللي يطلع له")
    # الدفعة المقدّمة على غيمة تطلع لحالها: P13 دفعت 600 للتمشية، والبند صار أقل بعد الإيقاف،
    # فالفرق يرجع دفعة مقدّمة على نفس الخيل (D-003). السكربت ما يتتبع تاريخ الإيقاف بالضبط
    # لأن أول بند بعده (1 ديسمبر) يجي بعد التاريخين.

    # ---------------------------------------------------- الإيراد الإضافي (الزوار) D-016، D-110: شهر الموعد
    # D-020: الإسطبل مختار «رسم واحد» لو انجمع إلغاء متأخر وعدم حضور
    b.revenue_extra = {
        (2026,10): {"زائر ١ ركوب 10 أكتوبر (حضر ودفع)": h(250)},
        (2026,11): {"زائر ٢ إلغاء متأخر 14 نوفمبر (دفع 16 نوفمبر)": h(125)},
        (2026,12): {"زائر ٣ لم يحضر 5 ديسمبر (انلغت الرسوم)": 0,
                     "زائر ١ ركوب 12 ديسمبر (حضر ودفع)": h(250),
                     "زائر ٤ إلغاء متأخر 19 ديسمبر (رسم واحد)": h(125)},
    }

    # ---------------------------------------------------- التغذية (برسيم، ربطة/خيل/يوم) D-014
    # الدفعات: 1 أكتوبر 200×25، 1 نوفمبر 136×25، 1 ديسمبر 160×28. الصرف التلقائي من 2 أكتوبر.
    feed_days = {
        "H1": {10: 30, 11: 30, 12: 31}, "H3": {10: 30, 11: 20, 12: 0},
        "H4": {10: 30, 11: 30, 12: 31}, "H5": {10: 30, 11: 30, 12: 31},
        "H6": {10: 30, 11: 30, 12: 31},
        "H2": {10: 16, 11: 30, 12: 31},  # D-028: من يوم الحفظ 16 أكتوبر
    }
    price = {10: h(25), 11: h(25), 12: h(28)}
    for hs, md in feed_days.items():
        for (y,m) in MONTHS:
            b.horse_feed[(hs,(y,m))] = md[m] * price[m]
    # أيام وجود كل خيل في الشهر (G-04، 21 ديسمبر: التكلفة المشتركة بالأيام، وخيول مالك الإسطبل تاخذ نصيبها)
    # برق دخل 15 أكتوبر = 17 يوم. ريح خرج 20 نوفمبر = 19 يوم (D-106: يوم الخروج ما ينحسب).
    stay = {10: {"H2": 17}, 11: {"H3": 19}, 12: {"H3": 0}}
    month_len = {10: 31, 11: 30, 12: 31}
    for (y,m) in MONTHS:
        for hs in HORSES:
            b.horse_days[(hs,(y,m))] = stay[m].get(hs, month_len[m])
    b.horse_direct[("H2",(2026,11))] = h(150)   # دواء ديدان على الإسطبل

    for (y,m) in MONTHS:
        feed = sum(b.horse_feed[(hs,(y,m))] for hs in HORSES)
        c = {"التغذية (استهلاك)": feed,
             "المستلزمات (استهلاك نشارة)": {10: 10, 11: 10, 12: 8}[m] * h(40),
             "الرواتب": h(6000),
             "التشغيل: كهرباء وماء": h(900)}
        if m == 11:
            c["التشغيل: صيانة مضخة 8 نوفمبر"] = h(1200)
            c["مصروف على خيل (برق): دواء ديدان"] = h(150)
        # D-011: نوفمبر انقفل لحاله آخر يوم 30 نوفمبر، والمصروف انسجل 4 ديسمبر بتاريخ 29 نوفمبر
        late_month = 12 if v["D011"] == "A" else 11
        if m == late_month:
            c["التشغيل: إصلاح باب 29 نوفمبر (انسجل 4 ديسمبر)"] = h(400)
        # D-017: على المالك = تكلفة + استرداد بنفس المبلغ
        if m == 10:
            c["مصروفات على المالك: بيطري صقر"] = h(900)
            if v["D017"] == "B":
                c["استرداد مصروفات على المالك: بيطري صقر"] = -h(900)
            else:
                b.recovery[(y,m)] = h(900)
        b.costs[(y,m)] = c
    b.purchases = {(2026,10): h(5000) + h(1200), (2026,11): h(3400), (2026,12): h(4480)}
    return b

# ---------------------------------------------------------------- الحساب
def owner_of(b: Book, horse: str, on: date, item: Item | None = None) -> str:
    hs, new, when = OWNER_CHANGE
    if horse != hs:
        return INITIAL_OWNER[horse]
    old = INITIAL_OWNER[horse]
    if on < when:
        return old
    if item is None:
        return new
    # D-021 (ب): كل بند قبل يوم النقل يبقى على القديم، والجديد يبدأ من يوم النقل.
    if b.v["D021"] == "B":
        return old if item.due < when else new
    # D-021 (أ): المبلغ ينتقل للجديد. البند اللي سدده القديم كامل قبل النقل يبقى في كشفه مسدد.
    items, paid, _, _, A = horse_state(b, horse, when - timedelta(days=1))
    return old if item.key in A and A[item.key] > 0 and paid[item.key] >= A[item.key] else new

def payer_of(horse: str, day: date) -> str:
    """D-021: الدفعة لمن دفعها: قبل النقل المالك القديم، ومن يوم النقل الجديد."""
    hs, new, when = OWNER_CHANGE
    return new if horse == hs and day >= when else INITIAL_OWNER[horse]

def horse_state(b: Book, horse: str, t: date):
    """حالة خيل واحد يوم t (آخر اليوم)."""
    items = [x for x in b.items if x.horse == horse and x.alive(t)]
    paid = {x.key: 0 for x in items}
    A = {x.key: x.at(t) for x in items}
    pays = [p for p in b.pays if p.horse == horse and p.day <= t]
    pool = []  # [day, هللة]
    received = 0
    for p in sorted(pays, key=lambda p: p.day):
        received += p.amount
        left = p.amount
        for k, a in p.alloc.items():
            it = next((x for x in items if x.key == k), None)
            if it is None:
                continue
            room = A[k] - paid[k]
            use = room if a is None else min(a, room)
            use = min(use, left)
            paid[k] += use
            left -= use
        if left:
            pool.append([p.day, left])
    for hs, day, a in b.pool_events:
        if hs == horse and day <= t and a:
            pool.append([day, a])
    # الدفعة المقدّمة تنخصم من البنود اللي يحل موعدها بعدها (D-003)
    for it in sorted(items, key=lambda x: x.due):
        if it.due > t:
            continue
        for pe in pool:
            if pe[0] < it.due and pe[1] and paid[it.key] < A[it.key]:
                use = min(pe[1], A[it.key] - paid[it.key])
                paid[it.key] += use
                pe[1] -= use
    advance = sum(pe[1] for pe in pool)
    return items, paid, received, advance, A

def owner_view(b: Book, owner: str, t: date):
    rows = {}
    tot = dict(due=0, paid=0, overdue=0, today=0, upcoming_month=0, next1=0, received=0, advance=0, applied=0)
    for hs in HORSES:
        items, paid, received, advance, A = horse_state(b, hs, t)
        mine = [x for x in items if owner_of(b, hs, t, x) == owner]
        horse_mine = owner_of(b, hs, t) == owner
        if not mine and not horse_mine:
            continue
        r = dict(due=0, overdue=0, today=0, applied=0, upcoming_month=0, next1=0)
        for x in mine:
            if x.due <= t:
                r["due"] += A[x.key]
                r["applied"] += paid[x.key]
                un = A[x.key] - paid[x.key]
                if x.due < t: r["overdue"] += un
                else: r["today"] += un
            elif x.due.month == t.month and x.due.year == t.year:
                r["upcoming_month"] += A[x.key]
            elif x.due == (t.replace(day=1) + timedelta(days=32)).replace(day=1):
                r["next1"] += A[x.key]
        # D-021: دفعات كل مالك تبقى له، والدفعة المقدّمة مع الخيل.
        r["received"] = sum(p.amount for p in b.pays if p.horse == hs and p.day <= t and payer_of(hs, p.day) == owner)
        r["advance"] = advance if horse_mine else 0
        r["remaining"] = r["overdue"] + r["today"]
        rows[hs] = r
        for k in tot:
            if k in r: tot[k] += r[k]
    tot["remaining"] = tot["overdue"] + tot["today"]
    tot["paid"] = tot["applied"] if b.v["D003"] == "A" else tot["received"]
    return rows, tot

def panel(b: Book, t: date):
    due = applied = overdue = today = received = 0
    late_owners = set()
    for hs in HORSES:
        items, paid, rec, adv, A = horse_state(b, hs, t)
        received += rec
        for x in items:
            if x.due <= t:
                due += A[x.key]
                applied += paid[x.key]
                un = A[x.key] - paid[x.key]
                if x.due < t:
                    overdue += un
                    if un: late_owners.add(owner_of(b, hs, t, x))
                else: today += un
    paid_shown = applied if b.v["D003"] == "A" else received
    rate = Fraction(paid_shown, due) * 100 if due else None
    return dict(due=due, paid=paid_shown, remaining=overdue + today, rate=rate, late=f"{len(late_owners)} ملاك",
                applied=applied, received=received)

def report(b: Book, ym):
    boarding = sum(x.final for x in b.items if x.period == ym and x.kind == "boarding")
    services = sum(x.final for x in b.items if x.period == ym and x.kind in ("service", "booking"))
    opening = sum(x.final for x in b.items if x.period == ym and x.kind == "opening")
    visitors = sum(b.revenue_extra[ym].values())
    recovery = b.recovery.get(ym, 0)
    revenue = boarding + services + opening + visitors + recovery
    costs = sum(b.costs[ym].values())
    return dict(boarding=boarding, services=services, opening=opening, visitors=visitors, recovery=recovery,
                revenue=revenue, costs=costs, net=revenue - costs, purchases=b.purchases[ym])

def shared_pool(b: Book, ym) -> int:
    """D-111: الرواتب ومصروفات التشغيل بس (المستلزمات ما انذكرت في القرار)."""
    return sum(v for k, v in b.costs[ym].items() if k == "الرواتب" or k.startswith("التشغيل"))

def day_shares(b: Book, ym) -> dict:
    """G-04: القسمة بأيام الوجود وبالهللة. الباقي لأكبر كسر، وعند التساوي للأسبق في الترتيب، فما تضيع هللة."""
    pool = shared_pool(b, ym)
    total = sum(b.horse_days[(hs, ym)] for hs in HORSES)
    base = {hs: (pool * b.horse_days[(hs, ym)]) // total for hs in HORSES}
    rest = {hs: (pool * b.horse_days[(hs, ym)]) % total for hs in HORSES}
    left = pool - sum(base.values())
    for hs in sorted(HORSES, key=lambda k: (-rest[k], list(HORSES).index(k)))[:left]:
        base[hs] += 1
    assert sum(base.values()) == pool
    return base

def horse_costs(b: Book, ym, shared=True):
    """تكلفة الخيل = تغذيته + المصروف عليه نفسه + (D-111 وG-04) نصيبه بأيام وجوده من الرواتب والتشغيل."""
    out = {}
    share = day_shares(b, ym)
    for hs in HORSES:
        c = b.horse_feed[(hs, ym)] + b.horse_direct.get((hs, ym), 0)
        if shared:
            c += share[hs]
        rev = sum(x.final for x in b.items if x.horse == hs and x.period == ym and x.kind != "opening")
        out[hs] = (c, rev, rev - c)
    return out

CHECKPOINTS = [D(2026,10,31), D(2026,11,30), D(2026,12,31)]
MID = D(2026,11,15)

# ---------------------------------------------------------------- أرقام مكتوبة باليد (حسبتها قبل السكربت)
# تحديث 21 ديسمبر: انحسبت من جديد باليد على الساري (الأرقام القديمة بين قوسين)
HAND = {
    # أكتوبر: 9,716.13 + خدمات 1,829.03 (D-013) + زوار 250 + استرداد 900 (D-017) | تكاليف 11,450 + بيطري 900
    "rev-10": h("12695.16"), "cost-10": h(12350), "net-10": h("345.16"),      # (12,066.13 / 11,450 / 616.13)
    # نوفمبر: إيواء 10,250 (ريح 950، D-106) + خدمات 1,820 + زوار 125 | تكاليف بدون الباب 400 (D-011)
    "rev-11": h(12195), "cost-11": h(12900), "net-11": h(-705),             # (12,245 / 13,300 / −1,055)
    "rev-12": h(12125), "cost-12": h(11960), "net-12": h(165),              # (12,125 / 11,560 / 565)
    "H2-B-10": h("1316.13"),
    "H2-W-10": h("329.03"),                                                 # (600) D-013
    "H3-B-11": h(950),                                                      # (1,000) D-106
    "H3-advance-1130": h(550),                                              # جديد: D-107
    "O1-H1-remaining-1231": h(2700),
    "O1-H1-remaining-1115": h(1450),
    "H2-advance-1130": h("1354.84"),                                        # (1,083.87) D-013
    "H2-remaining-1231": h("1645.16"),                                      # (1,916.13) D-013
    "H5-advance-1130": h(280),
    "feed-10": h(4150), "feed-11": h(4250), "feed-12": h(4340),
    # D-111 وG-04 (بالأيام): أكتوبر 6,900 على 5×31 + 17 = 172 يوم · نوفمبر 8,100 على 5×30 + 19 = 169 يوم · ديسمبر 7,300 ÷ 5
    # (كانت بالتساوي: 1,150 / 1,350 / 1,460)
    "share-10-H1": h("1243.61"), "share-10-H2": h("681.98"), "share-10-H6": h("1243.60"),
    "share-11-H1": h("1437.87"), "share-11-H3": h("910.65"),
    "share-12-H1": h(1460), "share-12-H3": 0,
}

def verify(b: Book):
    errs = []
    def eq(name, got):
        if HAND[name] != got:
            errs.append(f"{name}: باليد {fmt(HAND[name])} ≠ السكربت {fmt(got)}")
    for (y,m) in MONTHS:
        r = report(b, (y,m))
        eq(f"rev-{m}", r["revenue"]); eq(f"cost-{m}", r["costs"]); eq(f"net-{m}", r["net"])
        eq(f"feed-{m}", b.costs[(y,m)]["التغذية (استهلاك)"])
    for k in ("H2-B-10", "H2-W-10", "H3-B-11"):
        eq(k, next(x.final for x in b.items if x.key == k))
    for name in [k for k in HAND if k.startswith("share-")]:
        _, m, hs = name.split("-")
        eq(name, day_shares(b, (2026, int(m)))[hs])
    rows, _ = owner_view(b, "O2", D(2026,11,30)); eq("H3-advance-1130", rows["H3"]["advance"])
    rows, _ = owner_view(b, "O1", D(2026,12,31)); eq("O1-H1-remaining-1231", rows["H1"]["remaining"])
    eq("H2-remaining-1231", rows["H2"]["remaining"])
    rows, _ = owner_view(b, "O1", MID); eq("O1-H1-remaining-1115", rows["H1"]["remaining"])
    rows, _ = owner_view(b, "O1", D(2026,11,30)); eq("H2-advance-1130", rows["H2"]["advance"])
    rows, _ = owner_view(b, "O3", D(2026,11,30)); eq("H5-advance-1130", rows["H5"]["advance"])
    # جمع ثاني مستقل: الإيراد = مجموع إيراد الخيل + الزوار
    for ym in MONTHS:
        r = report(b, ym)
        per_horse = sum(v[1] for v in horse_costs(b, ym).values())
        if per_horse + r["visitors"] + r["opening"] + r["recovery"] != r["revenue"]:
            errs.append(f"جمع الخيل ≠ الإيراد في {ym}")
        # الكشف: المستحق = المطبّق + المتبقي، لكل نقطة
    for t in CHECKPOINTS + [MID]:
        p = panel(b, t)
        if p["applied"] + p["remaining"] != p["due"]:
            errs.append(f"اللوحة {t}: استحق ≠ تم السداد + المتبقي")
        tot_rem = sum(owner_view(b, o, t)[1]["remaining"] for o in OWNERS)
        if tot_rem != p["remaining"]:
            errs.append(f"{t}: مجموع متبقي الملاك {fmt(tot_rem)} ≠ اللوحة {fmt(p['remaining'])}")
        tot_rec = sum(owner_view(b, o, t)[1]["received"] for o in OWNERS)
        if tot_rec != p["received"]:
            errs.append(f"{t}: مجموع المستلم من الملاك ≠ اللوحة")
    return errs

# ---------------------------------------------------------------- الطباعة
def snapshot(b: Book) -> dict:
    s = {}
    for (y,m) in MONTHS:
        for k, val in report(b, (y,m)).items():
            s[f"تقرير {m}: {k}"] = val
        for hs, (c, rev, net) in horse_costs(b, (y,m)).items():
            s[f"إيراد {HORSES[hs]} {m}"] = rev
            s[f"تكلفة {HORSES[hs]} {m}"] = c
            s[f"صافي {HORSES[hs]} {m}"] = net
    for t in CHECKPOINTS + [MID]:
        p = panel(b, t)
        for k in ("due", "paid", "remaining", "late"):
            s[f"لوحة {t}: {k}"] = p[k]
        s[f"لوحة {t}: rate"] = None if p["rate"] is None else round(float(p["rate"]), 1)
        for o in OWNERS:
            rows, tot = owner_view(b, o, t)
            for k in ("due", "paid", "remaining", "overdue", "today", "upcoming_month", "next1", "advance"):
                s[f"{OWNERS[o]} {t}: {k}"] = tot[k]
            for hs, r in rows.items():
                for k in ("remaining", "advance"):
                    s[f"{OWNERS[o]} {t} {HORSES[hs]}: {k}"] = r[k]
    return s

def show(val):
    if val is None: return "—"
    if isinstance(val, float): return f"{val}%"
    if isinstance(val, int) and abs(val) < 100 and not isinstance(val, bool):
        pass
    return fmt(val) if isinstance(val, int) else str(val)

def main():
    quiet = "--quiet" in sys.argv
    base = build(dict(BASE))
    errs = verify(base)
    if errs:
        print("فشل التحقق:")
        for e in errs: print(" -", e)
        sys.exit(1)
    if quiet:
        print("تمام: كل الأرقام المكتوبة باليد تطابق الحساب من القواعد")
        return
    s0 = snapshot(base)
    print("# المسار الأساسي (الساري في كل قرار، و(أ) في المفتوح)\n")
    for (y,m) in MONTHS:
        r = report(base, (y,m))
        print(f"## تقرير {m}/2026")
        for k, val in r.items(): print(f"- {k}: {fmt(val)}")
        print("  التكاليف:")
        for k, val in base.costs[(y,m)].items(): print(f"    - {k}: {fmt(val)}")
        print("  إيراد الخيل | التغذية والمباشر | مع نصيبه بالأيام من الرواتب والتشغيل (D-111 وG-04) | الصافي:")
        direct = horse_costs(base, (y,m), shared=False)
        for hs, (c, rev, net) in horse_costs(base, (y,m)).items():
            print(f"    - {HORSES[hs]}: {fmt(rev)} | {fmt(direct[hs][0])} | {fmt(c)} | {fmt(net)}")
    for t in CHECKPOINTS + [MID]:
        p = panel(base, t)
        print(f"\n## {t}: لوحة مستحقات ملاك الخيل: استحق {fmt(p['due'])} · تم السداد {fmt(p['paid'])} (المستلم كله {fmt(p['received'])}) · المتبقي {fmt(p['remaining'])} · نسبة {round(float(p['rate']),1)}% · ملاك متأخرون {p['late']}")
        for o in OWNERS:
            rows, tot = owner_view(base, o, t)
            print(f"- {OWNERS[o]}: " + " · ".join(f"{k} {fmt(v)}" for k, v in tot.items()))
            for hs, r in rows.items():
                items, paid, rec, adv, A = horse_state(base, hs, t)
                print(f"    - {HORSES[hs]}: " + " · ".join(f"{k} {fmt(v)}" for k, v in r.items()))
                for x in sorted(items, key=lambda x: x.due):
                    nxt = (t.replace(day=1) + timedelta(days=32)).replace(day=1)
                    if owner_of(base, hs, t, x) == o and x.due <= nxt:
                        tag = "" if x.due <= t else " (قادم)"
                        print(f"        {x.due} {x.label}{tag}: {fmt(A[x.key])} مسدد {fmt(paid[x.key])} باقي {fmt(A[x.key]-paid[x.key])}")
                for pp in base.pays:
                    if pp.horse == hs and pp.day <= t and payer_of(hs, pp.day) == o:
                        print(f"        دفعة {pp.key} {pp.day}: {fmt(pp.amount)} ({pp.note})")
    print("\n# الأحكام المفتوحة وخيارا D-107 وD-021: وش يتغيّر لو الجواب (ب)\n")
    for key in BASE:
        v = dict(BASE); v[key] = "B"
        s1 = snapshot(build(v))
        diff = [(k, s0[k], s1.get(k)) for k in s0 if s0[k] != s1.get(k)]
        print(f"## {key} = ب: {len(diff)} رقم يتغيّر")
        for k, a, c in diff:
            print(f"- {k}: {show(a)} ← {show(c)}")
    print("\nتمام: التحقق نجح")

if __name__ == "__main__":
    main()
