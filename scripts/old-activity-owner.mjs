// سطور «سجل العمليات» القديمة الغلط (T-153، الدفعة 1): تأكيد خدمة أو إلغاؤها على خيل انتقل كان ينكتب باسم المالك الجديد ولو المبلغ على السابق.
// السطر ما يحفظ معرّف الخيل ولا البند، فما ينعرف صاحبه: ينشال منه `ownerId` ويبقى للإدارة والموظف. الوثيقة نفسها تبقى (إيصال منع التكرار).
// ما تشغّل لحاله ولا من أي سكربت ثاني. بلا --apply يعدّ بس. `before`: وقت نشر إصلاح الخادم، فالسطور الصحيحة بعده ما تنلمس.
//   node scripts/old-activity-owner.mjs <qa|live> <وقت النشر مثل 2026-12-27T00:00:00Z>
//   ALLOW_QA_DEPLOY=1 node scripts/old-activity-owner.mjs qa <وقت النشر> --apply      (والحي ALLOW_LIVE_DEPLOY=1)
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { appEnv } from "./app-env.mjs";
import { googleClient } from "./live-safety.mjs";

const LOCKS = { live: "ALLOW_LIVE_DEPLOY", qa: "ALLOW_QA_DEPLOY" };
export const ACTIONS = ["service.performance", "service.record.cancel"];
/** سطور إسطبل واحد التي ينشال منها `ownerId`: على خيل انتقل، بعد أول نقل له وقبل `before`. اسم خيل ما عاد موجود (تغيّر اسمه) يُعامل كالمنتقل. */
export function wrongOwnerLines({ horses, ownerPeriods, activities }, before) {
  const first = new Map(), names = new Set(horses.map((h) => String(h.name)));
  for (const row of ownerPeriods) {
    const moves = [...(row.owners || []), ...(row.periods || [])], name = String(horses.find((h) => h.id === row.id)?.name);
    if (moves.length) first.set(name, Math.min(first.get(name) ?? Infinity, ...moves.map((x) => Date.parse(x.at) || 0)));
  }
  if (!first.size) return [];
  const any = Math.min(...first.values());
  return activities.filter((x) => {
    const at = Date.parse(x.createdAt), from = first.get(String(x.horseName)) ?? (names.has(String(x.horseName)) ? Infinity : any);
    return ACTIONS.includes(x.action) && x.ownerId && at >= from && at < Date.parse(before);
  });
}
/** قيمة Firestore كما ترجع من REST. */
const value = (v) => "mapValue" in v ? fields(v.mapValue.fields) : "arrayValue" in v ? (v.arrayValue.values || []).map(value) : Object.values(v)[0];
const fields = (f = {}) => Object.fromEntries(Object.entries(f).map(([k, v]) => [k, value(v)]));
export async function run(name, before, apply = false, connect = googleClient, env = process.env) {
  if (!LOCKS[name] || !Date.parse(before)) throw new Error("الاستعمال: <qa|live> <وقت نشر الإصلاح> [--apply]");
  if (apply && env[LOCKS[name]] !== "1") throw new Error(`الكتابة تحتاج ${LOCKS[name]}=1`);
  const { project } = appEnv(name), client = await connect(project, "https://firestore.googleapis.com", "v1"), root = `projects/${project}/databases/(default)/documents`;
  const query = async (parent, collectionId, only, where) => (await client.post(`/${parent}:runQuery`, { structuredQuery: { from: [{ collectionId }],
    select: { fields: only.map((fieldPath) => ({ fieldPath })) }, ...(where ? { where } : {}) } })).body.filter((r) => r.document)
    .map((r) => ({ ...fields(r.document.fields), id: r.document.name.split("/").at(-1), path: r.document.name }));
  const actions = { fieldFilter: { field: { fieldPath: "action" }, op: "IN", value: { arrayValue: { values: ACTIONS.map((stringValue) => ({ stringValue })) } } } };
  let count = 0;
  for (const stable of await query(root, "stables", ["name"])) {
    const lines = wrongOwnerLines({ horses: await query(stable.path, "horses", ["name"]), ownerPeriods: await query(stable.path, "ownerPeriods", ["owners", "periods"]),
      activities: await query(stable.path, "activities", ["action", "ownerId", "horseName", "createdAt"], actions) }, before);
    count += lines.length;
    if (apply) for (let i = 0; i < lines.length; i += 400) await client.post(`/${root}:commit`, { writes: lines.slice(i, i + 400).map((x) => ({
      update: { name: x.path, fields: {} }, updateMask: { fieldPaths: ["ownerId"] }, currentDocument: { exists: true } })) });
  }
  return count;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, before, flag] = process.argv.slice(2);
  run(name, before, flag === "--apply").then((n) => console.log(`${flag === "--apply" ? "انشال الاسم من" : "سطور ينشال منها الاسم"}: ${n}`)).catch((e) => { console.error("✗ " + e.message); process.exitCode = 1; });
}
