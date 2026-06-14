describe('anim-css-interop', () => {
  it('calls cssInterop for Animated.View / Text / ScrollView at import time', () => {
    jest.resetModules();
    const mockCssInterop = jest.fn();
    jest.doMock('nativewind', () => ({
      cssInterop: mockCssInterop,
      useColorScheme: () => ({ colorScheme: 'light', setColorScheme: jest.fn() }),
    }));
    jest.doMock('react-native-reanimated', () => {
      const stub = () => null;
      return {
        __esModule: true,
        default: { View: stub, Text: stub, ScrollView: stub },
        View: stub,
        Text: stub,
        ScrollView: stub,
      };
    });
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('../anim-css-interop');
    expect(mockCssInterop).toHaveBeenCalledTimes(3);
    jest.dontMock('nativewind');
    jest.dontMock('react-native-reanimated');
  });
});
