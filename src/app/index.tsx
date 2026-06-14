import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, BackHandler, Pressable, SectionList, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';

import { BookListItem } from '@/components/BookListItem';
import { MoveToShelfSheet } from '@/components/MoveToShelfSheet';
import { ShelfPicker } from '@/components/ShelfPicker';
import { ChevronToggle } from '@/components/ui/ChevronToggle';
import { Icon } from '@/components/ui/Icon';
import { Press } from '@/components/ui/Press';
import { Palette, withAlpha } from '@/constants/theme';
import {
  useCardFields,
  useCollapsedAuthors,
  useCollapsedSeries,
  useDatabase,
  useDefaultGroup,
  useDefaultSort,
  useLockedShelves,
} from '@/db/hooks';
import { collapseAllGroups, deleteBooks, expandAllGroups, moveBooksToShelves, toggleAuthorCollapsed, toggleSeriesCollapsed } from '@/db/store';
import { useSuggestionPools } from '@/db/suggestions';
import { rangeBetween } from '@/lib/selection';
import { showToast } from '@/lib/toast';
import {
  type Row,
  type Section,
  buildSections,
  filterBooks,
  matchesQuery,
  normalizeForSearch,
  sortBooks,
} from '@/lib/grouping';

interface ClosedHeaderActionsProps {
  searchLabel: string;
  addLabel: string;
  settingsLabel: string;
  onOpenSearch: () => void;
  onAdd: () => void;
  onOpenSettings: () => void;
}
function ClosedHeaderActions({
  searchLabel,
  addLabel,
  settingsLabel,
  onOpenSearch,
  onAdd,
  onOpenSettings,
}: ClosedHeaderActionsProps) {
  // Sort/group are controlled centrally in Settings; the in-header Filter button was removed
  // so there's a single source of truth (no session-vs-persistent confusion).
  return (
    <Animated.View entering={FadeIn.duration(160)} className="flex-row items-center gap-3 pr-2">
      <Press
        onPress={onOpenSearch}
        pressScale={0.88}
        accessibilityRole="button"
        accessibilityLabel={searchLabel}
        className="h-10 w-10 items-center justify-center rounded-xl">
        <Icon name="search" size={20} color={Palette.neutral} />
      </Press>
      <Press
        onPress={onAdd}
        pressScale={0.88}
        accessibilityRole="button"
        accessibilityLabel={addLabel}
        className="h-10 w-10 items-center justify-center rounded-xl">
        <Icon name="add" size={24} color={Palette.brand} />
      </Press>
      <Press
        onPress={onOpenSettings}
        pressScale={0.88}
        accessibilityRole="button"
        accessibilityLabel={settingsLabel}
        className="h-10 w-10 items-center justify-center rounded-xl">
        <Icon name="tabSettings" size={20} color={Palette.neutral} />
      </Press>
    </Animated.View>
  );
}

function SelectionHeaderLeft({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ height: 40, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12, marginLeft: 4 }}>
      <Icon name="close" size={22} color={Palette.neutral} />
    </Pressable>
  );
}

interface SelectionHeaderActionsProps {
  selectAllLabel: string;
  rangeLabel: string;
  moveLabel: string;
  deleteLabel: string;
  allSelected: boolean;
  rangeArmed: boolean;
  onSelectAll: () => void;
  onToggleRange: () => void;
  onMove: () => void;
  onDelete: () => void;
}
function SelectionHeaderActions({ selectAllLabel, rangeLabel, moveLabel, deleteLabel, allSelected, rangeArmed, onSelectAll, onToggleRange, onMove, onDelete }: SelectionHeaderActionsProps) {
  return (
    // Static flex-row style (not className) so the actions stay on one row on Android release —
    // same cssInterop-drops-flex-row guard as the rest of the header. See conv-prefer-static-pressable-*.
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingRight: 4 }}>
      <Pressable
        onPress={onSelectAll}
        accessibilityRole="button"
        accessibilityLabel={selectAllLabel}
        accessibilityState={{ selected: allSelected }}
        style={{ height: 40, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }}>
        <Icon name="check" size={22} color={allSelected ? Palette.brand : Palette.neutral} />
      </Pressable>
      {/* Interval/range select: arm here, then tap a book to select the span from the anchor to it.
          Armed state is brand-tinted so it's clear the next tap behaves differently. */}
      <Pressable
        onPress={onToggleRange}
        accessibilityRole="button"
        accessibilityLabel={rangeLabel}
        accessibilityState={{ selected: rangeArmed }}
        style={{
          height: 40,
          width: 40,
          alignItems: 'center',
          justifyContent: 'center',
          borderRadius: 12,
          backgroundColor: rangeArmed ? withAlpha(Palette.brand, 0.14) : undefined,
        }}>
        <Icon name="range" size={20} color={rangeArmed ? Palette.brand : Palette.neutral} />
      </Pressable>
      {/* Batch move to shelf — opens the MoveToShelfSheet for the current selection. */}
      <Pressable
        onPress={onMove}
        accessibilityRole="button"
        accessibilityLabel={moveLabel}
        style={{ height: 40, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }}>
        <Icon name="shelves" size={20} color={Palette.brand} />
      </Pressable>
      <Pressable
        onPress={onDelete}
        accessibilityRole="button"
        accessibilityLabel={deleteLabel}
        style={{ height: 40, width: 40, alignItems: 'center', justifyContent: 'center', borderRadius: 12 }}>
        <Icon name="delete" size={20} color={Palette.danger} />
      </Pressable>
    </View>
  );
}

