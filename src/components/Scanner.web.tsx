import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Image, Pressable, Text, View } from 'react-native';

import { Button } from '@/components/ui/Button';
import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Palette } from '@/constants/theme';
import { isbn13Schema, safeParse } from '@/lib/validate';

// Web barcode scanning from a still image. Uses the native BarcodeDetector when present,
// otherwise the pure-JS @zxing decoder (works in every browser).
export function Scanner({ onDetected }: { onDetected: (code: string) => void }) {
  const { t } = useTranslation();
  const [url, setUrl] = useState('');
  const [preview, setPreview] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function detectFrom(src: string) {
    setError(null);
    setBusy(true);
    try {
      let normalized: string | undefined;
      const BD = (globalThis as any).BarcodeDetector;
      if (BD) {
        const img = new (window as any).Image();
        img.crossOrigin = 'anonymous';
        img.src = src;
        await img.decode();
        const codes = await new BD({ formats: ['ean_13', 'ean_8', 'upc_a', 'code_128'] }).detect(img);
        // Only accept ISBN-13 book barcodes — UPC-A / EAN-8 / CODE_128 garbage flowing through
        // would land on /lookup as a freetext search and pollute results.
        for (const c of codes) {
          const r = safeParse(isbn13Schema, c.rawValue);
          if (r.success) {
            normalized = r.output;
            break;
          }
        }
      } else {
        // TRY_HARDER + restricting to book barcode formats markedly improves still-image decoding.
        const hints = new Map();
        hints.set(DecodeHintType.TRY_HARDER, true);
        hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A]);
        const result = await new BrowserMultiFormatReader(hints).decodeFromImageUrl(src);
        const r = safeParse(isbn13Schema, result.getText());
        if (r.success) normalized = r.output;
      }
      if (normalized) onDetected(normalized);
      else setError(t('scan.noBarcode'));
    } catch {
      setError(t('scan.noBarcode'));
    } finally {
      setBusy(false);
    }
  }

  async function pick() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled || !res.assets?.length) return;
    setPreview(res.assets[0].uri);
    void detectFrom(res.assets[0].uri);
  }

  return (
    <View className="flex-1 gap-3 bg-paper p-4 dark:bg-paper-dark">
      <Pressable
        onPress={pick}
        className="flex-row items-center justify-center gap-2 rounded-xl bg-brand px-4 py-3 active:opacity-80">
        <Icon name="image" size={20} color={Palette.white} />
        <Text className="font-semibold text-white">{t('scan.pickImage')}</Text>
      </Pressable>

      <View className="flex-row items-end gap-2">
        <Field value={url} onChangeText={setUrl} placeholder={t('scan.urlPlaceholder')} autoCapitalize="none" className="flex-1" />
        <Button
          title={t('scan.detect')}
          variant="secondary"
          onPress={() => {
            if (url.trim()) {
              setPreview(url.trim());
              void detectFrom(url.trim());
            }
          }}
        />
      </View>

      {busy ? (
        <View className="flex-row items-center gap-2">
          <ActivityIndicator color={Palette.brand} />
          <Text className="text-ink-soft dark:text-neutral-400">{t('scan.scanning')}</Text>
        </View>
      ) : null}
      {error ? <Text className="text-red-500">{error}</Text> : null}

      {preview ? (
        <View className="mt-2 items-center">
          <Image source={{ uri: preview }} style={{ width: 220, height: 220 }} resizeMode="contain" />
        </View>
      ) : null}
    </View>
  );
}
