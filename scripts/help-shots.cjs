const fs = require("node:fs");
const path = require("node:path");
const lessons = require("../src/help-lessons.json");
const limit = 120 * 1024;
const viewport = { width:390, height:844 };
const root = path.resolve(__dirname, "..");

function tapPoint(box) {
  const x = (box.x + box.width / 2) / viewport.width * 100;
  const y = (box.y + box.height / 2) / viewport.height * 100;
  if (!(box.width > 0 && box.height > 0 && x >= 0 && x <= 100 && y >= 0 && y <= 100))
    throw Error("موضع الزر خارج الصورة");
  return { x, y };
}
function locator(page, spec) {
  if (spec.startsWith("css:")) return page.locator(spec.slice(4)).first();
  if (spec.startsWith("text:")) return page.getByText(spec.slice(5),{exact:true}).first();
  return page.getByRole("button",{name:spec,exact:true}).first();
}
async function capture() {
  const {startVite,launchBrowser} = require("./ui-harness.cjs");
  const base = process.env.QA_BASE_URL || "http://127.0.0.1:24174";
  if (!["localhost","127.0.0.1"].includes(new URL(base).hostname)) throw Error("التقاط الصور من بيئة الفحص المحلية فقط");
  const folder = path.join(root,"public","help");
  fs.mkdirSync(folder,{recursive:true});
  const server = await startVite(base,"/tests/ui/app.html");
  let browser;
  const points = {};
  const images = new Map();
  try {
    browser = await launchBrowser();
    // إسطبلي: تسخين الخادم بمهلة واسعة قبل الالتقاط، حتى لا تتجاوز أول صفحة مهلتها أثناء تحويل الملفات أول مرة.
    { const warm = await browser.newPage(); await warm.goto(base+"/tests/ui/app.html", {timeout:300000}); await warm.close(); }
    for (const language of ["ar","en"]) for (const role of new Set(lessons.flatMap(row=>row.roles))) {
      const page = await browser.newPage({locale:language, viewport, deviceScaleFactor:1, colorScheme:"light", reducedMotion:"reduce"});
      await page.clock.setFixedTime(new Date("2026-11-29T09:00:00+03:00"));
      await page.route("**/*", r=>new URL(r.request().url()).origin===new URL(base).origin?r.continue():r.abort());
      await page.addInitScript(version=>{
        localStorage.setItem("stables.theme","light");
        localStorage.setItem("stables.release.read."+version,"yes");
      },require("../package.json").version);
      const client = await page.context().newCDPSession(page);
      for (const row of lessons.filter(r=>r.roles.includes(role))) {
        const key=language+"/"+role+"-"+row.id;
        const localized=language==="en"?row.en:row;
        try {
          await page.goto(base+"/tests/ui/app.html?scenario=services&audit=1&helpShots=1&role="+role);
          await page.locator('[data-tour-tab="'+row.tab+'"]').click();
          for (const step of localized.steps) await locator(page,step).click();
          // إسطبلي (الجولة ٢٥): «الإشعارات» اسم الجرس في الرأس وعنصر قائمة الحساب معًا. إن فتحت الخطوات قائمة الحساب فالهدف فيها
          // (الجرس تحت خلفية القائمة ولا يُضغط)، وإلا ففي الصفحة كلها كما كان.
          const menu=page.locator(".account-popover");
          const target=locator(await menu.isVisible() ? menu : page,localized.target);
          await target.waitFor();
          await page.evaluate(()=>document.fonts.ready.then(()=>true));
          await target.evaluate(el=>el.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
          await target.click({trial:true});
          const box=await target.boundingBox();
          const point=tapPoint(box);
          let bytes;
          for (const quality of [80,65,50,35]) {
            const shot=await client.send("Page.captureScreenshot",{format:"webp",quality,fromSurface:true,captureBeyondViewport:false});
            bytes=Buffer.from(shot.data,"base64");
            if (bytes.length <= limit) break;
          }
          if(bytes.length>limit) throw Error("تجاوزت الصورة الحد المعتمد");
          images.set(key,bytes);
          points[key]=point;
        } catch(error) {throw new Error(key+": "+error.message,{cause:error});}
      }
      await page.close();
    }
    // إسطبلي: صور شرائح الترحيب (public/tour) لم تعد تُلتقط هنا من بيانات الفحص. يلتقطها scripts/tour-shots.mjs على المحاكي بالبيانات التسويقية، حتى لا تُستبدل بصور قديمة أو مصطنعة.
    for (const language of ["ar","en"]) fs.mkdirSync(path.join(folder,language),{recursive:true});
    for (const [key,bytes] of images) fs.writeFileSync(path.join(folder,key+".webp"),bytes);
    fs.writeFileSync(path.join(root,"src/help-captures.json"),JSON.stringify({pending:false,points},null,2)+"\n");
  } finally { await browser?.close(); server?.kill(); }
}
module.exports={tapPoint,limit};
if(require.main===module) capture().catch(e=>{console.error(e);process.exitCode=1;});
