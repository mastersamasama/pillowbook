import { useState } from 'react';
import { Image, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '@/components/ui/Icon';

interface Props {
  uri: string;
  /** Saves the image to the device library; returns whether it succeeded (parent shows the toast). */
  onDownload: () => void | Promise<void>;
  onClose: () => void;
  closeLabel: string;
  downloadLabel: string;
}

// Full-screen cover viewer rendered as a screen-root absolute overlay — NOT a <Modal>. On RN 0.85
// (Expo SDK 56) Android, a transparent Modal window floats above the navigation bar
// (pit-2026-06-rn085-modal-android-bottom-sheet-floating); an in-tree absolute overlay covers the
// whole screen cleanly. Static styles throughout (conv-prefer-static-pressable-for-layout-bearing-*).
export function ImageViewer({ uri, onDownload, onClose, closeLabel, downloadLabel }: Props) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);

  const handleDownload = async () => {
    if (busy) return;
    setBusy(true);
    try {
      await onDownload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, zIndex: 50, backgroundColor: 'rgba(0,0,0,0.94)' }}>
      {/* Tap anywhere on the backdrop to dismiss. */}
      <Pressable style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} onPress={onClose} accessibilityRole="button" accessibilityLabel={closeLabel} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 }} pointerEvents="box-none">
        <Image source={{ uri }} style={{ width: '100%', height: '85%' }} resizeMode="contain" />
      </View>
      {/* Top control bar — close + download. */}
      <View
        style={{
          position: 'absolute',
          top: insets.top + 8,
          right: 12,
          flexDirection: 'row',
          alignItems: 'center',
          gap: 8,
        }}>
        <Pressable
          onPress={handleDownload}
          accessibilityRole="button"
          accessibilityLabel={downloadLabel}
          style={{ height: 44, width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)' }}>
          <Icon name="download" size={22} color="#ffffff" />
        </Pressable>
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel={closeLabel}
          style={{ height: 44, width: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.14)' }}>
          <Icon name="close" size={24} color="#ffffff" />
        </Pressable>
      </View>
    </View>
  );
}
