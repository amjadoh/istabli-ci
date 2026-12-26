import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { landingImage } from "../src/landing-image";

// إسطبلي: صور شرائح الترحيب على الجوال (public/tour) تُلتقط من التطبيق الحالي بالسكربت scripts/tour-shots.mjs.
// هذا الفحص يضمن أن كل صورة تستعملها شاشة الترحيب موجودة باللغتين (بعد بدائل landing-image.ts)، بمقاسها وصيغتها، وبحجم معقول.
const { TOUR_FILES, jpegSize } = await import(new URL("../scripts/tour-shots.mjs", import.meta.url).href);
/** الصور التي تعرضها شاشة الترحيب (src/landing.tsx). */
const USED = ["stable-home", "stable-horses", "stable-feed", "stable-expenses", "stable-collect", "visitor-stable", "owner-home", "owner-horses", "owner-account", "visitor-directory"];
const LIMIT = 250 * 1024;

test("شاشة الترحيب تستعمل الصور العشر نفسها", () => {
  const source = readFileSync("src/landing.tsx", "utf8");
  const named = [...source.matchAll(/image: "([\w-]+)"/g)].map((match) => match[1]);
  assert.deepEqual([...new Set(named)].sort(), [...USED].sort());
});

test("صور public/tour: كل صورة موجودة باللغتين بعد البدائل، وبحجم معقول", () => {
  for (const name of USED) {
    for (const language of ["ar", "en"] as const) {
      // pending=false: ما تعرضه الشاشة حين تكون لقطات التعليمات الإنجليزية مكتملة؛ والقيمة الحالية أيضًا.
      for (const src of [landingImage(name, language, false), landingImage(name, language)]) {
        const file = "public" + src;
        assert.ok(existsSync(file), `${name} (${language}): ${file} غير موجود`);
        const bytes = readFileSync(file);
        assert.ok(bytes.length > 8000 && bytes.length <= LIMIT, `${file}: ${bytes.length} بايت`);
      }
    }
  }
});

test("صور public/tour: الأسماء والصيغة والمقاسات كما يولّدها السكربت، بلا ملفات زائدة", () => {
  for (const language of ["ar", "en"] as const) {
    const set = TOUR_FILES[language];
    assert.deepEqual(readdirSync(set.dir).filter((file: string) => file.endsWith(".jpg")).sort(), set.names.map((name: string) => name + ".jpg").sort(), set.dir);
    for (const name of set.names) {
      const bytes = readFileSync(`${set.dir}/${name}.jpg`);
      assert.deepEqual(jpegSize(bytes), name.startsWith("visitor-") ? set.tall : set.size, `${set.dir}/${name}.jpg`);
      assert.ok(bytes.length <= LIMIT, `${name}: ${bytes.length} بايت`);
    }
  }
  // الإنجليزية: الملفات الأربعة التي تصلها landing-image.ts فقط (الباقي من لقطات التعليمات).
  assert.deepEqual([...TOUR_FILES.en.names].sort(), USED.filter((name) => landingImage(name, "en", false).startsWith("/tour/en/")).sort());
  assert.deepEqual([...TOUR_FILES.ar.names].sort(), [...USED].sort());
});
