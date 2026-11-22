import { createAuthStorage } from '../src/platform/auth/auth-storage';
import type { SecureStorageDriver } from '../src/platform/auth/secure-storage';
import {
  ProviderAuthError,
  type ManagedAuth,
} from '../src/app-support/identity/auth/types';
import { createJourneyManagedAuth } from './journey-managed-auth';

// The fixture provider's own keys, kept apart from Supabase's session key.
const keys = [
  'justgo.fixture.provider-session.v1',
  'justgo.fixture.provider-subject.v1',
  'justgo.fixture.provider-link-identity.v1',
] as const;

/**
 * A synchronous view of the fixture keys, loaded from and written through to
 * the app's real Keychain storage. The web fixture uses sessionStorage. On a
 * phone the provider session must survive a relaunch the way Supabase's does.
 */
export function createNativeFixtureStorage(driver: SecureStorageDriver) {
  const values = new Map<string, string>();
  let writes: Promise<void> = Promise.resolve();
  let failed = false;
  const known = (key: string) => {
    if (!(keys as readonly string[]).includes(key))
      throw new ProviderAuthError('STORAGE');
  };
  const queue = (write: () => Promise<void>) => {
    writes = writes.then(write).catch(() => {
      failed = true;
    });
  };
  return {
    async load() {
      for (const key of keys) {
        const value = await driver.getItem(key);
        if (value === null) values.delete(key);
        else values.set(key, value);
      }
    },
    /** Resolves once every write reached Keychain, or fails the operation. */
    async flush() {
      await writes;
      if (failed) throw new ProviderAuthError('STORAGE');
    },
    getItem(key: string) {
      known(key);
      if (failed) throw new ProviderAuthError('STORAGE');
      return values.get(key) ?? null;
    },
    setItem(key: string, value: string) {
      known(key);
      values.set(key, value);
      queue(() => driver.setItem(key, value));
    },
    removeItem(key: string) {
      known(key);
      values.delete(key);
      queue(() => driver.removeItem(key));
    },
  };
}

function originOf(api: string | undefined) {
  try {
    return new URL(api ?? '').origin;
  } catch {
    throw new ProviderAuthError('CONFIGURATION');
  }
}

// Metro maps create-managed-identity's iOS import here only after it validates
// the loopback fixture environment. Production and ordinary dev keep the SDK.
export function createManagedAuth(): ManagedAuth {
  const api = process.env.EXPO_PUBLIC_API_URL;
  const storage = createNativeFixtureStorage(createAuthStorage());
  // A native app has no page origin. Its Metro server is not the API, so the
  // loopback API origin stands in for the web origin check.
  const origin = originOf(api);
  const { auth, control } = createJourneyManagedAuth({
    apiUrl: api,
    origin,
    fixtureEnabled:
      __DEV__ && process.env.EXPO_PUBLIC_JUSTGO_JOURNEY_FIXTURE === '1',
    production: process.env.NODE_ENV === 'production',
    storage,
  });
  globalThis.justgoProviderFixture = control;
  const written =
    <A extends unknown[], R>(action: (...args: A) => Promise<R>) =>
    async (...args: A) => {
      const result = await action(...args);
      await storage.flush();
      return result;
    };
  const initialize = async () => {
    try {
      await storage.load();
    } catch {
      throw new ProviderAuthError('STORAGE');
    }
    return auth.initialize();
  };
  return {
    ...auth,
    initialize,
    signInAnonymously: written(auth.signInAnonymously),
    signIn: written(auth.signIn),
    linkIdentity: written(auth.linkIdentity),
    unlinkIdentity: written(auth.unlinkIdentity),
    signOut: written(auth.signOut),
    dispose() {
      auth.dispose();
      if (globalThis.justgoProviderFixture === control)
        globalThis.justgoProviderFixture = undefined;
    },
  };
}
