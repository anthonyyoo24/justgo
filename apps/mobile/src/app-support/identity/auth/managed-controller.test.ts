import {
  managedIdentityStateSchema,
  type ManagedIdentityState,
} from './managed-state';
import {
  ManagedIdentityController,
  type PhoneDataMerger,
} from './managed-controller';
import {
  ProviderAuthError,
  type ManagedAuth,
  type ProviderSession,
  type SignInProvider,
} from './types';
import { createMemoryVault } from '../storage';
import type { IdentityApi } from '../api';
import { ApiError } from '../../../lib/network/http';
import { deferred } from '../../../../test-support/journal';

jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const uuid = (n: number) =>
  `10000000-0000-4000-8000-${n.toString().padStart(12, '0')}`;
const session: ProviderSession = {
  authUserId: uuid(40),
  accessToken: 'synthetic-provider-token',
  expiresAt: '2030-01-01T00:00:00.000Z',
  linkedProviders: ['apple'],
};
const account = {
  userId: uuid(50),
  authUserId: session.authUserId,
  deviceId: uuid(2),
  sessionId: uuid(60),
  expiresAt: session.expiresAt,
  dataEpoch: 0,
  guest: false,
};
const legacyInfo = {
  userId: account.userId,
  deviceId: account.deviceId,
  sessionId: account.sessionId,
  expiresAt: account.expiresAt,
};
// An anonymous Auth user and its guest account, numbered by creation order.
const anonymousSession = (n: number): ProviderSession => ({
  authUserId: uuid(70 + n),
  accessToken: `synthetic-anonymous-token-${n}`,
  expiresAt: session.expiresAt,
  linkedProviders: [],
});
const guestAccount = (n: number, guest = true) => ({
  userId: uuid(80 + n),
  authUserId: uuid(70 + n),
  deviceId: uuid(2),
  sessionId: uuid(90 + n),
  expiresAt: session.expiresAt,
  dataEpoch: 0,
  // The API sends guest only when true, so a signed-in account omits it.
  ...(guest ? { guest: true } : {}),
});
function setup(
  connectionDiagnostics = false,
  options: { guestAccounts?: boolean } = {},
) {
  let state: ManagedIdentityState | null = null;
  const stored = new Map<string, string>();
  let provider: ProviderSession | null = null;
  let anonymousUsers = 0;
  const auth: jest.Mocked<ManagedAuth> = {
    initialize: jest.fn(async () => provider),
    signInAnonymously: jest.fn(async () => {
      provider = anonymousSession(++anonymousUsers);
      return provider;
    }),
    signIn: jest.fn(async (providerName: SignInProvider) => {
      void providerName;
      provider = session;
      return provider;
    }),
    refresh: jest.fn(async () => {
      provider = { ...session, accessToken: 'refreshed-provider-token' };
      return provider;
    }),
    linkIdentity: jest.fn(async (providerName: SignInProvider) => {
      void providerName;
      return provider;
    }),
    unlinkIdentity: jest.fn(async (providerName: SignInProvider) => {
      void providerName;
      return session;
    }),
    signOut: jest.fn(async () => {
      provider = null;
    }),
    setActive: jest.fn(),
    subscribe: jest.fn(
      (listener: (session: ProviderSession | null) => void) => {
        void listener;
        return () => {};
      },
    ),
    dispose: jest.fn(),
  };
  const storage = {
    read: jest.fn(async () =>
      state ? managedIdentityStateSchema.parse(state) : null,
    ),
    write: jest.fn(async (next: ManagedIdentityState) => {
      state = managedIdentityStateSchema.parse(next);
    }),
  };
  const calls: {
    method: string;
    path: string;
    body: unknown;
    token: string | undefined;
  }[] = [];
  let failure: Error | null = null;
  let failureFor: (call: (typeof calls)[number]) => Error | null = () => null;
  let returnedAccount = { ...account };
  const verifiedAccounts = new Map<
    string,
    typeof account | Error | (() => Promise<typeof account>)
  >();
  const api: IdentityApi = {
    request: async (method, path, schema, body, token) => {
      calls.push({ method, path, body, token });
      if (failure) throw failure;
      const refused = failureFor({ method, path, body, token });
      if (refused) throw refused;
      // An anonymous token maps to its guest account, and a token linked
      // from it to the same account, no longer a guest.
      const guestToken = /^synthetic-(anonymous|linked)-token-(\d+)$/.exec(
        token ?? '',
      );
      if (guestToken && path === '/auth/session')
        return schema.parse(
          guestAccount(Number(guestToken[2]), guestToken[1] === 'anonymous'),
        );
      if (
        method === 'GET' &&
        path === '/auth/session' &&
        token &&
        verifiedAccounts.has(token)
      ) {
        const value = verifiedAccounts.get(token);
        if (value instanceof Error) throw value;
        return schema.parse(
          typeof value === 'function' ? await value() : value,
        );
      }
      return schema.parse(
        path === '/auth/logout'
          ? { ok: true }
          : path === '/account'
            ? {
                userId: account.userId,
                deletedAt: '2026-10-20T20:00:00.000Z',
                credentialDigests: [],
              }
            : returnedAccount,
      );
    },
  };
  const secureStorage = {
    getItem: jest.fn(async (key: string) => stored.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      stored.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      stored.delete(key);
    }),
  };
  const vault = createMemoryVault();
  const create = () => {
    let id = 1;
    const controller = new ManagedIdentityController({
      auth,
      storage,
      api,
      secureStorage,
      legacyVault: vault,
      randomId: () => uuid(id++),
      connectionDiagnostics,
      ...options,
    });
    controller.setGuestDataMerger(jest.fn(async () => {}));
    controller.setGuestDataRetirer(jest.fn(async () => {}));
    return controller;
  };
  const controller = create();
  return {
    controller,
    create,
    api,
    storage,
    auth,
    calls,
    secureStorage,
    stored,
    vault,
    saved: () => state,
    setFailure: (error: Error | null) => {
      failure = error;
    },
    setFailureFor: (refuse: (call: (typeof calls)[number]) => Error | null) => {
      failureFor = refuse;
    },
    setVerifiedAccount: (
      token: string,
      value: typeof account | Error | (() => Promise<typeof account>),
    ) => verifiedAccounts.set(token, value),
    setAccount: (value: typeof account) => {
      returnedAccount = value;
    },
    setProvider: (value: ProviderSession | null) => {
      provider = value;
    },
    provider: () => provider,
  };
}

it('enters a durable guest collection without creating a server or Auth account', async () => {
  const ctx = setup();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();
  await ctx.controller.initialize();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'welcome',
    needsWelcome: true,
    account: null,
  });
  await ctx.controller.continueAsGuest();
  const guestId = ctx.controller.getSnapshot().collectionId;
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'guest',
    needsWelcome: false,
    collectionKind: 'guest',
  });
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();
  expect(ctx.calls).toEqual([]);
  expect(ctx.auth.signIn).not.toHaveBeenCalled();
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    collectionId: guestId,
    mode: 'guest',
    account: null,
  });
});

it('keeps connection diagnostics disabled by default and outside persisted state', async () => {
  const ctx = setup();
  await ctx.controller.continueAsGuest();
  ctx.setFailure(new ApiError('UNAVAILABLE', uuid(99)));
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot().connectionReference).toBeNull();
  expect(ctx.controller.getSnapshot().message).toContain(
    'Couldn’t finish connecting',
  );
  expect(ctx.saved()).not.toHaveProperty('connectionReference');
  ctx.controller.dispose();
});

it.each([
  'provider-auth',
  'legacy-vault',
  'app-session',
  'adopt-guest',
  'save-account',
  'retire-guest',
] as const)(
  'identifies the %s failure without changing durable recovery boundaries',
  async (phase) => {
    const ctx = setup(true);
    await ctx.controller.continueAsGuest();
    const guest = ctx.controller.getSnapshot().collectionId;
    if (phase === 'provider-auth')
      ctx.auth.signIn.mockRejectedValueOnce(new ProviderAuthError('AUTH'));
    else if (phase === 'legacy-vault')
      jest
        .spyOn(ctx.vault, 'read')
        .mockRejectedValueOnce(new Error('PRIVATE_TOKEN_AND_WRITING'));
    else if (phase === 'app-session')
      ctx.setFailure(new ApiError('UNAVAILABLE', uuid(99)));
    else if (phase === 'adopt-guest')
      ctx.controller.setGuestDataMerger(async () => {
        throw new ApiError('NETWORK');
      });
    else if (phase === 'save-account') {
      const write = ctx.storage.write.getMockImplementation();
      if (!write) throw new Error('Missing fixture storage');
      ctx.storage.write.mockImplementation(async (next) => {
        if (next.mode === 'account')
          throw new Error('PRIVATE_TOKEN_AND_WRITING');
        await write(next);
      });
    } else
      ctx.controller.setGuestDataRetirer(async () => {
        throw new Error('PRIVATE_TOKEN_AND_WRITING');
      });
    await ctx.controller.signIn('google');
    const reference = ctx.controller.getSnapshot().connectionReference;
    expect(reference).toContain(`Dev sign-in reference: ${phase} / `);
    expect(reference).not.toContain('PRIVATE_TOKEN_AND_WRITING');
    if (phase === 'app-session') expect(reference).toContain(uuid(99));
    expect(ctx.saved()).not.toHaveProperty('connectionReference');
    if (phase === 'retire-guest') {
      expect(ctx.saved()).toMatchObject({
        collection: { kind: 'account', id: account.userId },
        guestAdoption: { status: 'copied' },
      });
    } else {
      expect(ctx.controller.getSnapshot().collectionId).toBe(guest);
      expect(ctx.saved()?.pendingSignIn).not.toBeNull();
    }
    ctx.controller.dispose();
    expect(ctx.controller.getSnapshot().connectionReference).toBeNull();
  },
);

it('clears a connection reference for cancellation, a new attempt and success', async () => {
  const ctx = setup(true);
  await ctx.controller.continueAsGuest();
  ctx.setFailure(new ApiError('UNAVAILABLE'));
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot().connectionReference).toContain(
    'app-session / UNAVAILABLE',
  );
  ctx.auth.signIn.mockRejectedValueOnce(new ProviderAuthError('CANCELLED'));
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot().connectionReference).toBeNull();
  ctx.setFailure(null);
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    connectionReference: null,
    account: { userId: account.userId },
  });
  ctx.controller.dispose();
});

it.each(['apple', 'google'] as const)(
  'maps a verified %s identity and automatically adopts phone data',
  async (provider) => {
    const ctx = setup();
    const merge = jest.fn();
    ctx.controller.setGuestDataMerger(merge);
    await ctx.controller.initialize();
    await ctx.controller.continueAsGuest();
    const guest = ctx.saved()!.guestId;
    await ctx.controller.signIn(provider);
    expect(ctx.calls).toEqual([
      {
        method: 'POST',
        path: '/auth/session',
        body: { deviceId: uuid(2) },
        token: session.accessToken,
      },
    ]);
    expect(ctx.controller.currentSession()).toEqual({
      userId: account.userId,
      token: session.accessToken,
    });
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'account',
      account,
      collectionId: account.userId,
      guestId: guest,
    });
    expect(merge).toHaveBeenCalledWith(guest, account.userId, {
      userId: account.userId,
      token: session.accessToken,
    });
    expect(ctx.saved()?.guestAdoption).toEqual({
      ownerId: account.userId,
      status: 'consumed',
    });
    expect(JSON.stringify(ctx.saved())).not.toContain(session.accessToken);
  },
);

it('resumes automatic adoption after failure without exposing an incomplete account', async () => {
  const ctx = setup();
  const merge = jest
    .fn()
    .mockRejectedValueOnce(new Error('Storage full'))
    .mockResolvedValue(undefined);
  ctx.controller.setGuestDataMerger(merge);
  await ctx.controller.initialize();
  await ctx.controller.continueAsGuest();
  const guest = ctx.controller.getSnapshot().collectionId;
  await ctx.controller.signIn('apple');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    collectionId: guest,
    account: null,
    mode: 'guest',
    hasPending: true,
  });
  expect(ctx.controller.currentSession()).toBeNull();
  expect(merge).toHaveBeenCalledWith(guest, account.userId, {
    userId: account.userId,
    token: session.accessToken,
  });
  await ctx.controller.retry();
  expect(merge).toHaveBeenCalledTimes(2);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'account',
    collectionId: account.userId,
    hasPending: false,
  });
});

it('keeps the guest collection and no authenticated projection after a provider subject mismatch', async () => {
  const ctx = setup();
  ctx.setAccount({ ...account, authUserId: uuid(999) });
  await ctx.controller.initialize();
  await ctx.controller.continueAsGuest();
  const guest = ctx.controller.getSnapshot().collectionId;
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'guest',
    collectionId: guest,
    account: null,
  });
  expect(ctx.controller.currentSession()).toBeNull();
});

it('treats provider cancellation quietly and keeps the original guest collection', async () => {
  const ctx = setup();
  ctx.auth.signIn.mockResolvedValueOnce(null);
  await ctx.controller.initialize();
  await ctx.controller.continueAsGuest();
  await ctx.controller.signIn('apple');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'guest',
    hasPending: false,
    message: '',
  });
  expect(ctx.calls).toEqual([]);
});

