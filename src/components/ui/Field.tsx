import { Text, TextInput, type TextInputProps, View } from 'react-native';

import { Palette } from '@/constants/theme';
import { cn } from '@/lib/cn';

interface Props extends TextInputProps {
  label?: string;
  className?: string;
  /**
   * When truthy: red border + an error message rendered below the input + the message
   * appended to `accessibilityLabel` so screen readers announce it. Falsy → identical
   * to the original Field rendering (no visual or a11y change).
   */
  error?: string | null;
}

export function Field({ label, className, error, accessibilityLabel, ...rest }: Props) {
  const hasError = Boolean(error);
  const a11yLabel =
    hasError && accessibilityLabel ? `${accessibilityLabel}, ${error}` : accessibilityLabel;
  return (
    <View className={cn('gap-1.5', className)}>
      {label ? (
        <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{label}</Text>
      ) : null}
      <TextInput
        placeholderTextColor={Palette.neutral}
        accessibilityLabel={a11yLabel}
        className={cn(
          'rounded-xl border bg-surface px-3 py-2.5 text-base text-neutral-900 dark:bg-neutral-800 dark:text-white',
          hasError
            ? 'border-red-500 dark:border-red-400'
            : 'border-neutral-200 dark:border-neutral-700',
        )}
        {...rest}
      />
      {hasError ? (
        <Text className="text-xs text-red-500 dark:text-red-400">{error}</Text>
      ) : null}
    </View>
  );
}
