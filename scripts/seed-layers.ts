// إسطبلي (المرحلة ٣): بيانات العرض المصطنعة لطبقات ما قبل الدخول، عبر وظائف الخادم نفسها وبحسابات Google مصطنعة.
//   • «إسطبل الريان» (إسطبل العرض): صفحته العامة منشورة، فيجرَّب الانضمام كزائر وطلب الإيواء منها.
//   • إسطبل ثانٍ «مربط الصافنات» (جدة): منشور بشارة وخدمة زيارة مجانية.
//   • إسطبل ثالث «إسطبل النخبة» (الدمام): صفحته بانتظار مراجعة مشرف المنصة.
//   • مشرف المنصة (حسابه في functions/.env.demo-stables) يعتمد الصفحتين، وبلاغ مصطنع في وارده.
// آمن لإعادة التشغيل: كل خطوة تُفحص حالتها أولاً، ومعرّفات الطلبات ثابتة.
import { readFile } from "node:fs/promises";
import { signIn, type Client } from "./emulator-client";
import { doc, getDoc } from "firebase/firestore";
import { replay } from "./trial/finance-replay";
import { businessDay } from "../functions/src/dates";
import { shiftMonth } from "../tests/sim/finance-events";
import { DEMO_ACCOUNTS } from "../src/demo-accounts";

// مديرا الإسطبلين الإضافيين: حسابان مصطنعان بلا زر دخول (يُدخل بهما من زر Google في العرض).
export const SEED_MANAGERS = {
  safinat: { sub: "seed-manager-safinat", email: "safinat@demo.example", name: "نورة الشمري" },
  nukhba: { sub: "seed-manager-nukhba", email: "nukhba@demo.example", name: "سلمان الحربي" },
};
export const SEED_STABLES = { safinat: "مربط الصافنات", nukhba: "إسطبل النخبة" };

async function seedImages(manager:Client, logo:string, cover:string) {
  for (const [kind,file] of [["logo",logo],["cover",cover]]) {
    if ((await getDoc(doc(manager.db,manager.path("files/"+kind)))).exists()) continue;
    const bytes = await readFile(new URL("../public/brand/"+file+".jpg",import.meta.url));
    await manager.call("stableImage",{kind,image:"data:image/jpeg;base64,"+bytes.toString("base64")});
  }
}

async function publish(manager: Client, platform: Client, description: string, options: { publishWhatsapp?: boolean; website?: string; reception?:string } = {}) {
  const info = await manager.call("stablePage", { action: "get" });
  if (info.page.live) return false;
  if (info.page.request?.status !== "pending") {
    await manager.call("stablePage", { action: "save", description, reception:options.reception || "open", publishWhatsapp: options.publishWhatsapp === true, website: options.website || "" });
    await manager.call("stablePage", { action: "submit" });
  }
  const pending = (await manager.call("stablePage", { action: "get" })).page.request;
  await platform.call("platformAdmin", { action: "decide", stableId: manager.stableId, version: pending.version, approve: true });
  return true;
}

async function seedHistory(manager: Client, key: string, name: string) {
  if ((await getDoc(doc(manager.db,manager.path("activities/seed-history-complete")))).exists()) return;
  const account = await signIn({sub:"seed-"+key+"-boarder",email:"boarder-"+key+"@demo.example",name},manager.stableId);
  if (!(await getDoc(doc(manager.db, manager.path("users/"+account.uid)))).exists())
    await manager.call("manageMember",{action:"create",data:{email:account.email,displayName:name,phoneNumber:"0550000041",role:"owner"}});
  const today = businessDay(new Date().toISOString());
  await replay(shiftMonth(today.slice(0,7),-2),today,79,manager,account,false,3,undefined,undefined,true);
  await manager.op("finance.rollover","history-complete");
}

export async function seedLayers(founder: Client) {
  const platform = await signIn(DEMO_ACCOUNTS.find((a) => a.sub === "demo-platform")!);
  // ١) إسطبل العرض: صفحة عامة منشورة برقم واتساب (باختيار مديره).
  await seedImages(founder,"tiles/horse","tiles/rider");
  await publish(founder, platform, "إسطبل عائلي شمال الرياض، يستقبل الخيل العربية للإيواء والتدريب. حظائر مظللة ومكيفة، وميدان رملي مضاء للتمرين المسائي، وطبيب بيطري يزور أسبوعيًا. نقدم دروس ركوب للمبتدئين والأطفال بإشراف مدرب معتمد.", { publishWhatsapp: true });

  // ٢) مربط الصافنات: منشور، بخدمة زيارة مجانية وشارة تعريفية.
  const safinat = await signIn(SEED_MANAGERS.safinat);
  safinat.use((await safinat.call("createStable", { requestId: "seed-stable-safinat", name: SEED_STABLES.safinat, city: "جدة", district: "أبحر" })).stableId);
  await safinat.call("ensureProfile", {});
  await safinat.op("service.save", "safinat-visit", {
    kind: "booking", name: "زيارة المربط", description: "جولة في المربط والتعرف على الخيل", duration: 30, breakMinutes: 0,
    days: [0, 1, 2, 3, 4, 5, 6], from: "16:00", to: "21:00", capacity: 5, visitorPrice: 0, ownerFree: true, ownerPrice: 0,
    policy: { freeHours: 2, noShow: "none" },
  });
  await seedImages(safinat,"hero","tiles/stable");
  await seedHistory(safinat,"safinat","مالك خيل الصافنات");
  if (await publish(safinat, platform, "مربط متخصص في الخيل العربية الأصيلة، يجمع الإيواء والعناية اليومية والتجهيز للبطولات. نوفر برنامج تغذية لكل خيل، وتشبيهًا وتدريبًا على المشي، وتقارير شهرية واضحة لملاك الخيل عن التغذية والتكاليف.", {reception:"wait"}))
    await platform.call("platformAdmin", { action: "badges", stableId: safinat.stableId, badges: ["شريك التجربة"] });


  const nukhba = await signIn(SEED_MANAGERS.nukhba);
  nukhba.use((await nukhba.call("createStable", { requestId: "seed-stable-nukhba", name: SEED_STABLES.nukhba, city: "الدمام" })).stableId);
  await nukhba.call("ensureProfile", {});
  await seedImages(nukhba,"tiles/rider","mare");
  await seedHistory(nukhba,"nukhba","مالك خيل النخبة");
  const page = (await nukhba.call("stablePage", { action: "get" })).page;
  if (!page.live && page.request?.status !== "pending") {
    await nukhba.call("stablePage", { action: "save", reception:"open", description: "إسطبل للفروسية والتدريب في الشرقية. جلسات ركوب فردية وجماعية للكبار والصغار، وميدان قفز، وإيواء شهري بأسعار واضحة. احجز موعدك من التطبيق، ويصلك التأكيد من الإسطبل مباشرة.", publishWhatsapp: false, website: "" });
    await nukhba.call("stablePage", { action: "submit" });
  }

  // ٤) بلاغ مصطنع في وارد المشرف (معرّفه ثابت فلا يتكرر).
  await founder.call("reportProblem", { kind: "problem", destination: "platform", stableId: founder.stableId, requestId: "seed-report-1", text: "صورة الغلاف لا تظهر عندي في صفحة أحد الإسطبلات.", path: "/stables" });
  console.log(`✓ الطبقات: «إسطبل الريان» و«${SEED_STABLES.safinat}» منشوران، «${SEED_STABLES.nukhba}» بانتظار المراجعة، وبلاغ في وارد مشرف المنصة`);
  return { safinat: safinat.stableId, nukhba: nukhba.stableId };
}
