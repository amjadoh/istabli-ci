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
