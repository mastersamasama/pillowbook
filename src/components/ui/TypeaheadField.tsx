// Field + inline suggestion list. The caller supplies the (already ranked) suggestion pool;
// the component filters by case-insensitive substring on the current text and shows the top
// matches as tappable rows directly under the input. Tapping a row commits it through the
// normal onChangeText path, so the host form logic never knows whether the user typed or
// picked.
//
// Suggestions render INLINE below the field (pushing content down) rather than as an
// absolute popover: inside RN ScrollViews an absolutely-positioned popover gets clipped by
// the scroll viewport and z-fights siblings. Inline is the robust mobile-form behavior.
//
// Wiring into the actual edit screens happens in the autocomplete-everywhere spec; this
// component plus its unit tests land first so each call site is a one-line swap from Field.

import { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Field } from '@/components/ui/Field';
import { Icon } from '@/components/ui/Icon';
import { Palette, withAlpha } from '@/constants/theme';

type FieldProps = React.ComponentProps<typeof Field>;

interface Props extends FieldProps {
  /** Ranked candidate pool (most relevant first). The component does the substring filter. */
  suggestions: readonly string[];
  /** Cap on rendered suggestions. Default 8. */
  maxSuggestions?: number;
  /** Called when the user picks a suggestion (after onChangeText fires with it). */
  onPick?: (value: string) => void;
  /** Filter string override. For multi-value fields ("A, B") pass just the segment being
   *  typed so suggestions match the current author, not the whole comma list. Defaults to
   *  the field's full value. */
  query?: string;
  /** When false the component does NOT call onChangeText with the picked suggestion —
   *  the host composes the final text in onPick (multi-value fields). Default true. */
  commitOnPick?: boolean;
  /** Show the top of the (already ranked) pool while the field is focused but EMPTY —
   *  lets relation-scoped pools (e.g. "series by this author") surface before any typing. */
  suggestOnEmptyFocus?: boolean;
}

const rowStyle = {
  flexDirection: 'row' as const,
  alignItems: 'center' as const,
  gap: 8,
  paddingHorizontal: 12,
  paddingVertical: 10,
};

export function TypeaheadField({
  suggestions,
  maxSuggestions = 8,
  onPick,
  query,
  commitOnPick = true,
  suggestOnEmptyFocus = false,
  value,
  onChangeText,
  onFocus,
  onBlur,
  ...rest
}: Props) {
  const [focused, setFocused] = useState(false);

  const matches = useMemo(() => {
    const q = (query ?? value ?? '').trim().toLowerCase();
    if (!q) return suggestOnEmptyFocus ? suggestions.slice(0, maxSuggestions) : [];
    const out: string[] = [];
    for (const s of suggestions) {
      const lower = s.toLowerCase();
      // Exact current text → nothing left to suggest.
      if (lower === q) continue;
      if (lower.includes(q)) out.push(s);
      if (out.length >= maxSuggestions) break;
    }
    return out;
  }, [suggestions, value, query, maxSuggestions, suggestOnEmptyFocus]);

  const show = focused && matches.length > 0;

  return (
    <View>
      <Field
        value={value}
        onChangeText={onChangeText}
        onFocus={(e) => {
          setFocused(true);
          onFocus?.(e);
        }}
        onBlur={(e) => {
          setFocused(false);
          onBlur?.(e);
        }}
        {...rest}
      />
      {show ? (
        <View
          className="mt-1 rounded-xl border border-black/5 bg-surface dark:border-white/5 dark:bg-surface-dark"
          style={{ overflow: 'hidden' }}>
          {matches.map((s) => (
            <Pressable
              key={s}
              // onPress (not onPressIn) fires AFTER blur on RN — but blur unmounts the row
              // before press completes on some platforms, so commit on pressIn instead.
              onPressIn={() => {
                if (commitOnPick) onChangeText?.(s);
                onPick?.(s);
                setFocused(false);
              }}
              accessibilityRole="button"
              accessibilityLabel={s}
              style={[rowStyle, { borderBottomWidth: 1, borderBottomColor: withAlpha(Palette.black, 0.04) }]}>
              <Icon name="search" size={14} color={Palette.neutral} />
              <Text numberOfLines={1} className="flex-1 text-[15px] text-ink dark:text-ink-dark">
                {s}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : null}
    </View>
  );
}
