/**
 * Staging Firebase capability probe.
 *
 * Reads the staging service-account key from disk (never prints it), mints an
 * access token, and reports — capability by capability — what this key is
 * actually allowed to do in project `docipdf-71733`.
 *
 * Output is a PASS / BLOCKED table only: no tokens, no key material, no
 * private key ids, no full client emails.
 *
 * Usage:
 *   node scripts/staging-probe.mjs [path-to-service-account.json]
 */
import fs from 'node:fs';
import { GoogleAuth } from 'google-auth-library';

const PROJECT = 'docipdf-71733';
const keyPath =
  process.argv[2] || process.env.STAGING_SA_KEY_PATH || 'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';

const results = [];
function record(name, status, detail) {
  results.push({ name, status, detail });
  console.log(`${status.padEnd(8)} ${name}${detail ? ` — ${detail}` : ''}`);
}

let sa;
try {
  const raw = fs.readFileSync(keyPath, 'utf8');
  sa = JSON.parse(raw);
} catch (err) {
  console.log(`BLOCKED  service-account file — ${err.code || err.message}`);
  process.exit(1);
}

if (sa.project_id !== PROJECT) {
  console.log(`BLOCKED  service-account project mismatch — expected ${PROJECT}`);
  process.exit(1);
}
record('service-account file readable', 'PASS', `type=${sa.type}, project=${sa.project_id}`);

const auth = new GoogleAuth({
  credentials: sa,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});

let token;
try {
  const client = await auth.getClient();
  const tok = await client.getAccessToken();
  token = typeof tok === 'string' ? tok : tok?.token;
} catch (err) {
  console.log(`BLOCKED  token minting — ${err.message}`);
  process.exit(1);
}
record('access token minted', 'PASS', `${token.length} chars, not printed`);

async function probe(name, url, okWhen = (r) => r.ok, note) {
  try {
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (okWhen(res)) {
      let detail = `HTTP ${res.status}`;
      if (note) {
        try {
          detail += ` ${note(await res.clone().json())}`;
        } catch {
          /* body not JSON */
        }
      }
      record(name, 'PASS', detail);
      return { ok: true, res };
    }
    const body = await res.text().catch(() => '');
    record(name, 'BLOCKED', `HTTP ${res.status} ${body.slice(0, 180)}`);
    return { ok: false, res };
  } catch (err) {
    record(name, 'BLOCKED', err.message);
    return { ok: false };
  }
}

// 1. Firestore documents (Admin SDK data plane)
try {
  const { getFirestore } = await import('firebase-admin/firestore');
  const { cert, initializeApp, getApps } = await import('firebase-admin/app');
  const app = getApps().length
    ? getApps()[0]
    : initializeApp({ credential: cert(sa), projectId: PROJECT });
  const db = getFirestore(app);
  const cols = await db.listCollections();
  record('Firestore: list root collections', 'PASS', `${cols.length} collection(s)`);
} catch (err) {
  record('Firestore: list root collections', 'BLOCKED', err.message.slice(0, 180));
}

// 2. Firestore Admin data plane (settings) — proves the (default) database exists
await probe(
  'Firestore: database metadata',
  `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)`,
  (r) => r.ok,
  (j) => `name=${j.name}`
);

// 3. Composite indexes (Admin API)
await probe(
  'Firestore: list composite indexes',
  `https://firestore.googleapis.com/v1/projects/${PROJECT}/databases/(default)/indexes?pageSize=5`,
  (r) => r.ok || r.status === 404
);

// 4. Security Rules
await probe(
  'Firebaserules: read rulesets',
  `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/rulesets`,
  (r) => r.ok,
  (j) => `rulesets=${(j.rulesets || []).length}`
);

// 5. Auth / Identity Toolkit project config (providers + authorized domains)
await probe(
  'Identity Toolkit: read auth config',
  `https://identitytoolkit.googleapis.com/v1/projects/${PROJECT}`,
  (r) => r.ok,
  (j) => {
    const c = j.signIn || {};
    const providers = Object.entries(c.identityProviderConfig || {})
      .filter(([, v]) => v.enabled)
      .map(([k]) => k);
    return `providers=[${providers.join(',') || 'password-only'}] authorizedDomains=${
      (j.authorizedDomains || []).length
    }`;
  }
);

// 6. Service-account key inventory (does this key exist server-side?)
await probe(
  'IAM: list service-account keys',
  `https://iam.googleapis.com/v1/projects/${PROJECT}/serviceAccounts/${encodeURIComponent(
    sa.client_email
  )}/keys`,
  (r) => r.ok,
  (j) => `keys=${(j.keys || []).length}`
);

const blocked = results.filter((r) => r.status !== 'PASS');
console.log(`\n${results.length - blocked.length} PASS / ${blocked.length} BLOCKED`);
process.exit(0);
