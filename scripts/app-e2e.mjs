// فحوص التطبيق الحقيقي على محاكٍ واحد (داخل emulators:exec): ui-e2e، ثم انقطاع رد الخادم، ثم الدخول بالبريد. كل واحد يشتغل ولو فشل ما قبله. يعمل على لينكس وويندوز.
//   node scripts/app-e2e.mjs [send-loss-e2e,…]   (بلا أسماء: كلها)
import { spawnSync } from "node:child_process";
import { root } from "./env.mjs";

const checks = ["ui-e2e", "send-loss-e2e", "email-password-e2e"], only = process.argv[2]?.split(",");
const unknown = (only || []).filter((name) => !checks.includes(name));
if (unknown.length) { console.error(`✗ فحص غير معروف: ${unknown.join("، ")}`); process.exit(1); }
// tsx: send-loss-e2e يستورد عميل المحاكي ودوال الخادم (TypeScript).
const results = checks.filter((name) => !only || only.includes(name)).map((name) =>
  spawnSync(process.execPath, [...(name === "send-loss-e2e" ? ["--import", "tsx"] : []), `scripts/${name}.mjs`], { cwd: root, stdio: "inherit", env: process.env }).status);
process.exit(results.every((status) => status === 0) ? 0 : 1);
