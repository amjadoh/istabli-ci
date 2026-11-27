// حسابات العرض التجريبي (على المحاكي فقط). نفس الحسابات يستخدمها scripts/seed.ts لتعبئة البيانات.
// لا صلاحية لأي بريد من تلقاء نفسه: حساب المدير ينشئ إسطبل العرض في scripts/seed.ts فيصير مديره الأساسي، ثم يضيف البقية.
export const DEMO_ACCOUNTS = [
  { sub: "demo-founder", email: "founder@demo.example", name: "مدير الإسطبل", label: "المدير", note: "إدارة الإسطبل بالكامل" },
  { sub: "demo-staff", email: "staff@demo.example", name: "سالم الموظف", label: "موظف", note: "التغذية والتحصيل" },
  { sub: "demo-owner", email: "owner@demo.example", name: "فهد العتيبي", label: "مالك خيل", note: "خيله وحسابه فقط" },
  { sub: "demo-visitor", email: "visitor@demo.example", name: "نورة الزائرة", label: "زائر", note: "الحجوزات والخدمات" },
  // إسطبلي (المرحلة ٣): مشرف المنصة في العرض. صفته من إعداد الخادم (functions/.env.demo-stables)، لا من هذا الملف.
  { sub: "demo-platform", email: "platform@demo.example", name: "مشرف المنصة", label: "مشرف المنصة", note: "لوحة إدارة المنصة" },
] as const;
