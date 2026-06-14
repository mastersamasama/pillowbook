// Uppercase section heading used to break Settings (and future form screens) into groups.
// Replaces the `text-sm font-bold uppercase text-neutral-400` string that was inlined a
// dozen times — one place to retune the heading style for the whole app.

import { Text } from 'react-native';

export function SectionLabel({ children }: { children: string }) {
  return <Text className="text-sm font-bold uppercase text-neutral-400">{children}</Text>;
}
