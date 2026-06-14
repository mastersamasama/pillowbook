// Bottom-sheet shelf picker. Two modes via a discriminated `mode` prop:
//
//  - single (default) — used as the Library shelf filter. Includes an "All shelves"
//    pseudo-row at the top, auto-closes on pick.
//  - multi              — used by BookScreen's editor for picking a book's shelves.
//    No "All" row, no auto-close; each row toggles independently. Footer Done button.
//
// Scales to 100+ shelves because the body is a virtualized FlatList with a case-insensitive
// substring search input; keyboard returnKeyType='search' commits the first match in single mode.

import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { FlatList, Pressable, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, SlideInDown, SlideOutDown } from 'react-native-reanimated';

import { Icon } from '@/components/ui/Icon';
import { Press } from '@/components/ui/Press';
import { ShelfRow } from '@/components/ui/ShelfRow';
import { Palette } from '@/constants/theme';
import { useBookshelves, useDatabase } from '@/db/hooks';

type SingleProps = {
  mode?: 'single';
  selected: string | null;
  onSelect: (id: string | null) => void;
  onClose: () => void;
};

type MultiProps = {
  mode: 'multi';
  selected: string[];
  onToggle: (id: string) => void;
  onClose: () => void;
};

type Props = SingleProps | MultiProps;

export function ShelfPicker(props: Props) {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const shelves = useBookshelves();
  const db = useDatabase();
  const [query, setQuery] = useState('');
  const isMulti = props.mode === 'multi';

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

  const isActive = (id: string) =>
    isMulti ? (props as MultiProps).selected.includes(id) : (props as SingleProps).selected === id;

  const onRowPress = (id: string) => {
    if (isMulti) (props as MultiProps).onToggle(id);
    else {
      (props as SingleProps).onSelect(id);
      props.onClose();
    }
  };

  return (
    <View className="absolute inset-0">
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} className="absolute inset-0">
        <Pressable onPress={props.onClose} accessibilityLabel={t('common.close')} className="h-full w-full bg-black/40" />
      </Animated.View>
      <Animated.View
        // Plain duration — no spring, no oscillation. Slides up over 220ms then stops.
        entering={SlideInDown.duration(220)}
        exiting={SlideOutDown.duration(180)}
        style={{ paddingBottom: insets.bottom + 12, maxHeight: '75%' }}
        className="absolute inset-x-0 bottom-0 rounded-t-3xl bg-surface dark:bg-surface-dark">
        <View className="flex-row items-center justify-between px-4 pt-4">
          <Text className="font-serif text-lg font-bold text-ink dark:text-ink-dark">
            {isMulti ? t('editor.pickShelves') : t('library.pickShelf')}
          </Text>
          <Press
            onPress={props.onClose}
            pressScale={0.88}
            accessibilityRole="button"
            accessibilityLabel={isMulti ? t('common.done') : t('common.close')}
            className={isMulti ? 'rounded-full bg-brand px-3 py-1' : 'h-9 w-9 items-center justify-center rounded-full'}>
            {isMulti ? (
              <Text className="text-sm font-semibold text-white">{t('common.done')}</Text>
            ) : (
              <Icon name="clear" size={20} color={Palette.neutral} />
            )}
          </Press>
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
            onSubmitEditing={() => !isMulti && filtered[0] && onRowPress(filtered[0].id)}
          />
          {query ? (
            <Press onPress={() => setQuery('')} pressScale={0.85} className="h-7 w-7 items-center justify-center rounded-full">
              <Icon name="clear" size={14} color={Palette.neutral} />
            </Press>
          ) : null}
        </View>

        <FlatList
          data={filtered}
          keyExtractor={(s) => s.id}
          contentContainerStyle={{ paddingHorizontal: 12, paddingTop: 8, paddingBottom: 16 }}
          ListHeaderComponent={
            !isMulti && !query ? (
              <ShelfRow
                title={t('library.groupAll')}
                count={db.books.length}
                active={(props as SingleProps).selected === null}
                showCheck
                onPress={() => {
                  (props as SingleProps).onSelect(null);
                  props.onClose();
                }}
              />
            ) : null
          }
          ListEmptyComponent={
            <View className="px-4 py-12 items-center">
              <Icon name="bookmark" size={36} color={Palette.gold} />
              <Text className="mt-3 text-sm text-ink-soft dark:text-neutral-400">
                {t('library.noShelfMatch')}
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <ShelfRow
              title={item.name}
              count={counts.get(item.id) ?? 0}
              active={isActive(item.id)}
              showCheck
              accessibilityRole={isMulti ? 'checkbox' : 'button'}
              onPress={() => onRowPress(item.id)}
            />
          )}
        />
      </Animated.View>
    </View>
  );
}
