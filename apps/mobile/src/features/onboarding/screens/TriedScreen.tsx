import { Circle, Path, Rect } from 'react-native-svg';
import { IconChip } from '../components/IconChip';
import { ProfileQuestion } from './ProfileQuestion';

const icons = {
  apps: (
    <IconChip tint="#E06A5A">
      <Rect x="7" y="2.5" width="10" height="19" rx="2.5" />
      <Path d="M11 18.5h2" />
    </IconChip>
  ),
  'social-circle': (
    <IconChip tint="#9C8AD9">
      <Circle cx="8.5" cy="8.5" r="3.3" />
      <Path d="M2.5 20c.7-3.8 3.2-5.5 6-5.5s5.3 1.7 6 5.5" />
      <Circle cx="16.5" cy="7.5" r="2.8" />
      <Path d="M16 12.6c2.7-.2 4.9 1.3 5.5 4.6" />
    </IconChip>
  ),
  'work-school': (
    <IconChip tint="#6FA0E0">
      <Rect x="3.5" y="7.5" width="17" height="12" rx="2.5" />
      <Path d="M9 7.5V6a2 2 0 012-2h2a2 2 0 012 2v1.5M3.5 12.5h17" />
    </IconChip>
  ),
  nightlife: (
    <IconChip tint="#5DBB89">
      <Path d="M4.5 4h15L12 12.5z" />
      <Path d="M12 12.5V20M8 20h8" />
    </IconChip>
  ),
  'singles-events': (
    <IconChip tint="#4FB8C4">
      <Rect x="3.5" y="5" width="17" height="15" rx="2.5" />
      <Path d="M3.5 10h17M8 3v4M16 3v4" />
    </IconChip>
  ),
  'hobby-groups': (
    <IconChip tint="#B8C45A">
      <Path d="M12 3.5a8.5 8.5 0 100 17c1.2 0 1.8-.8 1.8-1.7 0-1.2-1-1.6-1-2.6 0-.9.7-1.6 1.6-1.6h2a4.1 4.1 0 004.1-4.1C20.5 6.6 16.7 3.5 12 3.5z" />
      <Circle cx="7.8" cy="11.5" r="1" />
      <Circle cx="10.3" cy="7.6" r="1" />
      <Circle cx="14.8" cy="7.6" r="1" />
    </IconChip>
  ),
  approaching: (
    <IconChip tint="#C58AE0">
      <Path d="M5.5 4.5h13a2 2 0 012 2v8a2 2 0 01-2 2h-7l-4.5 3.5v-3.5H5.5a2 2 0 01-2-2v-8a2 2 0 012-2z" />
      <Path d="M8 9.5h8M8 12.5h5" />
    </IconChip>
  ),
  matchmaking: (
    <IconChip tint="#D96BA8">
      <Path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.3a4.3 4.3 0 017.5 2.5C19.5 15.4 12 20 12 20z" />
    </IconChip>
  ),
  nothing: (
    <IconChip tint="#E8955A">
      <Circle cx="12" cy="12" r="8" />
      <Path d="M6.6 17.4L17.4 6.6" />
    </IconChip>
  ),
  other: (
    <IconChip tint="#E8B84A">
      <Path d="M4 20h4L19 9l-4-4L4 16z" />
      <Path d="M13.5 6.5l4 4" />
    </IconChip>
  ),
};

/** JG 13 (n40): how the user has met women before. Nothing clears the rest. */
export function TriedScreen() {
  return (
    <ProfileQuestion
      title="How have you met women in the past?"
      subtitle="Select all that apply."
      answerKey="metBefore"
      icons={icons}
      dense="tight"
    />
  );
}
