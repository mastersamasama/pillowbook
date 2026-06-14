// Single-row affordance used by ShelfPicker (bottom-sheet, multi/single mode). Extracted so
// the row can be memoized — a tap only re-renders the toggled row, not the whole FlatList.
//
// Layout-bearing button: built with a static-style <Pressable> per
// conv-prefer-static-pressable-for-layout-bearing-buttons. Press's cssInterop path drops
// `flex-row` on Android release at this scale and the row collapses to a column.
//
// Visual feedback: when `active` flips, the background tint, label colour, and trailing
// check fade in via Reanimated's `withTiming`. The transition is short (180 ms) so it never
// adds perceptible latency on top of an already-fast (<5 ms) optimistic update, but it
// turns a hard "snap" into something a user can read as cause-and-effect.

import { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useDerivedValue,
  withTiming,
  Easing,
} from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Palette, withAlpha } from '@/constants/theme';

// Inactive tint = transparent → animated to the brand tint when active flips.
const ACTIVE_BG = withAlpha(Palette.brand, 0.12);
const INACTIVE_BG = withAlpha(Palette.brand, 0);

export interface ShelfRowProps {
  title: string;
  /** Number of books currently in this shelf — shown as a small badge on the right. */
  count: number;
  active: boolean;
  onPress: () => void;
  /** When true, also render a green check mark at the very end of the row. Used by the picker
   *  to make multi-mode selection state extra obvious; the settings sub-page leaves it off. */
  showCheck?: boolean;
  /** Optional accessibility role override. Default is "button"; the picker passes "checkbox" so
   *  TalkBack announces the toggle state. */
  accessibilityRole?: 'button' | 'checkbox';
}

function ShelfRowImpl({
  title,
  count,
  active,
  onPress,
  showCheck,
  accessibilityRole = 'button',
}: ShelfRowProps) {
  // Drive every animated value from one shared progress (0 → 1 = inactive → active) so the
  // background, the check mark opacity, and the row scale all move in lockstep.
  const progress = useDerivedValue(
    () => withTiming(active ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) }),
    [active],
  );

  const containerStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(progress.value, [0, 1], [INACTIVE_BG, ACTIVE_BG]),
    transform: [
      // Tiny scale "pulse" toward the active state — < 1.5 % so the row never bumps its
      // neighbours, just gives the eye something to track on tap.
      { scale: 1 + progress.value * 0.012 },
    ],
  }));

  const trailingCheckStyle = useAnimatedStyle(() => ({
    opacity: progress.value,
    transform: [{ scale: 0.85 + progress.value * 0.15 }],
  }));

  return (
    <Animated.View style={[styles.row, containerStyle]}>
      <Pressable
        onPress={onPress}
        accessibilityRole={accessibilityRole}
        accessibilityState={accessibilityRole === 'checkbox' ? { checked: active } : undefined}
        accessibilityLabel={title}
        style={styles.press}>
        <Icon
          name={active && accessibilityRole === 'checkbox' ? 'check' : 'bookmark'}
          size={18}
          color={active ? Palette.brand : Palette.neutral}
        />
        <Text
          numberOfLines={1}
          className={
            'flex-1 text-[15px] ' +
            (active ? 'font-semibold text-brand dark:text-brand-100' : 'text-ink dark:text-ink-dark')
          }>
          {title}
        </Text>
        <View className="rounded-full bg-neutral-100 px-2 py-0.5 dark:bg-neutral-800">
          <Text className="text-[11px] tabular-nums text-neutral-500 dark:text-neutral-400">{count}</Text>
        </View>
        {showCheck ? (
          <Animated.View style={trailingCheckStyle}>
            <Icon name="check" size={14} color={Palette.brand} />
          </Animated.View>
        ) : null}
      </Pressable>
    </Animated.View>
  );
}

const styles = {
  row: {
    marginBottom: 4,
    borderRadius: 12,
  },
  press: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
};

// Memoize so a single-row toggle doesn't re-render the whole FlatList. onPress is captured
// per-row from the parent (closure over the row's id), so the default shallow-prop compare is
// enough — callers are expected to keep onPress stable across renders for a given row id.
export const ShelfRow = memo(ShelfRowImpl);
