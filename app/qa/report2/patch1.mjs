import fs from 'fs';
let l = fs.readFileSync('lib2.mjs', 'utf8');
l = l.replace('<section class="issue">', '<section class="issue${i.shots.length > 1 ? \' dense\' : \'\'}">');
fs.writeFileSync('lib2.mjs', l);
let d = fs.readFileSync('docA.mjs', 'utf8');
const anchor = "  date: '30 November 2026', version: '2.0', target: 'hay-pdf.ai.studio', docNo: '01',\n});";
if (d.includes(anchor)) {
  d = d.replace(anchor, "  date: '30 November 2026', version: '2.0', target: 'hay-pdf.ai.studio', docNo: '01',\n  priority: [\n    { t: 'Hero spacing', d: '197px empty band · A-01' },\n    { t: 'Pricing layout', d: 'Currency + 623px table · A-04/05' },\n    { t: 'Mobile navigation', d: 'Menu never closes · A-07' },\n  ],\n});");
  fs.writeFileSync('docA.mjs', d);
  console.log('priority added');
} else {
  console.log('anchor not found');
}