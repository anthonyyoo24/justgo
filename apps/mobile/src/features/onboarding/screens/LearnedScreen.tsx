import { Circle, Path, Rect } from 'react-native-svg';
import { IconChip } from '../components/IconChip';
import { ProfileQuestion } from './ProfileQuestion';

const icons = {
  books: (
    <IconChip tint="#6FA0E0">
      <Path d="M3.5 5h6A2.5 2.5 0 0112 7.5V20a2 2 0 00-2-2H3.5zM20.5 5h-6A2.5 2.5 0 0012 7.5V20a2 2 0 012-2h6.5z" />
    </IconChip>
  ),
  youtube: (
    <IconChip tint="#E06A5A">
      <Rect x="3" y="5" width="18" height="14" rx="4" />
      <Path d="M10 9.3v5.4l4.6-2.7z" fill="#E06A5A" stroke="none" />
    </IconChip>
  ),
  instagram: (
    <IconChip tint="#D96BA8">
      <Rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      <Circle cx="12" cy="12" r="4" />
      <Circle cx="17.2" cy="6.8" r="1" fill="#D96BA8" stroke="none" />
    </IconChip>
  ),
  tiktok: (
    <IconChip tint="#9C8AD9">
      <Path d="M13.5 3v11.5a3.5 3.5 0 11-3.5-3.5" />
      <Path d="M13.5 3c.5 2.6 2.6 4.3 5.5 4.3" />
    </IconChip>
  ),
  'in-person-coaching': (
    <IconChip tint="#5DBB89">
      <Circle cx="9" cy="8" r="3.3" />
      <Path d="M3 20c.7-3.8 3.2-5.5 6-5.5s5.3 1.7 6 5.5" />
      <Path d="M15 3.5h6v4.5h-3.2L15 10z" />
    </IconChip>
  ),
  'online-coaching': (
    <IconChip tint="#B8C45A">
      <Rect x="2.5" y="6.5" width="13" height="11" rx="2.5" />
      <Path d="M15.5 10.5l6-3.5v10l-6-3.5z" />
    </IconChip>
  ),
  'online-courses': (
    <IconChip tint="#E8B84A">
      <Path d="M2 9l10-5 10 5-10 5z" />
      <Path d="M6 11v5c3 2.5 9 2.5 12 0v-5" />
    </IconChip>
  ),
  nothing: (
    <IconChip tint="#E8955A">
      <Circle cx="12" cy="12" r="8" />
      <Path d="M6.6 17.4L17.4 6.6" />
    </IconChip>
  ),
};

/**
 * JG 12 (n39): where the user has learned so far. Books opens an optional
 * title or author field, and Nothing clears the other picks.
 */
export function LearnedScreen() {
  return (
    <ProfileQuestion
      title="What resources have you used to learn?"
      subtitle="Select all that apply."
      answerKey="learnedFrom"
      icons={icons}
      dense
    />
  );
}
