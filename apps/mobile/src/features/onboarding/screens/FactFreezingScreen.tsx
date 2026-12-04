import { Circle, Path } from 'react-native-svg';
import { Emphasis } from '../components/Emphasis';
import { FactLayout } from '../components/FactLayout';
import { IconChip } from '../components/IconChip';

/** JG 34: bailing on an approach is a missing habit, not missing courage. */
export function FactFreezingScreen() {
  return (
    <FactLayout
      lead="When you bail on the approach, that doesn’t necessarily mean you lack courage"
      points={[
        {
          icon: (
            <IconChip tint="#5DBB89">
              <Path d="M5 19c0-9 6-14 15-14 0 9-5 14-14 14" />
              <Path d="M5 19l7-7" />
            </IconChip>
          ),
          text: (
            <>
              You just haven’t built the <Emphasis>habit</Emphasis> yet, so your
              brain talks you out of it before you move
            </>
          ),
        },
        {
          icon: (
            <IconChip tint="#6FA0E0">
              <Circle cx={12} cy={12} r={9} />
              <Path d="M12 7v5l3 2" />
            </IconChip>
          ),
          text: (
            <>
              The more time you give your brain to think, the{' '}
              <Emphasis>more reasons</Emphasis> it’ll find to convince you not
              to do it
            </>
          ),
        },
        {
          icon: (
            <IconChip tint="#E8B84A">
              <Path d="M13 2L4.5 13.5H12L11 22l8.5-11.5H12z" />
            </IconChip>
          ),
          text: (
            <>
              The <Emphasis>3-second rule</Emphasis>: go before your brain can
              talk you out of it. Practice it often enough, and your body moves
              on its own
            </>
          ),
        },
      ]}
    />
  );
}
