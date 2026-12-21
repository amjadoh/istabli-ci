import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { ar } from "../src/i18n/ar";
import { en } from "../src/i18n/en";

// إسطبلي (قرار أمجد ٢٧ نوفمبر، وأُعيد التأكيد ٣٠ نوفمبر): لا نقطة في آخر العناوين ولا في السطر الصغير فوقها.
test("عناوين الصفحات وسطورها العلوية لا تنتهي بنقطة في اللغتين", () => {
  const source = readFileSync("src/App.tsx", "utf8");
  const keys = new Set<string>();
  for (const match of source.matchAll(/heading\(/g)) {
    const rest = source.slice(match.index! + match[0].length, match.index! + 500);
    let depth = 1, end = rest.length;
    for (let i = 0; i < rest.length; i++) {
      if (rest[i] === "(") depth++;
      else if (rest[i] === ")" && --depth === 0) { end = i; break; }
    }
    for (const key of rest.slice(0, end).matchAll(/message\("([A-Za-z0-9]+)"/g)) keys.add(key[1]);
  }
  assert.ok(keys.size >= 10, "تُقرأ مفاتيح العناوين من App.tsx");
  const dotted: string[] = [];
  for (const key of keys) for (const [lang, table] of [["ar", ar], ["en", en]] as const) {
    const value = String((table as Record<string, string>)[key] ?? "").trim();
    assert.ok(value, `${lang}:${key}`);
    if (/[.。]$/.test(value)) dotted.push(`${lang}:${key}`);
  }
  assert.deepEqual(dotted, []);
});
