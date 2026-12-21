/** The Play provider exposes only files prepared for the Android share sheet. */
export function sharedFile(name: string, distribution = import.meta.env?.VITE_ANDROID_DISTRIBUTION) {
  return distribution === "play" ? { path: "shared/" + name, recursive: true } : { path: name };
}
