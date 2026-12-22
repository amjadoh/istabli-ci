/** Arabic text with an English word such as Walker keeps its order inside RTL. */
export function Bidi({ text }: { text: string }) {
  const parts = String(text).split(/([A-Za-z][A-Za-z0-9 .&'-]*[A-Za-z0-9]|[A-Za-z])/);
  return <bdi dir="auto">{parts.map((p, i) => (/[A-Za-z]/.test(p) ? <bdi key={i} dir="ltr">{p}</bdi> : p))}</bdi>;
}
