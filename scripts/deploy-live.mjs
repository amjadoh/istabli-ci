// رفع إسطبلي إلى المشروع الحي (istabli). يحتاج موافقة أمجد في كل مرة:
//   ALLOW_LIVE_DEPLOY=1 node scripts/deploy-live.mjs [auth] [firestore] [functions] [hosting]
// الإعداد المحلي (خارج المستودع): .env.live للواجهة و functions/.env.istabli للخادم. يرفض أي مشروع غير istabli.
// الخطوات في scripts/deploy-env.mjs (نفسها لبيئة التجربة).
import { deployEnv } from "./deploy-env.mjs";

if (process.env.ALLOW_LIVE_DEPLOY !== "1") {
  console.error("⛔ الرفع للمشروع الحقيقي يحتاج موافقة أمجد: ALLOW_LIVE_DEPLOY=1 node scripts/deploy-live.mjs");
  process.exit(1);
}
if (process.env.ISTABLI_ENV && process.env.ISTABLI_ENV !== "live") {
  console.error("⛔ ISTABLI_ENV يشير لبيئة ثانية: سكربت الحي ينشر على istabli بس");
  process.exit(1);
}
deployEnv("live", process.argv.slice(2));
