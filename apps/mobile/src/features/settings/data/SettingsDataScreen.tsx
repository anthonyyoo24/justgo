import { useCallback, useRef, useState } from 'react';
import { useFocusEffect, useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import {
  useIdentity,
  useActivityState,
  useJournal,
  useRuntime,
} from '../../../app-support/providers/AppProvider';
import { ConfirmationModal } from '../../../components/modals/ConfirmationModal';
import { SettingsPage } from '../../../components/settings/SettingsPage';
import {
  SettingsActionRow,
  SettingsGroup,
} from '../../../components/settings/SettingsRows';
import { ScaledText as Text } from '../../../components/typography/ScaledText';
import {
  readDataBackup,
  type RestorableData,
  type BackupOwner,
} from '../../../data/backup/data-backup';
import {
  JOURNAL_BACKUP_MAX_BYTES,
  JournalBackupError,
} from '../../../data/backup/journal-backup';
import { ApiError } from '../../../lib/network/http';
import { pickBackupFile } from '../../../platform/backup/backup-file';
import { useMotionPreferences } from '../../../platform/motion/motion';
import { useHapticPreferences } from '../../../platform/haptics/haptics';
import { spacing, typography } from '../../../theme/tokens';
import { useTheme } from '../../../platform/appearance/appearance';
import { SettingsExportRow } from '../export/SettingsExportRow';
import { SettingsICloudRow } from './SettingsICloudRow';
import { applyImportedPreferences } from './import-preferences';
import { SavingRecoveryPanel } from '../../../app-support/saving/SavingDetails';

type Action = 'download' | 'import' | 'delete' | 'icloud';
export function SettingsDataScreen() {
  const repository = useJournal();
  return <DataSession key={repository?.accountId ?? 'disconnected'} />;
}
function DataSession() {
  const { activity, client, identity: runtimeIdentity } = useRuntime();
  const repository = useJournal();
  const identity = useIdentity();
  const deletionPending =
    useActivityState().state?.dataDeletionPending ?? false;
  const motion = useMotionPreferences();
  const haptics = useHapticPreferences();
  const router = useRouter();
  const theme = useTheme().colors;
  const settings = theme.settings;
  const [busy, setBusy] = useState<Action | null>(null);
  const [preview, setPreview] = useState<RestorableData | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<number | null>(null);
  const deleteConfirmation = useRef<number | null>(null);
  const confirmationSequence = useRef(0);
  const [message, setMessage] = useState<string | null>(null);
  const active = useRef<AbortController | null>(null);
  const owner: BackupOwner | null = repository
    ? {
        id: repository.accountId,
        kind:
          'collectionKind' in identity && identity.collectionKind === 'guest'
            ? 'guest'
            : 'account',
      }
    : null;
  const preferencesPending =
    motion.loading || motion.saving || haptics.loading || haptics.saving;
  const setDownloadBusy = useCallback(
    (value: boolean) =>
      setBusy((current) =>
        value ? 'download' : current === 'download' ? null : current,
      ),
    [],
  );
  const setICloudBusy = useCallback(
    (value: boolean) =>
      setBusy((current) =>
        value ? 'icloud' : current === 'icloud' ? null : current,
      ),
    [],
  );
  useFocusEffect(
    useCallback(
      () => () => {
        active.current?.abort();
        active.current = null;
        setBusy(null);
        setPreview(null);
        deleteConfirmation.current = null;
        setConfirmDelete(null);
        setMessage(null);
      },
      [],
    ),
  );
  const check = (controller: AbortController) => {
    if (controller.signal.aborted) throw new ApiError('CANCELLED');
    if (!owner || !client.ownsCollection(owner.id))
      throw new ApiError('ACCOUNT_CHANGED');
  };
  const chooseImport = async () => {
    if (busy || active.current || deletionPending) return;
    if (!owner) {
      router.push('/acceptance');
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy('import');
    setMessage(null);
    setPreview(null);
    deleteConfirmation.current = null;
    setConfirmDelete(null);
    try {
      // No await before the picker: browser selection must retain this gesture.
      const bytes = await pickBackupFile(
        JOURNAL_BACKUP_MAX_BYTES,
        () => check(controller),
        controller.signal,
      );
      check(controller);
      if (bytes) setPreview(readDataBackup(bytes, owner));
    } catch (failure) {
      if (!controller.signal.aborted && client.ownsCollection(owner.id)) {
        haptics.feedback('error');
        setMessage(
          failure instanceof JournalBackupError
            ? failure.message
            : 'Couldn’t read this data file. Your saved data was kept.',
        );
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(null);
      }
    }
  };
  const importData = async () => {
    if (
      !preview ||
      !owner ||
      busy ||
      active.current ||
      preferencesPending ||
      deletionPending
    )
      return;
    const controller = new AbortController();
    active.current = controller;
    setBusy('import');
    setMessage(null);
    let saved = false;
    try {
      check(controller);
      await activity.importData(preview);
      check(controller);
      saved = true;
      if (preview.preferences)
        await applyImportedPreferences(
          preview.preferences,
          { setReduced: motion.setReduced, setHaptics: haptics.setEnabled },
          () => check(controller),
        );
      check(controller);
      setPreview(null);
      haptics.feedback('success');
      setMessage(
        'Your data was imported. Existing differing journal entries were kept.',
      );
    } catch {
      if (!controller.signal.aborted && client.ownsCollection(owner.id)) {
        haptics.feedback('error');
        setMessage(
          saved
            ? 'Your saved data was imported, but preferences couldn’t finish saving. Import again to finish.'
            : 'Couldn’t finish importing. Your existing saved data was kept. Please try again.',
        );
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(null);
      }
    }
  };
  const deleteData = async (confirmation: number) => {
    if (
      !owner ||
      busy ||
      active.current ||
      deleteConfirmation.current !== confirmation
    )
      return;
    if (owner.kind === 'account' && !client.ownsAccount(owner.id)) {
      deleteConfirmation.current = null;
      setConfirmDelete(null);
      router.push({
        pathname: '/account/sign-in',
        params: { returnTo: 'data' },
      });
      return;
    }
    const controller = new AbortController();
    active.current = controller;
    setBusy('delete');
    setMessage(null);
    try {
      check(controller);
      await activity.deleteAllData();
      // With billing on, a guest's server account goes with its data, and a
      // new one replaces it in the background. Offline, it waits for a retry.
      if (owner.kind === 'guest') void runtimeIdentity.resetGuestAccount();
      check(controller);
      deleteConfirmation.current = null;
      setConfirmDelete(null);
      setPreview(null);
      setMessage(
        owner.kind === 'guest'
          ? 'All saved data was deleted. Backup files you saved were kept.'
          : 'All saved data was deleted. Your account and downloaded files were kept.',
      );
    } catch {
      if (!controller.signal.aborted && client.ownsCollection(owner.id)) {
        haptics.feedback('error');
        setMessage(
          'Deletion is unfinished. Please try again to finish deleting your saved data.',
        );
      }
    } finally {
      if (active.current === controller) {
        active.current = null;
        setBusy(null);
      }
    }
  };
  return (
    <SettingsPage title="Data" titleHidden backHref="/settings">
      <SavingRecoveryPanel />
      <SettingsGroup title="Your data" rowPadding={11} chevron="dataChevron">
        <SettingsICloudRow
          disabled={deletionPending || (busy !== null && busy !== 'icloud')}
          onBusyChange={setICloudBusy}
        />
        <SettingsExportRow
          disabled={deletionPending || (busy !== null && busy !== 'download')}
          onBusyChange={setDownloadBusy}
        />
        <SettingsActionRow
          icon="import"
          label="Import data"
          chevron
          disabled={busy !== null || deletionPending}
          busy={busy === 'import'}
          onPress={() => {
            void chooseImport();
          }}
        />
      </SettingsGroup>
      {preview && !deletionPending && (
        <View
          style={[
            styles.preview,
            {
              backgroundColor: settings.card,
              borderColor: settings.cardBorder,
              boxShadow: settings.cardShadow,
            },
          ]}
          accessibilityRole="alert"
        >
          <Text
            accessibilityRole="header"
            style={[styles.heading, { color: settings.label }]}
          >
            Import this data?
          </Text>
          <Text style={[styles.body, { color: settings.label }]}>
            {preview.legacyJournalOnly
              ? 'This older file contains journal entries only. Opener history and preferences are not included.'
              : `${preview.attempts.length} saved openers, ${preview.journal.entries.length} journal entries and your preferences.`}
          </Text>
          <Text style={[styles.body, { color: settings.label }]}>
            Missing data will be added. Existing differing journal entries will
            be kept.
          </Text>
          <SettingsActionRow
            icon="account"
            label="Confirm import"
            disabled={busy !== null || preferencesPending}
            onPress={() => {
              void importData();
            }}
          />
          <SettingsActionRow
            icon="account"
            label="Cancel import"
            disabled={busy !== null}
            onPress={() => {
              setPreview(null);
              setMessage(null);
            }}
          />
        </View>
      )}
      {!confirmDelete && !!(message || deletionPending) && (
        <Text
          accessibilityRole="alert"
          style={[styles.message, { color: theme.text }]}
        >
          {message ||
            'Deletion is unfinished. Select Delete all my data to resume.'}
        </Text>
      )}
      <SettingsGroup rowPadding={10}>
        <SettingsActionRow
          icon="delete"
          label="Delete all my data"
          destructive
          chevron
          busy={busy === 'delete'}
          disabled={busy !== null}
          onPress={() => {
            const confirmation = ++confirmationSequence.current;
            deleteConfirmation.current = confirmation;
            setConfirmDelete(confirmation);
            setMessage(null);
          }}
        />
      </SettingsGroup>
      {confirmDelete !== null && (
        <ConfirmationModal
          destructive
          title={
            deletionPending && busy !== 'delete'
              ? 'Finish deleting saved data?'
              : 'Delete all saved data?'
          }
          message={
            owner?.kind === 'guest'
              ? 'Your opener history, feelings and reflections on this phone and in associated iCloud copies will be deleted. Backup files you saved remain. This cannot be undone.'
              : 'Your opener history, feelings and reflections on this phone, in your JustGO account and in associated iCloud copies will be deleted. Your account, login methods and downloaded files remain. This cannot be undone.'
          }
          confirmLabel="Delete"
          progressLabel="Deleting saved data"
          busy={busy === 'delete'}
          disabled={busy !== null}
          error={message}
          onCancel={() => {
            if (active.current || deleteConfirmation.current !== confirmDelete)
              return;
            deleteConfirmation.current = null;
            setConfirmDelete(null);
            setMessage(null);
          }}
          onConfirm={() => {
            // The operation keeps retry/error state and rechecks collection ownership.
            void deleteData(confirmDelete);
          }}
        />
      )}
    </SettingsPage>
  );
}
const styles = StyleSheet.create({
  preview: {
    borderRadius: 22,
    borderWidth: 1.5,
    padding: spacing.lg,
    gap: spacing.md,
  },
  heading: typography.heading,
  body: typography.body,
  message: { ...typography.caption, padding: spacing.lg },
});
