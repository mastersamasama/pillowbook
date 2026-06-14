import Constants from 'expo-constants';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import { SectionLabel } from '@/components/ui/SectionLabel';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Select, SelectSheet } from '@/components/ui/Select';
import { SettingsRow } from '@/components/ui/SettingsRow';
import { Palette, withAlpha } from '@/constants/theme';
import {
  useCardFields,
  useCardPreset,
  useDatabase,
  useDefaultGroup,
  useDefaultSort,
  useLanguagePref,
  useThemePref,
} from '@/db/hooks';
import {
  resetAll,
  setCardPreset,
  setDefaultGroup,
  setDefaultSort,
  setLanguage,
  setThemePref,
  toggleCardField,
} from '@/db/store';
import { useThemeColors } from '@/hooks/useThemeColors';
import {
  type CardFields,
  type CardPreset,
  type GroupMode,
  type LanguagePref,
  type SortMode,
  type ThemePref,
} from '@/db/types';
import { exportBackup, importBackup } from '@/lib/backup';
import { enrichLibrary } from '@/lib/enrich';
import { clearLog, exportLog } from '@/lib/log';

// Language labels stay in their own language (endonyms) — a user lost in the wrong
// locale must still be able to find theirs.
const LANGS: { key: LanguagePref; label: string }[] = [
  { key: 'system', label: '' },
  { key: 'en', label: 'English' },
  { key: 'zh-Hans', label: '简体中文' },
  { key: 'zh-Hant', label: '繁體中文' },
  { key: 'es', label: 'Español' },
  { key: 'fr', label: 'Français' },
  { key: 'ru', label: 'Русский' },
  { key: 'hi', label: 'हिन्दी' },
  { key: 'th', label: 'ไทย' },
  { key: 'ko', label: '한국어' },
  { key: 'ja', label: '日本語' },
];

