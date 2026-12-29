import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

const DIR = 'D:/QA/hay-pdf (3)/qa/fixtures';
fs.mkdirSync(DIR, { recursive: true });

function buildPdf(pages) {
  const objs = [];
  const nPages = pages.length;
  const fontObjNum = 3 + nPages * 2;
  const pageObjNums = [];
  for (let i = 0; i < nPages; i++) pageObjNums.push(3 + i * 2);
  objs[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objs[2] = `<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${nPages} >>`;
  pages.forEach((lines, i) => {
    const contentNum = 4 + i * 2;
    const streamLines = lines.map((l, idx) => `BT /F1 12 Tf 56 ${770 - idx * 18} Td (${l.replace(/[\\()]/g, (m) => '\\' + m)}) Tj ET`).join('\n');
    const stream = streamLines;
    objs[3 + i * 2] = `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 ${fontObjNum} 0 R >> >> /Contents ${contentNum} 0 R >>`;
    objs[4 + i * 2] = `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}\nendstream`;
  });
  objs[fontObjNum] = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';

  let pdf = '%PDF-1.7\n';
  const offsets = [0];
  const maxObj = fontObjNum;
  for (let n = 1; n <= maxObj; n++) {
    offsets[n] = Buffer.byteLength(pdf);
    pdf += `${n} 0 obj\n${objs[n]}\nendobj\n`;
  }
  const xrefStart = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${maxObj + 1}\n0000000000 65535 f \n`;
  for (let n = 1; n <= maxObj; n++) pdf += `${String(offsets[n]).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${maxObj + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'latin1');
}

const page1 = [
  'HAY PDF Quality Assurance Test Document',
  'Prepared for functional, layout and redaction testing.',
  'This sample intentionally contains mixed content.',
  'Section 1: Introduction',
  'The quick brown fox jumps over the lazy dog 0123456789.',
  'Section 2: Financial summary',
  'Invoice total: 1420.00 EUR due within 30 days.',
];
const page2 = [
  'Personal and sensitive data sample (for Privacy Radar)',
  'Contact: priya.nair@example-corp.org',
  'Phone: +1 (415) 555-0194',
  'IBAN: DE89370400440532013000',
  'Date of birth: 14/03/1989',
  'Aadhaar-like ID: 4821 9930 7712',
  'Passport: M1234567',
];
const page3 = [
  'Section 3: Repetition block',
  'Line A repeated content for duplicate page detection.',
  'Line A repeated content for duplicate page detection.',
  'End of document. Page 3 of 3.',
];

const base = buildPdf([page1, page2, page3]);
fs.writeFileSync(path.join(DIR, 'hay-test-3page.pdf'), base);

const single = buildPdf([page1]);
fs.writeFileSync(path.join(DIR, 'hay-test-1page.pdf'), single);
fs.writeFileSync(path.join(DIR, 'hay-test-2page-b.pdf'), buildPdf([page3, page2]));

fs.writeFileSync(path.join(DIR, 'empty.pdf'), Buffer.alloc(0));
fs.writeFileSync(path.join(DIR, 'not-a-pdf.txt'), 'This is a plain text file, not a PDF.\n');

const corrupt = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from('garbage that is not a valid pdf structure\n'.repeat(50)), Buffer.from('%%EOF\n')]);
fs.writeFileSync(path.join(DIR, 'corrupt.pdf'), corrupt);

const bigTarget = 51 * 1024 * 1024;
const pad = Buffer.alloc(bigTarget - single.length - 20, 0x25);
const big = Buffer.concat([single, Buffer.from('\n'), pad, Buffer.from('\n%%EOF\n')]);
fs.writeFileSync(path.join(DIR, 'large-51mb.pdf'), big);

const png1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
fs.writeFileSync(path.join(DIR, 'tiny.png'), png1x1);
const jpg1x1 = Buffer.from('/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AVN//2Q==', 'base64');
fs.writeFileSync(path.join(DIR, 'tiny.jpg'), jpg1x1);

console.log('fixtures written:', fs.readdirSync(DIR).join(', '));