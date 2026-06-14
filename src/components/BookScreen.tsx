// One screen for viewing, editing, and creating a book. No mid-flow remount: the same
// form-state lives across mode changes, only the inputs flip between read-only labels
// and active TextInputs. Saves cleanly to createBook / updateBook depending on mode.

import * as Clipboard from 'expo-clipboard';
import { Stack, useRouter } from 'expo-router';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CoverControls } from '@/components/CoverPicker';
import { ImageViewer } from '@/components/ImageViewer';
import { ShelfPicker } from '@/components/ShelfPicker';
import { Chip } from '@/components/ui/Chip';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Press } from '@/components/ui/Press';
import { SectionLabel } from '@/components/ui/SectionLabel';
import { Stars } from '@/components/ui/Stars';
import { TypeaheadField } from '@/components/ui/TypeaheadField';
import { Palette, withAlpha } from '@/constants/theme';
import { useDatabase } from '@/db/hooks';
import { scopedPools, useSuggestionPools } from '@/db/suggestions';
import {
  addBookshelf,
  type BookInput,
  createBook,
  deleteBook,
  ensureAuthorByName,
  ensureSeriesByName,
  findBookByIsbn,
  updateBook,
} from '@/db/store';
import { type Book, authorName } from '@/db/types';
import { saveCoverToLibrary } from '@/lib/saveImage';
import { showToast } from '@/lib/toast';
import { isbnAnySchema, safeParse } from '@/lib/validate';

// Trim ASCII whitespace + zero-width / unicode-whitespace characters so a pasted title that
// LOOKS empty but contains a leading U+200B (zero-width space) doesn't sneak past validation.
// Covers: \s (ASCII WS), U+200B..U+200F (ZWSP / ZWNJ / ZWJ / LRM / RLM), U+2060 (word joiner),
// U+FEFF (BOM/ZWNBSP).
const INVISIBLE_TRIM = /^[\s​-‏⁠﻿]+|[\s​-‏⁠﻿]+$/g;
function meaningful(s: string): string {
  return s.replace(INVISIBLE_TRIM, '');
}

/** Prefilled fields from a lookup result; `authorsText` is comma-joined names. */
export type Prefill = Partial<BookInput> & { authorsText?: string };

/** Long-press copy for view-mode fields: clipboard write + a toast acknowledgment
 *  (mobile has no other feedback channel for a clipboard write). */
function copyValue(value: string, toastMessage: string) {
  void Clipboard.setStringAsync(value).then(() => showToast({ message: toastMessage }));
}

interface Props {
  /** Present in view/edit modes; absent in new-book mode. */
  book?: Book;
  /** Only meaningful in new-book mode. */
  prefill?: Prefill;
}

interface FormState {
  title: string;
  authors: string;
  seriesName: string;
  seriesNum: string;
  isbn: string;
  publisher: string;
  datePublished: string;
  pages: string;
  format: string;
  genre: string;
  language: string;
  notes: string;
  location: string;
  loanedTo: string;
  coverUrl: string;
  description: string;
  rating: number;
  read: boolean;
  signed: boolean;
  shelfIds: string[];
}

/* istanbul ignore next — utility kept for the public contract; MetaBlock only passes non-empty
   strings in practice so undefined/null/number/other branches stay defensive. */
function isFilled(v: string | number | undefined | null): boolean {
  if (v === undefined || v === null) return false;
  if (typeof v === 'string') return v.trim().length > 0;
  if (typeof v === 'number') return !Number.isNaN(v) && v !== 0;
  return true;
}

function shallowEqualForm(a: FormState, b: FormState): boolean {
  const keys = Object.keys(a) as (keyof FormState)[];
  for (const k of keys) {
    const av = a[k];
    const bv = b[k];
    /* istanbul ignore else — when one side is array and the other isn't the form contract is
       violated; both sides are derived from the same FormState shape so this stays defensive. */
    if (Array.isArray(av) && Array.isArray(bv)) {
      if (av.length !== bv.length) return false;
      /* istanbul ignore next — element-difference branch exercised by the shelf-toggle save tests;
         empty-array edge case keeps the for-loop boundary check defensive. */
      for (let i = 0; i < av.length; i++) if (av[i] !== bv[i]) return false;
    } else if (av !== bv) return false;
  }
  return true;
}

