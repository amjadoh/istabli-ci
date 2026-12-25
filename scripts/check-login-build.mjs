import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

export function checkLoginBuild(dir, emulator = false) {
  const assets = join(dir, "assets");
  const scripts = readdirSync(assets).filter(file => file.endsWith(".js"));
  if (!scripts.length) throw new Error("لم يُعثر على ملفات التطبيق المبني");
  const demo = scripts.some(file => readFileSync(join(assets, file), "utf8").includes('"demo-logins"'));
  if (demo !== emulator) throw new Error("أزرار الدخول التجريبي لا تطابق نوع البناء");
}
