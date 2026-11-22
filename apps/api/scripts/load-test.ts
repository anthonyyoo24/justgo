// Load test for saving, history and purchase checks. Loopback justgo_test only,
// synthetic accounts only. The server runs in this process with the configured
// rate limits; the load driver runs in a child process so the server's
// CPU and event loop are measured on their own. Method and results live in
// docs/operations/SERVER_RELEASES.md ("Load test").
import { execFileSync, fork } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { Hono } from 'hono';
import pg from 'pg';
import { z } from 'zod';
import type { ApiEnvironment } from '../src/http/request.js';
import { listen } from '../src/http/node-server.js';
import { localTestDatabaseUrl } from './local-test-database.js';
import { buildApp } from '../src/build-app.js';
import { createDatabase, checkDatabase } from '../src/db/client.js';
import { readConfig } from '../src/config.js';
import { IdentityService } from '../src/identity/service.js';
import {
  FixtureProviders,
  fixtureProviderRoutes,
} from './fixture-providers.js';
import { createAppleTransactions } from '../src/billing/apple.js';
import { parse } from '../src/http/parse.js';
import { parseRequestBody, requestBody } from '../src/http/request.js';
import {
  createConnectKey,
  createTestChain,
  createTestStore,
  testBilling,
  transactionPayload,
} from './apple-test-store.js';

type Card = { challengeId: string; venue: string; levelId: string };
type DriverPlan = {
  base: string;
  users: number;
  seconds: number;
  seed: number;
  sharedAddress: boolean;
  burst: number;
  cards: Card[];
};
type Sample = { op: string; ms: number; status: number };

if (process.argv[2] === 'driver') await driver();
else await server();

