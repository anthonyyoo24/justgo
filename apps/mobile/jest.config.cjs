module.exports = {
  preset: 'jest-expo',
  setupFilesAfterEnv: [
    '<rootDir>/test-support/setup-platform-storage.ts',
    '<rootDir>/test-support/setup-global-local-journal.ts',
  ],
  maxWorkers: process.env.CI ? 2 : 1,
  collectCoverageFrom: [
    'src/**/*.{ts,tsx}',
    '!src/**/*.test.{ts,tsx}',
    '!src/**/*.d.ts',
  ],
  coverageDirectory: '../../coverage/mobile',
  coverageReporters: ['text-summary', 'json-summary', 'lcov', 'html'],
  testMatch: ['**/*.test.ts', '**/*.test.tsx'],
  moduleNameMapper: {
    '^@sentry/react-native$': '<rootDir>/test-support/sentry-sdk.ts',
    // expo-superwall exports only an `import` condition, so Jest loads its
    // build directly. Its store then runs on a recorded fake native module.
    '^expo-superwall$':
      '<rootDir>/../../node_modules/expo-superwall/build/src/index.js',
    '^(\\.{1,2}/)+SuperwallExpoModule$':
      '<rootDir>/test-support/superwall-native.ts',
    // The notifications native module does not load under Jest.
    '^expo-notifications$': '<rootDir>/test-support/expo-notifications.ts',
    // Jest cannot load Reanimated 4's ESM build or its worklets runtime, and
    // Expo Router's test mocks swap in `react-native-reanimated/mock`, which
    // loads both. Every test gets a still-frame stub instead, unless it mocks
    // Reanimated itself to drive an animation.
    '^react-native-reanimated$': '<rootDir>/test-support/reanimated-entry.ts',
    '^react-native-reanimated/mock$': '<rootDir>/test-support/reanimated.ts',
    '^(\\.{1,2}/.*)\\.js$': '$1',
    // Hoisted Expo Router tests must use this workspace's installed renderer.
    '^@testing-library/react-native$':
      require.resolve('@testing-library/react-native'),
  },
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|expo(nent)?(?:-.*)?|@expo(nent)?/.*|@expo-google-fonts/.*|expo-router|standard-navigation|react-navigation|@react-navigation/.*|react-native-svg|@justgo/contracts)/)',
  ],
};