it('traces callback and app-session failures while keeping redirect adoption retryable', async () => {
  const ctx = setup(true);
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.initialize();
  await ctx.controller.continueAsGuest();
  await ctx.controller.signIn('google');
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    provider: 'google',
    mergeGuest: true,
    guestId: uuid(1),
  });
  expect(ctx.calls).toEqual([]);
  ctx.setProvider(session);
  const callback = ctx.create();
  const merge = jest.fn(async () => {});
  callback.setGuestDataMerger(merge);
  ctx.auth.initialize.mockRejectedValueOnce(new ProviderAuthError('AUTH'));
  await callback.initialize();
  expect(callback.getSnapshot().connectionReference).toBe(
    'Dev sign-in reference: provider-auth / AUTH',
  );
  ctx.setFailure(new ApiError('UNAVAILABLE', uuid(99)));
  await callback.retry();
  expect(callback.getSnapshot()).toMatchObject({
    account: null,
    hasPending: true,
    connectionReference: `Dev sign-in reference: app-session / UNAVAILABLE / ${uuid(99)}`,
  });
  expect(merge).not.toHaveBeenCalled();
  ctx.setFailure(null);
  await callback.retry();
  expect(merge).toHaveBeenCalledTimes(1);
  expect(callback.getSnapshot().account).toEqual(account);
  expect(callback.getSnapshot().connectionReference).toBeNull();
  callback.dispose();
  ctx.controller.dispose();
});

it('fences uploads immediately on offline logout, retains local ownership and retries secure signout after restart', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(ctx.controller.offlineAccountOwner()).toBe(account.userId);
  ctx.setFailure(new ApiError('NETWORK'));
  expect(await ctx.controller.signOut()).toBe(false);
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'signed-out',
    collectionId: account.userId,
    account: null,
    hasPending: true,
  });
  expect(ctx.saved()?.logoutPending).toBe(true);
  expect(ctx.auth.signOut).not.toHaveBeenCalled();
  ctx.setFailure(null);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    mode: 'signed-out',
    collectionId: account.userId,
    hasPending: false,
  });
  expect(ctx.auth.signOut).toHaveBeenCalledTimes(1);
  expect(restarted.offlineAccountOwner()).toBeNull();
});

// #492: a different account no longer fails after the server made its session.
it('brings a signed-out account collection into whichever account signs in next (#492)', async () => {
  const ctx = setup();
  const merge = jest.fn(async () => {});
  const retire = jest.fn(async () => {});
  ctx.controller.setGuestDataMerger(merge);
  ctx.controller.setGuestDataRetirer(retire);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(await ctx.controller.signOut()).toBe(true);
  merge.mockClear();
  retire.mockClear();
  ctx.auth.signIn.mockResolvedValueOnce({ ...session, authUserId: uuid(41) });
  ctx.setAccount({ ...account, authUserId: uuid(41), userId: uuid(51) });
  await ctx.controller.signIn('google');
  expect(merge).toHaveBeenCalledTimes(1);
  expect(merge).toHaveBeenCalledWith(
    account.userId,
    uuid(51),
    { userId: uuid(51), token: session.accessToken },
    'account',
    expect.any(Function),
  );
  expect(retire).toHaveBeenCalledWith(account.userId);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    collectionId: uuid(51),
    collectionKind: 'account',
    account: { userId: uuid(51) },
    message: '',
  });
  expect(ctx.saved()?.collectionAdoption).toBeNull();
});

it('lets a signed-out account sign back in after its pending delete-all refused another account (no owner bound)', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  await ctx.controller.signOut();
  // ActivityRuntime.mergeGuestData refuses a source whose delete-all is
  // pending before it calls beforeCopy.
  ctx.controller.setGuestDataMerger(
    jest.fn(async () => {
      throw new ApiError('UNAVAILABLE');
    }),
  );
  ctx.auth.signIn.mockResolvedValueOnce({ ...session, authUserId: uuid(41) });
  ctx.setAccount({ ...account, authUserId: uuid(41), userId: uuid(51) });
  await ctx.controller.signIn('google');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.saved()?.collectionAdoption ?? null).toBeNull();
  // Signing back into the source account is how its delete-all finishes.
  ctx.auth.signIn.mockResolvedValueOnce({ ...session });
  ctx.setAccount(account);
  await ctx.controller.signIn('apple');
  expect(ctx.controller.currentSession()?.userId).toBe(account.userId);
  expect(ctx.controller.getSnapshot().collectionId).toBe(account.userId);
});

it('keeps an interrupted account collection adoption bound to its first verified owner until it finishes', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  await ctx.controller.signOut();
  const merge = jest.fn<Promise<void>, Parameters<PhoneDataMerger>>(
    async (_source, _owner, _session, _kind, beforeCopy) => {
      await beforeCopy?.();
      throw new Error('Connection lost');
    },
  );
  ctx.controller.setGuestDataMerger(merge);
  ctx.auth.signIn.mockResolvedValue({ ...session, authUserId: uuid(41) });
  ctx.setAccount({ ...account, authUserId: uuid(41), userId: uuid(51) });
  await ctx.controller.signIn('google');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot().collectionId).toBe(account.userId);
  expect(ctx.saved()?.collectionAdoption).toEqual({
    sourceId: account.userId,
    ownerId: uuid(51),
    status: 'pending',
  });
  merge.mockClear();
  ctx.auth.signIn.mockResolvedValue({ ...session, authUserId: uuid(42) });
  ctx.setAccount({ ...account, authUserId: uuid(42), userId: uuid(52) });
  await ctx.controller.signIn('google');
  expect(merge).not.toHaveBeenCalled();
  expect(ctx.controller.getSnapshot().collectionId).toBe(account.userId);
  merge.mockImplementation(async () => {});
  ctx.auth.signIn.mockResolvedValue({ ...session, authUserId: uuid(41) });
  ctx.setAccount({ ...account, authUserId: uuid(41), userId: uuid(51) });
  await ctx.controller.signIn('google');
  expect(merge).toHaveBeenCalledWith(
    account.userId,
    uuid(51),
    { userId: uuid(51), token: session.accessToken },
    'account',
    expect.any(Function),
  );
  expect(ctx.controller.getSnapshot().collectionId).toBe(uuid(51));
});

it('selects the adopting account before retiring the previous account collection and resumes retirement after restart', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  await ctx.controller.signOut();
  ctx.controller.setGuestDataRetirer(
    jest.fn(async () => {
      throw new Error('Storage locked');
    }),
  );
  ctx.auth.signIn.mockResolvedValueOnce({ ...session, authUserId: uuid(41) });
  ctx.setAccount({ ...account, authUserId: uuid(41), userId: uuid(51) });
  await ctx.controller.signIn('google');
  expect(ctx.saved()).toMatchObject({
    collection: { kind: 'account', id: uuid(51) },
    collectionAdoption: {
      sourceId: account.userId,
      ownerId: uuid(51),
      status: 'copied',
    },
  });
  const restarted = ctx.create();
  const retire = jest.fn(async () => {});
  const merge = jest.fn(async () => {});
  restarted.setGuestDataRetirer(retire);
  restarted.setGuestDataMerger(merge);
  await restarted.initialize();
  expect(retire).toHaveBeenCalledWith(account.userId);
  expect(merge).not.toHaveBeenCalled();
  expect(ctx.saved()?.collectionAdoption).toBeNull();
  expect(restarted.getSnapshot().collectionId).toBe(uuid(51));
});

it('brings both a parked guest and the signed-out account collection into a different account', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  // An older build could leave guest writing parked beside an account collection.
  await ctx.storage.write({
    ...ctx.saved()!,
    mode: 'signed-out',
    account: null,
    guestAdoption: null,
  });
  const restarted = ctx.create();
  const merge = jest.fn(async () => {});
  restarted.setGuestDataMerger(merge);
  await restarted.initialize();
  ctx.auth.signIn.mockResolvedValueOnce({ ...session, authUserId: uuid(41) });
  ctx.setAccount({ ...account, authUserId: uuid(41), userId: uuid(51) });
  await restarted.signIn('google');
  const owner = { userId: uuid(51), token: session.accessToken };
  expect(merge.mock.calls).toEqual([
    [ctx.saved()!.guestId, uuid(51), owner],
    [account.userId, uuid(51), owner, 'account', expect.any(Function)],
  ]);
  expect(restarted.getSnapshot().collectionId).toBe(uuid(51));
  expect(ctx.saved()?.guestAdoption?.status).toBe('consumed');
});

it('checks canonical owner with the API before making a stored session available after relaunch', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.setFailure(new ApiError('SESSION_REVOKED'));
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.currentSession()).toBeNull();
  expect(restarted.offlineAccountOwner()).toBeNull();
  expect(restarted.getSnapshot()).toMatchObject({
    mode: 'signed-out',
    account: null,
    collectionId: account.userId,
  });
});

it.each(['API', 'provider'] as const)(
  'retains the saved local account scope without exposing a session when cold %s verification is unavailable',
  async (boundary) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.controller.dispose();
    ctx.calls.length = 0;
    if (boundary === 'API') ctx.setFailure(new ApiError('NETWORK'));
    else
      ctx.auth.initialize.mockRejectedValueOnce(new ProviderAuthError('AUTH'));

    const restarted = ctx.create();
    try {
      await restarted.initialize();
      expect(restarted.getSnapshot()).toMatchObject({
        initialized: true,
        mode: 'signed-out',
        account: null,
        collectionId: account.userId,
        collectionKind: 'account',
      });
      expect(ctx.saved()).toMatchObject({ mode: 'account', account });
      expect(restarted.offlineAccountOwner()).toBe(account.userId);
      expect(restarted.currentSession()).toBeNull();
      expect(ctx.calls.map(({ method, path }) => ({ method, path }))).toEqual(
        boundary === 'API' ? [{ method: 'GET', path: '/auth/session' }] : [],
      );
    } finally {
      restarted.dispose();
    }
  },
);

it.each([
  { change: 'missing', recovery: 'retry' },
  { change: 'different', recovery: 'retry' },
  { change: 'missing', recovery: 'sign in' },
  { change: 'different', recovery: 'sign in' },
] as const)(
  'immediately fences an offline local owner after a $change provider event until a successful $recovery',
  async ({ change, recovery }) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.controller.dispose();
    ctx.setFailure(new ApiError('NETWORK'));
    const restarted = ctx.create();
    const notifyProvider = ctx.auth.subscribe.mock.lastCall![0];
    try {
      await restarted.initialize();
      expect(restarted.getSnapshot().account).toBeNull();
      expect(restarted.offlineAccountOwner()).toBe(account.userId);
      const changed = jest.fn(() => restarted.offlineAccountOwner());
      const unsubscribe = restarted.subscribe(changed);
      try {
        const requestsBefore = ctx.calls.length;
        notifyProvider(
          change === 'missing' ? null : { ...session, authUserId: uuid(999) },
        );
        expect(restarted.offlineAccountOwner()).toBeNull();
        expect(restarted.currentSession()).toBeNull();
        expect(changed).toHaveReturnedWith(null);
        expect(ctx.calls).toHaveLength(requestsBefore);

        // A matching cached provider event alone cannot undo the detach fence.
        notifyProvider(session);
        expect(restarted.offlineAccountOwner()).toBeNull();
        expect(restarted.currentSession()).toBeNull();
        ctx.setFailure(null);
        if (recovery === 'retry') await restarted.retry();
        else await restarted.signIn('apple');
        expect(restarted.offlineAccountOwner()).toBe(account.userId);
        expect(restarted.currentSession()).toEqual({
          userId: account.userId,
          token: session.accessToken,
        });
        expect(ctx.calls.at(-1)).toMatchObject({
          method: recovery === 'retry' ? 'GET' : 'POST',
          path: '/auth/session',
        });
      } finally {
        unsubscribe();
      }
    } finally {
      restarted.dispose();
    }
  },
);

it.each(['SESSION_REVOKED', 'UNAUTHORIZED'] as const)(
  'clears local admission scope synchronously after %s without removing the selected journal',
  async (code) => {
    const ctx = setup();
    try {
      await ctx.controller.initialize();
      await ctx.controller.signIn('apple');
      expect(ctx.controller.offlineAccountOwner()).toBe(account.userId);
      ctx.controller.rejectSession(session.accessToken, code);
      expect(ctx.controller.offlineAccountOwner()).toBeNull();
      expect(ctx.controller.currentSession()).toBeNull();
      expect(ctx.controller.getSnapshot()).toMatchObject({
        account: null,
        collectionId: account.userId,
        collectionKind: 'account',
      });
    } finally {
      ctx.controller.dispose();
    }
  },
);

