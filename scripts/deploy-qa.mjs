// رفع إسطبلي إلى بيئة التجربة (istabli-qa): نفس خطوات الحي بالضبط، على مشروع منفصل. ما يلمس الحي أبداً.
//   ALLOW_QA_DEPLOY=1 node scripts/deploy-qa.mjs [auth] [firestore] [functions] [hosting]
// الإعداد المحلي (خارج المستودع): .env.qa للواجهة و functions/.env.istabli-qa للخادم. يرفض أي مشروع غير istabli-qa.
import { deployEnv } from "./deploy-env.mjs";

if (process.env.ALLOW_QA_DEPLOY !== "1") {
  console.error("⛔ الرفع لبيئة التجربة: ALLOW_QA_DEPLOY=1 node scripts/deploy-qa.mjs");
  process.exit(1);
}
if (process.env.ISTABLI_ENV && process.env.ISTABLI_ENV !== "qa") {
  console.error("⛔ ISTABLI_ENV يشير لبيئة ثانية: سكربت التجربة ينشر على istabli-qa بس");
  process.exit(1);
}
deployEnv("qa", process.argv.slice(2));