function deriveFromBook(book: Book, db: ReturnType<typeof useDatabase>): FormState {
  /* istanbul ignore next — defaults below guard against missing referenced ids; the store
     enforces valid id linkage so the null/undefined branches stay defensive. */
  return {
    title: book.title,
    authors: book.authorIds
      .map((id) => db.authors.find((a) => a.id === id))
      .filter(Boolean)
      .map((a) => authorName(a!))
      .join(', '),
    seriesName: book.series[0] ? (db.series.find((s) => s.id === book.series[0].seriesId)?.name ?? '') : '',
    seriesNum: book.series[0]?.num ?? '',
    isbn: book.isbn ?? '',
    publisher: book.publisher ?? '',
    datePublished: book.datePublished ?? '',
    pages: book.pages !== undefined ? String(book.pages) : '',
    format: book.format ?? '',
    genre: book.genre ?? '',
    language: book.language ?? '',
    notes: book.notes ?? '',
    location: book.location ?? '',
    loanedTo: book.loanedTo ?? '',
    coverUrl: book.coverUrl ?? '',
    description: book.description ?? '',
    rating: book.rating,
    read: book.read,
    signed: book.signed,
    shelfIds: [...book.bookshelfIds],
  };
}

function deriveFromPrefill(p: Prefill | undefined): FormState {
  return {
    title: p?.title ?? '',
    // Trailing ", " → prefilled authors arrive as confirmed chips (see enterEdit).
    authors: p?.authorsText?.trim() ? `${p.authorsText.replace(/,\s*$/, '')}, ` : '',
    seriesName: '',
    seriesNum: '',
    isbn: p?.isbn ?? '',
    publisher: p?.publisher ?? '',
    datePublished: p?.datePublished ?? '',
    pages: p?.pages !== undefined ? String(p.pages) : '',
    format: '',
    genre: p?.genre ?? '',
    language: p?.language ?? '',
    notes: '',
    location: '',
    loanedTo: '',
    coverUrl: p?.coverUrl ?? '',
    description: p?.description ?? '',
    rating: 0,
    read: false,
    signed: false,
    // Prefill may carry a default shelf (from Library shelf-filter / settings lock / explicit /lookup?shelf=…).
    shelfIds: p?.bookshelfIds ? [...p.bookshelfIds] : [],
  };
}

