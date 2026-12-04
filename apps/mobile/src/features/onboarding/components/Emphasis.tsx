import type { ReactNode } from 'react';
import { Text } from 'react-native';
import { fontFamilies } from '../../../theme/tokens';
import { onboardingColors } from './onboarding-style';

/**
 * A figure or phrase the boards pick out in bold peach inside running text,
 * such as "60%". Nest it in a `ScaledText`, which scales it with the line.
 */
export function Emphasis({ children }: { children: ReactNode }) {
  return (
    <Text
      style={{ fontFamily: fontFamilies.bold, color: onboardingColors.peach }}
    >
      {children}
    </Text>
  );
}