it.each([
  { change: 'missing', operation: 'retry' },
  { change: 'different', operation: 'retry' },
  { change: 'missing', operation: 'sign in' },
  { change: 'different', operation: 'sign in' },
] as const)(
  'keeps a newer $change provider fence when an older $operation finishes its final account write',
  async ({ change, operation }) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.controller.dispose();
    ctx.setFailure(new ApiError('NETWORK'));
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.offlineAccountOwner()).toBe(account.userId);
    expect(restarted.currentSession()).toBeNull();
    const notifyProvider = ctx.auth.subscribe.mock.lastCall![0];
    const writing = deferred<void>();
    const release = deferred<void>();
    const persist = ctx.storage.write.getMockImplementation()!;
    ctx.storage.write.mockImplementation(async (next) => {
      if (next.mode === 'account' && next.pendingSignIn === null) {
        writing.resolve();
        await release.promise;
      }
      await persist(next);
    });
    ctx.setFailure(null);
    const pending =
      operation === 'retry' ? restarted.retry() : restarted.signIn('apple');
    try {
      await writing.promise;
      expect(ctx.calls.at(-1)).toMatchObject({
        method: operation === 'retry' ? 'GET' : 'POST',
        path: '/auth/session',
      });
      notifyProvider(
        change === 'missing' ? null : { ...session, authUserId: uuid(999) },
      );
      expect(restarted.offlineAccountOwner()).toBeNull();
      // Returning cached provider metadata cannot make the preceding online
      // verification current again while its final write is still pending.
      notifyProvider(session);
      release.resolve();
      await pending;
      expect(restarted.offlineAccountOwner()).toBeNull();
      expect(restarted.currentSession()).toBeNull();
      expect(restarted.getSnapshot()).toMatchObject({
        account: null,
        collectionId: account.userId,
        collectionKind: 'account',
      });
    } finally {
      release.resolve();
      await pending;
      restarted.dispose();
    }
  },
);

it.each(['missing', 'different'] as const)(
  'keeps a newer %s provider fence when an older adoption finishes retiring its guest source',
  async (change) => {
    const ctx = setup();
    await ctx.controller.initialize();
    const retiring = deferred<void>();
    const release = deferred<void>();
    ctx.controller.setGuestDataRetirer(async () => {
      retiring.resolve();
      await release.promise;
    });
    const notifyProvider = ctx.auth.subscribe.mock.lastCall![0];
    const pending = ctx.controller.signIn('apple');
    try {
      await retiring.promise;
      expect(ctx.saved()).toMatchObject({
        mode: 'account',
        collection: { kind: 'account', id: account.userId },
        guestAdoption: { ownerId: account.userId, status: 'copied' },
      });
      notifyProvider(
        change === 'missing' ? null : { ...session, authUserId: uuid(999) },
      );
      expect(ctx.controller.offlineAccountOwner()).toBeNull();
      notifyProvider(session);
      release.resolve();
      await pending;
      expect(ctx.saved()?.guestAdoption?.status).toBe('consumed');
      expect(ctx.controller.offlineAccountOwner()).toBeNull();
      expect(ctx.controller.currentSession()).toBeNull();
      expect(ctx.controller.getSnapshot().account).toBeNull();
    } finally {
      release.resolve();
      await pending;
      ctx.controller.dispose();
    }
  },
);

it('withholds offline scope during a pending provider sign-in and restores it after cancellation', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(ctx.controller.offlineAccountOwner()).toBe(account.userId);
  const pending = deferred<ProviderSession | null>();
  const started = deferred<void>();
  ctx.auth.signIn.mockImplementationOnce(() => {
    started.resolve();
    return pending.promise;
  });
  const signingIn = ctx.controller.signIn('google');
  try {
    await started.promise;
    expect(ctx.saved()?.pendingSignIn?.provider).toBe('google');
    expect(ctx.controller.offlineAccountOwner()).toBeNull();
    pending.resolve(null);
    await signingIn;
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.controller.offlineAccountOwner()).toBe(account.userId);
  } finally {
    pending.resolve(null);
    await signingIn;
    ctx.controller.dispose();
  }
});

// supabase-js 2.119 removes the stored session before it reports a failed
// local sign-out. The controller must still keep its pending step and finish
// it on a retry, with no stored session left to revoke.
it.each(['retry', 'restart'] as const)(
  'finishes a logout on %s after provider sign-out cleared the session and failed',
  async (resume) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.auth.signOut.mockImplementationOnce(async () => {
      ctx.setProvider(null);
      throw new ProviderAuthError('AUTH');
    });
    expect(await ctx.controller.signOut()).toBe(false);
    expect(ctx.saved()?.logoutPending).toBe(true);
    expect(ctx.controller.currentSession()).toBeNull();
    expect(ctx.controller.offlineAccountOwner()).toBeNull();
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'signed-out',
      account: null,
      collectionId: account.userId,
    });
    const logouts = () =>
      ctx.calls.filter((call) => call.path === '/auth/logout');
    expect(logouts()).toHaveLength(1);

    // The first logout revoked the app session, so the server now rejects it.
    ctx.setFailure(new ApiError('SESSION_REVOKED'));
    let controller = ctx.controller;
    if (resume === 'retry') await controller.retry();
    else {
      controller = ctx.create();
      await controller.initialize();
    }
    expect(ctx.saved()?.logoutPending).toBe(false);
    expect(ctx.auth.signOut).toHaveBeenCalledTimes(2);
    // Only the in-memory retry still holds the old token to revoke again.
    expect(logouts()).toHaveLength(resume === 'retry' ? 2 : 1);
    expect(controller.getSnapshot()).toMatchObject({
      mode: 'signed-out',
      account: null,
      collectionId: account.userId,
      hasPending: false,
    });
    expect(controller.currentSession()).toBeNull();
    expect(controller.offlineAccountOwner()).toBeNull();
  },
);

it('finishes a deletion on retry after provider sign-out cleared the session and failed', async () => {
  const ctx = setup();
  const remove = jest.fn(async () => {});
  ctx.controller.setAccountDataRemover(remove);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signOut.mockImplementationOnce(async () => {
    ctx.setProvider(null);
    throw new ProviderAuthError('AUTH');
  });
  await ctx.controller.deleteAccount();
  expect(ctx.auth.signOut).toHaveBeenCalledTimes(1);
  expect(ctx.controller.getSnapshot().deletionStatus).toBe('cleanup');
  expect(ctx.saved()?.deletion?.receipt?.userId).toBe(account.userId);
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();

  await ctx.controller.retry();
  expect(ctx.calls.filter((call) => call.path === '/account')).toHaveLength(1);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(ctx.auth.signOut).toHaveBeenCalledTimes(2);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'welcome',
    account: null,
    deletionStatus: 'deleted',
    hasPending: false,
  });
  expect(ctx.saved()?.deletion).toBeNull();
  expect(ctx.stored.size).toBe(0);
});

it('freezes deletion proof, commits the receipt before cleanup and resumes after local failure', async () => {
  const ctx = setup();
  const remove = jest
    .fn()
    .mockRejectedValueOnce(new Error('Phone locked'))
    .mockResolvedValue(undefined);
  ctx.controller.setAccountDataRemover(remove);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  await ctx.controller.deleteAccount();
  expect(ctx.controller.getSnapshot().deletionStatus).toBe('cleanup');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();
  expect(ctx.saved()?.deletion?.receipt?.userId).toBe(account.userId);
  expect([...ctx.stored.values()]).toEqual([session.accessToken]);
  await ctx.controller.retry();
  expect(ctx.calls.filter((call) => call.path === '/account')).toHaveLength(1);
  expect(remove).toHaveBeenCalledTimes(2);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'welcome',
    deletionStatus: 'deleted',
    account: null,
  });
  expect(ctx.stored.size).toBe(0);
});

it('does not republish an erased account collection when provider sign-out emits a missing session', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const notifyProvider = ctx.auth.subscribe.mock.lastCall![0];
  let removed = false;
  const afterRemoval: ReturnType<ManagedIdentityController['getSnapshot']>[] =
    [];
  ctx.controller.setAccountDataRemover(async (owner) => {
    expect(owner).toBe(account.userId);
    removed = true;
  });
  ctx.auth.signOut.mockImplementationOnce(async () => {
    expect(removed).toBe(true);
    notifyProvider(null);
  });
  const unsubscribe = ctx.controller.subscribe(() => {
    if (removed) afterRemoval.push(ctx.controller.getSnapshot());
  });
  try {
    await ctx.controller.deleteAccount();
    expect(ctx.auth.signOut).toHaveBeenCalledTimes(1);
    expect(afterRemoval.length).toBeGreaterThan(0);
    for (const snapshot of afterRemoval) {
      expect(snapshot).toMatchObject({
        mode: 'welcome',
        account: null,
        deletionStatus: 'deleted',
      });
      expect(snapshot.collectionId).not.toBe(account.userId);
    }
    expect(ctx.controller.offlineAccountOwner()).toBeNull();
    expect(ctx.controller.currentSession()).toBeNull();
  } finally {
    unsubscribe();
    ctx.controller.dispose();
  }
});

it.each(['pending', 'cleanup'] as const)(
  'resumes %s deletion before provider initialization when the Auth user is already unavailable',
  async (stage) => {
    const ctx = setup();
    const remove = jest.fn(async () => {});
    if (stage === 'cleanup')
      remove.mockRejectedValueOnce(new Error('Phone locked'));
    ctx.controller.setAccountDataRemover(remove);
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    if (stage === 'pending') ctx.setFailure(new ApiError('NETWORK'));
    await ctx.controller.deleteAccount();
    expect(ctx.controller.getSnapshot().deletionStatus).toBe(stage);
    expect(ctx.controller.offlineAccountOwner()).toBeNull();
    ctx.setFailure(null);
    ctx.auth.initialize
      .mockClear()
      .mockRejectedValue(new ProviderAuthError('AUTH'));
    const restarted = ctx.create();
    restarted.setAccountDataRemover(remove);
    await restarted.initialize();
    expect(ctx.auth.initialize).not.toHaveBeenCalled();
    expect(restarted.getSnapshot()).toMatchObject({
      mode: 'welcome',
      account: null,
      deletionStatus: 'deleted',
      hasPending: false,
    });
    expect(ctx.saved()?.deletion).toBeNull();
    expect(ctx.stored.size).toBe(0);
    expect(ctx.auth.signOut).toHaveBeenCalledTimes(1);
  },
);

it('does not open another provider or map a late provider result after disposal', async () => {
  const ctx = setup();
  const pending = deferred<ProviderSession>();
  ctx.auth.signIn.mockReturnValue(pending.promise);
  await ctx.controller.initialize();
  const signingIn = ctx.controller.signIn('apple');
  await Promise.resolve();
  await Promise.resolve();
  ctx.controller.dispose();
  pending.resolve(session);
  await signingIn;
  expect(ctx.calls).toEqual([]);
});

it('retains stored data and safe feedback when native/provider configuration is unavailable', async () => {
  const ctx = setup();
  ctx.auth.signIn.mockRejectedValueOnce(new ProviderAuthError('CONFIGURATION'));
  await ctx.controller.initialize();
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot().message).toContain(
    'continue on this phone',
  );
  expect(ctx.calls).toEqual([]);
});

it('keeps the frozen legacy proof for an exact Auth-link retry after its response is lost', async () => {
  const ctx = setup();
  const legacyToken = 'a'.repeat(64);
  await ctx.vault.write({
    deviceId: uuid(2),
    selectedId: null,
    session: { token: legacyToken, info: legacyInfo },
    pending: null,
    savedKey: null,
    registration: null,
  });
  await ctx.controller.initialize();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'signed-out',
    collectionId: account.userId,
  });
  ctx.setFailure(new ApiError('NETWORK'));
  // Freeze a proof from an earlier successful GET before the lost exchange.
  ctx.stored.set(
    'justgo.auth.legacy-link-proof.v1',
    JSON.stringify({
      ownerId: account.userId,
      authUserId: session.authUserId,
      token: legacyToken,
    }),
  );
  await ctx.controller.signIn('apple');
  expect(ctx.calls.at(-1)).toMatchObject({
    path: '/auth/session',
    body: { legacySessionToken: legacyToken },
  });
  ctx.setFailure(null);
  await ctx.controller.retry();
  expect(ctx.calls.filter((call) => call.path === '/sessions/current')).toEqual(
    [],
  );
  expect(ctx.controller.getSnapshot().account?.userId).toBe(account.userId);
  expect(ctx.stored.size).toBe(0);
});

it('keeps a signout storage failure fenced from all subsequent authenticated requests', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('google');
  ctx.storage.write.mockRejectedValueOnce(new ProviderAuthError('STORAGE'));
  expect(await ctx.controller.signOut()).toBe(false);
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'signed-out',
    account: null,
    collectionId: account.userId,
  });
  expect(await ctx.controller.signOut()).toBe(true);
});

it('finishes an existing legacy deletion receipt without any bootstrap or provider account creation', async () => {
  const ctx = setup();
  await ctx.vault.write({
    deviceId: uuid(2),
    selectedId: null,
    session: { token: 'a'.repeat(64), info: legacyInfo },
    pending: {
      kind: 'delete',
      userId: account.userId,
      receipt: {
        userId: account.userId,
        deletedAt: '2026-10-20T20:00:00.000Z',
        credentialDigests: [],
      },
    },
    savedKey: null,
    registration: null,
  });
  const remove = jest.fn(async () => {});
  ctx.controller.setAccountDataRemover(remove);
  await ctx.controller.initialize();
  expect(remove).toHaveBeenCalledWith(account.userId);
  expect(ctx.calls).toEqual([]);
  expect(ctx.auth.signIn).not.toHaveBeenCalled();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'welcome',
    account: null,
    deletionStatus: 'deleted',
  });
});