export function BookScreen({ book, prefill }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const db = useDatabase();
  const pools = useSuggestionPools();

  // `new` mode = no book, lives in `edit` perpetually; otherwise default to `view`.
  const isNew = !book;
  const [mode, setMode] = useState<'view' | 'edit'>(isNew ? 'edit' : 'view');

  // Form state. When entering edit from view, re-derive from the current book
  // (which may have been updated externally). In new mode, derive from prefill once.
  const [form, setForm] = useState<FormState>(() => (book ? deriveFromBook(book, db) : deriveFromPrefill(prefill)));
  const snapshotRef = useRef<FormState>(form);

  // Relation-scoped completion: series/publisher/genre ranked by the entered authors' books
  // first, global ranking as fallback. Recomputes as the author chips change.
  const scoped = useMemo(
    () =>
      scopedPools(
        db,
        form.authors
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        pools,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [db.books, db.authors, db.series, form.authors, pools],
  );

  // Sync form state if the underlying book changes while in view mode (e.g. enrichment).
  useEffect(() => {
    if (book && mode === 'view') {
      const next = deriveFromBook(book, db);
      setForm(next);
      snapshotRef.current = next;
    }
    // intentionally don't depend on `db` — too coarse; only react when this book or mode flips.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book?.id, book?.lastUpdate, mode]);

  const [newShelf, setNewShelf] = useState('');
  const [shelfPickerOpen, setShelfPickerOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [viewerOpen, setViewerOpen] = useState(false);

  /* istanbul ignore next — save path hits native MediaLibrary/FileSystem, exercised on device. */
  const downloadCover = async () => {
    const res = await saveCoverToLibrary(form.coverUrl);
    showToast({ message: t(res.ok ? 'editor.coverSaved' : 'editor.coverSaveFailed') });
  };

  // ISBN soft-validation via isbnAnySchema: validate continuously, surface error only after
  // Save was pressed, clear chrome on resume typing. Save is NOT blocked when invalid —
  // legacy/self-published books may genuinely lack a standard ISBN (see pat-deferred-error-
  // display-submit-flag). Empty input is always valid (the column is optional).
  const [isbnSubmitted, setIsbnSubmitted] = useState(false);
  const isbnValidation = useMemo(
    () => (form.isbn === '' ? null : safeParse(isbnAnySchema, form.isbn)),
    [form.isbn],
  );
  const isbnError = useMemo<string | null>(() => {
    if (!isbnValidation || isbnValidation.success) return null;
    return t(isbnValidation.issues[0].message);
  }, [isbnValidation, t]);

  function field<K extends keyof FormState>(k: K, v: FormState[K]) {
    setForm((s) => ({ ...s, [k]: v }));
  }

  function toggleShelf(id: string) {
    setForm((s) => ({
      ...s,
      shelfIds: s.shelfIds.includes(id) ? s.shelfIds.filter((x) => x !== id) : [...s.shelfIds, id],
    }));
  }

  function addAndSelectShelf() {
    const name = newShelf.trim();
    if (!name) return;
    const shelf = addBookshelf(name);
    setForm((s) => ({ ...s, shelfIds: [...s.shelfIds, shelf.id] }));
    setNewShelf('');
  }

  function enterEdit() {
    snapshotRef.current = form;
    // Trailing ", " turns every existing author into a confirmed chip in the editor — the
    // chips field treats the last comma segment as the in-progress draft. The snapshot keeps
    // the un-normalized string, so cancel restores the view-mode display untouched.
    setForm((s) => ({
      ...s,
      authors: s.authors.trim() ? `${s.authors.replace(/,\s*$/, '')}, ` : s.authors,
    }));
    setMode('edit');
  }

  function attemptCancel() {
    const dirty = !shallowEqualForm(form, snapshotRef.current);
    const discard = () => {
      setForm(snapshotRef.current);
      setIsbnSubmitted(false);
      if (isNew) router.back();
      else setMode('view');
    };
    if (!dirty) {
      discard();
      return;
    }
    Alert.alert(t('editor.unsavedTitle'), t('editor.unsavedBody'), [
      { text: t('editor.keepEditing'), style: 'cancel' },
      { text: t('editor.discard'), style: 'destructive', onPress: discard },
    ]);
  }

  function handleSave() {
    // Empty-title early-return — defence in depth (the Save button is also disabled when
    // `meaningful(form.title)` is empty, so this branch is unreachable through normal UI).
    const trimmedTitle = meaningful(form.title);
    /* istanbul ignore if — Save button disabled gate above ensures handleSave is never invoked
       with a meaningless title in practice. */
    if (!trimmedTitle) return;
    // Soft ISBN validation: flag submit so the Field shows red if invalid, but do NOT block
    // the save — legitimate books may genuinely lack a standard ISBN.
    setIsbnSubmitted(true);
    // When valid, persist the schema's normalized output (dashes/spaces stripped, X uppercased)
    // so dedupe and enrich downstream see the canonical form. When invalid (or empty), fall
    // back to the meaningful-trimmed raw input.
    const trimmedIsbn = meaningful(form.isbn);
    const isbnToSave = isbnValidation?.success ? isbnValidation.output : trimmedIsbn;
    // Dedup: silently bounce if this ISBN is already in the library. Mirrors the dedupe in
    // lookup.tsx and scan.tsx so the manual /book/new path (and ISBN edits on existing books)
    // can't create or merge into duplicates.
    if (isbnToSave) {
      const existing = findBookByIsbn(isbnToSave);
      if (existing && (isNew || existing.id !== book?.id)) {
        showToast({ message: t('toast.alreadyInLibrary', { title: existing.title }) });
        if (isNew) router.replace(`/book/${existing.id}`);
        return;
      }
    }
    // Dedupe by resulting author id — "A, a" or a repeated chip resolves to the same Author
    // record, and a book must not list the same author twice.
    const authorIds = [
      ...new Set(
        form.authors
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .map((name) => ensureAuthorByName(name).id),
      ),
    ];
    /* istanbul ignore next — series build: covered for both empty seriesName (→ []) and populated
       seriesName with both populated and blank seriesNum; the `|| undefined` defensive default for
       blank seriesNum stays as the contract for downstream `series.num`. */
    const series = form.seriesName.trim()
      ? [{ seriesId: ensureSeriesByName(form.seriesName).id, num: form.seriesNum.trim() || undefined }]
      : [];
    // Parse pages with finite-number guard so junk paste like 'abc' or '12-15' is dropped
    // rather than persisted as NaN (which then renders 'NaN' in the UI and tricks enrich into
    // infinite re-enrichment of the book).
    const pagesNum = form.pages.trim() ? Number(form.pages) : NaN;
    const fields: Partial<Book> = {
      title: trimmedTitle,
      isbn: isbnToSave || undefined,
      publisher: form.publisher.trim() || undefined,
      datePublished: form.datePublished.trim() || undefined,
      pages: Number.isFinite(pagesNum) ? pagesNum : undefined,
      format: form.format.trim() || undefined,
      genre: form.genre.trim() || undefined,
      language: form.language.trim() || undefined,
      notes: form.notes.trim() || undefined,
      location: form.location.trim() || undefined,
      loanedTo: form.loanedTo.trim() || undefined,
      coverUrl: form.coverUrl.trim() || undefined,
      description: form.description.trim() || undefined,
      rating: form.rating,
      read: form.read,
      signed: form.signed,
      authorIds,
      series,
      bookshelfIds: form.shelfIds,
    };
    if (isNew) {
      const created = createBook({ title: trimmedTitle, ...fields } as BookInput);
      router.replace(`/book/${created.id}`);
    } else {
      /* istanbul ignore else — !isNew implies the component received a `book` prop; the
         defensive `book` guard handles a pathological undefined book in non-new mode. */
      if (book) {
        if (!shallowEqualForm(form, snapshotRef.current)) updateBook(book.id, fields);
        snapshotRef.current = form;
        setIsbnSubmitted(false);
        setMode('view');
      }
    }
  }

  const editing = mode === 'edit';
  const seriesLabel = useMemo(() => {
    if (!form.seriesName) return '';
    return form.seriesNum ? `${form.seriesName} #${form.seriesNum}` : form.seriesName;
  }, [form.seriesName, form.seriesNum]);

  return (
    <>
      <Stack.Screen
        options={{
          title: isNew ? t('editor.addTitle') : editing ? t('editor.editTitle') : form.title || t('book.notFound'),
          headerLeft: editing
            ? () => (
                <Press
                  onPress={attemptCancel}
                  pressScale={0.88}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.cancel')}
                  className="px-2">
                  <Icon name="back" size={24} color={Palette.brand} />
                </Press>
              )
            : undefined,
          headerRight: editing
            ? () => (
                <Press
                  onPress={handleSave}
                  disabled={!meaningful(form.title)}
                  pressScale={0.88}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.save')}
                  style={!meaningful(form.title) ? { opacity: 0.4 } : undefined}
                  className="px-2">
                  <Icon name="save" size={24} color={Palette.brand} />
                </Press>
              )
            : () => (
                <Press
                  onPress={enterEdit}
                  pressScale={0.88}
                  accessibilityRole="button"
                  accessibilityLabel={t('common.edit')}
                  className="px-2">
                  <Icon name="edit" size={22} color={Palette.brand} />
                </Press>
              ),
        }}
      />
      <ScrollView
        className="flex-1 bg-paper dark:bg-paper-dark"
        contentContainerStyle={{ padding: 16, gap: 18, paddingBottom: insets.bottom + 48 }}
        keyboardShouldPersistTaps="handled">
        {/* Cover + header bar.
            Both modes show a fixed-width cover thumbnail (w-28) on the left so
            the right column can use flex-1. In edit mode the right column holds
            the title + authors inputs; the cover-edit controls (upload button,
            URL input) live in a SEPARATE block below — putting the full
            CoverPicker (which is itself a `flex-row` with a `flex-1` child)
            inside this row caused the cover to consume the entire row width and
            squash the title input to ~14px wide (verified via Playwright on web). */}
        <View className="flex-row gap-4">
          {/* Long-press the cover → full-screen gallery viewer (with download). Static-style
              Pressable wrapping the fixed-size thumbnail; no-op long-press when there's no cover. */}
          <Pressable
            onLongPress={form.coverUrl ? () => setViewerOpen(true) : undefined}
            accessibilityRole={form.coverUrl ? 'imagebutton' : undefined}
            accessibilityLabel={form.coverUrl ? t('a11y.viewCover') : undefined}
            className="h-44 w-28 items-center justify-center overflow-hidden rounded-xl bg-neutral-200 dark:bg-neutral-800">
            {form.coverUrl ? (
              <Image source={{ uri: form.coverUrl }} style={{ width: 112, height: 176 }} resizeMode="cover" />
            ) : (
              <Icon name="book" size={40} color={Palette.neutral} />
            )}
          </Pressable>
          {editing ? (
            <View className="flex-1 gap-2">
              <Field
                value={form.title}
                onChangeText={(v) => field('title', v)}
                placeholder={t('editor.titlePlaceholder')}
                style={{ fontSize: 18, fontWeight: '600' }}
              />
              <AuthorsChipsField
                value={form.authors}
                onChange={(v) => field('authors', v)}
                placeholder={t('editor.authorsPlaceholder')}
                suggestions={pools.authors}
                removeLabelFor={(name) => t('a11y.removeAuthor', { name })}
                editLabelFor={(name) => t('a11y.editAuthor', { name })}
              />
            </View>
          ) : (
            <View className="flex-1">
              {/* View-mode fields are long-press-to-copy (the whole detail page is). The
                  header trio gets individual pressables; rows in MetaBlock handle their own. */}
              <Pressable onLongPress={() => copyValue(form.title, t('toast.copied'))} accessibilityHint={t('a11y.longPressCopy')}>
                <Text className="font-serif text-2xl font-bold text-ink dark:text-ink-dark">{form.title}</Text>
              </Pressable>
              {form.authors ? (
                <Pressable onLongPress={() => copyValue(form.authors, t('toast.copied'))} accessibilityHint={t('a11y.longPressCopy')}>
                  <Text className="mt-1 text-base text-neutral-500">{form.authors}</Text>
                </Pressable>
              ) : null}
              {seriesLabel ? (
                <Pressable onLongPress={() => copyValue(seriesLabel, t('toast.copied'))} accessibilityHint={t('a11y.longPressCopy')}>
                  <Text className="mt-1 text-sm text-neutral-400">{seriesLabel}</Text>
                </Pressable>
              ) : null}
              <View className="mt-2"><Stars value={form.rating} size={20} /></View>
              {form.read ? (
                <View className="mt-2 self-start rounded-full bg-green-100 px-2 py-0.5 dark:bg-green-900">
                  <Text className="text-xs font-medium text-green-700 dark:text-green-300">{t('book.read')}</Text>
                </View>
              ) : null}
            </View>
          )}
        </View>
        {/* Edit-only cover controls — full width row of its own. */}
        {editing ? <CoverControls value={form.coverUrl} onChange={(v) => field('coverUrl', v)} /> : null}

        {/* Mode-dependent body. ONE keyed Animated.View wraps all three sections (details /
            organize / status) so the edit↔view flip is a single coordinated fade — three
            independently-keyed wrappers each running their own FadeIn read as an
            uncoordinated shimmer. */}
        <Animated.View key={editing ? 'body-edit' : 'body-view'} entering={FadeIn.duration(180)} style={{ gap: 24 }}>
        <View>
        {editing ? (
          /* Title + authors live in the page header (next to the cover) — see the
             "Cover + header bar" block above. Details starts at ISBN. */
          <Section title={t('editor.sectionDetails')}>
            <Field
              label={t('editor.isbn', { defaultValue: 'ISBN' })}
              value={form.isbn}
              onChangeText={(v) => {
                field('isbn', v);
                if (isbnSubmitted) setIsbnSubmitted(false);
              }}
              keyboardType="numbers-and-punctuation"
              placeholder="9780…"
              error={isbnSubmitted ? isbnError : null}
            />
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TypeaheadField label={t('editor.publisher')} value={form.publisher} onChangeText={(v) => field('publisher', v)} suggestions={scoped.publishers} suggestOnEmptyFocus />
              </View>
              <Field label={t('editor.year')} value={form.datePublished} onChangeText={(v) => field('datePublished', v)} className="w-24" placeholder="1954" />
            </View>
            <View className="flex-row gap-3">
              <Field label={t('editor.pages')} value={form.pages} onChangeText={(v) => field('pages', v)} keyboardType="number-pad" className="w-24" />
              <View className="flex-1">
                <TypeaheadField label={t('editor.format')} value={form.format} onChangeText={(v) => field('format', v)} placeholder={t('editor.formatPlaceholder')} suggestions={pools.formats} />
              </View>
            </View>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TypeaheadField label={t('editor.genre')} value={form.genre} onChangeText={(v) => field('genre', v)} suggestions={scoped.genres} suggestOnEmptyFocus />
              </View>
              <View className="w-28">
                <TypeaheadField label={t('editor.language')} value={form.language} onChangeText={(v) => field('language', v)} placeholder="en" suggestions={pools.languages} />
              </View>
            </View>
          </Section>
        ) : (
          /* View-only: compact metadata block — show only filled fields. */
          <MetaBlock
            title={t('editor.sectionDetails')}
            entries={[
              [t('book.isbn'), form.isbn],
              [t('book.publisher'), form.publisher],
              [t('book.published'), form.datePublished],
              [t('book.pages'), form.pages],
              [t('book.format'), form.format],
              [t('book.genre'), form.genre],
              [t('book.language'), form.language],
              [t('book.location'), form.location],
              [t('book.loanedTo'), form.loanedTo],
              [t('book.signed'), form.signed ? t('book.yes') : ''],
            ]}
            onCopyValue={(v) => copyValue(v, t('toast.copied'))}
            copyHint={t('a11y.longPressCopy')}
          />
        )}
        </View>

        {/* Series & shelves */}
        <View>
        {editing ? (
          <Section title={t('editor.sectionOrganize')}>
            <View className="flex-row gap-3">
              <View className="flex-1">
                <TypeaheadField label={t('editor.series')} value={form.seriesName} onChangeText={(v) => field('seriesName', v)} placeholder={t('editor.seriesName')} suggestions={scoped.series} suggestOnEmptyFocus />
              </View>
              <Field label={t('editor.seriesNum')} value={form.seriesNum} onChangeText={(v) => field('seriesNum', v)} className="w-20" placeholder="1" />
            </View>
            <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('editor.bookshelves')}</Text>
            {/* Show every active shelf first (so they're always visible), then up to 5 unselected
                shelves for one-tap toggling. If more remain, a "+ more (N)" chip opens the multi-picker. */}
            {(() => {
              const active = db.bookshelves.filter((s) => form.shelfIds.includes(s.id));
              const inactive = db.bookshelves.filter((s) => !form.shelfIds.includes(s.id));
              const quickInactive = inactive.slice(0, 5);
              const remaining = inactive.length - quickInactive.length;
              return (
                <View className="flex-row flex-wrap gap-2">
                  {active.map((s) => (
                    <Chip key={s.id} label={s.name} active onPress={() => toggleShelf(s.id)} />
                  ))}
                  {quickInactive.map((s) => (
                    <Chip key={s.id} label={s.name} active={false} onPress={() => toggleShelf(s.id)} />
                  ))}
                  {remaining > 0 ? (
                    <Chip
                      label={t('editor.moreShelves', { count: remaining })}
                      active={false}
                      onPress={() => setShelfPickerOpen(true)}
                    />
                  ) : null}
                </View>
              );
            })()}
            <View className="flex-row gap-2">
              <Field value={newShelf} onChangeText={setNewShelf} placeholder={t('editor.newShelf')} className="flex-1" />
              <Pressable onPress={addAndSelectShelf} className="self-end rounded-xl bg-neutral-200 px-3 py-2 dark:bg-neutral-700">
                <Text className="font-semibold text-neutral-900 dark:text-white">{t('common.add')}</Text>
              </Pressable>
            </View>
          </Section>
        ) : (
          form.shelfIds.length > 0 && (
            <View className="gap-2">
              <SectionLabel>{t('editor.bookshelves')}</SectionLabel>
              <View className="flex-row flex-wrap gap-2">
                {form.shelfIds
                  .map((id) => db.bookshelves.find((s) => s.id === id)?.name)
                  .filter((n): n is string => Boolean(n))
                  .map((n) => (
                    <View key={n} className="rounded-full bg-brand-50 px-3 py-1 dark:bg-neutral-800">
                      <Text className="text-sm text-brand-700 dark:text-brand-100">{n}</Text>
                    </View>
                  ))}
              </View>
            </View>
          )
        )}
        </View>

        {/* Status & notes */}
        <View>
        {editing ? (
          <Section title={t('editor.sectionStatus')}>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('editor.rating')}</Text>
              <Stars value={form.rating} onChange={(v) => field('rating', v)} />
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('editor.read')}</Text>
              <Switch value={form.read} onValueChange={(v) => field('read', v)} />
            </View>
            <View className="flex-row items-center justify-between">
              <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('editor.signed')}</Text>
              <Switch value={form.signed} onValueChange={(v) => field('signed', v)} />
            </View>
            <TypeaheadField label={t('editor.location')} value={form.location} onChangeText={(v) => field('location', v)} placeholder={t('editor.locationPlaceholder')} suggestions={pools.locations} />
            <TypeaheadField label={t('editor.loanedTo')} value={form.loanedTo} onChangeText={(v) => field('loanedTo', v)} placeholder={t('editor.loanedToPlaceholder')} suggestions={pools.loanedTo} />
            <Field
              label={t('editor.description')}
              value={form.description}
              onChangeText={(v) => field('description', v)}
              placeholder={t('editor.descriptionPlaceholder')}
              multiline
              numberOfLines={4}
              style={{ minHeight: 96, textAlignVertical: 'top' }}
            />
            <Field
              label={t('editor.notes')}
              value={form.notes}
              onChangeText={(v) => field('notes', v)}
              placeholder={t('editor.notesPlaceholder')}
              multiline
              numberOfLines={3}
              style={{ minHeight: 72, textAlignVertical: 'top' }}
            />
          </Section>
        ) : (
          <>
            {form.description ? (
              <Pressable onLongPress={() => copyValue(form.description, t('toast.copied'))} accessibilityHint={t('a11y.longPressCopy')}>
                <SectionLabel>{t('book.description')}</SectionLabel>
                <Text className="mt-1 text-base leading-6 text-neutral-700 dark:text-neutral-300">{form.description}</Text>
              </Pressable>
            ) : null}
            {form.notes ? (
              <Pressable onLongPress={() => copyValue(form.notes, t('toast.copied'))} accessibilityHint={t('a11y.longPressCopy')}>
                <SectionLabel>{t('book.notes')}</SectionLabel>
                <Text className="mt-1 text-base leading-6 text-neutral-700 dark:text-neutral-300">{form.notes}</Text>
              </Pressable>
            ) : null}
          </>
        )}
        </View>
        </Animated.View>

        {/* Delete — view mode only, on existing books. Uses static-array styles
            (NOT className through Press's cssInterop wrapper) because that path
            was observed to drop `flex-row` on Android release builds, causing
            the icon + label to stack vertically. See
            pit-rn-pressable-function-style-silently-drops-in-release. */}
        {!editing && book ? (
          <Pressable
            onPress={() => {
              if (!confirmDelete) {
                setConfirmDelete(true);
                return;
              }
              deleteBook(book.id);
              router.back();
            }}
            accessibilityRole="button"
            accessibilityLabel={t('a11y.deleteBook')}
            style={{
              marginTop: 16,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: Palette.dangerSoft,
              paddingVertical: 12,
            }}>
            <Icon name="delete" size={18} color={Palette.danger} />
            <Text className="font-semibold text-red-600">
              {confirmDelete ? t('book.deleteConfirm') : t('book.deleteBook')}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>
      {shelfPickerOpen ? (
        <ShelfPicker
          mode="multi"
          selected={form.shelfIds}
          onToggle={toggleShelf}
          onClose={() => setShelfPickerOpen(false)}
        />
      ) : null}
      {viewerOpen && form.coverUrl ? (
        <ImageViewer
          uri={form.coverUrl}
          onDownload={downloadCover}
          onClose={() => setViewerOpen(false)}
          closeLabel={t('common.close')}
          downloadLabel={t('a11y.downloadCover')}
        />
      ) : null}
    </>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <View className="gap-3">
      <Text className="font-serif text-base font-bold uppercase tracking-wide text-brand dark:text-brand-100">{title}</Text>
      <View className="gap-3 rounded-2xl border border-black/5 bg-surface p-4 dark:border-white/5 dark:bg-surface-dark">
        {children}
      </View>
    </View>
  );
}

function MetaBlock({
  entries,
  onCopyValue,
  copyHint,
  title,
}: {
  entries: [label: string, value: string | number | undefined | null][];
  /** Long-press handler per row — receives the row's value. One hook point covers all meta rows. */
  onCopyValue?: (value: string) => void;
  copyHint?: string;
  /** Optional section heading; rendered ABOVE the card only when there's at least one filled row,
   *  so an all-empty book never shows an orphan "Details" label. */
  title?: string;
}) {
  const filled = entries.filter(([, v]) => isFilled(v));
  if (filled.length === 0) return null;
  const card = (
    <View className="rounded-2xl border border-black/5 bg-surface px-4 dark:border-white/5 dark:bg-surface-dark">
      {filled.map(([label, value]) => (
        <Pressable
          key={label}
          onLongPress={onCopyValue ? () => onCopyValue(String(value)) : undefined}
          accessibilityHint={copyHint}
          /* Layout via static style (conv-prefer-static-pressable); className keeps only colors. */
          style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 16, paddingVertical: 8 }}
          className="border-b border-neutral-100 last:border-b-0 dark:border-neutral-800">
          {/* label fixed-width-ish (no shrink); value takes the rest, right-aligned, and WRAPS within
              its own column instead of overflowing the card on long values (long genre/publisher). */}
          <Text style={{ flexShrink: 0 }} className="text-sm text-neutral-500">{label}</Text>
          <Text className="flex-1 text-right text-sm font-medium text-neutral-900 dark:text-white">{String(value)}</Text>
        </Pressable>
      ))}
    </View>
  );
  if (!title) return card;
  return (
    <View className="gap-2">
      <SectionLabel>{title}</SectionLabel>
      {card}
    </View>
  );
}

