// بذرة العرض تأخذ نحو نصف ساعة على اللابتوب، وكانت تُجهَّز من الصفر مع كل جزء (server ثم app) ومع كل إعادة.
// تُحفظ الآن وتُستعمل ما دام كل ما يصنعها لم يتغير: وظائف الخادم، وسكربت البذرة وكل ما يستورده، والقواعد والإعدادات.
// تواريخها نسبية لليوم بتوقيت الرياض، فاليوم جزء من المفتاح.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative } from "node:path";
import { root } from "./env.mjs";

const CONFIG = ["firebase.json", "firestore.rules", "firestore.indexes.json", "package-lock.json", "functions/package.json", "functions/tsconfig.json"];
const under = (dir) => readdirSync(join(root, dir), { recursive: true, withFileTypes: true })
  .filter((x) => x.isFile()).map((x) => join(x.parentPath ?? x.path, x.name));

/** كل ملف محلي يصل إليه `entry` بالاستيراد. */
export function importsOf(entry) {
  const seen = new Set(), queue = [join(root, entry)];
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!/\.(ts|tsx|mjs|cjs|js)$/.test(file)) continue;
    for (const [, path] of readFileSync(file, "utf8").matchAll(/(?:from|import|require)\s*\(?\s*["'](\.[^"']+)["']/g)) {
      const base = join(dirname(file), path);
      const found = ["", ".ts", ".tsx", ".mjs", ".js", ".json", "/index.ts"].map((end) => base + end).find((x) => /\.[a-z]+$/.test(x) && existsSync(x));
      if (!found) throw new Error(`ملف البذرة يستورد ما لم نجده: ${path} في ${relative(root, file)}`);
      queue.push(found);
    }
  }
  return [...seen];
}
export function seedKey(day) {
  const hash = createHash("sha256").update(day);
  const files = new Set([...importsOf("scripts/seed.ts"), ...under("functions/src"), ...CONFIG.map((x) => join(root, x))]);
  for (const file of [...files].sort()) hash.update(relative(root, file).replaceAll("\\", "/")).update(readFileSync(file));
  return hash.digest("hex").slice(0, 16);
}
const riyadhDay = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Riyadh" }).format(new Date());

/** مكان البذرة، وهل هي جاهزة من تشغيل سابق. `keep` بعد نجاح تجهيزها؛ وما لم يكتمل يُبنى من جديد. */
export function seedCache(home = join(tmpdir(), "istabli-seed"), day = riyadhDay()) {
  const place = join(home, seedKey(day)), done = join(place, "done");
  const ready = existsSync(done);
  if (!ready) { rmSync(home, { recursive: true, force: true }); mkdirSync(place, { recursive: true }); }
  return { path: join(place, "seed"), ready, keep: () => writeFileSync(done, "") };
}
