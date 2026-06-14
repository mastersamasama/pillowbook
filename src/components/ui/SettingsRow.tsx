// Standard list row for Settings-style screens: leading icon, title, optional hint,
// trailing accessory (chevron by default, or any node — e.g. a Switch). Replaces the
// `rounded-2xl border ... p-4` Pressable that was copy-pasted per row in settings/index.tsx.
//
// Layout-bearing row: flex-row comes from a STATIC style object on a plain Pressable
// (conv-prefer-static-pressable-for-layout-bearing-buttons) — className-driven flex-row
// on pressables has dropped on Android release builds in this app before.

import { type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Palette } from '@/constants/theme';

interface Props {
  icon: IconName;
  /** Icon stroke color — defaults to brand green. */
  iconColor?: string;
  title: string;
  /** Optional second line under the title. */
  hint?: string;
  /** Title color override (e.g. danger red for destructive rows). */
  titleClassName?: string;
  onPress?: () => void;
  disabled?: boolean;
  /** Trailing widget. 'chevron' (default when onPress is set) | 'none' | custom node. */
  accessory?: 'chevron' | 'none' | ReactNode;
  accessibilityLabel?: string;
}

const rowStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 12,
  borderRadius: 16,
  borderWidth: 1,
  padding: 16,
};

export function SettingsRow({
  icon,
  iconColor = Palette.brand,
  title,
  hint,
  titleClassName = 'font-medium text-neutral-800 dark:text-neutral-100',
  onPress,
  disabled,
  accessory,
  accessibilityLabel,
}: Props) {
  const trailing = accessory ?? (onPress ? 'chevron' : 'none');
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || !onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      accessibilityLabel={accessibilityLabel ?? title}
      className="border-black/5 bg-surface active:opacity-70 dark:border-white/5 dark:bg-surface-dark"
      style={[rowStyle, disabled ? { opacity: 0.6 } : null]}>
      <Icon name={icon} size={20} color={iconColor} />
      <View style={{ flex: 1 }}>
        <Text className={titleClassName}>{title}</Text>
        {hint ? <Text className="text-xs text-neutral-500 dark:text-neutral-400">{hint}</Text> : null}
      </View>
      {trailing === 'chevron' ? (
        <Icon name="chevronRight" size={18} color={Palette.neutral} />
      ) : trailing === 'none' ? null : (
        trailing
      )}
    </Pressable>
  );
}
