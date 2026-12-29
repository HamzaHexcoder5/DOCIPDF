import fs from 'fs';

const src = fs.readFileSync('D:/QA/hay-pdf (3)/src/data/toolsCatalog.ts', 'utf8');
const blocks = src.split(/\n  \{\n/).slice(1);
const tools = [];
for (const b of blocks) {
  const id = b.match(/id: '([^']+)'/)?.[1];
  const name = b.match(/name: '([^']+)'/)?.[1];
  const category = b.match(/category: '([^']+)'/)?.[1];
  const supported = !/supported: false/.test(b.slice(0, b.indexOf('},') > 0 ? b.indexOf('},') : b.length));
  const acceptsMultiple = /acceptsMultiple: true/.test(b);
  const acceptMime = b.match(/acceptMime: '([^']+)'/)?.[1] || '';
  if (id && name) tools.push({ id, name, category, supported, acceptsMultiple, acceptMime });
}
fs.mkdirSync('D:/QA/hay-pdf (3)/qa/artifacts/json', { recursive: true });
fs.writeFileSync('D:/QA/hay-pdf (3)/qa/artifacts/json/tools.json', JSON.stringify(tools, null, 1));
console.log(tools.length, 'tools;', tools.filter((t) => !t.supported).length, 'unsupported');
console.log(tools.filter((t) => !t.supported).map((t) => t.id).join(', '));