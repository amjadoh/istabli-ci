import { language } from "./i18n";
/** إسطبلي (العطل 66): `dir=auto` يتجاوز ما بداخل bdi، فاسم أوله إنجليزي («Late cancellation fee: جولة») كان يُقلب في الواجهة الإنجليزية. */
const startsLatin = (text: string) => language === "en" && /^[^\p{L}]*[A-Za-z]/u.test(text);
/** Arabic text with an English word such as Walker keeps its order inside RTL. */
export function Bidi({ text }: { text: string }) {
  const parts = String(text).split(/([A-Za-z][A-Za-z0-9 .&'-]*[A-Za-z0-9]|[A-Za-z])/);
  return <bdi dir={startsLatin(String(text)) ? "ltr" : "auto"}>{parts.map((p, i) => (/[A-Za-z]/.test(p) ? <bdi key={i} dir="ltr">{p}</bdi> : p))}</bdi>;
}
