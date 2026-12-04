import Svg, { Path, Rect } from 'react-native-svg';
import type { Venue } from '@justgo/contracts';

// Boards A5 and A6 draw these line icons on the venue tabs and the card.
const paths: Record<Venue, string> = {
  streets:
    'M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0ZM20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0ZM16 17h4M4 13h4',
  park: 'M12 22V7m0 8c-8 1-11-6-7-8 0-6 7-8 9-3 6-2 9 6 4 8 0 3-3 4-6 3ZM5 22h14',
  gym: 'M7 10h10v4H7M1 9v6m22-6v6',
  cafe: 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5V9Zm12 1h2a3 3 0 0 1 0 6h-2M2 22h18M7 2v4m4-4v4m4-4v4',
  bookstore:
    'M3 5c3-1 6-1 9 1v14c-3-2-6-2-9-1V5Zm18 0c-3-1-6-1-9 1v14c3-2 6-2 9-1V5Z',
  bars: 'm3 3 7 1-1 6a3.5 3.5 0 0 1-7-1l1-6Zm3 10-1 7m-3 1 6 1M14 4l7-1 1 6a3.5 3.5 0 0 1-7 1l-1-6Zm4 9 1 7m-3 2 6-1',
  campus:
    'M21.42 10.92a1 1 0 0 0-.02-1.84L12.83 5.18a2 2 0 0 0-1.66 0L2.6 9.08a1 1 0 0 0 0 1.83l8.57 3.91a2 2 0 0 0 1.66 0ZM22 10v6M6 12.5V16a6 3 0 0 0 12 0v-3.5',
  transit:
    'M8 3h8a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3ZM5 10h14M9 13.5h.01M15 13.5h.01M8.5 21l1.5-4M15.5 21 14 17',
};

export function VenueIcon({
  venue,
  size,
  color,
  strokeWidth,
}: {
  venue: Venue;
  size: number;
  color: string;
  strokeWidth: number;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      {venue === 'gym' && (
        <>
          <Rect
            x="3"
            y="5"
            width="4"
            height="14"
            rx="1"
            stroke={color}
            strokeWidth={strokeWidth}
            fill="none"
          />
          <Rect
            x="17"
            y="5"
            width="4"
            height="14"
            rx="1"
            stroke={color}
            strokeWidth={strokeWidth}
            fill="none"
          />
        </>
      )}
      <Path
        d={paths[venue]}
        stroke={color}
        strokeWidth={strokeWidth}
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