it('shows a retryable startup error without replacing unreadable saved ownership, then recovers after unlocking', async () => {
  const ctx = setup();
  ctx.storage.read.mockRejectedValueOnce(new ProviderAuthError('STORAGE'));
  await ctx.controller.initialize();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    initialized: true,
    needsWelcome: true,
    account: null,
    collectionId: null,
  });
  expect(ctx.storage.write).not.toHaveBeenCalled();
  expect(ctx.calls).toEqual([]);
  await ctx.controller.retry();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    initialized: true,
    collectionId: uuid(1),
    mode: 'welcome',
  });
  expect(ctx.auth.signIn).not.toHaveBeenCalled();
});

it('does not reuse revoked legacy credentials after linking, logging out and signing in again', async () => {
  const ctx = setup();
  const legacyToken = 'a'.repeat(64);
  await ctx.vault.write({
    deviceId: uuid(2),
    selectedId: null,
    session: { token: legacyToken, info: legacyInfo },
    pending: null,
    savedKey: null,
    registration: null,
  });
  ctx.stored.set(
    'justgo.auth.legacy-link-proof.v1',
    JSON.stringify({
      ownerId: account.userId,
      authUserId: session.authUserId,
      token: legacyToken,
    }),
  );
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(ctx.saved()?.linkedLegacyOwnerIds).toEqual([account.userId]);
  await ctx.controller.signOut();
  await ctx.controller.signIn('apple');
  expect(ctx.controller.currentSession()?.userId).toBe(account.userId);
  expect(
    ctx.calls.filter((call) => call.path === '/sessions/current'),
  ).toHaveLength(0);
  expect(
    ctx.calls
      .filter((call) => call.path === '/auth/session' && call.method === 'POST')
      .at(-1)?.body,
  ).toEqual({ deviceId: uuid(2) });
});

it.each(['NOT_FOUND', 'INVALID_REQUEST'] as const)(
  'keeps the account and local collection after a definitive %s deletion rejection',
  async (code) => {
    const ctx = setup();
    const remove = jest.fn(async () => {});
    ctx.controller.setAccountDataRemover(remove);
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.setFailure(new ApiError(code));
    await ctx.controller.deleteAccount();
    expect(ctx.controller.getSnapshot()).toMatchObject({
      account,
      collectionId: account.userId,
      deletionStatus: null,
      hasPending: false,
    });
    expect(ctx.controller.getSnapshot().message).toContain(
      'Your account has not been deleted.',
    );
    expect(ctx.controller.currentSession()?.userId).toBe(account.userId);
    expect(remove).not.toHaveBeenCalled();
    expect(ctx.stored.size).toBe(0);
  },
);

it('retains the same journal on logout and never re-adopts a consumed guest source', async () => {
  const ctx = setup();
  const merge = jest.fn(async () => {});
  ctx.controller.setGuestDataMerger(merge);
  await ctx.controller.initialize();
  await ctx.controller.continueAsGuest();
  const guestId = ctx.saved()!.guestId;
  await ctx.controller.signIn('apple');
  await ctx.controller.signOut();
  expect(ctx.controller.getSnapshot().collectionId).toBe(account.userId);
  expect(merge).toHaveBeenCalledTimes(1);
  await ctx.controller.signIn('apple');
  expect(merge).toHaveBeenCalledTimes(1);
  expect(merge).toHaveBeenCalledWith(guestId, account.userId, {
    userId: account.userId,
    token: session.accessToken,
  });
});

it('selects the durable destination before source retirement and resumes cleanup after restart', async () => {
  const ctx = setup();
  const retire = jest.fn(async () => {
    throw new Error('Storage locked');
  });
  ctx.controller.setGuestDataRetirer(retire);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(ctx.saved()).toMatchObject({
    collection: { kind: 'account', id: account.userId },
    guestAdoption: { ownerId: account.userId, status: 'copied' },
  });
  expect(ctx.controller.getSnapshot().collectionId).toBe(account.userId);
  const restarted = ctx.create();
  const mergedAgain = jest.fn();
  restarted.setGuestDataMerger(mergedAgain);
  await restarted.initialize();
  expect(ctx.saved()?.guestAdoption?.status).toBe('consumed');
  expect(restarted.getSnapshot().collectionId).toBe(account.userId);
  expect(mergedAgain).not.toHaveBeenCalled();
});

it('retires an already copied source before unavailable Auth while keeping its destination journal selected', async () => {
  const ctx = setup();
  ctx.controller.setGuestDataRetirer(
    jest.fn(async () => {
      throw new Error('Storage locked');
    }),
  );
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(ctx.saved()?.guestAdoption?.status).toBe('copied');
  const guestId = ctx.saved()!.guestId;
  ctx.auth.initialize.mockRejectedValue(new ProviderAuthError('AUTH'));
  const restarted = ctx.create();
  const retire = jest.fn(async () => {});
  const merge = jest.fn(async () => {});
  restarted.setGuestDataRetirer(retire);
  restarted.setGuestDataMerger(merge);
  await restarted.initialize();
  expect(retire).toHaveBeenCalledWith(guestId);
  expect(merge).not.toHaveBeenCalled();
  expect(ctx.saved()?.guestAdoption?.status).toBe('consumed');
  expect(restarted.getSnapshot()).toMatchObject({
    collectionId: account.userId,
    mode: 'signed-out',
    account: null,
  });
});

it('upgrades parked guest writing only after the renewed sign-in disclosure', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  await ctx.storage.write({ ...ctx.saved()!, guestAdoption: null });
  const restarted = ctx.create();
  const merge = jest.fn(async () => {});
  restarted.setGuestDataMerger(merge);
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    account: null,
    collectionId: account.userId,
    mode: 'signed-out',
  });
  expect(merge).not.toHaveBeenCalled();
  await restarted.signIn('apple');
  expect(merge).toHaveBeenCalledWith(ctx.saved()!.guestId, account.userId, {
    userId: account.userId,
    token: session.accessToken,
  });
  expect(ctx.saved()?.guestAdoption?.status).toBe('consumed');
});

it('keeps an interrupted adoption bound to its first verified owner', async () => {
  const ctx = setup();
  const merge = jest.fn().mockRejectedValue(new Error('Connection lost'));
  ctx.controller.setGuestDataMerger(merge);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.setAccount({ ...account, userId: uuid(51) });
  await ctx.controller.signIn('google');
  expect(merge).toHaveBeenCalledTimes(1);
  expect(ctx.saved()?.guestAdoption?.ownerId).toBe(account.userId);
  expect(ctx.controller.getSnapshot().collectionId).toBe(uuid(1));
});

it('deleting an adopted account creates a fresh empty guest identity rather than reopening its source', async () => {
  const ctx = setup();
  ctx.controller.setAccountDataRemover(jest.fn(async () => {}));
  await ctx.controller.initialize();
  const oldGuest = ctx.saved()!.guestId;
  await ctx.controller.signIn('apple');
  await ctx.controller.deleteAccount();
  expect(ctx.saved()?.guestId).not.toBe(oldGuest);
  expect(ctx.saved()?.guestAdoption).toBeNull();
  expect(ctx.saved()?.collection.id).toBe(ctx.saved()?.guestId);
});

const conflicts = [
  {
    signedIn: 'google',
    adding: 'apple',
    message:
      'That Apple ID already has its own JustGO account, so it can’t be added to this one.',
  },
  {
    signedIn: 'apple',
    adding: 'google',
    message:
      'That Google account already has its own JustGO account, so it can’t be added to this one.',
  },
] as const;
async function signInWithOnly(
  ctx: ReturnType<typeof setup>,
  provider: SignInProvider,
) {
  const only = { ...session, linkedProviders: [provider] };
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(only);
    return only;
  });
  await ctx.controller.signIn(provider);
}
const linked: ProviderSession = {
  ...session,
  accessToken: 'synthetic-linked-token',
  linkedProviders: ['apple', 'google'],
};

it('links a new provider to the signed-in account, then signs in with it to the same account and copies nothing', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const merge = jest.fn(async () => {});
  ctx.controller.setGuestDataMerger(merge);
  ctx.auth.linkIdentity.mockImplementationOnce(async () => {
    ctx.setProvider(linked);
    ctx.auth.subscribe.mock.calls[0]![0](linked);
    return linked;
  });
  const offset = ctx.calls.length;
  await ctx.controller.switchProvider('google');
  expect(ctx.auth.linkIdentity).toHaveBeenCalledWith('google');
  expect(ctx.auth.signIn).toHaveBeenCalledTimes(1);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
    linkedProviders: ['apple', 'google'],
    message: '',
  });
  // The old app session is revoked before the linked session registers.
  expect(
    ctx.calls
      .slice(offset)
      .map(({ method, path, token }) => [method, path, token]),
  ).toEqual([
    ['POST', '/auth/logout', session.accessToken],
    ['POST', '/auth/session', linked.accessToken],
  ]);
  expect(merge).not.toHaveBeenCalled();
  expect(ctx.saved()?.pendingSignIn).toBeNull();
  expect(ctx.stored.size).toBe(0);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  restarted.dispose();
  ctx.controller.dispose();
});

it('signs in with a provider already linked to the account without linking it again', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  ctx.auth.signIn.mockImplementationOnce(async () => {
    const both = { ...session, linkedProviders: ['apple', 'google'] as const };
    ctx.setProvider({ ...both, linkedProviders: [...both.linkedProviders] });
    return { ...both, linkedProviders: [...both.linkedProviders] };
  });
  await ctx.controller.signIn('apple');
  expect(ctx.controller.getSnapshot().linkedProviders).toEqual([
    'apple',
    'google',
  ]);
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(linked);
    ctx.auth.subscribe.mock.calls[0]![0](linked);
    return linked;
  });
  const offset = ctx.calls.length;
  await ctx.controller.switchProvider('google');
  expect(ctx.auth.linkIdentity).not.toHaveBeenCalled();
  expect(ctx.auth.signIn).toHaveBeenLastCalledWith('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  expect(
    ctx.calls.slice(offset).map(({ path, token }) => [path, token]),
  ).toEqual([
    ['/auth/logout', session.accessToken],
    ['/auth/session', linked.accessToken],
  ]);
  ctx.controller.dispose();
});

it('signs in when Auth reports the identity was linked elsewhere since the last verification', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  // Auth's adapter returns the unchanged session for an identity already linked.
  ctx.auth.linkIdentity.mockImplementationOnce(async () => session);
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(linked);
    return linked;
  });
  await ctx.controller.switchProvider('google');
  expect(ctx.auth.signIn).toHaveBeenLastCalledWith('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  ctx.controller.dispose();
});

it('turns on a provider while signed out with an ordinary sign-in', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.switchProvider('google');
  expect(ctx.auth.linkIdentity).not.toHaveBeenCalled();
  expect(ctx.auth.signIn).toHaveBeenCalledWith('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  ctx.controller.dispose();
});

it.each(conflicts)(
  'keeps the account, provider and app session when the $adding identity already has its own account',
  async ({ signedIn, adding, message }) => {
    const ctx = setup(true);
    await ctx.controller.initialize();
    await signInWithOnly(ctx, signedIn);
    const before = ctx.controller.getSnapshot();
    ctx.auth.linkIdentity.mockRejectedValueOnce(
      new ProviderAuthError('IDENTITY_EXISTS'),
    );
    const offset = ctx.calls.length;
    await ctx.controller.switchProvider(adding);
    expect(ctx.auth.linkIdentity).toHaveBeenCalledWith(adding);
    expect(ctx.auth.signIn).toHaveBeenCalledTimes(1);
    // An expected, explained refusal carries no developer reference.
    expect(ctx.controller.getSnapshot()).toMatchObject({
      provider: signedIn,
      account: { userId: account.userId },
      collectionId: before.collectionId,
      linkedProviders: [signedIn],
      message,
      connectionReference: null,
    });
    expect(ctx.controller.currentSession()?.token).toBe(session.accessToken);
    // Nothing was revoked or registered, and no switch proof is left behind.
    expect(ctx.calls.slice(offset)).toEqual([]);
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.stored.size).toBe(0);
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.getSnapshot()).toMatchObject({
      provider: signedIn,
      account: { userId: account.userId },
    });
    restarted.dispose();
    ctx.controller.dispose();
  },
);

it('keeps the developer reference for a link that fails for another reason', async () => {
  const ctx = setup(true);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.linkIdentity.mockRejectedValueOnce(new ProviderAuthError('AUTH'));
  await ctx.controller.switchProvider('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: { userId: account.userId },
    connectionReference: 'Dev sign-in reference: provider-auth / AUTH',
  });
  ctx.controller.dispose();
});

it.each(conflicts)(
  'returns to the account with the $adding conflict message after a browser link Auth refused',
  async ({ signedIn, adding, message }) => {
    const ctx = setup(true);
    await ctx.controller.initialize();
    await signInWithOnly(ctx, signedIn);
    ctx.auth.linkIdentity.mockResolvedValueOnce('redirecting');
    await ctx.controller.switchProvider(adding);
    expect(ctx.saved()?.pendingSignIn).toMatchObject({
      provider: adding,
      switching: true,
    });
    ctx.setProvider({
      ...session,
      linkedProviders: [signedIn],
      identityExists: true,
    });
    const offset = ctx.calls.length;
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.getSnapshot()).toMatchObject({
      provider: signedIn,
      account: { userId: account.userId },
      message,
      switchCancelled: true,
      connectionReference: null,
    });
    expect(
      ctx.calls.slice(offset).filter(({ path }) => path === '/auth/logout'),
    ).toEqual([]);
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.stored.size).toBe(0);
    restarted.dispose();
    ctx.controller.dispose();
  },
);

