// تجهيز مراجعة المشرف من الشاشة: إسطبلا تجربة يعدّلان وصف صفحتهما ويرسلانها للمراجعة.
//   ALLOW_LIVE_TRIAL=1 npx tsx scripts/trial/phone/seed-review.ts 12 13
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { Harness, NOTES_DIR, loadTarget } from "../client";
if (process.env.ALLOW_LIVE_TRIAL !== "1") { console.error("يحتاج ALLOW_LIVE_TRIAL=1"); process.exit(1); }
const target = loadTarget("live");
const trial = JSON.parse(readFileSync(join(NOTES_DIR, "live/state.json"), "utf8"));
const h = new Harness(target, join(NOTES_DIR, "live/seed-review.jsonl"));
for (const s of Object.values<any>(trial.stables)) if (s.id) h.allowStable(s.id);
(async () => {
  for (const idx of process.argv.slice(2).map(Number)) {
    const s = trial.stables[idx];
    const mgr = (await h.signIn(target.accounts.find((a) => a.role === "manager" && a.n === s.managerN)!)).at(s.id);
    const description = `${s.name}: إيواء ورعاية يومية للخيل، وجولات زيارة للعائلات. (تعديل للمراجعة ${new Date().toISOString().slice(0, 16)})`;
    await mgr.call("stablePage", { action: "save", description, publishWhatsapp: false, website: "" }, { feature: "seed" });
    const sent = await mgr.call("stablePage", { action: "submit" }, { feature: "seed" });
    console.log(idx, s.name, JSON.stringify(sent));
  }
})();
