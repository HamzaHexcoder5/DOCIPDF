/**
 * Staging data-plane test.
 *
 * Proves, against the real staging Firestore (`docipdf-71733`), that the
 * server-side (Admin SDK) path can:
 *   1. create a user profile,
 *   2. write a credit grant idempotently (a second write for the same
 *      checkout id MUST fail — no double allocation),
 *   3. write the matching payment record,
 *   4. move a credit balance the way the fulfillment transaction does,
 *   5. clean every fixture up again.
 *
 * All fixtures are synthetic staging documents that are deleted in the same
 * run. No production project is touched and no real payment is involved.
 *
 * Usage: node scripts/staging-firestore-server-test.mjs
 */
import fs from 'node:fs';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';
import { getAuth } from 'firebase-admin/auth';

const PROJECT = 'docipdf-71733';
const keyPath =
  process.argv[2] || process.env.STAGING_SA_KEY_PATH || 'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';

const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
if (sa.project_id !== PROJECT) {
  console.error(`REFUSED: key belongs to ${sa.project_id}`);
  process.exit(1);
}

const app = getApps().length
  ? getApps()[0]
  : initializeApp({ credential: cert(sa), projectId: PROJECT });
const db = getFirestore(app);
const auth = getAuth(app);

const USER_ID = 'staging_e2e_fixture';
const CHECKOUT_ID = 'chk_0000000000000000000000000000e2e';
const now = new Date().toISOString();

let pass = 0;
let fail = 0;
function check(label, ok, detail = '') {
  if (ok) pass += 1;
  else fail += 1;
  console.log(`${ok ? 'PASS   ' : 'FAIL   '} ${label}${detail ? ` — ${detail}` : ''}`);
}