it('finishes a browser link after its callback, revoking the old app session first', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.linkIdentity.mockResolvedValueOnce('redirecting');
  await ctx.controller.switchProvider('google');
  ctx.setProvider({ ...linked, freshSignIn: true });
  const offset = ctx.calls.length;
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
    linkedProviders: ['apple', 'google'],
  });
  const paths = ctx.calls
    .slice(offset)
    .map(({ method, path, token }) => [method, path, token]);
  const logout = paths.findIndex(
    ([, path, token]) =>
      path === '/auth/logout' && token === session.accessToken,
  );
  const register = paths.findIndex(
    ([method, path, token]) =>
      method === 'POST' &&
      path === '/auth/session' &&
      token === linked.accessToken,
  );
  expect(logout).toBeGreaterThanOrEqual(0);
  expect(register).toBeGreaterThan(logout);
  expect(ctx.stored.size).toBe(0);
  restarted.dispose();
  ctx.controller.dispose();
});

it('finishes a saved link switch after restart once the old app session can be revoked', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.linkIdentity.mockImplementationOnce(async () => {
    ctx.setProvider(linked);
    return linked;
  });
  ctx.setFailure(new ApiError('UNAVAILABLE'));
  await ctx.controller.switchProvider('google');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    collectionId: account.userId,
    hasPending: true,
  });
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    provider: 'google',
    switching: true,
    authenticated: true,
  });
  ctx.setFailure(null);
  const offset = ctx.calls.length;
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
    linkedProviders: ['apple', 'google'],
  });
  const logout = ctx.calls.findIndex(
    ({ path, token }, index) =>
      index >= offset &&
      path === '/auth/logout' &&
      token === session.accessToken,
  );
  const register = ctx.calls.findIndex(
    ({ method, path, token }, index) =>
      index >= offset &&
      method === 'POST' &&
      path === '/auth/session' &&
      token === linked.accessToken,
  );
  expect(logout).toBeGreaterThanOrEqual(offset);
  expect(register).toBeGreaterThan(logout);
  expect(ctx.stored.size).toBe(0);
  restarted.dispose();
  ctx.controller.dispose();
});

it('switches the active provider for one linked subject only after fresh auth and revokes the old app session', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const merge = jest.fn(async () => {});
  ctx.controller.setGuestDataMerger(merge);
  const next = {
    ...session,
    accessToken: 'synthetic-google-token',
    linkedProviders: ['apple', 'google'] as const,
  };
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(next);
    ctx.auth.subscribe.mock.calls[0]![0](next);
    return next;
  });
  const offset = ctx.calls.length;
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
    linkedProviders: ['apple', 'google'],
  });
  expect(
    ctx.calls.slice(offset).map(({ path, token }) => [path, token]),
  ).toEqual([
    ['/auth/logout', session.accessToken],
    ['/auth/session', next.accessToken],
  ]);
  expect(merge).not.toHaveBeenCalled();
  expect(ctx.saved()?.provider).toBe('google');
  expect(JSON.stringify(ctx.saved())).not.toContain(session.accessToken);
  expect(JSON.stringify(ctx.saved())).not.toContain(next.accessToken);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot().provider).toBe('google');
  restarted.dispose();
  ctx.controller.dispose();
});

it.each(['cancel', 'failure'] as const)(
  'retains the original account and provider on switch %s, including restart',
  async (outcome) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    const before = ctx.controller.getSnapshot().collectionId;
    if (outcome === 'cancel') ctx.auth.signIn.mockResolvedValueOnce(null);
    else ctx.auth.signIn.mockRejectedValueOnce(new ProviderAuthError('AUTH'));
    const offset = ctx.calls.length;
    await ctx.controller.signIn('google');
    expect(ctx.controller.getSnapshot()).toMatchObject({
      provider: 'apple',
      account: { userId: account.userId },
      collectionId: before,
    });
    expect(ctx.calls.slice(offset)).toEqual([]);
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.stored.size).toBe(0);
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.getSnapshot().provider).toBe('apple');
    restarted.dispose();
    ctx.controller.dispose();
  },
);

it('does not adopt or relabel an unchanged SDK session after interrupted browser switching', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'apple',
    account: { userId: account.userId },
  });
  expect(ctx.saved()?.pendingSignIn).toBeNull();
  expect(ctx.calls.filter(({ path }) => path === '/auth/logout')).toEqual([]);
  restarted.dispose();
  ctx.controller.dispose();
});

it.each([
  [
    'NETWORK',
    'Couldn’t reach JustGO. Your account will reconnect when you’re online. Your saved data was kept.',
  ],
  [
    'UNAVAILABLE',
    'Couldn’t reach JustGO. Your account will reconnect when you’re online. Your saved data was kept.',
  ],
  ['UNAUTHORIZED', 'Please sign in again. Your saved data was kept.'],
] as const)(
  'stays fenced after a switch killed mid-sheet restarts with %s, and says why',
  async (code, message) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.auth.signIn.mockResolvedValueOnce('redirecting');
    await ctx.controller.signIn('google');
    ctx.setVerifiedAccount(session.accessToken, new ApiError(code));
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.currentSession()).toBeNull();
    // #413: a failed restore is no cancel, so the callback must not treat it as one.
    expect(restarted.getSnapshot()).toMatchObject({
      account: null,
      message,
      switchCancelled: false,
    });
    expect(ctx.saved()?.pendingSignIn).toMatchObject({
      switching: true,
      authenticated: false,
    });
    expect(ctx.stored.size).toBe(1);
    restarted.dispose();
    ctx.controller.dispose();
  },
);

it('restores the source with no prompt once a switch killed while offline can reach the server', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  ctx.setVerifiedAccount(session.accessToken, new ApiError('NETWORK'));
  const restarted = ctx.create();
  await restarted.initialize();
  ctx.setVerifiedAccount(session.accessToken, account);
  await restarted.retry({ background: true });
  expect(restarted.getSnapshot()).toMatchObject({
    account: { userId: account.userId },
    provider: 'apple',
    message: '',
  });
  expect(ctx.saved()?.pendingSignIn).toBeNull();
  restarted.dispose();
  ctx.controller.dispose();
});

it('restores the source quietly and marks the switch cancelled after a provider cancel callback', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  expect(ctx.controller.getSnapshot().switchCancelled).toBe(false);
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  // The cancel callback leaves the SDK on the source session it already held.
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    account,
    provider: 'apple',
    message: '',
    hasPending: false,
    switchCancelled: true,
  });
  await restarted.retry();
  expect(restarted.getSnapshot()).toMatchObject({
    account,
    switchCancelled: false,
  });
  restarted.dispose();
  ctx.controller.dispose();
});

it('resumes confirmed callback switching with the old bearer only in secure storage', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  const next = {
    ...session,
    accessToken: 'synthetic-browser-new-token',
    freshSignIn: true,
  };
  ctx.setProvider(next);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot().provider).toBe('google');
  expect(ctx.calls.find(({ path }) => path === '/auth/logout')?.token).toBe(
    session.accessToken,
  );
  expect(ctx.stored.size).toBe(0);
  restarted.dispose();
  ctx.controller.dispose();
});

it('fences the replaced SDK session until old-session revocation succeeds after restart', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const next = { ...session, accessToken: 'synthetic-new-token' };
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(next);
    return next;
  });
  ctx.setFailure(new ApiError('UNAVAILABLE'));
  await ctx.controller.signIn('google');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.offlineAccountOwner()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    provider: null,
    collectionId: account.userId,
    hasPending: true,
  });
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    switching: true,
    authenticated: true,
  });
  expect(
    [...ctx.stored.values()].some((value) =>
      value.includes(session.accessToken),
    ),
  ).toBe(true);
  ctx.setFailure(null);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  expect(ctx.stored.size).toBe(0);
  restarted.dispose();
  ctx.controller.dispose();
});

it('brings the signed-in account collection into a different account on switch and never re-adopts consumed guest data', async () => {
  const ctx = setup();
  const merge = jest.fn(async () => {});
  ctx.controller.setGuestDataMerger(merge);
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const next = {
    ...session,
    authUserId: uuid(41),
    accessToken: 'synthetic-other-owner-token',
    linkedProviders: ['google'] as const,
  };
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(next);
    return next;
  });
  ctx.setAccount({
    ...account,
    userId: uuid(51),
    authUserId: next.authUserId,
    sessionId: uuid(61),
  });
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    collectionId: uuid(51),
    account: { userId: uuid(51) },
  });
  expect(merge.mock.calls).toEqual([
    [
      uuid(1),
      account.userId,
      { userId: account.userId, token: session.accessToken },
    ],
    [
      account.userId,
      uuid(51),
      { userId: uuid(51), token: next.accessToken },
      'account',
      expect.any(Function),
    ],
  ]);
  expect(ctx.calls.find(({ path }) => path === '/auth/logout')?.token).toBe(
    session.accessToken,
  );
  ctx.controller.dispose();
});

it('retains a retryable destination intent when app adoption fails after source revocation', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const next = { ...session, accessToken: 'synthetic-new-provider-token' };
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(next);
    return next;
  });
  const original = ctx.api.request;
  jest.spyOn(ctx.api, 'request').mockImplementation(async (...args) => {
    if (args[0] === 'POST' && args[1] === '/auth/session')
      throw new ApiError('UNAVAILABLE');
    return original(...args);
  });
  await ctx.controller.signIn('google');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot().collectionId).toBe(account.userId);
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    provider: 'google',
    authenticated: true,
  });
  expect(ctx.stored.size).toBe(0);
  jest.restoreAllMocks();
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  restarted.dispose();
  ctx.controller.dispose();
});

it('keeps SDK replacement fenced when saving its authenticated intent fails', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const next = { ...session, accessToken: 'synthetic-new-google-token' };
  ctx.setVerifiedAccount(next.accessToken, new ApiError('UNAUTHORIZED'));
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(next);
    return next;
  });
  const write = ctx.storage.write.getMockImplementation()!;
  ctx.storage.write.mockImplementation(async (state) => {
    if (state.pendingSignIn?.authenticated)
      throw new ProviderAuthError('STORAGE');
    return write(state);
  });
  await ctx.controller.signIn('google');
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    provider: null,
    collectionId: account.userId,
  });
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    switching: true,
    authenticated: false,
  });
  ctx.storage.write.mockImplementation(write);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.currentSession()).toBeNull();
  expect(restarted.getSnapshot().provider).toBeNull();
  expect(restarted.getSnapshot().message).toContain('Please sign in again');
  restarted.dispose();
  ctx.controller.dispose();
});

it('restores a legacy provider hint while preserving exact completed provider metadata on newer accounts', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  await ctx.storage.write({ ...ctx.saved()!, provider: undefined });
  ctx.setProvider({
    ...session,
    provider: 'google',
    linkedProviders: ['apple', 'google'],
  });
  const legacy = ctx.create();
  await legacy.initialize();
  expect(legacy.getSnapshot().provider).toBe('google');
  await ctx.storage.write({ ...ctx.saved()!, provider: 'apple' });
  const current = ctx.create();
  await current.initialize();
  expect(current.getSnapshot().provider).toBe('apple');
  legacy.dispose();
  current.dispose();
  ctx.controller.dispose();
});

it('fences a same-subject SDK replacement notification before provider authorization resolves', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const next = {
    ...session,
    accessToken: 'synthetic-new-same-subject-token',
    linkedProviders: ['apple', 'google'] as const,
  };
  const authorization = deferred<ProviderSession>();
  const notified = deferred<void>();
  ctx.auth.signIn.mockImplementationOnce(() => {
    ctx.setProvider(next);
    ctx.auth.subscribe.mock.calls[0]![0](next);
    notified.resolve();
    return authorization.promise;
  });
  const offset = ctx.calls.length;
  const switching = ctx.controller.signIn('google');
  await notified.promise;
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    provider: null,
    busy: true,
    collectionId: account.userId,
  });
  expect(ctx.calls.slice(offset)).toEqual([]);
  authorization.resolve(next);
  await switching;
  expect(
    ctx.calls.slice(offset).map(({ path, token }) => [path, token]),
  ).toEqual([
    ['/auth/logout', session.accessToken],
    ['/auth/session', next.accessToken],
  ]);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'google',
    account: { userId: account.userId },
  });
  expect(ctx.controller.currentSession()?.token).toBe(next.accessToken);
  ctx.controller.dispose();
});

it.each(['cancel', 'reject'] as const)(
  'keeps SDK sign-out divergence fenced after provider %s',
  async (outcome) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    ctx.auth.signIn.mockImplementationOnce(async () => {
      ctx.setProvider(null);
      ctx.auth.subscribe.mock.calls[0]![0](null);
      if (outcome === 'reject') throw new ProviderAuthError('AUTH');
      return null;
    });
    await ctx.controller.signIn('google');
    expect(ctx.controller.currentSession()).toBeNull();
    expect(ctx.controller.getSnapshot()).toMatchObject({
      account: null,
      provider: null,
      collectionId: account.userId,
    });
    expect(ctx.saved()?.pendingSignIn).toMatchObject({
      switching: true,
      authenticated: false,
    });
    expect(
      [...ctx.stored.values()].some((value) =>
        value.includes(session.accessToken),
      ),
    ).toBe(true);
    ctx.controller.dispose();
  },
);

