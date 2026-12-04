import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg from 'react-native-svg';

/**
 * The boards' 28pt rounded icon square: the tint at 18% behind a 17pt line
 * icon stroked in the tint. Pass the icon's paths as children, drawn on a
 * 24×24 grid. `tint` is a six-digit hex colour.
 */
export function IconChip({
  tint,
  children,
}: {
  tint: string;
  children: ReactNode;
}) {
  return (
    <View
      aria-hidden
      style={[styles.chip, { backgroundColor: `${tint}2E` }]}
    >
      <Svg
        width={17}
        height={17}
        viewBox="0 0 24 24"
        fill="none"
        stroke={tint}
        strokeWidth={2.1}
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {children}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    width: 28,
    height: 28,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
