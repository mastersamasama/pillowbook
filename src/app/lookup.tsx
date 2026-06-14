import { Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, ScrollView, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ShelfPicker } from '@/components/ShelfPicker';
import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Palette, withAlpha } from '@/constants/theme';
import { useBookshelves, useLockedShelves, useQuickAdd } from '@/db/hooks';
import {
  createBook,
  deleteBook,
  ensureAuthorByName,
  findBookByIsbn,
  setLockedShelves,
  setQuickAdd,
} from '@/db/store';
import { useValidatedInput } from '@/hooks/useValidatedInput';
import { type LookupResult, lookupBooks, resultToBookFields } from '@/lib/bookProviders';
import { showToast } from '@/lib/toast';
import { lookupQuerySchema, safeParse } from '@/lib/validate';

export default function LookupScreen() {
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const quickAdd = useQuickAdd();
  const lockedShelfIds = useLockedShelves();
  const shelves = useBookshelves();
  const { isbn, shelves: shelvesParam, shelf: shelfParam } = useLocalSearchParams<{
    isbn?: string;
    shelves?: string;
    shelf?: string; // back-compat single
  }>();
  // Per-session override: when the user came via Library `+` while a shelf filter was active,
  // the URL param carries that single shelf as the initial target. Otherwise we fall through to
  // the persisted default-shelves set. Edits on this screen ALWAYS persist to lockedShelfIds —
  // there is no separate Settings page anymore, so this screen is the single editor.
  const initialShelves = shelvesParam ? shelvesParam.split(',').filter(Boolean) : shelfParam ? [shelfParam] : null;
  const [targetShelves, setTargetShelvesLocal] = useState<string[]>(initialShelves ?? lockedShelfIds);

  // Keep local in sync when the persisted set changes from elsewhere (e.g. another screen edits).
  // Only adopt the persisted value if no URL override is active.
  useEffect(() => {
    if (initialShelves === null) setTargetShelvesLocal(lockedShelfIds);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lockedShelfIds.join(',')]);

  const targetShelfNames = targetShelves
    .map((id) => shelves.find((s) => s.id === id)?.name)
    .filter((n): n is string => Boolean(n));

  function commitShelves(next: string[]) {
    setTargetShelvesLocal(next);
    setLockedShelves(next);
  }

  function toggleShelfId(id: string) {
    const set = new Set(targetShelves);
    if (set.has(id)) set.delete(id);
    else set.add(id);
    commitShelves([...set]);
  }

  const [shelfPickerOpen, setShelfPickerOpen] = useState(false);
  const { value: q, setValue: setQ, result: validation, error: validationError, reset } =
    useValidatedInput(lookupQuerySchema);
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [searched, setSearched] = useState(false);
  const [results, setResults] = useState<LookupResult[]>([]);

  // Auto-search when arriving from the scanner with an ISBN. We still validate — defends
  // against a malformed `isbn` query param reaching the network layer.
  useEffect(() => {
    if (!isbn) return;
    setQ(isbn);
    const r = safeParse(lookupQuerySchema, isbn);
    if (r.success) void runLookup(r.output);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isbn]);

  function close() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  // Latest-wins guard: providers can't be aborted (the web path is JSONP), so each run gets a
  // sequence number and any response that isn't the newest is dropped instead of overwriting
  // the results of a later search.
  const lookupSeq = useRef(0);

  async function runLookup(term: string) {
    const mySeq = ++lookupSeq.current;
    setLoading(true);
    setNotice(null);
    setResults([]);
    setSearched(true);
    try {
      const res = await lookupBooks(term);
      if (mySeq !== lookupSeq.current) return; // superseded by a newer search
      setResults(res.results);
      if (res.notice) setNotice(res.notice);
      else if (res.results.length === 0) setNotice(t('lookup.noResults'));
    } catch {
      if (mySeq !== lookupSeq.current) return;
      setNotice(t('lookup.failed'));
    } finally {
      if (mySeq === lookupSeq.current) setLoading(false);
    }
  }

  async function onSearch() {
    if (loading) return; // double-tap guard — one lookup at a time
    setSubmitted(true);
    if (!validation?.success) return; // validator blocks the network request (D-001 payoff)
    await runLookup(validation.output);
  }

  function addResult(r: LookupResult) {
    const fields = resultToBookFields(r);
    // Skip if this ISBN is already in the library (no duplicate entries).
    const existing = findBookByIsbn(fields.isbn);
    if (existing) {
      showToast({ message: t('toast.alreadyInLibrary', { title: existing.title }) });
      return;
    }
    // Every added book inherits the target-shelves set (possibly empty).
    const shelfIds = [...targetShelves];
    if (quickAdd) {
      const authorIds = r.authors.map((name) => ensureAuthorByName(name).id);
      const created = createBook({ title: r.title, ...fields, authorIds, bookshelfIds: shelfIds });
      showToast({
        message: t('toast.added', { title: r.title }),
        actionLabel: t('toast.undo'),
        onAction: () => deleteBook(created.id),
      });
      setResults([]);
      reset();
      setSubmitted(false);
      setSearched(false);
    } else {
      router.replace({
        pathname: '/book/new',
        params: { data: JSON.stringify({ ...fields, authorsText: r.authors.join(', '), bookshelfIds: shelfIds }) },
      });
    }
  }

  return (
    <View className="flex-1 bg-paper dark:bg-paper-dark">
      <Stack.Screen
        options={{
          title: t('lookup.title'),
          headerLeft: () => (
            <Pressable
              onPress={close}
              accessibilityRole="button"
              accessibilityLabel={t('common.close')}
              className="px-2 active:opacity-60">
              <Icon name="back" size={24} color={Palette.brand} />
            </Pressable>
          ),
        }}
      />
      <ScrollView
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: insets.bottom + 48 }}
        keyboardShouldPersistTaps="handled">
        <Text className="font-serif text-2xl text-ink dark:text-ink-dark">{t('lookup.title')}</Text>
        <Text className="text-ink-soft dark:text-neutral-400">{t('lookup.subtitle')}</Text>

        {/* Add-time controls. Both bind to the same persisted settings used by Settings (now
            removed); editing here is the single source of truth. */}
        <View className="gap-2 rounded-2xl border border-black/5 bg-surface p-3 dark:border-white/5 dark:bg-surface-dark">
          {/* Quick-add Switch row. Per conv-prefer-static-pressable-for-layout-bearing-buttons,
              layout-bearing flex-row is built from a static-style <View>, not a className-only
              wrapper — keeps it column-safe on Android release. */}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingVertical: 4,
            }}>
            <Icon name="quickAdd" size={20} color={Palette.gold} />
            <View style={{ flex: 1 }}>
              <Text className="font-medium text-neutral-800 dark:text-neutral-100">{t('lookup.quickAdd')}</Text>
              <Text className="text-xs text-neutral-500 dark:text-neutral-400">
                {quickAdd ? t('lookup.quickAddOn') : t('lookup.quickAddOff')}
              </Text>
            </View>
            <Switch value={quickAdd} onValueChange={setQuickAdd} />
          </View>

          {/* Default-shelf picker trigger. Same static-style layout — chevron + label + chip count
              + open icon. Tap opens the multi-mode ShelfPicker bottom-sheet. */}
          <Pressable
            onPress={() => setShelfPickerOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={t('lookup.pickTargetShelves')}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 12,
              paddingVertical: 6,
              borderTopWidth: 1,
              borderTopColor: withAlpha(Palette.black, 0.05),
              paddingTop: 10,
            }}>
            <Icon name="bookmark" size={20} color={Palette.brand} />
            <View style={{ flex: 1 }}>
              <Text className="font-medium text-neutral-800 dark:text-neutral-100">{t('lookup.targetShelves')}</Text>
              <Text className="text-xs text-neutral-500 dark:text-neutral-400" numberOfLines={1}>
                {targetShelfNames.length === 0
                  ? t('lookup.targetShelvesNone')
                  : targetShelfNames.length === 1
                    ? targetShelfNames[0]
                    : t('lookup.targetShelvesSummary', {
                        first: targetShelfNames[0],
                        rest: targetShelfNames.length - 1,
                      })}
              </Text>
            </View>
            <Icon name="chevronRight" size={18} color={Palette.neutral} />
          </Pressable>
        </View>

        <View className="flex-row items-end gap-2">
          <Field
            value={q}
            onChangeText={(v) => {
              setQ(v);
              // Hide the error chrome the moment the user resumes editing — re-evaluating
              // continues silently in the background until they hit Search again.
              if (submitted) setSubmitted(false);
            }}
            placeholder={t('lookup.searchPlaceholder')}
            autoCapitalize="none"
            returnKeyType="search"
            onSubmitEditing={() => onSearch()}
            error={submitted ? validationError : null}
            className="flex-1"
          />
          <Button title={t('lookup.search')} onPress={() => onSearch()} loading={loading} />
        </View>

        <View className="flex-row gap-2">
          <Button
            title={t('lookup.scanBtn')}
            icon="scan"
            variant="secondary"
            onPress={() => router.push('/scan')}
            className="flex-1"
          />
          <Button
            title={t('lookup.enterManually')}
            icon="manual"
            variant="secondary"
            onPress={() =>
              router.replace(
                targetShelves.length > 0
                  ? { pathname: '/book/new', params: { data: JSON.stringify({ bookshelfIds: targetShelves }) } }
                  : '/book/new',
              )
            }
            className="flex-1"
          />
        </View>

        {notice ? (
          <View className="flex-row gap-2 rounded-xl bg-gold-100 p-3 dark:bg-neutral-800">
            <Icon name="info" size={18} color={Palette.goldDeep} />
            <Text className="flex-1 text-sm text-gold-600 dark:text-gold-100">{notice}</Text>
          </View>
        ) : null}

        {loading ? <ActivityIndicator color={Palette.brand} className="mt-4" /> : null}

        <View className="gap-2">
          {results.map((r, i) => (
            <Pressable
              key={`${r.isbn ?? r.title}-${i}`}
              onPress={() => addResult(r)}
              className="flex-row gap-3 rounded-2xl border border-neutral-200/60 bg-surface p-3 active:opacity-70 dark:border-neutral-800 dark:bg-surface-dark">
              <View className="h-[78px] w-[52px] items-center justify-center overflow-hidden rounded-md bg-neutral-200 dark:bg-neutral-800">
                {r.thumbnail ? (
                  <Image source={{ uri: r.thumbnail }} style={{ width: 52, height: 78 }} resizeMode="cover" />
                ) : (
                  <Icon name="book" size={20} color={Palette.neutral} />
                )}
              </View>
              <View className="flex-1">
                <Text numberOfLines={2} className="font-serif text-base font-semibold text-ink dark:text-ink-dark">
                  {r.title}
                </Text>
                {r.authors.length > 0 ? (
                  <Text numberOfLines={1} className="text-sm text-ink-soft dark:text-neutral-400">
                    {r.authors.join(', ')}
                  </Text>
                ) : null}
                <Text className="mt-0.5 text-xs text-neutral-400">
                  {[r.publisher, r.publishedDate, r.source].filter(Boolean).join(' · ')}
                </Text>
              </View>
              <View className="self-center">
                <Icon name="addCircle" size={26} color={Palette.brand} />
              </View>
            </Pressable>
          ))}
        </View>

        {searched && !loading && results.length === 0 ? (
          <View className="mt-6 items-center">
            <Icon name="search" size={40} color={Palette.neutral} />
            <Text className="mt-2 text-ink-soft dark:text-neutral-400">{t('lookup.noMatches')}</Text>
          </View>
        ) : null}
      </ScrollView>

      {shelfPickerOpen ? (
        <ShelfPicker
          mode="multi"
          selected={targetShelves}
          onToggle={toggleShelfId}
          onClose={() => setShelfPickerOpen(false)}
        />
      ) : null}
    </View>
  );
}
