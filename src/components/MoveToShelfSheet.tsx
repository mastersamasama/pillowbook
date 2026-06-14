// Batch "move to shelf" bottom sheet for the Library multi-select. The user picks one or more
// TARGET shelves; applying REPLACES every selected book's shelf membership with exactly that set
// (move semantics — see moveBooksToShelves). The ⚠ banner is the safety net since there is no undo.
//
// Screen-root absolute overlay (NOT a Modal): RN 0.85 Android floats transparent Modal sheets above
// the nav bar (pit-2026-06-rn085-modal-android-bottom-sheet-floating). Reuses the ShelfPicker sheet
// chrome + ShelfRow rows. Animated.View carries STATIC styles only (pit-nativewind-reanimated-classname-strip).

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Press } from '@/components/ui/Press';
import { ShelfRow } from '@/components/ui/ShelfRow';
import { Palette, withAlpha } from '@/constants/theme';
import { useBookshelves, useDatabase } from '@/db/hooks';
import { addBookshelf } from '@/db/store';

interface Props {
  /** Number of selected books — drives the title and toast count. */
  count: number;
  /** Apply the move: replace the selected books' shelves with exactly these ids. */
  onApply: (shelfIds: string[]) => void;
  onClose: () => void;
}

export function MoveToShelfSheet({ count, onApply, onClose }: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const shelves = useBookshelves();
  const db = useDatabase();
  const [query, setQuery] = useState('');
  const [newShelf, setNewShelf] = useState('');
  // Target shelves the books will be MOVED to (replace). Starts empty — nothing is preselected
  // because a move is a deliberate destination choice, not an edit of existing membership.
  const [targetIds, setTargetIds] = useState<Set<string>>(new Set());

  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const b of db.books) for (const id of b.bookshelfIds) m.set(id, (m.get(id) ?? 0) + 1);
    return m;
  }, [db.books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return shelves;
    return shelves.filter((s) => s.name.toLowerCase().includes(q));
  }, [shelves, query]);

  const toggle = (id: string) =>
    setTargetIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const addAndSelect = () => {
    const name = newShelf.trim();
    if (!name) return;
    const shelf = addBookshelf(name);
    setTargetIds((prev) => new Set(prev).add(shelf.id));
    setNewShelf('');
    setQuery('');
  };

  const canApply = targetIds.size > 0;
  const applyLabel = targetIds.size > 1 ? t('library.moveApplyCount', { count: targetIds.size }) : t('library.moveApply');

  return (
    <View className="absolute inset-0">
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} className="absolute inset-0">
        <Pressable onPress={onClose} accessibilityLabel={t('common.close')} className="h-full w-full bg-black/40" />
      </Animated.View>
      <Animated.View
        // Plain duration — no spring. Matches ShelfPicker so sheets feel identical app-wide.
        entering={SlideInDown.duration(220)}
        exiting={SlideOutDown.duration(180)}
        style={{ paddingBottom: insets.bottom + 12, maxHeight: '80%' }}
        className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface dark:bg-surface-dark">
        <View className="flex-row items-center justify-between px-4 pt-4">
          <Text className="font-serif text-lg font-bold text-ink dark:text-ink-dark">
            {t('library.moveSelectedTitle', { count })}
          </Text>
          <Press
            onPress={onClose}
            pressScale={0.88}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            className="h-9 w-9 items-center justify-center rounded-full">
            <Icon name="clear" size={20} color={Palette.neutral} />
          </Press>
        </View>

        {/* Safety net (no undo): make the destructive part of "move" explicit. */}
        <View
          style={{ backgroundColor: withAlpha(Palette.gold, 0.14) }}
          className="mx-4 mt-3 flex-row items-center gap-2 rounded-xl px-3 py-2">
          <Icon name="info" size={15} color={Palette.goldDeep} />
          <Text className="flex-1 text-xs text-ink-soft dark:text-neutral-300">{t('library.moveWarning')}</Text>
        </View>

        <View className="mx-4 mt-3 flex-row items-center gap-2 rounded-xl border border-black/5 bg-paper px-3 dark:border-white/5 dark:bg-paper-dark">
          <Icon name="search" size={16} color={Palette.neutral} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('library.shelfSearchPlaceholder')}
            placeholderTextColor={Palette.neutral}
            className="flex-1 py-2.5 text-sm text-ink dark:text-ink-dark"
            autoCorrect={false}
            returnKeyType="search"
          />
          {query ? (
            <Press onPress={() => setQuery('')} pressScale={0.85} className="h-7 w-7 items-center justify-center rounded-full">
              <Icon name="clear" size={14} color={Palette.neutral} />
            </Press>
          ) : null}
        </View>

        {/* Inline create — move into a brand-new shelf without leaving the sheet. */}
        <View className="mx-4 mt-2 flex-row items-center gap-2 rounded-xl border border-black/5 px-3 dark:border-white/5">
          <Icon name="add" size={16} color={Palette.brand} />
          <TextInput
            value={newShelf}
            onChangeText={setNewShelf}
            placeholder={t('library.createShelfRow')}
            placeholderTextColor={Palette.neutral}
            className="flex-1 py-2.5 text-sm text-ink dark:text-ink-dark"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={addAndSelect}
          />
          {newShelf.trim() ? (
            <Press onPress={addAndSelect} pressScale={0.9} accessibilityLabel={t('common.add')} className="rounded-full bg-brand px-3 py-1">
              <Text className="text-xs font-semibold text-white">{t('common.add')}</Text>
            </Press>
          ) : null}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(s) => s.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 }}
          ListEmptyComponent={
            <View className="items-center px-4 py-12">
              <Icon name="bookmark" size={36} color={Palette.gold} />
              <Text className="mt-3 text-sm text-ink-soft dark:text-neutral-400">{t('library.noShelfMatch')}</Text>
            </View>
          }
          renderItem={({ item }) => (
            <ShelfRow
              title={item.name}
              count={counts.get(item.id) ?? 0}
              active={targetIds.has(item.id)}
              showCheck
              accessibilityRole="checkbox"
              onPress={() => toggle(item.id)}
            />
          )}
        />

        <View className="px-4 pt-2">
          <Pressable
            onPress={() => canApply && onApply([...targetIds])}
            disabled={!canApply}
            accessibilityRole="button"
            accessibilityState={{ disabled: !canApply }}
            accessibilityLabel={applyLabel}
            style={{ opacity: canApply ? 1 : 0.4 }}
            className="items-center justify-center rounded-2xl bg-brand py-3 active:opacity-80">
            <Text className="text-sm font-semibold text-white">{applyLabel}</Text>
          </Pressable>
        </View>
      </Animated.View>
    </View>
  );
}