const SORTS: SortMode[] = ['title', 'added', 'published', 'rating'];
const GROUPS: GroupMode[] = ['author_series', 'author', 'series', 'shelf', 'read', 'genre', 'author_year', 'none'];
const THEMES: ThemePref[] = ['system', 'light', 'dark'];
const SORT_KEY: Record<SortMode, string> = {
  title: 'sortTitle',
  added: 'sortRecent',
  published: 'sortPublished',
  rating: 'sortRating',
};
const GROUP_KEY: Record<GroupMode, string> = {
  none: 'groupAll',
  author: 'groupAuthor',
  series: 'groupSeries',
  shelf: 'groupShelf',
  read: 'groupRead',
  author_series: 'groupAuthorSeries',
  genre: 'groupGenre',
  author_year: 'groupAuthorYear',
};
const THEME_KEY: Record<ThemePref, string> = {
  system: 'themeSystem',
  light: 'themeLight',
  dark: 'themeDark',
};
const CARD_PRESET_OPTIONS: CardPreset[] = ['detailed', 'standard', 'minimal', 'custom'];
const CARD_PRESET_KEY: Record<CardPreset, string> = {
  detailed: 'cardDetailed',
  standard: 'cardStandard',
  minimal: 'cardMinimal',
  custom: 'cardCustom',
};
const CARD_FIELD_KEYS: (keyof CardFields)[] = ['cover', 'authors', 'series', 'meta', 'rating', 'read', 'shelves'];
const CARD_FIELD_KEY: Record<keyof CardFields, string> = {
  cover: 'cardFieldCover',
  authors: 'cardFieldAuthors',
  series: 'cardFieldSeries',
  meta: 'cardFieldMeta',
  rating: 'cardFieldRating',
  read: 'cardFieldRead',
  shelves: 'cardFieldShelves',
};

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const db = useDatabase();
  const langPref = useLanguagePref();
  const defSort = useDefaultSort();
  const defGroup = useDefaultGroup();
  const themePref = useThemePref();
  const cardPreset = useCardPreset();
  const cardFields = useCardFields();
  const [confirmClearLog, setConfirmClearLog] = useState(false);
  const [groupSheetOpen, setGroupSheetOpen] = useState(false);
  const [langSheetOpen, setLangSheetOpen] = useState(false);
  const [clearSheetOpen, setClearSheetOpen] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [enriching, setEnriching] = useState(false);
  const [enrichProgress, setEnrichProgress] = useState<{ done: number; total: number } | null>(null);

  // Two-tap destructive confirm auto-disarms after 5 s — an armed "Confirm clear?" button
  // left behind by a hesitating user is a landmine for the next casual tap.
  useEffect(() => {
    if (!confirmClearLog) return;
    const id = setTimeout(() => setConfirmClearLog(false), 5000);
    return () => clearTimeout(id);
  }, [confirmClearLog]);

  /** Import replaces (json) or merges into (csv) the whole library — always confirm first.
   *  RN-web's Alert.alert is a silent no-op, so web goes through window.confirm instead. */
  function confirmImport(): Promise<boolean> {
    if (Platform.OS === 'web') return Promise.resolve(window.confirm(t('settings.importConfirm')));
    return new Promise((resolve) => {
      Alert.alert(t('settings.importData'), t('settings.importConfirm'), [
        { text: t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
        { text: t('settings.importData'), style: 'destructive', onPress: () => resolve(true) },
      ]);
    });
  }

  async function doImport() {
    if (!(await confirmImport())) return;
    const res = await importBackup();
    if (res.ok) {
      if (res.format === 'csv' && res.added) {
        setMsg(
          t('settings.importCsvDone', {
            books: res.added.books,
            shelves: res.added.bookshelves,
            authors: res.added.authors,
          }),
        );
      } else {
        setMsg(t('settings.importJsonDone', { books: res.books ?? 0 }));
      }
    } else if (res.error) setMsg(res.error);
  }

  async function doExport() {
    const res = await exportBackup();
    if (!res.ok) setMsg(t('settings.exportFailed'));
  }

  async function doExportLog() {
    await exportLog();
  }

  async function doClearLog() {
    if (confirmClearLog) {
      await clearLog();
      setConfirmClearLog(false);
      setMsg(t('settings.logCleared'));
    } else {
      setConfirmClearLog(true);
    }
  }

  async function doEnrich() {
    /* istanbul ignore next — re-entrancy guard; the second tap during in-flight resolves
       inside a different render cycle than the captured `enriching` closure so this branch
       is only reliably hit by the live UI. Covered by Playwright E2E. */
    if (enriching) return;
    setEnriching(true);
    setEnrichProgress({ done: 0, total: 0 });
    setMsg(null);
    try {
      const summary = await enrichLibrary({
        onProgress: (done, total) => setEnrichProgress({ done, total }),
      });
      if (summary.total === 0) {
        setMsg(t('settings.enrichNothing'));
      } else {
        setMsg(
          t('settings.enrichDone', {
            updated: summary.updated,
            total: summary.total,
            covers: summary.coversFilled,
            skipped: summary.skippedNoIsbn,
          }),
        );
      }
    } finally {
      setEnriching(false);
      setEnrichProgress(null);
    }
  }

  return (
    <View className="flex-1 bg-paper dark:bg-paper-dark">
    <ScrollView
      className="flex-1 bg-paper dark:bg-paper-dark"
      contentContainerStyle={{ padding: 16, gap: 16, paddingBottom: insets.bottom + 48 }}>
      {/* Theme — 3 mutually-exclusive choices = SegmentedControl, not loose chips. */}
      <View className="gap-2">
        <SectionLabel>{t('settings.theme')}</SectionLabel>
        <SegmentedControl
          accessibilityLabel={t('settings.theme')}
          options={THEMES.map((th) => ({ key: th, label: t('settings.' + THEME_KEY[th]) }))}
          value={themePref}
          onChange={(th) => setThemePref(th)}
        />
      </View>

      {/* Language — 11 options is far past SegmentedControl territory; single-select
          sheet (same Select/SelectSheet pair as grouping below). */}
      <View className="gap-2">
        <SectionLabel>{t('settings.language')}</SectionLabel>
        <Select
          accessibilityLabel={t('settings.language')}
          options={LANGS.map((l) => ({
            key: l.key,
            label: l.key === 'system' ? t('settings.languageSystem') : l.label,
          }))}
          value={langPref}
          onOpen={() => setLangSheetOpen(true)}
        />
      </View>

      {/* Shelves entry — pushes to dedicated subpage with full DnD list. */}
      <SettingsRow
        icon="shelves"
        title={t('shelves.manage')}
        hint={t('shelves.manageHint', { count: db.bookshelves.length })}
        accessibilityLabel={t('shelves.manage')}
        onPress={() => router.push('/settings/shelves')}
      />

      {/* Library defaults */}
      <View className="gap-2">
        <SectionLabel>{t('settings.libraryDefaults')}</SectionLabel>
        <View className="gap-2 rounded-2xl border border-black/5 bg-surface p-4 dark:border-white/5 dark:bg-surface-dark">
          <Text className="text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('settings.defaultSort')}</Text>
          <SegmentedControl
            accessibilityLabel={t('settings.defaultSort')}
            options={SORTS.map((s) => ({ key: s, label: t('library.' + SORT_KEY[s]) }))}
            value={defSort}
            onChange={(s) => setDefaultSort(s)}
          />
          <Text className="mt-2 text-sm font-medium text-neutral-600 dark:text-neutral-300">{t('settings.defaultGroup')}</Text>
          {/* 8 options — too many for a segmented control; single-select sheet instead.
              The sheet itself mounts at screen root (below) so it anchors to the true
              screen bottom — see Select.tsx header for why RN Modal couldn't. */}
          <Select
            accessibilityLabel={t('settings.defaultGroup')}
            options={GROUPS.map((g) => ({ key: g, label: t('library.' + GROUP_KEY[g]) }))}
            value={defGroup}
            onOpen={() => setGroupSheetOpen(true)}
          />
        </View>
      </View>

      {/* Book-card density: preset macros + per-field switches. The switches only show for
          'custom' — presets cover the common cases without 7 rows of toggles in the way;
          any switch flip lands the user in 'custom' (handled by toggleCardField). */}
      <View className="gap-2">
        <SectionLabel>{t('settings.cardDisplay')}</SectionLabel>
        <View className="gap-2 rounded-2xl border border-black/5 bg-surface p-4 dark:border-white/5 dark:bg-surface-dark">
          <SegmentedControl
            accessibilityLabel={t('settings.cardDisplay')}
            options={CARD_PRESET_OPTIONS.map((p) => ({ key: p, label: t('settings.' + CARD_PRESET_KEY[p]) }))}
            value={cardPreset}
            onChange={(p) => setCardPreset(p)}
          />
          {cardPreset === 'custom'
            ? CARD_FIELD_KEYS.map((f) => (
                <View
                  key={f}
                  style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 2 }}>
                  <Text className="text-sm text-neutral-700 dark:text-neutral-200">
                    {t('settings.' + CARD_FIELD_KEY[f])}
                  </Text>
                  <Switch
                    value={cardFields[f]}
                    onValueChange={() => toggleCardField(f)}
                    accessibilityLabel={t('settings.' + CARD_FIELD_KEY[f])}
                    trackColor={{ true: withAlpha(Palette.brand, 0.5), false: undefined }}
                    thumbColor={cardFields[f] ? Palette.brand : undefined}
                  />
                </View>
              ))
            : null}
        </View>
      </View>

      {/* Backup */}
      <View className="gap-2">
        <SectionLabel>{t('settings.backup')}</SectionLabel>
        <SettingsRow icon="export" title={t('settings.exportData')} onPress={doExport} accessory="none" />
        <SettingsRow
          icon="import"
          title={t('settings.importData')}
          hint={t('settings.importDataHint')}
          onPress={doImport}
          accessory="none"
        />
        <Text className="text-xs text-neutral-400">{t('settings.backupHint')}</Text>
        {msg ? <Text className="text-sm text-brand dark:text-brand-100">{msg}</Text> : null}
      </View>

      {/* Data */}
      <View className="gap-2">
        <SectionLabel>{t('settings.data')}</SectionLabel>
        <SettingsRow
          icon="enrich"
          iconColor={Palette.gold}
          title={
            enriching && enrichProgress
              ? t('settings.enriching', { done: enrichProgress.done, total: enrichProgress.total })
              : t('settings.enrich')
          }
          onPress={doEnrich}
          disabled={enriching}
          accessibilityLabel={t('settings.enrich')}
          accessory="none"
        />
        <Text className="px-1 text-xs text-neutral-400">{t('settings.enrichHint')}</Text>
        <SettingsRow
          icon="delete"
          iconColor={Palette.danger}
          title={t('settings.clearData')}
          titleClassName="font-medium text-red-600"
          onPress={() => setClearSheetOpen(true)}
          accessory="none"
        />
      </View>

      {/* Diagnostics — crash log capture. The ring buffer behind logError() persists to
          AsyncStorage so a fatal can still be exported on next launch. */}
      <View className="gap-2">
        <SectionLabel>{t('settings.diagnostics')}</SectionLabel>
        <SettingsRow
          icon="export"
          iconColor={Palette.gold}
          title={t('settings.exportLog')}
          hint={t('settings.exportLogHint')}
          onPress={doExportLog}
          accessibilityLabel={t('settings.exportLog')}
          accessory="none"
        />
        <SettingsRow
          icon="delete"
          iconColor={Palette.neutral}
          title={confirmClearLog ? t('settings.clearLogConfirm') : t('settings.clearLog')}
          titleClassName="font-medium text-neutral-700 dark:text-neutral-200"
          onPress={doClearLog}
          accessibilityLabel={t('settings.clearLog')}
          accessory="none"
        />
      </View>

      {/* About — version + license only. Source of version: app.json (expo.version), reachable
          via Constants.expoConfig at runtime. */}
      <View className="gap-2">
        <SectionLabel>{t('settings.about')}</SectionLabel>
        <View className="gap-1 rounded-2xl border border-black/5 bg-surface p-4 dark:border-white/5 dark:bg-surface-dark">
          <Text className="text-base font-medium text-neutral-800 dark:text-neutral-100">
            {t('settings.version', { version: Constants.expoConfig?.version ?? '—' })}
          </Text>
          <Text className="text-xs text-neutral-500 dark:text-neutral-400">
            {t('settings.license')}
          </Text>
        </View>
      </View>
    </ScrollView>
      {groupSheetOpen ? (
        <SelectSheet
          title={t('settings.defaultGroup')}
          options={GROUPS.map((g) => ({ key: g, label: t('library.' + GROUP_KEY[g]) }))}
          value={defGroup}
          onChange={(g) => setDefaultGroup(g)}
          onClose={() => setGroupSheetOpen(false)}
        />
      ) : null}
      {langSheetOpen ? (
        <SelectSheet
          title={t('settings.language')}
          options={LANGS.map((l) => ({
            key: l.key,
            label: l.key === 'system' ? t('settings.languageSystem') : l.label,
          }))}
          value={langPref}
          onChange={(l) => setLanguage(l)}
          onClose={() => setLangSheetOpen(false)}
        />
      ) : null}
      {clearSheetOpen ? (
        <ConfirmClearDialog
          count={db.books.length}
          onConfirm={() => void resetAll()}
          onClose={() => setClearSheetOpen(false)}
        />
      ) : null}
    </View>
  );
}

