import { apiRequest } from '../request.js';
import { createHmac, randomUUID } from 'node:crypto';
import { Pool } from 'pg';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createDatabase, poolOptions } from '../../src/db/client.js';
import { readConfig } from '../../src/config.js';
import {
  IdentityService,
  billingAccountRateLimit,
  billingAddressRateLimit,
  managedAuthAddressRateLimit,
  signInSubjectRateLimit,
} from '../../src/identity/service.js';
import type { VerifiedManagedIdentity } from '../../src/identity/managed-verifier.js';
import { ApiError } from '../../src/http/api-error.js';
import { buildApp } from '../../src/build-app.js';
import { createAppleTransactions } from '../../src/billing/apple.js';
import { localTestDatabaseUrl } from '../../scripts/local-test-database.js';
import {
  createConnectKey,
  createTestChain,
  createTestStore,
  testBilling,
  transactionPayload,
  type StoreRequest,
} from '../../scripts/apple-test-store.js';

// People behind one address (office Wi-Fi, carrier NAT) each get their own
// sign-in and purchase-check budget. The per-address lanes stay as backstops.
const migrationUrl = process.env.MIGRATION_DATABASE_URL;
const config = readConfig({ ...process.env, DATABASE_POOL_MAX: '2' });
for (const url of [config.DATABASE_URL, migrationUrl])
  localTestDatabaseUrl(url);
const database = createDatabase(config);
const admin = new Pool(
  poolOptions(readConfig({ ...process.env, DATABASE_URL: migrationUrl! })),
);
const rateKey = `isolated-shared-address-tests-${randomUUID()}`;
const subjects = new Map<string, VerifiedManagedIdentity>();
const identity = new IdentityService(database.db, {
  rateKey,
  managedAuthVerifier: async (token) => {
    const subject = subjects.get(token);
    if (!subject) throw new ApiError('UNAUTHORIZED');
    return subject;
  },
  managedLiveSessionReader: async () => true,
  managedAuthDeletion: async () => {},
});
const transactions = new Map<string, Record<string, unknown>>();
const users = new Set<string>();
const purchases = new Set<string>();
const bucketKeys = new Set<string>();
const bucket = (lane: string, subject: string) => {
  const key = createHmac('sha256', rateKey)
    .update(`${lane}:${subject}`)
    .digest('hex');
  bucketKeys.add(key);
  return key;
};
let app: ReturnType<typeof buildApp>;
let storeRequests: StoreRequest[];

beforeAll(async () => {
  const [chain, connect] = await Promise.all([
    createTestChain(),
    createConnectKey(),
  ]);
  const store = createTestStore(chain, connect.publicKey, transactions);
  storeRequests = store.requests;
  app = buildApp({
    logger: false,
    checkDatabase: async () => {},
    identity,
    billing: createAppleTransactions(
      { ...testBilling, privateKey: connect.pem },
      { transport: store.transport, rootFingerprints: [chain.rootFingerprint] },
    ),
  });
});
afterAll(async () => {
  try {
    await admin.query(
      'delete from justgo.identity_rate_buckets where key = any($1)',
      [[...bucketKeys]],
    );
    await admin.query(
      'delete from justgo.app_store_subscriptions where original_transaction_id = any($1)',
      [[...purchases]],
    );
    for (const id of users) {
      for (const table of ['managed_auth_sessions', 'managed_auth_accounts'])
        await admin.query(`delete from justgo.${table} where user_id=$1`, [id]);
      await admin.query('delete from justgo.users where id=$1', [id]);
    }
  } finally {
    await Promise.all([database.pool.end(), admin.end()]);
  }
});

/** A synthetic Auth user's bearer and device, both fixed across requests. */
function person() {
  const token = `synthetic.${randomUUID()}.proof`;
  const authUserId = randomUUID();
  subjects.set(token, {
    authUserId,
    sessionId: randomUUID(),
    expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
    guest: false,
  });
  bucket('auth-subject-sign-in', authUserId);
  return { token, authUserId, deviceId: randomUUID() };
}
type Person = ReturnType<typeof person>;
const signIn = async (who: Person, remoteAddress: string) => {
  const response = await apiRequest(app, {
    method: 'POST',
    url: '/v1/auth/session',
    remoteAddress,
    headers: { authorization: `Bearer ${who.token}` },
    payload: { deviceId: who.deviceId },
  });
  if (response.statusCode === 200) {
    const { userId } = response.json() as { userId: string };
    users.add(userId);
    bucket('account-billing', userId);
  }
  return response;
};
const sessionCheck = (who: Person, remoteAddress: string) =>
  apiRequest(app, {
    url: '/v1/auth/session',
    remoteAddress,
    headers: { authorization: `Bearer ${who.token}` },
  });
