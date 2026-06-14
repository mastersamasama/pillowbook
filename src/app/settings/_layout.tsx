import { Stack, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Pressable } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Palette } from '@/constants/theme';
import { useThemeColors } from '@/hooks/useThemeColors';

// Always-available back control. expo-router's default back arrow hides itself when there's
// no canGoBack (e.g. user directly navigates to /settings or /settings/shelves via URL/reload).
// We render our own so the affordance never disappears: prefer history pop, else replace.
function BackButton({ to }: { to: string }) {
  const router = useRouter();
  return (
    <Pressable
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      onPress={() => (router.canGoBack() ? router.back() : router.replace(to as never))}
      accessibilityRole="button"
      accessibilityLabel="Go back"
      className="px-2 active:opacity-60">
      <Icon name="back" size={24} color={Palette.brand} />
    </Pressable>
  );
}

export default function SettingsLayout() {
  const { t } = useTranslation();
  const { headerBg, headerTint } = useThemeColors();
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: headerBg },
        headerTintColor: headerTint,
        headerTitleStyle: { fontWeight: '700', fontFamily: 'Georgia' },
        contentStyle: { backgroundColor: headerBg },
        headerShadowVisible: false,
        headerBackTitle: '',
      }}>
      <Stack.Screen
        name="index"
        options={{
          title: t('tabs.settings'),
          headerLeft: () => <BackButton to="/" />,
        }}
      />
      <Stack.Screen
        name="shelves"
        options={{
          title: t('shelves.manage'),
          headerLeft: () => <BackButton to="/settings" />,
        }}
      />
    </Stack>
  );
}
