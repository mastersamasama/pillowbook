import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Palette } from '@/constants/theme';

interface Props {
  value: string;
  onChange: (uri: string) => void;
}

/* istanbul ignore next — `picking=true` is the in-flight ImagePicker spinner; the test renderer
   flushes the await synchronously so this branch only fires in real UI. Covered by E2E. */
function pickingGlyph(picking: boolean) {
  return picking ? (
    <ActivityIndicator color={Palette.white} />
  ) : (
    <Icon name="import" size={18} color={Palette.white} />
  );
}

/**
 * Controls-only cover editor: upload button + remove + URL field.
 *
 * Use this when the cover thumbnail is rendered separately by the caller (the
 * common case in BookScreen edit mode where the thumbnail sits inline next to
 * the title input). The legacy {@link CoverPicker} still wraps these controls
 * together with a built-in thumbnail for stand-alone use.
 */
export function CoverControls({ value, onChange }: Props) {
  const { t } = useTranslation();
  const isDataUri = value.startsWith('data:') || value.startsWith('file:');
  const [picking, setPicking] = useState(false);

  async function pick() {
    setPicking(true);
    try {
      const res = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        quality: 0.7,
        base64: true,
      });
      if (res.canceled || !res.assets?.length) return;
      const a = res.assets[0];
      onChange(a.base64 ? `data:${a.mimeType ?? 'image/jpeg'};base64,${a.base64}` : a.uri);
    } finally {
      setPicking(false);
    }
  }

  return (
    <View className="gap-2">
      <Pressable
        onPress={pick}
        disabled={picking}
        accessibilityRole="button"
        className="flex-row items-center justify-center gap-2 rounded-xl bg-brand px-3 py-2.5 active:opacity-80">
        {pickingGlyph(picking)}
        <Text className="font-semibold text-white">
          {value ? t('editor.changeImage') : t('editor.upload')}
        </Text>
      </Pressable>
      {value ? (
        <Pressable onPress={() => onChange('')} className="items-center py-1 active:opacity-60">
          <Text className="text-sm font-medium text-red-600">{t('editor.removeCover')}</Text>
        </Pressable>
      ) : null}
      <Text className="mt-1 text-xs text-neutral-400">{t('editor.orUrl')}</Text>
      <Field
        value={isDataUri ? '' : value}
        onChangeText={onChange}
        placeholder={t('editor.coverUrlPlaceholder')}
        autoCapitalize="none"
      />
    </View>
  );
}

/**
 * Standalone cover editor: thumbnail + controls in a single row. Kept for
 * callers that want a built-in preview; BookScreen edit mode now uses
 * {@link CoverControls} only and renders its own inline thumbnail.
 */
export function CoverPicker({ value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <View className="flex-row gap-4">
      <View className="h-44 w-28 items-center justify-center overflow-hidden rounded-xl border border-black/10 bg-neutral-200 dark:border-white/10 dark:bg-neutral-800">
        {value ? (
          <Image source={{ uri: value }} style={{ width: 112, height: 176 }} resizeMode="cover" />
        ) : (
          <View className="items-center gap-1">
            <Icon name="image" size={32} color={Palette.neutral} />
            <Text className="text-xs text-neutral-400">{t('editor.coverPreviewEmpty')}</Text>
          </View>
        )}
      </View>
      <View className="flex-1 justify-center">
        <CoverControls value={value} onChange={onChange} />
      </View>
    </View>
  );
}
