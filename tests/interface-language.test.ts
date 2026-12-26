import { ar } from "../src/i18n/ar";
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

test("Arabic interface copy and server messages use plain membership terms", () => {
  const violations: string[] = [];
  const forbidden = /صلاح(?:ية|يت|يات)|(?<![\p{Script=Arabic}])(?:[وفبكل]?ال|[وفبكل])?دور(?:ك|ها|هم|ه|ي)?(?![\p{Script=Arabic}])/u;
  for (const name of ["index.html", "android-native/app/src/main/res/values/strings.xml"]) {
    if (forbidden.test(readFileSync(name,"utf8"))) violations.push(name);
  }
  for (const dir of ["src", "functions/src"]) {
    for (const file of readdirSync(dir, { recursive:true, encoding:"utf8" }).filter(p => /\.tsx?$/.test(p))) {
      const name = join(dir, file);
      const source = ts.createSourceFile(name, readFileSync(name,"utf8"), ts.ScriptTarget.Latest, true);
      function visit(n: ts.Node) {
        if (ts.isStringLiteralLike(n) || ts.isJsxText(n) || ts.isTemplateMiddle(n) || ts.isTemplateHead(n) || ts.isTemplateTail(n)) {
          // إسطبلي: تغيّر عمدًا بقرار أمجد ٢٩ نوفمبر: «تم السداد» صار المعتمد، و«سُدد» و«الباقي على الملاك» ممنوعة، و«بالمرة» ممنوعة (تُقرأ «أبدًا»).
          // إسطبلي: قرار أمجد ٢٩ نوفمبر: الاسم المعتمد «دفعة مقدّمة». تُمنع «زيادة في السداد» و«رصيد مقدّم» و«مقدّم» وحدها.
          // إسطبلي (الجولة ٢٦): الاسم المعتمد «موعد استحقاق رسوم الإيواء: أول كل شهر (مقدّمًا)» يُستثنى بنصه الكامل فقط؛ «مقدّم» وحدها تبقى ممنوعة.
          if (/زيادة في السداد|الزيادة في السداد|رصيد مقدّ?م|الرصيد المقدّ?م|(?<![\p{L}])(?:ال)?مقدّ?م(?![\p{L}])/u.test(n.text.replace(/أول كل شهر \(مقدّمًا\)/g, ""))) violations.push(name);
          // إسطبلي: تسمّى حركة النقد في بطاقة الخيل الدفعات المستلمة.
          if (n.text.includes("تم تحصيله")) violations.push(name);
          // إسطبلي: يوحّد القاموس اسم المتبقي في رسائل الخادم والواجهة.
          if (/(?<![\p{L}])(?:و?ال)?(?:باقي|باقٍ|محصّل|محصل)(?![\p{L}])/u.test(n.text)) violations.push(name);
          const copy=n.text.replace(/نسبة التحصيل|تحصيل مستحقات الملاك/g,"");
          if (/(?:علف|أعلاف|الأكل|صاحب الإسطبل|مدير الإسطبل|نائب المدير|صاحب الخيل|الرصيد القائم|إجمالي المستحقات|المشتريات المخططة|التحصيل|المسترد من الملاك|مصروفات مستردة|وجبات الخيل|(?<![\p{Script=Arabic}])سُ?دد(?:\s+جزئي)?(?![\p{Script=Arabic}])|الباقي على الملاك|(?<![\p{Script=Arabic}])بالمرة(?![\p{Script=Arabic}])|المحصّل|دفع متأخرات|دفع جزئي|استحقاق الشهر|لم يستحق بعد|خيل متأخرة|الرصيد الموجود|ماذا تأكل|قريب[ً]?ا|(?<![\p{Script=Arabic}])(?:مشاهد|العميل|العامل|رابحة|خاسرة)(?![\p{Script=Arabic}]))/u.test(copy)) violations.push(name+":"+source.getLineAndCharacterOfPosition(n.getStart()).line);
          if (forbidden.test(n.text.normalize("NFC").replace(/[\u064b-\u065f\u0640]/g, ""))) {
            violations.push(name + ":" + (source.getLineAndCharacterOfPosition(n.getStart()).line + 1));
          }
        }
        ts.forEachChild(n, visit);
      }
      visit(source);
    }
  }
  assert.deepEqual(violations, []);
});

test("يتيح نموذج المصروف الأنواع المعتمدة ويربط الشراء بتبويب المخزون", () => {
  const source=readFileSync("src/App.tsx","utf8");
  const form=source.slice(source.indexOf("const expenseForm"),source.indexOf("const payExpense"));
  const renderedForm = form.replace(/message\("([\w]+)"\)/g, (_,key: keyof typeof ar) => ar[key]);
  // إسطبلي: نقرأ تسميات النموذج من القاموس العربي بعد نقل النصوص إليه.
  for (const label of ["الرواتب","التشغيل","مصروفات على المالك","مشتريات المخزون"]) assert.ok(renderedForm.includes(label),label);
  assert.match(form,/setExpenseTab\("stock"\)/);
  assert.match(form,/d.expenseKind === "owner_charge" \? "owner" : "stable"/);
});
