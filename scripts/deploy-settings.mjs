import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { functionsRegion, parseEnv } from "./live-config.mjs";

function settings(path, label) {
  if (!existsSync(path)) throw new Error("ملف الإعداد مفقود: " + label);
  return parseEnv(readFileSync(path, "utf8"));
}

export function deploySettings(root) {
  const env = settings(join(root, ".env.live"), ".env.live");
  const project = env.VITE_PROJECT_ID;
  if (!/^[a-z][a-z0-9-]{4,28}[a-z0-9]$/.test(project || "") || project.startsWith("demo-"))
    throw new Error("تحقق من VITE_PROJECT_ID في .env.live");
  const server = settings(join(root, "functions", ".env." + project), "functions/.env.<المشروع>");
  const region = functionsRegion(server, env);
  if (project === "istabli" && region !== "me-central1")
    throw new Error("منطقة النشر غير معتمدة. راجع FUNCTIONS_REGION في إعداد الخادم.");
  return { env, project, region };
}
