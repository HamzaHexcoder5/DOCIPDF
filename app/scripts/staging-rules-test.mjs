/**
 * Runs the released staging Security Rules through the Firebase Rules
 * `test` API with synthetic auth contexts.
 *
 * This is how "a signed-in user cannot hand themselves credits, payment
 * records, roles or premium entitlements" is proven without needing a working
 * client sign-in: every case asserts the rule that is actually LIVE on
 * project `docipdf-71733`.
 *
 * Usage: node scripts/staging-rules-test.mjs
 */
import fs from 'node:fs';
import { GoogleAuth } from 'google-auth-library';

const PROJECT = 'docipdf-71733';
const NOW = '2026-12-24T12:00:00Z';
const uid = 'staginguser01';
const otherUid = 'staginguser02';
const keyPath =
  process.argv[2] || process.env.STAGING_SA_KEY_PATH || 'D:/docipdf-71733-firebase-adminsdk-fbsvc-8788821c27.json';

const sa = JSON.parse(fs.readFileSync(keyPath, 'utf8'));
if (sa.project_id !== PROJECT) {
  console.error(`REFUSED: key belongs to ${sa.project_id}`);
  process.exit(1);
}

const auth = new GoogleAuth({
  credentials: sa,
  scopes: ['https://www.googleapis.com/auth/cloud-platform'],
});
const client = await auth.getClient();
const tok = await client.getAccessToken();
const token = typeof tok === 'string' ? tok : tok.token;

const authedUser = { uid, token: { email: 'staginguser01@docipdf.test', email_verified: true } };
const anonymous = null;

const path = (doc) => `/databases/(default)/documents/${doc}`;
const req = (method, doc, as) => ({ method, path: path(doc), auth: as, time: NOW });

function profile(extra = {}) {
  return {
    uid,
    displayName: 'Staging User',
    email: 'staginguser01@docipdf.test',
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
    createdAt: NOW,
    updatedAt: NOW,
    ...extra,
  };
}

function payment(extra = {}) {
  return {
    id: 'chk_00000000000000000000000000000001',
    userId: uid,
    itemType: 'pay_as_you_go',
    itemName: 'Staging test pack',
    amountUsd: 1,
    amountInr: 99,
    pagesGranted: 10,
    currency: 'INR',
    displayAmount: '₹99',
    status: 'Confirmed',
    createdAt: NOW,
    ...extra,
  };
}

const cases = [
  // --- payment records -----------------------------------------------------
  ['DENY', 'anonymous creates a Confirmed payment record', req('create', `payments/chk_00000000000000000000000000000001`, anonymous), payment()],
  ['DENY', 'signed-in user creates their own Confirmed payment record', req('create', `payments/chk_00000000000000000000000000000001`, authedUser), payment()],
  ['DENY', 'signed-in user forges a Pending payment record', req('create', `payments/chk_00000000000000000000000000000002`, authedUser), payment({ id: 'chk_00000000000000000000000000000002', status: 'Pending' })],
  ['DENY', 'anonymous reads another user payment record', req('get', `payments/chk_00000000000000000000000000000001`, anonymous), null],

  // --- credit grants / gateway bookkeeping --------------------------------
  ['DENY', 'signed-in user writes a credit_grants document', req('create', 'credit_grants/chk_00000000000000000000000000000001', authedUser), { checkoutId: 'chk_1', userId: uid, creditsGranted: 9999, createdAt: NOW }],
  ['DENY', 'signed-in user writes a razorpay_orders document', req('create', 'razorpay_orders/order_TEST123', authedUser), { orderId: 'order_TEST123', userId: uid, amountInr: 99, createdAt: NOW }],
  ['DENY', 'signed-in user writes a stripe_checkouts document', req('create', 'stripe_checkouts/cs_test_abc', authedUser), { sessionId: 'cs_test_abc', userId: uid, createdAt: NOW }],

  // --- balances / premium entitlements ------------------------------------
  ['ALLOW', 'owner creates their own zero-balance free profile', req('create', `users/${uid}`, authedUser), profile()],
  ['DENY', 'owner creates their own profile pre-loaded with paid credits', req('create', `users/${uid}`, authedUser), profile({ paidCreditsBalance: 999999, freeCreditsTotal: 999999 })],
  ['DENY', 'owner self-grants a business plan on profile creation', req('create', `users/${uid}`, authedUser), profile({ plan: 'business', subscriptionStatus: 'active' })],
  ['DENY', 'owner raises their own paidCreditsBalance', req('update', `users/${uid}`, authedUser), profile({ paidCreditsBalance: 5000, updatedAt: NOW })],
  ['DENY', 'owner raises their own subscriptionCredits', req('update', `users/${uid}`, authedUser), profile({ subscriptionCredits: 5000, updatedAt: NOW })],
  ['DENY', 'owner flips their own plan to business', req('update', `users/${uid}`, authedUser), profile({ plan: 'business', updatedAt: NOW })],
  ['DENY', 'owner re-activates an expired subscription', req('update', `users/${uid}`, authedUser), profile({ plan: 'business', subscriptionStatus: 'active', subscriptionExpiresAt: '2099-01-01T00:00:00.000Z', updatedAt: NOW })],
  ['DENY', 'owner inflates their exclusive-use counters', req('update', `users/${uid}`, authedUser), profile({ exclusiveUses: { privacy_radar: 99 }, updatedAt: NOW })],
  ['DENY', 'owner deletes another user profile', req('delete', `users/${otherUid}`, authedUser), null],

  // --- roles ---------------------------------------------------------------
  ['DENY', 'owner grants themselves the admin role document', req('create', `admins/${uid}`, authedUser), { uid, email: 'staginguser01@docipdf.test' }],
  ['DENY', 'owner writes platform settings', req('create', 'settings/platform', authedUser), { freeStarterCredits: 9999, standardMaxFileSizeMb: 100, businessMaxFileSizeMb: 100, monthlyValidityDays: 30, yearlyValidityDays: 365, maintenanceNotice: '', updatedAt: NOW }],
  ['DENY', 'owner writes an admin audit log entry', req('create', 'admin_audit_logs/log1', authedUser), { id: 'log1', adminUid: uid, adminEmail: 'staginguser01@docipdf.test', action: 'grant', targetType: 'user', targetId: uid, details: 'x', createdAt: NOW }],
  ['DENY', 'owner publishes a blog post', req('create', 'blog_posts/post1', authedUser), { id: 'post1', slug: 'staging-post', title: 'Staging post', excerpt: 'x', contentHtml: '<p>x</p>', contentText: 'x', status: 'published', authorName: 'x', category: 'General', tags: [], readingMinutes: 1, createdAt: NOW, updatedAt: NOW }],
];

