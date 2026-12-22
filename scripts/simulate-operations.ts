import { parseArgs } from "node:util";
import { writeFileSync } from "node:fs";
import { operationStats, runOperations } from "../tests/sim/operations-engine";

const { values } = parseArgs({ options: {
  scenarios: { type: "string", default: "200" },
  steps: { type: "string", default: "80" },
  seed: { type: "string", default: "1" },
  report: { type: "string" },
} });
function number(value: string, minimum: number) {
  const n = Number(value);
  if (!/^\d+$/.test(value) || !Number.isSafeInteger(n) || n < minimum) throw new Error("خيار رقمي غير صالح: " + value);
  return n;
}
const scenarios = number(values.scenarios, 1);
const steps = number(values.steps, 1);
const seed = number(values.seed, 0);
if (seed + scenarios - 1 > 0xffffffff) throw new Error("البذرة خارج نطاق ٣٢ بت");

const stats = operationStats();
for (let index = 0; index < scenarios; index++) runOperations(seed + index, steps, stats);
if (values.report) writeFileSync(values.report, JSON.stringify({ seed, ...stats }, null, 2) + "\n");
console.log(`السيناريوهات ${stats.scenarios}، العمليات ${stats.steps}، إعادة الطلب ${stats.replays}، حركات التغذية ${stats.feedingMovements}، الأشهر المقفلة ${stats.closedMonths}`);
console.table(Object.fromEntries(Object.entries(stats.attempts).map(([action, attempts]) => [
  action, { المحاولات: attempts, نجحت: stats.successes[action] ?? 0, رفضت: stats.rejected[action] ?? 0 },
])));
for (const [rule, { count, first }] of Object.entries(stats.findings))
  console.log(rule, count, JSON.stringify(first));
process.exitCode = Object.keys(stats.findings).length ? 1 : 0;
