// يشغّل مهمة مجدولة من وظائف الخادم على محاكي العرض، بنفس كود الخادم المنشور في .demo/release.
// السبب: محاكي Firebase لا يشغّل الوظائف المجدولة بنفسه (يحتاج Pub/Sub)، وفي الإطلاق تشغّلها جدولة Google.
// كل مهمة تمر على كل الإسطبلات (stables/*) واحداً واحداً؛ فشل إسطبل لا يوقف غيره.
//   node scripts/demo-schedule.mjs synchronizeFeeding   (خصم التغذية من المخزون، كل ساعة)
//   node scripts/demo-schedule.mjs remindCollections    (تنبيه الاستحقاقات، 9 مساءً بتوقيت السعودية)
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PROJECT, root } from "./env.mjs";

const TASKS = ["synchronizeFeeding", "remindCollections"];
const task = process.argv[2];
if (!TASKS.includes(task)) {
  console.error(`المهام المتاحة: ${TASKS.join(" | ")}`);
  process.exit(1);
}
const emulators = JSON.parse(readFileSync(join(root, "firebase.demo.json"), "utf8")).emulators;
process.env.FIRESTORE_EMULATOR_HOST = `127.0.0.1:${emulators.firestore.port}`;
process.env.FIREBASE_AUTH_EMULATOR_HOST = `127.0.0.1:${emulators.auth.port}`;
process.env.GCLOUD_PROJECT = PROJECT;
process.env.FIREBASE_CONFIG = JSON.stringify({ projectId: PROJECT });
const require = createRequire(import.meta.url);
const functions = require(join(root, ".demo/release/functions/lib/index.js"));
try {
  await functions[task].run({});
  console.log(`✓ مهمة مجدولة: ${task}`);
  process.exit(0);
} catch (error) {
  console.error(`✗ مهمة مجدولة ${task}:`, error?.message || error);
  process.exit(1);
}
