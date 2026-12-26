// حماية قاعدة البيانات (T-135): نسخة يومية تبقى ١٤ يومًا، والرجوع لأي دقيقة من آخر ٧ أيام، وقفل حذف القاعدة، وتجربة الاسترجاع في قاعدة جانبية
// اسمها restore-test. أي فعل غير مكتوب في commands مرفوض: لا فعل يمسح القاعدة الأساسية ولا يطفي الحماية. ولا يُقرأ محتوى أي وثيقة (counts يعدّ بس).
//   node scripts/live-safety.mjs <qa|live> status
//   node scripts/live-safety.mjs <qa|live> counts [restore-test]
//   node scripts/live-safety.mjs <qa|live> usage
//   ALLOW_QA_DEPLOY=1   node scripts/live-safety.mjs qa   protect | schedule | clone | restore <اسم النسخة> | drop
//   ALLOW_LIVE_DEPLOY=1 node scripts/live-safety.mjs live protect | schedule
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { step } from "./env.mjs";
import { appEnv } from "./app-env.mjs";

export const MAIN_DB = "(default)", TEST_DB = "restore-test", REGION = "me-central1", RETENTION = "14d";
const LOCKS = { live: "ALLOW_LIVE_DEPLOY", qa: "ALLOW_QA_DEPLOY" };
const READS = ["status", "counts", "usage"], LIVE_WRITES = ["protect", "schedule"];
const BACKUP = /^projects\/([a-z0-9-]+)\/locations\/[a-z0-9-]+\/backups\/[A-Za-z0-9-]+$/;
/** كل المجموعات المكتوبة في القواعد والخادم. اختبار live-safety يقارنها بالاثنين، فمجموعة جديدة ما تنسى من عدّ الاسترجاع. */
export const GROUPS = ["stables", "users", "memberships", "staffAlerts", "owners", "ownerPeriods", "horses", "meals", "registrationRequests", "mealTypes",
  "inventoryTransactions", "feedingLogs", "expenses", "expensePayments", "incomes", "income", "financialPeriods", "financialReports", "services", "visitorServices",
  "bookings", "bookingSlots", "visitorAccounts", "activities", "settings", "operationUpdates", "notifications", "stockAlertState", "staffAlertEvents", "appUpdateState",
  "pushReminders", "pushDeliveries", "pushDevices", "memberInvitations", "commandReceipts", "appFeedback", "feedbackUsage", "chunks", "files", "page", "sampleData", "termsAcceptances",
  "invites", "publicStables", "images", "stableTerms", "platformPublic", "platformReviews", "platformInbox", "platformReports", "platformReportUsage", "deletionArchive",
  "accountLimits", "feedbackAccountUsage", "switches", "switchLog", "platformSwitchLog", "termsVersions"];

