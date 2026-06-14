// Register Reanimated's wrapped components with NativeWind v4's cssInterop so they
// honor `className` (Tailwind classes) on RN-Web. Without this, NativeWind only
// transforms its own allow-listed RN primitives — Animated.View / Animated.Text
// silently drop className and the rendered DOM gets only RN-Web's base styles
// (flex-direction: column, no padding/sizing), which breaks any layout that relied
// on `flex-row`, `absolute`, sizing utilities, etc.
//
// Import this file once from `app/_layout.tsx`.

import { cssInterop } from 'nativewind';
import Animated from 'react-native-reanimated';

cssInterop(Animated.View, { className: 'style' });
cssInterop(Animated.Text, { className: 'style' });
cssInterop(Animated.ScrollView, { className: 'style' });
