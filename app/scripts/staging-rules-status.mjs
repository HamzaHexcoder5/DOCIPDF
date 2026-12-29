/**
 * Reads the Security Rules currently released on staging project
 * `docipdf-71733` (name + source length only — prints no rules source).
 *
 * Usage: node scripts/staging-rules-status.mjs
 */
import fs from 'node:fs';
import { GoogleAuth } from 'google-auth-library';

const PROJECT = 'docipdf-71733';
const keyPath =
  process.argv[2] || process.env.STAGING_SA_KEY_PATH || 'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';
const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));

const auth = new GoogleAuth({
  credentials: sa,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});
const client = await auth.getClient();
const tok = await client.getAccessToken();
const token = typeof tok === 'string' ? tok : tok.token;
const hdr = { Authorization: `Bearer ${token}` };

const base = `https://firebaserules.googleapis.com/v1/projects/${PROJECT}`;

const rel = await fetch(`${base}/rulesets?pageSize=20`, { headers: hdr });
const relJson = await rel.json().catch(() => ({}));
console.log(`rulesets list: HTTP ${rel.status}, count=${(relJson.rulesets || []).length}`);

for (const rs of relJson.rulesets || []) {
  console.log(`  ruleset ${rs.name} createdAt=${rs.createTime}`);
}

const latest = (relJson.rulesets || [])[0];
if (latest) {
  const get = await fetch(`https://firebaserules.googleapis.com/v1/${latest.name}`, { headers: hdr });
  const one = await get.json().catch(() => ({}));
  const src = one.source?.files?.[0]?.content || '';
  console.log(`latest ruleset source: HTTP ${get.status}, ${src.length} chars`);
  console.log(
    `  contains default-deny: ${src.includes('allow read, write: if false')}` +
      ` | payments create false: ${src.includes('match /payments/') && /match \/payments\/\{paymentId\}[\s\S]*?allow create: if false/.test(src)}` +
      ` | admins write false: ${/match \/admins\/\{uid\}[\s\S]*?allow write: if false/.test(src)}`
  );
}

const releases = await fetch(`${base}/releases`, { headers: hdr });
const relBody = await releases.json().catch(() => ({}));
console.log(`releases: HTTP ${releases.status}`);
for (const r of relBody.releases || []) {
  console.log(`  release ${r.name} -> ${r.rulesetName || r.rulesetId || '(unknown)'}`);
}
