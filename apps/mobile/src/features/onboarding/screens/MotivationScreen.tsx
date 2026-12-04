import { Circle, Path, Rect } from 'react-native-svg';
import { IconChip } from '../components/IconChip';
import { ProfileQuestion } from './ProfileQuestion';

const icons = {
  someone: (
    <IconChip tint="#E06A5A">
      <Path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <Circle cx="12" cy="12" r="3" />
    </IconChip>
  ),
  event: (
    <IconChip tint="#E8B84A">
      <Rect x="3" y="5" width="18" height="16" rx="2.5" />
      <Path d="M3 10h18M8 3v4M16 3v4" />
    </IconChip>
  ),
  travel: (
    <IconChip tint="#6FA0E0">
      <Path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z" />
    </IconChip>
  ),
  university: (
    <IconChip tint="#E8955A">
      <Path d="M22 9.5 12 4.5 2 9.5l10 5 10-5z" />
      <Path d="M6 11.5v5c3.5 2.5 8.5 2.5 12 0v-5" />
    </IconChip>
  ),
  moving: (
    <IconChip tint="#D97BB0">
      <Path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" />
      <Circle cx="12" cy="10" r="2.5" />
    </IconChip>
  ),
  breakup: (
    <IconChip tint="#9C8AD9">
      <Path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
      <Path d="m12 13-1-1 2-2-3-3 2-2" />
    </IconChip>
  ),
  better: (
    <IconChip tint="#5DBB89">
      <Path d="M3 17l6-6 4 4 8-8" />
      <Path d="M15 7h6v6" />
    </IconChip>
  ),
};

/** JG 11 (n42): what brought the user here, one pick. */
export function MotivationScreen() {
  return (
    <ProfileQuestion
      title="What motivated you to come here?"
      subtitle="Pick the one that fits best."
      answerKey="motivation"
      icons={icons}
    />
  );
}