export default function LibraryScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();
  const db = useDatabase();
  // Sort/group live in Settings now (single source of truth) — no local override state.
  const sort = useDefaultSort();
  const group = useDefaultGroup();
  const collapsedAuthors = useCollapsedAuthors();
  const collapsedSeries = useCollapsedSeries();
  const lockedShelfIds = useLockedShelves();
  const cardFields = useCardFields();
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  // Library shelf filter is session-local single-select — purely for "show me this shelf's
  // books right now". It does NOT modify the persistent default-shelves setting; the two are
  // distinct (book ↔ shelf is many-to-many, so defaults are a set, but a filter is one shelf
  // at a time). The add flow prefers the active filter over the default set when set.
  const [shelfFilter, setShelfFilter] = useState<string | null>(null);
  const [shelfPickerOpen, setShelfPickerOpen] = useState(false);
  /* istanbul ignore next */
  const closeShelfPicker = () => setShelfPickerOpen(false);

  // Multi-select: long-press a book to enter, tap to toggle. selectionMode is derived (size>0),
  // so deselecting the last book auto-exits — no separate boolean to keep in sync.
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // anchor = last book turned on; the span endpoint for interval select. rangeArmed = the interval
  // button is primed, so the next book tap selects the anchor→target span instead of toggling one.
  const [anchorId, setAnchorId] = useState<string | null>(null);
  const [rangeArmed, setRangeArmed] = useState(false);
  // Batch move-to-shelf sheet for the current selection (replace semantics — see moveBooksToShelves).
  const [moveSheetOpen, setMoveSheetOpen] = useState(false);
  const selectionMode = selectedIds.size > 0;
  const enterSelection = (id: string) => {
    setSelectedIds((prev) => (prev.has(id) ? prev : new Set(prev).add(id)));
    setAnchorId(id);
  };
  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
    setAnchorId(id);
  };
  const clearSelection = () => {
    setSelectedIds(new Set());
    setAnchorId(null);
    setRangeArmed(false);
  };
  const activeShelfName = shelfFilter ? db.bookshelves.find((s) => s.id === shelfFilter)?.name : null;
  /* istanbul ignore next — SearchOverlay (rendered when searchOpen=true) is toggled from the
     navigation headerRight portal, unreachable from the unit-test renderer. E2E covers. */
  const closeSearch = () => {
    setSearchOpen(false);
    setQuery('');
  };

  const sections = useMemo(() => {
    let list = filterBooks(db.books, query, db);
    if (shelfFilter) list = list.filter((b) => b.bookshelfIds.includes(shelfFilter));
    const sorted = sortBooks(list, sort);
    // While a query is active, ignore collapse state — otherwise matches hide inside
    // collapsed groups and the search looks broken. Collapse prefs themselves are untouched,
    // so clearing the search restores the user's collapsed layout.
    const searching = query.trim().length > 0;
    return buildSections(sorted, group, db, {
      collapsedAuthors: searching ? new Set() : new Set(collapsedAuthors),
      collapsedSeries: searching ? new Set() : new Set(collapsedSeries),
    });
  }, [db, query, group, sort, shelfFilter, collapsedAuthors, collapsedSeries]);

  // Tap-to-complete pool for the search overlay: titles first (the common target), then authors.
  const pools = useSuggestionPools();
  const searchPool = useMemo(() => [...pools.titles, ...pools.authors], [pools]);

  const total = db.books.length;
  const readCount = db.books.filter((b) => b.read).length;
  const anyCollapsed = collapsedAuthors.length + collapsedSeries.length > 0;
  const grouped = group !== 'none';
  const searching = query.trim().length > 0;

  // Collapse ids come from the rendered sections (not the store) because group ids depend on
  // the active grouping mode — author ids in author modes, `group:<title>` synthetics elsewhere.
  const collapseAll = () => {
    const sectionIds = sections.map((s) => s.id).filter((x): x is string => Boolean(x));
    const seriesIds = sections.flatMap((s) =>
      s.data.filter((r): r is Extract<Row, { kind: 'subheader' }> => r.kind === 'subheader').map((r) => r.id),
    );
    collapseAllGroups(sectionIds, seriesIds);
  };

  // Book ids currently shown (respects search/shelf filter + collapse) — the universe for "select all".
  const visibleBookIds = useMemo(
    () => sections.flatMap((s) => s.data.filter((r): r is Extract<Row, { kind: 'book' }> => r.kind === 'book').map((r) => r.book.id)),
    [sections],
  );
  const allVisibleSelected = visibleBookIds.length > 0 && visibleBookIds.every((id) => selectedIds.has(id));
  /* istanbul ignore next — driven from the navigation headerRight portal, unreachable in unit tests. */
  const toggleSelectAll = () => setSelectedIds(allVisibleSelected ? new Set() : new Set(visibleBookIds));
  /* istanbul ignore next — armed from the headerRight portal; range fan-out covered by selection.test. */
  const toggleRange = () => {
    if (!anchorId) {
      showToast({ message: t('a11y.intervalSelectHint') });
      return;
    }
    setRangeArmed((v) => !v);
  };
  /* istanbul ignore next — selectRange's pure span math lives in rangeBetween (unit-tested). */
  const selectRange = (targetId: string) => {
    const span = anchorId ? rangeBetween(visibleBookIds, anchorId, targetId) : [targetId];
    setSelectedIds((prev) => {
      const next = new Set(prev);
      span.forEach((id) => next.add(id));
      return next;
    });
    setAnchorId(targetId);
    setRangeArmed(false);
  };
  /* istanbul ignore next — same headerRight portal limitation; Alert + delete covered by E2E/device. */
  const confirmDeleteSelected = () => {
    const ids = [...selectedIds];
    if (ids.length === 0) return;
    Alert.alert(t('library.deleteSelectedTitle', { count: ids.length }), undefined, [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          deleteBooks(ids);
          clearSelection();
          showToast({ message: t('library.deletedToast', { count: ids.length }) });
        },
      },
    ]);
  };
  /* istanbul ignore next — opened from the headerRight portal; the sheet's apply path is covered by
     moveBooksToShelves unit tests + device verification. */
  const applyMove = (shelfIds: string[]) => {
    const ids = [...selectedIds];
    const count = ids.length;
    if (count === 0 || shelfIds.length === 0) return;
    moveBooksToShelves(ids, shelfIds);
    setMoveSheetOpen(false);
    clearSelection();
    const message =
      shelfIds.length === 1
        ? t('library.movedToastOne', { count, shelf: db.bookshelves.find((s) => s.id === shelfIds[0])?.name ?? '' })
        : t('library.movedToastMany', { count, n: shelfIds.length });
    showToast({ message });
  };

  // Android hardware back: close the move sheet first if it's open, otherwise exit selection mode
  // instead of leaving the screen.
  useEffect(() => {
    if (!selectionMode) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (moveSheetOpen) setMoveSheetOpen(false);
      else clearSelection();
      return true;
    });
    return () => sub.remove();
  }, [selectionMode, moveSheetOpen]);

  useLayoutEffect(() => {
    if (selectionMode) {
      // Contextual action bar: ✕ exit · "N selected" · select-all + delete. headerLeft is reset to
      // undefined in the non-selection branch so the X doesn't linger after exiting.
      navigation.setOptions({
        title: t('library.selectedCount', { count: selectedIds.size }),
        headerLeft: () => (
          <SelectionHeaderLeft label={t('a11y.exitSelection')} onPress={clearSelection} />
        ),
        headerRight: () => (
          <SelectionHeaderActions
            selectAllLabel={t('a11y.selectAll')}
            rangeLabel={t('a11y.intervalSelect')}
            moveLabel={t('a11y.moveSelected')}
            deleteLabel={t('a11y.deleteSelected')}
            allSelected={allVisibleSelected}
            rangeArmed={rangeArmed}
            onSelectAll={toggleSelectAll}
            onToggleRange={toggleRange}
            onMove={() => setMoveSheetOpen(true)}
            onDelete={confirmDeleteSelected}
          />
        ),
      });
      return;
    }
    navigation.setOptions({
      title: t('tabs.library'),
      headerLeft: undefined,
      headerRight: () => (
        <ClosedHeaderActions
          searchLabel={searchOpen ? t('common.close') : t('a11y.openSearch')}
          addLabel={t('a11y.addBook')}
          settingsLabel={t('tabs.settings')}
          /* istanbul ignore next — toggle closure; SearchBar state lives inside LibraryScreen
             but the headerRight portal cannot propagate the state change back. The same header
             button closes the search (clearing the query) when it's already open. */
          onOpenSearch={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          onAdd={() => {
            const effective = shelfFilter ? [shelfFilter] : lockedShelfIds;
            router.push(effective.length > 0 ? `/lookup?shelves=${effective.join(',')}` : '/lookup');
          }}
          onOpenSettings={() => router.push('/settings')}
        />
      ),
    });
  }, [navigation, t, router, shelfFilter, lockedShelfIds, searchOpen, selectionMode, selectedIds.size, allVisibleSelected, rangeArmed]);

  return (
    <View className="flex-1 bg-paper dark:bg-paper-dark">
      {searchOpen ? (
        <SearchBar
          value={query}
          onChange={setQuery}
          onClose={closeSearch}
          placeholder={t('library.searchPlaceholder')}
          closeLabel={t('common.close')}
          toggleSuggestionsLabel={t('a11y.toggleSuggestions')}
          suggestions={searchPool}
        />
      ) : null}
      <View className="flex-row items-center gap-2 px-3 pb-1 pt-3">
        {db.bookshelves.length > 0 ? (
          /* Static-style Pressable so the bookmark + label + chevron stay on
             one row on Android release. See
             pit-rn-pressable-function-style-silently-drops-in-release — 4th
             site of the same cssInterop-drops-flex-row class of bug. */
          <Pressable
            onPress={() => setShelfPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('library.a11yOpenShelfPicker')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              borderRadius: 999,
              borderWidth: 1,
              borderColor: shelfFilter ? Palette.brand : withAlpha(Palette.black, 0.1),
              backgroundColor: shelfFilter ? withAlpha(Palette.brand, 0.08) : undefined,
              paddingHorizontal: 12,
              paddingVertical: 6,
            }}>
            <Icon name="bookmark" size={14} color={shelfFilter ? Palette.brand : Palette.neutral} />
            <Text
              numberOfLines={1}
              /* istanbul ignore next */
              className={
                'max-w-[180px] text-[13px] font-medium ' +
                (shelfFilter ? 'text-brand dark:text-brand-100' : 'text-ink dark:text-ink-dark')
              }>
              {activeShelfName ?? t('library.groupAll')}
            </Text>
            <Icon name="chevronDown" size={12} color={shelfFilter ? Palette.brand : Palette.neutral} />
          </Pressable>
        ) : null}
        <View className="flex-1 flex-row items-center gap-1.5">
          <Icon name="tabLibrary" size={13} color={Palette.brand} />
          <Text
            numberOfLines={1}
            className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft dark:text-neutral-400">
            {t('library.stats', { books: total, read: readCount, shelves: db.bookshelves.length })}
          </Text>
        </View>
        {grouped && !searching ? (
          /* Unfold toggle (Gmail/VS Code-outline convention): anything collapsed → expand all,
             everything open → collapse all. Always present while grouped so the affordance has a
             stable, discoverable spot — the old text pill only appeared after a manual collapse. */
          <Pressable
            onPress={anyCollapsed ? expandAllGroups : collapseAll}
            accessibilityRole="button"
            accessibilityLabel={anyCollapsed ? t('library.expandAll') : t('library.collapseAll')}
            style={{
              height: 30,
              width: 30,
              alignItems: 'center',
              justifyContent: 'center',
              borderRadius: 999,
              backgroundColor: withAlpha(Palette.brand, 0.1),
            }}>
            <Icon name={anyCollapsed ? 'expandAll' : 'collapseAll'} size={15} color={Palette.brand} />
          </Pressable>
        ) : null}
      </View>

      <SectionList<Row, Section>
        sections={sections}
        keyExtractor={(item, idx) => (item.kind === 'book' ? item.book.id : `sub:${item.id}:${idx}`)}
        contentContainerStyle={{ paddingTop: 8, paddingBottom: insets.bottom + 48 }}
        stickySectionHeadersEnabled={false}
        // Virtualization tuning — without these, expand-all on a 374-book import rendered every
        // row at once and stalled. removeClippedSubviews intentionally left OFF: it has dropped
        // complex rows on this app's Android release builds before.
        initialNumToRender={12}
        maxToRenderPerBatch={12}
        windowSize={9}
        updateCellsBatchingPeriod={50}
        renderSectionHeader={({ section }) =>
          section.title ? (
            /* Plain Pressable + static style: see
               pit-rn-pressable-function-style-silently-drops-in-release. The
               className path through Press's cssInterop dropped `flex-row` on
               Android release, vertically stacking the chevron, title, and
               count badge. */
            <Pressable
              /* istanbul ignore next — section.id is unset only for the synthesized stats row. */
              onPress={() => (section.id ? toggleAuthorCollapsed(section.id, section.seriesIds) : undefined)}
              accessibilityRole="button"
              accessibilityLabel={section.title}
              style={{
                marginHorizontal: 8,
                marginTop: 8,
                paddingHorizontal: 12,
                paddingVertical: 6,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
              }}>
              <ChevronToggle collapsed={Boolean(section.collapsed)} size={13} color={Palette.neutral} />
              <Text
                numberOfLines={1}
                className="flex-1 text-[15px] font-semibold text-ink dark:text-ink-dark">
                {section.title}
              </Text>
              <View className="rounded-full bg-neutral-100 px-2 py-0.5 dark:bg-neutral-800">
                <Text className="text-[11px] font-medium tabular-nums text-neutral-500 dark:text-neutral-400">
                  {/* istanbul ignore next — totalCount is set on author-grouped sections. */}
                  {section.totalCount ?? section.data.length}
                </Text>
              </View>
            </Pressable>
          ) : null
        }
        renderItem={({ item }) =>
          item.kind === 'subheader' ? (
            <Pressable
              onPress={() => toggleSeriesCollapsed(item.id)}
              accessibilityRole="button"
              accessibilityLabel={item.title}
              style={{
                marginLeft: 28,
                marginRight: 8,
                paddingHorizontal: 8,
                paddingVertical: 4,
                flexDirection: 'row',
                alignItems: 'center',
                gap: 6,
              }}>
              <ChevronToggle collapsed={item.collapsed} size={11} color={Palette.neutral} />
              <Text
                numberOfLines={1}
                className="flex-1 text-[13px] italic text-ink-soft dark:text-neutral-400">
                {item.title}
              </Text>
              <Text className="text-[10px] tabular-nums text-neutral-400">{item.count}</Text>
            </Pressable>
          ) : (
            /* Plain View + STATIC paddingLeft — deliberately NOT an Animated.View. A per-row
               `layout={LinearTransition}` froze the UI on expand/collapse-all at 374-book scale
               (hundreds of rows animating layout at once), and the indent via `className` on an
               Animated.View intermittently dropped (pit-nativewind-reanimated-classname-strip),
               misaligning rows. Static style on a plain View kills both. */
            <View style={{ paddingLeft: grouped ? 16 : 0 }}>
              <BookListItem
                book={item.book}
                authors={db.authors}
                series={db.series}
                bookshelves={db.bookshelves}
                fields={cardFields}
                selectionMode={selectionMode}
                selected={selectedIds.has(item.book.id)}
                onPress={() =>
                  rangeArmed
                    ? selectRange(item.book.id)
                    : selectionMode
                      ? toggleSelect(item.book.id)
                      : router.push(`/book/${item.book.id}`)
                }
                onLongPress={() => enterSelection(item.book.id)}
              />
            </View>
          )
        }
        ListEmptyComponent={
          <View className="mt-24 items-center px-8">
            <Icon name="bookOpen" size={56} color={Palette.gold} />
            <Text className="mt-4 text-center font-serif text-xl text-ink dark:text-ink-dark">
              {total === 0 ? t('library.empty') : t('library.noMatches')}
            </Text>
            <Text className="mt-1 text-center text-ink-soft dark:text-neutral-400">
              {total === 0 ? t('library.emptyHint') : t('library.noMatchesHint')}
            </Text>
          </View>
        }
      />

      {shelfPickerOpen ? (
        <ShelfPicker
          selected={shelfFilter}
          onSelect={setShelfFilter}
          onClose={closeShelfPicker}
        />
      ) : null}

      {moveSheetOpen ? (
        <MoveToShelfSheet
          count={selectedIds.size}
          onApply={applyMove}
          onClose={() => setMoveSheetOpen(false)}
        />
      ) : null}
    </View>
  );
}