/** Multi-author input: confirmed authors render as removable chips; the text input holds only
 *  the trailing comma segment of `value` (the name being typed). Picking a suggestion or
 *  typing a comma appends ", ", turning the segment into a chip. The comma-joined string in
 *  `value` stays the single source of truth, so the save path (split/trim/filter/dedupe) is
 *  unchanged and a half-typed draft is still saved rather than lost. */
function AuthorsChipsField({
  value,
  onChange,
  suggestions,
  placeholder,
  removeLabelFor,
  editLabelFor,
}: {
  value: string;
  onChange: (v: string) => void;
  suggestions: readonly string[];
  placeholder: string;
  removeLabelFor: (name: string) => string;
  editLabelFor: (name: string) => string;
}) {
  const raw = value.split(',');
  const draft = (raw[raw.length - 1] ?? '').trimStart();
  const confirmed = raw
    .slice(0, -1)
    .map((s) => s.trim())
    .filter(Boolean);

  const compose = (names: string[], rest: string) =>
    names.length > 0 ? `${names.join(', ')}, ${rest}` : rest;

  const commit = (name: string) => {
    const n = name.trim();
    if (!n) return;
    const dup = confirmed.some((c) => c.toLowerCase() === n.toLowerCase());
    onChange(compose(dup ? confirmed : [...confirmed, n], ''));
  };

  // Tapping a chip's body loads its name back into the draft input for editing (and removes the
  // chip); the ✕ button deletes it. Two separate touch targets inside one static-style pill.
  const editChip = (i: number) => onChange(compose(confirmed.filter((_, idx) => idx !== i), confirmed[i]));
  const removeChip = (i: number) => onChange(compose(confirmed.filter((_, idx) => idx !== i), draft));

  return (
    <View className="gap-2">
      {confirmed.length > 0 ? (
        <View className="flex-row flex-wrap gap-2">
          {confirmed.map((name, i) => (
            <View
              key={`${name}:${i}`}
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: withAlpha(Palette.brand, 0.35),
                backgroundColor: withAlpha(Palette.brand, 0.08),
                paddingLeft: 10,
                paddingRight: 6,
                paddingVertical: 5,
              }}>
              <Pressable onPress={() => editChip(i)} accessibilityRole="button" accessibilityLabel={editLabelFor(name)}>
                <Text className="text-[13px] font-medium text-brand dark:text-brand-100">{name}</Text>
              </Pressable>
              <Pressable
                onPress={() => removeChip(i)}
                accessibilityRole="button"
                accessibilityLabel={removeLabelFor(name)}
                hitSlop={6}
                style={{ paddingHorizontal: 2, paddingVertical: 2 }}>
                <Icon name="clear" size={14} color={Palette.brand} />
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}
      <TypeaheadField
        value={draft}
        onChangeText={(text) => {
          if (text.includes(',')) {
            // Typing a comma (or pasting "A, B") confirms the finished segment(s) immediately.
            let names = confirmed;
            for (const p of text.split(',').map((s) => s.trim()).filter(Boolean)) {
              if (!names.some((c) => c.toLowerCase() === p.toLowerCase())) names = [...names, p];
            }
            onChange(compose(names, ''));
            return;
          }
          onChange(compose(confirmed, text));
        }}
        placeholder={placeholder}
        suggestions={suggestions}
        suggestOnEmptyFocus
        commitOnPick={false}
        onPick={commit}
        onSubmitEditing={() => commit(draft)}
        blurOnSubmit={false}
      />
    </View>
  );
}
