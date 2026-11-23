import { StyleSheet, View } from 'react-native';
import { useTheme } from '../../../platform/appearance/appearance';
import { ExternalLinkButton } from '../../../components/ExternalLinkButton';
import {
  contactFailureMessage,
  featureRequestContact,
  supportContact,
} from '../../../app-support/contact';
import { getCommunityLinks } from './community-links';
import { getLegalLinks } from '../../../lib/legal-links';
import {
  SettingsIcon,
  type SettingsIconName,
} from '../../../components/settings/SettingsIcon';
import {
  SettingsGroup,
  SettingsRowContent,
} from '../../../components/settings/SettingsRows';

type SettingsLinkAction = {
  label: string;
  icon: SettingsIconName;
  url: string | null;
  failureMessage: string;
};

export function SettingsInformationGroups() {
  const legal = getLegalLinks();
  const community = getCommunityLinks();
  const supportActions: SettingsLinkAction[] = [
    {
      label: 'Get help',
      icon: 'help',
      url: supportContact,
      failureMessage: contactFailureMessage,
    },
    {
      label: 'Suggest a feature',
      icon: 'idea',
      url: featureRequestContact,
      failureMessage: contactFailureMessage,
    },
  ];
  const rate: SettingsLinkAction = {
    label: 'Rate on the App Store',
    icon: 'rate',
    url: community.rate,
    failureMessage: 'Couldn’t open the App Store. Please try again.',
  };
  const socials = (
    [
      ['Instagram', 'instagram'],
      ['TikTok', 'tiktok'],
      ['Twitter / X', 'twitter'],
    ] as const
  ).map(([label, icon]) => ({
    label,
    icon,
    url: community[icon],
    failureMessage: `Couldn’t open ${label}. Please try again.`,
  }));
  const legalActions: SettingsLinkAction[] = [
    {
      label: 'Privacy policy',
      icon: 'privacy',
      url: legal.privacy,
      failureMessage: 'Couldn’t open the Privacy Policy. Please try again.',
    },
    {
      label: 'Terms of use',
      icon: 'terms',
      url: legal.terms,
      failureMessage: 'Couldn’t open the Terms of Use. Please try again.',
    },
  ];
  return (
    <>
      <SettingsGroup title="Support">
        {supportActions.map(renderLinkAction)}
      </SettingsGroup>
      <SettingsGroup title="About">
        {renderLinkAction(rate)}
        <FollowRow socials={socials} />
        {legalActions.map(renderLinkAction)}
      </SettingsGroup>
    </>
  );
}

// Board S1 gathers the social links in one Follow JustGO row of three round
// buttons. A link with no destination yet stays in place, disabled.
function FollowRow({ socials }: { socials: SettingsLinkAction[] }) {
  const roles = useTheme().colors.settings;
  return (
    <SettingsRowContent
      icon="follow"
      label="Follow JustGO"
      accessory={
        <View style={styles.socials}>
          {socials.map(({ label, icon, url, failureMessage }) => (
            <ExternalLinkButton
              key={label}
              label={label}
              url={url}
              failureMessage={failureMessage}
              channel="activity"
              hitSlop={6}
              style={[styles.social, { borderColor: roles.controlBorder }]}
            >
              <SettingsIcon name={icon} size={16} />
            </ExternalLinkButton>
          ))}
        </View>
      }
    />
  );
}

function renderLinkAction({
  label,
  icon,
  url,
  failureMessage,
}: SettingsLinkAction) {
  return (
    <ExternalLinkButton
      key={label}
      label={label}
      url={url}
      failureMessage={failureMessage}
      channel="activity"
      style={styles.action}
    >
      <SettingsRowContent
        icon={icon}
        label={label}
        status={url ? undefined : 'Coming soon'}
        trailing={url ? 'external' : undefined}
      />
    </ExternalLinkButton>
  );
}
const styles = StyleSheet.create({
  action: { paddingVertical: 0 },
  socials: { flexDirection: 'row', gap: 8 },
  social: {
    width: 32,
    height: 32,
    minHeight: 32,
    paddingVertical: 0,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
