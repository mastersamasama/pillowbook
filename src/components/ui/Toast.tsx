// Global toast host — mount once near the app root. Reads the toast module-store and
// animates in/out with Reanimated (works on web + native). Supports one optional action
// (e.g. Undo); pressing it runs onAction then dismisses.

import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { Pressable, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { hideToast, useToast } from '@/lib/toast';

export function ToastHost() {
  const toast = useToast();
  const insets = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View
      pointerEvents="box-none"
      style={{ position: 'absolute', left: 0, right: 0, bottom: insets.bottom + 24 }}
      className="items-center px-4">
      <Animated.View
        key={toast.id}
        entering={FadeInDown.duration(220)}
        exiting={FadeOutDown.duration(180)}
        style={{ maxWidth: 520 }}
        className="w-full flex-row items-center gap-3 rounded-2xl bg-ink/95 px-4 py-3 shadow-lg dark:bg-surface-dark">
        <Text numberOfLines={2} className="flex-1 text-sm font-medium text-white">
          {toast.message}
        </Text>
        {toast.actionLabel ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={toast.actionLabel}
            onPress={() => {
              toast.onAction?.();
              hideToast();
            }}
            className="active:opacity-60">
            <Text className="text-sm font-bold uppercase tracking-wide text-gold">{toast.actionLabel}</Text>
          </Pressable>
        ) : null}
      </Animated.View>
    </View>
  );
}
