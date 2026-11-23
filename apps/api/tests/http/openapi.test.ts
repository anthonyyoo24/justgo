import { apiRequest } from '../request.js';
import { drizzle } from 'drizzle-orm/node-postgres';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import {
  openApiDocument,
  managedOpenApiDocument,
  withBilling,
} from '@justgo/contracts/openapi';
import { buildApp } from '../../src/build-app.js';
import { IdentityService } from '../../src/identity/service.js';

const modes = [
  [true, false],
  [false, false],
  [true, true],
  [false, true],
] as const;
const documentFor = (legacyIdentityEnabled: boolean, billing: boolean) => {
  const document = legacyIdentityEnabled
    ? openApiDocument
    : managedOpenApiDocument;
  return billing ? withBilling(document) : document;
};

it.each(modes)(
  'keeps documented methods equal to registered routes with legacy identity enabled=%s and billing=%s',
  async (legacyIdentityEnabled, billing) => {
    const database = drizzle.mock();
    const transaction = vi.spyOn(database, 'transaction');
    const app = buildApp({
      logger: false,
      identity: new IdentityService(database, { rateKey: 'route-contract' }),
      checkDatabase: async () => {},
      legacyIdentityEnabled,
      ...(billing
        ? {
            billing: () => Promise.reject(new Error('not called')),
            billingEvents: {
              subscriptions: () => Promise.reject(new Error('not called')),
              webhookSecret: `whsec_${'A'.repeat(44)}`,
              repairSecret: 'r'.repeat(32),
            },
          }
        : {}),
    });

    const registered = new Set(
      app.routes
        .filter(
          (route) =>
            route.path.startsWith('/v1/') &&
            !['ALL', 'HEAD', 'OPTIONS'].includes(route.method),
        )
        .map(
          (route) =>
            `${route.method.toLowerCase()} ${route.path.replace(/:([^/]+)/g, '{$1}').replace(/\/$/, '')}`,
        ),
    );
    const methods = new Set([
      'get',
      'post',
      'patch',
      'put',
      'delete',
      'head',
      'options',
    ]);
    const document = documentFor(legacyIdentityEnabled, billing);
    expect((await apiRequest(app, '/openapi.json')).json()).toEqual(document);
    const documented = Object.entries(document.paths).flatMap(([url, path]) =>
      Object.keys(path)
        .filter((method) => methods.has(method))
        .map((method) => `${method} ${url}`),
    );
    expect([...registered].sort()).toEqual(documented.sort());
    expect(transaction).not.toHaveBeenCalled();
  },
);

type Parameter = { name: string; in: string };
type Operation = {
  parameters?: Parameter[];
  responses: Record<string, { description?: string; content?: unknown }>;
};
type PathItem = { parameters?: Parameter[] } & Partial<
  Record<(typeof documentedMethods)[number], Operation>
>;
const documentedMethods = ['get', 'post', 'patch', 'put', 'delete'] as const;
const typedCode = z.object({
  'application/json': z.object({
    schema: z.object({
      properties: z.object({ code: z.object({ const: z.string() }) }),
    }),
  }),
});

const id = '00000000-0000-4000-8000-000000000001';
const restoredCompletion = {
  id,
  challengeId: 'challenge',
  venue: 'streets',
  levelId: 'level-1',
  instruction: 'Historical instruction',
  startedAt: '2026-09-18T23:55:00.000Z',
  startTimeZone: 'America/Toronto',
  displayTimeZone: 'America/Toronto',
  activityDate: '2026-09-18',
};
const secret = 'b'.repeat(64);
const code = 'ABCDEF0123456789';
const validInput: Record<string, { query?: string; payload?: unknown }> = {
  'post /v1/auth/session': { payload: { deviceId: id } },
  'post /v1/sessions': {
    payload: { kind: 'renewal', sessionId: id, sessionToken: secret },
  },
  'patch /v1/attempts/{id}': {},
  'post /v1/credentials': { payload: { id, credential: secret, kind: 'sync' } },
  'delete /v1/devices/{id}': {},
  'delete /v1/credentials/{id}': {},
  'post /v1/transfers': {
    payload: {
      deviceId: id,
      sessionId: id,
      sessionToken: secret,
      credential: secret,
      id,
      code,
      claimSecret: secret,
    },
  },
  'delete /v1/transfers/{id}': { payload: { code } },
  'post /v1/transfer-inspections': { payload: { code } },
  'post /v1/transfer-approvals': { payload: { code, verification: '123456' } },
  'post /v1/auth/logout': { payload: { scope: 'session' } },
  'delete /v1/account': { payload: { confirmation: 'delete-account' } },
  'get /v1/attempts': { query: 'date=2026-10-01' },
  'post /v1/attempts': {
    payload: {
      id,
      challengeId: 'st-01',
      venue: 'streets',
      startedAt: '2026-10-01T12:00:00Z',
      startTimeZone: 'UTC',
    },
  },
  'post /v1/completion-restores': {
    payload: { expectedEpoch: 0, attempts: [restoredCompletion] },
  },
  'post /v1/journal-sync': {
    payload: {
      expectedEpoch: 0,
      versions: [
        {
          versionId: id,
          attemptId: id,
          parents: [],
          feelingScaleVersion: 1,
          reflection: { feeling: null, text: 'Saved writing', revision: 1 },
        },
      ],
    },
  },
  'delete /v1/data': { payload: { expectedEpoch: 0 } },
  'get /v1/progress/summary': { query: 'timeZone=UTC' },
  'get /v1/progress/calendar': { query: 'month=2026-10' },
  'post /v1/billing/verifications': {
    payload: { transactionId: '2000000000000001' },
  },
};

