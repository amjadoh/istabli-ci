import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";

test("تلتزم نصوص التطبيق والخادم باسم الإسطبل وصفة مالكه", () => {
  function check(dir: string) {
    for (const file of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, file.name);
      if (file.isDirectory()) { check(path); continue; }
      const source = readFileSync(path, "utf8");
      const normalized = source.normalize("NFD").replace(/[\p{M}ـ]/gu, "");
      assert.doesNotMatch(normalized, /(?:ال|لل)اثيل|al[-_ ]?atheel/i, path);
      if (!/\.tsx?$/.test(file.name)) continue;
      const tree = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
      function visit(node: ts.Node) {
        if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node) || ts.isJsxText(node))
          assert.doesNotMatch(node.text, /(?:ال|لل)مدير/, path);
        ts.forEachChild(node, visit);
      }
      visit(tree);
    }
  }
  check("src");
  check("functions/src");
});
