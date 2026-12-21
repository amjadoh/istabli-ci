export function androidTarget(type = "debug", allowLocalBuild) {
  if (allowLocalBuild !== "1") throw new Error("البناء يحتاج موافقة أمجد و ALLOW_LOCAL_BUILD=1");
  if (type === "play") return {
    distribution: "play", task: "bundleRelease", file: "bundle/release/app-release.aab",
  };
  if (type !== "debug" && type !== "release") throw new Error("الهدف debug أو release أو play");
  return {
    distribution: "direct", task: type === "release" ? "assembleRelease" : "assembleDebug",
    file: `apk/${type}/app-${type}.apk`,
  };
}
