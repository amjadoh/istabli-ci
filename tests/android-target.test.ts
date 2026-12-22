import test from "node:test";
import assert from "node:assert/strict";
const { androidTarget } = await import(new URL("../scripts/android-target.mjs", import.meta.url).href);
test("store bundle uses the release task and output", () => {
  assert.deepEqual(androidTarget("play","1"), { distribution:"play", task:"bundleRelease", file:"bundle/release/app-release.aab" });
});
test("direct targets keep both APK paths", () => {
  for (const [type, task] of [["debug", "assembleDebug"], ["release", "assembleRelease"]]) {
    assert.deepEqual(androidTarget(type, "1"), {distribution:"direct", task, file:`apk/${type}/app-${type}.apk`});
  }
});
test("all targets require the build flag and reject unknown targets", () => {
  for (const type of ["debug","release","play"]) assert.throws(() => androidTarget(type, undefined), /ALLOW_LOCAL_BUILD/);
  assert.throws(() => androidTarget("other","1"));
});
