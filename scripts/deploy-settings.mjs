import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { functionsRegion, parseEnv } from "./live-config.mjs";
import { appEnv } from "./app-env.mjs";

function settings(path, label) {
  if (!existsSync(path)) throw new Error("ملف الإعداد مفقود: " + label);
  return parseEnv(readFileSync(path, "utf8"));
}

/** إعداد النشر لبيئة (live افتراضياً، أو qa): ملف ‎.env.<البيئة> لازم يشير لمشروع البيئة نفسه بالضبط. */
export function deploySettings(root, name = "live") {
  const expected = appEnv(name).project, file = `.env.${name}`;
  const env = settings(join(root, file), file);
  const project = env.VITE_PROJECT_ID;
  if (project !== expected) throw new Error(`تحقق من VITE_PROJECT_ID في ${file}: هذي البيئة للمشروع ${expected} بس`);
  const server = settings(join(root, "functions", ".env." + project), "functions/.env.<المشروع>");
  const region = functionsRegion(server, env);
  if (region !== "me-central1")
    throw new Error("منطقة النشر غير معتمدة. راجع FUNCTIONS_REGION في إعداد الخادم.");
  return { env, project, region };
}
