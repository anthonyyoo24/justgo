import { Path } from 'react-native-svg';
import { Emphasis } from '../components/Emphasis';
import { FactLayout } from '../components/FactLayout';
import { IconChip } from '../components/IconChip';

/** JG 19: feeling nervous matters less than you think. */
export function FactNervousScreen() {
  return (
    <FactLayout
      compact
      lead="Feeling nervous matters less than you think"
      points={[
        {
          icon: (
            <IconChip tint="#5DBB89">
              <Path d="M2.5 12h3.5l2.5-6 4 12 3-9 2 3h4" />
            </IconChip>
          ),
          text: (
            <>
              A review of fear research found that if you didn’t feel less
              scared by the end of any particular practice session or series of
              sessions, that <Emphasis>didn’t predict</Emphasis> worse results
              long term. You can still feel scared and be making real progress.
            </>
          ),
        },
        {
          icon: (
            <IconChip tint="#E06A5A">
              <Path d="M3 17l6-6 4 4 8-8" />
              <Path d="M15 7h6v6" />
            </IconChip>
          ),
          text: (
            <>
              Rough, bumpy sessions are fine, even a good sign. Higher
              variability in fear levels predicted{' '}
              <Emphasis>better long-term results</Emphasis>.
            </>
          ),
        },
        {
          icon: (
            <IconChip tint="#F5C542">
              <Path d="M15 14c.2-1 .7-1.7 1.5-2.5 1-.9 1.5-2.2 1.5-3.5A6 6 0 0 0 6 8c0 1 .2 2.2 1.5 3.5.7.7 1.3 1.5 1.5 2.5" />
              <Path d="M9 18h6" />
              <Path d="M10 22h4" />
            </IconChip>
          ),
          text: (
            <>
              The same review argues that what counts is learning something new:
              that what you feared <Emphasis>didn’t happen</Emphasis>, or wasn’t
              as bad as you expected, which is what shrinks fear over time.
            </>
          ),
        },
      ]}
      source="Craske et al. (2014)"
    />
  );
}
