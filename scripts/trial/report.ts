// تجربة الحجم: التقرير. يقرأ سجل الطلبات (calls.jsonl) لمرحلة واحدة ويكتب ملف النتائج الخام وملخصاً عربياً قصيراً.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import type { CallRecord } from "./client";
import { latencyStats } from "./pure";

const FEATURES: Record<string, string> = {
  stables: "إنشاء الإسطبلات", sample: "البيانات التجريبية", operations: "عمليات الإدارة (ملاك، خيل، مخزون، مصاريف، إعدادات)", income: "التحصيل والتقرير المالي",
  services: "الخدمات", terms: "الشروط والأحكام", page: "الصفحة العامة (حفظ وإرسال)", platform: "مشرف المنصة", suspended: "سلوك الإسطبل الموقوف",
  invites: "روابط الدعوة", staff: "الموظف", members: "إدارة الأعضاء ورسالة الإدارة", owners: "ملاك الخيل", requests: "طلبات الإيواء",
  visitors: "انضمام الزوار وقراءاتهم", bookings: "الحجوزات", caps: "حدود الحجز والانضمام", attendance: "الحضور وعدمه", payments: "حساب الزائر ودفعاته",
  reports: "البلاغات", isolation: "العزل بين الإسطبلات والصفات", auth: "بلا دخول أو برمز معطوب", directory: "دليل الإسطبلات العام", consistency: "فحوص الاتساق", harness: "أعطال السكربت نفسه",
};
/** تقدير عدد الوثائق المكتوبة لكل طلب ناجح (تقريبي: السجل + إيصال العملية + ما يتبعها في نفس المعاملة). */
export function writesOf(r: CallRecord): number {
  if (r.outcome !== "ok" || r.callable.startsWith("firestore:") || r.callable === "check") return 0;
  const byCallable: Record<string, number> = {
    createStable: 8, sampleData: r.action === "fill" ? r.writes ?? 75 : 0, ensureProfile: 0, stableImage: 3, stableInvites: r.action === "create" ? 1 : 0, inviteAccept: 6, invitePreview: 0,
    joinAsVisitor: 3, reportProblem: 3, manageMember: 3, sendManagementMessage: 4, stableTerms: r.action === "save" ? 2 : 0,
  };
  if (r.callable in byCallable) return byCallable[r.callable];
  if (r.callable === "stablePage") return ({ save: 2, submit: 6, get: 0 } as Record<string, number>)[r.action] ?? 3;
  if (r.callable === "appFeedback") return r.action === "create" ? 4 : r.action === "submit" ? 4 : 0;
  if (r.callable === "platformAdmin") return ({ decide: 7, hide: 6, suspend: 7, restore: 2, badges: 3, markRead: 1, resolveReport: 2 } as Record<string, number>)[r.action] ?? 0;
  if (r.callable === "operate") {
    if (/^(horse\.save|stock\.|expense\.|income\.|finance\.|service\.record|request\.accept)/.test(r.action)) return 5;
    if (/^booking\.(create|move)/.test(r.action)) return 5;
    if (/^booking\./.test(r.action)) return 4;
    return 2;
  }
  return 1;
}
function groupBy<T>(rows: T[], key: (row: T) => string): Record<string, T[]> {
  const out: Record<string, T[]> = {};
  for (const row of rows) (out[key(row)] ||= []).push(row);
  return out;
}
/**
 * أخطاء السكربت نفسه (لا التطبيق) تُوثَّق يدوياً في harness-errors.json بجانب سجل الطلبات، بسببها ونطاقها بالضبط.
 * السجل الخام لا يُعدَّل؛ التقرير يعرضها في قسم مستقل ولا يحسبها على التطبيق.
 */
type HarnessRule = { stage: string; reason: string; outcome?: string[]; feature?: string; callable?: string; action?: string; payload?: string; before?: string };
const bad = (r: CallRecord) => r.outcome !== "ok" && r.outcome !== "expected-refusal" && !(r as any).harnessError;
const OUTCOME: Record<string, string> = {
  "unexpected-failure": "فشل غير متوقع", "unexpected-success": "قُبل وكان يجب رفضه", "wrong-refusal": "رُفض برسالة غير المتوقعة", "check-failed": "فحص لم يطابق",
};

