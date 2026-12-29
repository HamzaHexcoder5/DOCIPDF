import { chromium } from 'playwright';
import fs from 'fs';

// Inspect the real Edge Default profile cookies for hostinger entries.
const src = 'C:\\Users\\Hamza\\AppData\\Local\\Microsoft\\Edge\\User Data\\Default\\Network\\Cookies';
const tmp = 'C:\\Users\\Hamza\\AppData\\Local\\Temp\\opencode\\edge-cookies-copy.sqlite';
fs.copyFileSync(src, tmp);

const Database = await import('node:sqlite').then((m) => m.DatabaseSync).catch(() => null);
if (!Database) {
  console.log('node:sqlite not available');
  process.exit(0);
}
const db = new Database(tmp);
const rows = db.prepare("SELECT host_key, name, length(value) AS vlen, expires_utc FROM cookies WHERE host_key LIKE '%hostinger%'").all();
console.log('hostinger cookies:', JSON.stringify(rows, null, 1));
db.close();
