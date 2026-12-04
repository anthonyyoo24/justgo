import type { Href } from 'expo-router';

/**
 * The P16-10 onboarding flow stays off the user's path until Anthony switches
 * it on. Expo inlines `EXPO_PUBLIC_*` values only for this exact property
 * access, so keep it static. It is read at call time so tests can toggle it.
 */
export function onboardingEnabled(): boolean {
  return process.env.EXPO_PUBLIC_ONBOARDING_ENABLED === 'true';
}

/** Opens the onboarding flow on JG 4, its Welcome, keeping saved answers. */
export const onboardingWelcomeHref =
  '/onboarding?step=welcome' as const satisfies Href;

/**
 * Where a screen sends someone who needs Welcome: JG 4 inside onboarding with
 * the flag on, otherwise the old Welcome.
 */
export function welcomeHref(): Href {
  return onboardingEnabled() ? onboardingWelcomeHref : '/welcome';
}
