import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";

test("عناوين الصفحات بلا نقطة في آخرها", () => {
  // إسطبلي: قرار أمجد ٢٠٢٦-١١-٢٧ (البند ٢ في ui-fixes-queue): «الإسطبل في لمحة.» و«الخدمات.» تُكتب بلا نقطة.
  const app = readFileSync("src/App.tsx", "utf8");
  const start = app.indexOf("const titles: Record<string, string> = {");
  assert.ok(start > 0, "لم أجد عناوين الصفحات");
  const block = app.slice(start, app.indexOf("};", start));
  const dotted = block.match(/"[^"]*\."/g) || [];
  assert.deepEqual(dotted, [], `عناوين بنقطة: ${dotted.join("، ")}`);
});
