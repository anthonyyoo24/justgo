import { Pressable, StyleSheet, View } from 'react-native';
import { venues, type Venue } from '@justgo/contracts';
import { ScaledText as Text } from '../typography/ScaledText';
import { VenueIcon } from '../VenueIcon';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies } from '../../theme/tokens';
import { useHapticFeedback } from '../../platform/haptics/haptics';

// VP2 draws the large chips, centered; the log sheet (phso) the small ones.
const sizes = {
  large: {
    height: 42,
    paddingLeft: 13,
    paddingRight: 16,
    gap: 8,
    fontSize: 14.5,
    icon: 18,
    groupGap: 10,
    justify: 'center',
  },
  small: {
    height: 38,
    paddingLeft: 12,
    paddingRight: 14,
    gap: 7,
    fontSize: 13.5,
    icon: 17,
    groupGap: 8,
    justify: 'flex-start',
  },
} as const;

/**
 * The seven places as one radio group of pill chips. The selected chip fills
 * with the theme's selected color. `selected` may be null, so none is checked.
 */
export function VenueChips({
  label,
  selected,
  onSelect,
  size = 'large',
  testID = 'venue-chips',
  textColor,
}: {
  /** The radio group's name: "Place" in VP2, "Where?" in the log sheet. */
  label: string;
  selected: Venue | null;
  onSelect: (venue: Venue) => void;
  size?: keyof typeof sizes;
  testID?: string;
  /** The unpicked chips' text and icon, when a sheet asks for its own. */
  textColor?: string;
}) {
  const { colors } = useTheme();
  const feedback = useHapticFeedback();
  const chip = colors.venueChip;
  const metrics = sizes[size];
  const slop = Math.max(0, (44 - metrics.height) / 2);
  return (
    <View
      testID={testID}
      // A radio group stays non-accessible so each radio stays its own element.
      accessibilityRole="radiogroup"
      accessibilityLabel={label}
      style={[
        styles.group,
        { gap: metrics.groupGap, justifyContent: metrics.justify },
      ]}
    >
      {venues.map((venue) => {
        const checked = venue.id === selected;
        const color = checked ? chip.selectedText : (textColor ?? chip.text);
        return (
          <Pressable
            key={venue.id}
            testID={`${testID}-${venue.id}`}
            accessibilityRole="radio"
            accessibilityState={{ checked }}
            // React Native Web ignores accessibilityState, so web needs both.
            aria-checked={checked}
            accessibilityLabel={venue.label}
            hitSlop={{ top: slop, bottom: slop }}
            onPress={() => {
              // A changed place ticks; pressing the picked one stays quiet.
              if (!checked) feedback('selection');
              onSelect(venue.id);
            }}
            style={[
              styles.chip,
              {
                minHeight: metrics.height,
                paddingLeft: metrics.paddingLeft,
                paddingRight: metrics.paddingRight,
                gap: metrics.gap,
                backgroundColor: checked ? chip.selectedFill : chip.fill,
                borderColor: checked ? chip.selectedBorder : chip.border,
              },
            ]}
          >
            <VenueIcon
              venue={venue.id}
              size={metrics.icon}
              color={color}
              strokeWidth={1.9}
            />
            <Text
              style={{
                color,
                fontSize: metrics.fontSize,
                lineHeight: Math.round(metrics.fontSize * 1.2),
                fontFamily: checked ? fontFamilies.bold : fontFamilies.semibold,
              }}
            >
              {venue.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  group: { flexDirection: 'row', flexWrap: 'wrap' },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1.5,
  },
});
