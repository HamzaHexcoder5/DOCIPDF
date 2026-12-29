// _check_proposal.mjs — verify the generated proposal PDF
import fs from 'fs';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

const FILE = 'D:/QA/hay-pdf (3)/HAY-PDF_Tool_Proposal_PDF_Trust_Check.pdf';
const data = new Uint8Array(fs.readFileSync(FILE));
const doc = await pdfjsLib.getDocument({ data, useSystemFonts: true }).promise;
console.log('PAGES: ' + doc.numPages + '  bytes: ' + fs.statSync(FILE).size);

for (let i = 1; i <= doc.numPages; i += 1) {
  const page = await doc.getPage(i);
  const vp = page.getViewport({ scale: 1 });
  const content = await page.getTextContent();
  const items = content.items.filter((it) => it.str && it.str.trim());
  // font size from item height (transform[3])
  const sizes = items.map((it) => Math.round((it.height || 0) * 10) / 10).filter((h) => h > 0);
  const sizeSet = [...new Set(sizes)].sort((a, b) => b - a);
  const ops = await page.getOperatorList();
  let imgs = 0;
  for (const key of ops.fnArray) if (key === 93 || key === 82) imgs += 1; // OPS.paintImageXObject / paintInlineImageXObject
  const text = items.map((it) => it.str).join(' ').replace(/\s+/g, ' ');
  console.log(`\n--- page ${i} --- viewport ${Math.round(vp.width)}x${Math.round(vp.height)}  imageOps~${imgs}  distinctFontHeights: ${JSON.stringify(sizeSet.slice(0, 8))}`);
  console.log(text.slice(0, 700));
}
await doc.destroy();
