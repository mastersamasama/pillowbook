import { View, type ViewProps } from 'react-native';

import { cn } from '@/lib/cn';

export function Card({ className, ...rest }: ViewProps & { className?: string }) {
  return (
    <View
      className={cn(
        'rounded-2xl border border-black/5 bg-surface p-4 dark:border-white/5 dark:bg-surface-dark',
        className,
      )}
      {...rest}
    />
  );
}
