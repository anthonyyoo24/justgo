import { ProfileQuestion } from './ProfileQuestion';

/** JG 7 (n29): the age range, asked in place of gender. */
export function AgeScreen() {
  return (
    <ProfileQuestion
      title="How old are you?"
      subtitle="So your challenges fit where you are in life."
      answerKey="ageRange"
    />
  );
}
