import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';
import { buildReportHtml, buildShareText, buildXlsx, escapeXml, plainAmount, type ReportData } from './report';

const data: ReportData = {
  roomName: 'Flat <A&B>', monthLabel: 'November 2026', totalPaise: 624900,
  categories: [{ category: 'groceries', paise: 300000 }],
  people: [{ name: '=cmd|"x"', paidPaise: 624900, sharePaise: 474900 }, { name: 'Riya', paidPaise: 0, sharePaise: 150000 }],
  expenses: [{ date: '2026-11-13', name: '<script>alert(1)</script>', category: 'groceries', paidBy: 'Admin', paise: 300000 }],
  transfers: [{ from: 'Riya', to: 'Admin', paise: 150000, status: 'confirmed' }],
};

describe('escaping', () => {
  it('escapes markup and drops control characters', () => {
    expect(escapeXml(`<a href="x">&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&amp;&#39;&lt;/a&gt;');
    expect(escapeXml('a\u0000b\u0008c')).toBe('abc');
  });
  it('plain amounts have no float drift', () => {
    expect(plainAmount(150005)).toBe('1500.05');
    expect(plainAmount(5)).toBe('0.05');
    expect(plainAmount(-250)).toBe('-2.50');
  });
});

describe('pdf html', () => {
  const html = buildReportHtml(data);
  it('never lets typed text become markup', () => {
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
    expect(html).toContain('Flat &lt;A&amp;B&gt;');
  });
  it('shows totals and the transfer', () => {
    expect(html).toContain('₹6,249.00');
    expect(html).toContain('Riya');
    expect(html).toContain('₹1,500.00');
  });
  it('handles a month without a settlement', () => {
    expect(buildReportHtml({ ...data, transfers: [] })).toContain('No settlement prepared');
  });
});

describe('xlsx', () => {
  const files = unzipSync(buildXlsx(data));
  it('has the required parts', () => {
    for (const f of ['[Content_Types].xml', '_rels/.rels', 'xl/workbook.xml', 'xl/_rels/workbook.xml.rels', 'xl/worksheets/sheet1.xml', 'xl/worksheets/sheet2.xml', 'xl/worksheets/sheet3.xml']) {
      expect(files[f], f).toBeDefined();
    }
    expect(strFromU8(files['xl/workbook.xml'])).toContain('name="Expenses"');
  });
  it('writes amounts as exact decimals and strings inline', () => {
    const s1 = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(s1).toContain('<v>6249.00</v>');
    expect(s1).toContain('<v>1500.00</v>');
  });
  it('keeps formula-looking names as text and escapes xml', () => {
    const s1 = strFromU8(files['xl/worksheets/sheet1.xml']);
    expect(s1).toContain('t="inlineStr"><is><t xml:space="preserve">=cmd|&quot;x&quot;</t>');
    expect(strFromU8(files['xl/worksheets/sheet2.xml'])).toContain('&lt;script&gt;');
    expect(strFromU8(files['xl/worksheets/sheet2.xml'])).not.toContain('<script>');
  });
});

describe('share text', () => {
  it('lists transfers', () => {
    const t = buildShareText(data);
    expect(t).toContain('Total spent: ₹6,249.00');
    expect(t).toContain('Riya pays Admin ₹1,500.00 (paid)');
  });
  it('says so without a settlement', () => expect(buildShareText({ ...data, transfers: [] })).toContain('No settlement prepared yet.'));
});
