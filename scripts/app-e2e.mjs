// فحصا التطبيق الحقيقي على محاكٍ واحد (داخل emulators:exec): ui-e2e ثم الدخول بالبريد، والثاني يشتغل ولو فشل الأول. يعمل على لينكس وويندوز.
import { spawnSync } from "node:child_process";
import { root } from "./env.mjs";

const results = ["scripts/ui-e2e.mjs", "scripts/email-password-e2e.mjs"].map((script) =>
  spawnSync(process.execPath, [script], { cwd: root, stdio: "inherit", env: process.env }).status);
process.exit(results.every((status) => status === 0) ? 0 : 1);
