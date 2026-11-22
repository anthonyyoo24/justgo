import { drizzle } from 'drizzle-orm/node-postgres';
import { setTimeout as delay } from 'node:timers/promises';
import { expect, it, vi } from 'vitest';
import { ownerTransactions } from '../../src/db/owner-transaction.js';
import { outboundFetch } from '../../src/http/outbound-fetch.js';

function setup(commitDelay = 0) {
  const database = drizzle.mock();
  vi.spyOn(database, 'transaction').mockImplementation(async (work) => {
    await delay(1);
    const result = await work({} as Parameters<typeof work>[0]);
    // COMMIT is one more round trip after the callback settles.
    await delay(commitDelay);
    return result;
  });
  const transport = vi.fn(async () => new Response('sent'));
  return {
    db: ownerTransactions(database),
    send: () => outboundFetch(transport)('https://provider.invalid/'),
    transport,
  };
}

it('refuses provider I/O while the transaction is open, across timers', async () => {
  const { db, send, transport } = setup();
  await db.transaction(async () => {
    await expect(send()).rejects.toThrow('inside an owner transaction');
    await delay(1);
    await expect(send()).rejects.toThrow('inside an owner transaction');
  });
  expect(transport).not.toHaveBeenCalled();
});

it('sends once the transaction returns', async () => {
  const { db, send, transport } = setup();
  await db.transaction(async () => {});
  await expect(send()).resolves.toBeInstanceOf(Response);
  expect(transport).toHaveBeenCalledTimes(1);
});

it('sends work deferred from inside the transaction once it commits', async () => {
  const { db, send, transport } = setup();
  let deferred: Promise<Response> | undefined;
  await db.transaction(async () => {
    deferred = delay(5).then(send);
  });
  await expect(deferred).resolves.toBeInstanceOf(Response);
  expect(transport).toHaveBeenCalledTimes(1);
});

// Settles at once, so a refusal that lands before the assertion is not unhandled.
const outcome = (sent: Promise<Response>) =>
  sent.then(
    () => 'sent',
    (error: Error) => error.message,
  );

it('refuses deferred work that runs after the callback settles but before COMMIT', async () => {
  const { db, send, transport } = setup(20);
  let deferred: Promise<string> | undefined;
  await db.transaction(async () => {
    deferred = outcome(delay(5).then(send));
  });
  expect(await deferred).toMatch('inside an owner transaction');
  expect(transport).not.toHaveBeenCalled();
});

it('sends work deferred from a nested transaction only once the outer one returns', async () => {
  const { db, send, transport } = setup();
  let early: Promise<string> | undefined;
  let late: Promise<string> | undefined;
  await db.transaction(async () => {
    await db.transaction(async () => {
      early = outcome(delay(5).then(send));
      late = outcome(delay(40).then(send));
    });
    await delay(20);
  });
  expect(await early).toMatch('inside an owner transaction');
  expect(await late).toBe('sent');
  expect(transport).toHaveBeenCalledTimes(1);
});
