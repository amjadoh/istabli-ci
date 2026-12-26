/** إسطبلي (T-139): جدول الملف المطبوع. هنا حساب الأماكن وحده بلا رسم ولا مبالغ، فيُختبر بلا متصفح. `x` من حافة البداية (يمين في العربية). */
export type PrintColumn = { title: string; share: number; end?: boolean };
export type PrintFigure = { label: string; value: string; tone?: "bad" };
export type PrintBlock = { title?: string; figures?: PrintFigure[]; columns?: PrintColumn[]; rows?: string[][]; total?: PrintFigure };
export type PrintMark =
  | { kind: "text"; text: string; x: number; y: number; font: string; align: "start" | "end"; tone: "ink" | "muted" | "bad" }
  | { kind: "line"; y: number; strong: boolean }
  | { kind: "band"; y: number; height: number };
export const PRINT = { width: 1100, top: 290, bottom: 1590, line: 38, pad: 11, gap: 14 } as const;
const face = (weight: number, size: number) => `${weight} ${size}px "Readex Pro"`;
export const PRINT_FONT = { title: face(600, 32), key: face(600, 36), figure: face(600, 26), head: face(600, 22), cell: face(400, 24), number: face(600, 24) } as const;

/** يلف النص على المسافات بعرض `width`، وكلمة أطول من العمود تنقسم. لا يضغط الخط أبدًا (B-22). */
export function wrapText(text: string, width: number, font: string, measure: (text: string, font: string) => number): string[] {
  const lines: string[] = [];
  let line = "";
  for (let word of text.split(/[ \n\t]+/).filter(Boolean)) {
    if (line && measure(line + " " + word, font) <= width) { line += " " + word; continue; }
    if (line) lines.push(line);
    while (measure(word, font) > width && word.length > 1) {
      let cut = word.length - 1;
      while (cut > 1 && measure(word.slice(0, cut), font) > width) cut--;
      lines.push(word.slice(0, cut)); word = word.slice(cut);
    }
    line = word;
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}
/** صفحات الملف: كل صف كامل في صفحة واحدة، وعنوان الجدول وأعمدته تتكرر أعلى الصفحة التالية. */
export function layoutPrint(blocks: PrintBlock[], measure: (text: string, font: string) => number): PrintMark[][] {
  const pages: PrintMark[][] = [[]];
  let y: number = PRINT.top;
  const put = (mark: PrintMark) => { pages[pages.length - 1].push(mark); };
  const text = (value: string, x: number, at: number, font: string, align: "start" | "end" = "start", tone: "ink" | "muted" | "bad" = "ink") => { if (value) put({ kind: "text", text: value, x, y: at, font, align, tone }); };
  const room = (height: number, again?: () => void) => { if (y + height <= PRINT.bottom || !pages[pages.length - 1].length) return; pages.push([]); y = PRINT.top; again?.(); };
  for (const block of blocks) {
    const columns = block.columns || [], from = columns.map((_, i) => columns.slice(0, i).reduce((n, c) => n + c.share, 0) * PRINT.width);
    const heading = () => { if (block.title) for (const line of wrapText(block.title, PRINT.width, PRINT_FONT.title, measure)) { text(line, 0, y + 32, PRINT_FONT.title); y += 50; } };
    const head = () => {
      if (!columns.length) return;
      put({ kind: "band", y, height: 46 });
      columns.forEach((c, i) => text(c.title, c.end ? from[i] + c.share * PRINT.width - PRINT.gap : from[i] + PRINT.gap, y + 31, PRINT_FONT.head, c.end ? "end" : "start", "muted"));
      y += 46;
    };
    const figure = (f: PrintFigure, first: boolean) => {
      const font = first ? PRINT_FONT.key : PRINT_FONT.figure, value = measure(f.value, font), lines = wrapText(f.label, PRINT.width - value - 40, PRINT_FONT.figure, measure);
      const height = Math.max(first ? 54 : 42, lines.length * PRINT.line);
      room(height);
      lines.forEach((line, i) => text(line, 0, y + 30 + i * PRINT.line, PRINT_FONT.figure));
      text(f.value, PRINT.width, y + 32, font, "end", f.tone || "ink");
      y += height;
    };
    // العنوان مع أول سطر بعده: لا يبقى وحده آخر الصفحة.
    room(220); heading();
    (block.figures || []).forEach((f, i) => figure(f, i === 0));
    if (block.rows?.length) {
      if (block.figures?.length) y += 14;
      room(46 + PRINT.line + PRINT.pad * 2, heading); head();
      for (const row of block.rows) {
        const cells = columns.map((c, i) => c.end ? [row[i] || ""] : wrapText(row[i] || "", c.share * PRINT.width - PRINT.gap * 2, PRINT_FONT.cell, measure));
        const height = Math.max(...cells.map((lines) => lines.length)) * PRINT.line + PRINT.pad * 2;
        room(height, () => { heading(); head(); });
        cells.forEach((lines, i) => lines.forEach((line, n) => text(line, columns[i].end ? from[i] + columns[i].share * PRINT.width - PRINT.gap : from[i] + PRINT.gap,
          y + PRINT.pad + 27 + n * PRINT.line, columns[i].end ? PRINT_FONT.number : PRINT_FONT.cell, columns[i].end ? "end" : "start")));
        y += height;
        put({ kind: "line", y, strong: false });
      }
    }
    if (block.total) { room(64); put({ kind: "line", y: y + 2, strong: true }); y += 10; figure(block.total, true); }
    y += 34;
  }
  return pages;
}
