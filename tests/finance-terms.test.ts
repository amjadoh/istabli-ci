import {test} from "node:test";
import assert from "node:assert/strict";
import {readdirSync,readFileSync} from "node:fs";
import {FINANCE} from "../functions/src/finance-terms";
import {TERMS} from "../src/terms";
import {join} from "node:path";

test("أسماء الحسابات الملغاة لا تعود إلى الشاشات أو مساعدة التطبيق أو التنبيهات",()=>{
  const retired=["عليك الآن","استحق حتى اليوم","الرصيد القائم","صافي الشهر","منها تكاليف غير مسددة",
    "التزامات متأخرة من أشهر سابقة","سُدّد منه","إجمالي المستحقات","المتبقي على المالك","منه متأخر",
    "عليك حتى اليوم","باقٍ حتى اليوم","رصيد مقدم","إجمالي مبالغ التحصيل","رسوم الخدمات لهذا الشهر",
    "كشف حساب الخيل ودفعات المالك","إيراد كل خيل","قيمة التغذية","التغذية التقديرية","كشف الحساب وتسجيل دفعة","كشف الحساب والدفع","لم يستحق بعد"];
  const normalize=(text:string)=>text.normalize("NFC").replace(/[\u064b-\u065f]/g,"").replace(/\s+/g," ");
  function scan(dir:string) {
    for(const file of readdirSync(dir,{withFileTypes:true})){
      const name=join(dir,file.name);
      if(file.isDirectory())scan(name);
      else if(/\.(tsx?|jsx?|md|html|json)$/.test(name)) check(name);
    }
  }
  function check(file:string){
    const text=normalize(readFileSync(file,"utf8"));
    // إسطبلي: يُمنع الاسم المالي الملغى، وتبقى عبارات عامة مثل «أعد المحاولة لاحقًا» سليمة.
    if (/finance|account-ui|owner-collection|App\.tsx|tour-steps|follow-up-ui|statement-export|alerts|push-events/.test(file))
      assert.doesNotMatch(text, /لاحقا/u, file);
    assert.doesNotMatch(text, /["'`]لاحقا(?:["'`]|\s*[:(·]|\s*\$\{)/u, file);
    for(const term of retired) assert.doesNotMatch(text,new RegExp(normalize(term) + "(?![\\p{L}])","u"),file+" · "+term);
  }
  for(const [key,value] of Object.entries(FINANCE)) assert.equal(TERMS[key as keyof typeof FINANCE],value);
  scan("src");
  for(const path of ["functions/src/finance-terms.ts","functions/src/alerts.ts","functions/src/push-events.ts"])check(path);
});
