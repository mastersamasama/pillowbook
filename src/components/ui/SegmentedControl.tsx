// Inline single-select for 2-4 mutually-exclusive options (theme, language, sort order…).
// One capsule, equal-width segments, brand fill on the active segment. Replaces the rows
// of free-floating Chips that read as independent toggles rather than one choice.
//
// Static styles throughout (StyleSheet objects, no className on the pressables) — same
// Android-release lesson as Chip.tsx: className/function styles on pressables silently
// dropped their colors. Dark mode via nativewind useColorScheme.

import { useColorScheme } from 'nativewind';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Palette } from '@/constants/theme';

export interface SegmentOption<K extends string> {
  key: K;
  label: string;
}

interface Props<K extends string> {
  options: readonly SegmentOption<K>[];
  value: K;
  onChange: (key: K) => void;
  accessibilityLabel?: string;
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    borderRadius: 999,
    borderWidth: 1,
    padding: 3,
    gap: 2,
  },
  trackLight: { backgroundColor: Palette.neutral100, borderColor: Palette.neutral300 },
  trackDark: { backgroundColor: Palette.neutral800, borderColor: Palette.neutral600 },
  segment: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 6,
  },
  segmentActive: { backgroundColor: Palette.brand },
  text: { fontSize: 13, fontWeight: '500' },
  textLight: { color: Palette.neutral700 },
  textDark: { color: Palette.neutral200 },
  textActive: { color: Palette.white, fontWeight: '600' },
});

export function SegmentedControl<K extends string>({ options, value, onChange, accessibilityLabel }: Props<K>) {
  const isDark = useColorScheme().colorScheme === 'dark';
  return (
    <View
      accessibilityRole="radiogroup"
      accessibilityLabel={accessibilityLabel}
      style={[styles.track, isDark ? styles.trackDark : styles.trackLight]}>
      {options.map((opt) => {
        const active = opt.key === value;
        return (
          <Pressable
            key={opt.key}
            onPress={() => onChange(opt.key)}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={opt.label}
            // STATIC array style only — function style ({pressed}) => [...] silently drops
            // colors on Android release (pit-rn-pressable-function-style-silently-drops).
            // No pressed feedback is the accepted trade-off, same as Chip.
            style={[styles.segment, active ? styles.segmentActive : null]}>
            <Text
              numberOfLines={1}
              style={[styles.text, isDark ? styles.textDark : styles.textLight, active ? styles.textActive : null]}>
              {opt.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}
