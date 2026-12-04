/**
 * The P16-10 onboarding flow stays off the user's path until Anthony switches
 * it on. Expo inlines `EXPO_PUBLIC_*` values only for this exact property
 * access, so keep it static. It is read at call time so tests can toggle it.
 */
export function onboardingEnabled(): boolean {
  return process.env.EXPO_PUBLIC_ONBOARDING_ENABLED === 'true';
}
