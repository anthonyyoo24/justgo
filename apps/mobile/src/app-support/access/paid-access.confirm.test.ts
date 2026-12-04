import type { JournalStorage } from '../../data/activity/model';
import { AccountClient } from '../../lib/network/account-client';
import { createHttpClient } from '../../lib/network/http';
import { PaidAccess } from './paid-access';

const api = 'http://localhost:3000';
const owner = 'owner-a';
const guestOwner = 'guest-a';
const transactionId = '2000000123456789';
const now = Date.parse('2026-12-04T12:00:00.000Z');
const iso = (time: number) => new Date(time).toISOString();
const verified = {
  status: 'verified',
  checkedAt: iso(now),
  expiresAt: iso(now + 30 * 86_400_000),
  source: 'subscription',
  productId: 'justgo.annual',
};
const unpaid = { status: 'unpaid', checkedAt: iso(now) };
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: { 'Content-Type': 'application/json' },
    status,
  });
const failure = (code: string, status: number) =>
  json({ code, requestId: 'request-1' }, status);

type Answer = () => Response | Promise<Response>;

function setup({ guest = false }: { guest?: boolean } = {}) {
  const values = new Map<string, string>();
  const storage: JournalStorage = {
    getItem: async (key) => values.get(key) ?? null,
    setItem: async (key, value) => {
      values.set(key, value);
    },
    removeItem: async (key) => {
      values.delete(key);
    },
  };
  // The access check answers unpaid, and each verification takes the next answer.
  const verifications: Answer[] = [];
  const requests: { path: string; method: string; body: unknown }[] = [];
  const fetcher = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      requests.push({
        path,
        method: init?.method ?? 'GET',
        body:
          typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
      });
      if (path === '/v1/billing/verifications') {
        const next = verifications.shift();
        if (!next) throw new Error('unexpected verification');
        return next();
      }
      return json(unpaid);
    },
  );
  const session = (userId: string) => ({
    userId,
    token: (userId === owner ? 'a' : 'c').repeat(64),
  });
  const accounts = new AccountClient(createHttpClient(api, fetcher), {
    current: () => session(owner),
    renew: async () => session(owner),
    reject: () => {},
  });
  accounts.changeAccount(owner);
  const guests = new AccountClient(createHttpClient(api, fetcher), {
    current: () => session(guestOwner),
    renew: async () => session(guestOwner),
    reject: () => {},
  });
  guests.changeAccount(guestOwner);
  const access = new PaidAccess({
    url: api,
    storage,
    client: accounts,
    guestClient: guest
      ? {
          request: (path, schema, options) =>
            guests.request(path, schema, options),
        }
      : null,
    now: () => now,
  });
  return { access, values, verifications, requests, fetcher };
}

const verificationRequests = (
  requests: { path: string; method: string; body: unknown }[],
) => requests.filter(({ path }) => path === '/v1/billing/verifications');

describe('PaidAccess.confirmPurchase', () => {
  it('posts the transaction as the account and saves a verified answer at once', async () => {
    const { access, values, verifications, requests } = setup();
    access.changeOwner({ id: owner, kind: 'account' });
    await access.refresh();
    expect(access.canStart()).toBe(false);
    verifications.push(() => json(verified));
    await expect(access.confirmPurchase(owner, transactionId)).resolves.toBe(
      'verified',
    );
    expect(verificationRequests(requests)).toEqual([
      {
        path: '/v1/billing/verifications',
        method: 'POST',
        body: { transactionId },
      },
    ]);
    expect(access.canStart()).toBe(true);
    await access.settled();
    const saved = [...values.entries()].find(([key]) =>
      key.startsWith(`justgo:v1:${owner}:access:account:`),
    );
    expect(JSON.parse(saved![1])).toMatchObject({ access: verified });
  });

  it('answers unpaid for a lapsed subscription and keeps access refused', async () => {
    const { access, verifications } = setup();
    access.changeOwner({ id: owner, kind: 'account' });
    verifications.push(() => json(unpaid));
    await expect(access.confirmPurchase(owner, transactionId)).resolves.toBe(
      'unpaid',
    );
    expect(access.canStart()).toBe(false);
    expect(access.answer()).toEqual(unpaid);
  });

  it.each([
    ['CONFLICT', 409, 'conflict'],
    ['NOT_FOUND', 404, 'refused'],
    ['INVALID_REQUEST', 400, 'refused'],
    ['UNAVAILABLE', 503, 'unavailable'],
    ['RATE_LIMITED', 429, 'unavailable'],
  ] as const)(
    'maps %s to %s and saves nothing',
    async (code, status, expected) => {
      const { access, verifications } = setup();
      access.changeOwner({ id: owner, kind: 'account' });
      await access.refresh();
      verifications.push(() => failure(code, status));
      await expect(access.confirmPurchase(owner, transactionId)).resolves.toBe(
        expected,
      );
      expect(access.answer()).toEqual(unpaid);
      expect(access.canStart()).toBe(false);
    },
  );

  it('treats an unavailable answer and a dropped connection as unavailable', async () => {
    const { access, verifications } = setup();
    access.changeOwner({ id: owner, kind: 'account' });
    await access.refresh();
    verifications.push(() =>
      json({ status: 'unavailable', checkedAt: iso(now) }),
    );
    await expect(access.confirmPurchase(owner, transactionId)).resolves.toBe(
      'unavailable',
    );
    verifications.push(() => Promise.reject(new TypeError('offline')));
    await expect(access.confirmPurchase(owner, transactionId)).resolves.toBe(
      'unavailable',
    );
    expect(access.answer()).toEqual(unpaid);
  });

  it('saves nothing when the owner changes during the call', async () => {
    const { access, verifications } = setup();
    access.changeOwner({ id: owner, kind: 'account' });
    await access.refresh();
    let release: (response: Response) => void = () => {};
    verifications.push(
      () =>
        new Promise<Response>((resolve) => {
          release = resolve;
        }),
    );
    const confirmation = access.confirmPurchase(owner, transactionId);
    await new Promise((resolve) => setTimeout(resolve, 0));
    access.changeOwner(null);
    release(json(verified));
    await expect(confirmation).resolves.toBe('unavailable');
    expect(access.answer()).toBeNull();
    expect(access.canStart()).toBe(false);
  });

  it('refuses a transaction for an owner that is not current', async () => {
    const { access, requests } = setup();
    access.changeOwner({ id: owner, kind: 'account' });
    await expect(
      access.confirmPurchase('someone-else', transactionId),
    ).resolves.toBe('unavailable');
    expect(verificationRequests(requests)).toEqual([]);
  });

  it('verifies a guest through its guest account', async () => {
    const { access, verifications, fetcher } = setup({ guest: true });
    access.changeOwner({ id: guestOwner, kind: 'guest' });
    verifications.push(() => json(verified));
    await expect(
      access.confirmPurchase(guestOwner, transactionId),
    ).resolves.toBe('verified');
    expect(access.canStart()).toBe(true);
    const call = fetcher.mock.calls.find(([input]) =>
      String(input).endsWith('/v1/billing/verifications'),
    );
    expect(new Headers(call![1]!.headers).get('authorization')).toBe(
      `Bearer ${'c'.repeat(64)}`,
    );
  });

  it('cannot verify for a guest that has no server account yet', async () => {
    const { access, requests } = setup();
    access.changeOwner({ id: guestOwner, kind: 'guest' });
    await expect(
      access.confirmPurchase(guestOwner, transactionId),
    ).resolves.toBe('unavailable');
    expect(verificationRequests(requests)).toEqual([]);
  });
});
