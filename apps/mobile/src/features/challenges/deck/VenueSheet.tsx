import { StyleSheet, View } from 'react-native';
import type { Venue } from '@justgo/contracts';
import { BottomSheet } from '../../../components/sheets/BottomSheet';
import { VenueChips } from '../../../components/sheets/VenueChips';

/**
 * The place sheet (W1S1L-VP2, VP2C). A tap picks a place and saves it, and
 * the openers change to fit it. The sheet stays open until the person closes
 * it with a scrim tap or a drag down.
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
  return (
    <BottomSheet
      testID="venue-sheet"
      title="Where are you?"
      subtitle="Pick a place and the openers change to fit it."
      accessibilityLabel="Choose a place"
      onClose={onClose}
    >
      <View style={styles.chips}>
        <VenueChips
          label="Place"
          size="large"
          selected={selected}
          onSelect={(venue) => {
            if (venue !== selected) onSelect(venue);
          }}
        />
      </View>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  // VP2 sets the chips 22 below the subtitle.
  chips: { marginTop: 22 },
});
