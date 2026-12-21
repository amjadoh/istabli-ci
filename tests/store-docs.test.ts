import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
for (const name of ["الدليل","الحالة"]) test("Android build instructions in " + name, () => {
  const section = readFileSync("docs/" + name + ".md","utf8").split("## الجولة ١٨")[1].split(/\n## /)[0];
  for (const token of ["android-native/","direct","ALLOW_LOCAL_BUILD=1 node scripts/android-native.mjs play","bundle/release/app-release.aab","REQUIRE_STORE_READY=1"]) assert.ok(section.includes(token),token);
});
