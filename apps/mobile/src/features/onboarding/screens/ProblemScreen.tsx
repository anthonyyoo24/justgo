import { Highlight, IntroLine, IntroStory } from './IntroStory';

/** JG 2: the problem. A tap anywhere continues. */
export function ProblemScreen() {
  return (
    <IntroStory
      accessibilityLabel="Ever see someone you’d like to talk to, and say nothing? You’re not alone. Your heart races, your mind goes blank, and while you’re thinking of the perfect thing to say, they walk away, and the opportunity is lost. Tap to continue"
      title={
        <>
          Ever see someone you’d like to talk to, and{' '}
          <Highlight>say nothing</Highlight>?
        </>
      }
    >
      <IntroLine order={1}>You’re not alone.</IntroLine>
      <IntroLine order={2}>Your heart races, your mind goes blank,</IntroLine>
      <IntroLine order={3}>
        and while you’re thinking of the perfect thing to say, they walk away,
        and the opportunity is lost.
      </IntroLine>
    </IntroStory>
  );
}
