export const analyticsAndTrackingPackages = [
  '@adjustcom/*',
  '@amplitude/*',
  'amplitude-js',
  '@aptabase/*',
  'branch-sdk',
  '@braze/*',
  '@datadog/browser-rum*',
  '@datadog/mobile-react-native*',
  'expo-firebase-analytics',
  'expo-insights',
  'expo-tracking-transparency',
  '@firebase/analytics*',
  'firebase/analytics',
  '@fullstory/*',
  '@heap/*',
  '@kochava/*',
  'logrocket',
  'logrocket-react',
  '@logrocket/react-native',
  '@microsoft/clarity',
  '@microsoft/react-native-clarity',
  'mixpanel*',
  '@newrelic/*',
  'newrelic-react-native-agent',
  '@posthog/*',
  'posthog-*',
  'react-ga',
  'react-ga4',
  'react-native-adjust',
  'react-native-appsflyer',
  'react-native-branch',
  'react-native-fbsdk',
  'react-native-fbsdk-next',
  '@react-native-firebase/analytics',
  'react-native-tracking-transparency',
  'react-native-uxcam',
  '@rudderstack/*',
  '@segment/*',
  'smartlook-react-native-sdk',
  '@statsig/*',
  'statsig-*',
  '@vercel/analytics',
  '@vercel/speed-insights',
];

export const analyticsFix =
  'Product analytics and tracking SDKs stay uninstalled through beta and paid launch. Phase 17 in docs/implementation-plan/README.md must first review the real permission and collection design, and identity, writing, recovery and deletion never depend on them. Remove it. Activating analytics or tracking needs that review first, then a change to scripts/quality/analytics-packages.mjs.';

export const analyticsPackageOf = (specifier) =>
  analyticsAndTrackingPackages.find((entry) =>
    entry.endsWith('*')
      ? specifier.startsWith(entry.slice(0, -1))
      : specifier === entry || specifier.startsWith(`${entry}/`),
  );
