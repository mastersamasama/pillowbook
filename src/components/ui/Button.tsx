import { ActivityIndicator, Pressable, type PressableProps, Text } from 'react-native';

import { Icon, type IconName } from '@/components/ui/Icon';
import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md';

interface Props extends PressableProps {
  title: string;
  variant?: Variant;
  size?: Size;
  loading?: boolean;
  icon?: IconName;
  className?: string;
}

const base = 'flex-row items-center justify-center gap-2 rounded-xl active:opacity-80';
const variants: Record<Variant, string> = {
  primary: 'bg-brand',
  secondary: 'bg-neutral-200 dark:bg-neutral-700',
  ghost: 'bg-transparent',
  danger: 'bg-red-600',
};
const sizes: Record<Size, string> = {
  sm: 'px-3 py-2',
  md: 'px-4 py-3',
};
const textVariants: Record<Variant, string> = {
  primary: 'text-white',
  secondary: 'text-neutral-900 dark:text-white',
  ghost: 'text-brand dark:text-brand-100',
  danger: 'text-white',
};
// Icon tint per variant. `undefined` lets <Icon> fall back to theme ink (flips for dark mode),
// which matches the secondary text color.
const iconColor: Record<Variant, string | undefined> = {
  primary: Palette.white,
  secondary: undefined,
  ghost: Palette.brand,
  danger: Palette.white,
};

export function Button({
  title,
  variant = 'primary',
  size = 'md',
  loading,
  icon,
  disabled,
  className,
  ...rest
}: Props) {
  return (
    <Pressable
      disabled={disabled || loading}
      className={cn(base, variants[variant], sizes[size], (disabled || loading) && 'opacity-50', className)}
      {...rest}>
      {loading ? (
        <ActivityIndicator color={variant === 'primary' || variant === 'danger' ? Palette.white : Palette.brand} />
      ) : (
        <>
          {icon ? <Icon name={icon} size={18} color={iconColor[variant]} /> : null}
          <Text className={cn('text-base font-semibold', textVariants[variant])}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}
