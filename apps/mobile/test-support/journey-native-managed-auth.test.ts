import { createNativeFixtureStorage } from './journey-native-managed-auth';
import { ProviderAuthError } from '../src/app-support/identity/auth/types';

const sessionKey = 'justgo.fixture.provider-session.v1';
const subjectKey = 'justgo.fixture.provider-subject.v1';

function keychain(saved: Record<string, string> = {}) {
  const values = new Map(Object.entries(saved));
  return {
    values,
    getItem: jest.fn(async (key: string) => values.get(key) ?? null),
    setItem: jest.fn(async (key: string, value: string) => {
      values.set(key, value);
    }),
    removeItem: jest.fn(async (key: string) => {
      values.delete(key);
    }),
  };
}

describe('native fixture provider storage', () => {
  it('reads the saved provider session back after a relaunch', async () => {
    const driver = keychain();
    const first = createNativeFixtureStorage(driver);
    await first.load();
    first.setItem(subjectKey, 'a'.repeat(32));
    first.setItem(sessionKey, '{"saved":true}');
    await first.flush();

    const relaunched = createNativeFixtureStorage(driver);
    expect(relaunched.getItem(sessionKey)).toBeNull();
    await relaunched.load();
    expect(relaunched.getItem(subjectKey)).toBe('a'.repeat(32));
    expect(relaunched.getItem(sessionKey)).toBe('{"saved":true}');

    relaunched.removeItem(sessionKey);
    await relaunched.flush();
    expect(driver.values.has(sessionKey)).toBe(false);
  });

  it('fails the operation and later reads when Keychain refuses a write', async () => {
    const driver = keychain();
    driver.setItem.mockRejectedValueOnce(new Error('locked'));
    const storage = createNativeFixtureStorage(driver);
    storage.setItem(sessionKey, '{}');
    await expect(storage.flush()).rejects.toEqual(
      new ProviderAuthError('STORAGE'),
    );
    expect(() => storage.getItem(sessionKey)).toThrow(ProviderAuthError);
  });

  it('refuses keys outside the fixture provider', () => {
    const storage = createNativeFixtureStorage(keychain());
    expect(() => storage.setItem('justgo.managed-auth.session', 'x')).toThrow(
      ProviderAuthError,
    );
  });
});
