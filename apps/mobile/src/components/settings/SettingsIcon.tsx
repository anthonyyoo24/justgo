import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import { ProviderLogo } from '../auth/ProviderLogo';
import { useTheme } from '../../platform/appearance/appearance';

export type SettingsIconName =
  | 'appearance'
  | 'back'
  | 'chevron'
  | 'external'
  | 'haptics'
  | 'motion'
  | 'reminders'
  | 'account'
  | 'data'
  | 'follow'
  | 'subscription'
  | 'calendar'
  | 'bell'
  | 'export'
  | 'import'
  | 'icloud'
  | 'apple'
  | 'google'
  | 'logout'
  | 'delete'
  | 'analytics'
  | 'sensitive'
  | 'help'
  | 'idea'
  | 'rate'
  | 'instagram'
  | 'tiktok'
  | 'twitter'
  | 'privacy'
  | 'terms'
  | 'key'
  | 'transfer'
  | 'devices';

type Drawn = Exclude<SettingsIconName, 'apple' | 'google'>;

// The outline paths the Settings, Account and Data boards (S1, U1, V1) draw on
// a 24pt grid. Icons are decorative; each row supplies its own accessible name.
const paths: Record<Drawn, readonly string[]> = {
  appearance: [],
  back: ['M15 5l-7 7 7 7'],
  chevron: ['M9 5l7 7-7 7'],
  external: ['M8 16L16.5 7.5M9.5 7.5h7v7'],
  haptics: ['M4.5 9v6M19.5 9v6M2 10.5v3M22 10.5v3'],
  motion: ['M3 12c2.5-5 5.5-5 8 0s5.5 5 8 0'],
  // A bell, drawn in the same outline as the other Preferences rows.
  reminders: [
    'M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z',
    'M10 20.5a2 2 0 0 0 4 0',
  ],
  account: ['M4.5 20c.8-3.8 3.8-5.8 7.5-5.8s6.7 2 7.5 5.8'],
  data: [
    'M4.5 6v12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8V6M4.5 12c0 1.5 3.4 2.8 7.5 2.8s7.5-1.3 7.5-2.8',
  ],
  follow: ['M3 20c.8-3.6 3.5-5.5 7-5.5s6.2 1.9 7 5.5', 'M19 7v6M16 10h6'],
  subscription: ['M3 10h18M14 15h4'],
  calendar: ['M3.5 10h17M8 3v4M16 3v4'],
  bell: ['M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z', 'M10 20.5a2 2 0 0 0 4 0'],
  export: [
    'M12 15V4M7.5 8.5 12 4l4.5 4.5M5 14v4.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V14',
  ],
  import: [
    'M12 4v11M7.5 10.5 12 15l4.5-4.5M5 14v4.5a1.5 1.5 0 0 0 1.5 1.5h11a1.5 1.5 0 0 0 1.5-1.5V14',
  ],
  icloud: [
    'M7 18.5h10.5a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.6 9.6 4.5 4.5 0 0 0 7 18.5Z',
  ],
  logout: ['M10 4H4V20H10M9 12H21M16 7L21 12L16 17'],
  delete: ['M4 7h16M9.5 7V4.5h5V7M6.5 7l1 13h9l1-13M10 11v5.5M14 11v5.5'],
  analytics: ['M4 20V13M12 20V8M20 20V3'],
  sensitive: [
    'M12 3L20 7V12C20 17 16 20 12 22C8 20 4 17 4 12V7L12 3ZM8 12L11 15L16 9',
  ],
  help: ['M9.6 9.4a2.5 2.5 0 0 1 4.8.9c0 1.7-2.4 2.2-2.4 3.7', 'M12 17h.01'],
  idea: [
    'M9 18h6M10 21h4',
    'M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3Z',
  ],
  rate: [
    'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9Z',
  ],
  instagram: ['M16.6 7.4h.01'],
  tiktok: ['M14 3.5v11a3.6 3.6 0 1 1-3.6-3.6', 'M14 3.5c.4 2.6 2.4 4.4 5 4.6'],
  twitter: ['M5 4.5h3.6L19 19.5h-3.6Z', 'M18.5 4.5l-5.6 6.3M11 13.3l-5.6 6.2'],
  privacy: [
    'M12 3l7.5 3v5.5c0 4.5-3.2 8-7.5 9.5-4.3-1.5-7.5-5-7.5-9.5V6Z',
    'M9 12l2 2 4-4',
  ],
  terms: ['M6.5 3h8l4 4v14h-12Z', 'M14.5 3v4h4M9.5 12h5M9.5 15.5h5'],
  key: [
    'M14 10L21 3M18 6L21 9M16 8L19 11M15 15A6 6 0 1 1 3 15A6 6 0 1 1 15 15Z',
  ],
  transfer: ['M3 7H20M16 3L20 7L16 11M21 17H4M8 13L4 17L8 21'],
  devices: ['M7 3H17V21H7ZM11 18H13'],
};

