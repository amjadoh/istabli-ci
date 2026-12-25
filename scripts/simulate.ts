// تجارب ضخمة: آلاف السيناريوهات العشوائية للحجوزات وطلبات تسجيل الخيل على منطق التطبيق نفسه.
//   npx tsx scripts/simulate.ts --scenarios=5000 --steps=80 --seed=1 [--report=sim-report.json]
// أي مخالفة تُطبع مع رقم البذرة لإعادة السيناريو نفسه بالضبط.
import { writeFileSync } from "node:fs";
import { emptyStats, runScenario } from "../tests/sim/engine";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
const scenarios = Number(args.scenarios || 5000), steps = Number(args.steps || 80), seed0 = Number(args.seed || 1);
const stats = emptyStats();
const started = Date.now();
for (let i = 0; i < scenarios; i++) {
  runScenario(seed0 + i, steps, stats);
  if ((i + 1) % 500 === 0) console.log(`… ${i + 1} سيناريو (${stats.steps} عملية، ${stats.violations.length} مخالفة)`);
}
const seconds = ((Date.now() - started) / 1000).toFixed(1);
const total = (o: Record<string, number>) => Object.values(o).reduce((a, b) => a + b, 0);
console.log(`\n━━ ${scenarios} سيناريو، ${stats.steps} عملية، خلال ${seconds} ثانية`);
console.log("العمليات (محاولات / نجحت):");
for (const [k, n] of Object.entries(stats.attempts).sort((a, b) => b[1] - a[1])) console.log(`  ${k.padEnd(22)} ${String(n).padStart(7)} / ${String(stats.successes[k] || 0).padStart(7)}`);
console.log(`الحالات النهائية للحجوزات (${total(stats.finalStatuses)} حجز، أكبر سيناريو ${stats.maxBookingsInScenario}):`, stats.finalStatuses);
console.log("أكثر أسباب الرفض (رفض متوقع لعمليات خاطئة متعمدة):");
for (const [k, n] of Object.entries(stats.errors).sort((a, b) => b[1] - a[1]).slice(0, 25)) console.log(`  ${String(n).padStart(6)}  ${k}`);
if (args.report) writeFileSync(args.report, JSON.stringify({ scenarios, steps, seconds, ...stats, violations: stats.violations.slice(0, 200) }, null, 2));
if (stats.violations.length) {
  const byRule: Record<string, number> = {};
  for (const v of stats.violations) byRule[v.rule.replace(/[\d.]+/g, "#").slice(0, 80)] = (byRule[v.rule.replace(/[\d.]+/g, "#").slice(0, 80)] || 0) + 1;
  console.log(`\n✗ ${stats.violations.length} مخالفة:`, byRule);
  for (const v of stats.violations.slice(0, 8)) console.log(`  seed=${v.seed} step=${v.step} ${v.action}: ${v.rule}\n    ${v.detail.slice(0, 300)}`);
  process.exit(1);
}
console.log("\n✓ لا مخالفات");
