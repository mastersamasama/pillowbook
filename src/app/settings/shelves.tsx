// Shelves management subpage: CRUD + drag-to-reorder via react-native-sortables.
// Sticky header has the "new shelf" input + add button; below is a Sortable.Grid columns=1
// (vertical list) where each row exposes a long-press drag handle that triggers live reorder.
// The grid handles all gesture/animation work; we only persist the new order on drag-end.

import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text, TextInput, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Sortable, {
  type SortableGridDragEndParams,
  type SortableGridRenderItem,
} from 'react-native-sortables';

import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Press } from '@/components/ui/Press';
import { Palette } from '@/constants/theme';
import { useDatabase } from '@/db/hooks';
import { addBookshelf, deleteBookshelf, reorderBookshelves, updateBookshelf } from '@/db/store';
import { type Bookshelf } from '@/db/types';

export default function ShelvesScreen() {
  const { t } = useTranslation();
  const db = useDatabase();
  const insets = useSafeAreaInsets();
  const scrollRef = useAnimatedRef<Animated.ScrollView>();
  const [name, setName] = useState('');
  const [confirmId, setConfirmId] = useState<string | null>(null);

  // count books per shelf — cheap re-derive each render
  const counts = new Map<string, number>();
  for (const b of db.books) for (const id of b.bookshelfIds) counts.set(id, (counts.get(id) ?? 0) + 1);

  const handleDragEnd = useCallback((params: SortableGridDragEndParams<Bookshelf>) => {
    if (params.fromIndex !== params.toIndex) {
      reorderBookshelves(params.fromIndex, params.toIndex);
    }
  }, []);

  const renderItem = useCallback<SortableGridRenderItem<Bookshelf>>(
    ({ item }) => (
      <ShelfRow
        shelf={item}
        count={counts.get(item.id) ?? 0}
        confirmDelete={confirmId === item.id}
        onRename={(v) => updateBookshelf(item.id, v)}
        onDelete={() => {
          if (confirmId === item.id) {
            deleteBookshelf(item.id);
            setConfirmId(null);
          } else {
            setConfirmId(item.id);
          }
        }}
      />
    ),
    [counts, confirmId],
  );

  return (
    <Animated.ScrollView
      ref={scrollRef}
      className="flex-1 bg-paper dark:bg-paper-dark"
      contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 48 }}>
      {/* Header: add input + button + hint */}
      <View className="gap-2 rounded-2xl border border-black/5 bg-surface p-3 dark:border-white/5 dark:bg-surface-dark">
        <View className="flex-row items-end gap-2">
          <Field
            label={t('shelves.newShelf')}
            value={name}
            onChangeText={setName}
            placeholder={t('shelves.placeholder')}
            className="flex-1"
          />
          <Button
            title={t('shelves.add')}
            onPress={() => {
              if (name.trim()) {
                addBookshelf(name);
                setName('');
              }
            }}
          />
        </View>
        <Text className="text-xs text-neutral-400">{t('shelves.dragHint')}</Text>
      </View>

      {db.bookshelves.length === 0 ? (
        <View className="mt-6 items-center px-4">
          <Icon name="bookmark" size={36} color={Palette.gold} />
          <Text className="mt-3 text-center font-serif text-base text-ink dark:text-ink-dark">
            {t('shelves.none')}
          </Text>
          <Text className="mt-1 text-center text-xs text-ink-soft dark:text-neutral-400">
            {t('shelves.emptyCta')}
          </Text>
        </View>
      ) : (
        <Sortable.Grid
          data={db.bookshelves}
          columns={1}
          rowGap={8}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          onDragEnd={handleDragEnd}
          scrollableRef={scrollRef}
          overDrag="none"
          activeItemScale={1.03}
          activeItemShadowOpacity={0.18}
          inactiveItemOpacity={0.85}
          hapticsEnabled={false}
        />
      )}

      {confirmId ? (
        <Text className="text-center text-xs text-red-500">{t('shelves.deleteConfirm')}</Text>
      ) : null}
    </Animated.ScrollView>
  );
}

interface RowProps {
  shelf: Bookshelf;
  count: number;
  confirmDelete: boolean;
  onRename: (value: string) => void;
  onDelete: () => void;
}

function ShelfRow({ shelf, count, confirmDelete, onRename, onDelete }: RowProps) {
  const { t } = useTranslation();
  return (
    <View className="flex-row items-center gap-2 rounded-2xl border border-black/5 bg-surface p-3 dark:border-white/5 dark:bg-surface-dark">
      <Icon name="dragHandle" size={18} color={Palette.neutral} />
      <Icon name="bookmark" size={18} color={Palette.brand} />
      <TextInput
        defaultValue={shelf.name}
        onEndEditing={(e) => onRename(e.nativeEvent.text)}
        className="flex-1 text-base font-medium text-neutral-900 dark:text-white"
        placeholderTextColor={Palette.neutral}
      />
      <Text className="text-sm tabular-nums text-neutral-400">{count}</Text>
      <Press
        onPress={onDelete}
        pressScale={0.85}
        accessibilityRole="button"
        accessibilityLabel={t('common.delete')}
        className="h-8 w-8 items-center justify-center rounded-full">
        <Icon
          name={confirmDelete ? 'check' : 'delete'}
          size={18}
          color={confirmDelete ? Palette.danger : Palette.neutral}
        />
      </Press>
    </View>
  );
}