// The size and stroke each board draws: 18pt row icons inside their chip, a
// 24pt back arrow and 16pt trailing marks.
const drawn: Partial<Record<Drawn, { size: number; strokeWidth: number }>> = {
  back: { size: 24, strokeWidth: 2.1 },
  chevron: { size: 16, strokeWidth: 2.2 },
  external: { size: 16, strokeWidth: 2.1 },
};

export function SettingsIcon({
  name,
  color: requested,
  size: requestedSize,
}: {
  name: SettingsIconName;
  color?: string;
  size?: number;
}) {
  const fallback = useTheme().colors.settings.label;
  const color = requested ?? fallback;
  // The boards draw the Apple mark 18 x 21 and the Google mark 15 x 15.
  if (name === 'apple') {
    const height = requestedSize ?? 21;
    return (
      <ProviderLogo
        provider="apple"
        appleColor={color}
        size={height}
        width={(height * 6) / 7}
      />
    );
  }
  if (name === 'google')
    return <ProviderLogo provider="google" size={requestedSize ?? 18} />;
  const { size, strokeWidth } = drawn[name] ?? { size: 18, strokeWidth: 1.8 };
  const stroke = {
    stroke: color,
    strokeWidth,
    fill: 'none',
    strokeLinecap: 'round',
    strokeLinejoin: 'round',
  } as const;
  return (
    <Svg
      width={requestedSize ?? size}
      height={requestedSize ?? size}
      viewBox="0 0 24 24"
      aria-hidden
    >
      {(name === 'appearance' || name === 'help') && (
        <Circle cx={12} cy={12} r={8.5} {...stroke} />
      )}
      {name === 'appearance' && (
        <Path d="M12 3.5a8.5 8.5 0 0 1 0 17Z" {...stroke} fill={color} />
      )}
      {name === 'haptics' && (
        <Rect x={8} y={3.5} width={8} height={17} rx={2} {...stroke} />
      )}
      {name === 'motion' && (
        <Path
          d="M3 17c2.5-3 5.5-3 8 0M3 7c2.5-3 5.5-3 8 0"
          {...stroke}
          opacity={0.5}
        />
      )}
      {name === 'account' && <Circle cx={12} cy={8.5} r={3.8} {...stroke} />}
      {name === 'follow' && <Circle cx={10} cy={8.5} r={3.6} {...stroke} />}
      {name === 'data' && (
        <Ellipse cx={12} cy={6} rx={7.5} ry={2.8} {...stroke} />
      )}
      {name === 'instagram' && (
        <>
          <Rect x={4} y={4} width={16} height={16} rx={5} {...stroke} />
          <Circle cx={12} cy={12} r={3.6} {...stroke} />
        </>
      )}
      {name === 'subscription' && (
        <Rect x={3} y={5} width={18} height={14} rx={2.5} {...stroke} />
      )}
      {name === 'calendar' && (
        <Rect x={3.5} y={5} width={17} height={15} rx={2.5} {...stroke} />
      )}
      {paths[name].map((d) => (
        <Path key={d} d={d} {...stroke} />
      ))}
    </Svg>
  );
}
