import { CameraView, scanFromURLAsync, useCameraPermissions } from 'expo-camera';
import * as ImagePicker from 'expo-image-picker';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, Text, Vibration, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Palette, withAlpha } from '@/constants/theme';
import { ISBN_BARCODE_TYPES, scanImageMultiPass } from '@/lib/barcodeScan';
import { showToast } from '@/lib/toast';
import { isbn13Schema, safeParse } from '@/lib/validate';

// Native live barcode scanning via expo-camera (works in Expo Go). Continuous: keeps the
// camera mounted and fires onDetected repeatedly, throttled to once per ~1.5s. Only valid
// ISBN-13 codes are accepted (ignores price/non-book barcodes).
//
// Two reliability features that landed after "scanner can't see corner barcodes" bug:
//   1. autofocus="on" — continuous AF so a barcode that drifts in from the side stays sharp
//      instead of locking to whatever was centred when the camera mounted.
//   2. Pick-image path runs `scanImageMultiPass` — full-frame attempt, then five ROI tile
//      crops if the first miss. Mirrors what TikTok / WeChat / Google Lens do internally,
//      and is the only way MLKit reliably finds a barcode in a 3000×4000 photo's corner.
//
// Detection feedback: every accepted code triggers a short vibration + a green pulse on the
// viewfinder frame. Without it the camera looks frozen for the 200-800 ms it takes the
// lookup/navigation to land, which users read as "the scanner didn't see it".

// Success green for the reticle pulse — brighter than Palette.brand because it has to read
// against a live camera feed, not the app's paper background.
const DETECT_GREEN = Palette.success;
const RETICLE_IDLE = withAlpha(Palette.white, 0.7);

export function Scanner({ onDetected }: { onDetected: (code: string) => void }) {
  const { t } = useTranslation();
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  // Throttle per code so two different ISBNs scanned back-to-back BOTH fire; only same-code repeats
  // within the window are silenced (the camera re-reads the same frame several times per second).
  const lastFire = useRef<{ code: string; at: number } | null>(null);

  // 0 = idle, 1 = just detected. Drives the green pulse overlay's opacity + scale pop.
  // The white base frame is a plain static View — its visibility must never depend on a
  // worklet applying styles (a silently-failing animated borderColor leaves a black border
  // on a black camera feed, i.e. no reticle at all).
  const pulse = useSharedValue(0);
  const pulseStyle = useAnimatedStyle(() => ({
    opacity: pulse.value,
    transform: [{ scale: 1 + pulse.value * 0.04 }],
  }));

  function detectFeedback() {
    Vibration.vibrate(40);
    pulse.value = withSequence(withTiming(1, { duration: 80 }), withTiming(0, { duration: 280 }));
  }

  if (!permission) return <View className="flex-1 bg-paper dark:bg-paper-dark" />;

  if (!permission.granted) {
    return (
      <View className="flex-1 items-center justify-center gap-3 bg-paper p-8 dark:bg-paper-dark">
        <Text className="text-center text-ink-soft dark:text-neutral-400">{t('scan.permissionNeeded')}</Text>
        <Button title={t('scan.grantCamera')} onPress={requestPermission} />
      </View>
    );
  }

  async function pickPhoto() {
    const res = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 1 });
    if (res.canceled || !res.assets?.length) return;
    const asset = res.assets[0];
    try {
      const hit = await scanImageMultiPass({
        uri: asset.uri,
        width: asset.width,
        height: asset.height,
        scanFromURL: scanFromURLAsync,
      });
      if (hit) {
        detectFeedback();
        onDetected(hit);
        return;
      }
      showToast({ message: t('scan.noBarcode') });
    } catch {
      showToast({ message: t('scan.noBarcode') });
    }
  }

  return (
    <View className="flex-1 bg-black">
      <CameraView
        style={{ flex: 1 }}
        enableTorch={torch}
        // Continuous AF so a barcode held off-centre still resolves sharp. expo-camera's
        // default focus mode locks once after mount; on long sessions or when the user
        // pans, the corner of the frame goes soft and MLKit silently drops the decode.
        autofocus="on"
        barcodeScannerSettings={{ barcodeTypes: [...ISBN_BARCODE_TYPES] }}
        onBarcodeScanned={({ data }: { data: string }) => {
          const r = safeParse(isbn13Schema, data); // ignores price/supplemental/non-book codes
          if (!r.success) return;
          const code = r.output;
          const now = Date.now();
          if (lastFire.current && lastFire.current.code === code && now - lastFire.current.at < 1500) return;
          lastFire.current = { code, at: now };
          detectFeedback();
          onDetected(code);
        }}
      />

      {/* Viewfinder frame — intentionally large so users know off-centre is OK. The static
          white frame is always visible; the green Animated.View on top fades in + pops 4%
          when a code is accepted (DETECT_GREEN pulse). Static styles only — NativeWind
          className on Animated.View gets stripped (pit-nativewind-reanimated-classname-strip). */}
      <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
        <View style={styles.reticle}>
          <Animated.View style={[styles.reticlePulse, pulseStyle]} />
        </View>
      </View>

      {/* Torch toggle */}
      <Pressable
        onPress={() => setTorch((v) => !v)}
        accessibilityRole="button"
        accessibilityLabel="Torch"
        className="absolute right-5 top-5 h-11 w-11 items-center justify-center rounded-full bg-black/55 active:opacity-70">
        <Icon name={torch ? 'flashlight' : 'flashOff'} size={22} color={Palette.white} />
      </Pressable>

      <View className="absolute inset-x-0 bottom-10 items-center gap-3 px-6">
        <Text className="rounded-full bg-black/60 px-4 py-2 text-center text-white">{t('scan.cameraHint')}</Text>
        <Pressable
          onPress={pickPhoto}
          accessibilityRole="button"
          className="flex-row items-center gap-2 rounded-full bg-white/90 px-4 py-2 active:opacity-80">
          <Icon name="image" size={18} color={Palette.ink} />
          <Text className="font-semibold text-ink">{t('scan.pickImage')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = {
  reticle: {
    height: 192,
    width: 320,
    borderRadius: 16,
    borderWidth: 2,
    borderColor: RETICLE_IDLE,
  },
  // Sits exactly on top of the base frame (inset by -borderWidth so the thicker green
  // border covers the white one during the pulse).
  reticlePulse: {
    position: 'absolute' as const,
    top: -2,
    left: -2,
    right: -2,
    bottom: -2,
    borderRadius: 16,
    borderWidth: 3,
    borderColor: DETECT_GREEN,
    opacity: 0,
  },
};
