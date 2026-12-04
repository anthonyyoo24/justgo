import { Circle, Path, Rect } from 'react-native-svg';
import { IconChip } from '../components/IconChip';
import { ProfileQuestion } from './ProfileQuestion';

const icons = {
  partner: (
    <IconChip tint="#E06A5A">
      <Path
        d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"
        fill="#E06A5A"
        stroke="none"
      />
    </IconChip>
  ),
  'dating-life': (
    <IconChip tint="#E8B84A">
      <Rect x="4" y="5" width="16" height="15" rx="2" />
      <Path d="M4 10h16M9 3v4M15 3v4" />
    </IconChip>
  ),
  confidence: (
    <IconChip tint="#5DBB89">
      <Path d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z" />
    </IconChip>
  ),
  'social-skills': (
    <IconChip tint="#9C8AD9">
      <Path d="M3 4h12v8H8l-3 3v-3H3z" />
      <Path d="M9 15v2h7l3 3v-3h2V9h-3" />
    </IconChip>
  ),
  friends: (
    <IconChip tint="#6FA0E0">
      <Circle cx="9" cy="8" r="3.2" />
      <Path d="M3.5 19a5.5 5.5 0 0111 0" />
      <Circle cx="17" cy="9" r="2.5" />
      <Path d="M15.5 14.2A4.5 4.5 0 0121 19" />
    </IconChip>
  ),
};

/** JG 9 (n11): what the user hopes to get out of JustGO. */
export function HopesScreen() {
  return (
    <ProfileQuestion
      title="What are you hoping to get out of JustGO?"
      subtitle="Select all that apply."
      answerKey="hopes"
      icons={icons}
    />
  );
}
