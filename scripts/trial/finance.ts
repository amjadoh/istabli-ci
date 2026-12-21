// شغّل داخل emulators:exec على إعداد الاختبار المحلي. كل تشغيل ينشئ إسطبلين مصطنعين مستقلين.
import { assertFinanceTrialPorts } from "./pure";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { ports, signIn, type Client } from "../emulator-client";
import { businessDay } from "../../functions/src/dates";
import { accountRevision, horseAccount } from "../../functions/src/accounts";
import { lastDay, shiftMonth } from "../../tests/sim/finance-events";
import { readLedger, replay } from "./finance-replay";
const args = process.argv.slice(2);
if (args.some(a => !/^--seed=\d{1,9}$/.test(a)))
  throw Error("الخيار المتاح هو --seed متبوعاً بعدد");
const seed = Number(args[0]?.split("=")[1] ?? 71);
const tag = randomUUID().slice(0, 8), today = businessDay(new Date().toISOString());
const first = shiftMonth(today.slice(0, 7), -3);
async function member(manager: Client, key: string, name: string, role: string) {
  const sub = "trial-" + tag + "-" + key;
  const c = await signIn({ sub, email: sub + "@demo.invalid", name }, manager.stableId);
  await manager.call("manageMember", { action: "create", data: { email: c.email, displayName: name, role, phoneNumber: "0550000042" } });
  return c;
}
async function race(manager: Client, staff: Client, other: Client, owner: Client) {
  const id = "trial-race-horse";
  // شهر حالي مستقل عن تقرير الأشهر الثلاثة. استكمال أيام التغذية قبل التحصيل.
  await manager.call("operate", { action: "finance.rollover", requestId: "trial-race-rollover", data: {} });
  await manager.call("operate", { action: "horse.save", requestId: id, data: { name: "خيل التزاحم", ownerId: owner.uid,
      entryDate: today, dueDate: today, paymentTiming: "start", status: "boarding", boardingFee: 350.5 } });
  const s = await readLedger(manager), h = s.horses.find(x => x.id === id)!;
  const data = { expectedRevision: accountRevision(s, h), paidAt: today, amount: 350.5, method: "bank", paymentType: "monthly" };
  const calls = [staff, other].map((client, i) => ({ client, payload: { id, action: "income.pay", requestId: "trial-race-pay-" + i, data } }));
  const responses = await Promise.allSettled(calls.map(x => x.client.call("operate", x.payload)));
  assert.equal(responses.filter(x => x.status === "fulfilled").length, 1, "يجب قبول تحصيل واحد فقط");
  const failed = responses.find(x => x.status === "rejected");
  assert.match(String(failed?.reason), /تغير كشف الحساب/);
  const winner = calls[responses.findIndex(x => x.status === "fulfilled")];
  const after = await readLedger(manager);
  assert.equal(after.income.filter(x => x.horseId === id).length, 1);
  assert.equal(horseAccount(after, after.horses.find(x => x.id === id)!, today).outstanding, 0);
  await winner.client.call("operate", winner.payload);
  await assert.rejects(staff.call("operate", { ...winner.payload, requestId: "trial-stale-again" }), /تغير كشف الحساب/);
  assert.deepEqual(await readLedger(manager), after, "تغيرت بيانات الإسطبل بعد إعادة الطلب أو رفض الكشف القديم");
}
async function trial(i: number) {
  const sub = "trial-manager-" + tag + "-" + i, name = "إسطبل تدقيق " + (i + 1);
  const manager = await signIn({ sub, email: sub + "@demo.invalid", name: "مدير التجربة" });
  manager.use((await manager.call("createStable", { name, city: "الرياض", requestId: "trial-stable-" + i })).stableId);
  const owner = await member(manager, "owner-" + i, "مالك التجربة", "owner");
  const staff = await member(manager, "staff-" + i, "موظف التحصيل", "employee");
  const deputy = await member(manager, "deputy-" + i, "نائب مالك الإسطبل", "admin");
  const last = lastDay(shiftMonth(first, 2));
  const { checks } = await replay(first, last, seed + i, manager, owner, false, 3, staff, deputy);
  console.log(`✓ ${name} · ${manager.stableId} · البذرة ${seed + i} · ${checks} مطابقات`);
  // جهّز خيل التزاحم على إسطبل منفصل حتى لا تتغير الأرصدة أو يضطر المجدول لتعويض مدة بين التجربة واليوم.
  const raceId = (await manager.call("createStable", { name: "إسطبل تزاحم " + (i + 1), city: "الرياض", requestId: "race-stable-" + i })).stableId;
  manager.use(raceId);
  const raceOwner = await member(manager, "race-owner-" + i, "مالك التجربة", "owner");
  const a = await member(manager, "race-a-" + i, "الموظف الأول", "employee"), b = await member(manager, "race-b-" + i, "الموظف الثاني", "employee");
  await race(manager, a, b, raceOwner);
  console.log("✓ تحصيل متزامن واحد، وإعادة آمنة، ورفض كشف قديم دون تغيير");
}
async function main() {
  assertFinanceTrialPorts(ports);
  const errors: string[] = [];
  for (let i = 0; i < 2; i++) {
    try {
      await trial(i);
    }
    catch (error) {
      errors.push("إسطبل التجربة " + (i + 1) + " · " + error);
    }
  }
  if (errors.length)
    throw Error(errors.join("\n"));
}
main().then(() => process.exit(0)).catch(e => { console.error("فشل التدقيق المالي", e); process.exit(1); });