it('continues normal same-subject token refresh when no switch is pending', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.subscribe.mock.calls[0]![0]({
    ...session,
    accessToken: 'synthetic-ordinary-refresh-token',
  });
  expect(ctx.controller.getSnapshot()).toMatchObject({
    provider: 'apple',
    account: { userId: account.userId },
  });
  expect(ctx.controller.currentSession()?.token).toBe(
    'synthetic-ordinary-refresh-token',
  );
  ctx.controller.dispose();
});

it.each(['cancel', 'reject'] as const)(
  'restores the original app session after its bearer refreshes during switch %s',
  async (outcome) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    const refreshed = {
      ...session,
      accessToken: 'synthetic-source-refreshed-token',
    };
    ctx.setVerifiedAccount(refreshed.accessToken, account);
    const authorization = deferred<ProviderSession | null>();
    const notified = deferred<void>();
    ctx.auth.signIn.mockImplementationOnce(() => {
      ctx.setProvider(refreshed);
      ctx.auth.subscribe.mock.calls[0]![0](refreshed);
      notified.resolve();
      return authorization.promise;
    });
    const offset = ctx.calls.length;
    const switching = ctx.controller.signIn('google');
    await notified.promise;
    expect(ctx.controller.currentSession()).toBeNull();
    if (outcome === 'cancel') authorization.resolve(null);
    else authorization.reject(new ProviderAuthError('AUTH'));
    await switching;
    expect(ctx.controller.getSnapshot()).toMatchObject({
      provider: 'apple',
      account,
      collectionId: account.userId,
    });
    expect(ctx.controller.currentSession()?.token).toBe(refreshed.accessToken);
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.stored.size).toBe(0);
    expect(
      ctx.calls
        .slice(offset)
        .map(({ method, path, token }) => [method, path, token]),
    ).toEqual([['GET', '/auth/session', refreshed.accessToken]]);
    ctx.controller.dispose();
  },
);

it('restores an interrupted source-token refresh on restart without adopting the requested provider', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  const refreshed = {
    ...session,
    accessToken: 'synthetic-restarted-source-token',
  };
  ctx.setProvider(refreshed);
  ctx.setVerifiedAccount(refreshed.accessToken, account);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    provider: 'apple',
    account,
    hasPending: false,
  });
  expect(restarted.currentSession()?.token).toBe(refreshed.accessToken);
  expect(ctx.auth.signIn).toHaveBeenCalledTimes(2);
  expect(ctx.calls.filter(({ path }) => path === '/auth/logout')).toEqual([]);
  expect(ctx.saved()?.pendingSignIn).toBeNull();
  expect(ctx.stored.size).toBe(0);
  restarted.dispose();
  ctx.controller.dispose();
});

it.each(['cancel', 'restart'] as const)(
  'does not restore a replaced same-subject app session after switch %s',
  async (stage) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    const replacement = {
      ...session,
      accessToken: 'synthetic-registered-other-session',
    };
    ctx.setVerifiedAccount(replacement.accessToken, {
      ...account,
      sessionId: uuid(61),
    });
    ctx.auth.signIn.mockImplementationOnce(async () => {
      if (stage === 'restart') return 'redirecting';
      ctx.setProvider(replacement);
      ctx.auth.subscribe.mock.calls[0]![0](replacement);
      return null;
    });
    await ctx.controller.signIn('google');
    const checked = stage === 'restart' ? ctx.create() : ctx.controller;
    if (stage === 'restart') {
      ctx.setProvider(replacement);
      await checked.initialize();
    }
    expect(checked.currentSession()).toBeNull();
    expect(checked.getSnapshot()).toMatchObject({
      account: null,
      provider: null,
      collectionId: account.userId,
    });
    expect(ctx.saved()?.pendingSignIn).toMatchObject({
      switching: true,
      authenticated: false,
    });
    expect(
      [...ctx.stored.values()].some((value) =>
        value.includes(session.accessToken),
      ),
    ).toBe(true);
    checked.dispose();
    ctx.controller.dispose();
  },
);

it('keeps a late token replacement fenced while verifying a refreshed source session', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const refreshed = {
    ...session,
    accessToken: 'synthetic-source-verification-token',
  };
  const verification = deferred<typeof account>();
  const requested = deferred<void>();
  ctx.setVerifiedAccount(refreshed.accessToken, () => {
    requested.resolve();
    return verification.promise;
  });
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(refreshed);
    ctx.auth.subscribe.mock.calls[0]![0](refreshed);
    return null;
  });
  const switching = ctx.controller.signIn('google');
  await requested.promise;
  expect(ctx.controller.currentSession()).toBeNull();
  const replacement = {
    ...session,
    accessToken: 'synthetic-late-replacement-token',
  };
  // A same-subject replacement during a switch is a different Supabase
  // session, so the server reports another app session for it.
  ctx.setVerifiedAccount(replacement.accessToken, {
    ...account,
    sessionId: uuid(61),
  });
  ctx.setProvider(replacement);
  ctx.auth.subscribe.mock.calls[0]![0](replacement);
  verification.resolve(account);
  await switching;
  expect(
    ctx.calls.some(
      ({ method, path, token }) =>
        method === 'GET' &&
        path === '/auth/session' &&
        token === replacement.accessToken,
    ),
  ).toBe(true);
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    provider: null,
    collectionId: account.userId,
  });
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    switching: true,
    authenticated: false,
  });
  expect(
    [...ctx.stored.values()].some((value) =>
      value.includes(session.accessToken),
    ),
  ).toBe(true);
  ctx.controller.dispose();
});

it.each([false, true])(
  'clears an orphan switch proof during accepted deletion with retryable storage cleanup=%s',
  async (failOnce) => {
    const ctx = setup();
    ctx.controller.setAccountDataRemover(jest.fn(async () => {}));
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    const key = 'justgo.auth.provider-switch-proof.v1';
    ctx.stored.set(
      key,
      JSON.stringify({
        token: 'synthetic-orphan-source-token',
        authUserId: session.authUserId,
      }),
    );
    const remove = ctx.secureStorage.removeItem.getMockImplementation()!;
    let failed = false;
    ctx.secureStorage.removeItem.mockImplementation(async (item) => {
      if (failOnce && item === key && !failed) {
        failed = true;
        throw new ProviderAuthError('STORAGE');
      }
      await remove(item);
    });
    await ctx.controller.deleteAccount();
    if (failOnce) {
      expect(ctx.controller.getSnapshot().deletionStatus).toBe('cleanup');
      expect(ctx.saved()?.deletion?.receipt?.userId).toBe(account.userId);
      expect(ctx.stored.has(key)).toBe(true);
      await ctx.controller.retry();
    }
    expect(ctx.controller.getSnapshot().deletionStatus).toBe('deleted');
    expect(ctx.stored.has(key)).toBe(false);
    expect(ctx.stored.size).toBe(0);
    expect(
      ctx.calls.filter(
        ({ method, path }) => method === 'DELETE' && path === '/account',
      ),
    ).toHaveLength(1);
    ctx.controller.dispose();
  },
);

it('keeps an older install’s inferred provider across an SDK refresh, so a cancelled switch never reads as completed', async () => {
  const ctx = setup();
  const first = ctx.create();
  await first.initialize();
  await first.signIn('apple');
  first.dispose();
  // Installs from before the active provider was saved have none stored.
  await ctx.storage.write({ ...ctx.saved()!, provider: undefined });
  ctx.setProvider({
    ...session,
    provider: 'google',
    linkedProviders: ['apple', 'google'],
  });
  const controller = ctx.create();
  const notifyProvider = ctx.auth.subscribe.mock.lastCall![0];
  await controller.initialize();
  expect(controller.getSnapshot().provider).toBe('google');
  // Ordinary SDK refresh: its projection carries no display provider.
  notifyProvider({
    ...session,
    accessToken: 'refreshed-provider-token',
    linkedProviders: ['apple', 'google'],
  });
  ctx.auth.signIn.mockResolvedValueOnce(null);
  await controller.signIn('apple');
  expect(controller.getSnapshot()).toMatchObject({
    provider: 'google',
    hasPending: false,
  });
  expect(controller.getSnapshot().account).not.toBeNull();
  controller.dispose();
});

it('re-verifies a source the server rejected while the switch sheet was open before restoring it', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const verifications = () =>
    ctx.calls.filter(
      ({ method, path, token }) =>
        method === 'GET' &&
        path === '/auth/session' &&
        token === session.accessToken,
    ).length;
  const before = verifications();
  ctx.setVerifiedAccount(session.accessToken, new ApiError('SESSION_REVOKED'));
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.controller.rejectSession(session.accessToken, 'SESSION_REVOKED');
    return null;
  });
  await ctx.controller.signIn('google');
  expect(verifications()).toBe(before + 1);
  expect(ctx.controller.currentSession()).toBeNull();
  expect(ctx.controller.getSnapshot().account).toBeNull();
  ctx.controller.dispose();
});

it('keeps a cancelled sign-in silent when it began signed out after an interrupted switch', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  // The app stops while the switch's provider sheet is open.
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  ctx.controller.dispose();
  // On restart the SDK has no session, so the account shows signed out.
  ctx.setProvider(null);
  const restarted = ctx.create();
  await restarted.initialize();
  expect(restarted.getSnapshot()).toMatchObject({
    account: null,
    mode: 'signed-out',
    message: '',
  });
  ctx.auth.signIn.mockResolvedValueOnce(null);
  await restarted.signIn('apple');
  expect(restarted.getSnapshot()).toMatchObject({
    message: '',
    directSignInFailure: false,
  });
  restarted.dispose();
});

it('explains a cancelled switch that lost the active login while its sheet was open', async () => {
  const ctx = setup();
  const notifyProvider = ctx.auth.subscribe.mock.calls[0]![0];
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(null);
    notifyProvider(null);
    return null;
  });
  await ctx.controller.signIn('google');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    message: 'Please sign in again. Your saved data was kept.',
    directSignInFailure: true,
  });
  ctx.controller.dispose();
});

it.each(['returns no session', 'throws CANCELLED'] as const)(
  'keeps the source login published when the switch sheet %s',
  async (outcome) => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    const published: (string | null)[] = [];
    const unsubscribe = ctx.controller.subscribe(() => {
      published.push(ctx.controller.getSnapshot().account?.userId ?? null);
    });
    if (outcome === 'returns no session')
      ctx.auth.signIn.mockResolvedValueOnce(null);
    else
      ctx.auth.signIn.mockRejectedValueOnce(new ProviderAuthError('CANCELLED'));
    await ctx.controller.signIn('google');
    unsubscribe();
    // Unpublishing the account would read as an owner change downstream.
    expect(published).not.toContain(null);
    expect(ctx.controller.currentSession()?.token).toBe(session.accessToken);
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.stored.has('justgo.auth.provider-switch-proof.v1')).toBe(false);
    ctx.controller.dispose();
  },
);

it('clears a link an older build left unfinished once a sign-in is verified', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.controller.dispose();
  await ctx.storage.write({
    ...ctx.saved()!,
    pendingLink: {
      provider: 'google',
      ownerId: account.userId,
      authUserId: account.authUserId,
    },
  });
  const restarted = ctx.create();
  await restarted.initialize();
  await restarted.signIn('google');
  expect(ctx.saved()?.pendingLink).toBeNull();
  expect(restarted.getSnapshot()).toMatchObject({
    hasPending: false,
    provider: 'google',
  });
  expect(restarted.getSnapshot().account).not.toBeNull();
  restarted.dispose();
});

const proofKey = 'justgo.auth.provider-switch-proof.v1';
const flush = async () => {
  for (let i = 0; i < 20; i++) await Promise.resolve();
};

const switchDestination: ProviderSession = {
  authUserId: uuid(41),
  accessToken: 'synthetic-destination-token',
  expiresAt: session.expiresAt,
  linkedProviders: ['google'],
  provider: 'google',
};
const leaveSwitchProof = async (ctx: ReturnType<typeof setup>) => {
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  // The network drops after the destination sheet completes, so revoking the
  // source app session fails and the switch stops with its proof still saved.
  ctx.auth.signIn.mockImplementationOnce(async () => {
    ctx.setProvider(switchDestination);
    ctx.setFailure(new ApiError('UNAVAILABLE'));
    return switchDestination;
  });
  await ctx.controller.signIn('google');
  expect(JSON.parse(ctx.stored.get(proofKey) ?? 'null')).toEqual({
    token: session.accessToken,
    authUserId: session.authUserId,
  });
  expect(ctx.saved()?.pendingSignIn).toMatchObject({
    switching: true,
    authenticated: true,
  });
  ctx.setFailure(null);
};

it('revokes a leftover switch proof with the source bearer before logging out the current session (#254)', async () => {
  const ctx = setup();
  await leaveSwitchProof(ctx);
  const before = ctx.calls.length;
  expect(await ctx.controller.signOut()).toBe(true);
  expect(
    ctx.calls
      .slice(before)
      .filter(({ path }) => path === '/auth/logout')
      .map(({ method, token, body }) => ({ method, token, body })),
  ).toEqual([
    { method: 'POST', token: session.accessToken, body: { scope: 'session' } },
    {
      method: 'POST',
      token: switchDestination.accessToken,
      body: { scope: 'session' },
    },
  ]);
  expect(ctx.stored.has(proofKey)).toBe(false);
  expect(ctx.controller.getSnapshot()).toMatchObject({
    mode: 'signed-out',
    account: null,
  });
  ctx.controller.dispose();
});

