import { useCallback, useEffect, useRef } from 'react';
import {
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { venues, type Venue } from '@justgo/contracts';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { challengeScale } from '../challenge-design';
import { VenueIcon } from './VenueIcon';

export function selectedPillOffset(
  pill: { x: number; width: number },
  viewportWidth: number,
  contentWidth: number,
) {
  return Math.max(
    0,
    Math.min(
      pill.x - (viewportWidth - pill.width) / 2,
      contentWidth - viewportWidth,
    ),
  );
}

export function VenueTabs({
  selected,
  disabled = false,
  onSelect,
}: {
  selected: Venue;
  disabled?: boolean;
  onSelect: (venue: Venue) => void;
}) {
  const scroll = useRef<ScrollViewInstance>(null);
  const { width, fontScale } = useWindowDimensions();
  const scale = challengeScale(width);
  const { appearance, colors } = useTheme();
  const verticalInset = 4 * scale;
  const pillPositions = useRef<
    Partial<Record<Venue, { x: number; width: number }>>
  >({});
  const viewportWidth = useRef(0);
  const contentWidth = useRef(0);
  const showSelected = useCallback(() => {
    const pill = pillPositions.current[selected];
    if (!pill || !viewportWidth.current || !contentWidth.current) return;
    scroll.current?.scrollTo({
      x: selectedPillOffset(pill, viewportWidth.current, contentWidth.current),
      animated: false,
    });
  }, [selected]);
  useEffect(() => {
    showSelected();
  }, [showSelected]);
  return (
    <ScrollView
      ref={scroll}
      testID="venue-tabs-scroll"
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityLabel="Challenge venues"
      onLayout={(event) => {
        viewportWidth.current = event.nativeEvent.layout.width;
        showSelected();
      }}
      onContentSizeChange={(content) => {
        contentWidth.current = content;
        showSelected();
      }}
      style={{
        width: '100%',
        flexGrow: 0,
        flexShrink: 0,
        height: Math.max(44, 36 * scale * fontScale) + 2 * verticalInset,
      }}
      contentContainerStyle={{
        gap: 7 * scale,
        alignItems: 'center',
        paddingVertical: verticalInset,
        paddingRight: 14 * scale,
      }}
    >
      {venues.map((v) => {
        const active = v.id === selected;
        const color = active ? colors.onPrimary : colors.text;
        return (
          <Pressable
            key={v.id}
            accessibilityRole="tab"
            accessibilityLabel={v.label}
            aria-selected={active}
            accessibilityState={{ selected: active, disabled }}
            disabled={disabled}
            onPress={() => onSelect(v.id)}
            onLayout={(event) => {
              const { x, width: pillWidth } = event.nativeEvent.layout;
              pillPositions.current[v.id] = { x, width: pillWidth };
              if (active) showSelected();
            }}
            style={{
              minHeight: 44,
              justifyContent: 'center',
            }}
          >
            <View
              style={[
                styles.pill,
                {
                  minHeight: Math.max(34, 28 * scale * fontScale),
                  gap: 5 * scale,
                  paddingHorizontal: 13 * scale,
                  // Cream draws unselected pills as white cards; navy leaves them open.
                  backgroundColor: active
                    ? colors.primary
                    : appearance === 'light'
                      ? colors.card
                      : 'transparent',
                  borderColor: active ? colors.primary : colors.outline,
                },
              ]}
            >
              <VenueIcon
                venue={v.id}
                size={12.5 * scale}
                color={color}
                strokeWidth={1.7}
              />
              <Text
                style={{
                  fontFamily: fontFamilies.semibold,
                  fontSize: 10.5 * scale,
                  lineHeight: 14 * scale,
                  color,
                }}
              >
                {v.label}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}
const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
    borderRadius: 22,
  },
});
