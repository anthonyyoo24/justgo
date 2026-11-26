import type { ColorValue } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';

// W1S1LF and W1S1LFC draw both tab icons as 24 point outlines at a 1.8
// stroke: a speech bubble for Openers and three bars for Progress.
export function NavigationIcon({
  name,
  color,
}: {
  name: 'openers' | 'progress';
  color: ColorValue;
}) {
  const stroke = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.8,
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24" aria-hidden={true}>
      {name === 'openers' ? (
        <Path d="M7.9 20A9 9 0 1 0 4 16.1L2 22Z" {...stroke} />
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
              {...stroke}
            />
          ))}
        </>
      )}
    </Svg>
  );
}
