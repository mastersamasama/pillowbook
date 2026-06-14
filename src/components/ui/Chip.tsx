// Chip — pill-shaped toggle.
//
// Implementation history:
//   - Originally wrapped Press in an Animated.View so the active state could
//     scale-bounce. That extra layer broke flex-row flex-wrap on Android
//     (chips stacked one-per-row) and produced a "wave of bounces" when many
//     already-active chips mounted together.
//   - Second attempt swapped to <Press> with `bg-brand` className. On real
//     device release builds (iqoo 11, iqoo 15) the brand-colour pill background
//     never rendered — the className->style path through cssInterop on top of
//     AnimatedPressable was apparently losing the active styles.
//   - Third attempt: plain `Pressable` with FUNCTION style
//     `style={({pressed}) => [...]}`. Test on iqoo 11 release build proved the
//     function form ALSO never applied colours — styles flagged as inactive
//     even though the bundle clearly contained them. (Confirmed by swapping
//     activePill to bright red and still seeing zero red.)
//   - Current: plain `Pressable` with STATIC array style `style={[...]}`. This
//     is the only form that survived to render on Android release builds.
//     Dark mode handled via NativeWind's `useColorScheme()`. No
//     pressed-feedback opacity dip — the trade-off for a layout/colour that
//     actually shows up.

import { useColorScheme } from 'nativewind';
import { Pressable, type PressableProps, StyleSheet, Text } from 'react-native';

import { Palette } from '@/constants/theme';

interface Props {
  label: string;
  active?: boolean;
  onPress?: PressableProps['onPress'];
}

const styles = StyleSheet.create({
  base: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  inactiveLight: { backgroundColor: Palette.neutral100, borderColor: Palette.neutral300 },
  inactiveDark: { backgroundColor: Palette.neutral800, borderColor: Palette.neutral600 },
  activePill: { backgroundColor: Palette.brand, borderColor: Palette.brand },
  textBase: { fontSize: 14, fontWeight: '500' },
  textInactiveLight: { color: Palette.neutral700 },
  textInactiveDark: { color: Palette.neutral200 },
  textActive: { color: Palette.white },
});

export function Chip({ label, active, onPress }: Props) {
  const { colorScheme } = useColorScheme();
  const isDark = colorScheme === 'dark';
  const inactiveBg = isDark ? styles.inactiveDark : styles.inactiveLight;
  const inactiveText = isDark ? styles.textInactiveDark : styles.textInactiveLight;

  return (
    <Pressable
      onPress={onPress}
      style={[styles.base, active ? styles.activePill : inactiveBg]}>
      <Text style={[styles.textBase, active ? styles.textActive : inactiveText]}>
        {label}
      </Text>
    </Pressable>
  );
}
