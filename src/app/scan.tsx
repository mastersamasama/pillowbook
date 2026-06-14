import { Stack, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Platform, Pressable, Text, View } from 'react-native';

import { Scanner } from '@/components/Scanner';
import { Palette, withAlpha } from '@/constants/theme';
import { useLockedShelves, useQuickAdd } from '@/db/hooks';
import { createBook, deleteBook, ensureAuthorByName, findBookByIsbn } from '@/db/store';
import { lookupBooks, resultToBookFields } from '@/lib/bookProviders';
import { normalizeIsbn } from '@/lib/isbn';
import { showToast } from '@/lib/toast';

export default function ScanScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const quickAdd = useQuickAdd();
  const lockedShelfIds = useLockedShelves();
  const [count, setCount] = useState(0);
  const recent = useRef<{ code: string; at: number } | null>(null);
  // One lookup at a time: while a fetch is in flight (plus a short cool-down after it
  // settles) every new detection is dropped. Without this, sweeping the camera across a
  // shelf spawns concurrent lookups whose results pop in one after another.
  const busy = useRef(false);
  const [fetching, setFetching] = useState(false);

  function leave() {
    if (router.canGoBack()) router.back();
    else router.replace('/');
  }

  async function handleDetected(rawCode: string) {
    // Normalize once at the funnel so dedupe + URL params + downstream lookups are all consistent
    // regardless of whether the upstream Scanner already normalized (native does; web should but
    // we don't rely on it).
    const code = normalizeIsbn(rawCode);
    // Web = single still image → keep the review flow (route to lookup, which auto-searches).
    if (Platform.OS === 'web') {
      router.replace({ pathname: '/lookup', params: { isbn: code } });
      return;
    }
    // Native = continuous live scanning. Drop everything while a lookup is in flight.
    if (busy.current) return;
    // Dedupe the same barcode within a short window since the camera re-reads it every frame.
    const now = Date.now();
    if (recent.current && recent.current.code === code && now - recent.current.at < 2500) return;
    // Tentatively record this code so the camera's next 60fps re-read of the same frame is
    // silenced. We will CLEAR this on lookup failure so the user can retry the same code
    // immediately instead of waiting 2.5s.
    recent.current = { code, at: now };
    // Skip books already in the library (no duplicates from re-scanning the same spine).
    const dup = findBookByIsbn(code);
    if (dup) {
      showToast({ message: t('toast.alreadyInLibrary', { title: dup.title }) });
      return;
    }
    busy.current = true;
    setFetching(true);
    try {
      const res = await lookupBooks(code);
      const r = res.results[0];
      if (!r) {
        // No match — let the user retry the same spine immediately.
        recent.current = null;
        showToast({ message: t('lookup.noResults') });
        return;
      }
      const fields = resultToBookFields(r);
      // quickAdd OFF — route to editor pre-filled. The camera modal is replaced so the user
      // can save (or discard) and continue. Honour the persisted default-shelves set so the
      // editor opens with those shelves checked.
      if (!quickAdd) {
        router.replace({
          pathname: '/book/new',
          params: {
            data: JSON.stringify({
              ...fields,
              isbn: code,
              authorsText: r.authors.join(', '),
              bookshelfIds: [...lockedShelfIds],
            }),
          },
        });
        return;
      }
      // quickAdd ON — create immediately, stay on the camera for the next scan.
      const authorIds = r.authors.map((name) => ensureAuthorByName(name).id);
      const created = createBook({
        title: r.title,
        ...fields,
        authorIds,
        bookshelfIds: [...lockedShelfIds],
      });
      setCount((c) => c + 1);
      showToast({
        message: t('toast.added', { title: r.title }),
        actionLabel: t('toast.undo'),
        onAction: () => {
          deleteBook(created.id);
          setCount((c) => Math.max(0, c - 1));
        },
      });
    } catch {
      // Network/CORS/quota burst — clear so a retry of the same spine isn't silenced by the
      // dedupe window.
      recent.current = null;
      showToast({ message: t('lookup.failed') });
    } finally {
      setFetching(false);
      // Short cool-down before accepting the next detection: gives the toast a beat to land
      // and stops the camera's next frame from immediately re-firing.
      setTimeout(() => {
        busy.current = false;
      }, 800);
    }
  }

  return (
    <>
      <Stack.Screen
        options={{
          title: count > 0 ? t('scan.sessionCount', { n: count }) : t('scan.title'),
          presentation: 'modal',
          headerLeft: () => (
            <Pressable
              onPress={leave}
              accessibilityRole="button"
              accessibilityLabel={count > 0 ? t('scan.done') : t('scan.cancel')}
              className="px-2 active:opacity-60">
              <Text className="text-base font-semibold text-brand">{count > 0 ? t('scan.done') : t('scan.cancel')}</Text>
            </Pressable>
          ),
          headerRight: () => (
            <Pressable
              onPress={() => router.replace('/lookup')}
              accessibilityRole="button"
              className="px-2 active:opacity-60">
              <Text className="text-sm font-medium text-brand">{t('scan.typeIsbn')}</Text>
            </Pressable>
          ),
        }}
      />
      <Scanner onDetected={handleDetected} />
      {fetching ? (
        <View
          pointerEvents="none"
          style={{ position: 'absolute', bottom: 56, left: 0, right: 0, alignItems: 'center' }}>
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
              borderRadius: 999,
              backgroundColor: withAlpha(Palette.black, 0.65),
              paddingHorizontal: 14,
              paddingVertical: 8,
            }}>
            <ActivityIndicator size="small" color={Palette.white} />
            <Text style={{ color: Palette.white, fontSize: 13, fontWeight: '500' }}>{t('common.loading')}</Text>
          </View>
        </View>
      ) : null}
    </>
  );
}
