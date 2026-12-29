import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('D:/QA/hay-pdf (3)/');
const { Document, Packer, Paragraph, HeadingLevel } = require('docx');
const XLSX = require('xlsx');
const { PDFDocument, StandardFonts, rgb } = require('pdf-lib');

const DIR = 'D:/QA/hay-pdf (3)/qa/fixtures';

const doc = new Document({
  sections: [{
    children: [
      new Paragraph({ text: 'QA Audit Word Document', heading: HeadingLevel.HEADING_1 }),
      new Paragraph('This DOCX was generated for the HAY PDF QA audit.'),
      new Paragraph('It contains two paragraphs and a heading.'),
      new Paragraph({ text: 'Second section', heading: HeadingLevel.HEADING_2 }),
      new Paragraph('Conversion should preserve this text.'),
    ],
  }],
});
const buf = await Packer.toBuffer(doc);
fs.writeFileSync(DIR + '/qa-sample.docx', buf);

const wb = XLSX.utils.book_new();
const ws = XLSX.utils.aoa_to_sheet([
  ['Name', 'Amount', 'Date'],
  ['Alpha', 1200, '2026-01-10'],
  ['Beta', 3400, '2026-02-14'],
  ['Gamma', 560, '2026-03-01'],
]);
XLSX.utils.book_append_sheet(wb, ws, 'Invoices');
XLSX.writeFile(wb, DIR + '/qa-sample.xlsx');

const pdf = await PDFDocument.create();
const font = await pdf.embedFont(StandardFonts.Helvetica);
const page = pdf.addPage([595, 842]);
page.drawText('Clean document with no personal data.', { x: 50, y: 780, size: 14, font, color: rgb(0.25, 0.03, 0.28) });
page.drawText('Invoice total: 1420 EUR.', { x: 50, y: 750, size: 12, font });
pdf.setTitle('QA Clean PDF');
pdf.setAuthor('QA Audit');
fs.writeFileSync(DIR + '/clean.pdf', await pdf.save());

console.log('fixtures:', fs.readdirSync(DIR).filter((f) => /docx|xlsx|clean/.test(f)).join(', '));