try {
  // 1. profile creation (server-controlled, exactly the shape the app writes)
  const userRef = db.collection('users').doc(USER_ID);
  await userRef.create({
    uid: USER_ID,
    displayName: 'Staging E2E Fixture',
    email: 'staging-e2e-fixture@docipdf.test',
    plan: 'free',
    freeCreditsTotal: 5,
    freeJobsUsed: 0,
    paidCreditsBalance: 0,
    pageAllowance: 0,
    subscriptionCredits: 0,
    subscriptionCreditsTotal: 0,
    exclusiveUses: {},
    subscriptionStatus: 'none',
    subscriptionActivatedAt: '',
    subscriptionExpiresAt: '',
    subscriptionAutoRenew: false,
    preferredCurrency: 'INR',
    preferredLanguage: 'en',
    latestPaymentId: '',
    createdAt: FieldValue.serverTimestamp(),
    updatedAt: FieldValue.serverTimestamp(),
  });
  const created = await userRef.get();
  check('server creates user profile', created.exists);

  // 2. credit grant — first write succeeds
  const grantRef = db.collection('credit_grants').doc(CHECKOUT_ID);
  await grantRef.create({
    checkoutId: CHECKOUT_ID,
    userId: USER_ID,
    itemType: 'pay_as_you_go',
    creditsGranted: 100,
    pagesGranted: 100,
    grantedAt: FieldValue.serverTimestamp(),
  });
  check('server writes credit_grants document', (await grantRef.get()).exists);

  // 3. the SAME grant a second time must be refused (no double allocation)
  let duplicateRefused = false;
  let duplicateError = '';
  try {
    await grantRef.create({ checkoutId: CHECKOUT_ID, userId: USER_ID, creditsGranted: 100 });
  } catch (err) {
    duplicateRefused = true;
    duplicateError = err.code || err.message;
  }
  check('duplicate credit grant is refused', duplicateRefused, duplicateError);

  // 4. payment record for the same checkout id
  const paymentRef = db.collection('payments').doc(CHECKOUT_ID);
  await paymentRef.create({
    id: CHECKOUT_ID,
    userId: USER_ID,
    itemType: 'pay_as_you_go',
    itemName: 'Staging test pack',
    amountUsd: 1,
    amountInr: 99,
    pagesGranted: 100,
    currency: 'INR',
    displayAmount: '₹99',
    status: 'Confirmed',
    createdAt: FieldValue.serverTimestamp(),
  });
  check('server writes payment record', (await paymentRef.get()).exists);

  // 5. balance movement (the fulfillment update), then verify the read-back
  await userRef.update({
    paidCreditsBalance: FieldValue.increment(100),
    pageAllowance: FieldValue.increment(100),
    latestPaymentId: CHECKOUT_ID,
    updatedAt: FieldValue.serverTimestamp(),
  });
  const after = await userRef.get();
  const data = after.data() || {};
  check(
    'server credits balance after confirmed payment',
    data.paidCreditsBalance === 100 && data.pageAllowance === 100 && data.latestPaymentId === CHECKOUT_ID,
    `paidCreditsBalance=${data.paidCreditsBalance}, pageAllowance=${data.pageAllowance}`
  );

  // 6. idempotent re-fulfillment of the same payment must not double-credit
  try {
    await db.runTransaction(async (tx) => {
      const grant = await tx.get(grantRef);
      if (grant.exists) throw new Error('ALREADY_FULFILLED');
      tx.set(grantRef, { checkoutId: CHECKOUT_ID, userId: USER_ID, creditsGranted: 100 });
      tx.update(userRef, { paidCreditsBalance: FieldValue.increment(100) });
    });
    check('re-fulfillment of the same checkout is refused', false, 'transaction committed');
  } catch (err) {
    check(
      're-fulfillment of the same checkout is refused',
      (err.message || '').includes('ALREADY_FULFILLED'),
      err.message
    );
  }
  const afterRe = await userRef.get();
  check(
    'balance was not double-credited',
    (afterRe.data() || {}).paidCreditsBalance === 100,
    `paidCreditsBalance=${(afterRe.data() || {}).paidCreditsBalance}`
  );

  // 7. an Auth account can be provisioned server-side (client sign-in is a
  //    separate, console-controlled setting — see the report)
  let authUser = null;
  try {
    authUser = await auth.createUser({
      email: 'staging-e2e-fixture@docipdf.test',
      displayName: 'Staging E2E Fixture',
      emailVerified: true,
    });
    check('admin SDK provisions an Auth account', true, `uid ${authUser.uid.slice(0, 6)}…`);
  } catch (err) {
    if (err.code === 'auth/email-already-exists') {
      check('admin SDK provisions an Auth account', true, 'account already existed');
    } else {
      check('admin SDK provisions an Auth account', false, err.code || err.message);
    }
  }
} finally {
  // 8. cleanup — every fixture created by this run is removed
  try {
    await db.collection('credit_grants').doc(CHECKOUT_ID).delete();
    await db.collection('payments').doc(CHECKOUT_ID).delete();
    await db.collection('users').doc(USER_ID).delete();
    const leftover = await db.collection('users').doc(USER_ID).get();
    check('fixtures cleaned up', !leftover.exists);
  } catch (err) {
    check('fixtures cleaned up', false, err.message);
  }
  try {
    const fixture = await auth.getUserByEmail('staging-e2e-fixture@docipdf.test');
    await auth.deleteUser(fixture.uid);
    const gone = await auth.getUserByEmail('staging-e2e-fixture@docipdf.test').catch(() => null);
    check('auth fixture cleaned up', !gone);
  } catch (err) {
    if (err.code === 'auth/user-not-found') check('auth fixture cleaned up', true, 'not present');
    else check('auth fixture cleaned up', false, err.code || err.message);
  }
  // also remove the account created by the earlier admin-path probe
  try {
    const probe = await auth.getUserByEmail('staging-e2e@docipdf.test');
    await auth.deleteUser(probe.uid);
    check('earlier probe account removed', true);
  } catch (err) {
    if (err.code === 'auth/user-not-found') check('earlier probe account removed', true, 'not present');
    else check('earlier probe account removed', false, err.code || err.message);
  }
}

console.log(`\n${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