interface SearchBarProps {
  value: string;
  onChange: (v: string) => void;
  onClose: () => void;
  placeholder: string;
  closeLabel: string;
  toggleSuggestionsLabel: string;
  /** Ranked completion pool (titles + author names). Tap fills the search box. */
  suggestions: readonly string[];
}
// In normal layout flow, deliberately NOT an absolute overlay: the previous floating panel
// (search card + suggestion strip) covered the section headers and first result rows, so the
// list looked like its content vanished while typing. In-flow, everything below simply
// shifts down and stays visible — no padding arithmetic chasing a dynamic overlay height.
function SearchBar({ value, onChange, onClose, placeholder, closeLabel, toggleSuggestionsLabel, suggestions }: SearchBarProps) {
  // Suggestion strip collapse — the trailing pill (match count + chevron) replaces the old
  // clear button: clearing is one keyboard gesture away, while hiding the strip had no
  // affordance at all. Collapsed persists for the lifetime of this SearchBar mount.
  const [suggestionsCollapsed, setSuggestionsCollapsed] = useState(false);
  // Tap-to-complete strip: same token-AND + diacritic-insensitive matcher as the list filter
  // (matchesQuery), capped at 6. The list itself already filters live — this just saves typing.
  const matches = useMemo(() => {
    const q = normalizeForSearch(value.trim());
    if (!q) return [];
    const out: string[] = [];
    for (const s of suggestions) {
      if (normalizeForSearch(s) === q) continue;
      if (matchesQuery(s, value)) out.push(s);
      if (out.length >= 6) break;
    }
    return out;
  }, [suggestions, value]);
  return (
    <Animated.View entering={FadeIn.duration(160)} className="px-3 pt-3">
      <View className="flex-row items-center gap-2 rounded-2xl border border-brand/60 bg-surface px-1.5 dark:bg-surface-dark">
        {/* Material active-search convention: the LEADING icon is a back arrow that closes the
            search (replacing the magnifier), and the only trailing control is clear-when-text.
            The previous trailing back-arrow sat right next to the clear button — two similar
            glyphs, and a back arrow in a trailing slot reads as "go forward?" rather than close. */}
        <Press
          onPress={onClose}
          pressScale={0.85}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          className="h-9 w-9 items-center justify-center rounded-full">
          <Icon name="back" size={20} color={Palette.brand} />
        </Press>
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={placeholder}
          placeholderTextColor={Palette.neutral}
          className="flex-1 py-3.5 text-base text-ink dark:text-ink-dark"
          autoCorrect={false}
          autoFocus
          returnKeyType="search"
          onSubmitEditing={value ? undefined : onClose}
        />
        {matches.length > 0 ? (
          /* Count pill + rotating chevron — the number says "N completions hiding here",
             which a bare chevron failed to communicate. Static Pressable per
             conv-prefer-static-pressable-for-layout-bearing-buttons. */
          <Pressable
            onPress={() => setSuggestionsCollapsed((c) => !c)}
            accessibilityRole="button"
            accessibilityLabel={toggleSuggestionsLabel}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 3,
              borderRadius: 999,
              backgroundColor: withAlpha(Palette.brand, 0.1),
              paddingHorizontal: 9,
              paddingVertical: 4,
              marginRight: 6,
            }}>
            <Text className="text-[12px] font-semibold tabular-nums text-brand dark:text-brand-100">
              {matches.length}
            </Text>
            <ChevronToggle collapsed={suggestionsCollapsed} size={12} color={Palette.brand} />
          </Pressable>
        ) : null}
      </View>
      {matches.length > 0 && !suggestionsCollapsed ? (
        <View
          className="mt-1 rounded-2xl border border-black/5 bg-surface dark:border-white/5 dark:bg-surface-dark"
          style={{ overflow: 'hidden' }}>
          {matches.map((s) => (
            <Pressable
              key={s}
              onPress={() => onChange(s)}
              accessibilityRole="button"
              accessibilityLabel={s}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 8,
                paddingHorizontal: 12,
                paddingVertical: 10,
              }}>
              <Icon name="search" size={14} color={Palette.neutral} />
              <Text numberOfLines={1} className="flex-1 text-[15px] text-ink dark:text-ink-dark">
                {s}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </Animated.View>
  );
}