type Dependency =
  | 'database'
  | 'managed verifier'
  | 'guest'
  | 'entitlement'
  | 'upload'
  | 'apple';
// These authenticate with their own secret, so a bearer request stops before
// any dependency and the probe that needs valid input cannot reach one.
const ownSecretRoutes = [
  'post /v1/billing/superwall-events',
  'post /v1/billing/repair',
];
type Probe = {
  status: string;
  rateLimit: 'open' | 'down';
  reaches?: Dependency[];
  request: (
    key: string,
    method: string,
    path: string,
    parameters: Parameter[],
  ) => { url: string; contentType?: string; payload?: string } | undefined;
};
const fill = (path: string, value: string) => path.replace(/\{[^}]+\}/g, value);
function validRequest(key: string, path: string) {
  const input = validInput[key];
  return {
    url: `${fill(path, id)}${input?.query ? `?${input.query}` : ''}`,
    ...(input?.payload === undefined
      ? {}
      : {
          contentType: 'application/json',
          payload: JSON.stringify(input.payload),
        }),
  };
}
const probes: Record<string, Probe> = {
  'invalid input': {
    status: '400',
    rateLimit: 'open',
    request: (_key, method, path, parameters) => {
      const query = parameters
        .filter((parameter) => parameter.in === 'query')
        .map((parameter) => `${parameter.name}=not-valid`)
        .join('&');
      return {
        url: `${fill(path, 'not-valid')}${query ? `?${query}` : ''}`,
        ...(method === 'get'
          ? {}
          : { contentType: 'application/json', payload: '[]' }),
      };
    },
  },
  'oversized body': {
    status: '413',
    rateLimit: 'open',
    request: (_key, method, path) =>
      method === 'get'
        ? undefined
        : {
            url: fill(path, id),
            contentType: 'application/json',
            payload: 'x'.repeat(4 * 1024 * 1024 + 1),
          },
  },
  'unsupported media type': {
    status: '415',
    rateLimit: 'open',
    request: (_key, method, path) =>
      method === 'get'
        ? undefined
        : {
            url: fill(path, id),
            contentType: 'application/xml',
            payload: '<request/>',
          },
  },
  'rate limit down': {
    status: '503',
    rateLimit: 'down',
    request: (key, _method, path) => validRequest(key, path),
  },
  'database and providers down': {
    status: '503',
    rateLimit: 'open',
    reaches: ['managed verifier', 'guest'],
    request: (key, method, path) =>
      method === 'get' || validInput[key] ? validRequest(key, path) : undefined,
  },
};

// With billing on, build-app serves its own guest reader, which reads nothing.
const paidGuestRoutes = ['get /v1/guest/access', 'get /v1/guest/challenges'];
function probeApp(
  legacyIdentityEnabled: boolean,
  billing: boolean,
  rateLimit: Probe['rateLimit'],
  reached = new Set<Dependency>(),
) {
  const database = drizzle.mock();
  vi.spyOn(database, 'transaction').mockImplementation(() => {
    reached.add('database');
    return Promise.reject(new Error('database offline'));
  });
  const offline = (dependency: Dependency) => () => {
    reached.add(dependency);
    return Promise.reject(new Error('provider offline'));
  };
  const identity = new IdentityService(database, {
    rateKey: 'status-contract',
    managedAuthVerifier: offline('managed verifier'),
  });
  if (rateLimit === 'open') vi.spyOn(identity, 'rateLimit').mockResolvedValue();
  return buildApp({
    logger: false,
    identity,
    checkDatabase: async () => {},
    legacyIdentityEnabled,
    guestAccessReader: offline('guest'),
    entitlementReader: offline('entitlement'),
    uploadEligibilityReader: offline('upload'),
    ...(billing
      ? {
          billing: offline('apple'),
          billingEvents: {
            subscriptions: offline('apple'),
            webhookSecret: `whsec_${'A'.repeat(44)}`,
            repairSecret: 'r'.repeat(32),
          },
        }
      : {}),
  });
}

