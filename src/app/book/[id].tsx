import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Text, View } from 'react-native';

import { BookScreen } from '@/components/BookScreen';
import { useDatabase } from '@/db/hooks';

export default function BookDetailScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useDatabase();
  const book = db.books.find((b) => b.id === id);

  if (!book) {
    return (
      <View className="flex-1 items-center justify-center bg-paper dark:bg-paper-dark">
        <Text className="text-neutral-500">{t('book.notFound')}</Text>
      </View>
    );
  }

  // Plain container — the horizontal swipe-to-neighbor gesture was removed: it conflicted with
  // vertical scrolling on long pages and made "next book" unpredictable when the sort changed.
  return (
    <View className="flex-1">
      <BookScreen book={book} />
    </View>
  );
}
