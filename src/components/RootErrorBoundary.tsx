// L2 — React render-tree error boundary. Mounted at the root in _layout.tsx so any
// thrown render/effect error in the tree falls into the fallback UI instead of
// white-screening the app.
//
// Class component is mandatory here: hooks cannot implement getDerivedStateFromError /
// componentDidCatch. This is one of the few places we still write classes.

import { Component, type ErrorInfo, type ReactNode } from 'react';
import { Pressable, Text, View } from 'react-native';

import { Palette, withAlpha } from '@/constants/theme';
import { exportLog, logError } from '@/lib/log';

interface Props {
  children: ReactNode;
  /** Optional override for the fallback labels (defaults are English fallbacks; the
   *  Settings screen offers a translated entry point via the same exportLog flow). */
  labels?: {
    title?: string;
    body?: string;
    exportLabel?: string;
    retryLabel?: string;
  };
}

interface State {
  error: Error | null;
}

export class RootErrorBoundary extends Component<Props, State> {
  state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    logError('react-boundary', error, { componentStack: info.componentStack });
  }

  handleReset = (): void => {
    this.setState({ error: null });
  };

  handleExport = (): void => {
    void exportLog();
  };

  render(): ReactNode {
    const { error } = this.state;
    if (!error) return this.props.children;

    const labels = this.props.labels ?? {};
    const title = labels.title ?? 'Something went wrong';
    const body =
      labels.body ??
      'The app caught an unexpected error. Your data is safe. Export the log to help diagnose.';
    const exportLabel = labels.exportLabel ?? 'Export crash log';
    const retryLabel = labels.retryLabel ?? 'Try again';

    return (
      <View
        accessibilityRole="alert"
        style={{
          flex: 1,
          alignItems: 'center',
          justifyContent: 'center',
          padding: 24,
          gap: 16,
          backgroundColor: Palette.paper,
        }}>
        <Text style={{ fontSize: 22, fontWeight: '700', color: Palette.ink, textAlign: 'center' }}>
          {title}
        </Text>
        <Text style={{ fontSize: 14, color: Palette.inkSoft, textAlign: 'center', maxWidth: 360 }}>
          {body}
        </Text>
        <Text
          numberOfLines={4}
          style={{
            fontSize: 12,
            color: Palette.dangerMuted,
            fontFamily: 'monospace',
            textAlign: 'center',
            maxWidth: 360,
          }}>
          {error.message}
        </Text>
        <View style={{ flexDirection: 'row', gap: 12, marginTop: 8 }}>
          <Pressable
            accessibilityRole="button"
            onPress={this.handleExport}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 12,
              backgroundColor: Palette.brand,
            }}>
            <Text style={{ color: Palette.white, fontWeight: '600' }}>{exportLabel}</Text>
          </Pressable>
          <Pressable
            accessibilityRole="button"
            onPress={this.handleReset}
            style={{
              paddingHorizontal: 16,
              paddingVertical: 10,
              borderRadius: 12,
              borderWidth: 1,
              borderColor: withAlpha(Palette.black, 0.15),
            }}>
            <Text style={{ color: Palette.ink, fontWeight: '600' }}>{retryLabel}</Text>
          </Pressable>
        </View>
      </View>
    );
  }
}
