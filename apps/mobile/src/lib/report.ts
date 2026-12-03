// Month report: PDF html, Excel workbook and a short text for WhatsApp. Pure, no I/O.
// Money stays in integer paise and is turned into text only here.
import { zipSync, strToU8 } from 'fflate';
import { formatPaise } from '@roomsplit/expense-core';

export interface ReportData {
  roomName: string;
  monthLabel: string;
  totalPaise: number;
  categories: { category: string; paise: number }[];
  people: { name: string; paidPaise: number; sharePaise: number }[];
  expenses: { date: string; name: string; category: string; paidBy: string; paise: number }[];
  transfers: { from: string; to: string; paise: number; status: string }[];
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

/** Names and expense titles are typed by users: escape everything that goes into html or xml. */
export function escapeXml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

export function plainAmount(paise: number): string {
  const neg = paise < 0;
  const a = Math.abs(paise);
  return `${neg ? '-' : ''}${Math.floor(a / 100)}.${String(a % 100).padStart(2, '0')}`;
}

export function buildReportHtml(r: ReportData): string {
  const e = escapeXml;
  const rows = (items: string[][], head: string[]) =>
    `<table><tr>${head.map((h) => `<th>${e(h)}</th>`).join('')}</tr>${items.map((row) => `<tr>${row.map((c, i) => `<td${i === row.length - 1 && /^₹/.test(c) ? ' class="n"' : ''}>${e(c)}</td>`).join('')}</tr>`).join('')}</table>`;
  return `<!doctype html><html><head><meta charset="utf-8"><title>${e(r.roomName)} ${e(r.monthLabel)}</title>
<style>body{font-family:Arial,sans-serif;color:#17231e;padding:24px}h1{font-size:22px;margin:0}h2{font-size:15px;margin:22px 0 6px}
table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:5px 6px;border-bottom:1px solid #d9d1c1}.n{text-align:right}th:last-child{text-align:right}
.total{font-size:26px;margin:6px 0}</style></head><body>
<h1>${e(r.roomName)}</h1><div>${e(r.monthLabel)}</div><div class="total">${e(formatPaise(r.totalPaise))}</div>
<h2>By category</h2>${rows(r.categories.map((c) => [cap(c.category), formatPaise(c.paise)]), ['Category', 'Amount'])}
<h2>Paid and share</h2>${rows(r.people.map((p) => [p.name, formatPaise(p.paidPaise), formatPaise(p.sharePaise)]), ['Member', 'Paid', 'Share'])}
<h2>Who pays whom</h2>${r.transfers.length ? rows(r.transfers.map((t) => [t.from, t.to, t.status.replace('_', ' '), formatPaise(t.paise)]), ['From', 'To', 'Status', 'Amount']) : '<div>No settlement prepared for this month.</div>'}
<h2>Expenses</h2>${rows(r.expenses.map((x) => [x.date, x.name, cap(x.category), x.paidBy, formatPaise(x.paise)]), ['Date', 'Expense', 'Category', 'Paid by', 'Amount'])}
</body></html>`;
}

/** Short text for WhatsApp or any share sheet. */
export function buildShareText(r: ReportData): string {
  const lines = [`${r.roomName}, ${r.monthLabel}`, `Total spent: ${formatPaise(r.totalPaise)}`];
  if (r.transfers.length) {
    lines.push('', 'Who pays whom:');
    for (const t of r.transfers) lines.push(`${t.from} pays ${t.to} ${formatPaise(t.paise)}${t.status === 'confirmed' ? ' (paid)' : ''}`);
  } else {
    lines.push('', 'No settlement prepared yet.');
  }
  lines.push('', 'Sent from RoomSplit AI');
  return lines.join('\n');
}

// ---------------------------------------------------------------- xlsx (minimal OOXML, no dependency beyond fflate)
type Cell = string | { amountPaise: number };
const col = (i: number) => String.fromCharCode(65 + i); // shortcut: A..Z only, sheets here have at most 6 columns

function sheetXml(rows: Cell[][]): string {
  const body = rows
    .map((row, ri) => `<row r="${ri + 1}">${row.map((c, ci) => {
      const ref = `${col(ci)}${ri + 1}`;
      // Strings are inline and never evaluated, so a name like "=1+1" stays text. Amounts are decimal text in rupees, not floats.
      return typeof c === 'string' ? `<c r="${ref}" t="inlineStr"><is><t xml:space="preserve">${escapeXml(c)}</t></is></c>` : `<c r="${ref}"><v>${plainAmount(c.amountPaise)}</v></c>`;
    }).join('')}</row>`)
    .join('');
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
}

export function buildXlsx(r: ReportData): Uint8Array {
  const sheets: { name: string; rows: Cell[][] }[] = [
    { name: 'Summary', rows: [
      ['Room', r.roomName], ['Month', r.monthLabel], ['Total (INR)', { amountPaise: r.totalPaise }], [],
      ['Category', 'Amount (INR)'], ...r.categories.map((c): Cell[] => [cap(c.category), { amountPaise: c.paise }]), [],
      ['Member', 'Paid (INR)', 'Share (INR)'], ...r.people.map((p): Cell[] => [p.name, { amountPaise: p.paidPaise }, { amountPaise: p.sharePaise }]),
    ] },
    { name: 'Expenses', rows: [['Date', 'Expense', 'Category', 'Paid by', 'Amount (INR)'], ...r.expenses.map((x): Cell[] => [x.date, x.name, cap(x.category), x.paidBy, { amountPaise: x.paise }])] },
    { name: 'Settlement', rows: [['From', 'To', 'Status', 'Amount (INR)'], ...r.transfers.map((t): Cell[] => [t.from, t.to, t.status, { amountPaise: t.paise }])] },
  ];
  const ns = 'http://schemas.openxmlformats.org/officeDocument/2006';
  const files: Record<string, Uint8Array> = {
    '[Content_Types].xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>${sheets.map((_, i) => `<Override PartName="/xl/worksheets/sheet${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join('')}</Types>`),
    '_rels/.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${ns}/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`),
    'xl/workbook.xml': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="${ns}/relationships"><sheets>${sheets.map((s, i) => `<sheet name="${s.name}" sheetId="${i + 1}" r:id="rId${i + 1}"/>`).join('')}</sheets></workbook>`),
    'xl/_rels/workbook.xml.rels': strToU8(`<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${sheets.map((_, i) => `<Relationship Id="rId${i + 1}" Type="${ns}/relationships/worksheet" Target="worksheets/sheet${i + 1}.xml"/>`).join('')}</Relationships>`),
  };
  sheets.forEach((s, i) => { files[`xl/worksheets/sheet${i + 1}.xml`] = strToU8(sheetXml(s.rows)); });
  return zipSync(files);
}
