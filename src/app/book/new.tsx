import { useLocalSearchParams } from 'expo-router';

import { BookScreen, type Prefill } from '@/components/BookScreen';

export default function NewBookScreen() {
  const { data } = useLocalSearchParams<{ data?: string }>();
  let prefill: Prefill | undefined;
  if (data) {
    try {
      prefill = JSON.parse(data) as Prefill;
    } catch {
      prefill = undefined;
    }
  }
  return <BookScreen prefill={prefill} />;
}
