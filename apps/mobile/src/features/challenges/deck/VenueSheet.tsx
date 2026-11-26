import { StyleSheet, View } from 'react-native';
import type { Venue } from '@justgo/contracts';
import { BottomSheet } from '../../../components/sheets/BottomSheet';
import { VenueChips } from '../../../components/sheets/VenueChips';
import { useTheme } from '../../../platform/appearance/appearance';

/**
 * The place sheet (W1S1L-VP2, VP2C). One tap picks a place, saves it and
 * closes the sheet, and the openers change to fit it.
 */
export function VenueSheet({
  selected,
  onSelect,
  onClose,
}: {
  selected: Venue;
  onSelect: (venue: Venue) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  return (
    <BottomSheet
      testID="venue-sheet"
      title="Where are you?"
      titleColor={colors.openers.sheetText}
      subtitle="Pick a place and the openers change to fit it."
      accessibilityLabel="Choose a place"
      onClose={onClose}
    >
      {({ close }) => (
        <View style={styles.chips}>
          <VenueChips
            label="Place"
            size="large"
            textColor={colors.openers.sheetText}
            selected={selected}
            onSelect={(venue) => {
              if (venue !== selected) onSelect(venue);
              close();
            }}
          />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // VP2 sets the chips 22 below the subtitle.
  chips: { marginTop: 22 },
});