describe.each(modes)(
  'documented statuses with legacy identity enabled=%s and billing=%s',
  (legacyIdentityEnabled, billing) => {
    const paths: Record<string, PathItem> = documentFor(
      legacyIdentityEnabled,
      billing,
    ).paths;
    const operations = Object.entries(paths).flatMap(([path, item]) =>
      documentedMethods.flatMap((method) => {
        const operation = item[method];
        return operation
          ? [
              {
                key: `${method} ${path}`,
                method,
                path,
                operation,
                parameters: [
                  ...(item.parameters ?? []),
                  ...(operation.parameters ?? []),
                ],
              },
            ]
          : [];
      }),
    );

    it.each(Object.entries(probes))(
      'returns the documented status and code for %s',
      async (_name, probe) => {
        const mismatches: string[] = [];
        const reached = new Set<Dependency>();
        let exercised = 0;
        for (const { key, method, path, operation, parameters } of operations) {
          if (billing && paidGuestRoutes.includes(key)) continue;
          if (
            probe.reaches &&
            method !== 'get' &&
            !validInput[key] &&
            !ownSecretRoutes.includes(key)
          )
            mismatches.push(`${key} has no validInput entry`);
          const request = probe.request(key, method, path, parameters);
          if (!request) continue;
          const reachedHere = new Set<Dependency>();
          const response = await apiRequest(
            probeApp(
              legacyIdentityEnabled,
              billing,
              probe.rateLimit,
              reachedHere,
            ),
            {
              method: method.toUpperCase(),
              url: request.url,
              headers: {
                authorization: `Bearer ${'a'.repeat(64)}`,
                'content-type': request.contentType,
              },
              payload: request.payload,
            },
          );
          for (const dependency of reachedHere) reached.add(dependency);
          const status = String(response.statusCode);
          const documented = operation.responses[status];
          if (operation.responses[probe.status]) exercised++;
          if (
            probe.reaches &&
            operation.responses[probe.status] &&
            reachedHere.size === 0
          )
            mismatches.push(`${key} reached no dependency`);
          if (operation.responses[probe.status] && status !== probe.status)
            mismatches.push(
              `${key} documents ${probe.status} but returned ${status}`,
            );
          else if (!documented)
            mismatches.push(`${key} returned undocumented ${status}`);
          else {
            const code = typedCode.safeParse(documented.content);
            if (
              code.success &&
              response.json().code !==
                code.data['application/json'].schema.properties.code.const
            )
              mismatches.push(
                `${key} returned ${status} with undocumented code ${String(response.json().code)}`,
              );
          }
        }
        expect(mismatches).toEqual([]);
        expect(exercised).toBeGreaterThan(0);
        expect([...reached]).toEqual(
          expect.arrayContaining(
            (probe.reaches ?? []).filter(
              (dependency) => !billing || dependency !== 'guest',
            ),
          ),
        );
        // Apple is asked only after the verified account's purchase-check
        // budget commits, so no probe reaches it while the database is down.
        expect(reached.has('apple')).toBe(false);
      },
    );

    it.runIf(billing)(
      'answers guests unpaid with no dependency, because no guest request names a verified transaction',
      async () => {
        const reached = new Set<Dependency>();
        const read = (url: string) =>
          apiRequest(
            probeApp(legacyIdentityEnabled, billing, 'down', reached),
            url,
          );
        const access = await read('/v1/guest/access');
        expect(access.statusCode).toBe(200);
        expect(access.json()).toEqual({
          status: 'unpaid',
          checkedAt: expect.any(String),
        });
        const catalog = await read('/v1/guest/challenges');
        expect(catalog.statusCode).toBe(403);
        expect(catalog.json().code).toBe('ACCESS_REQUIRED');
        expect([...reached]).toEqual([]);
      },
    );

    it('rejects a body only past the limit each operation documents', async () => {
      const units = { KiB: 1024, MiB: 1024 * 1024 };
      const limits = operations.flatMap(({ key, method, path, operation }) => {
        const match = /body exceeds (\d+) (KiB|MiB)/.exec(
          operation.responses['413']?.description ?? '',
        );
        return match
          ? [
              {
                key,
                method,
                path,
                bytes: Number(match[1]) * units[match[2] as keyof typeof units],
              },
            ]
          : [];
      });
      const statuses = await Promise.all(
        limits.flatMap(({ key, method, path, bytes }) =>
          [bytes, bytes + 1].map(async (size) => {
            const response = await apiRequest(
              probeApp(legacyIdentityEnabled, billing, 'open'),
              {
                method: method.toUpperCase(),
                url: fill(path, id),
                headers: {
                  authorization: `Bearer ${'a'.repeat(64)}`,
                  'content-type': 'application/json',
                },
                payload: 'x'.repeat(size),
              },
            );
            return `${key} ${size - bytes} past ${bytes}: ${response.statusCode === 413 ? 'too large' : 'within limit'}`;
          }),
        ),
      );
      expect(limits).toHaveLength(
        operations.filter(({ operation }) => operation.responses['413']).length,
      );
      expect(limits.map(({ bytes }) => bytes)).toEqual(
        expect.arrayContaining([32 * 1024, 4 * 1024 * 1024]),
      );
      expect(statuses).toEqual(
        limits.flatMap(({ key, bytes }) => [
          `${key} 0 past ${bytes}: within limit`,
          `${key} 1 past ${bytes}: too large`,
        ]),
      );
    });
  },
);

