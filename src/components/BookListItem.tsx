import { memo } from 'react';
import { useTranslation } from 'react-i18next';
import { Image, Pressable, Text, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Stars } from '@/components/ui/Stars';
import { Palette, withAlpha } from '@/constants/theme';
import { type Author, type Book, type Bookshelf, type CardFields, type Series, authorName } from '@/db/types';

interface Props {
  book: Book;
  authors: Author[];
  series: Series[];
  bookshelves: Bookshelf[];
  /** Per-field visibility from Settings (card density). Title always renders. */
  fields: CardFields;
  onPress: () => void;
  /** Long-press handler — the Library uses it to enter multi-select mode. */
  onLongPress?: () => void;
  /** When true the row shows a trailing select indicator and tap toggles selection (parent-driven). */
  selectionMode?: boolean;
  /** Whether this row is currently selected (only meaningful in selectionMode). */
  selected?: boolean;
}

// Layout-bearing styles are STATIC objects on a plain Pressable, never className. Under heavy
// list mount (a 374-book import) the cssInterop path on <Press> intermittently dropped the
// `flex-row` on Android release builds, collapsing the flex-1 text column to zero width so every
// title/author/series line vanished while the fixed-width cover survived. Static flex styles can't
// be dropped. See conv-prefer-static-pressable-for-layout-bearing-buttons + pit-rn-pressable-...
const rowStyle = {
  flexDirection: 'row' as const,
  gap: 12,
  marginHorizontal: 12,
  marginBottom: 8,
  overflow: 'hidden' as const,
  borderRadius: 16,
  borderWidth: 1,
};
// Cover + text live in a normal flex row. The card height = max(cover, text). The cover is a
// fixed-size, aspect-correct thumbnail (book ratio 2:2.9 w:h) — NOT stretched to fill the card —
// because filling cropped portrait covers badly. With BOTH dimensions definite there is no Yoga
// height-feedback (the earlier alignSelf:'stretch'+aspectRatio inflated the row), so a minimal card
// is just ~cover height. resizeMode 'cover' on a box already at the book ratio crops ≈nothing.
const contentRowBase = { flex: 1, flexDirection: 'row' as const, gap: 12, paddingVertical: 8, paddingRight: 12, minHeight: 48, alignItems: 'center' as const };
const inlineRowStyle = { flexDirection: 'row' as const, alignItems: 'center' as const, gap: 6 };
// Selected-row accent: colors only, NO borderWidth change. Bumping the border (1→1.5) grew the
// auto-height card by 1px, nudging the list down on entering selection. Keep rowStyle's borderWidth:1
// constant; the brand color + tint + cover badge carry the signal. (Dynamic colors in `style`, not
// className, so cssInterop can't drop them — see conv-prefer-static-pressable-*.)
const selectedRowStyle = { borderColor: Palette.brand, backgroundColor: withAlpha(Palette.brand, 0.06) };
// Selection indicator is an ABSOLUTE overlay badge, NOT a trailing flex sibling. The old trailing
// `<View>` claimed ~32dp of the row, shrinking the flex-1 text column the instant selection mode
// turned on — every visible row reflowed (and longer titles re-wrapped), shifting the whole page.
// An absolute badge takes zero layout space → the text column never moves.
const badgeBase = {
  position: 'absolute' as const,
  height: 22,
  width: 22,
  borderRadius: 11,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  borderWidth: 1.5,
  borderColor: '#ffffff',
};
// With a cover: sit on the cover's top-right corner (spine 4 + gap 12 + cover 46 ≈ 62dp right edge).
const badgeOnCover = { ...badgeBase, left: 40, top: 8 };
// No cover (custom preset with cover off): pin to the row's right-centre instead.
const badgeAtRight = { ...badgeBase, right: 10, top: '50%' as const, marginTop: -11 };
const coverStyle = {
  width: 46,
  aspectRatio: 2 / 2.9,
  alignSelf: 'center' as const,
  alignItems: 'center' as const,
  justifyContent: 'center' as const,
  overflow: 'hidden' as const,
  borderRadius: 6,
};

