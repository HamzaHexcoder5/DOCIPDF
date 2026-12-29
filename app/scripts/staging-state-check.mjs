/**
 * Read-only status check of the staging Firebase project `docipdf-71733`.
 * Prints: composite index states, Auth authorized domains, released ruleset.
 * No secrets are printed.
 */
import fs from 'node:fs';
import { GoogleAuth } from 'google-auth-library';

const PROJECT = 'docipdf-71733';
const keyPath =
  process.argv[2] || process.env.STAGING_SA_KEY_PATH || 'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';
const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
if (sa.project_id !== PROJECT) {
  console.error(`REFUSED: key belongs to ${sa.project_id}`);
  process.exit(1);
}

const auth = new GoogleAuth({ credentials: sa, scopes: ['https://www.googleapis.com/auth/cloud-platform'] });
const client = await auth.getClient();
const tok = await client.getAccessToken();
const token = typeof tok === 'string' ? tok : tok.token;
const H = { Authorization: `Bearer ${token}` };

// 1. composite indexes across all collection groups
const idxRes = await fetch(
  `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/collectionGroups/-/indexes`,
  { headers: H }
);
const idxJson = await idxRes.json().catch(() => ({}));
console.log(`indexes: HTTP ${idxRes.status}`);
if (idxRes.ok) {
  const list = idxJson.indexes || [];
  console.log(`count: ${list.length}`);
  for (const ix of list) {
    console.log(
      `  ${ix.name.split('/').slice(-3).join('/')}  state=${ix.state}  queryScope=${ix.queryScope}  fields=${(ix.fields || [])
        .map((f) => `${f.fieldPath}:${(f.order || f.arrayConfig || '').toLowerCase()}`)
        .join(',')}`
    );
  }
} else {
  console.log(JSON.stringify(idxJson).slice(0, 400));
}

// 2. authorized domains (Identity Toolkit project config)
const idRes = await fetch('https://identitytoolkit.googleapis.com/v1/projects?key=' + (process.env.STAGING_WEB_API_KEY || ''), {
  headers: H,
}).catch(() => null);
if (idRes && idRes.ok) {
  const j = await idRes.json().catch(() => ({}));
  console.log(`authorizedDomains: ${JSON.stringify(j.authorizedDomains || [])}`);
} else if (idRes) {
  console.log(`authorizedDomains: HTTP ${idRes.status}`);
}

// 3. released ruleset
const relRes = await fetch(`https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases/cloud.firestore`, { headers: H });
const relJson = await relRes.json().catch(() => ({}));
console.log(`rules release: HTTP ${relRes.status} -> ${relJson.rulesetName || '(none)'}`);