it('keeps logout pending and the switch proof stored when revoking the source session fails (#279)', async () => {
  const ctx = setup();
  await leaveSwitchProof(ctx);
  const request = ctx.api.request;
  ctx.api.request = async (method, path, schema, body, token, signal) => {
    const response = await request(method, path, schema, body, token, signal);
    if (path === '/auth/logout' && token === session.accessToken)
      throw new ApiError('UNAVAILABLE');
    return response;
  };
  const before = ctx.calls.length;
  expect(await ctx.controller.signOut()).toBe(false);
  expect(
    ctx.calls
      .slice(before)
      .filter(({ path }) => path === '/auth/logout')
      .map(({ token }) => token),
  ).toEqual([session.accessToken]);
  expect(ctx.saved()?.logoutPending).toBe(true);
  expect(JSON.parse(ctx.stored.get(proofKey) ?? 'null')).toEqual({
    token: session.accessToken,
    authUserId: session.authUserId,
  });
  expect(ctx.auth.signOut).not.toHaveBeenCalled();
  ctx.controller.dispose();
});

it('re-verifies a source the server rejects while a cancelled switch restores it', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  const verifications = () =>
    ctx.calls.filter(
      ({ method, path, token }) =>
        method === 'GET' &&
        path === '/auth/session' &&
        token === session.accessToken,
    ).length;
  const before = verifications();
  // The server now rejects the source bearer.
  ctx.setVerifiedAccount(session.accessToken, new ApiError('SESSION_REVOKED'));
  // Hold the restore's proof clear, so an in-flight sync request can finish.
  const gate = deferred<void>();
  let clearing = false;
  ctx.secureStorage.removeItem.mockImplementation(async (key: string) => {
    if (key === proofKey) {
      clearing = true;
      await gate.promise;
    }
    ctx.stored.delete(key);
  });
  ctx.auth.signIn.mockResolvedValueOnce(null);
  const switching = ctx.controller.signIn('google');
  for (let i = 0; i < 50 && !clearing; i++) await flush();
  expect(clearing).toBe(true);
  // The account stayed published, so a sync request still used the source
  // token, and AccountClient reports the server's rejection.
  expect(ctx.controller.currentSession()?.token).toBe(session.accessToken);
  ctx.controller.rejectSession(session.accessToken, 'SESSION_REVOKED');
  expect(ctx.controller.getSnapshot()).toMatchObject({
    account: null,
    message: 'Please sign in again. Saved data remains on this phone.',
  });
  gate.resolve();
  await switching;
  const after = {
    verificationsSinceRejection: verifications() - before,
    currentSessionToken: ctx.controller.currentSession()?.token ?? null,
    publishedAccount: ctx.controller.getSnapshot().account?.userId ?? null,
    message: ctx.controller.getSnapshot().message,
  };
  // Intent: a server-rejected source bearer is restored only after
  // GET /auth/session verifies it. The server rejects it, so it stays fenced.
  expect(after).toEqual({
    verificationsSinceRejection: 1,
    currentSessionToken: null,
    publishedAccount: null,
    message: expect.stringMatching(/sign in again/),
  });
  ctx.controller.dispose();
});

it.each(['sheet (control)', 'reading', 'clearing'] as const)(
  'keeps the login when an SDK refresh of the same session lands during a cancelled switch (%s)',
  async (phase) => {
    const ctx = setup();
    const notifyProvider = ctx.auth.subscribe.mock.calls[0]![0];
    await ctx.controller.initialize();
    await ctx.controller.signIn('apple');
    // Same Supabase session, new access token: the server verifies it as the
    // same owner, Auth subject and app session.
    const refreshed = { ...session, accessToken: 'refreshed-provider-token' };
    ctx.setVerifiedAccount(refreshed.accessToken, account);
    const refresh = () => {
      ctx.setProvider(refreshed);
      notifyProvider(refreshed);
    };
    if (phase === 'sheet (control)')
      ctx.auth.signIn.mockImplementationOnce(async () => {
        refresh();
        return null;
      });
    else ctx.auth.signIn.mockResolvedValueOnce(null);
    if (phase === 'reading') {
      let reads = 0;
      ctx.secureStorage.getItem.mockImplementation(async (key: string) => {
        // signIn reads the proof once before the sheet; the restore reads it next.
        if (key === proofKey && ++reads === 2) refresh();
        return ctx.stored.get(key) ?? null;
      });
    } else if (phase === 'clearing')
      ctx.secureStorage.removeItem.mockImplementation(async (key: string) => {
        if (key === proofKey) refresh();
        ctx.stored.delete(key);
      });
    await ctx.controller.signIn('google');
    const result = {
      account: ctx.controller.getSnapshot().account?.userId ?? null,
      currentSessionToken: ctx.controller.currentSession()?.token ?? null,
      offlineAccountOwner: ctx.controller.offlineAccountOwner(),
      message: ctx.controller.getSnapshot().message,
      directSignInFailure: ctx.controller.getSnapshot().directSignInFailure,
      hasPending: ctx.controller.getSnapshot().hasPending,
    };
    // Intent: a cancel before the SDK replaces its session keeps the old login;
    // a changed source is restored after /auth/session verifies it. The
    // control (refresh while the sheet is open) shows that outcome.
    expect(result).toEqual({
      account: account.userId,
      currentSessionToken: refreshed.accessToken,
      offlineAccountOwner: account.userId,
      message: '',
      directSignInFailure: false,
      hasPending: false,
    });
    ctx.controller.dispose();
  },
);

it('keeps the source published when a web switch redirect is abandoned with Back', async () => {
  const ctx = setup();
  await ctx.controller.initialize();
  await ctx.controller.signIn('apple');
  ctx.auth.signIn.mockResolvedValueOnce('redirecting');
  await ctx.controller.signIn('google');
  expect(ctx.saved()?.pendingSignIn?.switching).toBe(true);
  const published: (string | null)[] = [];
  const unsubscribe = ctx.controller.subscribe(() => {
    published.push(ctx.controller.getSnapshot().account?.userId ?? null);
  });
  // The page comes back without a callback, and the SDK still holds the source.
  await ctx.controller.retry({ background: true });
  unsubscribe();
  expect(published).not.toContain(null);
  expect(ctx.controller.currentSession()?.token).toBe(session.accessToken);
  expect(ctx.saved()?.pendingSignIn).toBeNull();
  ctx.controller.dispose();
});

