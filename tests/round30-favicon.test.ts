// إسطبلي (الجولة ٣٠، طلب أمجد): أيقونة تبويب المتصفح واضحة، من العلامة وحدها (الحصان داخل الحذوة بلا كتابة).
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { inflateSync } from "node:zlib";

const read = (path: string) => readFileSync(path, "utf8");

// قراءة مقاس PNG من ترويسته، وفك صوره داخل ico (كل صورة PNG أو BMP).
function pngInfo(buffer: Buffer) {
  assert.equal(buffer.toString("latin1", 1, 4), "PNG");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20), colorType: buffer[25] };
}
// أول بكسل وبكسل الوسط من PNG بعمق ٨ وRGBA (يكفي للتحقق من الشفافية في الزاوية وامتلاء الوسط).
function pngPixels(buffer: Buffer) {
  const { width, height, colorType } = pngInfo(buffer);
  assert.equal(colorType, 6, "RGBA");
  const chunks: Buffer[] = [];
  for (let at = 8; at < buffer.length;) {
    const length = buffer.readUInt32BE(at), type = buffer.toString("latin1", at + 4, at + 8);
    if (type === "IDAT") chunks.push(buffer.subarray(at + 8, at + 8 + length));
    at += 12 + length;
  }
  const raw = inflateSync(Buffer.concat(chunks)), stride = width * 4, rows: Buffer[] = [];
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)], line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let x = 0; x < stride; x++) {
      const left = x >= 4 ? line[x - 4] : 0, up = previous[x], corner = x >= 4 ? previous[x - 4] : 0;
      const p = left + up - corner, pa = Math.abs(p - left), pb = Math.abs(p - up), pc = Math.abs(p - corner);
      const add = [0, left, up, (left + up) >> 1, pa <= pb && pa <= pc ? left : pb <= pc ? up : corner][filter];
      line[x] = (line[x] + add) & 255;
    }
    rows.push(line);
    previous = line;
  }
  const at = (x: number, y: number) => [...rows[y].subarray(x * 4, x * 4 + 4)];
  return { width, height, at };
}

test("أيقونة التبويب: favicon.ico (١٦ و٣٢ و٤٨) وPNG بكل مقاس، مرتبطة في index.html، من العلامة بلا كتابة", () => {
  const html = read("index.html");
  assert.match(html, /<link rel="icon" href="\/favicon\.ico" sizes="16x16 32x32 48x48" \/>/);
  for (const size of [16, 32, 48]) assert.match(html, new RegExp(`<link rel="icon" href="/icons/favicon-${size}\\.png" sizes="${size}x${size}" type="image/png" />`));
  // الشعار الكامل المصغّر (فيه الكتابة) لم يعد أيقونة التبويب.
  assert.doesNotMatch(html, /rel="icon" href="\/icons\/icon-(?:32|64)\.png"/);
  // أيقونات التطبيق المعتمدة كما هي.
  assert.match(html, /<link rel="apple-touch-icon" href="\/icons\/icon-180\.png" \/>/);
  for (const size of [16, 32, 48]) {
    const file = `public/icons/favicon-${size}.png`;
    assert.ok(existsSync(file), file);
    const png = pngPixels(readFileSync(file));
    assert.deepEqual([png.width, png.height], [size, size], file);
    // زاوية مستديرة شفافة، ووسطها معتم (الحصان داخل الحذوة يملأ المربع).
    assert.ok(png.at(0, 0)[3] <= 16, `${file}: الزاوية`);
    assert.equal(png.at(size >> 1, size >> 1)[3], 255, `${file}: الوسط`);
    // داخل الحذوة فوق كتف الحصان: لون القهوة المعتمد (#1E140C في العلامة الداكنة) لا أسود، والحصان فاتح تحته: تباين واضح.
    const light = (pixel: number[]) => (pixel[0] + pixel[1] + pixel[2]) / 3;
    const inside = png.at(Math.round(size * 0.28), Math.round(size * 0.38));
    assert.ok([30, 20, 12].every((value, index) => Math.abs(inside[index] - value) <= 6), `${file}: خلفية الحذوة ليست بلون القهوة ${inside}`);
    assert.ok(light(png.at(Math.round(size * 0.55), Math.round(size * 0.75))) > 170, `${file}: الحصان ليس فاتحًا`);
  }
  // ico فيه المقاسات الثلاثة بالضبط.
  const ico = readFileSync("public/favicon.ico");
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1, "نوع ico");
  const count = ico.readUInt16LE(4);
  const sizes = Array.from({ length: count }, (_, index) => ico[6 + index * 16] || 256).sort((a, b) => a - b);
  assert.deepEqual(sizes, [16, 32, 48]);
  assert.ok(ico.length < 40_000, "favicon.ico كبير");
  // المولّد يصنعها من العلامة الداكنة (لا الشعار بالكتابة) ويمكن تشغيله لها وحدها.
  const script = read("scripts/make-identity-assets.py");
  assert.match(script, /def favicon_image\(size\):[\s\S]*?mark-dark-1024\.webp/);
  assert.match(script, /FAVICON_SIZES = \(16, 32, 48\)/);
  assert.match(script, /if sys\.argv\[1:\] == \["favicon"\]:/);
});
