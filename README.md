# إسطبلي (Stably)

منصة تجمع الإسطبلات وملاك الخيل والزوار في السعودية. كل إسطبل يدير خيله وملاكه وحساباته في مساحة معزولة، ومالك الخيل يتابع خيله برابط دعوة، والزائر يكتشف الإسطبلات ويحجز.

- **قواعد العمل (أول ملف):** [`AGENTS.md`](AGENTS.md)
- **الحالة:** [`docs/STATUS.md`](docs/STATUS.md) · **المهام:** [`docs/TASKS.md`](docs/TASKS.md) · **القرارات:** [`docs/DECISIONS.md`](docs/DECISIONS.md)
- **القاموس:** [`docs/GLOSSARY.md`](docs/GLOSSARY.md) · **الميزات:** [`docs/FEATURES.md`](docs/FEATURES.md) · **النسخ:** [`CHANGELOG.md`](CHANGELOG.md)
- **الدليل الأصلي:** [`docs/الدليل.md`](docs/الدليل.md) · **القديم:** [`docs/archive/`](docs/archive/README.md)

## التشغيل

```bash
npm ci
npm test              # الاختبار الكامل (1–2 ساعة): الأنواع، المنطق، العزل والخادم على المحاكي، والتطبيق على المحاكي
npm run demo:start    # العرض محلياً على المحاكي
npm run demo:reset    # إعادة تجهيز بيانات العرض المصطنعة
```

يحتاج Node 20 أو أحدث (الوظائف على Node 22) وJava 21 للمحاكي. الشغل والاختبار على محاكي Firebase بمعرّف `demo-stables`. الموقع الحي ما ينلمس إلا بموافقة أمجد (`.claude/skills/deploy`).

## الخريطة

| المسار | المحتوى |
|---|---|
| `brand.json` | الاسم والألوان والشعار (المصدر الوحيد للهوية) |
| `src/` | تطبيق الويب (React + Vite) |
| `functions/src/` | وظائف الخادم ومنطق الفلوس كله |
| `firestore.rules` | قواعد القراءة (الكتابة عن طريق الخادم) |
| `android-native/` | تطبيق أندرويد (Capacitor)، نسختين play وdirect |
| `tests/` | اختبارات المنطق والعزل والواجهة |
| `scripts/` | الفحوص والعرض والنشر والبناء |
| `demo/` | حسابات وصور العرض المصطنعة |