let serial = 0n;
const base = 5_000_000_000_000_000n + BigInt(Math.floor(Math.random() * 1e12));
function purchase() {
  const transactionId = String(base + ++serial);
  transactions.set(
    transactionId,
    transactionPayload({ transactionId, originalTransactionId: transactionId }),
  );
  purchases.add(transactionId);
  return transactionId;
}
const verify = (token: string, transactionId: string, remoteAddress: string) =>
  apiRequest(app, {
    method: 'POST',
    url: '/v1/billing/verifications',
    remoteAddress,
    headers: { authorization: `Bearer ${token}` },
    payload: { transactionId },
  });
/** Requests with a bearer Auth refuses: each counts only against the address. */
async function untilAddressLimited(
  send: () => Promise<{ statusCode: number }>,
  ceiling: number,
) {
  for (let sent = 1; sent <= ceiling; sent++) {
    const { statusCode } = await send();
    if (statusCode === 429) return sent;
    expect(statusCode).toBe(401);
  }
  return undefined;
}

describe('rate limits behind one shared address', () => {
  it('counts sign-ins per verified Auth subject and keeps the per-address backstop', async () => {
    const address = '127.61.0.1';
    bucket('managed-auth', address);
    const [first, second, third] = [person(), person(), person()];
    for (let attempt = 1; attempt <= signInSubjectRateLimit; attempt++) {
      const response = await signIn(first, address);
      expect(response.statusCode, response.body).toBe(200);
    }
    // One person past their own budget is refused, from any address, and the
    // session check shares the same budget.
    const refused = await signIn(first, address);
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: 'RATE_LIMITED' });
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect((await signIn(first, '127.61.0.2')).statusCode).toBe(429);
    bucket('managed-auth', '127.61.0.2');
    expect((await sessionCheck(first, address)).statusCode).toBe(429);
    // Someone else behind the same address still signs in and checks a session.
    expect((await signIn(second, address)).statusCode).toBe(200);
    expect((await sessionCheck(second, address)).statusCode).toBe(200);
    // Floods that never verify still stop at the address's backstop, counting
    // every request the address already sent.
    const used = signInSubjectRateLimit + 4;
    const limitedAt = await untilAddressLimited(
      () =>
        apiRequest(app, {
          method: 'POST',
          url: '/v1/auth/session',
          remoteAddress: address,
          headers: { authorization: 'Bearer synthetic.unknown.proof' },
          payload: { deviceId: randomUUID() },
        }),
      managedAuthAddressRateLimit,
    );
    expect(used + (limitedAt ?? Infinity)).toBe(
      managedAuthAddressRateLimit + 1,
    );
    expect((await signIn(third, address)).statusCode).toBe(429);
    expect((await signIn(third, '127.61.0.3')).statusCode).toBe(200);
    bucket('managed-auth', '127.61.0.3');
  }, 60_000);

  it('counts purchase checks per verified account, asks Apple only within it and keeps the per-address backstop', async () => {
    const address = '127.62.0.1';
    const signInAddress = '127.62.0.2';
    bucket('billing', address);
    bucket('managed-auth', signInAddress);
    const [first, second] = [person(), person()];
    for (const who of [first, second])
      expect((await signIn(who, signInAddress)).statusCode).toBe(200);
    for (let attempt = 1; attempt <= billingAccountRateLimit; attempt++) {
      const response = await verify(first.token, purchase(), address);
      expect(response.statusCode, response.body).toBe(200);
    }
    const askedApple = storeRequests.length;
    const refused = await verify(first.token, purchase(), address);
    expect(refused.statusCode).toBe(429);
    expect(refused.json()).toMatchObject({ code: 'RATE_LIMITED' });
    // The account past its budget never reached Apple.
    expect(storeRequests).toHaveLength(askedApple);
    // Another account behind the same address keeps its own budget.
    const other = await verify(second.token, purchase(), address);
    expect(other.statusCode, other.body).toBe(200);
    // Unverified bearers never reach Apple and stop at the address backstop.
    const asked = storeRequests.length;
    const used = billingAccountRateLimit + 2;
    const limitedAt = await untilAddressLimited(
      () => verify('synthetic.unknown.proof', purchase(), address),
      billingAddressRateLimit,
    );
    expect(storeRequests).toHaveLength(asked);
    expect(used + (limitedAt ?? Infinity)).toBe(billingAddressRateLimit + 1);
    expect((await verify(second.token, purchase(), address)).statusCode).toBe(
      429,
    );
  }, 60_000);
});
