import { Highlight, IntroLine, IntroStory } from './IntroStory';

/** JG 3: the promise. A tap anywhere continues. */
export function PromiseScreen() {
  return (
    <IntroStory
      accessibilityLabel="JustGO helps you build courage. It’s simple: every day you choose a challenge and do one approach. Tap to continue"
      title={
        <>
          JustGO helps you{'\n'}
          <Highlight>build courage</Highlight>
        </>
      }
    >
      <IntroLine order={1}>
        It’s <Highlight inLine>simple</Highlight>
      </IntroLine>
      <IntroLine order={2}>every day</IntroLine>
      <IntroLine order={3}>
        you choose a challenge and do <Highlight inLine>one approach</Highlight>
      </IntroLine>
    </IntroStory>
  );
}
