// Static chevron-right glyph that spring-rotates 0° → 90° when expanded.
// Used by collapsible group headers in the Library — keeps the icon's identity
// stable across states (no swap, no remount) and gives a polished microinteraction.

import { useEffect } from 'react';
import { type ColorValue } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';

interface Props {
  collapsed: boolean;
  size?: number;
  color?: ColorValue;
}

export function ChevronToggle({ collapsed, size = 14, color }: Props) {
  const angle = useSharedValue(collapsed ? 0 : 90);
  useEffect(() => {
    angle.value = withSpring(collapsed ? 0 : 90, { damping: 14, stiffness: 260, mass: 0.5 });
  }, [collapsed, angle]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${angle.value}deg` }] }));

  return (
    <Animated.View style={style}>
      <Icon name="chevronRight" size={size} color={color} />
    </Animated.View>
  );
}
