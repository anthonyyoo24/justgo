import { SettingsInformationGroups } from './information/SettingsInformationGroups';
import { SettingsPage } from '../../components/settings/SettingsPage';
import { SettingsAppearanceRow } from './SettingsAppearanceRow';
import { SettingsMotionRow } from './SettingsMotionRow';
import { SettingsHapticsRow } from './SettingsHapticsRow';
import { SettingsRemindersRow } from '../reminders/SettingsRemindersRow';
import {
  SettingsGroup,
  SettingsActionRow,
} from '../../components/settings/SettingsRows';

export function SettingsScreen() {
  return (
    <SettingsPage title="Settings" titleHidden>
      <SettingsGroup title="Preferences">
        <SettingsAppearanceRow />
        <SettingsHapticsRow />
        <SettingsMotionRow />
        <SettingsRemindersRow />
        {__DEV__ && (
          <SettingsActionRow
            icon="help"
            label="Test error reporting"
            href="/preview?mode=diagnostics"
            chevron
          />
        )}
        {__DEV__ && (
          <SettingsActionRow
            icon="haptics"
            label="Test haptics"
            href="/preview?mode=haptics"
            chevron
          />
        )}
      </SettingsGroup>

      <SettingsGroup title="Account & data">
        <SettingsActionRow
          icon="account"
          label="Account"
          href="/recovery"
          chevron
        />
        <SettingsActionRow icon="data" label="Data" href="/data" chevron />
      </SettingsGroup>

      <SettingsInformationGroups />
    </SettingsPage>
  );
}