async function server() {
  const config = readConfig();
  const url = localTestDatabaseUrl(config.DATABASE_URL);
  if (
    process.env.VERCEL ||
    process.env.NODE_ENV === 'production' ||
    url.username !== 'justgo_runtime'
  )
    throw new Error('The load test requires local justgo_test');
  const adminUrl = localTestDatabaseUrl(
    process.env.JUSTGO_TEST_ADMIN_DATABASE_URL ?? '',
  );
  const database = createDatabase(config);
  const admin = new pg.Client({ connectionString: adminUrl.toString() });
  await admin.connect();
  const cards = (
    await admin.query<Card>(
      `select v.challenge_id as "challengeId", v.venue_id as venue, c.level_id as "levelId"
       from justgo.venue_cards v join justgo.challenges c on c.id=v.challenge_id
       order by v.challenge_id, v.venue_id limit 40`,
    )
  ).rows;
  const providers = new FixtureProviders({ guests: true });
  const appleTransactions = new Map<string, Record<string, unknown>>();
  const [chain, connect] = await Promise.all([
    createTestChain(),
    createConnectKey(),
  ]);
  const store = createTestStore(chain, connect.publicKey, appleTransactions);
  const apple = createAppleTransactions(
    { ...testBilling, privateKey: connect.pem },
    { transport: store.transport, rootFingerprints: [chain.rootFingerprint] },
  );
  let appleSerial = 4_200_000_000_000_000n + BigInt(Date.now());
  const app = buildApp({
    logger: false,
    // Each virtual phone gets its own address unless the run models one
    // shared address (carrier NAT), as cf-connecting-ip would give hosted.
    clientAddress: (context) =>
      context.req.header('x-load-client') ?? '127.0.0.1',
    identity: new IdentityService(database.db, {
      // A fresh key keeps this run's buckets apart from earlier runs.
      rateKey: `load-test:${randomUUID()}`,
      rateLimit: config.IDENTITY_RECOVERY_RATE_LIMIT,
      activityWriteRateLimit: config.ACTIVITY_WRITE_RATE_LIMIT,
      accountExportRateLimit: config.ACCOUNT_EXPORT_RATE_LIMIT,
      managedAuthVerifier: providers.verify,
      managedLiveSessionReader: providers.live,
      managedAuthDeletion: providers.erase,
    }),
    origins: [],
    checkDatabase: () => checkDatabase(database.pool),
    billing: apple,
  });
  const fixtures = new Hono<ApiEnvironment>();
  fixtureProviderRoutes(fixtures, providers);
  fixtures.post('/apple-transactions', parseRequestBody(), (context) => {
    const input = parse(
      z.object({ appAccountToken: z.uuid() }).strict(),
      requestBody(context),
    );
    const transactionId = String(++appleSerial);
    appleTransactions.set(
      transactionId,
      transactionPayload({
        transactionId,
        originalTransactionId: transactionId,
        appAccountToken: input.appAccountToken,
      }),
    );
    return context.json({ transactionId });
  });
  app.route('/__fixtures', fixtures);

  const port = Number(process.env.LOAD_PORT ?? 54400);
  const listener = await listen(app, { host: '127.0.0.1', port });
  const plan: DriverPlan = {
    base: `http://127.0.0.1:${port}`,
    users: Number(process.env.LOAD_USERS ?? 50),
    seconds: Number(process.env.LOAD_SECONDS ?? 30),
    seed: Number(process.env.LOAD_SEED ?? 200),
    sharedAddress: process.env.LOAD_SHARED_ADDRESS === 'on',
    burst: Number(process.env.LOAD_BURST ?? 200),
    cards,
  };

  // Server-side samples: pool queue, lock waits, event-loop delay, CPU.
  const loop = monitorEventLoopDelay({ resolution: 10 });
  const pool = { maxWaiting: 0, waitingSum: 0, samples: 0 };
  const locks = { max: 0, sum: 0, samples: 0, activeMax: 0 };
  let sampling = false;
  const poolTimer = setInterval(() => {
    if (!sampling) return;
    pool.maxWaiting = Math.max(pool.maxWaiting, database.pool.waitingCount);
    pool.waitingSum += database.pool.waitingCount;
    pool.samples++;
  }, 20);
  let lockQuery: Promise<unknown> | undefined;
  const lockTimer = setInterval(() => {
    if (!sampling || lockQuery) return;
    lockQuery = admin
      .query<{ waiting: number; active: number }>(
        `select count(*) filter (where wait_event_type='Lock')::int as waiting,
                count(*) filter (where state='active')::int as active
         from pg_stat_activity where usename='justgo_runtime'`,
      )
      .then(({ rows: [row] }) => {
        if (!row) return;
        locks.max = Math.max(locks.max, row.waiting);
        locks.activeMax = Math.max(locks.activeMax, row.active);
        locks.sum += row.waiting;
        locks.samples++;
      })
      .finally(() => (lockQuery = undefined));
  }, 100);

  const child = fork(process.argv[1] ?? '', ['driver'], {
    execArgv: process.execArgv,
    env: { ...process.env, LOAD_PLAN: JSON.stringify(plan) },
    stdio: ['ignore', 'inherit', 'inherit', 'ipc'],
  });
  let cpuStart = process.cpuUsage();
  let pgStart = postgresCpuSeconds();
  let wallStart = Date.now();
  const phases: Record<string, unknown>[] = [];
  child.on('message', (message: { phase: string; event: 'start' | 'end' }) => {
    if (message.event === 'start') {
      loop.reset();
      loop.enable();
      Object.assign(pool, { maxWaiting: 0, waitingSum: 0, samples: 0 });
      Object.assign(locks, { max: 0, sum: 0, samples: 0, activeMax: 0 });
      cpuStart = process.cpuUsage();
      pgStart = postgresCpuSeconds();
      wallStart = Date.now();
      sampling = true;
      return;
    }
    sampling = false;
    loop.disable();
    const wall = (Date.now() - wallStart) / 1000;
    const cpu = process.cpuUsage(cpuStart);
    phases.push({
      phase: message.phase,
      poolMax: config.DATABASE_POOL_MAX,
      apiCpuPercent:
        Math.round(((cpu.user + cpu.system) / 1e4 / wall) * 10) / 10,
      postgresCpuPercent:
        Math.round(((postgresCpuSeconds() - pgStart) / wall) * 1000) / 10,
      eventLoopP99Ms: Math.round(loop.percentile(99) / 1e5) / 10,
      poolWaitingMax: pool.maxWaiting,
      poolWaitingMean:
        Math.round((pool.waitingSum / Math.max(1, pool.samples)) * 10) / 10,
      lockWaitsMax: locks.max,
      lockWaitsMean:
        Math.round((locks.sum / Math.max(1, locks.samples)) * 10) / 10,
      activeBackendsMax: locks.activeMax,
    });
  });
  const code = await new Promise<number>((resolve) =>
    child.on('exit', (exit) => resolve(exit ?? 1)),
  );
  clearInterval(poolTimer);
  clearInterval(lockTimer);
  console.info(JSON.stringify({ server: phases }, null, 1));
  await listener.close();
  await database.pool.end();
  await admin.end();
  process.exitCode = code;
}

