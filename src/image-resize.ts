// إسطبلي (المرحلة ٣): تصغير الصورة في المتصفح قبل إرسالها للخادم (لا خدمة تخزين ملفات).
// الناتج JPEG أو WebP أو PNG لا يتجاوز الحد، والخادم يعيد فحص الحجم والنوع الفعلي.
import { LAYER_LIMITS } from "../functions/src/layer-text";
import { dataUrlBytes, fitWithin } from "./layer-links";

const ACCEPTED = ["image/jpeg", "image/png", "image/webp"];
export const IMAGE_ACCEPT = ACCEPTED.join(",");

function load(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file), image = new Image();
    image.onload = () => { URL.revokeObjectURL(url); resolve(image); };
    image.onerror = () => { URL.revokeObjectURL(url); reject(new Error("تعذر قراءة الصورة؛ اختر صورة JPG أو PNG أو WebP")); };
    image.src = url;
  });
}
/** يصغّر الصورة حتى لا يتجاوز أطول ضلع maxSide ولا حجمها الحد، ويعيدها data URL. */
export async function resizeImage(file: File, maxSide = 512): Promise<string> {
  if (!ACCEPTED.includes(file.type)) throw new Error("اختر صورة JPG أو PNG أو WebP");
  if (file.size > 15 * 1024 * 1024) throw new Error("الصورة كبيرة جدًا؛ اختر صورة أصغر من 15 ميجابايت");
  const image = await load(file);
  // الشعار الشفاف يبقى PNG إن كان صغيراً؛ وإلا JPEG بخلفية بيضاء وجودة تنزل حتى يدخل الحد.
  for (const side of [maxSide, Math.round(maxSide * 0.75), Math.round(maxSide * 0.5)]) {
    const size = fitWithin(image.naturalWidth, image.naturalHeight, side);
    const canvas = document.createElement("canvas");
    canvas.width = size.width; canvas.height = size.height;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("تعذر تجهيز الصورة في هذا المتصفح");
    if (file.type === "image/png") {
      context.drawImage(image, 0, 0, size.width, size.height);
      const png = canvas.toDataURL("image/png");
      if (dataUrlBytes(png) <= LAYER_LIMITS.imageBytes) return png;
      context.clearRect(0, 0, size.width, size.height);
    }
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, size.width, size.height);
    context.drawImage(image, 0, 0, size.width, size.height);
    for (const quality of [0.86, 0.74, 0.6, 0.45]) {
      const jpeg = canvas.toDataURL("image/jpeg", quality);
      if (jpeg.startsWith("data:image/jpeg") && dataUrlBytes(jpeg) <= LAYER_LIMITS.imageBytes) return jpeg;
    }
  }
  throw new Error("تعذر تصغير الصورة للحجم المطلوب؛ اختر صورة أبسط");
}
