import { StyleSheet, Text, View } from 'react-native';
import type { Venue } from '@justgo/contracts';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { VenueIcon } from '../../../components/VenueIcon';

/**
 * The accepted challenge from boards AC1 and AC1C: the venue chip and name
 * above the prompt panel. `board` is the screen scale over the boards' 1.2.
 */
export function ActiveChallengeCard({
  card,
  venue,
  label,
  board,
}: {
  card: { id: string; text: string };
  venue: Venue;
  label: string;
  board: number;
}) {
  const { colors } = useTheme();
  return (
    <View
      testID="active-challenge-card"
      style={[
        styles.card,
        {
          // The boards inset the card 4px inside the outcome buttons, which
          // fill the layout's width.
          marginHorizontal: 4 * board,
          minHeight: 214 * board,
          borderRadius: 26 * board,
          paddingTop: 22 * board,
          paddingHorizontal: 20 * board,
          paddingBottom: 20 * board,
          backgroundColor: colors.card,
          borderColor: colors.cardBorder,
          boxShadow: colors.activeCardShadow,
        },
      ]}
    >
      <View style={[styles.venue, { gap: 8 * board }]}>
        <View
          aria-hidden
          testID="active-challenge-icon"
          style={[
            styles.icon,
            {
              width: 34 * board,
              height: 34 * board,
              backgroundColor: colors.iconChip,
            },
          ]}
        >
          <VenueIcon
            venue={venue}
            size={18 * board}
            color={colors.cardText}
            strokeWidth={1.8}
          />
        </View>
        <Text
          style={[
            styles.label,
            {
              color: colors.activeCardLabel,
              fontSize: 11 * board,
              lineHeight: 14 * board,
              letterSpacing: 2.2 * board,
            },
          ]}
        >
          {label.toUpperCase()}
        </Text>
      </View>
      <View
        testID="active-challenge-panel"
        style={[
          styles.panel,
          {
            marginTop: 16 * board,
            padding: 14 * board,
            borderRadius: 18 * board,
            backgroundColor: colors.iconChip,
          },
        ]}
      >
        <Text
          style={[
            styles.prompt,
            {
              color: colors.cardText,
              fontSize: 19 * board,
              lineHeight: 26.6 * board,
            },
          ]}
        >
          {card.text}
        </Text>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { borderWidth: 1.5, alignItems: 'center' },
  venue: { flexDirection: 'row', alignItems: 'center' },
  icon: { borderRadius: 999, alignItems: 'center', justifyContent: 'center' },
  label: { fontFamily: fontFamilies.bold },
  panel: { alignSelf: 'stretch' },
  prompt: {
    fontFamily: fontFamilies.display,
    fontWeight: '700',
    letterSpacing: -0.2,
    textAlign: 'center',
  },
});