interface ConfirmClearDialogProps {
  /** Current book count — the user must type it back to arm the delete button. */
  count: number;
  onConfirm: () => void;
  onClose: () => void;
}

// Type-to-confirm destructive dialog (GitHub-repo-delete pattern): typing the exact library
// size both proves intent and makes the scale of the loss explicit. Deliberately a CENTERED
// card anchored to the top third, NOT a bottom sheet: the edge-to-edge window ignores
// adjustResize, so a bottom-anchored sheet with an autoFocus input ends up fully under the
// IME (verified on API 33 — uiautomator placed the sheet at y>1800 with the keyboard window
// over it). The top third is the one region the keyboard can never cover.
function ConfirmClearDialog({ count, onConfirm, onClose }: ConfirmClearDialogProps) {
  const { t } = useTranslation();
  const { dark, ink } = useThemeColors();
  const [input, setInput] = useState('');
  const armed = input.trim() === String(count);
  return (
    <View className="absolute inset-0">
      <Animated.View entering={FadeIn.duration(160)} exiting={FadeOut.duration(140)} className="absolute inset-0">
        <Pressable onPress={onClose} accessibilityLabel={t('common.cancel')} className="h-full w-full bg-black/40" />
      </Animated.View>
      <Animated.View
        entering={FadeIn.duration(180)}
        exiting={FadeOut.duration(140)}
        style={{
          position: 'absolute',
          left: 24,
          right: 24,
          top: '13%',
          borderRadius: 24,
          backgroundColor: dark ? Palette.surfaceDark : Palette.surface,
        }}>
        <View style={{ padding: 16, gap: 10 }}>
          <Text className="font-serif text-lg font-bold text-red-600">{t('settings.clearTypeTitle')}</Text>
          <Text className="text-sm text-neutral-600 dark:text-neutral-300">
            {t('settings.clearTypePrompt', { count })}
          </Text>
          <TextInput
            value={input}
            onChangeText={setInput}
            keyboardType="number-pad"
            autoFocus
            placeholder={t('settings.clearTypePlaceholder')}
            placeholderTextColor={Palette.neutral}
            accessibilityLabel={t('settings.clearTypePlaceholder')}
            style={{
              borderRadius: 12,
              borderWidth: 1,
              borderColor: withAlpha(dark ? Palette.white : Palette.black, 0.12),
              paddingHorizontal: 12,
              paddingVertical: 10,
              fontSize: 16,
              color: ink,
            }}
          />
          <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel={t('common.cancel')}
              style={{ paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12 }}>
              <Text className="font-medium text-neutral-600 dark:text-neutral-300">{t('common.cancel')}</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                /* istanbul ignore else — button is visually disabled when not armed */
                if (armed) {
                  onConfirm();
                  onClose();
                }
              }}
              disabled={!armed}
              accessibilityRole="button"
              accessibilityState={{ disabled: !armed }}
              accessibilityLabel={t('common.delete')}
              style={{
                paddingHorizontal: 16,
                paddingVertical: 10,
                borderRadius: 12,
                backgroundColor: armed ? Palette.danger : withAlpha(Palette.danger, 0.3),
              }}>
              <Text className="font-semibold text-white">{t('common.delete')}</Text>
            </Pressable>
          </View>
        </View>
      </Animated.View>
    </View>
  );
}
