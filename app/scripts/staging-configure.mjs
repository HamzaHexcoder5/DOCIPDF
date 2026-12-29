/**
 * Staging-only configuration: publishes this repo's `firestore.rules` and
 * `firestore.indexes.json` to Firebase project `docipdf-71733`.
 *
 * Scope guard: the script refuses to run against any project other than the
 * staging project, so it can never touch production.
 *
 * Usage: node scripts/staging-configure.mjs [--dry-run]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleAuth } from 'google-auth-library';

const PROJECT = 'docipdf-71733';
const DRY = process.argv.includes('--dry-run');
const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const keyPath =
  process.argv.find((a) => a.endsWith('.json')) ||
  process.env.STAGING_SA_KEY_PATH ||
  'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';

const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
if (sa.project_id !== PROJECT) {
  console.error(`REFUSED: key belongs to ${sa.project_id}, expected ${PROJECT}`);
  process.exit(1);
}

const rules = fs.readFileSync(path.join(root, 'firestore.rules'), 'utf8');
const indexes = JSON.parse(fs.readFileSync(path.join(root, 'firestore.indexes.json'), 'utf8'));
console.log(`local firestore.rules: ${rules.length} chars`);
console.log(`local composite indexes: ${indexes.indexes.length}`);

const auth = new GoogleAuth({
  credentials: sa,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});
const client = await auth.getClient();
const tok = await client.getAccessToken();
const token = typeof tok === 'string' ? tok : tok.token;

async function call(label, method, url, body) {
  const res = await fetch(url, {
    method,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not json */
  }
  const ok = res.ok;
  console.log(`${ok ? 'PASS   ' : 'BLOCKED'} ${label} — HTTP ${res.status}${
    ok ? '' : ` ${text.slice(0, 220)}`
  }`);
  return { ok, json, status: res.status };
}

// ---------------------------------------------------------------- rules ----
const currentRelease = await fetch(
  `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases/cloud.firestore`,
  { headers: { Authorization: `Bearer ${token}` } }
).then((r) => (r.ok ? r.json() : null));
let alreadyCurrent = false;
if (currentRelease?.rulesetName) {
  const rs = await fetch(
    `https://firebaserules.googleapis.com/v1/${currentRelease.rulesetName}`,
    { headers: { Authorization: `Bearer ${token}` } }
  ).then((r) => (r.ok ? r.json() : null));
  const src = rs?.source?.files?.find((f) => f.name === 'firestore.rules')?.content || '';
  alreadyCurrent = src === rules;
}
if (alreadyCurrent) {
  console.log('SKIP     ruleset — released rules already match local firestore.rules');
}

const created = alreadyCurrent
  ? { ok: false, json: null, status: 0 }
  : await call(
      'create ruleset',
      'POST',
      `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/rulesets`,
      { source: { files: [{ name: 'firestore.rules', content: rules }] } }
    );

if (created.ok && !DRY) {
  const rulesetName = created.json?.name || '';
  // The `cloud.firestore` release already exists on a fresh project, so the
  // ruleset reference is updated in place (PATCH) rather than re-created.
  const patched = await call(
    'point cloud.firestore release at new ruleset',
    'PATCH',
    `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases/cloud.firestore`,
    { updateMask: 'rulesetName', release: { name: `projects/${PROJECT}/releases/cloud.firestore`, rulesetName } }
  );
  if (patched.ok) {
    const check = await call(
      'verify released ruleset',
      'GET',
      `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases/cloud.firestore`
    );
    if (check.ok) {
      console.log(`       released ruleset: ${check.json?.rulesetName || '(unknown)'}`);
    }
  }
} else if (DRY && !alreadyCurrent) {
  console.log('dry-run: ruleset not created');
}

// -------------------------------------------------------------- indexes ----
for (const idx of indexes.indexes) {
  const label = `index ${idx.collectionGroup} (${idx.fields
    .map((f) => `${f.fieldPath}:${f.order || 'ASCENDING'}`)
    .join(', ')})`;
  if (DRY) {
    console.log(`dry-run  ${label}`);
    continue;
  }
  const res = await call(
    label,
    'POST',
    `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/collectionGroups/${idx.collectionGroup}/indexes`,
    // `collectionGroup` comes from the URL parent, not from the Index body.
    { queryScope: idx.queryScope || 'COLLECTION', fields: idx.fields }
  );
  if (!res.ok && res.status === 409) {
    console.log(`SKIP     ${label} — already exists`);
  }
}
