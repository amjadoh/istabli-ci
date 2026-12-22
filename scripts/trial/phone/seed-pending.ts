// تجهيز الجولة الثالثة من الشاشات: حجزان «بانتظار التأكيد» من زائرين في إسطبل تجربة، على موعد قريب،
// ليؤكد الموظف أحدهما ويرفض الآخر من الشاشة، ثم يسجّل الحضور عند بداية الموعد.
//   ALLOW_LIVE_TRIAL=1 npx tsx scripts/trial/phone/seed-pending.ts --stable=1 --after=40
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { bookingPolicy, bookingPrice } from "../../../functions/src/services";
import { Harness, NOTES_DIR, TrialError, loadTarget } from "../client";
import { requestId as rid } from "../pure";

const args = Object.fromEntries(process.argv.slice(2).map((a) => a.replace(/^--/, "").split("=") as [string, string]));
if (process.env.ALLOW_LIVE_TRIAL !== "1") { console.error("يحتاج ALLOW_LIVE_TRIAL=1"); process.exit(1); }
const target = loadTarget("live");
const trial = JSON.parse(readFileSync(join(NOTES_DIR, "live/state.json"), "utf8"));
const h = new Harness(target, join(NOTES_DIR, "live/seed-pending.jsonl"));
for (const s of Object.values<any>(trial.stables)) if (s.id) h.allowStable(s.id);
const s = trial.stables[Number(args.stable ?? 1)];
const HOUR = 3600_000, HALF = HOUR / 2;
const riyadh = (ms: number) => new Date(ms + 3 * HOUR).toISOString();
const acc = (role: string, n: number) => target.accounts.find((a) => a.role === role && a.n === n)!;

(async () => {
  const mgr = (await h.signIn(acc("manager", s.managerN))).at(s.id);
  const svcId = rid(mgr.tag, s.idx, "svc-visit");
  const svc = await mgr.get(`stables/${s.id}/services/${svcId}`, { feature: "seed" });
  if (!svc) throw new Error("لا خدمة زيارة");
  const price = bookingPrice(svc as any, "visitor"), policy = bookingPolicy(svc as any, price, "visitor").text;
  const visitors = (s.visitors as number[]).slice(0, 6);
  let t = Math.ceil((Date.now() + Number(args.after ?? 40) * 60_000) / HALF) * HALF;
  const made: string[] = [];
  for (let tries = 0; tries < 8 && made.length < 2; tries++, t += HALF) {
    const date = riyadh(t).slice(0, 10), time = riyadh(t).slice(11, 16);
    if (time === "23:30") continue;
    for (const v of visitors) {
      if (made.length >= 2) break;
      const c = (await h.signIn(acc("visitor", v + 1))).at(s.id);
      const id = rid(c.tag, s.idx, "pass3", date, time);
      try {
        await c.op("booking.create", id, { serviceId: svcId, date, time, acceptPolicy: true, expectedPrice: price, expectedPolicy: policy, termsVersion: s.terms.visit }, { feature: "seed" });
        made.push(`${c.name}|${date}|${time}|${id}`);
      } catch (e) { if (!(e instanceof TrialError)) throw e; if (/ممتلئ|اكتمل|لا توجد أماكن/.test((e as Error).message)) break; }
    }
  }
  console.log(JSON.stringify({ stable: s.name, staff: s.staffN, made }, null, 1));
})();
