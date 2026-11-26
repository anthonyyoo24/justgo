import { useEffect } from 'react';
import { Dimensions, Text, type ViewInstance } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useNoticeAnchor, useNoticeBottom, useNoticeSpace } from './clearance';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

function Bottom() {
  return <Text testID="bottom">{useNoticeBottom()}</Text>;
}
function Space({ space }: { space: number }) {
  useNoticeSpace(space);
  return null;
}
// A bottom control whose top edge sits `top` points below the window's top.
function Anchor({ top, enabled }: { top: number; enabled?: boolean }) {
  const { setAnchor } = useNoticeAnchor(enabled);
  useEffect(() => {
    setAnchor({
      measureInWindow: (done: (x: number, y: number) => void) => done(0, top),
    } as unknown as ViewInstance);
  }, [setAnchor, top]);
  return null;
}
function Screen(props: {
  tabs?: boolean;
  anchor?: { top: number; enabled?: boolean };
}) {
  return (
    <SafeAreaProvider initialMetrics={metrics}>
      {props.tabs && <Space space={94} />}
      {props.anchor && <Anchor {...props.anchor} />}
      <Bottom />
    </SafeAreaProvider>
  );
}
const bottom = () => Number(screen.getByTestId('bottom').props.children);
// A control whose top edge leaves 200 points below it.
const top = Dimensions.get('window').height - 200;

describe('notice clearance', () => {
  it('sits above the safe area when nothing reports', async () => {
    await render(<Screen />);
    expect(bottom()).toBe(34 + 16);
  });

  it('sits 14 points above the highest bottom control and drops back when it leaves', async () => {
    const view = await render(<Screen tabs />);
    expect(bottom()).toBe(94 + 14);
    await view.rerender(<Screen tabs anchor={{ top }} />);
    expect(bottom()).toBe(200 + 14);
    await view.rerender(<Screen tabs />);
    expect(bottom()).toBe(94 + 14);
  });

  it('ignores an anchor that is switched off, such as a deck under another screen', async () => {
    const view = await render(<Screen tabs anchor={{ top, enabled: false }} />);
    expect(bottom()).toBe(94 + 14);
    await view.rerender(<Screen tabs anchor={{ top, enabled: true }} />);
    expect(bottom()).toBe(200 + 14);
    await view.rerender(<Screen tabs anchor={{ top, enabled: false }} />);
    expect(bottom()).toBe(94 + 14);
  });
});
