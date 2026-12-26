// إسطبلي (D-138، ٢٤ ديسمبر ٢٠٢٦): الدفتر المستقل. أوامر عشوائية على إسطبل كامل، ودفتر يكتب القيود بنفسه من الأوامر، ومقارنة كل رقم بعد كل أمر.
// في كل تشغيل عدد قليل من التسلسلات. وقبل الدمج في شيء يمس الحسابات: LEDGER_SEEDS=200 LEDGER_FROM=1000 لهذا الملف وحده.
// اختلاف؟ الرسالة فيها رقم البذرة وآخر الأوامر: شغّلها وحدها بـ LEDGER_FROM=<البذرة> LEDGER_SEEDS=1.
import { test } from "node:test";
import assert from "node:assert/strict";
import { night, type Outcome } from "./independent-ledger/kit";
import { playRandom } from "./independent-ledger/random";
import { playFeeding } from "./independent-ledger/feeding";
import { playSessions } from "./independent-ledger/sessions";
import { playDue } from "./independent-ledger/due";
import { playKept, reached } from "./independent-ledger/kept";
import { playOwners } from "./independent-ledger/owners";
import { playPair } from "./independent-ledger/pair";

const FROM = Number(process.env.LEDGER_FROM || 1);
async function run(few: number, play: (seed: number) => Outcome | Promise<Outcome>, least: number) {
  const count = Number(process.env.LEDGER_SEEDS || few); let steps = 0, compared = 0;
  for (let seed = FROM; seed < FROM + count; seed++) { const x = await play(seed); steps += x.steps; compared += x.compared; }
  assert.ok(compared >= count * least, `مقارنات قليلة (${compared}): التسلسل لا يختبر شيئًا`);
  return `${count} تسلسل، ${steps} أمر، ${compared} مقارنة`;
}
test("كل رقم في التقرير والبطاقات والكشوف والملفات = الدفتر المستقل، بأوامر عادية", async (t) => { t.diagnostic(await run(6, (seed) => playRandom(seed), 2000)); });
test("ومع فتح أشهر وخروج ورجوع ونقل ملكية وتصحيح دفعات بكثرة", async (t) => { t.diagnostic(await run(8, (seed) => playRandom(seed, { heavy: true }), 2000)); });
test("«لا يُسترد شيء» ثم رجوع وإيقاف وإعادة بسعر آخر وخروج ثانٍ في الشهر نفسه (D-147)", async (t) => {
  t.diagnostic(await run(60, (seed) => playKept(seed), 10));
  t.diagnostic(JSON.stringify(reached)); assert.ok(Math.min(...Object.values(reached)) > 0 || Number(process.env.LEDGER_SEEDS || 60) < 40, JSON.stringify(reached));
});
test("ومع إرجاع بداية الحسابات، وأوامر بعد منتصف الليل، وملف Excel المنزّل", async (t) => {
  const play = async (seed: number) => { night.on = seed % 2 === 0; try { return await playRandom(seed, { moveStart: true, heavy: true, files: 0.02 }); } finally { night.on = false; } };
  // ثابتتان: عليهما ظهر أن بندًا بعد الشهر يُنقص مقدّمة المالك السابق في بطاقة شهر معاد فتحه.
  await play(118033); await play(116016);
  t.diagnostic(await run(4, play, 1500));
});
test("المخزون: تغذية كل يوم وجرد زائد وناقص وتصحيح شراء بكميته وسعره وخروج بأثر سابق", async (t) => { t.diagnostic(await run(12, (seed) => playFeeding(seed), 500)); });
test("الخدمات المجدولة وعدد المرات (D-142): خروج ورجوع وتأكيد وكميات وتسجيل يدوي وإيقاف وإعادة، وكل أمر يُقبل أو يُرفض بنص القاعدة", async (t) => {
  // البذرة 2 ثابتة: عليها ظهر أن الدفتر السابق كرّر خطأ التطبيق (مراجعة أسترا، 13).
  const reached: Record<string, number> = {}, play = (seed: number) => { const x = playSessions(seed); for (const [k, n] of Object.entries(x.reached)) reached[k] = (reached[k] || 0) + n; return x; };
  // والبذرة 193 ثابتة: تصل إلى تسجيل متأخر في شهر مقفل (D-112)، وهو نادر في التسلسلات العشوائية (3 من 251). و30: تأكيد موعد غطّاه تسجيل يدوي.
  play(2); play(193); play(30); t.diagnostic(await run(60, play, 60));
  t.diagnostic(JSON.stringify(reached)); assert.ok(Math.min(...Object.values(reached)) > 0 || Number(process.env.LEDGER_SEEDS || 60) < 60, JSON.stringify(reached));
});
test("المتأخر والمستحق والقادم والمقدّمة بمواعيدها", async (t) => { t.diagnostic(await run(12, (seed) => playDue(seed), 300)); });
test("على من كل مبلغ ومن يراه (T-153): رجوع الخيل وبيعه لثالث، وحجز مقسوم يُلغى ويُسجَّل من جديد، وبند يوم البيع قبله وبعده، ومبلغ قديم على مالك رجع إليه الخيل، وطلب إلغاء فُتح قبل النقل", async (t) => {
  const reached: Record<string, number> = {}, play = async (seed: number) => { const x = await playOwners(seed); for (const [k, n] of Object.entries(x.reached)) reached[k] = (reached[k] || 0) + n; return x; };
  // ثابتة، وكانت تختلف قبل أحكام 26 ديسمبر 5 إلى 10: 9 (بند يوم البيع)، 4 (مبلغ قديم على مالك رجع إليه الخيل)، 5 (إعادة البيع)، 2 (طلب خدمة وصل بعد البيع)، 12 (إيواء شهري).
  for (const seed of [9, 4, 5, 2, 12]) await play(seed);
  t.diagnostic(await run(20, play, 300)); t.diagnostic(JSON.stringify(reached)); assert.ok(Math.min(...Object.values(reached)) > 0, JSON.stringify(reached));
});
test("مصروف على خيلين (T-157): حصة كل خيل على من هي عليه بعد كل بيع وتصحيح، واسمه لصاحبه، وكل رفض بقاعدته", async (t) => {
  const reached: Record<string, number> = {}, play = async (seed: number) => { const x = await playPair(seed); for (const [k, n] of Object.entries(x.reached)) reached[k] = (reached[k] || 0) + n; return x; };
  t.diagnostic(await run(30, play, 300)); t.diagnostic(JSON.stringify(reached)); assert.ok(Math.min(...Object.values(reached)) > 0, JSON.stringify(reached));
});
