import brand from "../brand.json";

/** الاسم الظاهر والألوان: من ملف واحد (brand.json). لا تكتب الاسم في مكان آخر. */
export const BRAND = brand as { name: string; latinName: string; tagline: string; logo: string; colors: Record<string, Record<string, string>> };
