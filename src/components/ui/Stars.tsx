import { Pressable, View } from 'react-native';

import { Icon } from '@/components/ui/Icon';
import { Palette } from '@/constants/theme';

interface Props {
  value: number; // 0..5
  onChange?: (v: number) => void;
  size?: number;
}

export function Stars({ value, onChange, size = 20 }: Props) {
  return (
    <View className="flex-row">
      {[1, 2, 3, 4, 5].map((n) => {
        const filled = n <= Math.round(value);
        const star = (
          <Icon
            name="star"
            size={size}
            color={filled ? Palette.gold : Palette.neutral}
            fill={filled ? Palette.gold : 'none'}
          />
        );
        if (!onChange) return <View key={n} className="pr-0.5">{star}</View>;
        return (
          <Pressable key={n} onPress={() => onChange(n === value ? 0 : n)} className="pr-1 active:opacity-60">
            {star}
          </Pressable>
        );
      })}
    </View>
  );
}