describe.each([false, true])(
  'guest account refusals with billing=%s',
  (billing) => {
    const paths: Record<string, PathItem> = documentFor(false, billing).paths;
    const refusing = (operation: Operation) =>
      JSON.stringify(operation.responses['403'] ?? {}).includes(
        'SIGN_IN_REQUIRED',
      );
    it('refuses a guest account with 403 SIGN_IN_REQUIRED on exactly the operations that document it, before any query', async () => {
      const returned: string[] = [];
      const documented: string[] = [];
      for (const [path, item] of Object.entries(paths))
        for (const method of documentedMethods) {
          const operation = item[method];
          if (!operation) continue;
          const key = `${method} ${path}`;
          if (refusing(operation)) documented.push(key);
          const database = drizzle.mock();
          vi.spyOn(database, 'transaction').mockRejectedValue(
            new Error('database offline'),
          );
          const identity = new IdentityService(database, {
            rateKey: 'guest-contract',
            managedAuthVerifier: () =>
              Promise.reject(new Error('provider offline')),
          });
          vi.spyOn(identity, 'rateLimit').mockResolvedValue();
          const queries = vi.fn(() => Promise.reject(new Error('guest query')));
          // The owner transaction is real only up to the session it hands over.
          vi.spyOn(identity.managed!, 'withSession').mockImplementation(
            (_token, work) =>
              work({ execute: queries } as never, {
                userId: id,
                deviceId: id,
                sessionId: id,
                authUserId: id,
                expiresAt: '2026-11-20T00:00:00.000Z',
                dataEpoch: 0,
                guest: true,
              }),
          );
          const request = validRequest(key, path);
          const response = await apiRequest(
            buildApp({
              logger: false,
              identity,
              checkDatabase: async () => {},
              legacyIdentityEnabled: false,
              ...(billing
                ? { billing: () => Promise.reject(new Error('apple offline')) }
                : {}),
            }),
            {
              method: method.toUpperCase(),
              url: request.url,
              headers: {
                authorization: 'Bearer guest.session.token',
                'content-type': request.contentType,
              },
              payload: request.payload,
            },
          );
          if (
            response.statusCode === 403 &&
            response.json().code === 'SIGN_IN_REQUIRED'
          ) {
            returned.push(key);
            expect(queries, key).not.toHaveBeenCalled();
          }
        }
      expect(returned.sort()).toEqual(documented.sort());
      expect(documented).toEqual(
        expect.arrayContaining([
          'post /v1/completion-restores',
          'get /v1/completion-restores',
          'post /v1/journal-sync',
          'get /v1/journal-sync',
          'delete /v1/data',
          'get /v1/account/export',
          'get /v1/attempts',
          'post /v1/attempts',
          'get /v1/progress/summary',
          'get /v1/progress/calendar',
        ]),
      );
    });
  },
);
