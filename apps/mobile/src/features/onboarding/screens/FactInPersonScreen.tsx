import { Circle, Path, Rect } from 'react-native-svg';
import { Emphasis } from '../components/Emphasis';
import { FactLayout } from '../components/FactLayout';
import { IconChip } from '../components/IconChip';

/** JG 14: most people still want to meet in person. */
export function FactInPersonScreen() {
  return (
    <FactLayout
      lead="Most people still want to meet in person"
      points={[
        {
          icon: (
            <IconChip tint="#9C8AD9">
              <Circle cx={8.5} cy={8.5} r={3.3} />
              <Path d="M2.5 20c.7-3.8 3.2-5.5 6-5.5s5.3 1.7 6 5.5" />
              <Circle cx={16.5} cy={7.5} r={2.8} />
              <Path d="M16 12.6c2.7-.2 4.9 1.3 5.5 4.6" />
            </IconChip>
          ),
          text: (
            <>
              <Emphasis>60%</Emphasis> of women would rather meet a partner in
              person.
            </>
          ),
        },
        {
          icon: (
            <IconChip tint="#6FA0E0">
              <Rect x={7} y={2.5} width={10} height={19} rx={2.5} />
              <Path d="M11 18.5h2" />
            </IconChip>
          ),
          text: (
            <>
              Only <Emphasis>1 in 5</Emphasis> people under 30 who have a
              partner met them on a dating site or app.
            </>
          ),
        },
      ]}
      source="Economist/YouGov (2018); Pew Research Center (2023)"
    />
  );
}
