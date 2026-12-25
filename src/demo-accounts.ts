import { t } from "./i18n";
// حسابات العرض التجريبي (على المحاكي فقط). نفس الحسابات يستخدمها scripts/seed.ts لتعبئة البيانات.
// لا صلاحية لأي بريد من تلقاء نفسه: حساب المدير ينشئ إسطبل العرض في scripts/seed.ts فيصير مديره الأساسي، ثم يضيف البقية.
export const DEMO_ACCOUNTS = [
  { sub: "demo-founder", email: "founder@demo.example", name: t("stableOwner"), label: t("stableOwner"), note: t("manageTheWholeStable") },
  { sub: "demo-staff", email: "staff@demo.example", name: "سالم الموظف", label: t("staffMember2"), note: t("feedAndPaymentsReceived") },
  { sub: "demo-owner", email: "owner@demo.example", name: "فهد العتيبي", label: t("horseOwner2"), note: t("ownHorsesAndAccountOnly") },
  { sub: "demo-visitor", email: "visitor@demo.example", name: "نورة الزائرة", label: t("visitor2"), note: t("bookingsAndServices") },
  // إسطبلي (الجولة ٣٣): وكيل المالك (viewer) مربوط بسجل «فهد العتيبي» نفسه، ونائب مالك الإسطبل؛ لرحلات dl/real-trials-plan.md (٢-٥، م٥).
  { sub: "demo-agent", email: "agent@demo.example", name: "ريم الوكيلة", label: t("ownerSAgent"), note: t("followsTheOwnerSHorsesAndAccounts") },
  { sub: "demo-deputy", email: "deputy@demo.example", name: "خالد النائب", label: t("deputyStableOwner"), note: t("manageTheWholeStable") },
  // إسطبلي (المرحلة ٣): مشرف المنصة في العرض. صفته من إعداد الخادم (functions/.env.demo-stables)، لا من هذا الملف.
  { sub: "demo-platform", email: "platform@demo.example", name: t("platformAdministrator"), label: t("platformAdministrator"), note: t("platformDashboard") },
] as const;
