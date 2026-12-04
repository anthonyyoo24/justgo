import { waitFor } from '@testing-library/react-native';
import type { JournalStorage } from '../../data/activity/model';
import { AccountClient } from '../../lib/network/account-client';
import { createHttpClient } from '../../lib/network/http';
import { PaidAccess } from '../access/paid-access';
import { onboardingPaywallParams, Paywall, paywallMessages } from './paywall';
import type { PaywallOutcome } from './superwall';

const api = 'http://localhost:3000';
const owner = 'owner-a';
const transactionId = '2000000123456789';
const pendingKey = `justgo:v1:${owner}:purchase-pending`;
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

/** One phone's storage, kept across a simulated kill. */
function phone() {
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
  return { values, storage };
}

/** A launch of the app: real access and client over the phone's storage. */
function launch(
  device: ReturnType<typeof phone>,
  outcomes: PaywallOutcome[] = [],
) {
  let access = unpaid as unknown;
  let grantsOnVerify = true;
  const verifications: (() => Response | Promise<Response>)[] = [];
  const posted: unknown[] = [];
  const fetcher = jest.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const path = new URL(String(input)).pathname;
      if (path === '/v1/billing/verifications') {
        posted.push(JSON.parse(String(init?.body)));
        const next = verifications.shift();
        if (!next) throw new Error('unexpected verification');
        const response = await next();
        // Like the API, a verified purchase is what the next access check answers.
        if (response.ok && grantsOnVerify) {
          const body = (await response.clone().json()) as { status?: string };
          if (body.status === 'verified') access = body;
        }
        return response;
      }
      return json(access);
    },
  );
  const session = { userId: owner, token: 'a'.repeat(64) };
  const client = new AccountClient(createHttpClient(api, fetcher), {
    current: () => session,
    renew: async () => session,
    reject: () => {},
  });
  client.changeAccount(owner);
  const paid = new PaidAccess({
    url: api,
    storage: device.storage,
    client,
    now: () => now,
  });
  const present = jest.fn(async (): Promise<PaywallOutcome> => {
    const next = outcomes.shift();
    if (!next) throw new Error('unexpected paywall');
    return next;
  });
  const notify = jest.fn<void, [string]>();
  const paywall = new Paywall({
    present,
    access: paid,
    storage: device.storage,
    notify,
  });
  return {
    access: paid,
    paywall,
    present,
    notify,
    verifications,
    posted,
    answerAccess: (next: unknown) => {
      access = next;
    },
    /** The access check stops following verified purchases, as when it cannot be reached. */
    holdAccess: () => {
      grantsOnVerify = false;
    },
  };
}

const purchased = (id: string | null = transactionId): PaywallOutcome => ({
  kind: 'purchased',
  transactionId: id,
});
const signIn = (app: ReturnType<typeof launch>) =>
  app.access.changeOwner({ id: owner, kind: 'account' });

