import { Circle, Path, Rect } from 'react-native-svg';
import { IconChip } from '../components/IconChip';
import { ProfileQuestion } from './ProfileQuestion';

const icons = {
  opener: (
    <IconChip tint="#E8B84A">
      <Path d="M4 5h16v11H10l-5 4v-4H4z" />
    </IconChip>
  ),
  attraction: (
    <IconChip tint="#E06A5A">
      <Path
        d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0112 7.3 4.3 4.3 0 0119.5 10c0 5.4-7.5 10-7.5 10z"
        fill="#E06A5A"
        stroke="none"
      />
    </IconChip>
  ),
  anxiety: (
    <IconChip tint="#5DBB89">
      <Path d="M5 19c0-9 6-14 15-14 0 9-5 14-14 14" />
      <Path d="M5 19l7-7" />
    </IconChip>
  ),
  conversation: (
    <IconChip tint="#6FA0E0">
      <Path d="M3 12h3l2-5 4 10 3-7 2 2h4" />
    </IconChip>
  ),
  groups: (
    <IconChip tint="#D97BB0">
      <Circle cx="8.5" cy="8.5" r="3.3" />
      <Path d="M2.5 20c.7-3.8 3.2-5.5 6-5.5s5.3 1.7 6 5.5" />
      <Circle cx="16.5" cy="7.5" r="2.8" />
      <Path d="M16 12.6c2.7-.2 4.9 1.3 5.5 4.6" />
    </IconChip>
  ),
  texting: (
    <IconChip tint="#9C8AD9">
      <Rect x="6.5" y="2.5" width="11" height="19" rx="2.5" />
      <Path d="M10.5 18h3" />
    </IconChip>
  ),
  other: (
    <IconChip tint="#E8955A">
      <Path d="M4 20h4L19 9l-4-4L4 16z" />
      <Path d="M13.5 6.5l4 4" />
    </IconChip>
  ),
};

/** JG 10 (n10): what the user wants to get better at, with an Other write-in. */
export function ImproveScreen() {
  return (
    <ProfileQuestion
      title="What do you want to improve?"
      subtitle="Select all that apply."
      answerKey="improve"
      icons={icons}
    />
  );
}
