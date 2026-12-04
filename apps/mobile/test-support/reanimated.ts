import { createElement, useState } from 'react';
import { View } from 'react-native';

// Jest cannot load Reanimated 4 or its worklets runtime. Screens that only
// show an animation hold its first frame here: animated shapes render as
// host elements with their animated props applied, and animations never run.
// A test that drives an animation mocks these functions itself.
type Shared = {
  value: number;
  get: () => number;
  set: (next: unknown) => void;
};

export function useSharedValue(initial: number) {
  const [shared] = useState(() => {
    const value: Shared = {
      value: initial,
      get: () => value.value,
      set: (next) => {
        if (typeof next === 'number') value.value = next;
      },
    };
    return value;
  });
  return shared;
}

export const useAnimatedProps = (read: () => object) => read();
export const useAnimatedStyle = (read: () => object) => read();
export const withRepeat = (animation: unknown) => animation;
export const withTiming = (to: number) => to;
export const withDelay = (_delay: number, animation: unknown) => animation;
export const cancelAnimation = () => {};
export const Easing = {
  linear: (t: number) => t,
  bezier: () => (t: number) => t,
};

const createAnimatedComponent = (component: { displayName?: string }) =>
  function AnimatedShape({
    animatedProps,
    ...props
  }: {
    animatedProps?: object;
  }) {
    return createElement(`Animated${component.displayName ?? 'Shape'}`, {
      ...props,
      ...animatedProps,
    });
  };

export default { createAnimatedComponent, View };
