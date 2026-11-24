import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import type { Venue } from '@justgo/contracts';
import { Ground } from '../../components/Ground';
import { PrimaryButton } from '../../components/PrimaryButton';
import { BottomSheet } from '../../components/sheets/BottomSheet';
import { VenueChips } from '../../components/sheets/VenueChips';
import { ScaledText as Text } from '../../components/typography/ScaledText';
import { useTheme } from '../../platform/appearance/appearance';
import { fontFamilies } from '../../theme/tokens';

type Sheet = 'place' | 'log';

/**
 * Presentation only: the shared bottom sheet with the VP2 place chips and the
 * phso log chips, so both can be compared with their boards before the
 * Openers page and the log sheet use them. Nothing is saved.
 */
export function SheetPreview({ state }: { state?: string }) {
  const { colors } = useTheme();
  const [open, setOpen] = useState<Sheet | null>(
    state === 'place' || state === 'log' ? state : null,
  );
  const [place, setPlace] = useState<Venue>('streets');
  const [where, setWhere] = useState<Venue | null>(null);
  return (
    <View style={styles.root}>
      <Ground />
      <View style={styles.actions}>
        <Text style={[styles.note, { color: colors.text }]}>
          SCREEN PREVIEW · Nothing is saved
        </Text>
        <PrimaryButton
          label="Open place sheet"
          onPress={() => setOpen('place')}
        />
        <PrimaryButton label="Open log sheet" onPress={() => setOpen('log')} />
      </View>
      {open === 'place' && (
        <BottomSheet
          title="Where are you?"
          subtitle="Pick a place and the openers change to fit it."
          accessibilityLabel="Choose a place"
          onClose={() => setOpen(null)}
        >
          <View style={styles.placeChips}>
            <VenueChips label="Place" selected={place} onSelect={setPlace} />
          </View>
        </BottomSheet>
      )}
      {open === 'log' && (
        <BottomSheet
          title="Log an approach"
          subtitle="Did one on your own? It counts toward your streak."
          onClose={() => setOpen(null)}
        >
          <View style={styles.logGroup}>
            <Text
              accessibilityRole="header"
              style={[styles.groupTitle, { color: colors.bottomSheet.title }]}
            >
              Where?
            </Text>
            <View style={styles.logChips}>
              <VenueChips
                label="Where?"
                size="small"
                selected={where}
                onSelect={setWhere}
              />
            </View>
          </View>
        </BottomSheet>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  actions: { flex: 1, justifyContent: 'center', gap: 16, padding: 24 },
  note: { textAlign: 'center' },
  placeChips: { marginTop: 22 },
  logGroup: { marginTop: 22 },
  groupTitle: {
    fontFamily: fontFamilies.display,
    fontSize: 17,
    lineHeight: 20.4,
    fontWeight: '700',
  },
  logChips: { marginTop: 12 },
});