export function writeReport(input: {
  dir: string; target: string; stage: string; logFile: string; startedAt: Date; aborted: string;
  stables: { n: number; id: string; name: string; manager: string; published: boolean; horses: number; bookings: number; members: number }[];
}) {
  const records: CallRecord[] = readFileSync(input.logFile, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)).filter((r: CallRecord) => r.stage === input.stage);
  const calls = records.filter((r) => r.callable !== "check"), checks = records.filter((r) => r.callable === "check");
  const rulesFile = join(dirname(input.logFile), "harness-errors.json");
  const rules: HarnessRule[] = existsSync(rulesFile) ? JSON.parse(readFileSync(rulesFile, "utf8")) : [];
  for (const r of records) {
    if (r.outcome === "ok" || r.outcome === "expected-refusal") continue;
    const rule = rules.find((x) => x.stage === r.stage && (!x.outcome || x.outcome.includes(r.outcome)) && (!x.feature || x.feature === r.feature)
      && (!x.callable || x.callable === r.callable) && (!x.action || x.action === r.action) && (!x.before || r.at < x.before)
      && (!x.payload || new RegExp(x.payload).test(JSON.stringify(r.payload ?? ""))));
    if (rule) (r as any).harnessError = rule.reason;
  }
  const harness = records.filter((r) => (r as any).harnessError);
  const unexpected = records.filter(bad);
  const features = Object.entries(groupBy(records, (r) => r.feature)).map(([feature, rows]) => ({
    feature, label: FEATURES[feature] || feature, attempted: rows.length, passed: rows.filter((r) => r.outcome === "ok").length,
    refusals: rows.filter((r) => r.outcome === "expected-refusal").length, unexpected: rows.filter(bad).length,
  })).sort((a, b) => Object.keys(FEATURES).indexOf(a.feature) - Object.keys(FEATURES).indexOf(b.feature));
  const nameOf = (r: CallRecord) => r.callable === "operate" || r.callable === "platformAdmin" ? `${r.callable} ${r.action}` : r.callable.startsWith("firestore:") ? r.callable : `${r.callable}${r.action ? " " + r.action : ""}`;
  const latency = Object.entries(groupBy(calls.filter((r) => r.http > 0), nameOf)).map(([name, rows]) => ({ name, ...latencyStats(rows.map((r) => r.ms)) })).sort((a, b) => b.p95 - a.p95);
  const byCallable = Object.entries(groupBy(calls.filter((r) => r.http > 0 && !r.callable.startsWith("firestore:")), (r) => r.callable)).map(([name, rows]) => {
    const stats = latencyStats(rows.map((r) => r.ms));
    return { name, first: rows[0].ms, ...stats };
  }).sort((a, b) => b.first - a.first);
  const slow = [...calls].sort((a, b) => b.ms - a.ms).slice(0, 12).map((r) => ({ at: r.at, name: nameOf(r), ms: r.ms, role: r.role, outcome: r.outcome }));
  const retried = calls.filter((r) => r.attempts > 1);
  const writes = calls.reduce((n, r) => n + writesOf(r), 0);
  const grouped = Object.values(groupBy(unexpected, (r) => `${r.outcome}|${r.feature}|${r.callable}|${r.action}|${r.role}|${r.message.replace(/[0-9a-f]{8,}|\d+/g, "#").slice(0, 120)}`))
    .map((rows) => ({ count: rows.length, first: rows[0] })).sort((a, b) => b.count - a.count);
  const rate = records.length ? unexpected.length / records.length : 0;
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const reportFile = join(input.dir, `report-${input.stage}-${stamp}.json`), summaryFile = join(input.dir, `summary-${input.stage}-${stamp}.md`);
  const times = records.map((r) => r.at).sort();
  const meta = {
    target: input.target, stage: input.stage, firstCallAt: times[0], lastCallAt: times[times.length - 1], reportAt: new Date().toISOString(), aborted: input.aborted,
    calls: calls.length, checks: checks.length, passed: records.filter((r) => r.outcome === "ok").length, expectedRefusals: records.filter((r) => r.outcome === "expected-refusal").length,
    unexpected: unexpected.length, unexpectedRate: rate, harnessErrors: harness.length, retriedCalls: retried.length, estimatedWrites: writes,
  };
  writeFileSync(reportFile, JSON.stringify({ meta, features, latency, coldStart: byCallable, slowest: slow, unexpected: grouped, stables: input.stables, records }));

  const pct = (n: number) => (n * 100).toFixed(2) + "٪";
  const lines: string[] = [];
  lines.push(`# تجربة الحجم — ${input.stage}`, "");
  lines.push(`- الهدف: ${input.target}. أول طلب ${meta.firstCallAt}، آخر طلب ${meta.lastCallAt}.`);
  if (input.aborted) lines.push(`- **توقفت قبل الاكتمال:** ${input.aborted}`);
  lines.push(`- الطلبات: ${meta.calls}، وفحوص الاتساق: ${meta.checks}. نجح ${meta.passed}، رفض متوقَّع تأكّد ${meta.expectedRefusals}، **غير متوقع ${meta.unexpected} (${pct(rate)})**${harness.length ? `، وأخطاء من السكربت نفسه ${harness.length} (قسمها أدناه)` : ""}.`);
  lines.push(`- طلبات أُعيدت بعد ضغط أو تزاحم: ${meta.retriedCalls}. تقدير الوثائق المكتوبة: نحو ${writes}.`);
  lines.push(`- الإسطبلات في هذه المرحلة: ${input.stables.length} (المنشور ${input.stables.filter((s) => s.published).length})، الخيل ${input.stables.reduce((n, s) => n + s.horses, 0)}، الحجوزات ${input.stables.reduce((n, s) => n + s.bookings, 0)}، العضويات ${input.stables.reduce((n, s) => n + s.members, 0)}.`, "");
  lines.push("## حسب الخاصية", "", "| الخاصية | المحاولات | نجح | رفض متوقَّع تأكّد | غير متوقع |", "|---|---:|---:|---:|---:|");
  for (const x of features) lines.push(`| ${x.label} | ${x.attempted} | ${x.passed} | ${x.refusals} | ${x.unexpected} |`);
  lines.push("", "## غير المتوقع (كل نوع مرة، مع عدد تكراره)", "");
  if (!grouped.length) lines.push("لا شيء.");
  for (const { count, first: r } of grouped) {
    lines.push(`- **${OUTCOME[r.outcome] || r.outcome}** ×${count} — ${FEATURES[r.feature] || r.feature}: \`${nameOf(r)}\` بصفة ${r.role} (${r.account || "—"})${r.stable ? `، إسطبل \`${r.stable}\`` : ""}`);
    lines.push(`  - الرد: ${r.http} ${r.status} «${r.message.slice(0, 300)}»${r.expected !== "ok" ? `؛ المتوقع: ${r.expected}` : ""}`);
    if (r.payload) lines.push(`  - الطلب: \`${JSON.stringify(r.payload).slice(0, 500)}\``);
  }
  if (harness.length) {
    lines.push("", "## أخطاء السكربت نفسه (لا تُحسب على التطبيق)", "");
    for (const [reason, rows] of Object.entries(groupBy(harness, (r) => (r as any).harnessError))) lines.push(`- ×${rows.length}: ${reason}`);
  }
  lines.push("", "## الزمن (ملي ثانية) — الأبطأ أولاً", "", "| الطلب | العدد | الوسيط | ٩٥٪ | الأقصى |", "|---|---:|---:|---:|---:|");
  for (const x of latency.slice(0, 45)) lines.push(`| ${x.name} | ${x.n} | ${x.p50} | ${x.p95} | ${x.max} |`);
  lines.push("", "## البداية الباردة", "", "أول طلب لكل وظيفة في هذه المرحلة مقابل وسيطها:", "", "| الوظيفة | أول طلب | الوسيط | الأقصى |", "|---|---:|---:|---:|");
  for (const x of byCallable) lines.push(`| ${x.name} | ${x.first} | ${x.p50} | ${x.max} |`);
  lines.push("", "أبطأ الطلبات:", "");
  for (const x of slow) lines.push(`- ${x.ms} مث — ${x.name} (${x.role}، ${x.at.slice(11, 19)}Z)`);
  lines.push("", "## إسطبلات التجربة في هذه المرحلة", "", "| # | المعرّف | الاسم | المدير | منشور | خيل | حجوزات | أعضاء |", "|---:|---|---|---|---|---:|---:|---:|");
  for (const s of input.stables) lines.push(`| ${s.n} | \`${s.id}\` | ${s.name} | ${s.manager} | ${s.published ? "نعم" : "لا"} | ${s.horses} | ${s.bookings} | ${s.members} |`);
  lines.push("", `النتائج الخام: \`${reportFile}\``, "");
  writeFileSync(summaryFile, lines.join("\n"));
  return {
    reportFile, summaryFile, unexpectedRate: rate,
    line: `${input.stage}: ${meta.calls} طلباً و${meta.checks} فحصاً — نجح ${meta.passed}، رفض متوقع ${meta.expectedRefusals}، غير متوقع ${meta.unexpected} (${pct(rate)})، كتابات ≈ ${writes}`,
  };
}
