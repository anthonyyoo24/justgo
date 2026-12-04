import path from 'node:path';
import { validateLocalMetroEnvironment } from '../../scripts/development/configuration.mjs';
import {
  journeyEnvironment,
  journeyAppApiUrl,
} from '../../e2e/support/environment.ts';
import sentryMetro from '@sentry/react-native/metro.js';
const { getSentryExpoConfig } = sentryMetro;
const configRoot = import.meta.dirname;
const config = getSentryExpoConfig(configRoot, {
  annotateReactComponents: false,
  includeWebReplay: false,
  enableSourceContextInDevelopment: false,
  injectReleaseForWeb: false,
});

// Expo's development virtual module merges saved dotenv files even when CLI
// loading is disabled. Local Dev must use the launcher's validated public values.
if (process.env.JUSTGO_LOCAL_DEVELOPMENT === '1') {
  validateLocalMetroEnvironment(process.env);
  const normalResolve = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    if (moduleName === 'expo/virtual/env')
      return {
        type: 'sourceFile',
        filePath: path.join(
          configRoot,
          'src/platform/environment/development-environment.ts',
        ),
      };
    return normalResolve
      ? normalResolve(context, moduleName, platform)
      : context.resolveRequest(context, moduleName, platform);
  };
}

// Fault injection belongs to the isolated journey build, never app source or a
// production bundle. Validate its database/environment before enabling it.
if (process.env.JUSTGO_JOURNEY_FIXTURES === '1') {
  journeyEnvironment(process.env);
  if (process.env.EXPO_PUBLIC_API_URL !== journeyAppApiUrl)
    throw new Error('Journey fixtures require the isolated loopback API URL');
  const normalResolve = config.resolver.resolveRequest;
  config.resolver.resolveRequest = (context, moduleName, platform) => {
    // iOS shares only the guarded environment and the synthetic provider. Its
    // storage, journal and Keychain stay real, so a simulator drive tests them.
    const fixturePlatform = platform === 'web' || platform === 'ios';
    if (fixturePlatform && moduleName === 'expo/virtual/env')
      return {
        type: 'sourceFile',
        filePath: path.join(configRoot, 'test-support/journey-environment.ts'),
      };
    if (
      fixturePlatform &&
      context.originModulePath ===
        path.join(
          configRoot,
          'src/app-support/identity/auth/create-managed-identity.ts',
        ) &&
      moduleName === './managed-auth'
    )
      return {
        type: 'sourceFile',
        filePath: path.join(
          configRoot,
          platform === 'web'
            ? 'test-support/journey-managed-auth.ts'
            : 'test-support/journey-native-managed-auth.ts',
        ),
      };
    if (
      platform === 'web' &&
      context.originModulePath ===
        path.join(configRoot, 'src/app-support/providers/AppProvider.tsx') &&
      moduleName === '../../data/activity/persistence/storage'
    ) {
      return {
        type: 'sourceFile',
        filePath: path.join(configRoot, 'test-support/journey-storage.ts'),
      };
    }
    // Web has no App Store, so a journey buys through the fixture API's stub store.
    if (
      platform === 'web' &&
      context.originModulePath ===
        path.join(configRoot, 'src/app-support/providers/AppProvider.tsx') &&
      moduleName === '../billing/superwall'
    )
      return {
        type: 'sourceFile',
        filePath: path.join(configRoot, 'test-support/journey-billing.ts'),
      };
    if (
      platform === 'web' &&
      context.originModulePath ===
        path.join(configRoot, 'src/data/journal/factory.ts') &&
      moduleName === './storage'
    )
      return {
        type: 'sourceFile',
        filePath: path.join(
          configRoot,
          'test-support/journey-local-journal.ts',
        ),
      };
    return normalResolve
      ? normalResolve(context, moduleName, platform)
      : context.resolveRequest(context, moduleName, platform);
  };
}
export default config;
