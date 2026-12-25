// إسطبلي (D-023، T-092، قرار أمجد ٢١ ديسمبر): «شيله لين نحدد»: نص «مجاني خلال فترة الإطلاق» ما يطلع في التطبيق ولا الموقع.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const files = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? files(p) : /\.(tsx?|html|json|webmanifest)$/.test(f) ? [p] : [];
});

test("D-023: لا «فترة الإطلاق» في نصوص التطبيق والموقع", () => {
  const hits = [...files("src"), ...files("public"), "index.html"]
    .filter((p) => /فترة الإطلاق|launch period/i.test(readFileSync(p, "utf8")));
  assert.deepEqual(hits, []);
});
