import type { ColorValue } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

// Boards A5 and A6 draw both tab icons at 28 points. The selected Challenges
// card is filled with its check cut out in the tab bar color; P1 draws the
// unselected card and both Progress states as 1.7 outlines.
export function NavigationIcon({
  name,
  color,
  active = false,
  cutout,
}: {
  name: 'home' | 'progress';
  color: ColorValue;
  active?: boolean;
  /** The color of the check cut out of the selected Challenges card. */
  cutout: ColorValue;
}) {
  return (
    <Svg width={28} height={28} viewBox="0 0 24 24" aria-hidden={true}>
      {name === 'home' ? (
        <>
          <Path
            d="M5 6.5v11A2.5 2.5 0 0 0 7.5 20H15"
            fill="none"
            stroke={color}
            strokeWidth={active ? 1.9 : 1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <Rect
            x={7}
            y={3}
            width={12}
            height={16}
            rx={2.5}
            fill={active ? color : 'none'}
            stroke={active ? 'none' : color}
            strokeWidth={1.7}
          />
          <Path
            d="M10 11l2 2 4-4"
            fill="none"
            stroke={active ? cutout : color}
            strokeWidth={active ? 2 : 1.7}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </>
      ) : (
        <>
          {[
            [4, 13, 7],
            [10, 9, 11],
            [16, 4, 16],
          ].map(([x, y, height]) => (
            <Rect
              key={x}
              x={x}
              y={y}
              width={4}
              height={height}
              rx={1}
              fill="none"
              stroke={color}
              strokeWidth={1.7}
            />
          ))}
        </>
      )}
    </Svg>
  );
}
