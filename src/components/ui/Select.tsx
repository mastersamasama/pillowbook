// Single-select dropdown for option sets too large for a SegmentedControl (5+ choices).
// Split in two pieces, same architecture as ShelfPicker:
//   - <Select>       — the trigger row, renders inline (inside ScrollViews etc.)
//   - <SelectSheet>  — the bottom-sheet option list, MUST be mounted at screen root by the host
//
// Why not RN Modal (previous design): on Android the Modal's dialog window refuses to extend
// under the system navigation bar — even with statusBarTranslucent + navigationBarTranslucent
// the window stayed ~24dp short AND React added the inset again inside, so the sheet "floated"
// above the screen bottom with a visible gap. The app's main window IS edge-to-edge, so a
// root-level absolute overlay anchors to the true bottom; the only cost is that the host
// screen owns the open state.
//
// All layout-bearing pressables are static-style (conv-prefer-static-pressable);
// no className on Animated.View beyond the cssInterop-registered cases
// (pit-nativewind-reanimated-classname-strip).

import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';
import { Palette, withAlpha } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';

export interface SelectOption<K extends string> {
  key: K;
  label: string;
}

const styles = StyleSheet.create({
  trigger: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  triggerLight: { backgroundColor: Palette.neutral100, borderColor: Palette.neutral300 },
  triggerDark: { backgroundColor: Palette.neutral800, borderColor: Palette.neutral600 },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  optionActive: { backgroundColor: withAlpha(Palette.brand, 0.12) },
});

interface TriggerProps<K extends string> {
  options: readonly SelectOption<K>[];
  value: K;
  /** Open the host-mounted SelectSheet. */
  onOpen: () => void;
  accessibilityLabel: string;
}

export function Select<K extends string>({ options, value, onOpen, accessibilityLabel }: TriggerProps<K>) {
  const { dark, ink } = useThemeColors();
  const current = options.find((o) => o.key === value);
  return (
    <Pressable
      onPress={onOpen}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={[styles.trigger, dark ? styles.triggerDark : styles.triggerLight]}>
      <Text style={{ flex: 1, fontSize: 14, fontWeight: '500', color: ink }} numberOfLines={1}>
        {current?.label ?? ''}
      </Text>
      <Icon name="chevronDown" size={16} color={Palette.neutral} />
    </Pressable>
  );
}

interface SheetProps<K extends string> {
  /** Sheet header title (e.g. "Default grouping"). */
  title: string;
  options: readonly SelectOption<K>[];
  value: K;
  onChange: (key: K) => void;
  onClose: () => void;
}

export function SelectSheet<K extends string>({ title, options, value, onChange, onClose }: SheetProps<K>) {
  const insets = useSafeAreaInsets();
  const { dark, ink } = useThemeColors();
  return (
    <View className="absolute inset-0">
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} className="absolute inset-0">
        <Pressable onPress={onClose} accessibilityLabel={title} className="h-full w-full bg-black/40" />
      </Animated.View>
      <Animated.View
        entering={SlideInDown.duration(220)}
        exiting={SlideOutDown.duration(180)}
        style={{
          paddingBottom: insets.bottom + 12,
          maxHeight: '70%',
          backgroundColor: dark ? Palette.surfaceDark : Palette.surface,
        }}
        className="absolute inset-x-0 bottom-0 rounded-t-3xl">
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 16, paddingBottom: 4 }}>
          <Text className="font-serif text-lg font-bold text-ink dark:text-ink-dark">{title}</Text>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            style={{ height: 36, width: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 999 }}>
            <Icon name="clear" size={20} color={Palette.neutral} />
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 4, paddingBottom: 8 }}>
          {options.map((opt) => {
            const active = opt.key === value;
            return (
              <Pressable
                key={opt.key}
                onPress={() => {
                  onChange(opt.key);
                  onClose();
                }}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                accessibilityLabel={opt.label}
                style={[styles.option, active ? styles.optionActive : null]}>
                <Text
                  style={{ flex: 1, fontSize: 15, color: ink, fontWeight: active ? '600' : '400' }}
                  numberOfLines={1}>
                  {opt.label}
                </Text>
                {active ? <Icon name="check" size={18} color={Palette.brand} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </Animated.View>
    </View>
  );
}