function BookListItemImpl({ book, authors, series, bookshelves, fields, onPress, onLongPress, selectionMode, selected }: Props) {
  const { t } = useTranslation();
  const names = !fields.authors
    ? ''
    : book.authorIds
        .map((id) => authors.find((a) => a.id === id))
        .filter((a): a is Author => Boolean(a))
        .map(authorName)
        .join(', ');

  const seriesLabel = !fields.series
    ? ''
    : book.series
        .map((r) => {
          const s = series.find((x) => x.id === r.seriesId);
          return s ? `${s.name}${r.num ? ` #${r.num}` : ''}` : null;
        })
        .filter(Boolean)
        .join(' · ');

  const meta = !fields.meta
    ? ''
    : [book.datePublished, book.pages ? `${book.pages} pp` : null, book.genre].filter(Boolean).join('  ·  ');

  const shelfNames = !fields.shelves
    ? []
    : book.bookshelfIds
        .map((id) => bookshelves.find((s) => s.id === id)?.name)
        .filter((n): n is string => Boolean(n));

  const showRating = fields.rating && book.rating > 0;
  const showRead = fields.read && book.read;
  const showBadgeRow = showRating || showRead || shelfNames.length > 0;
  // "Simplest" card = title only (minimal preset). Smaller title there so rows stay compact.
  const minimal = !names && !seriesLabel && !meta && !showBadgeRow;

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      accessibilityRole="button"
      accessibilityState={selectionMode ? { selected: Boolean(selected) } : undefined}
      style={selected ? [rowStyle, selectedRowStyle] : rowStyle}
      className="border-black/5 bg-surface active:opacity-90 dark:border-white/5 dark:bg-surface-dark">
      {/* book-spine accent */}
      <View style={{ width: 4, alignSelf: 'stretch', backgroundColor: withAlpha(Palette.brand, 0.7) }} />
      <View style={contentRowBase}>
        {fields.cover ? (
          <View style={coverStyle} className="bg-neutral-200 dark:bg-neutral-800">
            {book.coverUrl ? (
              <Image source={{ uri: book.coverUrl }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
            ) : (
              <Icon name="book" size={20} color={Palette.neutral} />
            )}
          </View>
        ) : null}

        <View style={{ flex: 1 }}>
          <Text
            numberOfLines={2}
            className={
              minimal
                ? 'font-serif text-[14px] font-semibold leading-[18px] text-ink dark:text-ink-dark'
                : 'font-serif text-[17px] font-semibold leading-5 text-ink dark:text-ink-dark'
            }>
            {book.title}
          </Text>
          {names ? (
            <View style={{ ...inlineRowStyle, marginTop: 2 }}>
              <Text numberOfLines={1} className="shrink text-[13px] text-ink-soft dark:text-neutral-400">
                {names}
              </Text>
              {/* Co-authored marker: in author grouping a multi-writer book appears under EACH
                  of its authors (by design — findable from any of them); the badge explains
                  the apparent duplicate. Unique totals are unaffected (stats counts db.books). */}
              {book.authorIds.length > 1 ? (
                <View className="rounded-full bg-neutral-100 px-1.5 py-0.5 dark:bg-neutral-800">
                  <Text className="text-[10px] font-medium text-neutral-500 dark:text-neutral-400">
                    {t('book.coAuthored')}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}
          {seriesLabel ? (
            <Text numberOfLines={1} className="mt-0.5 text-xs italic text-brand dark:text-brand-100">
              {seriesLabel}
            </Text>
          ) : null}
          {meta ? (
            <Text numberOfLines={1} className="mt-0.5 text-xs text-neutral-400">
              {meta}
            </Text>
          ) : null}

          {showBadgeRow ? (
            <View style={{ ...inlineRowStyle, marginTop: 4, flexWrap: 'wrap' }}>
              {showRating ? <Stars value={book.rating} size={13} /> : null}
              {showRead ? (
                <View className="rounded-full bg-brand/10 px-1.5 py-0.5">
                  <Text className="text-[10px] font-semibold uppercase tracking-wide text-brand dark:text-brand-100">
                    {t('book.read')}
                  </Text>
                </View>
              ) : null}
              {shelfNames.slice(0, 2).map((n) => (
                <View key={n} className="rounded-full bg-gold-100 px-1.5 py-0.5 dark:bg-neutral-800">
                  <Text className="text-[10px] text-gold-600 dark:text-gold-100">{n}</Text>
                </View>
              ))}
              {shelfNames.length > 2 ? (
                <Text className="text-[10px] text-neutral-400">+{shelfNames.length - 2}</Text>
              ) : null}
            </View>
          ) : null}
        </View>
      </View>
      {/* Multi-select badge — ABSOLUTE overlay (on the cover corner, or row-right when cover is off)
          so it never consumes flex width: entering selection mode no longer reflows the text column
          or shifts the page. Filled brand + check when selected; translucent ring when not. */}
      {selectionMode ? (
        <View
          style={[
            fields.cover ? badgeOnCover : badgeAtRight,
            { backgroundColor: selected ? Palette.brand : 'rgba(0,0,0,0.45)' },
          ]}>
          {selected ? <Icon name="save" size={13} color="#ffffff" /> : null}
        </View>
      ) : null}
    </Pressable>
  );
}

/** Memoized to skip re-renders triggered by db emits that don't affect this row.
 *  Default shallow comparator: works because the parent passes stable `book` reference
 *  (only changes when *this* book is updated) and stable hook-derived array refs. */
export const BookListItem = memo(BookListItemImpl);
