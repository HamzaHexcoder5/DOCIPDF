// extract text from the QA PDF reports using the project's pdfjs-dist
import fs from 'fs';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const files = process.argv.slice(2);
for (const file of files) {
  const data = new Uint8Array(fs.readFileSync(file));
  const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
  console.log(`\n===== ${file} (${doc.numPages} pages) =====`);
  for (let i = 1; i <= doc.numPages; i += 1) {
    const page = await doc.getPage(i);
    const content = await page.getTextContent();
    const text = content.items.map((it) => it.str).join(' ');
    console.log(`\n--- page ${i} ---\n${text}`);
  }
  await doc.destroy();
}
