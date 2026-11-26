import { ScrollView, StyleSheet, Text, View } from 'react-native';
import type { Venue } from '@justgo/contracts';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { VenueIcon } from '../../../components/VenueIcon';

/** The one-color deck card face from boards A5 and A6. */
export function DeckCardFace({
  card,
  venue,
  label,
  scale,
}: {
  card: { id: string; text: string };
  venue: Venue;
  label: string;
  scale: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID={`challenge-face-${card.id}`}
      style={[
        styles.face,
        {
          paddingHorizontal: 20 * scale,
          paddingTop: 25 * scale,
          // Boards A5 and A6 let the panel run to the card's foot. The longest
          // catalog prompts wrap to five lines and need all but this inset;
          // larger system text still scrolls.
          paddingBottom: 6 * scale,
          gap: 16 * scale,
        },
      ]}
    >
      <Text
        style={[
          styles.venue,
          {
            color: colors.cardLabel,
            fontSize: 9 * scale,
            lineHeight: 12 * scale,
            letterSpacing: 1.8 * scale,
          },
        ]}
      >
        {label.toUpperCase()}
      </Text>
      <View
        testID={`challenge-icon-${card.id}`}
        aria-hidden
        style={[
          styles.icon,
          {
            // Boards A5 and A6 draw a 58pt chip and a 28pt icon at 1.2.
            width: (58 / 1.2) * scale,
            height: (58 / 1.2) * scale,
            backgroundColor: colors.iconChip,
          },
        ]}
      >
        <VenueIcon
          venue={venue}
          size={(28 / 1.2) * scale}
          color={colors.cardText}
          strokeWidth={1.7}
        />
      </View>
      <ScrollView
        testID={`challenge-copy-scroll-${card.id}`}
        style={[styles.copyScroll, { marginHorizontal: -6.5 * scale }]}
        bounces={false}
        nestedScrollEnabled
      >
        <View
          testID="challenge-copy-panel"
          style={[
            styles.panel,
            {
              backgroundColor: colors.iconChip,
              borderRadius: 15 * scale,
              paddingVertical: 11.5 * scale,
              paddingHorizontal: 10 * scale,
            },
          ]}
        >
          <Text
            style={[
              styles.challenge,
              {
                color: colors.cardText,
                fontSize: 17.5 * scale,
                lineHeight: 24 * scale,
              },
            ]}
          >
            {card.text}
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}
const styles = StyleSheet.create({
  // Front and queued faces share full-frame coordinates, so promotion never shifts them.
  face: { ...StyleSheet.absoluteFill, alignItems: 'center' },
  venue: { fontFamily: fontFamilies.bold, textAlign: 'center' },
  icon: {
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copyScroll: { flexGrow: 0, flexShrink: 1, alignSelf: 'stretch' },
  panel: { justifyContent: 'center' },
  challenge: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
});
