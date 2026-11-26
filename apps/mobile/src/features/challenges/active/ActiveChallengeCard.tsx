import { StyleSheet, Text, View } from 'react-native';
import type { Venue } from '@justgo/contracts';
import { useTheme } from '../../../platform/appearance/appearance';
import { fontFamilies } from '../../../theme/tokens';
import { VenueIcon } from '../../../components/VenueIcon';

/**
 * The accepted opener from boards AC1N and AC1NC: the venue pill above the
 * prompt, centered in a 250pt band. `board` is the screen scale over the
 * boards' 1.2.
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
        // The boards draw the prompt 30 from each edge of a 390 frame. The
        // layout centers a 384 column there and pads it 14 * 1.2, so the
        // band starts 3 + 16.8 + 10.2 = 30 in, 10 inside the outcome buttons.
        { marginHorizontal: 10.2 * board, minHeight: 250 * board },
      ]}
    >
      <View
        testID="active-challenge-venue"
        style={[
          styles.venue,
          {
            height: 36 * board,
            gap: 7 * board,
            paddingLeft: 13 * board,
            paddingRight: 15 * board,
            marginBottom: 20 * board,
            borderColor: colors.activeVenueBorder,
          },
        ]}
      >
        <VenueIcon
          venue={venue}
          size={15 * board}
          color={colors.activeText}
          strokeWidth={1.6}
        />
        <Text
          style={[
            styles.label,
            {
              color: colors.activeText,
              fontSize: 14 * board,
              lineHeight: 17 * board,
            },
          ]}
        >
          {label}
        </Text>
      </View>
      <Text
        style={[
          styles.prompt,
          {
            color: colors.activeText,
            fontSize: 27 * board,
            lineHeight: 38.34 * board,
            letterSpacing: -0.3 * board,
          },
        ]}
      >
        {card.text}
      </Text>
    </View>
  );
}
const styles = StyleSheet.create({
  card: { alignItems: 'center', justifyContent: 'center' },
  venue: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 999,
    borderWidth: 1.5,
  },
  label: { fontFamily: fontFamilies.medium },
  prompt: {
    fontFamily: fontFamilies.display,
    fontWeight: '400',
    textAlign: 'center',
  },
});
