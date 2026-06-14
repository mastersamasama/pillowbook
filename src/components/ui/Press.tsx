// Press: tactile-feedback Pressable replacement.
// onPressIn drives a spring shared-value down (scale + opacity); onPressOut springs back.
// Runs on the UI thread via Reanimated 4 — much snappier than NativeWind's `active:opacity-*`,
// which on Android only commits at PressOut. API mirrors Pressable for drop-in use.

import { cssInterop } from 'nativewind';
import { forwardRef } from 'react';
import { Pressable, type PressableProps, type View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

interface Props extends PressableProps {
  /** Scale on press. Default 0.97 — subtle for list items; pass 0.9 for icon buttons. */
  pressScale?: number;
  /** Opacity on press. Default 0.85. Set to 1 to disable opacity dip. */
  pressOpacity?: number;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
// Tell NativeWind v4 to convert `className` on this Animated wrapper into `style`.
// Without this, NativeWind only sees its allow-listed RN primitives and silently
// drops className on AnimatedPressable, leaving the rendered element with only
// RN-Web base styles (no sizing, no flex direction, no rounded background).
cssInterop(AnimatedPressable, { className: 'style' });

export const Press = forwardRef<View, Props>(function Press(
  { pressScale = 0.97, pressOpacity = 0.85, onPressIn, onPressOut, style, ...rest },
  ref,
) {
  const progress = useSharedValue(0);
  const animatedStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      transform: [{ scale: 1 - (1 - pressScale) * p }],
      opacity: 1 - (1 - pressOpacity) * p,
    };
  });

  return (
    <AnimatedPressable
      ref={ref}
      onPressIn={(e) => {
        progress.value = withSpring(1, { mass: 0.4, damping: 26, stiffness: 320 });
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        progress.value = withSpring(0, { mass: 0.4, damping: 26, stiffness: 320 });
        onPressOut?.(e);
      }}
      style={[animatedStyle, style as object]}
      {...rest}
    />
  );
});