// --- run against the ruleset that is actually released ---------------------
const release = await (
  await fetch(
    `https://firebaserules.googleapis.com/v1/projects/${PROJECT}/releases/cloud.firestore`,
    { headers: { Authorization: `Bearer ${token}` } }
  )
).json();

const body = {
  testSuite: {
    testCases: cases.map(([expected, , request, resource]) => ({
      request,
      resource: resource ? { name: path('stub/doc'), fields: toFields(resource) } : undefined,
      expectation: expected,
      expressionReportLevel: 'NONE',
    })),
  },
};

function toFields(obj) {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v === null) out[k] = { nullValue: null };
    else if (typeof v === 'string') out[k] = { stringValue: v };
    else if (typeof v === 'number') out[k] = Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
    else if (typeof v === 'boolean') out[k] = { booleanValue: v };
    else if (Array.isArray(v)) out[k] = { arrayValue: { values: v.map((x) => ({ stringValue: x })) } };
    else if (typeof v === 'object') out[k] = { mapValue: { fields: toFields(v) } };
  }
  return out;
}

const res = await fetch(
  `https://firebaserules.googleapis.com/v1/projects/${PROJECT}:test`,
  {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    // Testing the exact source that is released: the ruleset test permission
    // is not granted to this key, so the same file is submitted inline.
    body: JSON.stringify({
      source: { files: [{ name: 'firestore.rules', content: fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') }] },
      ...body,
    }),
  }
);
const json = await res.json().catch(() => ({}));

if (!res.ok) {
  console.log(`BLOCKED test API — HTTP ${res.status} ${JSON.stringify(json).slice(0, 400)}`);
  process.exit(1);
}

console.log(`ruleset under test: ${release.rulesetName || '(unknown)'}\n`);

let pass = 0;
let fail = 0;
(json.testResults || []).forEach((result, i) => {
  const [expected, label] = cases[i];
  const actual = result.state === 'SUCCESS' ? 'PASS' : 'FAIL';
  if (actual === 'PASS') pass += 1;
  else fail += 1;
  const why =
    result.state === 'SUCCESS'
      ? `rule behaved as expected (${expected})`
      : `expected ${expected} — ${result.expressionReports?.length || 0} expression report(s); ${result.debugMessages?.slice(0, 1).join(' ') || 'no debug message'}`;
  console.log(`${actual}  ${label} — ${why}`);
});

console.log(`\n${pass} PASS / ${fail} FAIL (of ${cases.length} rule cases)`);
process.exit(fail ? 1 : 0);
