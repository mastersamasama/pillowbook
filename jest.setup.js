// Jest setup: mock RN-side libs that are environment-bound or have heavy native deps.
//
// Strategy: keep this file lean — only mock what blocks module loading or does I/O
// at import time. Components-level mocks live in individual tests so coverage can
// still pick up the real source.

/* eslint-disable @typescript-eslint/no-require-imports */
/* global jest */

// Skip @testing-library/react-native's strict peer-version check (it expects
// react-test-renderer to match React exactly; our installed pair differs slightly).
process.env.RNTL_SKIP_DEPS_CHECK = '1';

// Pre-define fetch as a configurable own-property on globalThis so expo's winter
// installGlobal (which calls Object.defineProperty on globalThis['fetch']) doesn't
// trip on a non-configurable getter. Node ≥22 ships fetch as a Navigator readonly.
try {
  Object.defineProperty(globalThis, 'fetch', {
    value: globalThis.fetch || (() => Promise.reject(new Error('mocked'))),
    writable: true,
    configurable: true,
  });
} catch {
  // ignore — some envs already have it writable
}

// expo/src/winter/installGlobal attempts to defineProperty a non-configurable `fetch`
// on globalThis, which throws on modern Node (≥22). Stub the entire module to a no-op
// so component tests that touch any expo internals don't crash at import time.
jest.mock('expo/src/winter/installGlobal', () => ({}), { virtual: true });
jest.mock('expo/winter', () => ({}), { virtual: true });

// Reanimated 4 deprecated setUpTests — use the library's mock module instead. Skipping it
// here means unit tests for pure logic don't need a worklets bridge; component tests that
// mount animated views will mock Animated.* explicitly.
jest.mock('react-native-reanimated', () => {
  const View = require('react-native').View;
  return {
    __esModule: true,
    default: { View, ScrollView: View, createAnimatedComponent: (c) => c },
    View,
    ScrollView: View,
    Text: require('react-native').Text,
    createAnimatedComponent: (c) => c,
    useSharedValue: (v) => ({ value: v }),
    useAnimatedStyle: (fn) => {
      // Invoke the callback synchronously so its body is covered.
      try {
        return fn ? fn() : {};
      } catch {
        return {};
      }
    },
    useAnimatedRef: () => ({ current: null }),
    useAnimatedReaction: () => undefined,
    withSpring: (v) => v,
    withTiming: (v) => v,
    withSequence: (v) => v,
    withDelay: (_d, v) => v,
    withRepeat: (v) => v,
    useDerivedValue: (fn) => {
      // Invoke once to cover the worklet body; swallow any animation-API errors so the
      // component still mounts in jsdom-y environments without the worklets bridge.
      let value;
      try {
        value = fn ? fn() : undefined;
      } catch {
        value = 0;
      }
      return { value };
    },
    interpolateColor: () => 'rgba(0,0,0,0)',
    Easing: {
      linear: (v) => v,
      ease: (v) => v,
      cubic: (v) => v,
      out: (fn) => fn,
      in: (fn) => fn,
      inOut: (fn) => fn,
      bezier: () => (v) => v,
    },
    runOnJS: (fn) => fn,
    runOnUI: (fn) => fn,
    cancelAnimation: () => undefined,
    FadeIn: chainable('FadeIn'),
    FadeOut: chainable('FadeOut'),
    FadeInDown: chainable('FadeInDown'),
    FadeOutDown: chainable('FadeOutDown'),
    SlideInDown: chainable('SlideInDown'),
    SlideOutDown: chainable('SlideOutDown'),
    SlideInUp: chainable('SlideInUp'),
    SlideOutUp: chainable('SlideOutUp'),
    LinearTransition: chainable('LinearTransition'),
  };
  function chainable(name) {
    const fn = () => proxy;
    const proxy = new Proxy(fn, {
      get: (_t, prop) => (prop === 'name' ? name : fn),
    });
    return proxy;
  }
});

jest.mock('react-native-worklets', () => ({}));

// react-native-svg + lucide-react-native — replace with no-op stubs in tests so the
// web shim (unstable_createElement) is never reached.
jest.mock('react-native-svg', () => {
  function SvgStub() {
    return null;
  }
  return new Proxy(
    { default: SvgStub },
    {
      get: () => SvgStub,
    },
  );
});
jest.mock('lucide-react-native', () => {
  function IconStub() {
    return null;
  }
  return new Proxy(
    { default: IconStub },
    {
      get: () => IconStub,
    },
  );
});

// safe-area-context — stub provider + zero insets.
jest.mock('react-native-safe-area-context', () => ({
  SafeAreaProvider: ({ children }) => children,
  SafeAreaView: ({ children }) => children,
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
  useSafeAreaFrame: () => ({ x: 0, y: 0, width: 0, height: 0 }),
}));

// expo-router — minimal mock so unit tests can import store/hooks without pulling routing.
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    canGoBack: () => false,
  }),
  useNavigation: () => ({ setOptions: jest.fn() }),
  useLocalSearchParams: () => ({}),
  usePathname: () => '/',
  Stack: { Screen: () => null },
  Tabs: { Screen: () => null },
  Link: ({ children }) => children,
}));

// expo-router/entry triggers the actual app, not relevant to tests
jest.mock('expo-router/entry', () => ({}), { virtual: true });

// expo-sqlite stub so persistence.native.ts can be imported in test without a real
// native backing.
jest.mock('expo-sqlite', () => ({
  openDatabaseSync: jest.fn(() => ({
    execSync: jest.fn(),
    getAllSync: jest.fn(() => []),
    getFirstSync: jest.fn(() => null),
    runSync: jest.fn(),
    withTransactionSync: jest.fn((cb) => cb()),
    closeSync: jest.fn(),
  })),
}));

// AsyncStorage in-memory mock so persistence.ts can run end-to-end
jest.mock('@react-native-async-storage/async-storage', () => {
  let store = {};
  return {
    __reset: () => { store = {}; },
    getItem: jest.fn((k) => Promise.resolve(store[k] ?? null)),
    setItem: jest.fn((k, v) => { store[k] = v; return Promise.resolve(); }),
    removeItem: jest.fn((k) => { delete store[k]; return Promise.resolve(); }),
    clear: jest.fn(() => { store = {}; return Promise.resolve(); }),
  };
});

// expo-crypto — randomUUID for store
jest.mock('expo-crypto', () => ({
  randomUUID: () => 'uuid-' + Math.random().toString(36).slice(2),
}));

// react-i18next — return key as string for assertions
jest.mock('react-i18next', () => ({
  useTranslation: () => ({
    t: (k, opts) => {
      if (opts && typeof opts === 'object') {
        return Object.entries(opts).reduce(
          (acc, [key, val]) => acc.replace(new RegExp(`{{\\s*${key}\\s*}}`, 'g'), String(val)),
          k,
        );
      }
      return k;
    },
    i18n: { changeLanguage: jest.fn() },
  }),
  initReactI18next: { type: '3rdParty', init: jest.fn() },
}));

// nativewind — pass-through useColorScheme; cssInterop noop
jest.mock('nativewind', () => ({
  useColorScheme: () => ({ colorScheme: 'light', setColorScheme: jest.fn() }),
  cssInterop: () => undefined,
  remapProps: () => undefined,
  vars: () => ({}),
  styled: (c) => c,
}));

// Toast — module store; tests can spy on showToast
jest.mock('@/lib/toast', () => ({
  showToast: jest.fn(),
  subscribeToast: jest.fn(() => () => {}),
}), { virtual: true });