describe('guest accounts with billing on (P16-14)', () => {
  // The guest account is made in the background, so wait for its outcome.
  const until = async (check: () => boolean) => {
    for (let turn = 0; turn < 200 && !check(); turn++)
      await new Promise((resolve) => setTimeout(resolve, 0));
    expect(check()).toBe(true);
  };
  const guestSetup = () => setup(false, { guestAccounts: true });
  const sessionPosts = (ctx: ReturnType<typeof setup>) =>
    ctx.calls.filter(
      (call) => call.method === 'POST' && call.path === '/auth/session',
    );
  const ready = async (ctx: ReturnType<typeof setup>, n = 1) => {
    await until(
      () => ctx.controller.getSnapshot().guestAccountId === uuid(80 + n),
    );
    await until(() => ctx.controller.currentGuestSession() !== null);
  };

  it('makes no guest account with the billing flag off', async () => {
    const ctx = setup();
    await ctx.controller.initialize();
    await ctx.controller.continueAsGuest();
    await ctx.controller.retry({ background: true });
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ctx.auth.signInAnonymously).not.toHaveBeenCalled();
    expect(ctx.calls).toEqual([]);
    expect(ctx.controller.getSnapshot().guestAccountId).toBeNull();
    expect(ctx.controller.currentGuestSession()).toBeNull();
    expect(ctx.saved()?.guestAccount).toBeNull();
    ctx.controller.dispose();
  });

  it('enters guest mode at once and makes the guest account in the background', async () => {
    const ctx = guestSetup();
    const anonymous = deferred<ProviderSession>();
    ctx.auth.signInAnonymously.mockImplementationOnce(async () => {
      const value = await anonymous.promise;
      ctx.setProvider(value);
      return value;
    });
    await ctx.controller.initialize();
    await ctx.controller.continueAsGuest();
    // Continue never waits on the network.
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'guest',
      needsWelcome: false,
      busy: false,
      account: null,
      guestAccountId: null,
    });
    anonymous.resolve(anonymousSession(1));
    await ready(ctx);
    expect(sessionPosts(ctx)).toEqual([
      {
        method: 'POST',
        path: '/auth/session',
        body: { deviceId: uuid(2) },
        token: anonymousSession(1).accessToken,
      },
    ]);
    // The guest account never becomes the phone's account or its sync owner.
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'guest',
      account: null,
      collectionKind: 'guest',
      guestAccountId: uuid(81),
      message: '',
    });
    expect(ctx.controller.currentSession()).toBeNull();
    expect(ctx.controller.offlineAccountOwner()).toBeNull();
    expect(ctx.controller.currentGuestSession()).toEqual({
      userId: uuid(81),
      token: anonymousSession(1).accessToken,
    });
    expect(ctx.saved()?.guestAccount).toEqual(guestAccount(1));
    expect(JSON.stringify(ctx.saved())).not.toContain(
      anonymousSession(1).accessToken,
    );
    expect(ctx.auth.setActive).toHaveBeenLastCalledWith(true);
    // A restart reuses the saved guest account without another request.
    ctx.controller.dispose();
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.getSnapshot().guestAccountId).toBe(uuid(81));
    await until(() => restarted.currentGuestSession() !== null);
    expect(ctx.auth.signInAnonymously).toHaveBeenCalledTimes(1);
    expect(sessionPosts(ctx)).toHaveLength(1);
    restarted.dispose();
  });

  it('enters the app offline and makes the guest account on reconnect or foreground', async () => {
    const ctx = guestSetup();
    ctx.auth.signInAnonymously.mockRejectedValueOnce(
      new ProviderAuthError('NETWORK'),
    );
    await ctx.controller.initialize();
    await ctx.controller.continueAsGuest();
    await until(() => ctx.auth.signInAnonymously.mock.calls.length === 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'guest',
      needsWelcome: false,
      guestAccountId: null,
      message: '',
    });
    // The Auth user exists, but the API cannot be reached yet.
    ctx.setFailure(new ApiError('NETWORK'));
    await ctx.controller.retry({ background: true });
    await until(() => sessionPosts(ctx).length === 1);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(ctx.controller.getSnapshot()).toMatchObject({
      guestAccountId: null,
      message: '',
    });
    ctx.setFailure(null);
    await ctx.controller.retry({ background: true });
    await ready(ctx);
    expect(ctx.auth.signInAnonymously).toHaveBeenCalledTimes(2);
    expect(ctx.controller.getSnapshot().message).toBe('');
    ctx.controller.dispose();
  });

  it('gives a guest saved before this build a guest account at its next launch', async () => {
    const earlier = setup();
    await earlier.controller.continueAsGuest();
    earlier.controller.dispose();
    const ctx = guestSetup();
    ctx.controller.dispose();
    await ctx.storage.write(earlier.saved()!);
    const controller = ctx.create();
    await controller.initialize();
    expect(controller.getSnapshot().mode).toBe('guest');
    await until(() => controller.getSnapshot().guestAccountId === uuid(81));
    controller.dispose();
  });

  it('keeps one guest account across a restart during each step', async () => {
    const ctx = guestSetup();
    // Killed after the anonymous sign-in, before the API answers.
    ctx.setFailure(new ApiError('CANCELLED'));
    await ctx.controller.continueAsGuest();
    await until(() => sessionPosts(ctx).length === 1);
    ctx.controller.dispose();
    ctx.setFailure(null);
    // Killed after the API answered, before the guest account was saved.
    const write = ctx.storage.write.getMockImplementation()!;
    ctx.storage.write.mockImplementation(async (next) => {
      if (next.guestAccount) throw new ProviderAuthError('STORAGE');
      await write(next);
    });
    const second = ctx.create();
    await second.initialize();
    await until(() => sessionPosts(ctx).length === 2);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(second.getSnapshot().guestAccountId).toBeNull();
    second.dispose();
    ctx.storage.write.mockImplementation(write);
    const third = ctx.create();
    await third.initialize();
    await until(() => third.getSnapshot().guestAccountId === uuid(81));
    // One anonymous user, so every answer named the same guest account.
    expect(ctx.auth.signInAnonymously).toHaveBeenCalledTimes(1);
    expect(new Set(sessionPosts(ctx).map((call) => call.token))).toEqual(
      new Set([anonymousSession(1).accessToken]),
    );
    third.dispose();
  });

  it('renews the guest bearer for the same guest account', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    ctx.auth.refresh.mockImplementationOnce(async () => {
      const renewed = {
        ...anonymousSession(1),
        accessToken: 'synthetic-anonymous-token-1-renewed',
      };
      ctx.setProvider(renewed);
      return renewed;
    });
    await expect(
      ctx.controller.refreshGuestSession(anonymousSession(1).accessToken),
    ).resolves.toEqual({
      userId: uuid(81),
      token: 'synthetic-anonymous-token-1-renewed',
    });
    expect(ctx.controller.currentGuestSession()?.token).toBe(
      'synthetic-anonymous-token-1-renewed',
    );
    // A refresh that names another Auth user never renews this guest account.
    ctx.auth.refresh.mockResolvedValueOnce(anonymousSession(5));
    await expect(
      ctx.controller.refreshGuestSession('synthetic-anonymous-token-1-renewed'),
    ).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    ctx.controller.dispose();
  });

  it('replaces a cleaned-up guest whose renewal Auth refuses with a new anonymous user (P16-15)', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    // Cleanup deleted the guest account and queued its Auth user for deletion,
    // so the expired bearer cannot be renewed.
    ctx.auth.refresh.mockRejectedValueOnce(new ProviderAuthError('AUTH'));
    await expect(
      ctx.controller.refreshGuestSession(anonymousSession(1).accessToken),
    ).rejects.toMatchObject({ code: 'AUTH' });
    expect(ctx.controller.currentGuestSession()).toBeNull();
    await ready(ctx, 2);
    // Signed out locally first, so the old anonymous session is never reused.
    expect(ctx.auth.signOut).toHaveBeenCalledTimes(1);
    expect(ctx.auth.signInAnonymously).toHaveBeenCalledTimes(2);
    expect(sessionPosts(ctx).map((call) => call.token)).toEqual([
      anonymousSession(1).accessToken,
      anonymousSession(2).accessToken,
    ]);
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'guest',
      needsWelcome: false,
      message: '',
    });
    ctx.controller.dispose();
  });

  it('makes a new guest account when the server deleted the old one, never asking to sign in', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    // A stale token from an earlier session changes nothing.
    ctx.controller.rejectGuestSession('synthetic-old-token');
    expect(ctx.controller.currentGuestSession()?.userId).toBe(uuid(81));
    ctx.controller.rejectGuestSession(anonymousSession(1).accessToken);
    expect(ctx.controller.currentGuestSession()).toBeNull();
    await ready(ctx, 2);
    expect(ctx.auth.signOut).toHaveBeenCalledTimes(1);
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'guest',
      needsWelcome: false,
      message: '',
      guestAccountId: uuid(82),
    });
    // A launch whose anonymous Auth user is gone starts again the same way.
    ctx.controller.dispose();
    ctx.auth.initialize.mockRejectedValueOnce(new ProviderAuthError('AUTH'));
    const restarted = ctx.create();
    await restarted.initialize();
    await until(() => restarted.getSnapshot().guestAccountId === uuid(83));
    expect(restarted.getSnapshot()).toMatchObject({
      mode: 'guest',
      message: '',
    });
    restarted.dispose();
  });

  it('keeps the guest account when Auth cannot be reached at launch', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    ctx.controller.dispose();
    ctx.auth.initialize.mockRejectedValueOnce(new ProviderAuthError('NETWORK'));
    const restarted = ctx.create();
    await restarted.initialize();
    await until(() => ctx.auth.initialize.mock.calls.length >= 2);
    await new Promise((resolve) => setTimeout(resolve, 0));
    // Saved access stays usable offline under the same guest account.
    expect(restarted.getSnapshot()).toMatchObject({
      guestAccountId: uuid(81),
      message: '',
    });
    expect(restarted.currentGuestSession()).toBeNull();
    expect(ctx.auth.signOut).not.toHaveBeenCalled();
    await restarted.retry({ background: true });
    await until(() => restarted.currentGuestSession() !== null);
    expect(ctx.auth.signInAnonymously).toHaveBeenCalledTimes(1);
    restarted.dispose();
  });

  it('deletes the guest account with Delete all data, then makes a new one', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    ctx.setFailure(new ApiError('NETWORK'));
    await ctx.controller.resetGuestAccount();
    await until(() =>
      ctx.calls.some(
        (call) => call.method === 'DELETE' && call.path === '/account',
      ),
    );
    await new Promise((resolve) => setTimeout(resolve, 0));
    // Offline, the deletion waits and the old guest account is no longer used.
    expect(ctx.saved()?.guestAccountDeletion).toBe(true);
    expect(ctx.controller.getSnapshot().guestAccountId).toBeNull();
    expect(ctx.controller.currentGuestSession()).toBeNull();
    ctx.setFailure(null);
    ctx.controller.dispose();
    const restarted = ctx.create();
    await restarted.initialize();
    await until(() => restarted.getSnapshot().guestAccountId === uuid(82));
    const deletions = ctx.calls.filter(
      (call) => call.method === 'DELETE' && call.path === '/account',
    );
    expect(deletions.at(-1)).toEqual({
      method: 'DELETE',
      path: '/account',
      body: { confirmation: 'delete-account' },
      token: anonymousSession(1).accessToken,
    });
    expect(ctx.saved()).toMatchObject({
      mode: 'guest',
      guestAccountDeletion: false,
      guestAccount: guestAccount(2),
    });
    restarted.dispose();
  });

  it('links the provider to the guest account on sign-in, keeping its user ID', async () => {
    const ctx = guestSetup();
    const merge = jest.fn().mockResolvedValue(undefined);
    ctx.controller.setGuestDataMerger(merge);
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    const guest = ctx.saved()!.guestId;
    ctx.auth.linkIdentity.mockImplementationOnce(async () => {
      const linked = {
        ...anonymousSession(1),
        accessToken: 'synthetic-linked-token-1',
        linkedProviders: ['apple' as const],
      };
      ctx.setProvider(linked);
      return linked;
    });
    await ctx.controller.signIn('apple');
    expect(ctx.auth.linkIdentity).toHaveBeenCalledWith('apple');
    expect(ctx.auth.signIn).not.toHaveBeenCalled();
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'account',
      account: { userId: uuid(81), authUserId: uuid(71), guest: false },
      guestAccountId: null,
      message: '',
    });
    expect(merge).toHaveBeenCalledWith(guest, uuid(81), {
      userId: uuid(81),
      token: 'synthetic-linked-token-1',
    });
    expect(ctx.controller.currentGuestSession()).toBeNull();
    expect(ctx.saved()).toMatchObject({
      guestAccount: null,
      pendingSignIn: null,
    });
    expect(ctx.calls.map((call) => call.path)).not.toContain('/auth/logout');
    ctx.controller.dispose();
  });

  it('signs in to the existing account on IDENTITY_EXISTS, re-verifies the purchase and revokes the guest session', async () => {
    const ctx = guestSetup();
    const merge = jest.fn().mockResolvedValue(undefined);
    ctx.controller.setGuestDataMerger(merge);
    const order: string[] = [];
    const mover = jest.fn(async () => {
      order.push('verify-purchase');
    });
    ctx.controller.setGuestPurchaseMover(mover);
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    const guest = ctx.saved()!.guestId;
    ctx.auth.linkIdentity.mockRejectedValueOnce(
      new ProviderAuthError('IDENTITY_EXISTS'),
    );
    ctx.setFailureFor((call) => {
      if (call.path === '/auth/logout') order.push('revoke-guest');
      return null;
    });
    await ctx.controller.signIn('apple');
    expect(ctx.auth.signIn).toHaveBeenCalledWith('apple');
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'account',
      account: { userId: account.userId },
      guestAccountId: null,
      message: '',
    });
    expect(merge).toHaveBeenCalledWith(guest, account.userId, {
      userId: account.userId,
      token: session.accessToken,
    });
    expect(mover).toHaveBeenCalledWith({
      userId: account.userId,
      token: session.accessToken,
    });
    expect(ctx.calls.filter((call) => call.path === '/auth/logout')).toEqual([
      {
        method: 'POST',
        path: '/auth/logout',
        body: { scope: 'session' },
        token: anonymousSession(1).accessToken,
      },
    ]);
    expect(order).toEqual(['verify-purchase', 'revoke-guest']);
    expect(ctx.stored.size).toBe(0);
    expect(ctx.saved()?.guestAccount).toBeNull();
    ctx.controller.dispose();
  });

  it('revokes the guest session on the next launch when it could not at sign-in', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    ctx.auth.linkIdentity.mockRejectedValueOnce(
      new ProviderAuthError('IDENTITY_EXISTS'),
    );
    ctx.setFailureFor((call) =>
      call.path === '/auth/logout' ? new ApiError('NETWORK') : null,
    );
    await ctx.controller.signIn('apple');
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'account',
      message: '',
    });
    expect(ctx.stored.size).toBe(1);
    ctx.controller.dispose();
    ctx.setFailureFor(() => null);
    const restarted = ctx.create();
    await restarted.initialize();
    expect(restarted.getSnapshot().account?.userId).toBe(account.userId);
    await until(() => ctx.stored.size === 0);
    expect(
      ctx.calls.filter((call) => call.path === '/auth/logout').at(-1)?.token,
    ).toBe(anonymousSession(1).accessToken);
    restarted.dispose();
  });

  it('keeps logout pending until the guest session left by IDENTITY_EXISTS is revoked, then signs the provider out', async () => {
    const guestProofKey = 'justgo.auth.guest-session-proof.v1';
    const guestToken = anonymousSession(1).accessToken;
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    ctx.auth.linkIdentity.mockRejectedValueOnce(
      new ProviderAuthError('IDENTITY_EXISTS'),
    );
    const order: string[] = [];
    let guestOnline = false;
    ctx.setFailureFor((call) => {
      if (call.path !== '/auth/logout') return null;
      if (call.token !== guestToken) return null;
      if (!guestOnline) return new ApiError('NETWORK');
      order.push('revoke-guest');
      return null;
    });
    ctx.auth.signOut.mockImplementation(async () => {
      order.push('provider-sign-out');
      ctx.setProvider(null);
    });
    await ctx.controller.signIn('apple');
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'account',
      account: { userId: account.userId },
    });
    expect(ctx.stored.has(guestProofKey)).toBe(true);
    const guestLogouts = () =>
      ctx.calls.filter(
        (call) => call.path === '/auth/logout' && call.token === guestToken,
      );
    const attempts = guestLogouts().length;

    expect(await ctx.controller.signOut()).toBe(false);
    expect(guestLogouts()).toHaveLength(attempts + 1);
    expect(ctx.saved()?.logoutPending).toBe(true);
    expect(ctx.stored.has(guestProofKey)).toBe(true);
    expect(ctx.auth.signOut).not.toHaveBeenCalled();
    expect(ctx.controller.currentSession()).toBeNull();

    guestOnline = true;
    await ctx.controller.retry();
    expect(guestLogouts()).toHaveLength(attempts + 2);
    expect(ctx.stored.has(guestProofKey)).toBe(false);
    expect(ctx.saved()?.logoutPending).toBe(false);
    expect(order).toEqual(['revoke-guest', 'provider-sign-out']);
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'signed-out',
      account: null,
    });
    ctx.controller.dispose();
  });

  it('stays the same guest when the second sign-in after IDENTITY_EXISTS is cancelled', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    ctx.auth.linkIdentity.mockRejectedValueOnce(
      new ProviderAuthError('IDENTITY_EXISTS'),
    );
    ctx.auth.signIn.mockResolvedValueOnce(null);
    await ctx.controller.signIn('apple');
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'guest',
      account: null,
      guestAccountId: uuid(81),
      message: '',
    });
    expect(ctx.controller.currentGuestSession()?.userId).toBe(uuid(81));
    expect(ctx.stored.size).toBe(0);
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(ctx.calls.map((call) => call.path)).not.toContain('/auth/logout');
    ctx.controller.dispose();
  });

  it('never registers an unfinished guest link as an account after a restart', async () => {
    const ctx = guestSetup();
    await ctx.controller.continueAsGuest();
    await ready(ctx);
    // Killed while the provider sheet was open, so Auth still holds the guest.
    ctx.auth.linkIdentity.mockResolvedValueOnce('redirecting');
    await ctx.controller.signIn('apple');
    expect(ctx.saved()?.pendingSignIn?.guestLink).toBe(true);
    ctx.controller.dispose();
    const restarted = ctx.create();
    await restarted.initialize();
    await until(() => restarted.currentGuestSession() !== null);
    expect(restarted.getSnapshot()).toMatchObject({
      mode: 'guest',
      account: null,
      guestAccountId: uuid(81),
    });
    expect(ctx.saved()?.pendingSignIn).toBeNull();
    expect(sessionPosts(ctx)).toHaveLength(1);
    restarted.dispose();
  });

  it('runs a sign-in tapped while the guest account is still being made', async () => {
    const ctx = guestSetup();
    const anonymous = deferred<ProviderSession>();
    ctx.auth.signInAnonymously.mockImplementationOnce(async () => {
      const value = await anonymous.promise;
      ctx.setProvider(value);
      return value;
    });
    await ctx.controller.continueAsGuest();
    await until(() => ctx.auth.signInAnonymously.mock.calls.length === 1);
    const signIn = ctx.controller.signIn('google');
    anonymous.resolve(anonymousSession(1));
    await signIn;
    expect(ctx.controller.getSnapshot()).toMatchObject({
      mode: 'account',
      account: { userId: account.userId },
      guestAccountId: null,
    });
    expect(ctx.saved()?.guestAccount).toBeNull();
    ctx.controller.dispose();
  });
});
