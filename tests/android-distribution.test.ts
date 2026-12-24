import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
const src = "android-native/app/src/";
const read = (path: string) => readFileSync(path, "utf8");
for (const distribution of ["play", "direct"]) {
  test(distribution + " Android sources and manifest", () => {
    const direct = distribution === "direct";
    const manifest = read(src + "main/AndroidManifest.xml") + read(src + distribution + "/AndroidManifest.xml");
    const java = "/java/com/stablesplatform/app/";
    assert.equal(manifest.includes("android.permission.REQUEST_INSTALL_PACKAGES"), direct);
    assert.equal(manifest.includes("@xml/file_paths"), direct);
    assert.equal(existsSync(src + "main" + java + "AppUpdaterPlugin.java"), false);
    assert.equal(existsSync(src + distribution + java + "AppUpdaterPlugin.java"), direct);
    const activity = read(src + distribution + java + "MainActivity.java");
    assert.equal(activity.includes("registerPlugin(AppUpdaterPlugin.class)"), direct);
    assert.ok(activity.includes("registerPlugin(SessionRenewPlugin.class)"));
    assert.ok(activity.includes("registerPlugin(PushDetachPlugin.class)"));
    const gradle = read("android-native/app/build.gradle");
    assert.ok(gradle.includes("System.getenv('VITE_ANDROID_DISTRIBUTION') ?: 'direct'"));
    assert.ok(gradle.includes('main.java.srcDir "src/${distribution}/java"'));
    assert.ok(gradle.includes('main.res.srcDir "src/${distribution}/res"'));
    for (const build of ["debug","release"]) {
      assert.ok(gradle.includes(build + '.manifest.srcFile "src/${distribution}/AndroidManifest.xml"'));
    }
    assert.ok(read("scripts/android-native.mjs").includes("VITE_ANDROID_DISTRIBUTION: target.distribution"));
    assert.ok(read("src/updates.tsx").includes('directBuild ? registerPlugin<UpdaterPlugin>("AppUpdater") : undefined'));
    assert.ok(read("src/updates.tsx").includes('VITE_ANDROID_DISTRIBUTION !== "play"'));
  });
}

test("the Play sharing provider can expose exports and attachments only from their subdirectory", async () => {
  const {sharedFile} = await import("../src/shared-file");
  const xml = read(src + "play/res/xml/share_paths.xml");
  assert.match(xml, /<cache-path name="shared_exports" path="shared\/"\s*\/>/);
  assert.doesNotMatch(xml, /external-path|path="\."/);
  assert.deepEqual(sharedFile("report.xlsx","play"), {path:"shared/report.xlsx", recursive:true});
  assert.deepEqual(sharedFile("report.xlsx","direct"), {path:"report.xlsx"});
  assert.ok(read("src/export.ts").includes("...sharedFile(name)"));
  assert.equal(read("src/feedback.tsx").match(/\.\.\.sharedFile\(/g)?.length, 2);
});
