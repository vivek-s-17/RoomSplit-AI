export interface OcrLine {
  text: string;
  frame: { top: number; left: number; height: number };
}

/**
 * ML Kit returns "Basmati Rice" and "450.00" as separate lines when a receipt is laid out in columns.
 * Rebuild printed rows by grouping lines whose vertical centres line up, then ordering them left to right.
 */
export function linesToRows(lines: OcrLine[]): string {
  const items = lines.filter((l) => l.text.trim()).map((l) => ({ ...l, cy: l.frame.top + l.frame.height / 2 }));
  items.sort((a, b) => a.cy - b.cy);

  const rows: (typeof items)[] = [];
  for (const l of items) {
    const row = rows[rows.length - 1];
    if (row) {
      const cy = row.reduce((s, r) => s + r.cy, 0) / row.length;
      const h = Math.min(l.frame.height, ...row.map((r) => r.frame.height));
      if (Math.abs(l.cy - cy) <= h * 0.6) {
        row.push(l);
        continue;
      }
    }
    rows.push([l]);
  }
  return rows.map((r) => r.sort((a, b) => a.frame.left - b.frame.left).map((l) => l.text.trim()).join('   ')).join('\n');
}