describe('Paywall.open', () => {
  it('unlocks without a paywall when access is already verified', async () => {
    const app = launch(phone());
    app.answerAccess(verified);
    signIn(app);
    await expect(app.paywall.open('start_challenge')).resolves.toBe('unlocked');
    expect(app.present).not.toHaveBeenCalled();
  });

  it('unlocks a purchase only after the API verifies it', async () => {
    const device = phone();
    const app = launch(device, [purchased()]);
    signIn(app);
    app.verifications.push(() => {
      // The purchase waits as pending while the API is asked.
      expect(JSON.parse(device.values.get(pendingKey)!)).toEqual({
        version: 1,
        owner,
        transactionId,
      });
      expect(app.access.canStart()).toBe(false);
      return json(verified);
    });
    await expect(app.paywall.open('start_challenge')).resolves.toBe('unlocked');
    expect(app.present).toHaveBeenCalledWith('start_challenge', undefined);
    expect(app.posted).toEqual([{ transactionId }]);
    expect(app.notify.mock.calls).toEqual([[paywallMessages.verifying]]);
    expect(app.access.canStart()).toBe(true);
    expect(device.values.has(pendingKey)).toBe(false);
  });

  it('verifies a restore the same way', async () => {
    const app = launch(phone(), [{ kind: 'restored', transactionId }]);
    signIn(app);
    app.verifications.push(() => json(verified));
    await expect(app.paywall.open('start_challenge')).resolves.toBe('unlocked');
    expect(app.posted).toEqual([{ transactionId }]);
  });

  it('stays locked and silent when the paywall is cancelled', async () => {
    const app = launch(phone(), [{ kind: 'declined' }]);
    signIn(app);
    await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(app.notify).not.toHaveBeenCalled();
    expect(app.posted).toEqual([]);
  });

  it('says a failed purchase failed', async () => {
    const app = launch(phone(), [{ kind: 'failed' }]);
    signIn(app);
    await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(app.notify.mock.calls).toEqual([[paywallMessages.failed]]);
  });

  it('asks to try again when no transaction can be found yet', async () => {
    const app = launch(phone(), [purchased(null)]);
    signIn(app);
    await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(app.notify.mock.calls).toEqual([
      [paywallMessages.missingTransaction],
    ]);
    expect(app.posted).toEqual([]);
  });

  it.each([
    ['refused', () => failure('NOT_FOUND', 404), paywallMessages.refused],
    ['unpaid', () => json(unpaid), paywallMessages.refused],
    ['conflict', () => failure('CONFLICT', 409), paywallMessages.conflict],
  ])(
    'keeps a %s purchase locked, says why and drops it',
    async (_name, answer, message) => {
      const device = phone();
      const app = launch(device, [purchased()]);
      signIn(app);
      app.verifications.push(answer);
      await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
      expect(app.notify.mock.calls).toEqual([
        [paywallMessages.verifying],
        [message],
      ]);
      expect(app.access.canStart()).toBe(false);
      expect(device.values.has(pendingKey)).toBe(false);
    },
  );

  it('keeps an unverifiable purchase pending and confirms it after a kill', async () => {
    const device = phone();
    const first = launch(device, [purchased()]);
    signIn(first);
    first.verifications.push(() => failure('UNAVAILABLE', 503));
    await expect(first.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(first.notify.mock.calls).toEqual([
      [paywallMessages.verifying],
      [paywallMessages.unavailable],
    ]);
    expect(device.values.has(pendingKey)).toBe(true);

    // The app is killed and launched again. Resuming never shows a paywall.
    const second = launch(device);
    second.verifications.push(() => json(verified));
    const stop = second.paywall.start();
    signIn(second);
    await waitFor(() => expect(second.access.canStart()).toBe(true));
    await waitFor(() => expect(device.values.has(pendingKey)).toBe(false));
    expect(second.posted).toEqual([{ transactionId }]);
    expect(second.present).not.toHaveBeenCalled();
    expect(second.notify).not.toHaveBeenCalled();
    expect(second.access.canStart()).toBe(true);
    expect(device.values.has(pendingKey)).toBe(false);
    stop();
  });

  it('keeps a verified purchase pending until the access check grants it', async () => {
    const device = phone();
    const app = launch(device, [purchased()]);
    app.holdAccess();
    signIn(app);
    app.verifications.push(() => json(verified));
    await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(app.notify.mock.calls).toEqual([
      [paywallMessages.verifying],
      [paywallMessages.unavailable],
    ]);
    expect(device.values.has(pendingKey)).toBe(true);
  });

  it('retries a pending purchase before it shows the paywall again', async () => {
    const device = phone();
    device.values.set(
      pendingKey,
      JSON.stringify({ version: 1, owner, transactionId }),
    );
    const app = launch(device);
    signIn(app);
    app.verifications.push(() => json(verified));
    await expect(app.paywall.open('start_challenge')).resolves.toBe('unlocked');
    expect(app.present).not.toHaveBeenCalled();
    expect(app.posted).toEqual([{ transactionId }]);
  });

  it('ignores a pending purchase saved for another owner', async () => {
    const device = phone();
    device.values.set(
      pendingKey,
      JSON.stringify({ version: 1, owner: 'owner-b', transactionId }),
    );
    const app = launch(device, [{ kind: 'declined' }]);
    signIn(app);
    await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(app.posted).toEqual([]);
    expect(app.present).toHaveBeenCalledTimes(1);
  });

  it('asks to connect when there is no owner to verify for', async () => {
    const app = launch(phone());
    await expect(app.paywall.open('start_challenge')).resolves.toBe('locked');
    expect(app.present).not.toHaveBeenCalled();
    expect(app.notify.mock.calls).toEqual([[paywallMessages.offline]]);
  });

  it('shares one run between overlapping calls', async () => {
    const app = launch(phone(), [purchased()]);
    signIn(app);
    app.verifications.push(() => json(verified));
    const [first, second] = await Promise.all([
      app.paywall.open('start_challenge'),
      app.paywall.open('start_challenge'),
    ]);
    expect([first, second]).toEqual(['unlocked', 'unlocked']);
    expect(app.present).toHaveBeenCalledTimes(1);
  });
});

describe('onboardingPaywallParams', () => {
  it('passes the goal, the start date and the date 60 days later', () => {
    expect(
      onboardingPaywallParams({ goal: 'confidence', startDate: '2026-12-04' }),
    ).toEqual({
      goal: 'confidence',
      start_date: '2026-12-04',
      target_date: '2027-02-02',
    });
  });

  it('refuses a start date that is not a calendar day', () => {
    expect(() =>
      onboardingPaywallParams({ goal: 'x', startDate: '12/04/2026' }),
    ).toThrow('startDate must be YYYY-MM-DD');
  });
});