/** وسائط أداة firebase لكل فعل. */
export function commands(name, action, value = "") {
  const { project } = appEnv(name), db = (id) => `projects/${project}/databases/${id}`;
  if (action === "restore" && BACKUP.exec(value)?.[1] !== project)
    throw new Error(`اسم النسخة لازم من المشروع ${project}: projects/${project}/locations/${REGION}/backups/<المعرّف>`);
  const list = {
    status: [["firestore:databases:get", MAIN_DB], ["firestore:backups:schedules:list"], ["firestore:backups:list", "--location", REGION], ["firestore:databases:list"]],
    protect: [["firestore:databases:update", MAIN_DB, "--point-in-time-recovery", "ENABLED", "--delete-protection", "ENABLED"]],
    schedule: [["firestore:backups:schedules:create", "--recurrence", "DAILY", "--retention", RETENTION]],
    clone: [["firestore:databases:clone", db(MAIN_DB), db(TEST_DB)]],
    restore: [["firestore:databases:restore", "--database", TEST_DB, "--backup", value]],
    drop: [["firestore:databases:delete", TEST_DB, "--force"]],
  }[action];
  if (!list) throw new Error("فعل غير معروف: " + action);
  return list.map((args) => [...args, "--project", project, "--non-interactive"]);
}
/** القراءة مفتوحة. والكتابة بقفل البيئة نفسها، وعلى الحي الحماية والجدول بس (تجربة الاسترجاع على التجربة). */
export function allowed(name, action, env = process.env) {
  if (READS.includes(action)) return true;
  return (name !== "live" || LIVE_WRITES.includes(action)) && env[LOCKS[name]] === "1";
}
/** عميل Google بدخول أداة firebase المسجّل على هذا الجهاز (نفس مكتبتها، بلا مفتاح جديد). */
export async function googleClient(project, urlPrefix, apiVersion) {
  const require = createRequire(import.meta.url);
  const { getGlobalDefaultAccount, setActiveAccount } = require("firebase-tools/lib/auth");
  const { requireAuth } = require("firebase-tools/lib/requireAuth");
  const { Client } = require("firebase-tools/lib/apiv2");
  const options = { project }, account = getGlobalDefaultAccount();
  if (!account) throw new Error("أداة firebase غير مسجلة الدخول على هذا الجهاز: firebase login");
  setActiveAccount(options, account);
  await requireAuth(options);
  return new Client({ urlPrefix, apiVersion });
}
/** عدد الوثائق في كل مجموعة (العدّ يُحتسب قراءة واحدة لكل ألف). */
export async function counts(name, database = MAIN_DB, connect = googleClient) {
  if (![MAIN_DB, TEST_DB].includes(database)) throw new Error(`قاعدة غير معروفة: ${database} (المقبول ${TEST_DB} أو بلا اسم)`);
  const { project } = appEnv(name), client = await connect(project, "https://firestore.googleapis.com", "v1"), rows = [];
  for (const group of GROUPS) {
    const { body } = await client.post(`/projects/${project}/databases/${database}/documents:runAggregationQuery`, { structuredAggregationQuery: {
      structuredQuery: { from: [{ collectionId: group, allDescendants: true }] }, aggregations: [{ alias: "n", count: {} }] } });
    rows.push([group, Number(body?.[0]?.result?.aggregateFields?.n?.integerValue || 0)]);
  }
  return rows;
}
/** قراءات وكتابات قاعدة البيانات لكل يوم من آخر ٧ أيام، أمس أول. يوم بلا نقطة = صفر، فما ينقرا يوم أقدم على إنه أمس. */
export async function usage(name, connect = googleClient, now = Date.now()) {
  const { project } = appEnv(name), client = await connect(project, "https://monitoring.googleapis.com", "v3"), out = {};
  const DAY = 86400000, end = Math.floor(now / DAY) * DAY;
  for (const metric of ["read_count", "write_count"]) {
    const { body } = await client.get(`/projects/${project}/timeSeries`, { queryParams: {
      filter: `metric.type="firestore.googleapis.com/document/${metric}"`, "interval.startTime": new Date(end - 7 * DAY).toISOString(), "interval.endTime": new Date(end).toISOString(),
      "aggregation.alignmentPeriod": "86400s", "aggregation.perSeriesAligner": "ALIGN_SUM", "aggregation.crossSeriesReducer": "REDUCE_SUM" } });
    const days = out[metric] = Array(7).fill(0);
    for (const p of body?.timeSeries?.[0]?.points || []) {
      const i = Math.round((end - Date.parse(p.interval?.endTime)) / DAY);
      if (i in days) days[i] = Number(p.value?.int64Value || 0);
    }
  }
  return out;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name = "", action = "", value = ""] = process.argv.slice(2);
  try {
    appEnv(name);
    if (!allowed(name, action)) throw new Error(`«${action}» على ${name} يحتاج ${LOCKS[name]}=1${name === "live" ? "، وعلى الحي protect وschedule بس" : ""}`);
    if (action === "counts") {
      const rows = await counts(name, value || MAIN_DB);
      for (const [group, n] of rows) if (n) console.log(String(n).padStart(8), group);
      console.log(String(rows.reduce((sum, [, n]) => sum + n, 0)).padStart(8), "المجموع");
    } else if (action === "usage") console.log(JSON.stringify(await usage(name), null, 2));
    else for (const args of commands(name, action, value)) step("firebase " + args.slice(0, 2).join(" "), "firebase", args);
  } catch (error) { console.error("✗ " + (error?.message || error)); process.exitCode = 1; }
}
