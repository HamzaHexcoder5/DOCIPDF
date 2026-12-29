/**
 * Removes the synthetic test fixtures created during staging verification
 * (Auth accounts + Firestore documents) and prints what remains.
 *
 * Only touches project docipdf-71733 and only @docipdf.test test accounts (and
 * the Firestore documents owned by those test accounts).
 *
 * Usage: node scripts/staging-cleanup.mjs
 */
import fs from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const PROJECT = 'docipdf-71733';
const keyPath =
  process.argv[2] || process.env.STAGING_SA_KEY_PATH || 'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';

const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
if (sa.project_id !== PROJECT) {
  console.error(`REFUSED: key belongs to ${sa.project_id}`);
  process.exit(1);
}

const app = getApps().length ? getApps()[0] : initializeApp({ credential: cert(sa), projectId: PROJECT });
const db = getFirestore(app);
const auth = getAuth(app);

// 1. Auth accounts created for testing (@docipdf.test)
const testUids = new Set();
let deletedUsers = 0;
let p;
do {
  const page = await auth.listUsers(1000, p);
  for (const u of page.users) {
    const email = u.email || '';
    if (email.endsWith('@docipdf.test')) {
      testUids.add(u.uid);
      await auth.deleteUser(u.uid);
      deletedUsers += 1;
      console.log(`deleted auth user ${email}`);
    } else {
      console.log(`kept auth user ${email || u.uid}`);
    }
  }
  p = page.pageToken;
} while (p);

// 2. Firestore documents owned by the test accounts
for (const col of ['users', 'payments', 'credit_grants', 'razorpay_orders', 'stripe_checkouts']) {
  const snap = await db.collection(col).get();
  for (const doc of snap.docs) {
    const d = doc.data() || {};
    const email = d.email || d.customerEmail || '';
    const isTest =
      testUids.has(doc.id) ||
      testUids.has(d.userId) ||
      email.endsWith('@docipdf.test') ||
      doc.id === 'staging_e2e_fixture' ||
      doc.id.startsWith('chk_0000000000000000000000000000') ||
      doc.id.startsWith('chk_livetestrules') ||
      doc.id.startsWith('chk_liveverify');
    if (isTest) {
      await doc.ref.delete();
      console.log(`deleted ${col}/${doc.id}`);
    } else {
      console.log(`kept ${col}/${doc.id}`);
    }
  }
}

const remainingCols = (await db.listCollections()).map((c) => c.id);
const remainingUsers = (await auth.listUsers(1000)).users.map((u) => u.email || u.uid);
console.log(`\nauth users remaining: ${remainingUsers.length} ${JSON.stringify(remainingUsers)}`);
console.log(`collections remaining: ${remainingCols.length ? remainingCols.join(', ') : '(none — empty database)'}`);
console.log(`deleted auth users: ${deletedUsers}`);