function postgresCpuSeconds() {
  // Sum CPU time of the local cluster's postmaster and its backends.
  const dataDir = new URL('../../../.local/postgres/', import.meta.url);
  const pid = readFileSync(new URL('postmaster.pid', dataDir), 'utf8').split(
    '\n',
  )[0];
  const table = execFileSync('ps', ['-A', '-o', 'pid=,ppid=,time='], {
    encoding: 'utf8',
  });
  let seconds = 0;
  for (const line of table.trim().split('\n')) {
    const [procId, parent, time] = line.trim().split(/\s+/);
    if (procId !== pid && parent !== pid) continue;
    const parts = (time ?? '0').split(/[:.]/).map(Number);
    // ps time is [[dd-]hh:]mm:ss.cc on macOS
    const [cc = 0, ss = 0, mm = 0, hh = 0] = parts.reverse();
    seconds += hh * 3600 + mm * 60 + ss + cc / 100;
  }
  return seconds;
}

async function driver() {
  const plan = JSON.parse(process.env.LOAD_PLAN ?? '{}') as DriverPlan;
  const send = (phase: string, event: 'start' | 'end') =>
    new Promise<void>((resolve, reject) => {
      if (!process.send) {
        reject(new Error('The load driver runs only as a forked child.'));
        return;
      }
      process.send({ phase, event }, (error: Error | null) => {
        if (error) reject(error);
        else resolve();
      });
    });
  const results: Record<string, unknown> = {
    plan: { ...plan, cards: plan.cards.length },
  };
  let samples: Sample[] = [];

  async function call(
    op: string,
    method: string,
    path: string,
    user: { token?: string; address: string },
    body?: unknown,
  ) {
    const started = performance.now();
    const response = await fetch(`${plan.base}${path}`, {
      method,
      headers: {
        'x-load-client': plan.sharedAddress ? '198.51.100.1' : user.address,
        ...(user.token ? { authorization: `Bearer ${user.token}` } : {}),
        ...(body === undefined ? {} : { 'content-type': 'application/json' }),
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const text = await response.text();
    samples.push({
      op,
      ms: performance.now() - started,
      status: response.status,
    });
    return {
      status: response.status,
      json: () => JSON.parse(text) as Record<string, unknown>,
    };
  }

  const completion = (index: number) => {
    const card = plan.cards[index % plan.cards.length] as Card;
    const started = new Date(Date.now() - (1 + Math.random() * 300) * 86400000);
    return {
      id: randomUUID(),
      ...card,
      instruction: 'Synthetic load-test instruction',
      startedAt: started.toISOString(),
      startTimeZone: 'UTC',
      displayTimeZone: 'UTC',
      activityDate: started.toISOString().slice(0, 10),
    };
  };
  const version = (attemptId: string) => ({
    versionId: randomUUID(),
    attemptId,
    parents: [],
    feelingScaleVersion: 1,
    reflection: {
      feeling: 'a_little_better',
      text: 'Synthetic load-test journal text',
      revision: 1,
    },
  });

  type User = {
    address: string;
    token: string;
    userId: string;
    epoch: number;
    attempts: string[];
  };
  async function signIn(index: number): Promise<User | undefined> {
    const address = `10.${(index >> 16) & 255}.${(index >> 8) & 255}.${index & 255}`;
    const provider = await call(
      'fixture',
      'POST',
      '/__fixtures/provider-sessions',
      { address },
      { provider: 'apple' },
    );
    const token = (provider.json().session as { accessToken: string })
      .accessToken;
    const session = await call(
      'sign-in',
      'POST',
      '/v1/auth/session',
      { address, token },
      { deviceId: randomUUID() },
    );
    if (session.status !== 200) return undefined;
    const body = session.json();
    return {
      address,
      token,
      userId: body.userId as string,
      epoch: body.dataEpoch as number,
      attempts: [],
    };
  }
  async function verify(user: User) {
    const purchase = await call(
      'fixture',
      'POST',
      '/__fixtures/apple-transactions',
      user,
      { appAccountToken: user.userId },
    );
    await call('purchase-check', 'POST', '/v1/billing/verifications', user, {
      transactionId: purchase.json().transactionId,
    });
  }
  async function save(user: User, count: number) {
    const attempts = Array.from({ length: count }, (_, i) =>
      completion(i + user.attempts.length),
    );
    const saved = await call('save', 'POST', '/v1/completion-restores', user, {
      expectedEpoch: user.epoch,
      attempts,
    });
    if (saved.status !== 200) return;
    const ids = attempts.map((attempt) => attempt.id);
    user.attempts.push(...ids);
    await call('journal-save', 'POST', '/v1/journal-sync', user, {
      expectedEpoch: user.epoch,
      versions: ids.map(version),
    });
  }
  async function history(user: User) {
    // The cloud download: every completion page, then every journal page.
    for (const path of ['/v1/completion-restores', '/v1/journal-sync']) {
      let cursor: string | null = null;
      do {
        const page = await call(
          'history-page',
          'GET',
          `${path}?${new URLSearchParams({ limit: '50', ...(cursor ? { cursor } : {}) })}`,
          user,
        );
        if (page.status !== 200) return;
        cursor = page.json().nextCursor as string | null;
      } while (cursor);
    }
  }
  const summarize = (list: Sample[], seconds: number) => {
    const ops: Record<string, unknown> = {};
    for (const op of [...new Set(list.map((sample) => sample.op))]) {
      const of = list.filter((sample) => sample.op === op);
      const ms = of.map((sample) => sample.ms).sort((a, b) => a - b);
      const at = (q: number) =>
        Math.round(
          (ms[Math.min(ms.length - 1, Math.floor(q * ms.length))] ?? 0) * 10,
        ) / 10;
      const statuses: Record<string, number> = {};
      for (const sample of of)
        statuses[sample.status] = (statuses[sample.status] ?? 0) + 1;
      ops[op] = {
        count: of.length,
        perSecond: Math.round((of.length / seconds) * 10) / 10,
        p50: at(0.5),
        p95: at(0.95),
        p99: at(0.99),
        statuses,
      };
    }
    return {
      requests: list.length,
      perSecond: Math.round((list.length / seconds) * 10) / 10,
      ops,
    };
  };
  async function phase(name: string, work: () => Promise<void>) {
    samples = [];
    await send(name, 'start');
    const started = Date.now();
    await work();
    const seconds = (Date.now() - started) / 1000;
    await send(name, 'end');
    results[name] = {
      seconds: Math.round(seconds * 10) / 10,
      ...summarize(
        samples.filter((s) => s.op !== 'fixture'),
        seconds,
      ),
    };
  }

  // 1. Sign-in burst: every user exchanges a session at once.
  let users: User[] = [];
  await phase('sign-in-burst', async () => {
    users = (
      await Promise.all(
        Array.from({ length: Math.max(plan.users, plan.burst) }, (_, i) =>
          signIn(i),
        ),
      )
    ).filter((user): user is User => Boolean(user));
  });
  users = users.slice(0, plan.users);
  // 2. Setup, untimed: a purchase and a seeded history per user.
  samples = [];
  await Promise.all(
    users.map(async (user) => {
      await verify(user);
      for (let done = 0; done < plan.seed; done += 50)
        await save(user, Math.min(50, plan.seed - done));
    }),
  );
  results.setup = summarize(
    samples.filter((s) => s.op !== 'fixture'),
    1,
  ).ops;
  // 3. Mixed closed loop: each phone repeats an action with no think time.
  await phase('mixed', async () => {
    const deadline = Date.now() + plan.seconds * 1000;
    await Promise.all(
      users.map(async (user) => {
        while (Date.now() < deadline) {
          const roll = Math.random();
          if (roll < 0.4) await save(user, 1);
          else if (roll < 0.55) await history(user);
          else if (roll < 0.8) await call('access', 'GET', '/v1/access', user);
          else if (roll < 0.95)
            await call(
              'progress',
              'GET',
              '/v1/progress/summary?timeZone=UTC',
              user,
            );
          else await verify(user);
        }
      }),
    );
  });
  console.info(JSON.stringify({ driver: results }, null, 1));
}
